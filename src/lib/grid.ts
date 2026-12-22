import { WIDGETS } from './widgets';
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

/** Place a tile and move others aside; null if it can't fit. */
export function resolve(tiles: Tile[], id: string, target: Rect): Tile[] | null {
  if (!inBounds(target)) return null;
  const moving = tiles.find((t) => t.id === id);
  if (!moving) return null;

  const placed: Tile[] = [{ ...moving, ...target }];
  const bumped: Tile[] = [];
  for (const t of tiles) {
    if (t.id === id) continue;
    if (overlaps(t, target)) bumped.push(t);
    else placed.push(t);
  }
  // Bigger tiles first: they have the fewest places to go.
  bumped.sort((a, b) => b.w * b.h - a.w * a.h);

  for (const b of bumped) {
    const smaller = WIDGETS[b.type].sizes.filter((z) => z.w * z.h < b.w * b.h).reverse();
    let spot = findSpot(placed, b.w, b.h, { x: moving.x, y: moving.y });
    for (const z of smaller) spot ??= findSpot(placed, z.w, z.h, b);
    if (!spot) return null;
    placed.push({ ...b, ...spot });
  }
  return tiles.map((t) => placed.find((p) => p.id === t.id)!);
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
