// The battlefield: a seeded grid of terrain, line of sight, cover and
// movement for Emberfall Skirmish. Terrain decides the plan: rocks block
// shots and steps, crates and woods give cover, scorched ground burns
// whoever stands on it. Everything here is pure grid math, no drawing.
import { intRng, shuffleRng } from './random.js';

export const GRID_W = 12;
export const GRID_H = 9;

export const TERRAIN = {
  PLAIN: 0,
  FOREST: 1,
  ROCK: 2,
  CRATE: 3,
  SCORCHED: 4,
};

export function tileKey(x, y) {
  return y * GRID_W + x;
}

export function inBounds(x, y) {
  return x >= 0 && x < GRID_W && y >= 0 && y < GRID_H;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function neighborsOf(x, y) {
  const out = [];
  if (inBounds(x + 1, y)) out.push([x + 1, y]);
  if (inBounds(x - 1, y)) out.push([x - 1, y]);
  if (inBounds(x, y + 1)) out.push([x, y + 1]);
  if (inBounds(x, y - 1)) out.push([x, y - 1]);
  return out;
}

// Build a deterministic map from the seeded generator. The spawn columns
// stay clear so both squads can always deploy, and the layout is remade
// until a walkable path links the two spawn zones, so no seed ever strands
// a squad behind a wall of rock.
export function buildMap(rng) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const tiles = new Array(GRID_W * GRID_H).fill(TERRAIN.PLAIN);
    const open = [];
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 2; x < GRID_W - 2; x += 1) {
        open.push([x, y]);
      }
    }
    const spots = shuffleRng(rng, open);
    let i = 0;
    // Terrain is dealt from one shuffled deck, so features never stack on
    // the same tile and the counts stay exact every seed.
    const place = (type, count) => {
      for (let n = 0; n < count && i < spots.length; n += 1) {
        const [x, y] = spots[i];
        i += 1;
        tiles[tileKey(x, y)] = type;
      }
    };
    place(TERRAIN.ROCK, 6);
    place(TERRAIN.CRATE, 6);
    place(TERRAIN.FOREST, 9);
    place(TERRAIN.SCORCHED, 5);
    const map = { tiles, seedAttempt: attempt };
    if (spawnsConnected(map)) return map;
  }
  return { tiles: new Array(GRID_W * GRID_H).fill(TERRAIN.PLAIN), seedAttempt: 60 };
}

export function terrainAt(map, x, y) {
  if (!inBounds(x, y)) return TERRAIN.ROCK;
  return map.tiles[tileKey(x, y)];
}

export function blocksMove(map, x, y) {
  const t = terrainAt(map, x, y);
  return t === TERRAIN.ROCK || t === TERRAIN.CRATE;
}

export function blocksSight(map, x, y) {
  return terrainAt(map, x, y) === TERRAIN.ROCK;
}

function spawnsConnected(map) {
  const seen = new Set();
  const queue = [[0, 4]];
  seen.add(tileKey(0, 4));
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    if (x >= GRID_W - 2) return true;
    for (const [nx, ny] of neighborsOf(x, y)) {
      const key = tileKey(nx, ny);
      if (!seen.has(key) && !blocksMove(map, nx, ny)) {
        seen.add(key);
        queue.push([nx, ny]);
      }
    }
  }
  return false;
}

// Bresenham line of sight between tile centres. Rock blocks a shot outright;
// forest and crates do not block it — they give cover instead, which the
// hit-chance math in units.js prices in.
export function losClear(map, ax, ay, bx, by) {
  let x0 = ax;
  let y0 = ay;
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    if (!(x0 === ax && y0 === ay) && !(x0 === bx && y0 === by)) {
      if (blocksSight(map, x0, y0)) return false;
    }
    if (x0 === bx && y0 === by) return true;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
}

// Cover for a defender: hard cover from a neighbouring rock or crate,
// soft cover from standing in the woods. Returns a hit-chance penalty.
export function coverPenalty(map, x, y) {
  if (terrainAt(map, x, y) === TERRAIN.FOREST) return 15;
  for (const [nx, ny] of neighborsOf(x, y)) {
    const t = terrainAt(map, nx, ny);
    if (t === TERRAIN.ROCK || t === TERRAIN.CRATE) return 25;
  }
  return 0;
}

export function coverName(map, x, y) {
  if (terrainAt(map, x, y) === TERRAIN.FOREST) return 'forest cover';
  for (const [nx, ny] of neighborsOf(x, y)) {
    const t = terrainAt(map, nx, ny);
    if (t === TERRAIN.ROCK) return 'rock cover';
    if (t === TERRAIN.CRATE) return 'crate cover';
  }
  return 'open ground';
}

// Breadth-first reachable tiles for a unit, stopping at blocking terrain and
// at other units. Returns the distances and the step each tile was reached
// from, so the mover can retrace its path.
export function reachableTiles(map, units, unit) {
  const occupied = new Set();
  for (const u of units) {
    if (!u.dead && u.id !== unit.id) occupied.add(tileKey(u.x, u.y));
  }
  const start = tileKey(unit.x, unit.y);
  const dist = new Map([[start, 0]]);
  const prev = new Map();
  // The queue walks outward one step at a time; dist caps the walk at the
  // unit's move allowance, and prev remembers how each tile was reached.
  const queue = [[unit.x, unit.y]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    const d = dist.get(tileKey(x, y));
    if (d >= unit.move) continue;
    for (const [nx, ny] of neighborsOf(x, y)) {
      const key = tileKey(nx, ny);
      if (dist.has(key)) continue;
      if (blocksMove(map, nx, ny)) continue;
      if (occupied.has(key)) continue;
      dist.set(key, d + 1);
      prev.set(key, tileKey(x, y));
      queue.push([nx, ny]);
    }
  }
  return { dist, prev };
}

export function pathTo(reach, tx, ty) {
  const key = tileKey(tx, ty);
  if (!reach.dist.has(key)) return null;
  const path = [[tx, ty]];
  let cur = key;
  while (reach.prev.has(cur)) {
    cur = reach.prev.get(cur);
    path.unshift([cur % GRID_W, Math.floor(cur / GRID_W)]);
  }
  return path;
}

export function randomOpenTile(rng, map, units) {
  const taken = new Set(units.map((u) => tileKey(u.x, u.y)));
  for (let tries = 0; tries < 200; tries += 1) {
    const x = intRng(rng, 0, GRID_W - 1);
    const y = intRng(rng, 0, GRID_H - 1);
    if (!blocksMove(map, x, y) && !taken.has(tileKey(x, y))) return [x, y];
  }
  return [0, 0];
}
