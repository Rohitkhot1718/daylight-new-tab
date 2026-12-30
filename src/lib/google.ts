import { CALL_RE, endTime, isoOf, pad, parseIso } from './events';
import type { Meeting } from './types';

/** Google Calendar, read-only, with the user's own client ID. The access key stays on this device. */

const KEY = 'nt:gcal:v1';
const API = 'https://www.googleapis.com/calendar/v3';
const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const HOUR = 3_600_000;

export interface GCal {
  id: string;
  name: string;
  color: string;
  on: boolean;
  /** Yours, not someone else's. */
  mine?: boolean;
}

export interface GConfig {
  clientId: string;
  /** Set once connected. */
  email: string;
  calendars: GCal[];
  token: string;
  tokenUntil: number;
  /** When Google last asked for a new sign-in; 0 when all is well. */
  signInAt: number;
}

export type GMeeting = Meeting & { cal: string };

const EMPTY: GConfig = { clientId: '', email: '', calendars: [], token: '', tokenUntil: 0, signInAt: 0 };

let config = EMPTY;
let raw: string | null = null;

/** Reads what another tab may have saved. */
export function getGoogle(): GConfig {
  const now = localStorage.getItem(KEY);
  if (now !== raw) {
    raw = now;
    try {
      config = now ? { ...EMPTY, ...(JSON.parse(now) as Partial<GConfig>) } : EMPTY;
    } catch {
      config = EMPTY;
    }
  }
  return config;
}

export const setGoogle = (patch: Partial<GConfig>) => localStorage.setItem(KEY, JSON.stringify({ ...getGoogle(), ...patch }));

export const redirectUrl = () => browser.identity.getRedirectURL();

/** What is wrong with a pasted client ID, or ''. */
export function clientIdProblem(id: string): string {
  if (/^GOCSPX-/.test(id)) return 'That’s the client secret. Daylight doesn’t need it. Paste the client ID instead.';
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(id) ? '' : 'A client ID ends in .apps.googleusercontent.com';
}

/* ---------- sign-in ---------- */

export class NeedsSignIn extends Error {}

async function signIn(clientId: string, email: string, interactive: boolean): Promise<{ token: string; tokenUntil: number }> {
  const state = crypto.randomUUID();
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUrl(), response_type: 'token', scope: SCOPE, state });
  if (email) q.set('login_hint', email);
  if (!interactive) q.set('prompt', 'none');
  else if (!email) q.set('prompt', 'select_account');
  let back: string | undefined;
  try {
    back = await browser.identity.launchWebAuthFlow({
      url: `https://accounts.google.com/o/oauth2/v2/auth?${q}`,
      interactive,
      ...(interactive ? {} : { abortOnLoadForNonInteractive: false, timeoutMsForNonInteractive: 15_000 }),
    });
  } catch (e) {
    const why = e instanceof Error ? e.message : '';
    if (/could not be loaded/i.test(why)) throw new Error('Google’s sign-in page didn’t load. Check your connection.');
    if (!interactive) throw new NeedsSignIn();
    throw new Error('Sign-in didn’t finish. If Google showed an error, check the client ID and the redirect link.');
  }
  const got = new URLSearchParams(new URL(back ?? '').hash.slice(1));
  if (got.get('state') !== state) throw new Error('Google’s answer didn’t match this sign-in. Try again.');
  const token = got.get('access_token');
  if (!token) {
    if (!interactive) throw new NeedsSignIn();
    throw new Error(got.get('error') === 'access_denied' ? 'Google didn’t give access. Click Allow to connect.' : `Google said: ${got.get('error') ?? 'no access key'}`);
  }
  if (!(got.get('scope') ?? SCOPE).split(' ').includes(SCOPE)) throw new Error('Calendar access wasn’t allowed. Connect again and allow it.');
  return { token, tokenUntil: Date.now() + (Number(got.get('expires_in')) || 3600) * 1000 };
}

/** Opens Google's window. Also used to reconnect. */
export async function connectGoogle(clientId: string): Promise<void> {
  const was = getGoogle();
  const got = await signIn(clientId, was.clientId === clientId ? was.email : '', true);
  const { email, calendars } = await readCalendars(got.token, was);
  setGoogle({ clientId, email, calendars, ...got, signInAt: 0 });
}

/** Forgets the account here and removes access at Google. Keeps the client ID. */
export function disconnectGoogle() {
  const { token, clientId } = getGoogle();
  if (token) void fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token }) }).catch(() => {});
  setGoogle({ ...EMPTY, clientId });
}

async function freshToken(): Promise<string> {
  const g = getGoogle();
  if (g.token && g.tokenUntil - Date.now() > 60_000) return g.token;
  // Ask quietly at most once an hour after Google wanted a sign-in.
  if (g.signInAt && Date.now() - g.signInAt < HOUR) throw new NeedsSignIn();
  try {
    const got = await signIn(g.clientId, g.email, false);
    if (getGoogle().email === g.email) setGoogle({ ...got, signInAt: 0 });
    return got.token;
  } catch (e) {
    if (e instanceof NeedsSignIn && getGoogle().email === g.email) setGoogle({ token: '', tokenUntil: 0, signInAt: Date.now() });
    throw e;
  }
}

/* ---------- reading ---------- */

class HttpError extends Error {
  constructor(
    readonly status: number,
    text: string,
  ) {
    super(text);
  }
}

async function call<T>(token: string, path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.ok) return (await res.json()) as T;
  const body = await res.text();
  throw new HttpError(
    res.status,
    /accessNotConfigured|SERVICE_DISABLED/.test(body)
      ? 'Turn on the Google Calendar API in your Google project, wait a few minutes, then try again.'
      : `Google Calendar answered with an error (${res.status}).`,
  );
}

/** Every page of a list. */
async function all<T>(token: string, path: string, params: Record<string, string>): Promise<T[]> {
  const out: T[] = [];
  let page = '';
  do {
    const got = await call<{ items?: T[]; nextPageToken?: string }>(token, path, page ? { ...params, pageToken: page } : params);
    out.push(...(got.items ?? []));
    page = got.nextPageToken ?? '';
  } while (page && out.length < 10_000);
  return out;
}

interface RawCal {
  id: string;
  summary?: string;
  summaryOverride?: string;
  backgroundColor?: string;
  primary?: boolean;
  selected?: boolean;
  accessRole?: string;
}

async function readCalendars(token: string, was: GConfig): Promise<Pick<GConfig, 'email' | 'calendars'>> {
  const list = await all<RawCal>(token, '/users/me/calendarList', { maxResults: '250' });
  const email = list.find((c) => c.primary)?.id;
  if (!email) throw new Error('Google didn’t return your main calendar.');
  const before = new Map(was.email === email ? was.calendars.map((c) => [c.id, c.on]) : []);
  const calendars = list
    .sort((a, b) => Number(!!b.primary) - Number(!!a.primary))
    .map((c) => ({
      id: c.id,
      name: c.summaryOverride || c.summary || c.id,
      color: c.backgroundColor ?? '#4285f4',
      mine: !!c.primary || c.accessRole === 'owner',
      // Other people's calendars stay off until chosen.
      on: before.get(c.id) ?? (!!c.primary || (!!c.selected && c.accessRole === 'owner')),
    }));
  return { email, calendars };
}

interface RawEvent {
  id: string;
  iCalUID?: string;
  status?: string;
  summary?: string;
  eventType?: string;
  location?: string;
  description?: string;
  hangoutLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  attendees?: { self?: boolean; responseStatus?: string }[];
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
}

const FIELDS =
  'nextPageToken,items(id,iCalUID,status,summary,eventType,location,description,hangoutLink,start,end,attendees(self,responseStatus),conferenceData/entryPoints(entryPointType,uri))';

function toMeeting(e: RawEvent, { id: cal, mine }: GCal): GMeeting | null {
  if (e.status === 'cancelled' || e.eventType === 'workingLocation' || e.attendees?.some((a) => a.self && a.responseStatus === 'declined')) return null;
  let date = e.start?.date ?? '';
  let time = '';
  let until = '';
  let end = '';
  if (e.start?.dateTime) {
    const d = new Date(e.start.dateTime);
    date = isoOf(d);
    time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (e.end?.dateTime) end = endTime(d, new Date(e.end.dateTime));
  } else if (date && e.end?.date) {
    // Google's end date is the day after the last one.
    const last = parseIso(e.end.date);
    last.setDate(last.getDate() - 1);
    until = isoOf(last);
  }
  if (!date) return null;
  const video = e.hangoutLink ?? e.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video')?.uri;
  const url = video && /^https:\/\//i.test(video) ? video : `${e.location ?? ''} ${(e.description ?? '').replace(/&amp;/g, '&')}`.match(CALL_RE)?.[0];
  const quiet = !mine || e.eventType === 'focusTime' || e.eventType === 'outOfOffice';
  return { id: `g-${cal}-${e.id}`, cal, title: e.summary?.trim() || 'Busy', date, time, ...(end ? { end } : {}), ...(until > date ? { until } : {}), ...(url ? { url } : {}), ...(quiet ? { quiet } : {}) };
}

/** Events of the chosen calendars between two days, both included. */
export async function readGoogle(from: string, to: string, again = true): Promise<GMeeting[]> {
  const token = await freshToken();
  const g = getGoogle();
  try {
    const { email, calendars } = await readCalendars(token, g);
    // A switch may have moved while the list was loading.
    const now = getGoogle();
    if (now.email !== email) throw new Error('The account changed. Try again.');
    const on = new Map(now.calendars.map((c) => [c.id, c.on]));
    const fresh = calendars.map((c) => ({ ...c, on: on.get(c.id) ?? c.on }));
    setGoogle({ calendars: fresh });

    const end = parseIso(to);
    end.setDate(end.getDate() + 1);
    const params = { singleEvents: 'true', orderBy: 'startTime', maxResults: '2500', timeMin: parseIso(from).toISOString(), timeMax: end.toISOString(), fields: FIELDS };
    const lists = await Promise.all(
      fresh
        .filter((c) => c.on)
        .map((c) =>
          all<RawEvent>(token, `/calendars/${encodeURIComponent(c.id)}/events`, params)
            .then((items) => ({ c, items }))
            .catch((e: unknown) => {
              if (e instanceof HttpError && e.status === 404) return { c, items: [] }; // calendar is gone
              throw e;
            }),
        ),
    );
    // The same meeting can be on several calendars; the main one comes first.
    const seen = new Set<string>();
    const out: GMeeting[] = [];
    for (const { c, items } of lists)
      for (const e of items) {
        const m = toMeeting(e, c);
        if (!m) continue;
        const key = `${e.iCalUID ?? e.id}|${m.date}|${m.time}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(m);
      }
    return out;
  } catch (e) {
    if (again && e instanceof HttpError && e.status === 401) {
      setGoogle({ token: '', tokenUntil: 0 });
      return readGoogle(from, to, false);
    }
    throw e;
  }
}
