import { useSyncExternalStore } from 'react';
import { useApp } from './store';
import { today, uid } from './defaults';
import { chat, getAi, type ChatMsg, type ToolDef } from './ai';
import { gather } from './today';
import { cachedMeetings, eventsOn, fmtTime, isoOf, REMINDERS, REPEATS } from './events';
import { useUI } from './ui-store';
import type { Repeat } from './types';

/** The AI assistant: checks and runs what the model asks for. */

/* ---------- what the model is offered ---------- */

const KINDS = ['task', 'event', 'meeting', 'note', 'habit', 'bookmark'] as const;
type Kind = (typeof KINDS)[number];

const FIELDS: Record<Kind, string[]> = {
  task: ['title', 'done'],
  event: ['title', 'date', 'time', 'repeat', 'remind', 'countdown'],
  meeting: ['title', 'date', 'time', 'url'],
  note: ['title', 'body', 'append', 'star'],
  habit: ['title', 'done'],
  bookmark: ['title', 'url'],
};

const HELP =
  'task: title, done. event (also reminders and countdowns): title, date, time, repeat, remind, countdown. meeting: title, date, time, url. note: title, body (append adds to the end when changing). habit (a daily habit; done means done today): title, done. bookmark: url, title.';

const REMIND_VALUES = REMINDERS.map((r) => r.v);

const prop = {
  type: { type: 'string', enum: [...KINDS], description: 'What kind of item.' },
  id: { type: 'string', description: 'The item id from list.' },
  ids: { type: 'array', items: { type: 'string' }, description: 'Several item ids from list, to change or delete them together (up to 20). Use this instead of id.' },
  title: { type: 'string', description: 'Name or text of the item (for a habit, its name).' },
  done: { type: 'boolean', description: 'Task done, or habit done today.' },
  date: { type: 'string', description: 'YYYY-MM-DD.' },
  time: { type: 'string', description: '24-hour HH:MM. Leave out for an all-day event.' },
  repeat: { type: 'string', enum: REPEATS.map((r) => r.v), description: 'Event repeat.' },
  remind: { type: 'integer', enum: REMIND_VALUES, description: 'Event reminder, minutes before the start: -1 none, 0 at the time, 5, 15, 30, 60, 1440 (one day).' },
  countdown: { type: 'boolean', description: 'Also show the event in the Countdown widget.' },
  url: { type: 'string', description: 'A web address.' },
  body: { type: 'string', description: 'Note text.' },
  append: { type: 'string', description: 'Text to add to the end of a note (update only).' },
  star: { type: 'boolean', description: 'Note starred.' },
};
const pick = (...k: (keyof typeof prop)[]) => Object.fromEntries(k.map((x) => [x, prop[x]]));

const tool = (name: string, description: string, properties: object = {}, required: string[] = []): ToolDef => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
});

const TOOLS: ToolDef[] = [
  tool('get_today', 'What the user has today and tomorrow: events, meetings, countdowns, open tasks, habits not done and GitHub work.'),
  tool(
    'list',
    'List items of one type, with their ids. Events and meetings show a date range (default today to 7 days ahead, at most 31 days). Tasks show open ones first, then completed ones; status can limit it to open or done.',
    { ...pick('type'), from: { type: 'string', description: 'YYYY-MM-DD, start of range (events, meetings).' }, to: { type: 'string', description: 'YYYY-MM-DD, end of range.' }, status: { type: 'string', enum: ['open', 'done', 'all'], description: 'Tasks only.' } },
    ['type'],
  ),
  tool('create', `Create an item. Fields by type: ${HELP}`, pick('type', 'title', 'done', 'date', 'time', 'repeat', 'remind', 'countdown', 'url', 'body', 'star'), ['type']),
  tool('update', `Change an item, or several at once with ids (list first to get ids). Send only the fields to change. Fields by type: ${HELP}`, pick('type', 'id', 'ids', 'title', 'done', 'date', 'time', 'repeat', 'remind', 'countdown', 'url', 'body', 'append', 'star'), ['type']),
  tool('delete', 'Delete one item, or several together with ids (list first to get ids).', pick('type', 'id', 'ids'), ['type']),
];

/* ---------- checking a request ---------- */

type Args = Record<string, unknown>;
type Rec = { id: string } & Record<string, unknown>;
interface V {
  title?: string;
  done?: boolean;
  date?: string;
  time?: string;
  repeat?: Repeat;
  remind?: number;
  countdown?: boolean;
  url?: string;
  body?: string;
  append?: string;
  star?: boolean;
}

const SYNONYM: Record<string, Kind> = { todo: 'task', tasks: 'task', reminder: 'event', countdown: 'event', calendar: 'event', events: 'event', meetings: 'meeting', notes: 'note', habits: 'habit', bookmarks: 'bookmark' };

const blank = (x: unknown) => x === undefined || x === null || x === '';
const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && isoOf(new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))) === s;
const bool = (x: unknown): boolean | null => (x === true || x === 'true' ? true : x === false || x === 'false' ? false : null);

function kindOf(a: Args): Kind | string {
  const t = String(a.type ?? '').trim().toLowerCase();
  const k = (KINDS as readonly string[]).includes(t) ? (t as Kind) : SYNONYM[t];
  return k ?? `type must be one of: ${KINDS.join(', ')}.`;
}

/** Check the fields; errors go back to the model. */
function clean(kind: Kind, a: Args, creating: boolean): { v: V } | { error: string } {
  const allowed = FIELDS[kind];
  const v: V = {};
  for (const [k, raw] of Object.entries(a)) {
    if (k === 'type' || k === 'id' || k === 'ids' || k === 'from' || k === 'to' || k === 'status' || blank(raw)) continue;
    if (!allowed.includes(k)) return { error: `A ${kind} has no “${k}”. A ${kind} takes: ${allowed.join(', ')}.` };
    if (k === 'title' || k === 'body' || k === 'append') {
      const s = String(raw).trim();
      if (!s) continue;
      v[k] = s.slice(0, k === 'title' ? 120 : 5000);
    } else if (k === 'date') {
      const s = String(raw).trim();
      if (!isIso(s)) return { error: 'date must be a real day written YYYY-MM-DD, like 2026-12-23.' };
      v.date = s;
    } else if (k === 'time') {
      const s = String(raw).trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return { error: 'time must be 24-hour HH:MM, like 16:30.' };
      v.time = s;
    } else if (k === 'repeat') {
      const s = String(raw).trim().toLowerCase();
      if (!REPEATS.some((r) => r.v === s)) return { error: `repeat must be one of: ${REPEATS.map((r) => r.v).join(', ')}.` };
      v.repeat = s as Repeat;
    } else if (k === 'remind') {
      const n = Number(raw);
      if (!REMIND_VALUES.includes(n)) return { error: `remind must be one of: ${REMIND_VALUES.join(', ')} (minutes before the start, -1 for none).` };
      v.remind = n;
    } else if (k === 'done' || k === 'countdown' || k === 'star') {
      const b = bool(raw);
      if (b === null) return { error: `${k} must be true or false.` };
      v[k] = b;
    } else if (k === 'url') {
      let s = String(raw).trim();
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
      try {
        const u = new URL(s);
        if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname.includes('.')) throw new Error();
        v.url = u.href;
      } catch {
        return { error: 'url must be a web address, like https://example.com.' };
      }
    }
  }
  if (creating) {
    if (v.append) return { error: 'append only works when changing a note. Use body to create one.' };
    const need = kind === 'bookmark' ? ['url'] : kind === 'meeting' ? ['title', 'date', 'time'] : kind === 'event' ? ['title', 'date'] : kind === 'note' ? [] : ['title'];
    const miss = need.filter((f) => v[f as keyof V] === undefined);
    if (miss.length) return { error: `A ${kind} needs ${miss.join(' and ')}. Ask the user if you don’t know.` };
    if (kind === 'note' && !v.title && !v.body) return { error: 'A note needs a title or some text.' };
  } else if (!Object.keys(v).length) return { error: 'Nothing to change. Send at least one field.' };
  return { v };
}

/* ---------- reading and changing the data ---------- */

const KEY = { task: 'todos', event: 'events', meeting: 'meetings', note: 'notes', habit: 'habits', bookmark: 'bookmarks' } as const;
const rows = (kind: Kind): Rec[] => ((useApp.getState()[KEY[kind]] ?? []) as unknown as Rec[]).slice();
const setRows = (kind: Kind, next: Rec[]) => useApp.getState().set({ [KEY[kind]]: next } as never);
const nameOf = (kind: Kind, r: Rec) => String(kind === 'task' ? r.text : kind === 'habit' ? r.name : r.title || '(untitled)');

const hour12 = () => useApp.getState().settings.hour12;
const when = (date?: string, time?: string) => {
  const d = date ? new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  return [d, time ? fmtTime(time, hour12()) : date ? 'all day' : ''].filter(Boolean).join(', ');
};
const day = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoOf(new Date(y, m - 1, d + n));
};

/** The same thing already stored (so a repeating model can't add it over and over). */
const same = (kind: Kind, a: Rec, b: Rec) =>
  nameOf(kind, a).trim().toLowerCase() === nameOf(kind, b).trim().toLowerCase() &&
  (kind === 'event' || kind === 'meeting' ? a.date === b.date && a.time === b.time : kind === 'task' ? !a.done : kind === 'bookmark' ? a.url === b.url : true);

function build(kind: Kind, v: V, name: string): Rec {
  const id = uid();
  if (kind === 'task') return { id, text: v.title!, done: !!v.done, ...(v.done ? { doneOn: today() } : {}) };
  if (kind === 'event') return { id, title: v.title!, date: v.date!, time: v.time ?? '', repeat: v.repeat ?? 'none', remind: v.remind ?? (name === 'reminder' ? 0 : -1), countdown: v.countdown ?? name === 'countdown' };
  if (kind === 'meeting') return { id, title: v.title!, date: v.date!, time: v.time!, ...(v.url ? { url: v.url } : {}) };
  if (kind === 'note') return { id, title: v.title ?? '', body: v.body ?? '', at: Date.now(), star: !!v.star };
  if (kind === 'habit') return { id, name: v.title!, days: v.done ? [today()] : [] };
  let host = v.url!;
  try {
    host = new URL(v.url!).hostname.replace(/^www\./, '');
  } catch {
    /* the address was already checked */
  }
  return { id, title: v.title ?? host, url: v.url! };
}

function change(kind: Kind, r: Rec, v: V): Rec {
  const o: Rec = { ...r };
  if (v.title !== undefined) o[kind === 'task' ? 'text' : kind === 'habit' ? 'name' : 'title'] = v.title;
  if (kind === 'task' && v.done !== undefined && v.done !== r.done) {
    o.done = v.done;
    o.doneOn = v.done ? today() : undefined;
  }
  if (kind === 'habit' && v.done !== undefined) {
    const days = ((r.days as string[]) ?? []).filter((d) => d !== today());
    o.days = v.done ? [...days.slice(-89), today()] : days;
  }
  if (kind === 'event' || kind === 'meeting') {
    if (v.date) o.date = v.date;
    if (v.time) o.time = v.time;
    if (v.url && kind === 'meeting') o.url = v.url;
  }
  if (kind === 'event') {
    if (v.repeat) o.repeat = v.repeat;
    if (v.remind !== undefined) o.remind = v.remind;
    if (v.countdown !== undefined) o.countdown = v.countdown;
  }
  if (kind === 'note') {
    if (v.body !== undefined) o.body = v.body;
    if (v.append) o.body = [String(o.body ?? '').trimEnd(), v.append].filter(Boolean).join('\n');
    if (v.star !== undefined) o.star = v.star;
    o.at = Date.now();
  }
  if (kind === 'bookmark' && v.url) o.url = v.url;
  return o;
}

function list(kind: Kind, a: Args): string {
  const st = useApp.getState();
  if (kind === 'task') {
    // Completed tasks are included by default (open ones first), so they can be found and deleted.
    const s = a.status === 'done' || a.status === 'open' ? a.status : 'all';
    const l = st.todos.filter((t) => (s === 'all' ? true : s === 'done' ? t.done : !t.done)).sort((x, y) => Number(x.done) - Number(y.done)).slice(0, 25);
    return l.length ? l.map((t) => `${t.id} | ${t.text}${t.done ? ' | done' : ''}`).join('\n') : 'No tasks.';
  }
  if (kind === 'habit') {
    const l = (st.habits ?? []).slice(0, 25);
    return l.length ? l.map((h) => `${h.id} | ${h.name} | ${h.days.includes(today()) ? 'done today' : 'not done today'}`).join('\n') : 'No habits.';
  }
  if (kind === 'bookmark') {
    const l = (st.bookmarks ?? []).slice(0, 25);
    return l.length ? l.map((b) => `${b.id} | ${b.title} | ${b.url}`).join('\n') : 'No bookmarks.';
  }
  if (kind === 'note') {
    const l = st.notes.slice(0, 10);
    return l.length ? l.map((n) => `${n.id} | ${n.title || '(untitled)'}${n.star ? ' | starred' : ''} | ${n.body.slice(0, 200).replace(/\s+/g, ' ')}${n.body.length > 200 ? ' … (cut short; use append to add, not body)' : ''}`).join('\n') : 'No notes.';
  }
  const from = typeof a.from === 'string' && isIso(a.from) ? a.from : today();
  let to = typeof a.to === 'string' && isIso(a.to) ? a.to : day(from, 7);
  if (to < from) to = from;
  if (to > day(from, 31)) to = day(from, 31);
  const out: string[] = [];
  if (kind === 'event') {
    for (let d = from; d <= to && out.length < 30; d = day(d, 1))
      for (const e of eventsOn(st.events, d)) out.push(`${e.id} | ${d} ${e.time || 'all day'} | ${e.title}${e.repeat !== 'none' ? ` | repeats ${e.repeat}` : ''}${e.remind >= 0 ? ` | remind ${e.remind}m before` : ''}${e.countdown ? ' | countdown' : ''}`);
  } else {
    const manual = (st.meetings ?? []).map((m) => ({ ...m, mine: true }));
    const synced = cachedMeetings().map((m) => ({ ...m, mine: false }));
    for (const m of [...manual, ...synced].filter((m) => (m.until ?? m.date) >= from && m.date <= to).sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time)).slice(0, 30))
      out.push(`${m.mine ? m.id : '(synced, read-only)'} | ${m.date}${m.until ? ` to ${m.until}` : ''} ${m.time || 'all day'} | ${m.title}${m.url ? ` | ${m.url}` : ''}`);
  }
  return out.length ? out.join('\n') : `No ${kind}s from ${from} to ${to}.`;
}

type Plan = { error: string } | { text: string } | { label: string; danger?: boolean; apply: () => string };

function plan(name: string, a: Args): Plan {
  if (name === 'get_today') return { text: gather().slice(0, 3500) };
  if (!['list', 'create', 'update', 'delete'].includes(name)) return { error: `Unknown tool ${name}.` };
  const k = kindOf(a);
  if (!(KINDS as readonly string[]).includes(k)) return { error: k };
  const kind = k as Kind;
  if (name === 'list') return { text: list(kind, a) };

  if (name === 'create') {
    const c = clean(kind, a, true);
    if ('error' in c) return c;
    const raw = String(a.type ?? '').toLowerCase();
    const item = build(kind, c.v, raw);
    const twin = rows(kind).find((r) => same(kind, r, item));
    if (twin) return { error: `That ${kind} already exists, so it was not added again. Do not create it twice.` };
    const detail = kind === 'event' || kind === 'meeting' ? ` · ${when(c.v.date, c.v.time)}` : '';
    const extra = kind === 'event' ? [item.repeat !== 'none' ? `repeats ${item.repeat}` : '', Number(item.remind) >= 0 ? 'reminder' : '', item.countdown ? 'countdown' : ''].filter(Boolean).join(', ') : '';
    return {
      label: `Add ${kind}: “${nameOf(kind, item)}”${detail}${extra ? ` (${extra})` : ''}`,
      apply: () => {
        // Notes are kept newest first.
        setRows(kind, kind === 'note' ? [item, ...rows(kind)] : [...rows(kind), item].slice(0, 300));
        return `Added ${kind}: ${nameOf(kind, item)}`;
      },
    };
  }

  // One id, or a list of ids (up to 20) to change or delete together.
  const given = [...(Array.isArray(a.ids) ? a.ids : typeof a.ids === 'string' ? a.ids.split(',') : []), a.id].map((x) => String(x ?? '').trim()).filter(Boolean);
  const ids = [...new Set(given)];
  if (!ids.length) return { error: `Send the id (or ids) of the ${kind}. Call list with type ${kind} first.` };
  if (ids.length > 20) return { error: 'At most 20 items at a time. Send fewer ids.' };
  const all = rows(kind);
  const found = ids.map((x) => all.find((r) => r.id === x));
  const missing = ids.filter((_, n) => !found[n]);
  if (missing.length) return { error: `No ${kind} with id ${missing.join(', ')}. Nothing was changed. Call list with type ${kind} first and use ids from it.` };
  const cur = found as Rec[];
  const names = cur.map((r) => `“${nameOf(kind, r).slice(0, 40)}”`);
  const some = cur.length === 1 ? `${kind} ${names[0]}` : `${cur.length} ${kind}s: ${names.slice(0, 5).join(', ')}${cur.length > 5 ? ` and ${cur.length - 5} more` : ''}`;

  if (name === 'update') {
    const c = clean(kind, a, false);
    if ('error' in c) return c;
    if (cur.length > 1 && (c.v.title !== undefined || c.v.body !== undefined || c.v.url !== undefined)) return { error: 'The title, body and url can only be changed on one item at a time. Use one id.' };
    const next = new Map(cur.map((r) => [r.id, change(kind, r, c.v)] as const));
    const bits = Object.entries(c.v).map(([f, x]) => `${f} → ${f === 'done' ? (x ? 'yes' : 'no') : String(x).slice(0, 40)}`);
    return {
      label: `Change ${some}: ${bits.join(', ')}`,
      apply: () => {
        setRows(kind, rows(kind).map((r) => next.get(r.id) ?? r));
        return `Changed ${cur.length} ${kind}${cur.length > 1 ? 's' : ''}: ${cur.map((r) => nameOf(kind, r)).join(', ')}`;
      },
    };
  }

  return {
    label: `Delete ${some}`,
    danger: true,
    apply: () => {
      const before = rows(kind);
      const gone = new Set(ids);
      setRows(kind, before.filter((r) => !gone.has(r.id)));
      useUI.getState().showToast(cur.length === 1 ? `Deleted ${names[0]}` : `Deleted ${cur.length} ${kind}s`, { label: 'Undo', run: () => setRows(kind, before) });
      return `Deleted ${cur.length} ${kind}${cur.length > 1 ? 's' : ''}: ${cur.map((r) => nameOf(kind, r)).join(', ')}`;
    },
  };
}

/* ---------- the chat ---------- */

export interface Pending {
  id: string;
  label: string;
  danger?: boolean;
}
export interface WorkStep {
  id: string;
  verb: string;
  target: string;
  state: 'ok' | 'declined';
  op: 'read' | 'write' | 'danger';
}
export type FeedItem =
  | { id: string; kind: 'user'; text: string }
  | { id: string; kind: 'assistant'; text: string }
  | { id: string; kind: 'work'; startedAt: number; endedAt?: number; steps: WorkStep[] }
  | { id: string; kind: 'error'; text: string };

interface AgentState {
  msgs: ChatMsg[];
  feed: FeedItem[];
  busy: boolean;
  status: string;
  error: string;
  pending: Pending | null;
  /** Bumps on change so React re-renders. */
  n: number;
}

let st: AgentState = { msgs: [], feed: [], busy: false, status: '', error: '', pending: null, n: 0 };
const listeners = new Set<() => void>();
const put = (p: Partial<AgentState>) => {
  st = { ...st, ...p, n: st.n + 1 };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useAgent = (): AgentState => useSyncExternalStore(subscribe, () => st);

let decide: ((ok: boolean) => void) | null = null;
/** The user's answer to the confirm card. */
export const answerPending = (ok: boolean) => decide?.(ok);

const system = () => {
  const now = new Date();
  return [
    'You are the assistant inside the user’s personal new-tab page. You help with their day: tasks, events and reminders, meetings, notes, habits and bookmarks.',
    `Now: ${now.toLocaleDateString(undefined, { weekday: 'long' })} ${today()}, ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Work out words like "tomorrow" or "Friday" from this date. Dates are YYYY-MM-DD and times are 24-hour HH:MM when you call tools.`,
    'Use the tools; never guess what the user has. To change or delete something, call list first and use the id it gives. A reminder is an event with remind set (0 = at the time). The title is what the thing is called (for example “Dentist” or “Call the bank”), never the date or time words. If something needed is missing, such as the title, date or time, ask the user a short question instead of guessing. Do each thing once; after a tool says it was added, do not add it again. If a tool returns an error, fix the request and try again. Only say something was done when the tool result says so. If the user declines an action, accept it. Never show ids to the user.',
    'Reply briefly and warmly. You may use light Markdown: **bold**, short bullet or numbered lists, and `code`. No headings and no tables unless the user asks.',
  ].join('\n');
};

/** Only the last few turns are sent, which keeps requests small on limited plans. */
const recent = (msgs: ChatMsg[]): ChatMsg[] => {
  const users = msgs.map((m, i) => (m.role === 'user' ? i : -1)).filter((i) => i >= 0);
  return msgs.slice(users.length > 4 ? users[users.length - 4] : 0).filter((m) => !(m.role === 'assistant' && !m.tool_calls?.length && !String(m.content ?? '').trim()));
};

/** Remove everything and start a fresh chat. */
export function newChat() {
  loop++;
  request?.abort();
  decide?.(false);
  put({ msgs: [], feed: [], busy: false, status: '', error: '', pending: null });
}

/** Providers reject a tool call with no result. */
const answered = (msgs: ChatMsg[]): ChatMsg[] => {
  const have = new Set(msgs.map((m) => m.tool_call_id));
  const open = msgs.flatMap((m) => m.tool_calls ?? []).filter((c) => !have.has(c.id));
  return [...msgs, ...open.map((c): ChatMsg => ({ role: 'tool', tool_call_id: c.id, content: 'The user stopped this. Nothing was changed.' }))];
};

/** Stop the current response without clearing the chat. */
export function stopChat() {
  if (!st.busy) return;
  loop++;
  request?.abort();
  decide?.(false);
  const now = Date.now();
  put({
    msgs: answered(st.msgs),
    busy: false,
    status: '',
    pending: null,
    feed: st.feed.flatMap((f) => {
      if (f.kind !== 'work' || f.endedAt) return [f];
      return f.steps.length ? [{ ...f, endedAt: now }] : [];
    }),
  });
}

let loop = 0;
/** The request being waited for, so Stop can cancel it. */
let request: AbortController | null = null;

function statusOf(name: string, a: Args): string {
  if (name === 'get_today') return 'Checking your day…';
  const k = kindOf(a);
  const label = (KINDS as readonly string[]).includes(k) ? k : 'items';
  if (name === 'list') return `Reading ${label}s…`;
  if (name === 'create') return `Adding ${label}…`;
  if (name === 'update') return `Updating ${label}…`;
  if (name === 'delete') return 'Waiting for your approval…';
  return 'Working…';
}

function readStep(name: string, a: Args): { verb: string; target: string } {
  if (name === 'get_today') return { verb: 'Checked', target: 'today’s schedule & tasks' };
  const k = kindOf(a);
  const label = (KINDS as readonly string[]).includes(k) ? `${k}s` : 'items';
  return { verb: 'Read', target: label };
}

function splitLabel(label: string): { verb: string; target: string } {
  const m = label.match(/^(Add|Change|Delete)\s+(.+)$/);
  if (!m) return { verb: 'Done', target: label };
  const past = m[1] === 'Add' ? 'Added' : m[1] === 'Change' ? 'Updated' : 'Deleted';
  return { verb: past, target: m[2] };
}

function pushStep(workId: string, startedAt: number, step: WorkStep) {
  const has = st.feed.some((f) => f.kind === 'work' && f.id === workId);
  const feed = has
    ? st.feed.map((f) => (f.kind === 'work' && f.id === workId ? { ...f, steps: [...f.steps, step] } : f))
    : [...st.feed, { id: workId, kind: 'work' as const, startedAt, steps: [step] }];
  put({ feed });
}

function closeWork(workId: string): FeedItem[] {
  const now = Date.now();
  return st.feed.flatMap((f) => {
    if (f.kind !== 'work' || f.id !== workId || f.endedAt) return [f];
    return f.steps.length ? [{ ...f, endedAt: now }] : [];
  });
}

/** Send one message and keep going until the model answers in words. */
export async function send(text: string) {
  const t = text.trim();
  if (!t || st.busy || !getAi().ready) return;
  const me = ++loop;
  const { signal } = (request = new AbortController());
  const workId = uid();
  const startedAt = Date.now();
  put({
    msgs: [...st.msgs, { role: 'user', content: t }],
    feed: [
      ...st.feed,
      { id: uid(), kind: 'user', text: t },
      { id: workId, kind: 'work', startedAt, steps: [] },
    ],
    busy: true,
    status: 'Working…',
    error: '',
  });
  // Counts repeated identical calls.
  const seen = new Map<string, number>();
  // The answer streams into this message while it is being written.
  const liveId = uid();
  const onText = (soFar: string) => {
    if (me !== loop || !soFar.trim()) return;
    const exists = st.feed.some((f) => f.id === liveId);
    put({
      status: 'Writing…',
      feed: exists ? st.feed.map((f) => (f.id === liveId ? { ...f, text: soFar } : f)) : [...st.feed, { id: liveId, kind: 'assistant', text: soFar }],
    });
  };
  const withoutLive = () => closeWork(workId).filter((f) => f.id !== liveId);
  // Last resort: allow only a text answer.
  let wordsOnly = false;
  for (let round = 0; round < 30; round++) {
    put({ status: 'Working…' });
    const sent: ChatMsg[] = [{ role: 'system', content: system() }, ...recent(st.msgs)];
    let r = await chat(sent, TOOLS, 800, wordsOnly ? 'none' : undefined, onText, signal);
    // A model that thinks first can use up its room before it answers: give it more room, once.
    if (r.ok && r.cutOff && !r.message.tool_calls?.length && !String(r.message.content ?? '').trim()) r = await chat(sent, TOOLS, 2500, wordsOnly ? 'none' : undefined, onText, signal);
    if (me !== loop) return;
    if (!r.ok) {
      return put({
        busy: false,
        status: '',
        error: r.error,
        feed: [...withoutLive(), { id: uid(), kind: 'error', text: r.error }],
      });
    }
    put({ msgs: [...st.msgs, r.message], ...(r.message.tool_calls?.length ? { feed: st.feed.filter((f) => f.id !== liveId) } : {}) });
    const calls = r.message.tool_calls;
    if (!calls?.length) {
      const reply = String(r.message.content ?? '').trim();
      if (!reply) {
        const msg = r.cutOff ? 'This model used all its room thinking and never answered. Pick a model that doesn’t think at length (Settings → AI).' : 'The model answered with nothing. Try again.';
        return put({
          busy: false,
          status: '',
          error: msg,
          feed: [...withoutLive(), { id: uid(), kind: 'error', text: msg }],
        });
      }
      return put({
        busy: false,
        status: '',
        feed: [...withoutLive(), { id: liveId, kind: 'assistant', text: reply }],
      });
    }
    for (const c of calls) {
      let args: Args = {};
      let bad = '';
      try {
        args = JSON.parse(c.function.arguments || '{}') as Args;
      } catch {
        bad = 'The arguments were not valid JSON. Send them again.';
      }
      const key = `${c.function.name}:${JSON.stringify(Object.entries(args).sort(([x], [y]) => x.localeCompare(y)))}`;
      const times = (seen.get(key) ?? 0) + 1;
      seen.set(key, times);
      if (times >= 2) {
        // Same call again: don't run it, ask for an answer.
        if (times >= 3) wordsOnly = true;
        put({ msgs: [...st.msgs, { role: 'tool', tool_call_id: c.id, content: 'Stop. You already made this exact call and have its result above. Do not call any more tools. Answer the user now, in words, using that result.' }] });
        continue;
      }
      put({ status: statusOf(c.function.name, args) });
      const p: Plan = bad ? { error: bad } : plan(c.function.name, args);
      let result: string;
      if ('error' in p) {
        result = `Error: ${p.error}`;
      } else if ('text' in p) {
        result = p.text;
        const { verb, target } = readStep(c.function.name, args);
        pushStep(workId, startedAt, { id: c.id, verb, target, state: 'ok', op: 'read' });
      } else if (p.danger) {
        const ok = await new Promise<boolean>((res) => {
          decide = res;
          put({ pending: { id: c.id, label: p.label, danger: true }, status: 'Waiting for your approval…' });
        });
        decide = null;
        if (me !== loop) return;
        put({ pending: null });
        result = ok ? p.apply() : 'The user declined this action.';
        const { verb, target } = splitLabel(p.label);
        pushStep(workId, startedAt, {
          id: c.id,
          verb: ok ? verb : 'Cancelled',
          target,
          state: ok ? 'ok' : 'declined',
          op: 'danger',
        });
      } else {
        // Non-destructive creates and updates run immediately without prompting.
        result = p.apply();
        const { verb, target } = splitLabel(p.label);
        pushStep(workId, startedAt, { id: c.id, verb, target, state: 'ok', op: 'write' });
      }
      put({ msgs: [...st.msgs, { role: 'tool', tool_call_id: c.id, content: result }] });
    }
  }
  const limit = 'That took too many steps. Try asking again more simply.';
  put({
    busy: false,
    status: '',
    error: limit,
    feed: [...withoutLive(), { id: uid(), kind: 'error', text: limit }],
  });
}
