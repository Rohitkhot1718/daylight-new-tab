import { CALL_RE, endTime } from './events';
import type { Meeting } from './types';

/** Reads .ics calendars. "Wall" times are clock readings kept as UTC. */

const DAY = 86_400_000;
const URL_RE = /https?:\/\/[^\s\\;"'<>)]+/i;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

interface Stamp {
  wall: number;
  /** A date without a time. */
  allDay: boolean;
  utc: boolean;
  tz: string;
}

interface Observance {
  wall: number;
  offset: number;
  rule: Rule | null;
}

type Zones = Map<string, Observance[]>;

interface VEvent {
  uid: string;
  title: string;
  start: Stamp | null;
  end: Stamp | null;
  rule: Rule | null;
  extra: Stamp[];
  skip: Stamp[];
  /** Set when this replaces one date of a repeating event. */
  instead: Stamp | null;
  cancelled: boolean;
  url?: string;
}

interface Rule {
  freq: string;
  every: number;
  count: number;
  until: Stamp | null;
  byDay: { n: number; day: number }[];
  byMonthDay: number[];
  byMonth: number[];
  bySetPos: number[];
  weekStart: number;
}

/** Quoted parameters may hold ; and : */
function readLine(line: string): Prop | null {
  let quoted = false;
  let from = 0;
  const parts: string[] = [];
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === ';' || c === ':')) {
      parts.push(line.slice(from, i));
      from = i + 1;
      if (c === ':') {
        const params: Record<string, string> = {};
        for (const p of parts.slice(1)) {
          const eq = p.indexOf('=');
          if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
        }
        return { name: parts[0].toUpperCase(), params, value: line.slice(from).trim() };
      }
    }
  }
  return null;
}

function readStamp(value: string, tz = ''): Stamp | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}(Z)?)?/);
  if (!m) return null;
  return { wall: Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)), allDay: !m[4], utc: !!m[6], tz };
}

const stampOf = (p: Prop) => readStamp(p.value, p.params.TZID);
const stampsOf = (p: Prop) => p.value.split(',').flatMap((v) => readStamp(v.trim(), p.params.TZID) ?? []);
const numbers = (v?: string) => (v ? v.split(',').map(Number).filter(Number.isFinite) : []);

function readRule(value: string): Rule | null {
  const f: Record<string, string> = {};
  for (const bit of value.toUpperCase().split(';')) {
    const [k, v] = bit.split('=');
    if (v) f[k] = v;
  }
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(f.FREQ)) return null;
  return {
    freq: f.FREQ,
    every: Math.max(1, parseInt(f.INTERVAL, 10) || 1),
    count: parseInt(f.COUNT, 10) || 0,
    until: f.UNTIL ? readStamp(f.UNTIL) : null,
    byDay: (f.BYDAY ?? '').split(',').flatMap((x) => {
      const m = x.match(/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/);
      return m ? [{ n: Number(m[1] ?? 0), day: WEEKDAYS.indexOf(m[2]) }] : [];
    }),
    byMonthDay: numbers(f.BYMONTHDAY),
    byMonth: numbers(f.BYMONTH),
    bySetPos: numbers(f.BYSETPOS),
    weekStart: Math.max(0, WEEKDAYS.indexOf(f.WKST ?? 'MO')),
  };
}

/* ---------- repeating ---------- */

/** The days of one month a monthly or yearly rule falls on. */
function daysInMonth(r: Rule, y: number, m: number, startDay: number): number[] {
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const wanted = r.byMonthDay.map((d) => (d < 0 ? last + 1 + d : d));
  if (!r.byDay.length) return (wanted.length ? wanted : [startDay]).filter((d) => d >= 1 && d <= last);
  const out: number[] = [];
  for (const { n, day } of r.byDay) {
    const all: number[] = [];
    for (let d = 1 + ((day - first + 7) % 7); d <= last; d += 7) all.push(d);
    if (!n) out.push(...all);
    else {
      const d = all[n > 0 ? n - 1 : all.length + n];
      if (d) out.push(d);
    }
  }
  return wanted.length ? out.filter((d) => wanted.includes(d)) : out;
}

/** Every start of a repeating event whose wall time is in [from, to]. */
function expand(r: Rule, start: number, from: number, to: number): number[] {
  const s = new Date(start);
  const clock = start % DAY < 0 ? (start % DAY) + DAY : start % DAY;
  const midnight = start - clock;
  const y0 = s.getUTCFullYear();
  const m0 = s.getUTCMonth();
  const date = s.getUTCDate();
  const week0 = midnight - ((s.getUTCDay() - r.weekStart + 7) % 7) * DAY;

  /** Midnights in the k-th day, week, month or year of the rule. */
  const period = (k: number): { at: number; days: number[] } => {
    if (r.freq === 'DAILY') {
      const at = midnight + k * DAY;
      const d = new Date(at);
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      const ok =
        (!r.byDay.length || r.byDay.some((b) => b.day === d.getUTCDay())) &&
        (!r.byMonthDay.length || r.byMonthDay.some((n) => (n < 0 ? last + 1 + n : n) === d.getUTCDate()));
      return { at, days: ok ? [at] : [] };
    }
    if (r.freq === 'WEEKLY') {
      const at = week0 + k * 7 * DAY;
      const days = r.byDay.length ? r.byDay.map((b) => b.day) : [s.getUTCDay()];
      return { at, days: days.map((d) => at + ((d - r.weekStart + 7) % 7) * DAY) };
    }
    if (r.freq === 'MONTHLY') {
      const d = new Date(Date.UTC(y0, m0 + k, 1));
      return { at: d.getTime(), days: daysInMonth(r, d.getUTCFullYear(), d.getUTCMonth(), date).map((n) => d.getTime() + (n - 1) * DAY) };
    }
    const y = y0 + k;
    const months = r.byMonth.length ? r.byMonth.map((m) => m - 1) : [m0];
    return { at: Date.UTC(y, 0, 1), days: months.flatMap((m) => daysInMonth(r, y, m, date).map((n) => Date.UTC(y, m, n))) };
  };

  const length = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[r.freq]! * DAY;
  // Without a count nothing depends on the earlier dates, so start near the days asked for.
  let k = r.count ? 0 : Math.max(0, Math.floor((from - midnight) / length / r.every) - 1) * r.every;
  const out: number[] = [];
  let seen = 0;
  for (let guard = 0; guard < 20_000; guard++, k += r.every) {
    const p = period(k);
    if (p.at > to) break;
    let days = [...new Set(p.days)].sort((a, b) => a - b);
    if (r.byMonth.length) days = days.filter((d) => r.byMonth.includes(new Date(d).getUTCMonth() + 1));
    if (r.bySetPos.length) days = days.filter((_, i) => r.bySetPos.includes(i + 1) || r.bySetPos.includes(i - days.length));
    for (const d of days) {
      const at = d + clock;
      if (at < start) continue;
      if (r.count && ++seen > r.count) return out;
      if (at >= from && at <= to) out.push(at);
    }
  }
  return out;
}

/* ---------- time zones ---------- */

const formats = new Map<string, Intl.DateTimeFormat | null>();

function formatFor(tz: string): Intl.DateTimeFormat | null {
  let f = formats.get(tz);
  if (f === undefined) {
    f = null;
    // Some apps write a path in front: /freeassociation.sourceforge.net/Europe/Paris
    for (const name of [tz, tz.split('/').slice(-2).join('/')]) {
      try {
        f = new Intl.DateTimeFormat('en-US', { timeZone: name, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
        break;
      } catch {
        /* not a name the browser knows */
      }
    }
    formats.set(tz, f);
  }
  return f;
}

/** The wall time in a zone at a real moment. */
function wallAt(f: Intl.DateTimeFormat, ms: number): number {
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(ms)) p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
}

/** A stamp's wall time as a real moment. */
function toMoment(wall: number, at: Pick<Stamp, 'utc' | 'tz'>, zones: Zones): number {
  if (at.utc) return wall;
  const f = at.tz ? formatFor(at.tz) : null;
  if (f) {
    const guess = wall - (wallAt(f, wall) - wall);
    return guess - (wallAt(f, guess) - wall);
  }
  const rules = zones.get(at.tz);
  if (rules?.length) {
    // The latest change (to summer or winter time) before this moment decides the offset.
    let best = rules[0];
    let since = -Infinity;
    for (const o of rules) {
      const on = o.rule ? expand(o.rule, o.wall, wall - 370 * DAY, wall).at(-1) : o.wall <= wall ? o.wall : undefined;
      if (on !== undefined && on > since) {
        since = on;
        best = o;
      }
    }
    return wall - best.offset;
  }
  const d = new Date(wall); // no zone given: the time on this computer's clock
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()).getTime();
}

const readOffset = (v: string) => {
  const m = v.match(/^([+-])(\d{2})(\d{2})/);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60_000 : 0;
};

/* ---------- the file ---------- */

const plain = (v: string) => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1');

function readFile(text: string): { events: VEvent[]; zones: Zones } {
  const events: VEvent[] = [];
  const zones: Zones = new Map();
  const inside: string[] = [];
  let ev: VEvent | null = null;
  let call = '';
  let other = '';
  let zone: Observance[] = [];
  let zoneId = '';
  let change: Observance | null = null;

  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const p = readLine(line);
    if (!p) continue;
    if (p.name === 'BEGIN') {
      inside.push(p.value);
      if (p.value === 'VEVENT') {
        ev = { uid: '', title: '', start: null, end: null, rule: null, extra: [], skip: [], instead: null, cancelled: false };
        call = other = '';
      } else if (p.value === 'VTIMEZONE') {
        zone = [];
        zoneId = '';
      } else if (inside.at(-2) === 'VTIMEZONE') change = { wall: 0, offset: 0, rule: null };
      continue;
    }
    if (p.name === 'END') {
      inside.pop();
      if (p.value === 'VEVENT' && ev) {
        ev.url = call || other || undefined;
        events.push(ev);
        ev = null;
      } else if (p.value === 'VTIMEZONE') zones.set(zoneId, zone);
      else if (change && inside.at(-1) === 'VTIMEZONE') {
        zone.push(change);
        change = null;
      }
      continue;
    }
    const at = inside.at(-1);
    if (at === 'VTIMEZONE' && p.name === 'TZID') zoneId = p.value;
    else if (change) {
      if (p.name === 'DTSTART') change.wall = readStamp(p.value)?.wall ?? 0;
      else if (p.name === 'TZOFFSETTO') change.offset = readOffset(p.value);
      else if (p.name === 'RRULE') change.rule = readRule(p.value);
    } else if (ev && at === 'VEVENT') {
      // (An alarm inside the event has its own lines, which aren't the event's.)
      if (p.name === 'UID') ev.uid = p.value;
      else if (p.name === 'SUMMARY') ev.title = plain(p.value).trim();
      else if (p.name === 'DTSTART') ev.start = stampOf(p);
      else if (p.name === 'DTEND') ev.end = stampOf(p);
      else if (p.name === 'RRULE') ev.rule = readRule(p.value);
      else if (p.name === 'RDATE') ev.extra.push(...stampsOf(p));
      else if (p.name === 'EXDATE') ev.skip.push(...stampsOf(p));
      else if (p.name === 'RECURRENCE-ID') ev.instead = stampOf(p);
      else if (p.name === 'STATUS') ev.cancelled = p.value.toUpperCase() === 'CANCELLED';
      else if (/^(X-GOOGLE-CONFERENCE|X-MICROSOFT-SKYPETEAMSMEETINGURL|URL|LOCATION|DESCRIPTION)$/.test(p.name)) {
        const v = plain(p.value);
        call ||= v.match(CALL_RE)?.[0] ?? '';
        other ||= v.match(URL_RE)?.[0] ?? '';
      }
    }
  }
  return { events, zones };
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoWall = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Meetings between two days, both included. */
export function parseIcs(text: string, startDay: string, endDay: string): Meeting[] {
  const { events, zones } = readFile(text);
  const first = Date.parse(`${startDay}T00:00Z`);
  const last = Date.parse(`${endDay}T00:00Z`);
  // Dates compare by day, times by moment.
  const keyOf = (wall: number, s: Stamp) => (s.allDay ? isoWall(wall) : String(toMoment(wall, s, zones)));

  // Dates of a repeating event that were moved or cancelled on their own.
  const moved = new Map<string, Set<string>>();
  for (const e of events) {
    if (!e.instead) continue;
    const set = moved.get(e.uid) ?? new Set<string>();
    set.add(keyOf(e.instead.wall, e.instead));
    moved.set(e.uid, set);
  }

  const out = new Map<string, Meeting>();
  for (const e of events) {
    const s = e.start;
    if (!s || e.cancelled || !e.title) continue;
    const span = s.allDay && e.end ? Math.max(0, e.end.wall - s.wall - DAY) : 0;
    // Two days wider than asked: a zone can put a time on the day before or after.
    const from = first - 2 * DAY - span;
    const to = last + 2 * DAY;
    const walls = (e.rule ? expand(e.rule, s.wall, from, to) : [s.wall]).filter((w) => w >= from && w <= to);
    const starts = [...walls.map((w) => ({ w, s })), ...e.extra.filter((x) => x.wall >= from && x.wall <= to).map((x) => ({ w: x.wall, s: x }))];
    if (!starts.length) continue;
    const skip = new Set(e.skip.map((x) => keyOf(x.wall, x)));
    const others = e.instead ? undefined : moved.get(e.uid);
    const until = e.rule?.until;
    const lasts = !s.allDay && e.end ? toMoment(e.end.wall, e.end, zones) - toMoment(s.wall, s, zones) : 0;

    for (const { w, s: at } of starts) {
      const key = keyOf(w, at);
      if (skip.has(key) || others?.has(key)) continue;
      if (until && (until.utc && !at.allDay ? toMoment(w, at, zones) > until.wall : until.allDay ? w >= until.wall + DAY : w > until.wall)) continue;
      let date: string;
      let time = '';
      let lastDay = '';
      let end = '';
      if (at.allDay) {
        // One that began earlier and is still going shows on the first day.
        date = isoWall(w);
        lastDay = isoWall(w + span);
        if (date < startDay && isoWall(w + span) >= startDay) date = startDay;
      } else {
        const d = new Date(toMoment(w, at, zones));
        date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        if (lasts > 0) end = endTime(d, new Date(d.getTime() + lasts));
      }
      if (date < startDay || date > endDay) continue;
      const id = `ics-${e.uid || e.title}-${date}-${time}`;
      out.set(id, { id, title: e.title, date, time, ...(end ? { end } : {}), ...(lastDay > date ? { until: lastDay } : {}), ...(e.url ? { url: e.url } : {}) });
    }
  }
  return [...out.values()].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
