// Maze growing and route-finding. A maze is a tile grid (2*cols+1 by 2*rows+1):
// odd tiles are rooms, even tiles are hedge or knocked-through passage. The generator
// carves a perfect maze, then braids in extra loops so a flipping gate or a beetle
// never leaves exactly one way through.

import { randInt, shuffled } from './random.js';

export const TILE_WALL = 1;
export const TILE_FLOOR = 0;
export const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function tileIndex(maze, x, y) {
  return y * maze.width + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.width && y < maze.height;
}

export function isWall(maze, x, y) {
  return !inBounds(maze, x, y) || maze.tiles[tileIndex(maze, x, y)] === TILE_WALL;
}

/** Grow one maze. Returns { width, height, tiles, cols, rows }. */
export function generateMaze(cols, rows, rng) {
  const width = cols * 2 + 1;
  const height = rows * 2 + 1;
  const tiles = new Uint8Array(width * height).fill(TILE_WALL);
  const maze = { width, height, tiles, cols, rows };

  // Recursive backtracker over rooms, iterative so big mazes cannot blow the stack.
  const visited = new Uint8Array(cols * rows);
  const stack = [{ cx: 0, cy: 0 }];
  visited[0] = 1;
  tiles[tileIndex(maze, 1, 1)] = TILE_FLOOR;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cell.cx + d.x;
      const ny = cell.cy + d.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (visited[ny * cols + nx]) continue;
      options.push({ nx, ny, dx: d.x, dy: d.y });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[randInt(rng, options.length)];
    tiles[tileIndex(maze, cell.cx * 2 + 1 + pick.dx, cell.cy * 2 + 1 + pick.dy)] = TILE_FLOOR;
    tiles[tileIndex(maze, pick.nx * 2 + 1, pick.ny * 2 + 1)] = TILE_FLOOR;
    visited[pick.ny * cols + pick.nx] = 1;
    stack.push({ cx: pick.nx, cy: pick.ny });
  }

  // Braid: knock through some dead-end walls to make loops. Loops are what make the
  // flipping gates a routing choice instead of a waiting room.
  const braidCount = Math.floor(cols * rows * 0.16);
  let braided = 0;
  for (let attempt = 0; attempt < braidCount * 12 && braided < braidCount; attempt += 1) {
    const cx = randInt(rng, cols);
    const cy = randInt(rng, rows);
    const tx = cx * 2 + 1;
    const ty = cy * 2 + 1;
    if (floorNeighbours(maze, tx, ty).length !== 1) continue; // only dead ends
    const walls = DIRS.filter((d) => {
      const wx = tx + d.x;
      const wy = ty + d.y;
      const bx = tx + d.x * 2;
      const by = ty + d.y * 2;
      return inBounds(maze, bx, by) && isWall(maze, wx, wy) && !isWall(maze, bx, by);
    });
    if (walls.length === 0) continue;
    const d = walls[randInt(rng, walls.length)];
    tiles[tileIndex(maze, tx + d.x, ty + d.y)] = TILE_FLOOR;
    braided += 1;
  }
  return maze;
}

/** Open floor neighbours of a tile, as {x, y} list. */
export function floorNeighbours(maze, x, y) {
  const out = [];
  for (const d of DIRS) {
    const nx = x + d.x;
    const ny = y + d.y;
    if (!isWall(maze, nx, ny)) out.push({ x: nx, y: ny });
  }
  return out;
}

/**
 * Breadth-first distances over floor tiles. `blocked` is an optional Set of tile
 * indexes treated as walls (shut gates). Returns Int32Array, -1 where unreachable.
 */
export function bfsDistances(maze, start, blocked = null) {
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue = [start];
  dist[tileIndex(maze, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const d = dist[tileIndex(maze, cur.x, cur.y)];
    for (const next of floorNeighbours(maze, cur.x, cur.y)) {
      const idx = tileIndex(maze, next.x, next.y);
      if (dist[idx] !== -1) continue;
      if (blocked && blocked.has(idx)) continue;
      dist[idx] = d + 1;
      queue.push(next);
    }
  }
  return dist;
}

/** Shortest tile path from start to goal (both included), or null when cut off. */
export function bfsPath(maze, start, goal, blocked = null) {
  if (start.x === goal.x && start.y === goal.y) return [{ x: start.x, y: start.y }];
  const prev = new Int32Array(maze.width * maze.height).fill(-2);
  const queue = [start];
  prev[tileIndex(maze, start.x, start.y)] = -1;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    for (const next of floorNeighbours(maze, cur.x, cur.y)) {
      const idx = tileIndex(maze, next.x, next.y);
      if (prev[idx] !== -2) continue;
      if (blocked && blocked.has(idx) && !(next.x === goal.x && next.y === goal.y)) continue;
      prev[idx] = tileIndex(maze, cur.x, cur.y);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [];
        let at = idx;
        while (at !== -1) {
          path.push({ x: at % maze.width, y: Math.floor(at / maze.width) });
          at = prev[at];
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

/**
 * Pick spread-out floor tiles for keys, stars, gates, beetles and portals.
 * Candidates are room tiles at least `minDist` steps from `from`, shuffled, then
 * taken greedily with `spacing` steps between picks where the maze allows it.
 */
export function pickSpreadTiles(maze, rng, from, count, { minDist = 6, spacing = 5, avoid = new Set() } = {}) {
  const dist = bfsDistances(maze, from);
  const candidates = [];
  for (let y = 1; y < maze.height; y += 2) {
    for (let x = 1; x < maze.width; x += 2) {
      const idx = tileIndex(maze, x, y);
      if (dist[idx] >= minDist && !avoid.has(idx)) candidates.push({ x, y, d: dist[idx] });
    }
  }
  const order = shuffled(rng, candidates);
  const picked = [];
  for (const spacingWanted of [spacing, Math.max(2, spacing - 2), 0]) {
    for (const cand of order) {
      if (picked.length >= count) break;
      if (picked.some((p) => p.x === cand.x && p.y === cand.y)) continue;
      if (picked.some((p) => Math.abs(p.x - cand.x) + Math.abs(p.y - cand.y) < spacingWanted)) continue;
      picked.push({ x: cand.x, y: cand.y });
    }
    if (picked.length >= count) break;
  }
  return picked;
}

/** The reachable tile farthest (by walking) from `from`: where the exit belongs. */
export function farthestTile(maze, from) {
  const dist = bfsDistances(maze, from);
  let best = { x: from.x, y: from.y };
  let bestDist = -1;
  for (let y = 1; y < maze.height; y += 2) {
    for (let x = 1; x < maze.width; x += 2) {
      const d = dist[tileIndex(maze, x, y)];
      if (d > bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return best;
}
