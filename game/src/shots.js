// Tumbleworks staged shots: ?shot=start / play / end with a fixed seed, so every
// screenshot is a deterministic render of the game's own code. The scene is built, the
// physics is advanced a fixed number of steps, then the frame freezes for the camera.
import { stepWorld, mulberry32, GROUND_Y } from './physics.js';
import { buildDemoTower, triggerCollapse, snapshotHeights, watchCollapses, spawnBalloon } from './world.js';
import { spawnDust } from './render.js';

/**
 * Build one staged scene. Returns { title, caption, stats } for the HUD and result card.
 * `game` exposes the world, the environment and a seeded random source.
 */
export function stageShot(game, shot) {
  const world = game.world;
  const rand = mulberry32(20261129);
  game.rand = rand;
  const env = {
    gravity: 1, wind: 0,
    onImpact: (x, y, j) => { spawnDust(world, x, y, j, rand); world.impacts++; },
  };
  game.env = env;

  if (shot === 'start') {
    buildDemoTower(world);
    // Let the tower settle for a breath, still standing tall.
    for (let i = 0; i < 30; i++) stepWorld(world, 1 / 60, env);
    return {
      title: 'Tumbleworks — build yard',
      caption: 'Demo tower standing · cart ready · pick a part and build',
      stats: null,
    };
  }

  if (shot === 'play') {
    const cart = buildDemoTower(world);
    const before = snapshotHeights(world);
    triggerCollapse(world, cart);
    // About 1.6 seconds of chaos: the wrecker is mid-swing, the tower is mid-collapse,
    // the cart is launching off the ramp.
    for (let i = 0; i < 95; i++) stepWorld(world, 1 / 60, env);
    watchCollapses(world, before);
    return {
      title: 'Tumbleworks — collapse in progress',
      caption: 'Wrecker inbound · tower falling · cart mid-flight',
      stats: null,
    };
  }

  // end: the same collapse, run until the yard has settled, then show the result.
  const cart = buildDemoTower(world);
  const before = snapshotHeights(world);
  triggerCollapse(world, cart);
  for (let i = 0; i < 720; i++) stepWorld(world, 1 / 60, env);
  watchCollapses(world, before);
  // A fresh balloon rises over the rubble for the closing frame.
  spawnBalloon(world, 1050, GROUND_Y - 120);
  for (let i = 0; i < 45; i++) stepWorld(world, 1 / 60, env);
  const heightM = (world.bestHeight / 60).toFixed(1);
  return {
    title: 'Tumbleworks — after the fall',
    caption: 'Rubble settled · rebuild it taller',
    stats: {
      parts: world.partsBuilt,
      height: `${heightM} m`,
      impacts: world.impacts,
      collapses: Math.max(1, world.collapses),
    },
  };
}
