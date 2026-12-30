import type { CalEvent, Meeting, Repeat } from './types';

/** Calendar events. No React: the background worker uses this too. */

const DAY = 86_400_000;
/** An all-day event reminds you at this hour. */
const ALL_DAY_REMIND_HOUR = 9;

export const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const REPEATS: { v: Repeat; l: string }[] = [
  { v: 'none', l: 'Doesn’t repeat' },
  { v: 'daily', l: 'Every day' },
  { v: 'weekly', l: 'Every week' },
  { v: 'monthly', l: 'Every month' },
  { v: 'yearly', l: 'Every year' },
];

export const REMINDERS: { v: number; l: string }[] = [
  { v: -1, l: 'No reminder' },
  { v: 0, l: 'At the time' },
  { v: 5, l: '5 minutes before' },
  { v: 15, l: '15 minutes before' },
  { v: 30, l: '30 minutes before' },
  { v: 60, l: '1 hour before' },
  { v: 1440, l: '1 day before' },
];

const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

/** Does this event happen on that local day (YYYY-MM-DD)? */
export function occursOn(ev: CalEvent, iso: string): boolean {
  if (iso < ev.date) return false;
  if (ev.repeat === 'none') return iso === ev.date;
  if (ev.repeat === 'daily') return true;
  const d = parseIso(iso);
  const s = parseIso(ev.date);
  if (ev.repeat === 'weekly') return Math.round((d.getTime() - s.getTime()) / DAY) % 7 === 0;
  // The 31st falls on a month's last day when the month is shorter; likewise Feb 29.
  const target = Math.min(s.getDate(), daysIn(d.getFullYear(), d.getMonth()));
  if (ev.repeat === 'monthly') return d.getDate() === target;
  return d.getMonth() === s.getMonth() && d.getDate() === target;
}

/** When that occurrence starts (an all-day one starts at midnight). */
export function startOf(ev: CalEvent, iso: string): number {
  const d = parseIso(iso);
  if (ev.time) {
    const [h, m] = ev.time.split(':').map(Number);
    d.setHours(h, m, 0, 0);
  }
  return d.getTime();
}

/** When to notify for that occurrence. */
export function remindAtOf(ev: CalEvent, iso: string): number {
  const base = ev.time ? startOf(ev, iso) : startOf(ev, iso) + ALL_DAY_REMIND_HOUR * 3_600_000;
  return base - Math.max(0, ev.remind) * 60_000;
}

export interface Due {
  ev: CalEvent;
  startMs: number;
  /** When it should ring. */
  remindAt: number;
  /** "before": the heads-up. "start": the moment itself. */
  phase: 'before' | 'start';
}

/** Reminders due in (fromMs, toMs]. */
export function dueReminders(events: CalEvent[], fromMs: number, toMs: number): Due[] {
  const out: Due[] = [];
  const first = parseIso(isoOf(new Date(fromMs)));
  const span = Math.min(40, 3 + Math.ceil((toMs - fromMs) / DAY));
  for (const ev of events) {
    const wantsStart = !!ev.time && (ev.remind >= 0 || ev.countdown);
    if (ev.remind < 0 && !wantsStart) continue;
    for (let i = 0; i <= span; i++) {
      const iso = isoOf(new Date(first.getFullYear(), first.getMonth(), first.getDate() + i));
      if (!occursOn(ev, iso)) continue;
      const startMs = startOf(ev, iso);
      if (ev.remind > 0 || (ev.remind === 0 && !ev.time)) {
        const at = remindAtOf(ev, iso);
        if (at > fromMs && at <= toMs) out.push({ ev, startMs, remindAt: at, phase: 'before' });
      }
      if (wantsStart && startMs > fromMs && startMs <= toMs) out.push({ ev, startMs, remindAt: startMs, phase: 'start' });
    }
  }
  return out.sort((a, b) => a.remindAt - b.remindAt);
}

/** The next occurrence; a past one-off keeps its date. */
export function nextStart(ev: CalEvent, nowMs: number): number {
  if (ev.repeat === 'none') return startOf(ev, ev.date);
  const base = parseIso(isoOf(new Date(nowMs)));
  for (let i = 0; i <= 400; i++) {
    const iso = isoOf(new Date(base.getFullYear(), base.getMonth(), base.getDate() + i));
    if (!occursOn(ev, iso)) continue;
    const s = startOf(ev, iso);
    if (s + (ev.time ? 0 : DAY) > nowMs) return s;
  }
  return startOf(ev, ev.date);
}

export interface Left {
  /** "3 days", "4h 12m", "Today" … */
  text: string;
  /** A second line under it ("until Fri 12 Dec"). */
  over: boolean;
  /** Within the day. */
  soon: boolean;
}

/** How long until a start, as a short phrase. */
export function timeLeft(ev: CalEvent, startMs: number, now: Date): Left {
  if (!ev.time) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const days = Math.round((startMs - today) / DAY);
    if (days < 0) return { text: 'Ended', over: true, soon: false };
    if (days === 0) return { text: 'Today', over: false, soon: true };
    if (days === 1) return { text: 'Tomorrow', over: false, soon: true };
    return { text: `${days} days`, over: false, soon: false };
  }
  const ms = startMs - now.getTime();
  if (ms <= -3_600_000) return { text: 'Ended', over: true, soon: false };
  if (ms <= 0) return { text: 'Now', over: false, soon: true };
  const mins = Math.ceil(ms / 60_000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d >= 2) return { text: `${d} days`, over: false, soon: false };
  if (d === 1) return { text: h ? `1d ${h}h` : '1 day', over: false, soon: false };
  if (h) return { text: m ? `${h}h ${m}m` : `${h}h`, over: false, soon: true };
  return { text: `${m} min`, over: false, soon: true };
}

/** "14:30" → "2:30 PM" or "14:30", following the 12/24-hour setting. */
export function fmtTime(hhmm: string, hour12: boolean): string {
  if (!hhmm) return 'All day';
  const [h, m] = hhmm.split(':').map(Number);
  if (!hour12) return `${pad(h)}:${pad(m)}`;
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Events on a day, all-day first then by time. */
export function eventsOn(events: CalEvent[], iso: string): CalEvent[] {
  return events.filter((e) => occursOn(e, iso)).sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
}

/** A link to a video call. */
export const CALL_RE = /https?:\/\/(?:meet\.google\.com|[\w.-]*zoom\.us|teams\.(?:microsoft|live)\.com|[\w.-]*webex\.com|whereby\.com)[^\s\\;"'<>)]*/i;

export const ICS_CACHE_KEY = 'nt:ics-cache:v3';
export const GOOGLE_CACHE_KEY = 'nt:gcal-cache:v1';

/** A meeting covers this day. */
export const meetsOn = (m: Meeting, iso: string) => m.date <= iso && iso <= (m.until ?? m.date);

/** End time to save for a meeting. */
export const endTime = (start: Date, end: Date) => (isoOf(end) === isoOf(start) ? `${pad(end.getHours())}:${pad(end.getMinutes())}` : '24:00');

/** When a meeting is over: 30 minutes after the start if its end isn't known. */
export function endOf(m: Meeting): string {
  if (m.end || !m.time) return m.end || '24:00';
  const start = new Date(startOf({ time: m.time } as CalEvent, m.date));
  return endTime(start, new Date(start.getTime() + 30 * 60_000));
}

/** The line under a meeting that has begun. */
export const startedText = (hhmm: string, startMs: number, now: number, hour12: boolean) => (now - startMs < 2 * 60_000 ? `Starting now · ${fmtTime(hhmm, hour12)}` : `Started at ${fmtTime(hhmm, hour12)}`);

/** A meeting's reminder id. Keys are split at ":". */
export const reminderId = (m: Meeting) => `mtg-${m.id.replace(/:/g, '_')}`;

/** Reminders for meetings in the next 30 days. */
export function meetingReminders(list: Meeting[], minutes = 10): CalEvent[] {
  if (minutes < 0) return [];
  const now = new Date();
  const from = isoOf(now);
  const to = isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30));
  return list
    .filter((m) => m.time && !m.quiet && m.date >= from && m.date <= to)
    .map((m) => ({
      id: reminderId(m),
      title: m.title,
      date: m.date,
      time: m.time,
      repeat: 'none',
      remind: minutes,
      countdown: false,
      meeting: m.url ? { url: m.url } : {},
    }));
}

let savedRaw = '';
let saved: Meeting[] = [];

/** Meetings from Google Calendar and the .ics link. The same list until one changes. */
export function cachedMeetings(): Meeting[] {
  const raws = [GOOGLE_CACHE_KEY, ICS_CACHE_KEY].map((k) => localStorage.getItem(k) ?? '');
  const raw = raws.join('\n');
  if (raw === savedRaw) return saved;
  const [google, ics] = raws.map((r) => {
    try {
      const c = JSON.parse(r || 'null') as { events?: Meeting[] } | null;
      return Array.isArray(c?.events) ? c.events : [];
    } catch {
      return [];
    }
  });
  // The .ics link may be the same Google calendar.
  const keyOf = (m: Meeting) => `${m.date}|${m.time}|${m.title}`;
  const seen = new Set(google.map(keyOf));
  savedRaw = raw;
  saved = [...google, ...ics.filter((m) => !seen.has(keyOf(m)))];
  return saved;
}
