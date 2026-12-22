import { useEffect, useSyncExternalStore } from 'react';

/** GitHub data. The token is only sent to api.github.com. */

const TOKEN_KEY = 'nt:gh:token';
const CACHE_KEY = 'nt:gh:cache:v1';
const API = 'https://api.github.com';
/** A new request is made when the last answer is older than this. */
export const STALE_MS = 4.5 * 60_000;

export interface GhPR {
  title: string;
  url: string;
  number: number;
  repo: string;
  author: string;
  draft: boolean;
  review: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;
  checks: 'SUCCESS' | 'FAILURE' | 'PENDING' | null;
  updatedAt: string;
}
export interface GhIssue {
  title: string;
  url: string;
  number: number;
  repo: string;
  updatedAt: string;
}
export interface GhRepo {
  name: string;
  full: string;
  url: string;
  stars: number;
  isPrivate: boolean;
  lang: string;
  langColor: string;
  pushedAt: string;
}
export interface GhNote {
  id: string;
  title: string;
  repo: string;
  url: string;
  reason: string;
  updatedAt: string;
}
export interface GhData {
  login: string;
  name: string;
  avatar: string;
  profile: string;
  /** Oldest first; the last one is today. */
  days: { date: string; n: number }[];
  total: number;
  repos: GhRepo[];
  mine: GhPR[];
  review: GhPR[];
  assigned: GhIssue[];
  /** null: this token can't read notifications (only a classic token can). */
  notes: GhNote[] | null;
}

export interface GhState {
  token: string;
  status: 'idle' | 'loading' | 'ok' | 'error';
  data: GhData | null;
  at: number;
  error: string;
}

const QUERY = `
query {
  viewer {
    login name avatarUrl url
    contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } }
    repositories(first: 100, ownerAffiliations: [OWNER, COLLABORATOR], orderBy: {field: PUSHED_AT, direction: DESC}) {
      nodes { name nameWithOwner url stargazerCount isPrivate pushedAt primaryLanguage { name color } }
    }
    pullRequests(first: 20, states: OPEN, orderBy: {field: UPDATED_AT, direction: DESC}) {
      nodes {
        title url number isDraft reviewDecision updatedAt
        repository { nameWithOwner }
        commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
      }
    }
  }
  review: search(query: "is:pr is:open review-requested:@me archived:false", type: ISSUE, first: 20) {
    nodes { ... on PullRequest { title url number isDraft updatedAt author { login } repository { nameWithOwner } } }
  }
  assigned: search(query: "is:issue is:open assignee:@me archived:false", type: ISSUE, first: 20) {
    nodes { ... on Issue { title url number updatedAt repository { nameWithOwner } } }
  }
}`;

/* ---------- the store (shared by both widgets) ---------- */

const readToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
};
const readCache = (): { data: GhData; at: number } | null => {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null') as { data?: GhData; at?: number } | null;
    return c?.data && typeof c.at === 'number' ? { data: c.data, at: c.at } : null;
  } catch {
    return null;
  }
};

const first = readToken();
const cached = first ? readCache() : null;
let state: GhState = { token: first, status: cached ? 'ok' : 'idle', data: cached?.data ?? null, at: cached?.at ?? 0, error: '' };
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

function put(next: Partial<GhState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

async function call(path: string, token: string, body?: unknown): Promise<Response> {
  return fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

const webUrl = (api: string | undefined, repoUrl: string) => {
  if (!api) return repoUrl;
  const u = api.replace('https://api.github.com/repos/', 'https://github.com/').replace('/pulls/', '/pull/').replace('/commits/', '/commit/');
  return /\/(pull|issues|commit)\//.test(u) ? u : repoUrl;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
async function load(token: string): Promise<GhData> {
  const res = await call('/graphql', token, { query: QUERY });
  if (res.status === 401) throw new Error('GitHub did not accept that token. Check it hasn’t expired or been revoked.');
  if (!res.ok) throw new Error(res.status === 403 ? 'GitHub is limiting requests right now. Try again in a little while.' : `GitHub answered ${res.status}.`);
  const json = (await res.json()) as { data?: any; errors?: { message: string }[] };
  const v = json.data?.viewer;
  if (!v) throw new Error(json.errors?.[0]?.message ?? 'GitHub sent nothing back.');

  const days: { date: string; n: number }[] = [];
  for (const wk of v.contributionsCollection.contributionCalendar.weeks) for (const d of wk.contributionDays) days.push({ date: d.date, n: d.contributionCount });

  const pr = (n: any): GhPR => ({
    title: n.title,
    url: n.url,
    number: n.number,
    repo: n.repository?.nameWithOwner ?? '',
    author: n.author?.login ?? '',
    draft: !!n.isDraft,
    review: n.reviewDecision ?? null,
    checks: n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state === 'SUCCESS' ? 'SUCCESS'
      : ['FAILURE', 'ERROR'].includes(n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state) ? 'FAILURE'
      : ['PENDING', 'EXPECTED'].includes(n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state) ? 'PENDING'
      : null,
    updatedAt: n.updatedAt,
  });

  // Fine-grained tokens can't read notifications.
  let notes: GhNote[] | null = null;
  try {
    const r = await call('/notifications?per_page=30', token);
    if (r.ok) {
      const list = (await r.json()) as any[];
      notes = list.map((n) => ({
        id: n.id,
        title: n.subject?.title ?? '',
        repo: n.repository?.full_name ?? '',
        url: webUrl(n.subject?.url, n.repository?.html_url ?? 'https://github.com/notifications'),
        reason: String(n.reason ?? '').replace(/_/g, ' '),
        updatedAt: n.updated_at,
      }));
    }
  } catch {
    /* offline for this one call: leave notifications hidden */
  }

  return {
    login: v.login,
    name: v.name || v.login,
    avatar: v.avatarUrl,
    profile: v.url,
    days,
    total: v.contributionsCollection.contributionCalendar.totalContributions,
    repos: (v.repositories.nodes as any[]).filter(Boolean).map((r) => ({
      name: r.name,
      full: r.nameWithOwner,
      url: r.url,
      stars: r.stargazerCount,
      isPrivate: r.isPrivate,
      lang: r.primaryLanguage?.name ?? '',
      langColor: r.primaryLanguage?.color ?? '#8e8e93',
      pushedAt: r.pushedAt,
    })),
    mine: (v.pullRequests.nodes as any[]).filter(Boolean).map(pr),
    review: (json.data.review.nodes as any[]).filter((n) => n && n.url).map(pr),
    assigned: (json.data.assigned.nodes as any[])
      .filter((n) => n && n.url)
      .map((n) => ({ title: n.title, url: n.url, number: n.number, repo: n.repository?.nameWithOwner ?? '', updatedAt: n.updatedAt })),
    notes,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Fetch now unless the answer is fresh enough. */
export function refresh(maxAge = STALE_MS): Promise<void> {
  const token = state.token;
  if (!token) return Promise.resolve();
  if (inflight) return inflight;
  if (state.data && Date.now() - state.at < maxAge) return Promise.resolve();
  put({ status: state.data ? state.status : 'loading', error: '' });
  inflight = load(token)
    .then((data) => {
      if (state.token !== token) return; // disconnected meanwhile
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ data, at: Date.now() }));
      } catch {
        /* storage full: skip the cache */
      }
      put({ status: 'ok', data, at: Date.now(), error: '' });
    })
    .catch((e: unknown) => {
      if (state.token !== token) return;
      const offline = !navigator.onLine || (e instanceof TypeError && /fetch/i.test(e.message));
      put({ status: 'error', error: offline ? 'Can’t reach GitHub (offline?).' : e instanceof Error ? e.message : 'Something went wrong.' });
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Save a token and check it works. Returns an error message, or '' when it is good. */
export async function connect(raw: string): Promise<string> {
  const token = raw.trim();
  if (!/^[\w-]{20,}$/.test(token)) return 'That doesn’t look like a GitHub token.';
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    return 'This browser wouldn’t let the extension save the token.';
  }
  state = { token, status: 'loading', data: null, at: 0, error: '' };
  listeners.forEach((l) => l());
  await refresh(0);
  if (state.status === 'error') {
    const msg = state.error;
    disconnect();
    return msg;
  }
  return '';
}

export function disconnect() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* nothing to remove */
  }
  state = { token: '', status: 'idle', data: null, at: 0, error: '' };
  listeners.forEach((l) => l());
}

/** The current GitHub state, without subscribing (for the AI summary). */
export const peekGitHub = (): GhState => state;

/** Shared GitHub state, refreshed every 5 minutes. */
export function useGitHub(): GhState {
  const s = useSyncExternalStore(subscribe, () => state);
  const has = !!s.token;
  useEffect(() => {
    if (!has) return;
    void refresh();
    const t = setInterval(() => void refresh(), 5 * 60_000);
    const vis = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [has]);
  return s;
}

/* ---------- small helpers the widgets share ---------- */

export function streakOf(days: { date: string; n: number }[]): { current: number; longest: number } {
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = d.n > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // Today may not have a commit yet; the streak is still alive until the day ends.
  let i = days.length - 1;
  if (i >= 0 && days[i].n === 0) i--;
  let current = 0;
  for (; i >= 0 && days[i].n > 0; i--) current++;
  return { current, longest };
}

export function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  if (m < 43200) return `${Math.round(m / 1440)}d`;
  return `${Math.round(m / 43200)}mo`;
}
