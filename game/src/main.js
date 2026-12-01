// Emberfall — the game itself. One job: own the state, run the loop, and wire
// input, world, player, wolves, rendering and sound together. The loop runs
// on a fixed step so a fast-forwarded screenshot plays the real rules.
import { VIEW, WORLD, CYCLE, DAY_LENGTH, NIGHT_LENGTH, WIN_DAY, SCORE, BUILD_KEYS } from './config.js';
import { createWorld, updateWeather, updateBushes, updateParticles, wrapClock, isNight, floater } from './world.js';
import { createPlayer, movePlayer, updatePlayer, trySwing, eatBerry, eatRoasted, cookBerry, craftCloak, tryBuild, cycleBuild, nearestFireDistance } from './player.js';
import { spawnNightWolves, updateWolves, clearWolves } from './enemies.js';
import { createInput, moveVector, keyPressed, endFrame } from './input.js';
import { createAudio, ensureAudio, resumeAudio, setMuted, startFireLoop, setFireLevel, sfx } from './audio.js';
import { render } from './render.js';
import { stageShot, runTrial } from './shots.js';

const STEP = 1 / 60;
const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot');
const TRIAL = params.get('trial') === '1';
const SEED = Number(params.get('seed') || 7);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

/** A fresh game: new clearing, new wanderer, day one, dawn. */
function createGame(seed) {
  const world = createWorld(seed);
  const game = {
    seed,
    screen: 'title',
    time: 0,
    day: 1,
    clock: 0,
    score: 0,
    best: 0,
    toast: '',
    toastT: 0,
    world,
    player: createPlayer(WORLD.width / 2, WORLD.height / 2),
    wolves: [],
    stats: { gathered: 0, wolvesSlain: 0, built: 0, eaten: 0 },
    input: createInput(canvas),
    audio: createAudio(),
    camera: { x: 0, y: 0 },
    nightSpawned: false,
    won: false,
  };
  game.reset = (newSeed) => resetGame(game, newSeed === undefined ? game.seed : newSeed);
  game.step = stepGame;
  return game;
}

/** Rebuild the game in place (same object, so the loop keeps its handle). */
function resetGame(game, seed) {
  const fresh = createGame(seed);
  fresh.best = game.best;
  fresh.input = game.input;
  fresh.audio = game.audio;
  for (const key of Object.keys(game)) delete game[key];
  Object.assign(game, fresh);
  game.reset = (newSeed) => resetGame(game, newSeed === undefined ? game.seed : newSeed);
  game.step = stepGame;
}

const game = createGame(SEED);
window.__emberfall = { game, stageShot, runTrial };

/** One fixed step of the living game. */
function stepGame(dt) {
  const input = game.input;
  const p = game.player;
  game.time += dt;
  game.clock = wrapClock(game.clock + dt);
  // Day rollover: a new dawn, wolves gone, score for the survived day.
  if (game.clock < dt && game.time > 1) {
    game.day += 1;
    clearWolves(game);
    game.nightSpawned = false;
    game.score += SCORE.perDay;
    if (game.day >= WIN_DAY) {
      game.screen = 'win';
      game.best = Math.max(game.best, game.score);
      sfx.win(game.audio);
      return;
    }
    sfx.dawn(game.audio);
    floater(game.world, p.x, p.y - 34, `Day ${game.day}`, '#ffd76a');
  }
  // Nightfall: the wolves come out.
  if (isNight(game.clock) && !game.nightSpawned) {
    game.nightSpawned = true;
    spawnNightWolves(game);
    game.toast = 'Night falls — the wolves are out!';
    game.toastT = 3;
  }
  if (game.toastT > 0) {
    game.toastT -= dt;
    if (game.toastT <= 0) game.toast = '';
  }
  updateWeather(game.world, dt);
  updateBushes(game.world, dt);
  updateParticles(game.world, dt);
  // Mouse aim in world coordinates (the autopilot locks its own aim instead).
  if (!input.aimLocked) {
    input.worldX = game.camera.x + input.mouseX;
    input.worldY = game.camera.y + input.mouseY;
  }
  const mv = moveVector(input);
  movePlayer(game, mv.x, mv.y, dt);
  // Clicks swing the axe (or place a building in build mode); holding works too.
  if (input.clicked || input.mouseDown) {
    if (p.buildMode) tryBuild(game, p.buildSel, input.worldX, input.worldY);
    else trySwing(game);
  }
  updatePlayer(game, dt);
  updateWolves(game, dt);
  // Campfire embers and smoke.
  for (const s of game.world.structures) {
    if (s.kind !== 'campfire') continue;
    if (Math.random() < dt * 14) {
      game.world.particles.push({
        x: s.x + (Math.random() - 0.5) * 10,
        y: s.y - 8,
        vx: (Math.random() - 0.5) * 12,
        vy: -28 - Math.random() * 22,
        life: 0.9, maxLife: 0.9,
        kind: 'ember', size: 2 + Math.random() * 2,
        color: Math.random() < 0.5 ? '#ff9a2e' : '#ffd76a', gravity: -12,
      });
    }
  }
  const fireD = nearestFireDistance(game);
  setFireLevel(game.audio, fireD < 320 ? 1 - fireD / 320 : 0);
  if (p.hp <= 0 && game.screen === 'play') {
    game.screen = 'over';
    game.best = Math.max(game.best, game.score);
    sfx.lose(game.audio);
  }
  endFrame(input);
}

/** Discrete actions: clicks, keys, build menu, pause, restart. */
function handleActions() {
  const input = game.input;
  const p = game.player;
  if (keyPressed(input, 'KeyM')) setMuted(game.audio, !game.audio.muted);
  if (game.screen === 'title') {
    if (input.clicked || keyPressed(input, 'Space') || keyPressed(input, 'Enter')) {
      ensureAudio(game.audio);
      resumeAudio(game.audio);
      startFireLoop(game.audio);
      game.screen = 'play';
      sfx.click(game.audio);
    }
    return;
  }
  if (game.screen === 'over' || game.screen === 'win') {
    if (keyPressed(input, 'KeyR') || input.clicked) {
      game.reset(game.seed);
      game.screen = 'play';
    }
    return;
  }
  if (keyPressed(input, 'KeyP') || keyPressed(input, 'Escape')) {
    game.screen = game.screen === 'pause' ? 'play' : 'pause';
    return;
  }
  if (game.screen !== 'play') return;
  ensureAudio(game.audio);
  resumeAudio(game.audio);
  if (keyPressed(input, 'KeyB')) {
    p.buildMode = !p.buildMode;
    sfx.click(game.audio);
  }
  if (p.buildMode) {
    for (const [code, kind] of Object.entries(BUILD_KEYS)) {
      if (keyPressed(input, code)) p.buildSel = kind;
    }
    if (input.wheel !== 0) cycleBuild(game, input.wheel > 0 ? 1 : -1);
    if (keyPressed(input, 'Escape')) p.buildMode = false;
  }
  if (keyPressed(input, 'KeyQ')) eatBerry(game);
  if (keyPressed(input, 'KeyE')) eatRoasted(game);
  if (keyPressed(input, 'KeyC')) cookBerry(game);
  if (keyPressed(input, 'KeyF')) craftCloak(game);
}

/** The animation loop: fixed steps, then one render. */
let last = performance.now();
let accumulator = 0;
function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game.screen === 'play') {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      handleActions();
      game.step(STEP);
      accumulator -= STEP;
      if (game.screen !== 'play') break;
    }
  } else {
    handleActions();
    if (game.screen === 'play') accumulator = 0;
    endFrame(game.input);
  }
  render(game, ctx);
  requestAnimationFrame(frame);
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

if (TRIAL) {
  // Headless trial: play a whole autopilot game and report the score.
  const result = runTrial(game);
  document.title = `trial:${JSON.stringify(result)}`;
  render(game, ctx);
} else if (SHOT) {
  // Screenshot mode: stage one frozen scene, render once, signal readiness.
  stageShot(SHOT, game);
  render(game, ctx);
  document.title = 'shot-ready';
} else {
  requestAnimationFrame(frame);
}
