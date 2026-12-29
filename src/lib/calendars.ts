import { useSyncExternalStore } from 'react';
import { armReminders, MEETINGS } from './alarms';
import { cachedMeetings, GOOGLE_CACHE_KEY, ICS_CACHE_KEY, isoOf, meetingReminders } from './events';
import { connectGoogle, disconnectGoogle, getGoogle, NeedsSignIn, readGoogle, setGoogle, type GConfig, type GMeeting } from './google';
import { parseIcs } from './ics';
import { useApp } from './store';
import type { Meeting } from './types';

/** Keeps synced calendars fresh while a new tab is open, whichever widgets are on it. */

const STALE = 15 * 60_000;
const RETRY = 5 * 60_000;

interface Cache {
  /** The .ics link or the Google account it came from. */
  source: string;
  from: string;
  at: number;
  events: Meeting[];
}

interface Status {
  busy: boolean;
  icsError: string;
  googleError: string;
  google: GConfig;
  /** When Google was last read. */
  googleAt: number;
}

let running = 0;
let icsError = '';
let googleError = '';
const failed = { ics: 0, google: 0 };
const listeners = new Set<() => void>();
let status: Status = { busy: false, icsError, googleError, google: getGoogle(), googleAt: 0 };

function emit() {
  status = { busy: running > 0, icsError, googleError, google: getGoogle(), googleAt: readCache(GOOGLE_CACHE_KEY)?.at ?? 0 };
  listeners.forEach((l) => l());
  void saveReminders();
}

let sent = '';
/** Hands upcoming meetings to the background worker, which rings for them. */
async function saveReminders() {
  const { meetings, settings, events, hydrated } = useApp.getState();
  if (!hydrated) return;
  const list = meetingReminders([...(meetings ?? []), ...cachedMeetings()], settings.meetingRemind);
  const next = JSON.stringify(list);
  if (next === sent) return;
  sent = next;
  await browser.storage.local.set({ [MEETINGS]: list });
  await armReminders(events);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useMeetings = (): Meeting[] => useSyncExternalStore(subscribe, cachedMeetings);
export const useCalendars = (): Status => useSyncExternalStore(subscribe, () => status);

function readCache(key: string): Cache | null {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') as Cache | null;
  } catch {
    return null;
  }
}

/** Last month to six months ahead. */
function range() {
  const d = new Date();
  return { from: isoOf(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: isoOf(new Date(d.getFullYear(), d.getMonth() + 7, 0)) };
}

const isFresh = (key: string, source: string, maxAge: number) => {
  const c = readCache(key);
  return !!c && c.source === source && c.from === range().from && Date.now() - c.at < maxAge;
};

const save = (key: string, source: string, from: string, events: Meeting[]) =>
  localStorage.setItem(key, JSON.stringify({ source, from, at: Date.now(), events } satisfies Cache));

async function syncIcs(maxAge: number) {
  const url = useApp.getState().icsUrl ?? '';
  if (!url) {
    localStorage.removeItem(ICS_CACHE_KEY);
    icsError = '';
    return;
  }
  if (isFresh(ICS_CACHE_KEY, url, maxAge)) {
    icsError = '';
    return;
  }
  try {
    const { from, to } = range();
    const events = await readIcs(url, from, to);
    if ((useApp.getState().icsUrl ?? '') === url) save(ICS_CACHE_KEY, url, from, events);
    icsError = '';
  } catch {
    failed.ics = Date.now();
    icsError = 'This link didn’t load. Click Save to allow access and try again.';
  }
}

async function readIcs(url: string, from: string, to: string): Promise<Meeting[]> {
  const res = await fetch(url, { cache: 'no-cache' });
  const text = res.ok ? await res.text() : '';
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('not a calendar');
  return parseIcs(text, from, to);
}

async function syncGoogle(maxAge: number) {
  const { email } = getGoogle();
  if (!email) {
    localStorage.removeItem(GOOGLE_CACHE_KEY);
    googleError = '';
    return;
  }
  if (isFresh(GOOGLE_CACHE_KEY, email, maxAge)) {
    googleError = '';
    return;
  }
  try {
    const { from, to } = range();
    const events = await readGoogle(from, to);
    const now = getGoogle();
    if (now.email === email) {
      const on = new Set(now.calendars.filter((c) => c.on).map((c) => c.id));
      save(GOOGLE_CACHE_KEY, email, from, events.filter((e) => on.has(e.cal)));
    }
    googleError = '';
  } catch (e) {
    failed.google = Date.now();
    googleError = e instanceof NeedsSignIn ? '' : e instanceof Error && !(e instanceof TypeError) ? e.message : 'Couldn’t reach Google Calendar.';
  }
}

/** Reads what is older than maxAge. One tab at a time, so several open tabs ask once. */
export async function refreshCalendars(maxAge = 0): Promise<void> {
  const due = (at: number) => !maxAge || Date.now() - at > RETRY;
  running++;
  emit();
  try {
    await Promise.all([
      due(failed.ics) && navigator.locks.request('nt-ics', () => syncIcs(maxAge)),
      due(failed.google) && navigator.locks.request('nt-gcal', () => syncGoogle(maxAge)),
    ]);
  } finally {
    running--;
    emit();
  }
}

export function startCalendarSync() {
  const tick = () => {
    const { icsUrl } = useApp.getState();
    if (icsUrl || getGoogle().email || readCache(ICS_CACHE_KEY)) void refreshCalendars(STALE);
  };
  emit();
  tick();
  setInterval(tick, 60_000);
  document.addEventListener('visibilitychange', () => !document.hidden && tick());
  addEventListener('storage', (e) => {
    if (!e.key || e.key.startsWith('nt:gcal') || e.key === ICS_CACHE_KEY) emit();
  });
  // A restored backup or another tab can change the link.
  useApp.subscribe((s, prev) => {
    if (s.icsUrl !== prev.icsUrl) void refreshCalendars(STALE);
    if (s.meetings !== prev.meetings || s.settings.meetingRemind !== prev.settings.meetingRemind) void saveReminders();
  });
}

/** Saves an .ics link once it loads. Returns what went wrong, or ''. */
export async function saveIcs(link: string): Promise<string> {
  const url = link.trim().replace(/^webcal:/i, 'https:');
  if (!url) {
    useApp.getState().set({ icsUrl: '' });
    return '';
  }
  if (!/^https?:$/.test(URL.canParse(url) ? new URL(url).protocol : '')) return 'Paste the full link, starting with https://';
  // Must come first: Chrome only asks right after a click.
  await browser.permissions.request({ origins: [`${new URL(url).origin}/*`] }).catch(() => false);
  try {
    const { from, to } = range();
    const events = await readIcs(url, from, to);
    save(ICS_CACHE_KEY, url, from, events);
    icsError = '';
    failed.ics = 0;
    useApp.getState().set({ icsUrl: url });
    emit();
    return '';
  } catch {
    return 'That link didn’t load a calendar. Check it and allow access when Chrome asks.';
  }
}

/** Returns what went wrong, or ''. */
export async function connect(clientId: string): Promise<string> {
  try {
    await connectGoogle(clientId);
  } catch (e) {
    return e instanceof TypeError ? 'Couldn’t reach Google. Check your connection.' : e instanceof Error ? e.message : 'Couldn’t connect.';
  }
  await refreshCalendars();
  return googleError;
}

export function disconnect() {
  disconnectGoogle();
  localStorage.removeItem(GOOGLE_CACHE_KEY);
  googleError = '';
  emit();
}

export function showCalendar(id: string, on: boolean) {
  const { calendars } = getGoogle();
  setGoogle({ calendars: calendars.map((c) => (c.id === id ? { ...c, on } : c)) });
  const c = readCache(GOOGLE_CACHE_KEY);
  // Hide at once; showing needs a read.
  if (!on && c) localStorage.setItem(GOOGLE_CACHE_KEY, JSON.stringify({ ...c, events: (c.events as GMeeting[]).filter((e) => e.cal !== id) }));
  void refreshCalendars();
}
