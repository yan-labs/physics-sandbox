// Tumbleworks physics: a small impulse-based 2D rigid-body engine written for this game.
// Bodies are circles or boxes. Collisions use SAT (box-box), closest-point (circle-box) and
// plain distance (circle-circle), resolved with impulses, friction and positional correction.
// Planks and carts are held together by distance constraints between anchor points, wheels
// get motor torque, balloons get buoyancy. Everything is deterministic for a fixed step.
let nextId = 1;

export const WORLD_W = 1280;
export const WORLD_H = 800;
export const GROUND_Y = 712; // top of the yard floor
export const GRAVITY = 980; // px / s^2

/** A seeded generator so staged screenshots replay the same scene every time. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCircle(x, y, r, opts = {}) {
  const density = opts.density ?? 1;
  const mass = Math.PI * r * r * density * 0.001;
  return {
    id: nextId++, shape: 'circle', x, y, vx: 0, vy: 0, angle: 0, angVel: 0,
    r, w: r * 2, h: r * 2, mass, invMass: 1 / mass,
    inertia: 0.5 * mass * r * r, invInertia: 1 / (0.5 * mass * r * r),
    restitution: opts.restitution ?? 0.25, friction: opts.friction ?? 0.4,
    color: opts.color ?? '#e8b64c', material: opts.material ?? 'ball',
    pinned: false, balloon: !!opts.balloon, wheel: !!opts.wheel,
    motor: 0, drive: false, label: opts.label ?? '', born: opts.born ?? 0,
  };
}

export function makeBox(x, y, w, h, opts = {}) {
  const density = opts.density ?? 1;
  const mass = w * h * density * 0.001;
  return {
    id: nextId++, shape: 'box', x, y, vx: 0, vy: 0, angle: 0, angVel: 0,
    r: Math.hypot(w, h) / 2, w, h, mass, invMass: 1 / mass,
    inertia: mass * (w * w + h * h) / 12, invInertia: 12 / (mass * (w * w + h * h)),
    restitution: opts.restitution ?? 0.05, friction: opts.friction ?? 0.6,
    color: opts.color ?? '#c98f4e', material: opts.material ?? 'crate',
    pinned: false, balloon: false, wheel: false,
    motor: 0, drive: false, label: opts.label ?? '', born: opts.born ?? 0,
  };
}

/** Pin a body in place (freeze tool): it becomes static until unpinned. */
export function setPinned(body, pinned) {
  body.pinned = pinned;
  body.invMass = pinned ? 0 : 1 / body.mass;
  body.invInertia = pinned ? 0 : 1 / body.inertia;
  if (pinned) { body.vx = 0; body.vy = 0; body.angVel = 0; }
}

/** A distance constraint between two anchor points on two bodies (plank joints, cart axles). */
export function makeConstraint(a, b, ax, ay, bx, by) {
  const wa = localToWorld(a, ax, ay);
  const wb = localToWorld(b, bx, by);
  return { a, b, ax, ay, bx, by, rest: Math.hypot(wb.x - wa.x, wb.y - wa.y) };
}

export function localToWorld(body, lx, ly) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

export function worldToLocal(body, wx, wy) {
  const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
  const dx = wx - body.x, dy = wy - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

function boxCorners(body) {
  const hw = body.w / 2, hh = body.h / 2;
  return [
    localToWorld(body, -hw, -hh), localToWorld(body, hw, -hh),
    localToWorld(body, hw, hh), localToWorld(body, -hw, hh),
  ];
}

function axesOf(body) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function project(corners, axis) {
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function overlap(a, b) { return Math.min(a.max, b.max) - Math.max(a.min, b.min); }

/** Resolve one contact: positional correction plus normal + friction impulses. */
function resolveContact(a, b, nx, ny, px, py, pen, onImpact) {
  const rax = px - a.x, ray = py - a.y;
  const rbx = px - b.x, rby = py - b.y;
  const rnA = rax * ny - ray * nx;
  const rnB = rbx * ny - rby * nx;
  const kn = a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (kn === 0) return;
  // Positional correction (split by inverse mass, with a little slop).
  const percent = 0.8, slop = 0.5;
  const corr = Math.max(pen - slop, 0) * percent / kn;
  a.x -= nx * corr * a.invMass; a.y -= ny * corr * a.invMass;
  b.x += nx * corr * b.invMass; b.y += ny * corr * b.invMass;
  a.angle -= corr * a.invInertia * rnA * 0; // rotation handled by the impulse below
  const rvx = (b.vx + -b.angVel * rby) - (a.vx + -a.angVel * ray);
  const rvy = (b.vy + b.angVel * rbx) - (a.vy + a.angVel * rax);
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const rest = Math.min(a.restitution, b.restitution);
    const jn = -(1 + rest) * vn / kn;
    const ix = jn * nx, iy = jn * ny;
    applyImpulse(a, -ix, -iy, rax, ray);
    applyImpulse(b, ix, iy, rbx, rby);
    if (onImpact && jn > 260) onImpact(px, py, jn);
    // Friction, clamped by the normal impulse.
    const tx = -ny, ty = nx;
    const rtA = rax * ty - ray * tx, rtB = rbx * ty - rby * tx;
    const kt = a.invMass + b.invMass + a.invInertia * rtA * rtA + b.invInertia * rtB * rtB;
    const vt = rvx * tx + rvy * ty;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / kt;
    jt = Math.max(-mu * jn, Math.min(mu * jn, jt));
    applyImpulse(a, -jt * tx, -jt * ty, rax, ray);
    applyImpulse(b, jt * tx, jt * ty, rbx, rby);
  }
}

function applyImpulse(body, ix, iy, rx, ry) {
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  body.angVel += body.invInertia * (rx * iy - ry * ix);
}

function collideCircleCircle(a, b, onImpact) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy), min = a.r + b.r;
  if (dist >= min || dist === 0) return;
  const nx = dx / dist, ny = dy / dist;
  resolveContact(a, b, nx, ny, a.x + nx * a.r, a.y + ny * a.r, min - dist, onImpact);
}

function collideCircleBox(circle, box, onImpact) {
  const local = worldToLocal(box, circle.x, circle.y);
  const hw = box.w / 2, hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, local.x));
  const cy = Math.max(-hh, Math.min(hh, local.y));
  const inside = cx === local.x && cy === local.y;
  let nx, ny, pen, px, py;
  if (inside) {
    // Circle centre inside the box: push out along the smallest penetration axis.
    const dx = hw - Math.abs(local.x), dy = hh - Math.abs(local.y);
    if (dx < dy) { nx = local.x >= 0 ? 1 : -1; ny = 0; pen = dx + circle.r; }
    else { nx = 0; ny = local.y >= 0 ? 1 : -1; pen = dy + circle.r; }
    const w = localToWorld(box, nx, ny);
    nx = w.x - box.x; ny = w.y - box.y;
    const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
    px = circle.x; py = circle.y;
  } else {
    const wp = localToWorld(box, cx, cy);
    const dx = circle.x - wp.x, dy = circle.y - wp.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= circle.r || dist === 0) return;
    nx = dx / dist; ny = dy / dist; pen = circle.r - dist;
    px = wp.x; py = wp.y;
  }
  resolveContact(box, circle, nx, ny, px, py, pen, onImpact);
}

function collideBoxBox(a, b, onImpact) {
  const ca = boxCorners(a), cb = boxCorners(b);
  const axes = [...axesOf(a), ...axesOf(b)];
  let minPen = Infinity, bestAxis = null;
  for (const axis of axes) {
    const pa = project(ca, axis), pb = project(cb, axis);
    const ov = overlap(pa, pb);
    if (ov <= 0) return;
    if (ov < minPen) { minPen = ov; bestAxis = axis; }
  }
  // Normal must point from a to b.
  let nx = bestAxis.x, ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact manifold: the two ends of the overlap segment along the tangent. A stack
  // pushes at both ends of the shared face, so no single corner can spin it over.
  // (One averaged point would sit outside a narrow crate under a long plank.)
  const tx = -ny, ty = nx;
  const support = (corners, dir) => {
    let best = -Infinity;
    for (const p of corners) { const d = p.x * dir.x + p.y * dir.y; if (d > best) best = d; }
    const pts = corners.filter((p) => p.x * dir.x + p.y * dir.y >= best - 0.5);
    return { pts, centre: { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length } };
  };
  const supA = support(ca, { x: nx, y: ny });
  const supB = support(cb, { x: -nx, y: -ny });
  const along = (p) => p.x * tx + p.y * ty;
  const aMin = Math.min(...supA.pts.map(along)), aMax = Math.max(...supA.pts.map(along));
  const bMin = Math.min(...supB.pts.map(along)), bMax = Math.max(...supB.pts.map(along));
  const lo = Math.max(aMin, bMin), hi = Math.min(aMax, bMax);
  const mid = { x: (supA.centre.x + supB.centre.x) / 2, y: (supA.centre.y + supB.centre.y) / 2 };
  const midS = along(mid);
  const ends = lo >= hi - 1 ? [(lo + hi) / 2] : [lo + 1, hi - 1];
  for (const s of ends) {
    const px = mid.x + tx * (s - midS), py = mid.y + ty * (s - midS);
    resolveContact(a, b, nx, ny, px, py, minPen, onImpact);
  }
}

function solveConstraint(c) {
  const a = c.a, b = c.b;
  const wa = localToWorld(a, c.ax, c.ay);
  const wb = localToWorld(b, c.bx, c.by);
  let dx = wb.x - wa.x, dy = wb.y - wa.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  dx /= dist; dy /= dist;
  const err = dist - c.rest;
  const rax = wa.x - a.x, ray = wa.y - a.y;
  const rbx = wb.x - b.x, rby = wb.y - b.y;
  const rnA = rax * dy - ray * dx, rnB = rbx * dy - rby * dx;
  const k = a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (k === 0) return;
  const lambda = err / k;
  const cx = lambda * dx, cy = lambda * dy;
  a.x += cx * a.invMass; a.y += cy * a.invMass;
  b.x -= cx * b.invMass; b.y -= cy * b.invMass;
  a.angle += a.invInertia * (rax * cy - ray * cx);
  b.angle -= b.invInertia * (rbx * cy - rby * cx);
}

function collideBounds(body, onImpact) {
  const floor = GROUND_Y;
  if (body.shape === 'circle') {
    if (body.y + body.r > floor) {
      body.y = floor - body.r;
      if (body.vy > 120 && onImpact) onImpact(body.x, floor, body.vy * body.mass * 0.01);
      body.vy = body.vy > 0 ? -body.vy * body.restitution : body.vy;
      body.vx *= 0.995;
      body.angVel *= 0.99;
    }
    if (body.x - body.r < 8) { body.x = 8 + body.r; body.vx = Math.abs(body.vx) * body.restitution; }
    if (body.x + body.r > WORLD_W - 8) { body.x = WORLD_W - 8 - body.r; body.vx = -Math.abs(body.vx) * body.restitution; }
    if (body.y - body.r < 8) { body.y = 8 + body.r; body.vy = Math.abs(body.vy) * 0.2; }
  } else {
    // Approximate the box by its bounding circle for the walls, then clamp corners to the floor.
    const corners = boxCorners(body);
    let deepest = -Infinity;
    for (const p of corners) if (p.y > deepest) deepest = p.y;
    if (deepest > floor) {
      const push = deepest - floor;
      body.y -= push;
      if (body.vy > 120 && onImpact) onImpact(body.x, floor, body.vy * body.mass * 0.01);
      if (body.vy > 0) body.vy = -body.vy * body.restitution;
      body.vx *= 0.995;
      body.angVel *= 0.98;
    }
    if (body.x < 8 + body.r * 0.4) { body.x = 8 + body.r * 0.4; body.vx = Math.abs(body.vx) * 0.2; }
    if (body.x > WORLD_W - 8 - body.r * 0.4) { body.x = WORLD_W - 8 - body.r * 0.4; body.vx = -Math.abs(body.vx) * 0.2; }
  }
}

/**
 * Advance the world one fixed step. `env` carries gravity scale, wind (-1..1) and a
 * callback for impact sparks. Substeps keep fast wheels and stacked crates stable.
 */
export function stepWorld(world, dt, env) {
  const sub = 3;
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const b of world.bodies) {
      if (b.pinned) continue;
      b.vy += GRAVITY * (env.gravity ?? 1) * h;
      if (b.balloon) {
        // Buoyancy: balloons float up against gravity, with heavy air drag.
        b.vy -= GRAVITY * 1.35 * h;
        b.vx *= (1 - 1.6 * h);
        b.vy *= (1 - 0.9 * h);
        if (b.vy < -90) b.vy = -90;
      }
      if (env.wind) b.vx += env.wind * 60 * h;
      if (b.wheel && b.drive) {
        // Motor torque spins the wheel toward its target spin, and a drive force
        // pushes it toward its rolling speed: contact friction alone is too weak
        // to haul the chassis, so the motor does the hauling, like a real drive.
        const target = b.motor || 6;
        b.angVel += Math.max(-2.4, Math.min(2.4, (target - b.angVel) * 3 * h));
        const targetVx = target * b.r;
        b.vx += (targetVx - b.vx) * Math.min(1, 2.5 * h);
        // Stop driving once the cart reaches the far wall, so it parks instead
        // of grinding against it forever.
        if (b.x > WORLD_W - 130) b.drive = false;
      }
      b.vx *= (1 - 0.02 * h);
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.angVel * h;
      b.angVel *= (1 - 0.15 * h);
    }
    for (let i = 0; i < 3; i++) for (const c of world.constraints) solveConstraint(c);
    // Several passes over every contact each substep: one pass leaves a stack
    // sinking (each layer only takes half the impulse), repeated passes let the
    // ground's push travel back up through the crates and hold the tower still.
    for (let iter = 0; iter < 4; iter++) {
      const bodies = world.bodies;
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i], b = bodies[j];
          if (a.pinned && b.pinned) continue;
          // Cheap broad phase: bounding circles.
          const dx = b.x - a.x, dy = b.y - a.y;
          const rr = a.r + b.r;
          if (dx * dx + dy * dy > rr * rr) continue;
          if (a.shape === 'circle' && b.shape === 'circle') collideCircleCircle(a, b, env.onImpact);
          else if (a.shape === 'circle') collideCircleBox(a, b, env.onImpact);
          else if (b.shape === 'circle') collideCircleBox(b, a, env.onImpact);
          else collideBoxBox(a, b, env.onImpact);
        }
      }
      for (const b of bodies) if (!b.pinned) collideBounds(b, env.onImpact);
    }
  }
  // Track the best height any built part reached above the floor (the sandbox's goal
  // line). Wreckers and balloons don't count: only what the player built.
  for (const b of world.bodies) {
    if (b.material === 'steel' || b.balloon) continue;
    const top = GROUND_Y - (b.y - b.r);
    if (top > world.bestHeight) world.bestHeight = top;
  }
}
