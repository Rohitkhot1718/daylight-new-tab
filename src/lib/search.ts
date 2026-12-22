import type { CustomEngine, SearchEngine } from './types';

export interface Engine {
  id: SearchEngine;
  name: string;
  /** Search URL; %s is replaced by the query. */
  url: string;
  /** For its logo. */
  home: string;
}

const e = (id: string, name: string, url: string, home: string): Engine => ({ id, name, url, home });

/** Built-in engines, in menu order. Custom ones (Settings → Search) come after. */
export const ENGINES: Record<string, Engine> = Object.fromEntries(
  [
    e('google', 'Google', 'https://www.google.com/search?q=%s', 'https://www.google.com'),
    e('bing', 'Bing', 'https://www.bing.com/search?q=%s', 'https://www.bing.com'),
    e('duckduckgo', 'DuckDuckGo', 'https://duckduckgo.com/?q=%s', 'https://duckduckgo.com'),
    e('brave', 'Brave', 'https://search.brave.com/search?q=%s', 'https://search.brave.com'),
    e('perplexity', 'Perplexity', 'https://www.perplexity.ai/search?q=%s', 'https://www.perplexity.ai'),
    e('chatgpt', 'ChatGPT', 'https://chatgpt.com/?q=%s', 'https://chatgpt.com'),
    e('youtube', 'YouTube', 'https://www.youtube.com/results?search_query=%s', 'https://www.youtube.com'),
    e('wikipedia', 'Wikipedia', 'https://en.wikipedia.org/w/index.php?search=%s', 'https://en.wikipedia.org'),
    e('github', 'GitHub', 'https://github.com/search?q=%s', 'https://github.com'),
    e('amazon', 'Amazon', 'https://www.amazon.com/s?k=%s', 'https://www.amazon.com'),
  ].map((x) => [x.id, x]),
);

/** Amazon by region (amazon.in for India and so on). */
const AMAZON: Record<string, string> = { in: 'amazon.in', gb: 'amazon.co.uk', ca: 'amazon.ca', au: 'amazon.com.au', de: 'amazon.de', jp: 'amazon.co.jp' };

export function engineList(custom: CustomEngine[], region = ''): Engine[] {
  const built = Object.values(ENGINES).map((x) =>
    x.id === 'amazon' && AMAZON[region] ? { ...x, url: `https://www.${AMAZON[region]}/s?k=%s`, home: `https://www.${AMAZON[region]}` } : x,
  );
  return [...built, ...custom.map((c) => ({ ...c, home: originOf(c.url) }))];
}

export const findEngine = (id: SearchEngine, custom: CustomEngine[], region = ''): Engine =>
  engineList(custom, region).find((x) => x.id === id) ?? ENGINES.google;

export const searchUrl = (engine: Engine, q: string) => engine.url.replace('%s', encodeURIComponent(q));

const originOf = (url: string) => {
  try {
    return new URL(url.replace('%s', 'x')).origin;
  } catch {
    return url;
  }
};

/** Endings that no website has: "next.js" and "package.json" are things to search for. */
const FILE_ENDING = /^(jsx?|tsx?|json|css|scss|html?|xml|ya?ml|txt|pdf|docx?|xlsx?|pptx?|csv|png|jpe?g|gif|svg|webp|exe|dll|php|cpp|vue)$/i;

/** "github.com/foo" or "https://x.dev" → open it directly instead of searching for it. */
export function asUrl(q: string): string | null {
  const t = q.trim();
  if (/\s/.test(t)) return null;
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  // This computer or a bare address (a dev server, a router): those rarely have https.
  if (/^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#]\S*)?$/i.test(t)) return URL.canParse(`http://${t}`) ? `http://${t}` : null;
  const host = t.match(/^((?:[\w-]+\.)+([a-z]{2,}))(:\d+)?([/?#]\S*)?$/i);
  if (!host || FILE_ENDING.test(host[2])) return null;
  return `https://${t}`;
}
