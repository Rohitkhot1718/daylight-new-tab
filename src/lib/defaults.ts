import type { AppState, ClockStyle, Interests, Look, TextStyle, QuickLink, Space, SpaceIcon, Tile, WidgetType } from './types';
import { WALLPAPERS, wallpaperUrl } from './wallpapers';

export const STATE_VERSION = 8;

export const uid = () => Math.random().toString(36).slice(2, 10);

/** Local calendar date as YYYY-MM-DD (not UTC, so "today" flips at the user's midnight). */
export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const t = (type: WidgetType, x: number, y: number, w: number, h: number): Tile => ({ id: uid(), type, x, y, w, h });

export const link = (title: string, url: string): QuickLink => ({ id: uid(), title, url });

/** A new mood starts with just the clock. */
export const CLOCK_ONLY = () => [t('clock', 3, 1, 6, 3)];

const CHILL_LINKS = () => [
  link('YouTube', 'https://www.youtube.com'),
  link('Netflix', 'https://www.netflix.com'),
  link('Prime Video', 'https://www.primevideo.com'),
  link('JioHotstar', 'https://www.hotstar.com'),
  link('Spotify', 'https://open.spotify.com'),
];
const WORK_LINKS = () => [
  link('Gmail', 'https://mail.google.com'),
  link('Calendar', 'https://calendar.google.com'),
  link('GitHub', 'https://github.com'),
  link('Notion', 'https://www.notion.so'),
  link('ChatGPT', 'https://chatgpt.com'),
];

const builtIn = (id: (typeof WALLPAPERS)[number]['id']): Space['env'] => ({ kind: 'web', url: wallpaperUrl(WALLPAPERS.find((w) => w.id === id)!.photo) });

/** The moods a new user starts with. */
export function defaultSpaces(): Space[] {
  return [
    {
      id: 'work',
      name: 'Work',
      icon: 'briefcase',
      env: builtIn('peaks'),
      tiles: [t('clock', 0, 0, 8, 3), t('notes', 0, 3, 4, 3), t('tasks', 9, 0, 3, 3), t('calendar', 9, 3, 3, 3)],
      links: WORK_LINKS(),
    },
    {
      id: 'chill',
      name: 'Chill',
      icon: 'coffee',
      env: builtIn('mist'),
      tiles: [t('clock', 3, 1, 6, 3), t('nowplaying', 0, 4, 3, 2), t('weather', 9, 4, 3, 2)],
      links: CHILL_LINKS(),
    },
  ];
}

/** Starting points for a new mood. */
export const MOOD_TEMPLATES: { id: string; name: string; blurb: string; icon: SpaceIcon; make: () => Pick<Space, 'tiles' | 'links' | 'env'> }[] = [
  {
    id: 'calm',
    name: 'Just the clock',
    blurb: 'A clean start. Add what you like.',
    icon: 'moon',
    make: () => ({ tiles: CLOCK_ONLY(), links: [], env: { kind: 'orbit', scene: 'deep' } }),
  },
  {
    id: 'focus',
    name: 'Focus',
    blurb: 'Timer, tasks and notes. Nothing else.',
    icon: 'focus',
    make: () => ({
      tiles: [t('clock', 0, 0, 8, 3), t('notes', 0, 3, 4, 3), t('timer', 9, 0, 3, 3), t('tasks', 9, 3, 3, 3)],
      links: [link('Docs', 'https://docs.google.com/document'), link('ChatGPT', 'https://chatgpt.com')],
      env: { kind: 'orbit', scene: 'deep' },
    }),
  },
  {
    id: 'watch',
    name: 'Watch',
    blurb: 'What’s playing, your bookmarks and the weather.',
    icon: 'film',
    make: () => ({
      tiles: [t('clock', 0, 0, 8, 3), t('nowplaying', 9, 0, 3, 2), t('bookmarks', 9, 2, 3, 2), t('weather', 9, 4, 3, 2)],
      links: CHILL_LINKS(),
      env: { kind: 'daily' },
    }),
  },
];

/** Still the v4 starting layout? */
export function isV4Layout(id: string, tiles: Tile[]): boolean {
  const sig = tiles.map((x) => `${x.type}${x.x}${x.y}${x.w}${x.h}`).sort().join('|');
  const v4: Record<string, string[]> = {
    chill: ['nowplaying0032', 'clock3063', 'weather9032', 'headlines0233', 'cricket9232'],
    work: ['technews0034', 'clock3063', 'tasks9033', 'recent3462', 'launch9432'],
  };
  return !!v4[id] && sig === [...v4[id]].sort().join('|');
}

/** Still an untouched v5–v8 starting layout? */
export function isOldDefault(tiles: Tile[]): boolean {
  const known = new Set([
    'clock0073', 'calendar0333', 'weather9032', 'nowplaying9232', 'cricket9432', // Chill
    'notes0343', 'recent4452', 'tasks9033', 'launch9333', // Work
  ]);
  return tiles.some((x) => x.type === 'clock') && tiles.every((x) => known.has(`${x.type}${x.x}${x.y}${x.w}${x.h}`));
}

export const freshTiles = (_id: string) => CLOCK_ONLY();

export function defaultInterests(): Interests {
  return {
    region: guessRegion(),
  };
}

/** Sticky note colours. */
export const STICKY_COLORS = [
  { color: 'glass', name: 'Glass' },
  { color: '#f6d47a', name: 'Butter' },
  { color: '#f7bfa6', name: 'Peach' },
  { color: '#f5bcd3', name: 'Rose' },
  { color: '#d3c3f3', name: 'Lavender' },
  { color: '#b4d8f6', name: 'Sky' },
  { color: '#b5e3c8', name: 'Mint' },
  { color: '#d7e6ad', name: 'Pistachio' },
  { color: '#ece5d8', name: 'Paper' },
] as const;

export const defaultLook = (): Look => ({ blur: 40, fill: 26, tint: 'graphite', radius: 30, accent: '#7c6cff', dim: 12, wallBlur: 0 });

export const defaultClock = (): ClockStyle => ({
  font: 'text',
  size: 100,
  weight: 250,
  color: 'white',
  fade: 0,
  seconds: false,
  ampm: true,
  blink: true,
  date: 'long',
  greeting: true,
  weather: true,
});

export const defaultText = (): TextStyle => ({ font: 'default', scale: 100, shadow: false });

export function defaultState(): AppState {
  return {
    version: STATE_VERSION,
    settings: {
      name: '',
      hour12: guessHour12(),
      searchEngine: 'google',
      reduceMotion: false,
      units: guessFahrenheit() ? 'f' : 'c',
      timer: { work: 25, short: 5, long: 15, longEvery: 4, sound: true, autoStart: false },
      dockTopSites: true,
      look: defaultLook(),
      customEngines: [],
      clock: defaultClock(),
      text: defaultText(),
      searchNewTab: false,
      searchApps: true,
      appsNewTab: false,
      night: false,
      hideWidgets: false,
      tabTitle: '',
      freeSize: false,
      dragAnywhere: true,
    },
    interests: defaultInterests(),
    spaces: defaultSpaces(),
    activeSpace: 'work',
    apps: [],
    launch: { urls: ['https://mail.google.com', 'https://calendar.google.com'], sets: [], auto: false, lastRun: '' },
    photos: [],
    walls: [],
    todos: [],
    notes: [],
    stickies: {},
    events: [],
    clocks: [],
    timer: {
      phase: 'work',
      running: false,
      endsAt: null,
      remaining: 25 * 60_000,
      completed: 0,
      day: today(),
      focusMinutes: 0,
    },
    weather: { location: null, cache: null },
  };
}

function guessHour12(): boolean {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ?? false;
  } catch {
    return false;
  }
}

function regionCode(): string {
  try {
    return (new Intl.Locale(navigator.language).maximize().region ?? '').toLowerCase();
  } catch {
    return '';
  }
}

function guessFahrenheit(): boolean {
  return ['us', 'lr', 'mm', 'bs', 'bz', 'ky', 'pw'].includes(regionCode());
}

/** iTunes storefront guess; India when the zone says so even if the browser is en-US. */
function guessRegion(): string {
  try {
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Calcutta' || Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Kolkata')
      return 'in';
  } catch {
    /* ignore */
  }
  return regionCode() || 'us';
}
