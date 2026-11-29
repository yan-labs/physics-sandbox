// Tumbleworks render: everything on screen is drawn in code — sky, yard, materials,
// impact dust and the goal line. No image, font or sound is loaded from anywhere.
import { WORLD_W, WORLD_H, GROUND_Y, localToWorld } from './physics.js';

const GOAL_Y = GROUND_Y - 300; // the gold line: stack above it to beat the sandbox

/** Impact dust puffs, spawned by the physics step and drawn fading out. */
export function spawnDust(world, x, y, strength, rand) {
  const n = Math.min(10, 2 + Math.floor(strength / 220));
  for (let i = 0; i < n; i++) {
    world.particles.push({
      x, y, vx: (rand() - 0.5) * 160, vy: -rand() * 140 - 20,
      life: 0.5 + rand() * 0.4, max: 0.9, size: 3 + rand() * 5,
    });
  }
  if (world.particles.length > 220) world.particles.splice(0, world.particles.length - 220);
}

export function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.vx *= (1 - 2 * dt);
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

function drawSky(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#2b3a67');
  sky.addColorStop(0.55, '#7a6a9a');
  sky.addColorStop(0.8, '#e08a5a');
  sky.addColorStop(1, '#f2b879');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Low sun and a few drifting clouds.
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath(); ctx.arc(1060, 150, 46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (const [x, y, w] of [[180, 120, 150], [520, 90, 190], [880, 200, 130]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 40, y + 10, w / 3, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#4a4a72';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(220, GROUND_Y - 120, 480, GROUND_Y - 30);
  ctx.quadraticCurveTo(760, GROUND_Y - 150, 1040, GROUND_Y - 40);
  ctx.quadraticCurveTo(1180, GROUND_Y - 90, WORLD_W, GROUND_Y - 20);
  ctx.lineTo(WORLD_W, GROUND_Y);
  ctx.closePath(); ctx.fill();
}

function drawYard(ctx, time) {
  // Floor: packed dirt with a grass lip and a measuring ruler up the left side.
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 6);
  ctx.fillStyle = '#5d9c4a';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let x = 24; x < WORLD_W; x += 64) ctx.fillRect(x, GROUND_Y + 26, 26, 3);
  // The gold goal line: stack a part above it.
  ctx.strokeStyle = '#ffd34d';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath(); ctx.moveTo(0, GOAL_Y); ctx.lineTo(WORLD_W, GOAL_Y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('★ GOAL LINE — stack above this', 70, GOAL_Y - 10);
  // Height ruler.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '12px system-ui, sans-serif';
  for (let m = 1; m <= 5; m++) {
    const y = GROUND_Y - m * 60;
    ctx.fillRect(8, y, 14, 2);
    ctx.fillText(`${m}m`, 26, y + 4);
  }
  void time;
}

function drawCrate(ctx, b) {
  const hw = b.w / 2, hh = b.h / 2;
  ctx.fillStyle = b.color;
  ctx.fillRect(-hw, -hh, b.w, b.h);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-hw + 1, -hh + 1, b.w - 2, b.h - 2);
  // Cross planks and nails: the crate reads as wood, not a flat square.
  ctx.strokeStyle = 'rgba(90,55,20,0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-hw + 4, -hh + 4); ctx.lineTo(hw - 4, hh - 4);
  ctx.moveTo(hw - 4, -hh + 4); ctx.lineTo(-hw + 4, hh - 4);
  ctx.stroke();
  ctx.fillStyle = 'rgba(60,35,10,0.7)';
  for (const [x, y] of [[-hw + 7, -hh + 7], [hw - 7, -hh + 7], [-hw + 7, hh - 7], [hw - 7, hh - 7]]) {
    ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlank(ctx, b) {
  const hw = b.w / 2, hh = b.h / 2;
  ctx.fillStyle = b.color;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, b.w, b.h, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,55,20,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Wood grain along the length.
  ctx.strokeStyle = 'rgba(120,75,25,0.45)';
  ctx.lineWidth = 1.5;
  for (const off of [-4, 0, 4]) {
    ctx.beginPath();
    ctx.moveTo(-hw + 8, off);
    ctx.quadraticCurveTo(0, off + 3, hw - 8, off);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(60,35,10,0.7)';
  ctx.beginPath(); ctx.arc(-hw + 9, 0, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hw - 9, 0, 2.5, 0, Math.PI * 2); ctx.fill();
}

function drawBall(ctx, b) {
  const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.4, b.r * 0.1, 0, 0, b.r);
  grad.addColorStop(0, '#ffe9a8');
  grad.addColorStop(0.35, b.color);
  grad.addColorStop(1, '#8a6a1f');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, b.r * 0.55, -2.4, -1.2); ctx.stroke();
}

function drawSteel(ctx, b) {
  const grad = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.35, b.r * 0.1, 0, 0, b.r);
  grad.addColorStop(0, '#cdd6e4');
  grad.addColorStop(0.5, b.color);
  grad.addColorStop(1, '#2e3440');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Rivets around the rim.
  ctx.fillStyle = 'rgba(20,24,32,0.6)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + b.angle;
    ctx.beginPath(); ctx.arc(Math.cos(a) * b.r * 0.8, Math.sin(a) * b.r * 0.8, 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWheel(ctx, b) {
  ctx.fillStyle = '#22262e';
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = b.color;
  ctx.beginPath(); ctx.arc(0, 0, b.r * 0.82, 0, Math.PI * 2); ctx.fill();
  // Spokes, so the spin reads on screen.
  ctx.strokeStyle = '#d8dee8';
  ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * b.r * 0.72, Math.sin(a) * b.r * 0.72);
    ctx.stroke();
  }
  ctx.fillStyle = '#d8dee8';
  ctx.beginPath(); ctx.arc(0, 0, b.r * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22262e';
  ctx.beginPath(); ctx.arc(0, 0, b.r * 0.1, 0, Math.PI * 2); ctx.fill();
}

function drawBalloon(ctx, b) {
  // String hangs below the balloon, swaying with its tilt.
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, b.r * 0.8);
  ctx.quadraticCurveTo(Math.sin(b.angle * 3) * 8, b.r + 26, 0, b.r + 52);
  ctx.stroke();
  const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.4, b.r * 0.1, 0, 0, b.r * 1.05);
  grad.addColorStop(0, '#ff9aa8');
  grad.addColorStop(0.5, b.color);
  grad.addColorStop(1, '#8f2436');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, b.r * 0.92, b.r * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-b.r * 0.35, -b.r * 0.45, b.r * 0.22, b.r * 0.32, -0.4, 0, Math.PI * 2); ctx.fill();
  // Knot at the bottom.
  ctx.fillStyle = '#8f2436';
  ctx.beginPath(); ctx.moveTo(-6, b.r * 0.95); ctx.lineTo(6, b.r * 0.95); ctx.lineTo(0, b.r * 1.18); ctx.closePath(); ctx.fill();
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  // Speed streaks: fast parts blur forward, so motion reads in a still frame.
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 420) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-b.vx * 0.05, -b.vy * 0.05);
    ctx.lineTo(-b.vx * 0.12, -b.vy * 0.12);
    ctx.stroke();
  }
  if (b.material === 'crate') drawCrate(ctx, b);
  else if (b.material === 'plank') drawPlank(ctx, b);
  else if (b.material === 'ball') drawBall(ctx, b);
  else if (b.material === 'steel') drawSteel(ctx, b);
  else if (b.material === 'wheel') drawWheel(ctx, b);
  else if (b.material === 'balloon') drawBalloon(ctx, b);
  else { ctx.fillStyle = b.color; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); }
  ctx.restore();
  if (b.pinned) {
    // A drawn pin marker on frozen parts (no emoji: it renders as a blob at small sizes),
    // sitting just above the part's own top edge.
    const top = b.shape === 'circle' ? b.r : b.h / 2;
    ctx.save();
    ctx.translate(b.x, b.y - top - 14);
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.arc(0, -3, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(4, 2); ctx.lineTo(0, 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5b4636';
    ctx.beginPath(); ctx.arc(0, -3, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

/** Draw the whole yard: sky, goal line, constraints, bodies, dust and the spawn ghost. */
export function renderWorld(ctx, world, ghost, grabbed) {
  drawSky(ctx);
  drawYard(ctx, world.time);
  // Axle and joint lines, so carts and pinned planks read as built things.
  ctx.strokeStyle = 'rgba(20,20,30,0.55)';
  ctx.lineWidth = 3;
  for (const c of world.constraints) {
    const a = localToWorld(c.a, c.ax, c.ay);
    const b = localToWorld(c.b, c.bx, c.by);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.fillStyle = '#22262e';
    ctx.beginPath(); ctx.arc(a.x, a.y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  for (const b of world.bodies) drawBody(ctx, b);
  // Dust.
  for (const p of world.particles) {
    ctx.fillStyle = `rgba(214,186,150,${Math.max(0, p.life / p.max) * 0.8})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  if (grabbed) {
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(grabbed.x, grabbed.y, grabbed.r + 8, 0, Math.PI * 2); ctx.stroke();
  }
  if (ghost) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle ?? 0);
    ctx.fillStyle = ghost.color;
    if (ghost.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, ghost.r, 0, Math.PI * 2); ctx.fill(); }
    else ctx.fillRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(ghost.x, ghost.y, (ghost.r ?? ghost.w / 2) + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}
