import { useCallback, useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { MEDIA_MATCHES, type MediaCommand, type MediaState } from './media-sites';

/** `state` is null for sites we can't read. */
export interface Session {
  tabId: number;
  windowId: number;
  favicon: string;
  tabTitle: string;
  url: string;
  audible: boolean;
  muted: boolean;
  state: MediaState | null;
  /** When `state` was read, to move the progress bar between polls. */
  at: number;
}

const canTabs = () => typeof browser !== 'undefined' && !!browser.tabs?.query;

async function ask(tabId: number, msg: object): Promise<MediaState | null> {
  try {
    return ((await browser.tabs.sendMessage(tabId, msg)) as MediaState | null) ?? null;
  } catch {
    return null; // no reader in that tab (yet)
  }
}

const isInternal = (url?: string) => !url || /^(chrome|chrome-extension|edge|brave|moz-extension|about):/i.test(url);

async function poll(): Promise<Session[]> {
  if (!canTabs()) return [];
  const [media, audible] = await Promise.all([browser.tabs.query({ url: MEDIA_MATCHES }), browser.tabs.query({ audible: true })]);
  const tabs = new Map<number, (typeof media)[number]>();
  for (const t of [...media, ...audible]) {
    if (t.id !== undefined && !isInternal(t.url) && !isInternal(t.pendingUrl || t.url)) {
      tabs.set(t.id, t);
    }
  }
  const now = Date.now();
  const sessions = await Promise.all(
    [...tabs.values()].map(async (t): Promise<Session | null> => {
      const isMedia = media.some((m) => m.id === t.id);
      const state = isMedia ? await ask(t.id!, { type: 'np:get' }) : null;
      if (!state && !t.audible) return null;
      return {
        tabId: t.id!,
        windowId: t.windowId!,
        favicon: t.favIconUrl ?? '',
        tabTitle: t.title ?? '',
        url: t.url ?? '',
        audible: !!t.audible,
        muted: !!t.mutedInfo?.muted,
        state,
        at: now,
      };
    }),
  );
  // Playing first, then most recently used.
  return sessions
    .filter((s): s is Session => !!s)
    .sort((a, b) => Number(!!b.state?.playing || b.audible) - Number(!!a.state?.playing || a.audible));
}

const listeners = new Set<(s: Session[]) => void>();
let current: Session[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

async function loop() {
  clearTimeout(timer);
  if (!document.hidden) {
    current = await poll().catch(() => current);
    listeners.forEach((l) => l(current));
  }
  timer = setTimeout(loop, 2000);
}

/** Media sessions, polled while the tab is visible. */
export function useMedia() {
  const [sessions, setSessions] = useState<Session[]>(current);
  useEffect(() => {
    listeners.add(setSessions);
    if (listeners.size === 1) loop();
    const onVis = () => !document.hidden && loop();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      listeners.delete(setSessions);
      document.removeEventListener('visibilitychange', onVis);
      if (!listeners.size) clearTimeout(timer);
    };
  }, []);

  const command = useCallback(async (s: Session, cmd: MediaCommand, value?: number) => {
    if (!s.state) return;
    // Optimistic: flip play state right away, the next poll corrects it.
    if (cmd === 'toggle') {
      current = current.map((x) => (x.tabId === s.tabId && x.state ? { ...x, state: { ...x.state, playing: !x.state.playing, position: livePosition(x) }, at: Date.now() } : x));
      listeners.forEach((l) => l(current));
    }
    await ask(s.tabId, { type: 'np:cmd', cmd, value });
    loop();
  }, []);

  return { sessions, command };
}

export const livePosition = (s: Session, now = Date.now()) => {
  if (!s.state) return 0;
  const p = s.state.playing ? s.state.position + (now - s.at) / 1000 : s.state.position;
  return s.state.duration ? Math.min(p, s.state.duration) : p;
};

export function focusTab(s: Session) {
  browser.tabs.update(s.tabId, { active: true });
  browser.windows?.update(s.windowId, { focused: true });
}

export const toggleMute = (s: Session) => browser.tabs.update(s.tabId, { muted: !s.muted });

/** Re-render every `ms` while mounted (for progress bars). */
export function useTicker(ms: number, on = true) {
  const [, force] = useState(0);
  const ref = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => {
    if (!on) return;
    ref.current = setInterval(() => !document.hidden && force((n) => n + 1), ms);
    return () => clearInterval(ref.current);
  }, [ms, on]);
}

export const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};
