import { useApp } from './store';
import { useUI } from './ui-store';
import { isMany, WIDGETS } from './widgets';
import { COLS, findSpot, overlaps, placeNew, resolve, rowsOf, ROWS } from './grid';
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

export const setTiles = (spaceId: string, tiles: Tile[]) => patchSpace(spaceId, { tiles });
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

/** Grow in place, else nearest gap, else push neighbours. */
export function resizeTile(id: string, size: { w: number; h: number }): boolean {
  const space = active();
  const tile = space.tiles.find((t) => t.id === id);
  if (!tile || (tile.w === size.w && tile.h === size.h)) return false;
  const others = space.tiles.filter((t) => t.id !== id);
  // Growing toward the left or up keeps it against the edge it sits on (right or bottom).
  const right = tile.x + tile.w === COLS;
  const here = { x: Math.max(0, Math.min(right ? COLS - size.w : tile.x, COLS - size.w)), y: tile.y, w: size.w, h: size.h };
  const free = (r: typeof here) => !others.some((o) => overlaps(o, r));
  const gap = free(here) ? here : findSpot(others, size.w, size.h, { x: tile.x, y: tile.y }, rowsOf(space.tiles));
  if (gap) {
    setTiles(space.id, space.tiles.map((t) => (t.id === id ? { ...t, ...gap } : t)));
    return true;
  }
  const next = resolve(space.tiles, id, here);
  if (!next) {
    useUI.getState().showToast('No room for that size. Move or remove a widget first.');
    return false;
  }
  setTiles(space.id, next);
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
    run: () => setTiles(space.id, before),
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

export const addWall = (id: string) => useApp.getState().set((s) => ({ walls: [id, ...s.walls.filter((w) => w !== id)].slice(0, 24) }));

/** Forget a saved wallpaper. Moods that used it go back to the photo of the day. */
export async function removeWall(id: string) {
  useApp.getState().set((s) => ({
    walls: s.walls.filter((w) => w !== id),
    spaces: s.spaces.map((sp) => (sp.env.kind === 'image' && sp.env.id === id ? { ...sp, env: { kind: 'daily' } } : sp)),
  }));
  await deleteWall(id).catch(() => {});
}
