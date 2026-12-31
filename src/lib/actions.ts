import { useApp } from './store';
import { useUI } from './ui-store';
import { isMany, WIDGETS } from './widgets';
import { COLS, inBounds, overlaps, placeNew, ROWS } from './grid';
import { uid } from './defaults';
import { deleteWall } from './image';
import type { Environment, QuickLink, Space, Tile, WidgetType } from './types';

export const active = (): Space => {
  const s = useApp.getState();
  return s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0];
};

export function patchSpace(spaceId: string, patch: Partial<Space>) {
  useApp.getState().set((s) => ({ spaces: s.spaces.map((sp) => (sp.id === spaceId ? { ...sp, ...patch } : sp)) }));
}

/** Layouts before each change, newest last (this tab only). */
let past: { space: string; before: Tile[]; after: string }[] = [];
const ids = (tiles: Tile[]) => tiles.map((t) => t.id).join();

export function setTiles(spaceId: string, tiles: Tile[]) {
  const before = useApp.getState().spaces.find((sp) => sp.id === spaceId)?.tiles;
  if (!before) return;
  past = [...past, { space: spaceId, before, after: ids(tiles) }].slice(-30);
  patchSpace(spaceId, { tiles });
}

/** Take back the last layout change of a mood. */
export function undoTiles(spaceId = active().id): boolean {
  const i = past.findLastIndex((p) => p.space === spaceId);
  if (i < 0) return false;
  const [last] = past.splice(i, 1);
  const now = useApp.getState().spaces.find((sp) => sp.id === spaceId);
  // Widgets changed elsewhere (another tab): the old layout no longer applies.
  if (!now || ids(now.tiles) !== last.after) {
    past = past.filter((p) => p.space !== spaceId);
    return false;
  }
  patchSpace(spaceId, { tiles: last.before });
  return true;
}

/** Save a move or resize, with Undo. */
export function arrange(spaceId: string, tiles: Tile[], text: string) {
  setTiles(spaceId, tiles);
  useUI.getState().showToast(text, { label: 'Undo', run: () => undoTiles(spaceId) });
}
export const setLinks = (spaceId: string, links: QuickLink[]) => patchSpace(spaceId, { links });
export const setEnv = (spaceId: string, env: Environment) => patchSpace(spaceId, { env });

/** False when it can't be added. */
export function addWidget(type: WidgetType): boolean {
  const space = active();
  const meta = WIDGETS[type];
  if (!isMany(type) && space.tiles.some((t) => t.type === type)) {
    useUI.getState().showToast(`${meta.name} is already on ${space.name}.`);
    return false;
  }
  const spot = placeNew(space.tiles, meta.def, meta.sizes);
  if (!spot) {
    useUI.getState().showToast(`${space.name} is full. Remove a widget first.`);
    return false;
  }
  const tile: Tile = { id: uid(), type, ...spot };
  setTiles(space.id, [...space.tiles, tile]);
  useUI.getState().showToast(spot.y + spot.h > ROWS ? `${meta.name} added below. Scroll down to see it` : `${meta.name} added to ${space.name}`);
  return true;
}

/** Change size in place, growing only into free space. */
export function resizeTile(id: string, size: { w: number; h: number }): boolean {
  const space = active();
  const tile = space.tiles.find((t) => t.id === id);
  if (!tile || (tile.w === size.w && tile.h === size.h)) return false;
  const others = space.tiles.filter((t) => t.id !== id);
  const dw = Math.max(0, size.w - tile.w);
  const dh = Math.max(0, size.h - tile.h);
  // At the right edge it stays against that edge.
  const x0 = tile.x + tile.w === COLS ? COLS - size.w : tile.x;
  const spots = [{ x: x0, y: tile.y }];
  for (let y = tile.y; y >= tile.y - dh; y--) for (let x = tile.x; x >= tile.x - dw; x--) spots.push({ x, y });
  const spot = spots.map((s) => ({ ...s, ...size })).find((r) => inBounds(r) && !others.some((o) => overlaps(o, r)));
  if (!spot) {
    useUI.getState().showToast('No free space around it for that size. Move a widget away first.');
    return false;
  }
  arrange(space.id, space.tiles.map((t) => (t.id === id ? { ...t, ...spot } : t)), `${WIDGETS[tile.type].name} resized`);
  return true;
}

export function removeTile(id: string) {
  const space = active();
  const before = space.tiles;
  const tile = before.find((t) => t.id === id);
  if (!tile) return;
  setTiles(space.id, before.filter((t) => t.id !== id));
  useUI.getState().showToast(`${WIDGETS[tile.type].name} removed`, {
    label: 'Undo',
    run: () => undoTiles(space.id),
  });
}

export const setSpace = (id: string) => {
  if (id === useApp.getState().activeSpace) return;
  useUI.getState().setEditing(false);
  useApp.getState().set({ activeSpace: id });
};

/* ---------------- Moods ---------------- */

/** Create a mood and open it. */
export function addMood(mood: Omit<Space, 'id'>) {
  const id = uid();
  useApp.getState().set((s) => ({ spaces: [...s.spaces, { ...mood, id }] }));
  setSpace(id);
  return id;
}

export function deleteMood(id: string) {
  const s = useApp.getState();
  if (s.spaces.length < 2) return;
  const before = { spaces: s.spaces, activeSpace: s.activeSpace };
  const gone = s.spaces.find((sp) => sp.id === id);
  const spaces = s.spaces.filter((sp) => sp.id !== id);
  s.set({ spaces, activeSpace: s.activeSpace === id ? spaces[0].id : s.activeSpace });
  useUI.getState().showToast(`${gone?.name ?? 'Mood'} deleted`, { label: 'Undo', run: () => useApp.getState().set(before) });
}

/** Move a mood one place up (-1) or down (+1) in the rail. */
export function moveMood(id: string, by: -1 | 1) {
  useApp.getState().set((s) => {
    const i = s.spaces.findIndex((sp) => sp.id === id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= s.spaces.length) return {};
    const spaces = [...s.spaces];
    [spaces[i], spaces[j]] = [spaces[j], spaces[i]];
    return { spaces };
  });
}

/* ---------------- Apps ---------------- */

const hostKey = (url: string) => {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '');
  } catch {
    return url;
  }
};

export const sameApp = (a: string, b: string) => hostKey(a) === hostKey(b);

/** Pin an app to the current mood, or unpin it if it's there. */
export function togglePin(app: { title: string; url: string }) {
  const space = active();
  const has = space.links.find((l) => sameApp(l.url, app.url));
  if (has) {
    const before = space.links;
    setLinks(space.id, space.links.filter((l) => l !== has));
    useUI.getState().showToast(`${app.title} unpinned from ${space.name}`, { label: 'Undo', run: () => setLinks(space.id, before) });
  } else {
    setLinks(space.id, [...space.links, { id: uid(), title: app.title, url: app.url }]);
    useUI.getState().showToast(`${app.title} pinned to ${space.name}`);
  }
}

/* ---- saved wallpapers ---- */

export function addWall(id: string) {
  const { walls, spaces, set } = useApp.getState();
  const all = [id, ...walls.filter((w) => w !== id)];
  set({ walls: all.slice(0, 24) });
  // The oldest ones make room, unless a mood still shows them.
  for (const old of all.slice(24)) if (!spaces.some((sp) => sp.env.kind === 'image' && sp.env.id === old)) deleteWall(old).catch(() => {});
}

/** Forget a saved wallpaper. Moods that used it go back to the photo of the day. */
export async function removeWall(id: string) {
  useApp.getState().set((s) => ({
    walls: s.walls.filter((w) => w !== id),
    spaces: s.spaces.map((sp) => (sp.env.kind === 'image' && sp.env.id === id ? { ...sp, env: { kind: 'daily' } } : sp)),
  }));
  await deleteWall(id).catch(() => {});
}
