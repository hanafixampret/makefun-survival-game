// Emberfall — the player. One job: Ash the wanderer — moving, swinging the
// axe, gathering, eating, building, staying warm. It reads input, the world
// and the wolves, and writes only the player's own state.
import {
  PLAYER_SPEED, PLAYER_SPRINT, PLAYER_RADIUS, SWING_RANGE, SWING_ARC,
  SWING_COOLDOWN, HUNGER_DRAIN, HUNGER_DRAIN_SPRINT, STARVE_DAMAGE,
  WARMTH_DRAIN_NIGHT, FREEZE_DAMAGE, REGEN_HUNGER_ABOVE, REGEN_RATE,
  FIRE_REGEN_RATE, BERRY_FOOD, ROASTED_FOOD, ROASTED_HEAL,
  TREE_WOOD, ROCK_STONE, BUSH_BERRIES, TUFT_FIBER,
  FIRE_WARM_RADIUS, SHELTER_RADIUS, SCORE, COSTS, BUILD_ORDER, WORLD,
} from './config.js';
import { clamp, distance, angleTo } from './random.js';
import { hitsSolid, structuresOf, burst, floater, isNight } from './world.js';
import { hurtWolf, wolvesInArc } from './enemies.js';
import { sfx } from './audio.js';

export function createPlayer(x, y) {
  return {
    x, y,
    facing: -Math.PI / 2,
    moving: false,
    sprinting: false,
    hp: 100,
    hunger: 100,
    warmth: 100,
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, pelt: 0 },
    roasted: 0,
    cloak: false,
    swing: 0,
    swingCd: 0,
    swingAngle: 0,
    hurt: 0,
    steps: 0,
    buildMode: false,
    buildSel: 'campfire',
  };
}

/** Distance to the nearest lit campfire, or Infinity. */
export function nearestFireDistance(game) {
  let best = Infinity;
  for (const fire of structuresOf(game.world, 'campfire')) {
    best = Math.min(best, distance(game.player.x, game.player.y, fire.x, fire.y));
  }
  return best;
}

/** True when the player is warm: by a fire, in a shelter, or it is daytime. */
export function isWarm(game) {
  if (!isNight(game.clock)) return true;
  if (nearestFireDistance(game) < FIRE_WARM_RADIUS) return true;
  for (const s of structuresOf(game.world, 'shelter')) {
    if (distance(game.player.x, game.player.y, s.x, s.y) < SHELTER_RADIUS) return true;
  }
  return false;
}

/** Move the player, resolving collisions axis by axis. */
export function movePlayer(game, mx, my, dt) {
  const p = game.player;
  const speed = (mx || my) ? (game.input.keys.ShiftLeft || game.input.keys.ShiftRight ? PLAYER_SPRINT : PLAYER_SPEED) : 0;
  p.sprinting = speed === PLAYER_SPRINT && (mx !== 0 || my !== 0);
  p.moving = mx !== 0 || my !== 0;
  if (!p.moving) return;
  p.facing = Math.atan2(my, mx);
  p.steps += dt * (p.sprinting ? 13 : 9);
  const nx = p.x + mx * speed * dt;
  if (!hitsSolid(game.world, nx, p.y, PLAYER_RADIUS)) p.x = nx;
  const ny = p.y + my * speed * dt;
  if (!hitsSolid(game.world, p.x, ny, PLAYER_RADIUS)) p.y = ny;
  p.x = clamp(p.x, 24, WORLD.width - 24);
  p.y = clamp(p.y, 24, WORLD.height - 24);
}

/** Start an axe swing toward the mouse (or the facing direction). */
export function trySwing(game) {
  const p = game.player;
  if (p.swingCd > 0 || game.screen !== 'play') return;
  p.swing = 0.22;
  p.swingCd = SWING_COOLDOWN;
  p.swingAngle = angleTo(p.x, p.y, game.input.worldX, game.input.worldY);
  resolveSwing(game);
}

/** Apply one swing: the nearest hittable thing inside the axe arc takes a hit. */
export function resolveSwing(game) {
  const p = game.player;
  const world = game.world;
  const inArc = (tx, ty, range) => {
    const d = distance(p.x, p.y, tx, ty);
    if (d > range) return false;
    const a = angleTo(p.x, p.y, tx, ty);
    let diff = a - p.swingAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) < SWING_ARC;
  };
  const wolf = wolvesInArc(game.wolves, p.x, p.y, p.swingAngle, SWING_RANGE + 14);
  if (wolf) {
    hurtWolf(game, wolf, 12);
    sfx.chop(game.audio);
    burst(world, wolf.x, wolf.y, 'hit', 6, '#ff6a5e');
    return;
  }
  let target = null;
  let targetKind = '';
  let best = Infinity;
  const consider = (obj, kind, range) => {
    const d = distance(p.x, p.y, obj.x, obj.y);
    if (d < best && inArc(obj.x, obj.y, range)) {
      best = d;
      target = obj;
      targetKind = kind;
    }
  };
  for (const tree of world.trees) if (tree.alive) consider(tree, 'tree', SWING_RANGE + 18);
  for (const rock of world.rocks) if (rock.alive) consider(rock, 'rock', SWING_RANGE + 20);
  for (const bush of world.bushes) if (bush.berries > 0) consider(bush, 'bush', SWING_RANGE + 14);
  for (const tuft of world.tufts) if (!tuft.cut) consider(tuft, 'tuft', SWING_RANGE + 10);
  if (!target) return;
  if (targetKind === 'tree') {
    target.hits -= 1;
    sfx.chop(game.audio);
    burst(world, target.x, target.y - 10, 'chip', 5, '#c9a25e');
    if (target.hits <= 0) {
      target.alive = false;
      p.inv.wood += TREE_WOOD;
      game.stats.gathered += TREE_WOOD;
      game.score += SCORE.perGather * TREE_WOOD;
      floater(world, target.x, target.y - 30, `+${TREE_WOOD} Wood`, '#e8b96a');
      burst(world, target.x, target.y, 'leaf', 10, '#7fae56');
      sfx.pickup(game.audio);
    }
  } else if (targetKind === 'rock') {
    target.hits -= 1;
    sfx.mine(game.audio);
    burst(world, target.x, target.y, 'chip', 5, '#b9b9c2');
    if (target.hits <= 0) {
      target.alive = false;
      p.inv.stone += ROCK_STONE;
      game.stats.gathered += ROCK_STONE;
      game.score += SCORE.perGather * ROCK_STONE;
      floater(world, target.x, target.y - 30, `+${ROCK_STONE} Stone`, '#cfcfd6');
      sfx.pickup(game.audio);
    }
  } else if (targetKind === 'bush') {
    target.berries = 0;
    target.regrow = 0;
    p.inv.berry += BUSH_BERRIES;
    game.stats.gathered += BUSH_BERRIES;
    game.score += SCORE.perGather * BUSH_BERRIES;
    floater(world, target.x, target.y - 26, `+${BUSH_BERRIES} Berries`, '#ff7a8a');
    burst(world, target.x, target.y, 'berry', 6, '#c73e4e');
    sfx.pickup(game.audio);
  } else if (targetKind === 'tuft') {
    target.cut = true;
    p.inv.fiber += TUFT_FIBER;
    game.stats.gathered += TUFT_FIBER;
    game.score += SCORE.perGather;
    floater(world, target.x, target.y - 20, `+${TUFT_FIBER} Fiber`, '#e8d27a');
    sfx.pickup(game.audio);
  }
}

/** Eat one berry (Q): restores hunger. */
export function eatBerry(game) {
  const p = game.player;
  if (p.inv.berry <= 0 || p.hunger >= 100) return false;
  p.inv.berry -= 1;
  p.hunger = clamp(p.hunger + BERRY_FOOD, 0, 100);
  game.stats.eaten += 1;
  floater(game.world, p.x, p.y - 30, `+${BERRY_FOOD} hunger`, '#ff9a7a');
  sfx.eat(game.audio);
  return true;
}

/** Eat one roasted berry: more food plus a little healing. */
export function eatRoasted(game) {
  const p = game.player;
  if (p.roasted <= 0 || p.hunger >= 100) return false;
  p.roasted -= 1;
  p.hunger = clamp(p.hunger + ROASTED_FOOD, 0, 100);
  p.hp = clamp(p.hp + ROASTED_HEAL, 0, 100);
  game.stats.eaten += 1;
  floater(game.world, p.x, p.y - 30, `+${ROASTED_FOOD} hunger`, '#ffb36a');
  sfx.eat(game.audio);
  return true;
}

/** Cook one berry at a nearby campfire into a roasted berry (C). */
export function cookBerry(game) {
  const p = game.player;
  if (p.inv.berry <= 0 || nearestFireDistance(game) > FIRE_WARM_RADIUS + 40) return false;
  p.inv.berry -= 1;
  p.roasted += 1;
  floater(game.world, p.x, p.y - 30, 'Roasted berry!', '#ffd76a');
  sfx.craft(game.audio);
  return true;
}

/** Craft the wolf-pelt cloak: halves night cold drain. */
export function craftCloak(game) {
  const p = game.player;
  if (p.cloak || p.inv.pelt < COSTS.cloak.pelt) return false;
  p.inv.pelt -= COSTS.cloak.pelt;
  p.cloak = true;
  game.score += SCORE.perBuild;
  floater(game.world, p.x, p.y - 30, 'Warm cloak crafted!', '#b9a2e8');
  sfx.craft(game.audio);
  return true;
}

/** Can the player afford this structure? */
export function canAfford(game, kind) {
  const cost = COSTS[kind];
  return Object.entries(cost).every(([res, amount]) => game.player.inv[res] >= amount);
}

/** Place a structure at world coordinates; returns false when it cannot go there. */
export function tryBuild(game, kind, wx, wy) {
  const p = game.player;
  if (!canAfford(game, kind)) {
    game.toast = `Need ${Object.entries(COSTS[kind]).map(([r, a]) => `${a} ${r}`).join(' + ')}`;
    sfx.denied(game.audio);
    return false;
  }
  if (wx < 50 || wy < 50 || wx > 2350 || wy > 1550) return false;
  if (hitsSolid(game.world, wx, wy, 26)) return false;
  if (game.world.structures.some((s) => distance(wx, wy, s.x, s.y) < 56)) return false;
  for (const [res, amount] of Object.entries(COSTS[kind])) p.inv[res] -= amount;
  game.world.structures.push({ kind, x: wx, y: wy, hp: kind === 'wall' ? 40 : 0, lit: kind === 'campfire' });
  game.stats.built += 1;
  game.score += SCORE.perBuild;
  floater(game.world, wx, wy - 24, `${kind === 'campfire' ? 'Campfire' : kind === 'wall' ? 'Wall' : kind === 'spike' ? 'Spikes' : 'Shelter'} built!`, '#ffd76a');
  burst(game.world, wx, wy, 'build', 8, '#e8b96a');
  sfx.craft(game.audio);
  return true;
}

/** Per-frame survival accounting: hunger, warmth, freezing, starving, regen. */
export function updatePlayer(game, dt) {
  const p = game.player;
  p.swing = Math.max(0, p.swing - dt);
  p.swingCd = Math.max(0, p.swingCd - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  const drain = p.sprinting ? HUNGER_DRAIN_SPRINT : HUNGER_DRAIN;
  p.hunger = clamp(p.hunger - drain * dt, 0, 100);
  if (p.hunger <= 0) p.hp -= STARVE_DAMAGE * dt;
  if (isNight(game.clock) && !isWarm(game)) {
    const coldRate = WARMTH_DRAIN_NIGHT * (p.cloak ? 0.5 : 1);
    p.warmth = clamp(p.warmth - coldRate * dt, 0, 100);
  } else {
    p.warmth = clamp(p.warmth + 6 * dt, 0, 100);
  }
  if (p.warmth <= 0) p.hp -= FREEZE_DAMAGE * dt;
  if (p.hunger > REGEN_HUNGER_ABOVE && p.warmth > 0 && p.hp < 100) {
    const nearFire = nearestFireDistance(game) < FIRE_WARM_RADIUS;
    p.hp = clamp(p.hp + (nearFire ? FIRE_REGEN_RATE : REGEN_RATE) * dt, 0, 100);
  }
  p.hp = clamp(p.hp, 0, 100);
}

/** Damage the player (wolf bite); returns true when the hit kills. */
export function hurtPlayer(game, amount) {
  const p = game.player;
  if (game.screen !== 'play' || p.hurt > 0) return false;
  p.hp = clamp(p.hp - amount, 0, 100);
  p.hurt = 0.6;
  sfx.hurt(game.audio);
  burst(game.world, p.x, p.y, 'hit', 7, '#ff6a5e');
  return p.hp <= 0;
}

/** Next structure in the build menu (wheel / Tab cycles the selection). */
export function cycleBuild(game, direction) {
  const index = BUILD_ORDER.indexOf(game.player.buildSel);
  const next = (index + direction + BUILD_ORDER.length) % BUILD_ORDER.length;
  game.player.buildSel = BUILD_ORDER[next];
}
