// Tumbleworks world: what lives in the yard — spawning parts, the demo tower and cart,
// and the score the sandbox keeps (parts built, best height, impacts).
import { makeBox, makeCircle, makeConstraint, setPinned, WORLD_W, GROUND_Y } from './physics.js';

export const PALETTE = {
  crate: '#c98f4e', crateDark: '#a06f36', plank: '#d9a75f', plankDark: '#b4833f',
  ball: '#e8b64c', wheel: '#3e4c5e', wheelHub: '#d8dee8', balloon: '#e4576b',
  steel: '#7d8aa0', heavy: '#5b6472',
};

export function newWorld() {
  return {
    bodies: [], constraints: [], particles: [],
    bestHeight: 0, partsBuilt: 0, impacts: 0, collapses: 0,
    time: 0, seed: 1, cartDrive: false,
  };
}

export function addBody(world, body) {
  world.bodies.push(body);
  world.partsBuilt++;
  return body;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.constraints = world.constraints.filter((c) => c.a !== body && c.b !== body);
}

export function clearWorld(world) {
  world.bodies = [];
  world.constraints = [];
  world.particles = [];
  world.partsBuilt = 0;
  world.impacts = 0;
  world.collapses = 0;
  world.bestHeight = 0;
  world.cartDrive = false;
}

/** A wooden crate, the sandbox's basic building block. */
export function spawnCrate(world, x, y, size = 54) {
  return addBody(world, makeBox(x, y, size, size, {
    color: PALETTE.crate, material: 'crate', friction: 0.65, restitution: 0.05,
  }));
}

/** A bouncy ball. */
export function spawnBall(world, x, y, r = 26) {
  return addBody(world, makeCircle(x, y, r, {
    color: PALETTE.ball, material: 'ball', friction: 0.35, restitution: 0.55,
  }));
}

/** A long wooden plank, joined to whatever it touches by pin joints when built in a stack. */
export function spawnPlank(world, x, y, len = 150) {
  return addBody(world, makeBox(x, y, len, 16, {
    color: PALETTE.plank, material: 'plank', friction: 0.7, restitution: 0.05,
  }));
}

/** A wheel; give it drive and it rolls under motor torque. */
export function spawnWheel(world, x, y, r = 30) {
  const wheel = makeCircle(x, y, r, {
    color: PALETTE.wheel, material: 'wheel', friction: 0.9, restitution: 0.2, wheel: true,
  });
  wheel.motor = 9;
  return addBody(world, wheel);
}

/** A helium balloon that floats up and tugs at whatever holds it. */
export function spawnBalloon(world, x, y) {
  const balloon = makeCircle(x, y, 24, {
    color: PALETTE.balloon, material: 'balloon', friction: 0.2, restitution: 0.4,
    balloon: true, density: 0.25,
  });
  return addBody(world, balloon);
}

/** A heavy steel wrecking ball, for knocking towers down. */
export function spawnWrecker(world, x, y, r = 40, density = 3.2) {
  return addBody(world, makeCircle(x, y, r, {
    color: PALETTE.heavy, material: 'steel', friction: 0.3, restitution: 0.15, density,
  }));
}

/** A wheeled cart: a plank chassis on two motor wheels, held by axle constraints. */
export function spawnCart(world, x, y) {
  const chassis = makeBox(x, y - 26, 150, 18, {
    color: PALETTE.plank, material: 'plank', friction: 0.6,
  });
  addBody(world, chassis);
  const wl = spawnWheel(world, x - 52, y, 30);
  const wr = spawnWheel(world, x + 52, y, 30);
  wl.drive = true; wr.drive = true;
  world.constraints.push(makeConstraint(chassis, wl, -52, 9, 0, 0));
  world.constraints.push(makeConstraint(chassis, wr, 52, 9, 0, 0));
  // A crate riding in the cart's bed, so a crash spills cargo.
  const cargo = spawnCrate(world, x, y - 62, 40);
  cargo.color = '#7fb069';
  return { chassis, wl, wr, cargo };
}

/** The demo: a crate-and-plank tower on the left, a ramp, and a cart ready to launch. */
export function buildDemoTower(world) {
  const baseX = 330, floor = GROUND_Y;
  const s = 54;
  // Exact stacking: each layer rests on the one below, so the tower stands still.
  // Row 1 crates centre floor-27, tops floor-54; plank 1 centre floor-62, top floor-70;
  // row 2 crates centre floor-97, tops floor-124; plank 2 centre floor-132, top floor-140;
  // row 3 crate centre floor-167, top floor-194; ball centre floor-218.
  for (let i = 0; i < 3; i++) spawnCrate(world, baseX + (i - 1) * (s + 2), floor - s / 2);
  const p1 = spawnPlank(world, baseX, floor - s - 8, 200);
  p1.angle = 0;
  for (let i = 0; i < 2; i++) spawnCrate(world, baseX + (i - 0.5) * (s + 2), floor - s - 16 - s / 2);
  const p2 = spawnPlank(world, baseX, floor - s * 2 - 24, 160);
  p2.angle = 0;
  spawnCrate(world, baseX, floor - s * 2 - 32 - s / 2);
  spawnBall(world, baseX, floor - s * 3 - 32 - 24, 24);
  // A leaning plank ladder against the tower's side, pinned so it never slips.
  // Its foot rests on the ground clear of the tower's crates.
  const lean = spawnPlank(world, 520, 650, 190);
  lean.angle = -0.6;
  setPinned(lean, true);
  // Ramp on the right for the cart: its low end is buried in the dirt so the cart
  // rolls up a smooth slope instead of hitting a step, then launches off the top.
  const ramp = spawnPlank(world, 920, 690, 260);
  ramp.angle = -0.3;
  setPinned(ramp, true);
  const cart = spawnCart(world, 700, floor - 30);
  cart.wl.drive = false; cart.wr.drive = false;
  // Two balloons tied to the tower top, bobbing above it.
  spawnBalloon(world, baseX - 70, floor - 260);
  spawnBalloon(world, baseX + 80, floor - 300);
  return cart;
}

/** Drop the wrecker and send the cart rolling: the collapse the play shot catches mid-air. */
export function triggerCollapse(world, cart) {
  // A big heavy ball from high up: it punches through the tower's top instead of
  // bouncing off the ball that crowns it.
  spawnWrecker(world, 330, 30, 46, 5);
  if (cart) { cart.wl.drive = true; cart.wr.drive = true; }
  world.cartDrive = true;
}

/** Count a collapse when a tall stack's pieces suddenly fall a long way. */
export function watchCollapses(world, before) {
  let fallen = 0;
  for (const b of world.bodies) {
    if (b.pinned) continue;
    if (b.y - (before.get(b.id) ?? b.y) > 90) fallen++;
  }
  if (fallen >= 3) world.collapses++;
  return fallen;
}

/** Snapshot every body's height so the collapse watcher can compare later. */
export function snapshotHeights(world) {
  const map = new Map();
  for (const b of world.bodies) map.set(b.id, b.y);
  return map;
}
