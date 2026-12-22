import { useCallback, useEffect, useState } from 'react';
import { Bookmark, FolderOpen, Plus, X } from 'lucide-react';
import { browser } from 'wxt/browser';
import { uid } from '@/lib/defaults';
import { hostOf } from '@/lib/feeds';
import { useApp } from '@/lib/store';
import type { QuickLink } from '@/lib/types';
import { WIDGETS } from '@/lib/widgets';
import { Chips, Empty, SiteIcon, WHead } from '@/components/ui/kit';
import type { WidgetProps } from './registry';

type Tab = 'pinned' | 'chrome';

interface BookmarkFolder {
  id: string;
  title: string;
  links: { id: string; title: string; url: string }[];
}

const EMPTY: QuickLink[] = [];

function normalizeUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
}

function collectFolders(
  nodes: Browser.bookmarks.BookmarkTreeNode[],
  out: BookmarkFolder[] = [],
): BookmarkFolder[] {
  for (const n of nodes) {
    if (n.children) {
      const links = n.children
        .filter((c): c is Browser.bookmarks.BookmarkTreeNode & { url: string } => !!c.url)
        .map((c) => ({ id: c.id, title: c.title || hostOf(c.url), url: c.url }));
      if (links.length > 0 && n.title) {
        out.push({ id: n.id, title: n.title, links });
      }
      collectFolders(n.children, out);
    }
  }
  return out;
}

/** Pinned quick-link bookmarks + optional Chrome bookmark folder browser. */
export default function Bookmarks({ w }: WidgetProps) {
  const pinned = useApp((s) => s.bookmarks) ?? EMPTY;
  const folderId = useApp((s) => s.bookmarkFolderId);
  const newTab = useApp((s) => s.settings.appsNewTab);
  const meta = WIDGETS.bookmarks;

  const [tab, setTab] = useState<Tab>('pinned');
  const [adding, setAdding] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');

  const [hasPerm, setHasPerm] = useState<boolean | null>(null);
  const [folders, setFolders] = useState<BookmarkFolder[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const loadChromeBookmarks = useCallback(async () => {
    try {
      setErrorMsg('');
      if (!browser.bookmarks) {
        const perms = browser.runtime?.getManifest?.()?.permissions ?? [];
        setErrorMsg(
          perms.includes('bookmarks')
            ? 'Chrome bookmarks API is not active yet. Try reloading in chrome://extensions.'
            : 'Remove & re-load unpacked (.output\\chrome-mv3) in chrome://extensions to enable bookmarks.',
        );
        setHasPerm(false);
        return;
      }
      const tree = await browser.bookmarks.getTree();
      setFolders(collectFolders(tree));
      setHasPerm(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not read bookmarks.');
      setHasPerm(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'chrome') {
      loadChromeBookmarks();
    }
  }, [tab, loadChromeBookmarks]);

  const requestAccess = async () => {
    try {
      const granted = await browser.permissions?.request({ permissions: ['bookmarks'] });
      if (granted) {
        await loadChromeBookmarks();
        return;
      }
    } catch {
      // bookmarks is a required permission in manifest; reload extension in chrome://extensions
    }
    await loadChromeBookmarks();
  };

  const addBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    const url = normalizeUrl(urlInput);
    if (!url) return;
    const title = titleInput.trim() || hostOf(url) || url;
    const next: QuickLink = { id: uid(), title, url };
    useApp.setState((s) => ({ bookmarks: [...(s.bookmarks ?? []), next] }));
    setUrlInput('');
    setTitleInput('');
    setAdding(false);
  };

  const removeBookmark = (id: string) => {
    useApp.setState((s) => ({
      bookmarks: (s.bookmarks ?? []).filter((b) => b.id !== id),
    }));
  };

  const activeFolder = folders.find((f) => f.id === folderId) ?? folders[0];
  const cols = Math.max(1, Math.min(4, Math.floor((w - 20) / 145)));
  const target = newTab ? '_blank' : undefined;
  const rel = newTab ? 'noopener noreferrer' : undefined;

  return (
    <>
      <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name}>
        <div className="flex items-center gap-1.5">
          <Chips<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { v: 'pinned', l: 'Pinned' },
              { v: 'chrome', l: 'Chrome' },
            ]}
          />
          {tab === 'pinned' && (
            <button
              type="button"
              className="icon-btn !size-6"
              onClick={() => setAdding((v) => !v)}
              title="Add bookmark"
              aria-label="Add bookmark"
            >
              {adding ? <X size={13} /> : <Plus size={14} />}
            </button>
          )}
        </div>
      </WHead>

      {tab === 'pinned' ? (
        <div className="flex flex-col flex-1 min-h-0 gap-2">
          {adding && (
            <form onSubmit={addBookmark} className="flex flex-col gap-1.5 pb-1">
              <input
                type="text"
                className="field text-[12.5px] !py-1.5"
                placeholder="https://example.com"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                autoFocus
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  className="field text-[12.5px] !py-1.5 flex-1 min-w-0"
                  placeholder="Label (optional)"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                />
                <button type="submit" className="chip active shrink-0">
                  Add
                </button>
              </div>
            </form>
          )}

          {pinned.length === 0 ? (
            <Empty
              icon={<Bookmark size={22} />}
              title="No pinned bookmarks"
              hint="Click + to pin your favourite sites here"
            />
          ) : (
            <div
              className="grid gap-1.5 -mx-1.5 flex-1 min-h-0 content-start w-scroll pr-0.5"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {pinned.map((b) => (
                <div key={b.id} className="group relative">
                  <a
                    href={b.url}
                    target={target}
                    rel={rel}
                    className="row-hover flex items-center gap-2.5 px-2 h-10 min-w-0 rounded-[10px]"
                  >
                    <span className="size-7 rounded-[8px] bg-white/90 grid place-items-center shrink-0">
                      <SiteIcon url={b.url} title={b.title} size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-semibold truncate">{b.title}</span>
                      <span className="block text-[11px] t3 truncate">{hostOf(b.url)}</span>
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={() => removeBookmark(b.id)}
                    className="opacity-0 group-hover:opacity-100 absolute right-1.5 top-1/2 -translate-y-1/2 size-5 rounded-full grid place-items-center bg-black/40 hover:bg-black/65 transition-opacity"
                    title="Remove"
                    aria-label={`Remove ${b.title}`}
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : hasPerm === false ? (
        <Empty
          icon={<FolderOpen size={22} />}
          title="Chrome Bookmarks"
          hint={errorMsg || 'Reload the extension in chrome://extensions so Chrome activates the bookmarks permission.'}
        >
          <button type="button" className="chip active mt-1" onClick={requestAccess}>
            Retry
          </button>
        </Empty>
      ) : folders.length === 0 ? (
        <Empty icon={<FolderOpen size={22} />} title="No bookmark folders found" />
      ) : (
        <div className="flex flex-col flex-1 min-h-0 gap-2">
          <select
            className="field text-[12px] !py-1"
            value={activeFolder?.id ?? ''}
            onChange={(e) => useApp.setState({ bookmarkFolderId: e.target.value })}
            aria-label="Bookmark folder"
          >
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title} ({f.links.length})
              </option>
            ))}
          </select>

          <div
            className="grid gap-1.5 -mx-1.5 flex-1 min-h-0 content-start overflow-y-auto pr-0.5"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {(activeFolder?.links ?? []).map((b) => (
              <a
                key={b.id}
                href={b.url}
                target={target}
                rel={rel}
                className="row-hover flex items-center gap-2.5 px-2 h-10 min-w-0 rounded-[10px]"
              >
                <span className="size-7 rounded-[8px] bg-white/90 grid place-items-center shrink-0">
                  <SiteIcon url={b.url} title={b.title} size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-semibold truncate">{b.title}</span>
                  <span className="block text-[11px] t3 truncate">{hostOf(b.url)}</span>
                </span>
              </a>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
