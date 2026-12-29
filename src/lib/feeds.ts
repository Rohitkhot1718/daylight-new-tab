import { googleLogo } from './google-logos';
import { useCallback, useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';

/** Cached remote feeds; a failed refresh keeps the old data. */
interface Entry<T> {
  at: number;
  data: T;
}

const mem = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<Entry<unknown>>>();
const hasStorage = () => typeof browser !== 'undefined' && !!browser.storage?.local;

async function readStored<T>(key: string): Promise<Entry<T> | null> {
  if (mem.has(key)) return mem.get(key) as Entry<T>;
  try {
    if (hasStorage()) {
      const got = await browser.storage.local.get(`feed:${key}`);
      const e = got[`feed:${key}`] as Entry<T> | undefined;
      if (e) mem.set(key, e);
      return e ?? null;
    }
    const raw = sessionStorage.getItem(`feed:${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function fetchShared<T>(key: string, fetcher: () => Promise<T>): Promise<Entry<T>> {
  const running = inflight.get(key);
  if (running) return running as Promise<Entry<T>>;
  const p = fetcher()
    .then((data) => {
      const e = { at: Date.now(), data };
      mem.set(key, e);
      if (hasStorage()) browser.storage.local.set({ [`feed:${key}`]: e }).catch(() => {});
      else
        try {
          sessionStorage.setItem(`feed:${key}`, JSON.stringify(e));
        } catch {
          /* ignore */
        }
      return e;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p as Promise<Entry<unknown>>);
  return p;
}

export interface Feed<T> {
  data: T | null;
  at: number | null;
  loading: boolean;
  error: boolean;
  refresh: () => void;
}

export function useFeed<T>(key: string | null, fetcher: () => Promise<T>, ttl: number): Feed<T> {
  const [entry, setEntry] = useState<Entry<T> | null>(() => (key ? (mem.get(key) as Entry<T>) ?? null : null));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;

  const run = useCallback(
    async (force: boolean) => {
      if (!key) return;
      const cached = await readStored<T>(key);
      if (cached) setEntry(cached);
      if (!force && cached && Date.now() - cached.at < ttl) return;
      if (document.hidden) return;
      setLoading(true);
      try {
        setEntry(await fetchShared(key, () => fetchRef.current()));
        setError(false);
      } catch (e) {
        console.warn(`Feed ${key} failed`, e);
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [key, ttl],
  );

  useEffect(() => {
    setEntry(key ? ((mem.get(key) as Entry<T>) ?? null) : null);
    setError(false);
    run(false);
    const id = setInterval(() => run(false), Math.max(30_000, Math.min(ttl, 10 * 60_000)));
    const onVis = () => !document.hidden && run(false);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [key, run, ttl]);

  return { data: entry?.data ?? null, at: entry?.at ?? null, loading, error, refresh: () => run(true) };
}

/* ---- small helpers shared by sources ---- */

export async function getJSON<T = any>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

export async function getXML(url: string): Promise<Document> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const doc = new DOMParser().parseFromString(await res.text(), 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error(`Bad XML from ${url}`);
  return doc;
}

export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** Icon from Chrome's own cache, no network. */
export function favicon(url: string, size = 32): string {
  if (typeof browser === 'undefined' || !browser.runtime?.id) return '';
  const u = new URL(browser.runtime.getURL('/_favicon/' as never));
  u.searchParams.set('pageUrl', url);
  u.searchParams.set('size', String(size));
  return u.toString();
}

/** Logo sources: Google (domain only), then Chrome's cache. */
export function logoSources(url: string, size = 64): string[] {
  let site = '';
  let logo = '';
  try {
    const u = new URL(url);
    logo = googleLogo(u);
    site = u.hostname;
    // Docs, Sheets and Slides share a domain: the doc type (never the doc) picks the right icon.
    const kind = u.pathname.match(/^\/(document|spreadsheets|presentation|forms)\b/)?.[1];
    if (site === 'docs.google.com' && kind) site += `/${kind}/`;
  } catch {
    return [];
  }
  const px = size > 64 ? 128 : size > 32 ? 64 : 32;
  return [
    ...(logo ? [logo] : []),
    `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${site}&size=${px}`,
    favicon(url, 64),
  ].filter(Boolean);
}
