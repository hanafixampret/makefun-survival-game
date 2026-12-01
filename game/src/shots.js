// Emberfall — screenshot scenes and the trial run. One job: stage the four
// screenshots and play a full autopilot game for the local trial score.
// Every scene fast-forwards the real rules from a fresh seeded world, so a
// frame is what a short game really looks like and the same seed gives the
// same frame.
import { DAY_LENGTH, NIGHT_LENGTH, CYCLE, WIN_DAY } from './config.js';
import { distance } from './random.js';
import { isNight, daylightLeft, nearestResource, structuresOf, wrapClock } from './world.js';
import { trySwing, eatBerry, eatRoasted, cookBerry, craftCloak, canAfford, tryBuild, nearestFireDistance } from './player.js';
import { spawnNightWolves } from './enemies.js';

const STEP = 1 / 30;
const SHOT_SEED = 7;

/** Point the synthetic input at a world target (WASD + mouse aim). */
function steer(game, tx, ty) {
  const input = game.input;
  const p = game.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  input.keys = {};
  if (d > 12) {
    if (dx > 8) input.keys.KeyD = true;
    if (dx < -8) input.keys.KeyA = true;
    if (dy > 8) input.keys.KeyS = true;
    if (dy < -8) input.keys.KeyW = true;
  }
  input.worldX = tx;
  input.worldY = ty;
  input.aimLocked = true;
  input.mouseX = 640;
  input.mouseY = 360;
}

/** One autopilot decision per step: eat, cook, build, move, swing. */
function autopilot(game) {
  const p = game.player;
  const world = game.world;
  const night = isNight(game.clock);
  if (p.hunger < 55 && p.inv.berry > 0) eatBerry(game);
  else if (p.hunger < 55 && p.roasted > 0) eatRoasted(game);
  if (p.inv.berry > 0 && nearestFireDistance(game) < 200 && p.hunger < 82) cookBerry(game);
  if (p.inv.pelt >= 2 && !p.cloak) craftCloak(game);
  const fires = structuresOf(world, 'campfire');
  if (!night && fires.length === 0 && canAfford(game, 'campfire') && daylightLeft(game.clock) < 32) {
    tryBuild(game, 'campfire', p.x + 48, p.y + 10);
  }
  // Nearest wolf, if any.
  let wolf = null;
  let wolfDist = Infinity;
  for (const w of game.wolves) {
    if (w.dead) continue;
    const d = distance(p.x, p.y, w.x, w.y);
    if (d < wolfDist) {
      wolfDist = d;
      wolf = w;
    }
  }
  if (night) {
    if (fires.length > 0) {
      const fire = fires[0];
      const dFire = distance(p.x, p.y, fire.x, fire.y);
      if (dFire > 90) {
        steer(game, fire.x, fire.y);
      } else if (wolf && wolfDist < 130) {
        steer(game, wolf.x, wolf.y);
        if (wolfDist < 62) game.input.clicked = true;
      } else {
        steer(game, fire.x, fire.y);
      }
    } else if (wolf && wolfDist < 150) {
      steer(game, p.x + (p.x - wolf.x), p.y + (p.y - wolf.y));
    } else {
      steer(game, 1200, 800);
    }
    return;
  }
  // Daytime: gather the nearest resource, swing when in reach.
  const res = nearestResource(world, p.x, p.y);
  if (!res) {
    steer(game, 1200, 800);
    return;
  }
  steer(game, res.obj.x, res.obj.y);
  if (res.dist < 58) game.input.clicked = true;
}

/** Advance the game `seconds` with the autopilot driving. */
function fastForward(game, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (game.screen !== 'play') break;
    autopilot(game);
    game.step(STEP);
  }
  game.input.keys = {};
  game.input.clicked = false;
  game.input.aimLocked = false;
}

/** Nudge a point until no tree, rock, bush or structure crowds it. */
function clearSpot(game, x, y) {
  for (let i = 0; i < 12; i += 1) {
    const crowded = [...game.world.trees, ...game.world.rocks, ...game.world.bushes]
      .some((o) => Math.hypot(o.x - x, o.y - y) < 70)
      || game.world.structures.some((s) => Math.hypot(s.x - x, s.y - y) < 80);
    if (!crowded) return { x, y };
    x += 90;
    y -= 50;
  }
  return { x, y };
}

/** Give the player a stocked pack (as if a morning of gathering happened). */
function stockPack(game, wood, stone, berry) {
  game.player.inv.wood += wood;
  game.player.inv.stone += stone;
  game.player.inv.berry += berry;
}

/**
 * Stage a named scene on a fresh world and return the screen to draw.
 * Names: dawn (day 1, gathering), night (night 1, wolves at the fire),
 * build (day 2, a finished camp), dusk (day 2, last light, hunger low).
 */
export function stageShot(name, game) {
  game.reset(SHOT_SEED);
  game.screen = 'play';
  const p = game.player;
  if (name === 'night') {
    stockPack(game, 4, 2, 3);
    tryBuild(game, 'campfire', p.x + 70, p.y - 30);
    game.clock = DAY_LENGTH + 6;
    game.time = DAY_LENGTH + 6;
    spawnNightWolves(game);
    fastForward(game, 11);
    // Step the player off the fire so the campfire reads beside them.
    const fire = game.world.structures.find((s) => s.kind === 'campfire');
    if (fire) { p.x = fire.x - 72; p.y = fire.y + 44; }
    game.input.mouseX = 920;
    game.input.mouseY = 240;
    return { screen: 'play', best: 0 };
  }
  if (name === 'build') {
    game.day = 2;
    game.clock = 24;
    game.time = CYCLE + 24;
    fastForward(game, 26);
    stockPack(game, 20, 10, 4);
    const bx = p.x;
    const by = p.y;
    tryBuild(game, 'campfire', bx + 60, by - 40);
    tryBuild(game, 'wall', bx - 90, by - 60);
    tryBuild(game, 'wall', bx - 90, by + 60);
    tryBuild(game, 'spike', bx + 130, by + 40);
    tryBuild(game, 'shelter', bx - 170, by - 20);
    p.buildMode = true;
    p.buildSel = 'shelter';
    fastForward(game, 2);
    p.buildMode = true;
    game.input.mouseX = 920;
    game.input.mouseY = 240;
    return { screen: 'play', best: 0 };
  }
  if (name === 'dusk') {
    game.day = 2;
    game.clock = DAY_LENGTH - 6;
    game.time = CYCLE + DAY_LENGTH - 6;
    p.hunger = 34;
    fastForward(game, 3);
    // Step into open ground so no tree canopy hides the wanderer.
    const spot = clearSpot(game, p.x, p.y);
    p.x = spot.x;
    p.y = spot.y;
    spawnNightWolves(game);
    game.wolves = game.wolves.slice(0, 1);
    // Pull the one wolf into frame at the edge of the last light.
    if (game.wolves[0]) { game.wolves[0].x = p.x + 280; game.wolves[0].y = p.y - 150; }
    game.input.mouseX = 920;
    game.input.mouseY = 240;
    return { screen: 'play', best: 0 };
  }
  // dawn (default): morning of day 1, axe out, gathering.
  fastForward(game, 7);
  game.input.mouseX = 920;
  game.input.mouseY = 240;
  return { screen: 'play', best: 0 };
}

/** Play a whole autopilot game and report the trial score. */
export function runTrial(game) {
  game.reset(SHOT_SEED);
  game.screen = 'play';
  const maxSeconds = WIN_DAY * CYCLE;
  let elapsed = 0;
  while (elapsed < maxSeconds && game.screen === 'play') {
    autopilot(game);
    game.step(STEP);
    elapsed += STEP;
  }
  return {
    result: game.screen === 'win' ? 'win' : game.screen === 'over' ? 'over' : 'timeout',
    days: game.day,
    score: game.score,
    seconds: Math.round(elapsed),
    wolvesSlain: game.stats.wolvesSlain,
    gathered: game.stats.gathered,
    built: game.stats.built,
    eaten: game.stats.eaten,
  };
}

export const SHOT_NAMES = ['dawn', 'night', 'build', 'dusk'];
