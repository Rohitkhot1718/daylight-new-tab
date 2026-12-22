import { WIDGETS } from './widgets';
import { inBounds, overlaps } from './grid';
import { ENGINES } from './search';
import { FONT_IDS } from './fonts';
import { CLOCK_ONLY, defaultSpaces, defaultState, freshTiles, isOldDefault, isV4Layout, STATE_VERSION, STICKY_COLORS, uid } from './defaults';
import { SPACE_ICON_IDS, type AppState, type CalEvent, type Environment, type QuickLink, type Space, type Tile, type WidgetType } from './types';

type Raw = Record<string, unknown>;

/** Keys 1–9 switch moods. */
export const MAX_MOODS = 9;

const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Step N upgrades version N to N+1. Never edit old ones. */
const MIGRATIONS: Record<number, (s: Raw) => Raw> = {
  // v1 (dashboard with themes and a free grid) → v2 (home screen).
  1: (s) => {
    const old = isObj(s.settings) ? s.settings : {};
    const bg = old.background;
    const weather = isObj(s.weather) ? s.weather : {};
    return {
      version: 2,
      settings: {
        hour12: old.hour12,
        searchEngine: old.searchEngine,
        units: old.units,
        timer: old.timer,
        reduceMotion: old.reduceMotion,
        ...(isObj(bg) && bg.kind === 'image' ? { wallpaper: bg } : {}),
      },
      links: s.links,
      todos: Array.isArray(s.todos) ? s.todos.filter((t) => isObj(t) && !t.done) : [],
      notes: s.notes,
      timer: s.timer,
      weather: { location: weather.location ?? null, cache: null },
    };
  },
  // v2 → v3: spaces.
  2: (s) => {
    const old = isObj(s.settings) ? s.settings : {};
    const wp = old.wallpaper;
    const weather = isObj(s.weather) ? s.weather : {};
    return {
      version: 3,
      settings: {
        hour12: old.hour12,
        searchEngine: old.searchEngine,
        units: old.units,
        timer: old.timer,
        reduceMotion: old.reduceMotion,
        ...(isObj(wp) && wp.kind === 'image' ? { environment: { kind: 'image', rev: wp.rev } } : {}),
      },
      links: s.links,
      todos: s.todos,
      notes: s.notes,
      timer: s.timer,
      weather: { location: weather.location ?? null, cache: null },
    };
  },
  // v3 → v4: Chill and Work moods.
  3: (s) => {
    const { spaces: _sp, activeSpace: _a, links, ...rest } = s;
    const old = isObj(s.settings) ? s.settings : {};
    const env = old.environment;
    const moods = defaultSpaces();
    if (isObj(env) && env.kind === 'image') moods[0].env = { kind: 'image', id: 'wallpaper', rev: Number(env.rev) || Date.now() };
    if (Array.isArray(links)) {
      const work = moods.find((m) => m.id === 'work') ?? moods[0];
      const have = new Set(work.links.map((l) => hostKey(l.url)));
      for (const l of links)
        if (isObj(l) && typeof l.url === 'string' && typeof l.title === 'string' && !have.has(hostKey(l.url)))
          work.links.push({ id: uid(), title: l.title, url: l.url });
    }
    const interests = isObj(s.interests) ? { ...s.interests } : {};
    delete interests.genres;
    return { ...rest, version: 4, interests, spaces: moods };
  },
  // v4 → v5: command bar and Apps.
  4: (s) => {
    const spaces = Array.isArray(s.spaces)
      ? s.spaces.map((sp) => (isObj(sp) && typeof sp.id === 'string' && Array.isArray(sp.tiles) && isV4Layout(sp.id, sp.tiles as Tile[]) ? { ...sp, tiles: freshTiles(sp.id) } : sp))
      : s.spaces;
    return { ...s, version: 5, spaces, apps: [] };
  },
  // v5 → v6: saved wallpapers.
  5: (s) => {
    let used = false;
    const spaces = Array.isArray(s.spaces)
      ? s.spaces.map((sp) => {
          if (!isObj(sp) || !isObj(sp.env) || sp.env.kind !== 'image') return sp;
          used = true;
          return { ...sp, env: { kind: 'image', id: 'wallpaper', rev: Number(sp.env.rev) || Date.now() } };
        })
      : s.spaces;
    return { ...s, version: 6, spaces, walls: used ? ['wallpaper'] : [] };
  },
  // v6 → v7: clock and text settings get their defaults from fill().
  6: (s) => ({ ...s, version: 7 }),
  // v7 → v8: Notes app.
  7: (s) => {
    const text = typeof s.notes === 'string' ? s.notes : '';
    const notes = text.trim() ? [{ id: uid(), title: '', body: text, at: Date.now(), star: false }] : [];
    const spaces = Array.isArray(s.spaces)
      ? s.spaces.map((sp) => (isObj(sp) && Array.isArray(sp.tiles) && isOldDefault(sp.tiles as Tile[]) ? { ...sp, tiles: CLOCK_ONLY() } : sp))
      : s.spaces;
    return { ...s, version: 8, notes, spaces };
  },
};

const hostKey = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

function cleanEnv(env: unknown, fallback: Environment): Environment {
  if (!isObj(env)) return fallback;
  if (env.kind === 'image' && typeof env.id === 'string') return { kind: 'image', id: env.id, rev: Number(env.rev) || 0 };
  if (env.kind === 'web' && typeof env.url === 'string' && /^https?:\/\//.test(env.url)) return { kind: 'web', url: env.url };
  if (env.kind === 'daily') return { kind: 'daily' };
  if (env.kind === 'orbit' && ['earth', 'mars', 'deep'].includes(env.scene as string)) return { kind: 'orbit', scene: env.scene as 'earth' };
  return fallback;
}

/** Fill missing or wrong-typed values from defaults. */
function fill<T>(def: T, value: unknown): T {
  if (isObj(def)) {
    if (!isObj(value)) return def;
    const out: Raw = {};
    for (const k of Object.keys(def)) out[k] = fill((def as Raw)[k], value[k]);
    // Union types (e.g. Environment) have keys the default doesn't: keep them.
    for (const k of Object.keys(value)) if (!(k in out)) out[k] = value[k];
    return out as T;
  }
  if (Array.isArray(def)) return (Array.isArray(value) ? value : def) as T;
  if (def === null) return (value ?? null) as T;
  return (typeof value === typeof def ? value : def) as T;
}

const oneOf = <T extends string>(v: T, allowed: readonly T[], fallback: T): T => (allowed.includes(v) ? v : fallback);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function cleanSpace(raw: unknown): Space | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !Array.isArray(raw.tiles)) return null;
  const tiles: Tile[] = [];
  for (const t of raw.tiles) {
    if (!isObj(t) || typeof t.type !== 'string' || !(t.type in WIDGETS)) continue;
    const tile: Tile = {
      id: typeof t.id === 'string' ? t.id : uid(),
      type: t.type as WidgetType,
      x: Number(t.x),
      y: Number(t.y),
      w: Number(t.w),
      h: Number(t.h),
    };
    if (![tile.x, tile.y, tile.w, tile.h].every(Number.isInteger) || !inBounds(tile)) continue;
    if (tiles.some((o) => overlaps(o, tile) || o.id === tile.id)) continue;
    tiles.push(tile);
  }
  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 24) : 'Space',
    icon: oneOf(raw.icon as Space['icon'], SPACE_ICON_IDS, 'sparkles'),
    tiles,
    env: cleanEnv(raw.env, { kind: 'orbit', scene: 'earth' }),
    links: cleanLinks(raw.links),
  };
}

const cleanLinks = (v: unknown): QuickLink[] =>
  (Array.isArray(v) ? v : [])
    .filter((l): l is Raw => isObj(l) && typeof l.url === 'string' && typeof l.title === 'string')
    .map((l): QuickLink => ({ id: typeof l.id === 'string' ? l.id : uid(), title: (l.title as string).slice(0, 40), url: l.url as string }));

/** Turn anything read from storage or an import file into a valid, current AppState. */
export function migrate(input: unknown): AppState {
  const defaults = defaultState();
  if (!isObj(input)) return defaults;

  let s: Raw = { ...input };
  let v = typeof s.version === 'number' ? s.version : 1;
  if (v > STATE_VERSION) v = STATE_VERSION; // saved by a newer version: read what we understand
  while (v < STATE_VERSION) {
    const step = MIGRATIONS[v];
    if (step) s = step(s);
    v += 1;
  }

  const out = fill(defaults, s);
  out.version = STATE_VERSION;

  const st = out.settings;
  st.customEngines = (Array.isArray(st.customEngines) ? st.customEngines : [])
    .filter((e) => isObj(e) && typeof e.id === 'string' && typeof e.name === 'string' && typeof e.url === 'string' && e.url.includes('%s'))
    .slice(0, 12);
  if (typeof st.searchEngine !== 'string' || !(st.searchEngine in ENGINES || st.customEngines.some((e) => e.id === st.searchEngine))) st.searchEngine = 'google';
  const lk = st.look;
  const num = (v: number, lo: number, hi: number, d: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
  const dl = defaults.settings.look;
  st.look = {
    blur: num(lk.blur, 0, 60, dl.blur),
    fill: num(lk.fill, 0, 90, dl.fill),
    tint: oneOf(lk.tint, ['graphite', 'midnight', 'frost'], dl.tint),
    radius: num(lk.radius, 8, 40, dl.radius),
    accent: /^#[0-9a-f]{6}$/i.test(lk.accent) ? lk.accent : dl.accent,
    dim: num(lk.dim, 0, 60, dl.dim),
    wallBlur: num(lk.wallBlur, 0, 30, dl.wallBlur),
  };
  const ck = st.clock;
  const dc = defaults.settings.clock;
  st.clock = {
    ...ck,
    font: oneOf(ck.font, ['text', ...FONT_IDS], dc.font),
    size: num(ck.size, 40, 100, dc.size),
    weight: num(ck.weight, 100, 800, dc.weight),
    color: ck.color === 'white' || ck.color === 'accent' || /^#[0-9a-f]{6}$/i.test(ck.color) ? ck.color : dc.color,
    fade: num(ck.fade, 0, 100, dc.fade),
    date: oneOf(ck.date, ['long', 'short', 'numeric', 'off'], dc.date),
  };
  st.text = {
    ...st.text,
    font: oneOf(st.text.font, FONT_IDS, defaults.settings.text.font),
    scale: num(st.text.scale, 85, 125, defaults.settings.text.scale),
  };
  st.tabTitle = st.tabTitle.slice(0, 40);
  st.units = oneOf(st.units, ['c', 'f'], defaults.settings.units);
  st.name = st.name.slice(0, 40);
  delete (st as unknown as Raw).environment;

  const i = out.interests;
  i.region = /^[a-z]{2}$/.test(i.region) ? i.region : defaults.interests.region;
  // Streaming, Tech Pulse, Headlines and Cricket were removed: drop what they followed.
  for (const k of ['platforms', 'languages', 'tech', 'topics', 'teams']) delete (i as unknown as Record<string, unknown>)[k];

  const spaces = (out.spaces as unknown[]).map(cleanSpace).filter((x): x is Space => !!x).slice(0, MAX_MOODS);
  out.spaces = spaces.length ? spaces : defaults.spaces;
  out.apps = cleanLinks(out.apps).slice(0, 60);
  if (!out.spaces.some((sp) => sp.id === out.activeSpace)) out.activeSpace = out.spaces[0].id;

  out.launch.urls = strings(out.launch.urls).slice(0, 12);
  out.launch.sets = (Array.isArray(out.launch.sets) ? (out.launch.sets as unknown[]) : [])
    .filter((x): x is Raw => isObj(x) && typeof x.id === 'string')
    .slice(0, 12)
    .map((x) => ({ id: x.id as string, name: typeof x.name === 'string' && x.name.trim() ? x.name.slice(0, 40) : 'Tabs', urls: strings(x.urls).slice(0, 24) }));
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  const cutoff = new Date(Date.now() - 90 * 864e5);
  const oldest = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
  out.events = (Array.isArray(out.events) ? (out.events as unknown[]) : [])
    .filter((e): e is Raw => isObj(e) && typeof e.id === 'string' && typeof e.title === 'string' && typeof e.date === 'string' && ymd.test(e.date))
    .map((e) => ({
      id: e.id as string,
      title: (e.title as string).slice(0, 120),
      date: e.date as string,
      time: typeof e.time === 'string' && /^\d{2}:\d{2}$/.test(e.time) ? e.time : '',
      repeat: oneOf(e.repeat as CalEvent['repeat'], ['none', 'daily', 'weekly', 'monthly', 'yearly'], 'none'),
      remind: Number.isFinite(Number(e.remind)) ? Number(e.remind) : -1,
      countdown: e.countdown === true,
    }))
    // One-off events that ended long ago are dropped; repeating ones stay.
    .filter((e) => e.repeat !== 'none' || e.date >= oldest)
    .slice(0, 300);
  out.clocks = (Array.isArray(out.clocks) ? (out.clocks as unknown[]) : [])
    .filter((c): c is Raw => isObj(c) && typeof c.zone === 'string' && typeof c.name === 'string')
    .slice(0, 12)
    .map((c) => ({ name: (c.name as string).slice(0, 40), zone: c.zone as string }));
  out.photos = strings(out.photos);
  out.walls = strings(out.walls).slice(0, 24);
  out.todos = out.todos.filter((t) => isObj(t) && typeof t.text === 'string');
  out.notes = (out.notes as unknown[])
    .filter((n): n is Raw => isObj(n) && typeof n.id === 'string')
    .map((n) => ({
      id: n.id as string,
      title: typeof n.title === 'string' ? n.title.slice(0, 120) : '',
      body: typeof n.body === 'string' ? n.body : '',
      at: Number(n.at) || Date.now(),
      star: n.star === true,
    }));
  // Sticky notes whose widget is gone (kept a while for Undo) are dropped on the next load.
  const tileIds = new Set(out.spaces.flatMap((sp) => sp.tiles.map((t) => t.id)));
  const stickies: AppState['stickies'] = {};
  for (const [id, n] of Object.entries(out.stickies as Record<string, unknown>)) {
    if (!tileIds.has(id) || !isObj(n)) continue;
    stickies[id] = {
      text: typeof n.text === 'string' ? n.text.slice(0, 4000) : '',
      color: STICKY_COLORS.some((c) => c.color === n.color) ? (n.color as string) : STICKY_COLORS[0].color,
      at: Number(n.at) || Date.now(),
    };
  }
  out.stickies = stickies;
  if (out.weather.cache && !Array.isArray(out.weather.cache.data?.hourly)) out.weather.cache = null;
  return out;
}
