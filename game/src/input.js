// Tumbleworks input: mouse spawns and drags parts, keys pick tools, Space pauses, R resets.
// The pointer is mapped from screen pixels into the fixed 1280x800 yard.
import { makeBox, makeCircle, setPinned, worldToLocal, WORLD_W, WORLD_H, GROUND_Y } from './physics.js';
import { spawnBall, spawnBalloon, spawnCrate, spawnPlank, spawnWheel, removeBody } from './world.js';

export const TOOLS = [
  { id: 'crate', key: '1', label: '▣ Crate' },
  { id: 'ball', key: '2', label: '● Ball' },
  { id: 'plank', key: '3', label: '▬ Plank' },
  { id: 'wheel', key: '4', label: '◉ Wheel' },
  { id: 'balloon', key: '5', label: '🎈 Balloon' },
  { id: 'grab', key: '6', label: '✋ Grab' },
  { id: 'delete', key: '7', label: '✕ Delete' },
  { id: 'pin', key: '8', label: '📌 Pin' },
];

export function createInput(canvas, game) {
  const input = {
    tool: 'crate', mouse: { x: 0, y: 0, down: false },
    grabbed: null, grabOffset: { x: 0, y: 0 }, dragTarget: null,
  };

  function toWorld(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * WORLD_W,
      y: ((ev.clientY - rect.top) / rect.height) * WORLD_H,
    };
  }

  function bodyAt(world, x, y) {
    // Topmost body under the point (last drawn wins).
    for (let i = world.bodies.length - 1; i >= 0; i--) {
      const b = world.bodies[i];
      if (b.shape === 'circle') {
        if (Math.hypot(x - b.x, y - b.y) <= b.r + 2) return b;
      } else {
        const l = worldToLocal(b, x, y);
        if (Math.abs(l.x) <= b.w / 2 + 2 && Math.abs(l.y) <= b.h / 2 + 2) return b;
      }
    }
    return null;
  }

  function spawnAt(world, tool, x, y) {
    const yy = Math.min(y, GROUND_Y - 30);
    if (tool === 'crate') return spawnCrate(world, x, yy);
    if (tool === 'ball') return spawnBall(world, x, yy);
    if (tool === 'plank') return spawnPlank(world, x, yy);
    if (tool === 'wheel') return spawnWheel(world, x, yy);
    if (tool === 'balloon') return spawnBalloon(world, x, yy);
    return null;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    const p = toWorld(ev);
    input.mouse = { x: p.x, y: p.y, down: true };
    canvas.setPointerCapture(ev.pointerId);
    const world = game.world;
    if (input.tool === 'grab') {
      const b = bodyAt(world, p.x, p.y);
      if (b && !b.pinned) {
        input.grabbed = b;
        input.grabOffset = { x: b.x - p.x, y: b.y - p.y };
      }
      return;
    }
    if (input.tool === 'delete') {
      const b = bodyAt(world, p.x, p.y);
      if (b) removeBody(world, b);
      return;
    }
    if (input.tool === 'pin') {
      const b = bodyAt(world, p.x, p.y);
      if (b) setPinned(b, !b.pinned);
      return;
    }
    spawnAt(world, input.tool, p.x, p.y);
  });

  canvas.addEventListener('pointermove', (ev) => {
    const p = toWorld(ev);
    input.mouse = { x: p.x, y: p.y, down: input.mouse.down };
    if (input.grabbed) {
      // Drag with a spring: the part follows the hand but keeps its weight.
      const b = input.grabbed;
      const tx = p.x + input.grabOffset.x, ty = p.y + input.grabOffset.y;
      b.vx += (tx - b.x) * 0.35;
      b.vy += (ty - b.y) * 0.35;
      b.vx *= 0.6; b.vy *= 0.6;
      b.angVel *= 0.7;
    }
  });

  function endPointer() {
    input.mouse.down = false;
    input.grabbed = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    const p = toWorld(ev);
    const b = bodyAt(game.world, p.x, p.y);
    if (b) removeBody(game.world, b);
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;
    const tool = TOOLS.find((t) => t.key === ev.key);
    if (tool) { input.tool = tool.id; game.onToolChange(tool.id); return; }
    if (ev.code === 'Space') { ev.preventDefault(); game.togglePause(); }
    if (ev.key === 'r' || ev.key === 'R') game.reset();
    if (ev.key === 'd' || ev.key === 'D') game.demo();
  });

  /** The ghost preview the renderer draws under the cursor for spawn tools. */
  input.ghostFor = (world) => {
    const { x, y } = input.mouse;
    if (y > GROUND_Y - 20 || x < 10 || x > WORLD_W - 10) return null;
    const yy = Math.min(y, GROUND_Y - 30);
    if (input.tool === 'crate') return { shape: 'box', x, y: yy, w: 54, h: 54, color: '#c98f4e' };
    if (input.tool === 'ball') return { shape: 'circle', x, y: yy, r: 26, color: '#e8b64c' };
    if (input.tool === 'plank') return { shape: 'box', x, y: yy, w: 150, h: 16, color: '#d9a75f' };
    if (input.tool === 'wheel') return { shape: 'circle', x, y: yy, r: 30, color: '#3e4c5e' };
    if (input.tool === 'balloon') return { shape: 'circle', x, y: yy, r: 24, color: '#e4576b' };
    return null;
  };

  input.bodyAt = (x, y) => bodyAt(game.world, x, y);
  return input;
}
