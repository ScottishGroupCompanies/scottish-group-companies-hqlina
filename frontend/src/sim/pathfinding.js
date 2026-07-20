/**
 * pathfinding.js — Lightweight A* pathfinding on the isometric grid.
 * Returns an array of {gx, gy} waypoints from start to goal.
 * If no path found, returns [start] so the agent stays in place.
 */
import { isWalkable, GRID_W, GRID_H } from './floorPlan.js';

function heuristic(a, b) {
  return Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy);
}

function key(node) { return `${node.gx},${node.gy}`; }

const DIRS = [
  { dx: 1, dy: 0 }, { dx: -1, dy: 0 },
  { dx: 0, dy: 1 }, { dx: 0, dy: -1 },
];

export function findPath(startGx, startGy, goalGx, goalGy) {
  if (startGx === goalGx && startGy === goalGy) return [];

  const open  = new Map();
  const closed = new Set();
  const gScore = new Map();
  const fScore = new Map();
  const parent = new Map();

  const start = { gx: startGx, gy: startGy };
  const goal  = { gx: goalGx,  gy: goalGy  };
  const sk = key(start);
  gScore.set(sk, 0);
  fScore.set(sk, heuristic(start, goal));
  open.set(sk, start);

  let iterations = 0;
  while (open.size > 0 && iterations++ < 2000) {
    // Pick lowest fScore
    let cur = null; let curKey = null; let best = Infinity;
    for (const [k, node] of open) {
      const f = fScore.get(k) ?? Infinity;
      if (f < best) { best = f; cur = node; curKey = k; }
    }
    if (!cur) break;

    if (cur.gx === goal.gx && cur.gy === goal.gy) {
      // Reconstruct
      const path = [];
      let c = curKey;
      while (c) { const [x, y] = c.split(',').map(Number); path.unshift({ gx: x, gy: y }); c = parent.get(c); }
      return path.slice(1); // exclude start
    }

    open.delete(curKey);
    closed.add(curKey);

    for (const { dx, dy } of DIRS) {
      const nx = cur.gx + dx; const ny = cur.gy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      if (!isWalkable(nx, ny)) continue;
      const nk = `${nx},${ny}`;
      if (closed.has(nk)) continue;
      const tentG = (gScore.get(curKey) ?? Infinity) + 1;
      if (tentG < (gScore.get(nk) ?? Infinity)) {
        parent.set(nk, curKey);
        gScore.set(nk, tentG);
        fScore.set(nk, tentG + heuristic({ gx: nx, gy: ny }, goal));
        open.set(nk, { gx: nx, gy: ny });
      }
    }
  }
  return []; // no path
}
