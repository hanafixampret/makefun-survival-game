// Emberfall — the world. One job: grow the clearing, run its day/night clock
// and weather, and hold every tree, rock, bush, structure and particle in it.
import { WORLD, DAY_LENGTH, NIGHT_LENGTH, CYCLE, BUSH_REGROW } from './config.js';
import { mulberry32, randFloat, randInt, clamp, distance } from './random.js';

const SPAWN_CLEAR = 130; // nothing solid grows this close to the spawn point

/** A fresh clearing from a seed: pond, trees, rocks, bushes, tufts, flowers. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const cx = WORLD.width / 2;
  const cy = WORLD.height / 2;
  const pond = {
    x: cx + randFloat(rng, -620, 620),
    y: cy + randFloat(rng, -420, 420),
    rx: randFloat(rng, 150, 210),
    ry: randFloat(rng, 95, 130),
  };
  const world = {
    seed,
    rng,
    pond,
    trees: [],
    rocks: [],
    bushes: [],
    tufts: [],
    flowers: [],
    structures: [],
    particles: [],
    floaters: [],
    rain: 0,
    rainTimer: randFloat(rng, 25, 60),
    time: 0,
  };
  const farFromPond = (x, y, pad) => {
    const dx = (x - pond.x) / (pond.rx + pad);
    const dy = (y - pond.y) / (pond.ry + pad);
    return dx * dx + dy * dy > 1;
  };
  const place = (list, count, make, minDist) => {
    let guard = 0;
    while (list.length < count && guard < count * 40) {
      guard += 1;
      const x = randFloat(rng, 70, WORLD.width - 70);
      const y = randFloat(rng, 70, WORLD.height - 70);
      if (distance(x, y, cx, cy) < SPAWN_CLEAR) continue;
      if (!farFromPond(x, y, 30)) continue;
      if (list.some((o) => distance(x, y, o.x, o.y) < minDist)) continue;
      list.push(make(x, y));
    }
  };
  place(world.trees, 46, (x, y) => ({
    x, y, kind: rng() < 0.55 ? 'pine' : 'oak',
    hits: 3, maxHits: 3, sway: randFloat(rng, 0, Math.PI * 2),
    radius: 20, alive: true,
  }), 64);
  place(world.rocks, 18, (x, y) => ({
    x, y, hits: 3, maxHits: 3, radius: randFloat(rng, 17, 24), alive: true,
  }), 70);
  place(world.bushes, 14, (x, y) => ({
    x, y, berries: 2, regrow: 0, radius: 16, alive: true,
  }), 90);
  place(world.tufts, 42, (x, y) => ({
    x, y, cut: false, radius: 9,
  }), 34);
  place(world.flowers, 30, (x, y) => ({
    x, y, color: ['#e8a2c0', '#f2d16b', '#c9a2e8', '#f0f0f0'][randInt(rng, 0, 3)],
  }), 40);
  return world;
}

/** True while the clock is in the night half of the cycle. */
export function isNight(clock) {
  return clock >= DAY_LENGTH;
}

/** Seconds of daylight left in this cycle (0 at night). */
export function daylightLeft(clock) {
  return isNight(clock) ? 0 : DAY_LENGTH - clock;
}

/** Ambient light 0..1: full day, deep night, with dawn/dusk ramps. */
export function daylight(clock) {
  if (isNight(clock)) return 0.14;
  if (clock < 10) return 0.14 + (0.86 * clock) / 10; // dawn ramp
  if (clock > DAY_LENGTH - 12) return 1 - (0.86 * (clock - (DAY_LENGTH - 12))) / 12; // dusk ramp
  return 1;
}

/** Fraction of the current half (day or night) that has passed, 0..1. */
export function halfProgress(clock) {
  if (isNight(clock)) return (clock - DAY_LENGTH) / NIGHT_LENGTH;
  return clock / DAY_LENGTH;
}

/** Clock wrapped into one cycle. */
export function wrapClock(clock) {
  return ((clock % CYCLE) + CYCLE) % CYCLE;
}

/** Advance weather: rain comes and goes during the day only. */
export function updateWeather(world, dt) {
  world.rainTimer -= dt;
  if (world.rainTimer <= 0) {
    if (world.rain > 0) {
      world.rain = 0;
      world.rainTimer = randFloat(world.rng, 30, 80);
    } else {
      world.rain = 1;
      world.rainTimer = randFloat(world.rng, 9, 20);
    }
  }
}

/** Regrow picked berry bushes over time. */
export function updateBushes(world, dt) {
  for (const bush of world.bushes) {
    if (bush.berries < 2) {
      bush.regrow += dt;
      if (bush.regrow >= BUSH_REGROW) {
        bush.berries = 2;
        bush.regrow = 0;
      }
    }
  }
}

/** Step particles and floating texts; drop the dead ones. */
export function updateParticles(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.gravity || 0) * dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.floaters.length - 1; i >= 0; i -= 1) {
    const f = world.floaters[i];
    f.life -= dt;
    f.y -= 26 * dt;
    if (f.life <= 0) world.floaters.splice(i, 1);
  }
  if (world.particles.length > 420) world.particles.splice(0, world.particles.length - 420);
}

/** Add a burst of small particles at a point. */
export function burst(world, x, y, kind, count, color) {
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const speed = randFloat(world.rng, 24, 90);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 20,
      life: randFloat(world.rng, 0.35, 0.8),
      maxLife: 0.8,
      kind, size: randFloat(world.rng, 2, 4.5),
      color: color || '#ffd76a',
      gravity: 60,
    });
  }
}

/** Add a floating "+3 Wood" style label. */
export function floater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, life: 1.15, color: color || '#ffffff' });
}

/** True when a circle at (x, y) hits something solid: pond, tree, rock, wall. */
export function hitsSolid(world, x, y, radius) {
  const pond = world.pond;
  const dx = (x - pond.x) / pond.rx;
  const dy = (y - pond.y) / pond.ry;
  if (dx * dx + dy * dy < 1) return true;
  for (const tree of world.trees) {
    if (!tree.alive) continue;
    if (distance(x, y, tree.x, tree.y) < radius + 13) return true;
  }
  for (const rock of world.rocks) {
    if (!rock.alive) continue;
    if (distance(x, y, rock.x, rock.y) < radius + rock.radius * 0.8) return true;
  }
  for (const s of world.structures) {
    if (s.kind === 'wall' && distance(x, y, s.x, s.y) < radius + 16) return true;
  }
  return false;
}

/** Structures of a kind, for warmth/light queries. */
export function structuresOf(world, kind) {
  return world.structures.filter((s) => s.kind === kind);
}

/** Nearest living resource of any kind to a point, or null. */
export function nearestResource(world, x, y) {
  let best = null;
  let bestDist = Infinity;
  const consider = (obj, kind) => {
    const d = distance(x, y, obj.x, obj.y);
    if (d < bestDist) {
      bestDist = d;
      best = { obj, kind, dist: d };
    }
  };
  for (const tree of world.trees) if (tree.alive) consider(tree, 'tree');
  for (const rock of world.rocks) if (rock.alive) consider(rock, 'rock');
  for (const bush of world.bushes) if (bush.berries > 0) consider(bush, 'bush');
  for (const tuft of world.tufts) if (!tuft.cut) consider(tuft, 'tuft');
  return best;
}
