import { browser } from 'wxt/browser';
import { hostOf } from './feeds';

/** Recent activity, read from Chrome only. */

const SKIP = /^(chrome|chrome-extension|edge|about|devtools|file):|\/\/(www\.)?google\.[a-z.]+\/(search|url)|accounts\.google|\/oauth|\/login|\/signin/;

export interface Visit {
  url: string;
  title: string;
  at: number;
}

export async function recentPages(limit = 12): Promise<Visit[]> {
  if (!browser.history) return [];
  const items = await browser.history.search({ text: '', startTime: Date.now() - 4 * 86400_000, maxResults: 300 });
  const seen = new Set<string>();
  const out: Visit[] = [];
  for (const h of items.sort((a, b) => (b.lastVisitTime ?? 0) - (a.lastVisitTime ?? 0))) {
    if (!h.url || SKIP.test(h.url)) continue;
    const host = hostOf(h.url);
    if (seen.has(host)) continue;
    seen.add(host);
    out.push({ url: h.url, title: h.title || host, at: h.lastVisitTime ?? 0 });
    if (out.length >= limit) break;
  }
  return out;
}

export interface Closed {
  sessionId: string;
  title: string;
  url: string;
  tabs: number;
  at: number;
}

export async function recentlyClosed(): Promise<Closed[]> {
  if (!browser.sessions) return [];
  const list = await browser.sessions.getRecentlyClosed({ maxResults: 10 });
  return list.flatMap((s): Closed[] => {
    const at = (s.lastModified ?? 0) * (String(s.lastModified).length <= 10 ? 1000 : 1);
    if (s.tab?.sessionId && s.tab.url && !SKIP.test(s.tab.url))
      return [{ sessionId: s.tab.sessionId, title: s.tab.title || hostOf(s.tab.url), url: s.tab.url, tabs: 1, at }];
    if (s.window?.sessionId && s.window.tabs?.length) {
      const first = s.window.tabs[0];
      return [{ sessionId: s.window.sessionId, title: `${s.window.tabs.length} tabs · ${first.title ?? ''}`, url: first.url ?? '', tabs: s.window.tabs.length, at }];
    }
    return [];
  });
}

export async function topSites(): Promise<{ url: string; title: string }[]> {
  if (!browser.topSites) return [];
  return (await browser.topSites.get()).filter((s) => !SKIP.test(s.url));
}

/* ---- Recent docs: history entries that look like documents ---- */

export type DocKind = 'doc' | 'sheet' | 'slides' | 'figma' | 'notion' | 'pr' | 'issue' | 'jira' | 'miro' | 'canva' | 'pdf' | 'confluence' | 'linear';

export const DOC_STYLE: Record<DocKind, { label: string; color: string }> = {
  doc: { label: 'Doc', color: '#4285f4' },
  sheet: { label: 'Sheet', color: '#0f9d58' },
  slides: { label: 'Slides', color: '#f4b400' },
  figma: { label: 'Figma', color: '#a259ff' },
  notion: { label: 'Notion', color: '#e6e6e6' },
  pr: { label: 'PR', color: '#3fb950' },
  issue: { label: 'Issue', color: '#d29922' },
  jira: { label: 'Jira', color: '#2684ff' },
  miro: { label: 'Miro', color: '#ffd02f' },
  canva: { label: 'Canva', color: '#00c4cc' },
  pdf: { label: 'PDF', color: '#ff453a' },
  confluence: { label: 'Wiki', color: '#1868db' },
  linear: { label: 'Linear', color: '#5e6ad2' },
};

const RULES: [RegExp, DocKind][] = [
  [/docs\.google\.com\/document\/d\//, 'doc'],
  [/docs\.google\.com\/spreadsheets\/d\//, 'sheet'],
  [/docs\.google\.com\/presentation\/d\//, 'slides'],
  [/figma\.com\/(file|design|board|proto)\//, 'figma'],
  [/notion\.so\/.+/, 'notion'],
  [/github\.com\/[^/]+\/[^/]+\/pull\/\d+/, 'pr'],
  [/github\.com\/[^/]+\/[^/]+\/issues\/\d+/, 'issue'],
  [/atlassian\.net\/browse\/[A-Z]+-\d+/, 'jira'],
  [/atlassian\.net\/wiki\//, 'confluence'],
  [/linear\.app\/.+\/issue\//, 'linear'],
  [/miro\.com\/app\/board\//, 'miro'],
  [/canva\.com\/design\//, 'canva'],
  [/\.pdf($|\?)/i, 'pdf'],
];

const SUFFIX = / [-–|] (Google (Docs|Sheets|Slides|Drive)|Figma|Notion|Miro|Canva|Jira|Confluence|Linear)$/;

export interface DocItem {
  url: string;
  title: string;
  kind: DocKind;
  at: number;
  visits: number;
}

export async function recentDocs(limit = 20): Promise<DocItem[]> {
  if (!browser.history) return [];
  const items = await browser.history.search({ text: '', startTime: Date.now() - 30 * 86400_000, maxResults: 4000 });
  const byKey = new Map<string, DocItem>();
  for (const h of items) {
    if (!h.url) continue;
    const rule = RULES.find(([re]) => re.test(h.url!));
    if (!rule) continue;
    // One entry per document, whatever tab/anchor was open.
    const key = h.url.replace(/[?#].*$/, '').replace(/\/(edit|view|preview)$/, '');
    const title = (h.title || hostOf(h.url)).replace(SUFFIX, '').replace(/^\(\d+\)\s*/, '');
    const prev = byKey.get(key);
    const at = h.lastVisitTime ?? 0;
    if (!prev || prev.at < at) byKey.set(key, { url: h.url, title, kind: rule[1], at, visits: (prev?.visits ?? 0) + (h.visitCount ?? 1) });
  }
  return [...byKey.values()].sort((a, b) => b.at - a.at).slice(0, limit);
}

export const openInNewTab = (url: string) => browser.tabs?.create({ url, active: false });
