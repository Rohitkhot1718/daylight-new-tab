// Changing AppState? Bump STATE_VERSION and add a migration.

export type WidgetType =
  | 'clock'
  | 'nowplaying'
  | 'recent'
  | 'docs'
  | 'photos'
  | 'launch'
  | 'worldclock'
  | 'githubactivity'
  | 'githubwork'
  | 'countdown'
  | 'weather'
  | 'notes'
  | 'sticky'
  | 'tasks'
  | 'timer'
  | 'progress'
  | 'habits'
  | 'meetings'
  | 'bookmarks'
  | 'calendar';

/** Position and size in grid cells. */
export interface Tile {
  id: string;
  type: WidgetType;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SPACE_ICON_IDS = [
  'coffee',
  'briefcase',
  'focus',
  'book',
  'code',
  'trophy',
  'music',
  'film',
  'gamepad',
  'moon',
  'plane',
  'dumbbell',
  'palette',
  'home',
  'heart',
  'sparkles',
] as const;
export type SpaceIcon = (typeof SPACE_ICON_IDS)[number];

/** A mood: its own widgets, its own world behind them and its own dock. */
export interface Space {
  id: string;
  name: string;
  icon: SpaceIcon;
  tiles: Tile[];
  env: Environment;
  links: QuickLink[];
}

/** A built-in engine id (search.ts) or a custom engine's id. */
export type SearchEngine = string;

export interface CustomEngine {
  id: string;
  name: string;
  /** Search URL with %s where the query goes. */
  url: string;
}

/** The world behind everything. Orbit scenes are drawn live; the rest are photos. */
export type Environment =
  | { kind: 'orbit'; scene: 'earth' | 'mars' | 'deep' }
  | { kind: 'daily' }
  /** A picture saved on this device. */
  | { kind: 'image'; id: string; rev: number }
  /** A picture on the web (a built-in wallpaper, or a link that couldn't be downloaded). */
  | { kind: 'web'; url: string };

/** How widgets (and the command bar) look over the wallpaper. */
export interface Look {
  /** Backdrop blur, px (0 = clear glass). */
  blur: number;
  /** How solid the glass is, 0–90 %. */
  fill: number;
  tint: 'graphite' | 'midnight' | 'frost';
  /** Corner radius, px. */
  radius: number;
  /** Accent for switches, selection and focus. */
  accent: string;
  /** Dim the wallpaper, 0–60 %. */
  dim: number;
  /** Blur the wallpaper, 0–30 px. */
  wallBlur: number;
}

/** Bundled fonts (fonts.ts). */
export type FontId = 'default' | 'segoe' | 'manrope' | 'outfit' | 'space' | 'sora' | 'quicksand' | 'playfair' | 'mono';

/** The big clock (Settings → Clock). */
export interface ClockStyle {
  /** A font, or 'text' to follow the text font. */
  font: FontId | 'text';
  /** % of the biggest size its tile allows, 40–100. */
  size: number;
  /** 100–800. */
  weight: number;
  /** 'white', 'accent' or a hex colour (a wallpaper colour or your own). */
  color: string;
  /** Fades the digits toward their bottom, 0–100 %. */
  fade: number;
  seconds: boolean;
  ampm: boolean;
  blink: boolean;
  date: 'long' | 'short' | 'numeric' | 'off';
  /** The greeting / weather / tasks line under the time. */
  greeting: boolean;
  /** Weather beside the date. */
  weather: boolean;
  /** Calm daily quote under the greeting. */
  quote?: boolean;
  /** Optional personal mantra overriding the daily quote rotation. */
  customQuote?: string;
}

/** Text everywhere else (Settings → Fonts & text). */
export interface TextStyle {
  font: FontId;
  /** Widget text size, 85–125 %. */
  scale: number;
  /** A soft shadow under widget text, for bright wallpapers. */
  shadow: boolean;
}

export interface Settings {
  name: string;
  hour12: boolean;
  searchEngine: SearchEngine;
  reduceMotion: boolean;
  units: 'c' | 'f';
  timer: TimerSettings;
  /** Show your most visited sites in the Apps launcher. */
  dockTopSites: boolean;
  look: Look;
  customEngines: CustomEngine[];
  clock: ClockStyle;
  text: TextStyle;
  /** Open search results in a new tab. */
  searchNewTab: boolean;
  /** Suggest your apps while you type in search. */
  searchApps: boolean;
  /** Open apps (bar, launcher, suggestions) in a new tab. */
  appsNewTab: boolean;
  /** Night: dims the wallpaper and widgets until you point at them. */
  night: boolean;
  /** Hide every widget except the clock. */
  hideWidgets: boolean;
  /** The browser tab's name. */
  tabTitle: string;
  /** Widgets: any size, by dragging a corner (off: each widget's preset sizes). */
  freeSize: boolean;
  /** Drag widgets to move them without turning on Edit layout. */
  dragAnywhere: boolean;
  /** Replace frosted glass blur with solid surfaces for lower GPU usage. */
  reduceTransparency?: boolean;
  /** Minutes before a meeting to ring; -1 for never. 10 when not set. */
  meetingRemind?: number;
  /** Subtle time-of-day atmospheric tint over the wallpaper. */
  ambientShift?: boolean;
}

/** What you follow. Edited in Settings → For You. */
export interface Interests {
  /** Country, e.g. "in", "us": regional apps and Amazon's store. */
  region: string;
}

export interface TabSet {
  id: string;
  name: string;
  urls: string[];
}

export interface Launch {
  /** The Start my day set: opens on its own on the first new tab of the day if `auto` is on. */
  urls: string[];
  /** Other named sets of tabs, each opened as a Chrome tab group. */
  sets: TabSet[];
  /** Open them on the first new tab of each day. */
  auto: boolean;
  lastRun: string;
}

export interface TimerSettings {
  work: number; // minutes
  short: number;
  long: number;
  longEvery: number; // long break after N focus sessions
  sound: boolean;
  autoStart: boolean;
}

export interface QuickLink {
  id: string;
  title: string;
  url: string;
}

/** A note in the Notes app (shared by every mood). */
export interface Note {
  id: string;
  title: string;
  body: string;
  /** Last edited, epoch ms. */
  at: number;
  star: boolean;
}

/** A sticky note widget's own text and colour, keyed by its tile id. */
export interface Sticky {
  text: string;
  color: string;
  at: number;
}

export interface Todo {
  id: string;
  text: string;
  done: boolean;
  /** The day it was ticked off (local YYYY-MM-DD), for Daily Progress. */
  doneOn?: string;
}

export interface Habit {
  id: string;
  name: string;
  /** Local YYYY-MM-DD dates completed (kept trimmed to recent history). */
  days: string[];
}

export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

/** One dated thing: shows on the Calendar, can remind you, can count down. */
export interface CalEvent {
  id: string;
  title: string;
  /** Local YYYY-MM-DD of the first (or only) occurrence. */
  date: string;
  /** 24h HH:MM, or '' for an all-day event. */
  time: string;
  repeat: Repeat;
  /** Minutes before the start to notify; -1 for no reminder. */
  remind: number;
  /** Also shown in the Countdown widget. */
  countdown: boolean;
  /** A meeting's reminder. */
  meeting?: { url?: string };
}

export interface WorldClock {
  name: string;
  /** IANA time zone, e.g. "Asia/Tokyo". */
  zone: string;
}

export interface Meeting {
  id: string;
  title: string;
  /** Local YYYY-MM-DD date. */
  date: string;
  /** 24h HH:MM start time; '' for an all-day event from a synced calendar. */
  time: string;
  /** 24h HH:MM end time, or 24:00 when it goes past midnight. */
  end?: string;
  /** Last day of an all-day event that covers several. */
  until?: string;
  /** Shown, but never rings: someone else's calendar, or focus time. */
  quiet?: boolean;
  /** Optional Meet / Zoom / Teams / call URL. */
  url?: string;
}

export type TimerPhase = 'work' | 'short' | 'long';

export interface TimerState {
  phase: TimerPhase;
  running: boolean;
  /** Epoch ms when the running phase ends. */
  endsAt: number | null;
  /** Remaining ms while paused. */
  remaining: number;
  /** Completed focus sessions in the current cycle. */
  completed: number;
  /** Local date + focus minutes, for the daily total. */
  day: string;
  focusMinutes: number;
}

export interface WeatherLocation {
  name: string;
  country?: string;
  lat: number;
  lon: number;
}

export interface WeatherData {
  temp: number;
  code: number;
  isDay: boolean;
  hourly: { hour: number; temp: number; code: number; isDay: boolean }[];
  daily: { date: string; max: number; min: number; code: number }[];
}

export interface WeatherState {
  location: WeatherLocation | null;
  cache: { fetchedAt: number; key: string; data: WeatherData } | null;
}

export interface AppState {
  version: number;
  settings: Settings;
  interests: Interests;
  spaces: Space[];
  activeSpace: string;
  /** Apps you added to the launcher yourself (the built-in catalog lives in apps.ts). */
  apps: QuickLink[];
  launch: Launch;
  /** Photo ids (blobs live in IndexedDB). */
  photos: string[];
  /** Wallpapers saved on this device (uploads and downloaded links), newest first. */
  walls: string[];
  todos: Todo[];
  /** Daily habits & streaks (optional, defaults to empty). */
  habits?: Habit[];
  /** Manual meetings & optional ICS calendar feed URL. */
  meetings?: Meeting[];
  icsUrl?: string;
  /** Pinned quick-link bookmarks & optional Chrome bookmarks folder id. */
  bookmarks?: QuickLink[];
  bookmarkFolderId?: string;
  /** Calendar events (reminders and countdowns are the same list). */
  events: CalEvent[];
  /** Cities in the World Clock widget. */
  clocks: WorldClock[];
  /** The Notes app, newest first. */
  notes: Note[];
  /** Sticky notes on the board, by tile id. */
  stickies: Record<string, Sticky>;
  timer: TimerState;
  weather: WeatherState;
}
