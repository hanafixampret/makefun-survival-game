// Emberfall — the wolves. One job: the night's threat. Wolves spawn at the
// map's edge when darkness falls, hunt the player, circle a lit campfire
// instead of charging through it, and die to the axe, dropping a pelt.
import { WORLD, WOLF, FIRE_LIGHT_RADIUS, WOLF_KEEP_AWAY, SCORE } from './config.js';
import { distance, angleTo, clamp, randFloat } from './random.js';
import { hitsSolid, structuresOf, burst, floater } from './world.js';
import { hurtPlayer, nearestFireDistance } from './player.js';
import { sfx } from './audio.js';

export function createWolf(x, y, hp) {
  return {
    x, y,
    hp: hp || WOLF.hp,
    maxHp: WOLF.hp,
    angle: 0,
    speed: WOLF.speed,
    attackCd: 0,
    state: 'hunt', // hunt | circle | attack
    phase: Math.random() * Math.PI * 2,
    biteAnim: 0,
    dead: false,
  };
}

/** How many wolves the night of `day` brings. */
export function wolvesForNight(day) {
  return 1 + day;
}

/** Spawn the night's wolves at the map edge, away from the player. */
export function spawnNightWolves(game) {
  const count = wolvesForNight(game.day);
  const p = game.player;
  for (let i = 0; i < count; i += 1) {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 20; tries += 1) {
      const side = Math.floor(game.world.rng() * 4);
      if (side === 0) { x = randFloat(game.world.rng, 60, WORLD.width - 60); y = 60; }
      if (side === 1) { x = randFloat(game.world.rng, 60, WORLD.width - 60); y = WORLD.height - 60; }
      if (side === 2) { x = 60; y = randFloat(game.world.rng, 60, WORLD.height - 60); }
      if (side === 3) { x = WORLD.width - 60; y = randFloat(game.world.rng, 60, WORLD.height - 60); }
      if (distance(x, y, p.x, p.y) > 500) break;
    }
    game.wolves.push(createWolf(x, y));
  }
  if (count > 0) sfx.howl(game.audio);
}

/** Nearest lit campfire to a wolf, with its distance, or null. */
function nearestFire(game, wolf) {
  let best = null;
  let bestDist = Infinity;
  for (const fire of structuresOf(game.world, 'campfire')) {
    const d = distance(wolf.x, wolf.y, fire.x, fire.y);
    if (d < bestDist) {
      bestDist = d;
      best = fire;
    }
  }
  return best ? { fire: best, dist: bestDist } : null;
}

/** Update one wolf: chase, circle firelight, bite, die on spikes. */
export function updateWolf(game, wolf, dt) {
  const p = game.player;
  wolf.attackCd = Math.max(0, wolf.attackCd - dt);
  wolf.biteAnim = Math.max(0, wolf.biteAnim - dt);
  const dPlayer = distance(wolf.x, wolf.y, p.x, p.y);
  const fire = nearestFire(game, wolf);
  const enraged = p.hp < 30 || game.day >= 4;
  const speed = enraged ? WOLF.speedEnraged : WOLF.speed;
  let tx = p.x;
  let ty = p.y;
  let chasing = true;
  if (fire && fire.dist < FIRE_LIGHT_RADIUS && dPlayer > 130) {
    // A lit fire holds them at the edge of its glow: circle it, watching.
    const a = angleTo(fire.fire.x, fire.fire.y, wolf.x, wolf.y) + dt * 0.35;
    tx = fire.fire.x + Math.cos(a) * WOLF_KEEP_AWAY;
    ty = fire.fire.y + Math.sin(a) * WOLF_KEEP_AWAY;
    wolf.state = 'circle';
  } else if (dPlayer < WOLF.biteRange) {
    wolf.state = 'attack';
    chasing = false;
    if (wolf.attackCd <= 0) {
      wolf.attackCd = WOLF.attackCooldown;
      wolf.biteAnim = 0.3;
      if (hurtPlayer(game, WOLF.damage)) {
        game.screen = 'over';
        sfx.lose(game.audio);
      }
    }
  } else {
    wolf.state = 'hunt';
  }
  if (chasing) {
    const a = angleTo(wolf.x, wolf.y, tx, ty);
    wolf.angle = a;
    const step = speed * dt;
    const nx = wolf.x + Math.cos(a) * step;
    const ny = wolf.y + Math.sin(a) * step;
    if (!hitsSolid(game.world, nx, wolf.y, WOLF.radius)) wolf.x = nx;
    if (!hitsSolid(game.world, wolf.x, ny, WOLF.radius)) wolf.y = ny;
    wolf.x = clamp(wolf.x, 20, WORLD.width - 20);
    wolf.y = clamp(wolf.y, 20, WORLD.height - 20);
  }
  // Spike traps bite back.
  for (const s of structuresOf(game.world, 'spike')) {
    if (distance(wolf.x, wolf.y, s.x, s.y) < 26 && wolf.attackCd <= 0) {
      hurtWolf(game, wolf, 6, true);
      wolf.attackCd = 0.6;
      burst(game.world, wolf.x, wolf.y, 'hit', 4, '#ffb36a');
    }
  }
}

/** Update every wolf; remove the dead (their pelts are already counted). */
export function updateWolves(game, dt) {
  for (let i = game.wolves.length - 1; i >= 0; i -= 1) {
    const wolf = game.wolves[i];
    if (wolf.dead) {
      game.wolves.splice(i, 1);
      continue;
    }
    updateWolf(game, wolf, dt);
  }
}

/** Damage a wolf; on death it drops a pelt into the player's pack. */
export function hurtWolf(game, wolf, amount, silent) {
  wolf.hp -= amount;
  if (wolf.hp > 0) return false;
  wolf.dead = true;
  game.player.inv.pelt += 1;
  game.stats.wolvesSlain += 1;
  game.score += SCORE.perWolf;
  floater(game.world, wolf.x, wolf.y - 24, '+1 Wolf Pelt', '#b9a2e8');
  burst(game.world, wolf.x, wolf.y, 'hit', 12, '#8a8a96');
  if (!silent) sfx.wolfDie(game.audio);
  return true;
}

/** The wolf inside the player's axe arc, nearest first, or null. */
export function wolvesInArc(wolves, x, y, angle, range) {
  let best = null;
  let bestDist = Infinity;
  for (const wolf of wolves) {
    if (wolf.dead) continue;
    const d = distance(x, y, wolf.x, wolf.y);
    if (d > range) continue;
    const a = angleTo(x, y, wolf.x, wolf.y);
    let diff = a - angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < 1.15 && d < bestDist) {
      bestDist = d;
      best = wolf;
    }
  }
  return best;
}

/** At dawn the surviving wolves slink back into the treeline. */
export function clearWolves(game) {
  for (const wolf of game.wolves) {
    burst(game.world, wolf.x, wolf.y, 'leaf', 6, '#5a6a72');
  }
  game.wolves.length = 0;
}
