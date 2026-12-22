import { create } from 'zustand';
import { browser } from 'wxt/browser';
import { defaultState, uid } from './defaults';
import { migrate } from './migrate';
import { writeBootCache } from './boot';
import { armFocus, armReminders } from './alarms';
import { clearPictures } from './image';
import type { AppState, Settings } from './types';

/** chrome.storage.local is the source of truth. */

const KEY = 'app';
/** localStorage copy, so the first frame doesn't wait. */
const MIRROR = 'app-mirror';
const TAB = uid();

interface Envelope {
  state: AppState;
  writer: string;
  /** When it was saved; tells a stale mirror from the real thing. */
  at?: number;
}

interface Actions {
  set: (patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void;
  setSettings: (patch: Partial<Settings>) => void;
  replace: (s: AppState) => void;
}

export type Store = AppState & { hydrated: boolean } & Actions;

export const useApp = create<Store>()((set) => ({
  ...defaultState(),
  hydrated: false,
  set: (patch) => set((s) => (typeof patch === 'function' ? patch(s) : patch)),
  setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  replace: (next) => set({ ...next }),
}));

/** Plain data only (no actions/flags), as it's saved to storage. */
export function snapshot(s: Store = useApp.getState()): AppState {
  const { version, settings, interests, spaces, activeSpace, apps, launch, photos, walls, todos, habits, meetings, icsUrl, bookmarks, bookmarkFolderId, events, clocks, notes, stickies, timer, weather } = s;
  return { version, settings, interests, spaces, activeSpace, apps, launch, photos, walls, todos, habits, meetings, icsUrl, bookmarks, bookmarkFolderId, events, clocks, notes, stickies, timer, weather };
}

const hasChromeStorage = () => typeof browser !== 'undefined' && !!browser.storage?.local;

let applyingRemote = false;
let stopped = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (stopped) return;
  const state = snapshot();
  writeBootCache(state);
  const env: Envelope = { state, writer: TAB, at: Date.now() };
  writeMirror(env);
  if (!hasChromeStorage()) return;
  browser.storage.local.set({ [KEY]: env }).catch((err: unknown) => console.error('Save failed', err));
}

function readMirror(): Envelope | null {
  try {
    return JSON.parse(localStorage.getItem(MIRROR) || 'null');
  } catch {
    return null;
  }
}

function writeMirror(env: Envelope) {
  try {
    localStorage.setItem(MIRROR, JSON.stringify(env));
  } catch {
    /* quota: the next tab just waits for chrome.storage */
  }
}

/** Apply outside state without saving it back. */
function adopt(raw: unknown) {
  applyingRemote = true;
  try {
    useApp.setState({ ...migrate(raw), hydrated: true });
  } finally {
    applyingRemote = false;
  }
}

export async function initStore(): Promise<void> {
  const mirror = readMirror();
  if (mirror?.state) {
    // Fast path: render now, then make sure chrome.storage (the source of truth) agrees.
    adopt(mirror.state);
    writeBootCache(useApp.getState());
    if (hasChromeStorage())
      browser.storage.local.get(KEY).then((got) => {
        const env = got[KEY] as Envelope | undefined;
        if (env?.state && env.at !== mirror.at) {
          adopt(env.state);
          writeMirror(env);
        } else if (!env?.state) flush();
      });
  } else {
    let raw: unknown;
    if (hasChromeStorage()) {
      const got = await browser.storage.local.get(KEY);
      raw = (got[KEY] as Envelope | undefined)?.state;
    } else raw = undefined;
    useApp.setState({ ...migrate(raw), hydrated: true });
    flush(); // also creates the mirror
  }

  useApp.subscribe((s, prev) => {
    if (!s.hydrated || applyingRemote) return;
    // Settings changes repaint instantly from the cache; debounce everything else.
    if (s.settings !== prev.settings || s.spaces !== prev.spaces || s.activeSpace !== prev.activeSpace) writeBootCache(s);
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 200);
    if (s.events !== prev.events) armReminders(s.events).catch(() => {});
    if (s.timer !== prev.timer) armFocus(s.timer).catch(() => {});
  });
  armReminders(useApp.getState().events).catch(() => {});

  if (hasChromeStorage()) {
    browser.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[KEY]) return;
      const env = changes[KEY].newValue as Envelope | undefined;
      if (!env || env.writer === TAB) return;
      adopt(env.state);
    });
  }

  // Don't lose the last keystrokes when the tab closes.
  addEventListener('pagehide', () => timer && flush());
  document.addEventListener('visibilitychange', () => document.hidden && timer && flush());
}

/** Wipe everything back to first-install state. */
export async function resetAll(): Promise<void> {
  stopped = true;
  if (timer) clearTimeout(timer);
  await clearPictures().catch(() => {});
  if (hasChromeStorage()) await browser.storage.local.clear();
  localStorage.clear();
  location.reload();
}
