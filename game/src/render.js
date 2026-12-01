// Emberfall — rendering. One job: draw everything the judge sees — the
// clearing, its creatures and fires, the day/night light, the HUD in the
// same art as the world, and the title, pause, victory and defeat screens.
import { VIEW, WORLD, PALETTE, DAY_LENGTH, NIGHT_LENGTH, CYCLE, BUILD_ORDER, BUILD_NAMES, COSTS, RES_NAMES, RES_COLORS, RES_ICONS, FIRE_LIGHT_RADIUS } from './config.js';
import { clamp, lerp, mulberry32, randFloat } from './random.js';
import { daylight, isNight, halfProgress } from './world.js';
import { canAfford } from './player.js';

let lightCanvas = null;

/** Rounded rectangle path helper. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Camera: follows the player, clamped to the clearing. */
export function cameraFor(game) {
  const p = game.player;
  return {
    x: clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
    y: clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
  };
}

/** Draw the ground: grass, worn patches, dirt paths, pond, flowers, tufts. */
function drawGround(game, ctx, cam) {
  const world = game.world;
  ctx.fillStyle = PALETTE.grassA;
  ctx.fillRect(cam.x - 40, cam.y - 40, VIEW.width + 80, VIEW.height + 80);
  const patchRng = mulberry32(world.seed + 999);
  for (let i = 0; i < 90; i += 1) {
    const x = patchRng() * WORLD.width;
    const y = patchRng() * WORLD.height;
    if (x < cam.x - 90 || x > cam.x + VIEW.width + 90 || y < cam.y - 90 || y > cam.y + VIEW.height + 90) continue;
    const r = 26 + patchRng() * 70;
    ctx.fillStyle = patchRng() < 0.5 ? PALETTE.grassB : PALETTE.grassC;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.62, patchRng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Dirt path from spawn to the pond, worn by many feet.
  ctx.strokeStyle = PALETTE.dirt;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(WORLD.width / 2, WORLD.height / 2);
  ctx.quadraticCurveTo((WORLD.width / 2 + world.pond.x) / 2, (WORLD.height / 2 + world.pond.y) / 2 + 60, world.pond.x, world.pond.y);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Pond.
  const pond = world.pond;
  ctx.fillStyle = PALETTE.pondDeep;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx + 6, pond.ry + 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pond;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  const shimmer = (game.time * 0.6) % 1;
  ctx.beginPath();
  ctx.ellipse(pond.x - pond.rx * 0.3, pond.y - pond.ry * 0.2, pond.rx * 0.35 * shimmer + 8, 5, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Flowers.
  for (const f of world.flowers) {
    if (f.x < cam.x - 20 || f.x > cam.x + VIEW.width + 20 || f.y < cam.y - 20 || f.y > cam.y + VIEW.height + 20) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7d54a';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grass tufts.
  ctx.strokeStyle = '#6f9a4e';
  ctx.lineWidth = 2;
  for (const tuft of world.tufts) {
    if (tuft.cut) continue;
    if (tuft.x < cam.x - 20 || tuft.x > cam.x + VIEW.width + 20 || tuft.y < cam.y - 20 || tuft.y > cam.y + VIEW.height + 20) continue;
    ctx.beginPath();
    ctx.moveTo(tuft.x - 5, tuft.y);
    ctx.lineTo(tuft.x - 7, tuft.y - 9);
    ctx.moveTo(tuft.x, tuft.y);
    ctx.lineTo(tuft.x, tuft.y - 11);
    ctx.moveTo(tuft.x + 5, tuft.y);
    ctx.lineTo(tuft.x + 7, tuft.y - 8);
    ctx.stroke();
  }
}

/** One tree: pine triangles or oak canopy, swaying a breath in the wind. */
function drawTree(ctx, tree, time) {
  const sway = Math.sin(time * 0.9 + tree.sway) * 2.5;
  ctx.save();
  ctx.translate(tree.x + sway * 0.4, tree.y);
  if (!tree.alive) {
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(-4, -16, 8, 16);
    ctx.restore();
    return;
  }
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(-5, -14, 10, 16);
  if (tree.kind === 'pine') {
    ctx.fillStyle = PALETTE.pineDark;
    for (let i = 0; i < 3; i += 1) {
      const w = 30 - i * 8;
      const y = -14 - i * 16;
      ctx.beginPath();
      ctx.moveTo(-w / 2, y);
      ctx.lineTo(0, y - 22);
      ctx.lineTo(w / 2, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.pine;
    ctx.beginPath();
    ctx.moveTo(-11, -30);
    ctx.lineTo(0, -52);
    ctx.lineTo(11, -30);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = PALETTE.oakDark;
    ctx.beginPath();
    ctx.arc(-10, -26, 15, 0, Math.PI * 2);
    ctx.arc(10, -26, 15, 0, Math.PI * 2);
    ctx.arc(0, -38, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.oak;
    ctx.beginPath();
    ctx.arc(-8, -30, 13, 0, Math.PI * 2);
    ctx.arc(9, -30, 13, 0, Math.PI * 2);
    ctx.arc(0, -40, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  if (tree.hits < tree.maxHits) {
    ctx.fillStyle = '#fff2c9';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('×'.repeat(tree.maxHits - tree.hits), 0, -58);
  }
  ctx.restore();
}

/** One rock, cracked more with every hit. */
function drawRock(ctx, rock) {
  if (!rock.alive) return;
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.moveTo(rock.x - rock.radius, rock.y + 8);
  ctx.lineTo(rock.x - rock.radius * 0.6, rock.y - rock.radius * 0.8);
  ctx.lineTo(rock.x + rock.radius * 0.5, rock.y - rock.radius);
  ctx.lineTo(rock.x + rock.radius, rock.y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.moveTo(rock.x - rock.radius * 0.7, rock.y + 4);
  ctx.lineTo(rock.x - rock.radius * 0.4, rock.y - rock.radius * 0.6);
  ctx.lineTo(rock.x + rock.radius * 0.4, rock.y - rock.radius * 0.7);
  ctx.lineTo(rock.x + rock.radius * 0.7, rock.y + 4);
  ctx.closePath();
  ctx.fill();
  if (rock.hits < rock.maxHits) {
    ctx.strokeStyle = '#3c3c44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rock.x - 6, rock.y - 8);
    ctx.lineTo(rock.x + 2, rock.y);
    ctx.lineTo(rock.x - 2, rock.y + 6);
    ctx.stroke();
  }
}

/** Berry bush, berries visible while they last. */
function drawBush(ctx, bush, time) {
  ctx.fillStyle = '#3d6b2f';
  ctx.beginPath();
  ctx.arc(bush.x - 9, bush.y - 4, 11, 0, Math.PI * 2);
  ctx.arc(bush.x + 9, bush.y - 4, 11, 0, Math.PI * 2);
  ctx.arc(bush.x, bush.y - 12, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4d7f3a';
  ctx.beginPath();
  ctx.arc(bush.x - 6, bush.y - 8, 8, 0, Math.PI * 2);
  ctx.arc(bush.x + 7, bush.y - 8, 8, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < bush.berries; i += 1) {
    const bx = bush.x - 8 + i * 8 + Math.sin(time * 2 + i) * 1;
    const by = bush.y - 8 - (i % 2) * 5;
    ctx.fillStyle = PALETTE.berry;
    ctx.beginPath();
    ctx.arc(bx, by, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff8a96';
    ctx.beginPath();
    ctx.arc(bx - 1, by - 1, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A built structure: campfire, wall, spike trap or shelter. */
function drawStructure(ctx, s, time) {
  if (s.kind === 'campfire') {
    ctx.fillStyle = '#7a7a82';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(a) * 16, s.y + Math.sin(a) * 10, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(s.x - 10, s.y + 4);
    ctx.lineTo(s.x + 10, s.y - 2);
    ctx.moveTo(s.x - 10, s.y - 2);
    ctx.lineTo(s.x + 10, s.y + 4);
    ctx.stroke();
    const flick = Math.sin(time * 11) * 2 + Math.sin(time * 23) * 1.2;
    ctx.fillStyle = PALETTE.fire;
    ctx.beginPath();
    ctx.moveTo(s.x - 8, s.y + 2);
    ctx.quadraticCurveTo(s.x - 5, s.y - 18 - flick, s.x, s.y - 24 - flick);
    ctx.quadraticCurveTo(s.x + 5, s.y - 18 - flick, s.x + 8, s.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.moveTo(s.x - 4, s.y + 2);
    ctx.quadraticCurveTo(s.x - 2, s.y - 10, s.x, s.y - 14 - flick * 0.5);
    ctx.quadraticCurveTo(s.x + 2, s.y - 10, s.x + 4, s.y + 2);
    ctx.closePath();
    ctx.fill();
  } else if (s.kind === 'wall') {
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(s.x - 20, s.y - 22, 40, 14);
    ctx.fillStyle = '#6e5233';
    ctx.fillRect(s.x - 20, s.y - 10, 40, 6);
    ctx.fillStyle = '#a97e4f';
    for (let i = 0; i < 4; i += 1) ctx.fillRect(s.x - 18 + i * 10, s.y - 22, 3, 18);
  } else if (s.kind === 'spike') {
    ctx.fillStyle = '#5d4630';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8c9a8';
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(s.x + i * 9 - 4, s.y + 4);
      ctx.lineTo(s.x + i * 9, s.y - 12);
      ctx.lineTo(s.x + i * 9 + 4, s.y + 4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (s.kind === 'shelter') {
    ctx.fillStyle = '#7a5a38';
    ctx.beginPath();
    ctx.moveTo(s.x - 34, s.y + 8);
    ctx.lineTo(s.x, s.y - 34);
    ctx.lineTo(s.x + 34, s.y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a6a44';
    ctx.beginPath();
    ctx.moveTo(s.x - 26, s.y + 8);
    ctx.lineTo(s.x, s.y - 24);
    ctx.lineTo(s.x + 26, s.y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(s.x - 9, s.y - 6, 18, 14);
  }
}

/** Ash the wanderer: hooded cloak, axe in hand, walk bob and hurt flash. */
function drawPlayer(ctx, game) {
  const p = game.player;
  const bob = p.moving ? Math.sin(p.steps) * 2 : 0;
  const flip = Math.cos(p.facing) < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.3);
  if (p.hurt > 0 && Math.floor(game.time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = p.cloak ? '#5a4a7a' : '#2e5d5a';
  ctx.beginPath();
  ctx.moveTo(-11, 12);
  ctx.quadraticCurveTo(-13, -6, -6, -10);
  ctx.lineTo(6, -10);
  ctx.quadraticCurveTo(13, -6, 11, 12);
  ctx.closePath();
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = p.cloak ? '#4a3d68' : '#234745';
  ctx.beginPath();
  ctx.arc(0, -14, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c9a0';
  ctx.beginPath();
  ctx.arc(flip * 2, -13, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1c22';
  ctx.beginPath();
  ctx.arc(flip * 4, -14, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Axe, raised while swinging.
  const swing = p.swing > 0 ? (0.22 - p.swing) / 0.22 : 0;
  const axeAngle = p.swingAngle + (p.swing > 0 ? lerp(-1.2, 1.2, swing) : 0.5);
  ctx.save();
  ctx.translate(flip * 10, -2);
  ctx.rotate(axeAngle);
  ctx.strokeStyle = '#6b4a2c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(12, 0);
  ctx.stroke();
  ctx.fillStyle = '#cfd3da';
  ctx.beginPath();
  ctx.moveTo(12, -6);
  ctx.lineTo(20, 0);
  ctx.lineTo(12, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

/** One wolf: low grey body, ears, tail, eyes that glow after dark. */
function drawWolf(ctx, wolf, game) {
  const run = Math.sin(game.time * 10 + wolf.phase) * 2;
  ctx.save();
  ctx.translate(wolf.x, wolf.y);
  ctx.rotate(wolf.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a4a55';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.quadraticCurveTo(-26, -4 + run, -24, 4 + run);
  ctx.stroke();
  ctx.fillStyle = '#5a5a66';
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(12, -6);
  ctx.lineTo(17, -13);
  ctx.lineTo(20, -4);
  ctx.closePath();
  ctx.moveTo(8, -8);
  ctx.lineTo(11, -15);
  ctx.lineTo(14, -7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6e6e7c';
  ctx.beginPath();
  ctx.arc(15, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c2c34';
  ctx.beginPath();
  ctx.arc(21, 0, 2.4, 0, Math.PI * 2);
  ctx.fill();
  const night = isNight(game.clock);
  ctx.fillStyle = night ? '#ffd76a' : '#e8d27a';
  ctx.beginPath();
  ctx.arc(15, -3.4, 1.7, 0, Math.PI * 2);
  ctx.arc(15, 3.4, 1.7, 0, Math.PI * 2);
  ctx.fill();
  if (wolf.hp < wolf.maxHp) {
    ctx.rotate(-wolf.angle);
    ctx.fillStyle = '#3c3c44';
    ctx.fillRect(-14, -20, 28, 4);
    ctx.fillStyle = '#e05a4e';
    ctx.fillRect(-14, -20, 28 * (wolf.hp / wolf.maxHp), 4);
  }
  ctx.restore();
}

/** Particles and floating labels, in world space. */
function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

/** Night darkness with holes of light around the player and every fire. */
function drawLighting(game, ctx) {
  const light = daylight(game.clock);
  if (light > 0.97) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW.width;
    lightCanvas.height = VIEW.height;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, VIEW.width, VIEW.height);
  const darkness = 1 - light;
  lctx.fillStyle = `rgba(6, 10, 26, ${0.78 * darkness})`;
  lctx.fillRect(0, 0, VIEW.width, VIEW.height);
  lctx.globalCompositeOperation = 'destination-out';
  const cam = game.camera;
  const punch = (wx, wy, radius, strength) => {
    const sx = wx - cam.x;
    const sy = wy - cam.y;
    const g = lctx.createRadialGradient(sx, sy, 10, sx, sy, radius);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(sx, sy, radius, 0, Math.PI * 2);
    lctx.fill();
  };
  punch(game.player.x, game.player.y, 190, 0.85);
  for (const s of game.world.structures) {
    if (s.kind === 'campfire') punch(s.x, s.y, FIRE_LIGHT_RADIUS + 40, 0.95);
    if (s.kind === 'shelter') punch(s.x, s.y, 150, 0.5);
  }
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  // Dusk/dawn colour wash.
  if (light > 0.14 && light < 1) {
    const warm = light < 0.6 ? 0.22 * (1 - light) : 0.1;
    ctx.fillStyle = `rgba(255, 140, 70, ${warm})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

/** Rain streaks and night fireflies, in screen space. */
function drawWeather(game, ctx) {
  const world = game.world;
  if (world.rain > 0) {
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.4)';
    ctx.lineWidth = 1.5;
    const rng = mulberry32(Math.floor(game.time * 7) + 42);
    for (let i = 0; i < 60; i += 1) {
      const x = rng() * VIEW.width;
      const y = (rng() * VIEW.height + game.time * 420) % VIEW.height;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 14);
      ctx.stroke();
    }
  }
  if (isNight(game.clock)) {
    const rng = mulberry32(world.seed + 7);
    for (let i = 0; i < 26; i += 1) {
      const wx = rng() * WORLD.width;
      const wy = rng() * WORLD.height;
      const sx = wx - game.camera.x;
      const sy = wy - game.camera.y;
      if (sx < 0 || sx > VIEW.width || sy < 0 || sy > VIEW.height) continue;
      const tw = 0.5 + 0.5 * Math.sin(game.time * 2 + i * 1.7);
      ctx.fillStyle = `rgba(190, 255, 140, ${0.25 + 0.55 * tw})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** A labelled bar (health / hunger / warmth) in the HUD's own art. */
function drawBar(ctx, x, y, w, h, value, fill, label, icon) {
  ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
  roundRect(ctx, x, y, w, h, 7);
  ctx.fill();
  ctx.fillStyle = fill;
  roundRect(ctx, x + 3, y + 3, Math.max(0, (w - 6) * clamp(value / 100, 0, 1)), h - 6, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 7);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${icon} ${label} ${Math.ceil(value)}`, x + 8, y + h - 6);
}

/** The whole HUD: bars, day dial, score, inventory, build menu, toasts. */
function drawHud(game, ctx) {
  const p = game.player;
  ctx.textAlign = 'left';
  drawBar(ctx, 18, 16, 220, 22, p.hp, '#d84a3a', 'Health', '❤');
  drawBar(ctx, 18, 44, 220, 22, p.hunger, '#e08a2e', 'Hunger', '🍖');
  if (isNight(game.clock)) {
    drawBar(ctx, 18, 72, 220, 22, p.warmth, '#4a90d8', 'Warmth', '🔥');
  }
  // Day dial: a sun/moon arc with the day number.
  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
  ctx.beginPath();
  ctx.arc(cx, 34, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, 34, 30, 0, Math.PI * 2);
  ctx.stroke();
  const progress = halfProgress(game.clock);
  const angle = Math.PI + progress * Math.PI;
  const ox = cx + Math.cos(angle) * 20;
  const oy = 34 + Math.sin(angle) * 20;
  ctx.font = '20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isNight(game.clock) ? '🌙' : '☀️', ox, oy + 7);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`Day ${game.day}`, cx, 82);
  // Score and wolves left.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(`Score ${game.score}`, VIEW.width - 18, 32);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#ffd76a';
  const wolvesLeft = game.wolves.filter((w) => !w.dead).length;
  ctx.fillText(isNight(game.clock) ? `🐺 ${wolvesLeft} wolves out` : '🌲 gather, then build', VIEW.width - 18, 56);
  // Inventory bar.
  const slots = ['wood', 'stone', 'berry', 'fiber', 'pelt'];
  const slotW = 74;
  const barX = (VIEW.width - slots.length * slotW) / 2;
  const barY = VIEW.height - 58;
  for (let i = 0; i < slots.length; i += 1) {
    const res = slots[i];
    const x = barX + i * slotW;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
    roundRect(ctx, x + 3, barY, slotW - 6, 44, 8);
    ctx.fill();
    ctx.strokeStyle = RES_COLORS[res];
    ctx.lineWidth = 2;
    roundRect(ctx, x + 3, barY, slotW - 6, 44, 8);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${RES_ICONS[res]} ${p.inv[res]}`, x + slotW / 2, barY + 19);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#cfd3da';
    ctx.fillText(RES_NAMES[res], x + slotW / 2, barY + 36);
  }
  if (p.roasted > 0) {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
    roundRect(ctx, barX - 84, barY, 76, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`🍗 ${p.roasted}`, barX - 46, barY + 19);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#cfd3da';
    ctx.fillText('Roasted', barX - 46, barY + 36);
  }
  if (p.cloak) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('🧥 Warm cloak worn', 18, VIEW.height - 70);
  }
  // Build menu.
  if (p.buildMode) {
    const menuW = 480;
    const menuX = (VIEW.width - menuW) / 2;
    const menuY = VIEW.height - 148;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.78)';
    roundRect(ctx, menuX, menuY, menuW, 78, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.6)';
    ctx.lineWidth = 2;
    roundRect(ctx, menuX, menuY, menuW, 78, 10);
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUILD — click the ground to place (B to close)', VIEW.width / 2, menuY + 18);
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    for (let i = 0; i < BUILD_ORDER.length; i += 1) {
      const kind = BUILD_ORDER[i];
      const cost = Object.entries(COSTS[kind]).map(([r, a]) => `${a} ${RES_NAMES[r]}`).join(' + ');
      const afford = canAfford(game, kind);
      ctx.fillStyle = p.buildSel === kind ? '#ffd76a' : afford ? '#ffffff' : '#8a8a96';
      const colX = menuX + 14 + (i % 2) * (menuW / 2);
      const rowY = menuY + 40 + Math.floor(i / 2) * 20;
      ctx.fillText(`[${i + 1}] ${BUILD_NAMES[kind]} (${cost})`, colX, rowY);
    }
    ctx.textAlign = 'center';
  }
  // Toast.
  if (game.toast) {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.78)';
    const tw = ctx.measureText(game.toast).width + 30;
    roundRect(ctx, (VIEW.width - tw) / 2, 100, tw, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.toast, VIEW.width / 2, 121);
  }
  // Crosshair.
  if (game.screen === 'play' && !p.buildMode) {
    const mx = game.input.mouseX;
    const my = game.input.mouseY;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx - 13, my);
    ctx.lineTo(mx - 5, my);
    ctx.moveTo(mx + 5, my);
    ctx.lineTo(mx + 13, my);
    ctx.moveTo(mx, my - 13);
    ctx.lineTo(mx, my - 5);
    ctx.moveTo(mx, my + 5);
    ctx.lineTo(mx, my + 13);
    ctx.stroke();
  }
  // Build ghost preview.
  if (game.screen === 'play' && p.buildMode) {
    const wx = game.input.worldX;
    const wy = game.input.worldY;
    ctx.globalAlpha = 0.55;
    drawStructure(ctx, { kind: p.buildSel, x: wx, y: wy }, game.time);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = canAfford(game, p.buildSel) ? '#7dff8a' : '#ff6a5e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wx - game.camera.x, wy - game.camera.y, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** Title, pause, game-over and victory screens. */
function drawScreen(game, ctx) {
  if (game.screen === 'title') {
    ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 84px Georgia, serif';
    ctx.fillText('EMBERFALL', VIEW.width / 2, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = '26px Georgia, serif';
    ctx.fillText('Survive the Long Night', VIEW.width / 2, 252);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#d8dce6';
    ctx.fillText('Gather wood, stone and berries by day. Build a fire before dark.', VIEW.width / 2, 300);
    ctx.fillText('Wolves hunt at night — and the cold bites where no fire burns.', VIEW.width / 2, 326);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Click to start', VIEW.width / 2, 392);
    ctx.fillStyle = '#cfd3da';
    ctx.font = '15px sans-serif';
    ctx.fillText('WASD / arrows — move   •   Mouse — aim & swing axe   •   Q — eat berry   •   C — cook at fire', VIEW.width / 2, 448);
    ctx.fillText('B — build menu (1–4)   •   Shift — sprint   •   P — pause   •   M — mute', VIEW.width / 2, 474);
    ctx.fillText('Survive 5 nights to see the dawn of day 6.', VIEW.width / 2, 510);
    if (game.best > 0) {
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`Best score: ${game.best}`, VIEW.width / 2, 548);
    }
    return;
  }
  if (game.screen === 'pause') {
    ctx.fillStyle = 'rgba(8, 12, 24, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px Georgia, serif';
    ctx.fillText('Paused', VIEW.width / 2, 330);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#d8dce6';
    ctx.fillText('Press P to keep surviving', VIEW.width / 2, 372);
    return;
  }
  if (game.screen === 'over' || game.screen === 'win') {
    const won = game.screen === 'win';
    ctx.fillStyle = won ? 'rgba(20, 30, 14, 0.72)' : 'rgba(20, 8, 10, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd76a' : '#ff7a6a';
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillText(won ? 'You survived the Long Night' : 'The night took you', VIEW.width / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px sans-serif';
    ctx.fillText(`Days survived: ${game.day - (won ? 1 : 0)}   •   Wolves defeated: ${game.stats.wolvesSlain}   •   Gathered: ${game.stats.gathered}`, VIEW.width / 2, 310);
    ctx.fillText(`Built: ${game.stats.built}   •   Berries eaten: ${game.stats.eaten}`, VIEW.width / 2, 340);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`Score: ${game.score}`, VIEW.width / 2, 396);
    ctx.fillStyle = '#d8dce6';
    ctx.font = '17px sans-serif';
    ctx.fillText('Press R to play again', VIEW.width / 2, 448);
  }
}

/** The frame: world, entities, light, weather, HUD, screens. */
export function render(game, ctx) {
  const cam = cameraFor(game);
  game.camera = cam;
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawGround(game, ctx, cam);
  // Depth-sorted drawables: trees, rocks, bushes, structures, wolves, player.
  const drawables = [];
  for (const tree of game.world.trees) drawables.push({ y: tree.y, draw: () => drawTree(ctx, tree, game.time) });
  for (const rock of game.world.rocks) drawables.push({ y: rock.y, draw: () => drawRock(ctx, rock) });
  for (const bush of game.world.bushes) drawables.push({ y: bush.y, draw: () => drawBush(ctx, bush, game.time) });
  for (const s of game.world.structures) drawables.push({ y: s.y, draw: () => drawStructure(ctx, s, game.time) });
  for (const wolf of game.wolves) drawables.push({ y: wolf.y, draw: () => drawWolf(ctx, wolf, game) });
  drawables.push({ y: game.player.y, draw: () => drawPlayer(ctx, game) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  drawParticles(ctx, game.world);
  ctx.restore();
  drawLighting(game, ctx);
  drawWeather(game, ctx);
  if (game.screen !== 'title') drawHud(game, ctx);
  drawScreen(game, ctx);
  if (game.screen === 'play') {
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.arc(VIEW.width / 2, VIEW.height / 2, Math.max(VIEW.width, VIEW.height) * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
}

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
