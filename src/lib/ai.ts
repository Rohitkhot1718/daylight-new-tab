import { useSyncExternalStore } from 'react';

/** AI connection (OpenAI chat format). The key stays on this device. */

interface Config {
  /** A label for you ("OpenRouter", "Work Azure"…). */
  name: string;
  /** e.g. https://example.com/v1 (the app adds /chat/completions). */
  baseUrl: string;
  key: string;
  model: string;
}

const CONFIG_KEY = 'nt:ai:config:v2';
const EMPTY: Config = { name: '', baseUrl: '', key: '', model: '' };

// The removed AI Insights widget left a saved summary behind.
try {
  localStorage.removeItem('nt:ai:insight:v1');
  localStorage.removeItem('nt:ai:tried');
} catch {
  /* nothing to clean */
}

function load(): Config {
  try {
    const c = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null') as Partial<Config> | null;
    if (c) return { name: c.name ?? '', baseUrl: c.baseUrl ?? '', key: c.key ?? '', model: c.model ?? '' };
  } catch {
    /* start empty */
  }
  return EMPTY;
}

let config: Config = load();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export interface AiConfig extends Config {
  /** An address and a model are set (the key is optional, a local server needs none). */
  ready: boolean;
}

let cached: AiConfig = { ...config, ready: false };
let cachedFrom: Config | null = null;
const snapshot = (): AiConfig => {
  if (cachedFrom !== config) {
    cached = { ...config, ready: !!originOf(config.baseUrl) && !!config.model.trim() };
    cachedFrom = config;
  }
  return cached;
};

export const getAi = snapshot;
export const useAi = (): AiConfig => useSyncExternalStore(subscribe, snapshot);

/** Change one or more fields. */
export function setAi(patch: Partial<Config>) {
  config = { ...config, ...patch };
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    /* it just won't be kept */
  }
  listeners.forEach((l) => l());
}

export const clearAi = () => setAi(EMPTY);

/** The address's origin, e.g. https://openrouter.ai, or '' when it isn't a web address. */
export function originOf(url: string): string {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.origin : '';
  } catch {
    return '';
  }
}

/** Chrome only lets the extension call a server once you allow it. Call from a click. */
export async function allowHost(url: string): Promise<boolean> {
  const origin = originOf(url);
  if (!origin) return false;
  const perms = (globalThis as { chrome?: { permissions?: { contains: (q: object) => Promise<boolean>; request: (q: object) => Promise<boolean> } } }).chrome?.permissions;
  if (!perms) return true;
  const q = { origins: [`${origin}/*`] };
  try {
    return (await perms.contains(q)) || (await perms.request(q));
  } catch {
    return false;
  }
}

/* ---------- asking ---------- */

export type Answer = { ok: true; text: string } | { ok: false; error: string };

const fail = (status: number): string => {
  if (status === 401 || status === 403) return 'The server rejected this key. Check it in Settings → AI.';
  if (status === 404) return 'The server doesn’t know that address or model. Check both in Settings → AI.';
  if (status === 429) return 'The server says too many requests, or the account is out of credit.';
  if (status === 400) return 'The server couldn’t use this request. Check the model name, and that the account has credit.';
  return `The server had a problem (${status}). Try again.`;
};

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}
export interface ChatMsg {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}
export interface ToolDef {
  type: 'function';
  function: { name: string; description: string; parameters: object };
}

type ChatResult = { ok: true; message: ChatMsg; cutOff: boolean } | { ok: false; error: string };

/** Read a streamed answer. */
async function readStream(res: Response, onText: (soFar: string) => void): Promise<ChatResult> {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let content = '';
  let finish = '';
  let last = 0;
  const calls: ToolCall[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        let j: { error?: { message?: string }; choices?: { finish_reason?: string; delta?: { content?: string; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[] };
        try {
          j = JSON.parse(data);
        } catch {
          continue;
        }
        if (j.error) return { ok: false, error: `The provider said: ${String(j.error.message ?? 'something went wrong').slice(0, 200)}` };
        const ch = j.choices?.[0];
        if (!ch) continue;
        if (ch.finish_reason) finish = ch.finish_reason;
        const d = ch.delta;
        if (typeof d?.content === 'string' && d.content) {
          content += d.content;
          const now = Date.now();
          if (now - last > 40) {
            last = now;
            onText(content);
          }
        }
        for (const tc of d?.tool_calls ?? []) {
          const at = tc.index ?? 0;
          const cur = (calls[at] ??= { id: '', type: 'function', function: { name: '', arguments: '' } });
          if (tc.id) cur.id = tc.id;
          if (tc.function?.name) cur.function.name += tc.function.name;
          if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
        }
      }
    }
  } catch {
    return { ok: false, error: 'The connection broke while the answer was coming in. Try again.' };
  }
  onText(content);
  const tool_calls = calls.filter((x) => x?.function.name).map((x, i) => ({ ...x, id: x.id || `call_${i}_${Math.random().toString(36).slice(2, 8)}` }));
  return { ok: true, cutOff: finish === 'length', message: { role: 'assistant', content: content || null, ...(tool_calls.length ? { tool_calls } : {}) } };
}

/** One round with the model. Never throws. */
export async function chat(messages: ChatMsg[], tools?: ToolDef[], maxTokens = 1500, toolChoice?: 'none', onText?: (soFar: string) => void, stop?: AbortSignal): Promise<ChatResult> {
  const c = snapshot();
  if (!c.ready) return { ok: false, error: 'Add your AI details in Settings → AI first.' };
  const url = `${c.baseUrl.trim().replace(/\/+$/, '')}/chat/completions`;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (c.key.trim()) headers.authorization = `Bearer ${c.key.trim()}`;
  let res: Response;
  try {
    if (!(await allowHost(c.baseUrl))) return { ok: false, error: 'Chrome needs your permission to reach that server. Send your message again and choose Allow.' };
    const body = JSON.stringify({ model: c.model.trim(), max_tokens: maxTokens, messages, ...(onText ? { stream: true } : {}), ...(tools?.length ? { tools, ...(toolChoice ? { tool_choice: toolChoice } : {}) } : {}) });
    const ms = onText ? 90_000 : 45_000;
    const signal = () => AbortSignal.any([AbortSignal.timeout(ms), ...(stop ? [stop] : [])]);
    res = await fetch(url, { method: 'POST', headers, signal: signal(), body });
    // Over the rate limit: if the wait is short, wait and try once more.
    const wait = res.status === 429 ? Number(res.headers.get('retry-after')) : 0;
    if (wait > 0 && wait <= 8) {
      await new Promise((r) => setTimeout(r, wait * 1000 + 300));
      res = await fetch(url, { method: 'POST', headers, signal: signal(), body });
    }
  } catch {
    return { ok: false, error: 'Couldn’t reach the server. Check the address and your connection.' };
  }
  if (res.status === 429) {
    const wait = Math.ceil(Number(res.headers.get('retry-after')));
    return { ok: false, error: `The provider’s limit was reached (too many requests or tokens for now). ${wait > 0 ? `Try again in about ${wait} seconds.` : 'Wait a little and try again.'}` };
  }
  if (!res.ok) return { ok: false, error: tools?.length && res.status === 400 ? 'The server refused this request. This model may not support tools, so try another model in Settings → AI.' : fail(res.status) };
  // Some servers ignore streaming and answer in one piece.
  if (onText && res.body && (res.headers.get('content-type') ?? '').includes('text/event-stream')) return readStream(res, onText);
  const j = (await res.json().catch(() => null)) as { choices?: { message?: ChatMsg; finish_reason?: string }[] } | null;
  const message = j?.choices?.[0]?.message;
  if (!message) return { ok: false, error: 'The server sent back no answer. Try again.' };
  return { ok: true, cutOff: j?.choices?.[0]?.finish_reason === 'length', message: { role: 'assistant', content: message.content ?? null, ...(message.tool_calls?.length ? { tool_calls: message.tool_calls } : {}) } };
}

/** Ask the chosen model one question. Never throws. */
/** Thinking models need extra tokens. */
export async function ask(system: string, user: string, maxTokens = 1500): Promise<Answer> {
  const msgs: ChatMsg[] = [{ role: 'system', content: system }, { role: 'user', content: user }];
  let r = await chat(msgs, undefined, maxTokens);
  // A model that thinks first can use up all its room before writing: give it more room, once.
  if (r.ok && !String(r.message.content ?? '').trim() && r.cutOff) r = await chat(msgs, undefined, Math.min(maxTokens * 3, 8000));
  if (!r.ok) return r;
  const text = String(r.message.content ?? '').trim();
  if (text) return { ok: true, text };
  return { ok: false, error: r.cutOff ? 'This model used all its room thinking and never wrote an answer. Pick a model that doesn’t think at length (in Settings → AI).' : 'The model answered with nothing. Try again, or pick another model.' };
}
