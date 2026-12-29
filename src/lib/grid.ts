import type { Tile } from './types';

/** 12 columns; 6 rows fill the screen, more scroll. */
export const COLS = 12;
export const ROWS = 6;
export const MAX_ROWS = 24;

/** Rows in use: at least one screen. */
export const rowsOf = (tiles: Rect[]) => Math.max(ROWS, ...tiles.map((t) => t.y + t.h));

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const inBounds = (r: Rect) => r.x >= 0 && r.y >= 0 && r.w >= 1 && r.h >= 1 && r.x + r.w <= COLS && r.y + r.h <= MAX_ROWS;

const isFree = (r: Rect, placed: Rect[]) => inBounds(r) && !placed.some((p) => overlaps(p, r));

/** The free spot for a w × h block closest to `near` (or the first one, reading order). */
export function findSpot(placed: Rect[], w: number, h: number, near?: { x: number; y: number }, rows = MAX_ROWS): Rect | null {
  let best: Rect | null = null;
  let bestD = Infinity;
  for (let y = 0; y <= rows - h; y++) {
    for (let x = 0; x <= COLS - w; x++) {
      const r = { x, y, w, h };
      if (!isFree(r, placed)) continue;
      if (!near) return r;
      const d = (x - near.x) ** 2 + (y - near.y) ** 2 * 1.4;
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
  }
  return best;
}

/** Tiles after a drop on `target`: covered ones swap into the space left behind. Null if they don't fit there. */
function swap(tiles: Tile[], from: Tile, target: Rect): Tile[] | null {
  const hit = tiles.filter((t) => t.id !== from.id && overlaps(t, target));
  const placed: Rect[] = [target, ...tiles.filter((t) => t.id !== from.id && !hit.includes(t))];
  const done = (moved: Map<string, Rect>) => tiles.map((t) => (t.id === from.id ? { ...t, x: target.x, y: target.y } : { ...t, ...moved.get(t.id) }));
  if (!hit.length) return done(new Map());

  // Together, keeping their arrangement.
  const shifted = hit.map((t) => ({ x: t.x + from.x - target.x, y: t.y + from.y - target.y, w: t.w, h: t.h }));
  const floor = Math.max(ROWS, from.y + from.h, ...hit.map((t) => t.y + t.h));
  if (shifted.every((r) => r.y + r.h <= floor && isFree(r, placed))) return done(new Map(hit.map((t, i) => [t.id, shifted[i]])));

  // Else one by one, bigger first, each still touching that space.
  const moved = new Map<string, Rect>();
  for (const t of [...hit].sort((a, b) => b.w * b.h - a.w * a.h)) {
    const want = shifted[hit.indexOf(t)];
    let best: Rect | null = null;
    let bestD = Infinity;
    for (let y = from.y - t.h + 1; y < from.y + from.h; y++)
      for (let x = from.x - t.w + 1; x < from.x + from.w; x++) {
        const r = { x, y, w: t.w, h: t.h };
        const d = (x - want.x) ** 2 + (y - want.y) ** 2;
        if (d >= bestD || y + t.h > floor || !isFree(r, placed)) continue;
        bestD = d;
        best = r;
      }
    if (!best) return null;
    placed.push(best);
    moved.set(t.id, best);
  }
  return done(moved);
}

/** How far (in cells) a drop may land from the pointer. */
const REACH = 3;

/** Drop a tile on `target`, or on the nearest spot that works; else it stays where it was. */
export function drop(tiles: Tile[], from: Tile, target: Rect, rows = MAX_ROWS): Tile[] {
  const exact = swap(tiles, from, target);
  if (exact) return exact;
  const spots: { d: number; r: Rect }[] = [];
  for (let y = Math.max(0, target.y - REACH); y <= Math.min(rows - from.h, target.y + REACH); y++)
    for (let x = Math.max(0, target.x - REACH); x <= Math.min(COLS - from.w, target.x + REACH); x++) {
      const d = Math.hypot(x - target.x, y - target.y);
      if (d <= REACH) spots.push({ d, r: { x, y, w: from.w, h: from.h } });
    }
  spots.sort((a, b) => a.d - b.d);
  for (const { r } of spots) {
    if (r.x === from.x && r.y === from.y) return tiles;
    const next = swap(tiles, from, r);
    if (next) return next;
  }
  return tiles;
}

/** First gap on screen, else below everything. */
export function placeNew(tiles: Tile[], def: { w: number; h: number }, sizes: { w: number; h: number }[]): Rect | null {
  const min = sizes[0];
  const tries = [def, ...sizes.filter((z) => z.w * z.h < def.w * def.h).reverse()];
  for (const s of tries) {
    const spot = findSpot(tiles, s.w, s.h, undefined, ROWS);
    if (spot) return spot;
  }
  // Below the screen: the free spot nearest its top left, so widgets fill in side by side.
  return findSpot(tiles, def.w, def.h, { x: 0, y: ROWS }) ?? findSpot(tiles, min.w, min.h, { x: 0, y: ROWS });
}
