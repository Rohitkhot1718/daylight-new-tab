import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, Trash2, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { catalog, matchApps, type CatalogApp } from '@/lib/apps';
import { topSites } from '@/lib/activity';
import { hostOf } from '@/lib/feeds';
import { asUrl } from '@/lib/search';
import { sameApp, togglePin } from '@/lib/actions';
import { uid } from '@/lib/defaults';
import { SiteIcon } from '@/components/ui/kit';
import { createPortal } from 'react-dom';

type Item = CatalogApp & { mine?: string };

const niceTitle = (title: string, url: string) => {
  const t = (title || '').split(/\s[-–|·:]\s/)[0].trim();
  return t && t.length <= 18 ? t : hostOf(url).split('.')[0].replace(/^./, (c) => c.toUpperCase());
};

/** The Apps launcher. */
export default function Apps() {
  const close = () => useUI.getState().setApps(false);
  const space = useApp((s) => s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]);
  const region = useApp((s) => s.interests.region);
  const mine = useApp((s) => s.apps);
  const showTop = useApp((s) => s.settings.dockTopSites);
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('all');
  const [top, setTop] = useState<Item[]>([]);
  const [adding, setAdding] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showTop)
      topSites()
        .then((t) => setTop(t.slice(0, 12).map((x) => ({ title: niceTitle(x.title, x.url), url: x.url }))))
        .catch(() => setTop([]));
  }, [showTop]);

  useEffect(() => {
    field.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  const groups = useMemo(() => {
    const g: { id: string; name: string; apps: Item[] }[] = [];
    g.push({ id: 'here', name: `In ${space.name}`, apps: space.links.map((l) => ({ title: l.title, url: l.url })) });
    if (mine.length) g.push({ id: 'mine', name: 'Yours', apps: mine.map((m) => ({ title: m.title, url: m.url, mine: m.id })) });
    if (top.length) g.push({ id: 'top', name: 'Most visited', apps: top });
    for (const c of catalog(region)) g.push(c);
    return g;
  }, [space, mine, top, region]);

  const searching = q.trim().length > 0;
  const results = useMemo(() => {
    if (!searching) return [];
    const seen: Item[] = [];
    for (const g of groups) for (const a of g.apps) if (!seen.some((x) => sameApp(x.url, a.url))) seen.push(a);
    return matchApps(seen, q, 40);
  }, [groups, q, searching]);

  const visible = searching ? [{ id: 'results', name: results.length ? 'Results' : 'No apps match', apps: results }] : groups.filter((g) => group === 'all' || g.id === group);

  return createPortal(
    <>
      <div className="scrim !z-[65]" onClick={close} />
      <div role="dialog" aria-modal="true" aria-label="Apps" className="launcher glass strong">
        <header className="launcher-head">
          <div className="launcher-search">
            <Search size={18} strokeWidth={2.4} className="t2 shrink-0" />
            <input
              ref={field}
              placeholder="Find an app"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results[0]) openApp(results[0].url);
              }}
            />
          </div>
          <button className="ctl size-9" aria-label="Close" onClick={close}>
            <X size={17} strokeWidth={2.4} />
          </button>
        </header>
        {!searching && (
          <div className="launcher-tabs no-scrollbar">
            {[{ id: 'all', name: 'All' }, ...groups].map((g) => (
              <button key={g.id} className="chip" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>
                {g.name}
              </button>
            ))}
          </div>
        )}
        <div className="launcher-body no-scrollbar">
          {visible.map((g) => (
            <section key={g.id}>
              <h3 className="group-title !mx-1">{g.name}</h3>
              {g.id === 'here' && g.apps.length === 0 && <p className="t3 text-[13px] mx-1 mt-0">Nothing pinned yet. Use the round button on any app to pin it to {space.name}.</p>}
              <div className="app-grid">
                {g.apps.map((a) => (
                  <AppTile key={g.id + a.url} app={a} pinned={space.links.some((l) => sameApp(l.url, a.url))} moodName={space.name} local={g.id === 'top'} />
                ))}
                {g.id === 'mine' || (g.id === 'here' && !mine.length) ? <AddTile onClick={() => setAdding(true)} /> : null}
              </div>
            </section>
          ))}
        </div>
        <footer className="launcher-foot">
          <span className="t3 text-[12.5px]">
            Pinned apps sit in the bar at the bottom of <b className="text-white/80">{space.name}</b>. Each mood has its own.
          </span>
          <button className="pill glass-pill" onClick={() => setAdding(true)}>
            <Plus size={15} strokeWidth={2.6} /> Add your own
          </button>
        </footer>
        {adding && <AddForm onDone={() => setAdding(false)} />}
      </div>
    </>,
    document.body,
  );
}

function AppTile({ app, pinned, moodName, local }: { app: Item; pinned: boolean; moodName: string; local?: boolean }) {
  const removeMine = () => useApp.getState().set((s) => ({ apps: s.apps.filter((m) => m.id !== app.mine) }));
  return (
    <div className="app-tile">
      <a href={app.url} className="app-open" title={hostOf(app.url)} {...(useApp.getState().settings.appsNewTab ? { target: '_blank', rel: 'noopener' } : {})}>
        <span className="app-face">
          <SiteIcon url={app.url} title={app.title} size={34} local={local} />
        </span>
        <span className="app-name">{app.title}</span>
      </a>
      <button
        className={`app-pin ${pinned ? 'on' : ''}`}
        aria-pressed={pinned}
        aria-label={pinned ? `Unpin ${app.title} from ${moodName}` : `Pin ${app.title} to ${moodName}`}
        title={pinned ? `In ${moodName}. Click to unpin` : `Pin to ${moodName}`}
        onClick={() => togglePin(app)}
      >
        {pinned ? <Check size={12} strokeWidth={3.2} /> : <Plus size={13} strokeWidth={3} />}
      </button>
      {app.mine && (
        <button className="app-del" aria-label={`Delete ${app.title}`} title="Delete from Yours" onClick={removeMine}>
          <Trash2 size={11} strokeWidth={2.6} />
        </button>
      )}
    </div>
  );
}

function AddTile({ onClick }: { onClick: () => void }) {
  return (
    <button className="app-tile app-open border-0 bg-transparent" onClick={onClick}>
      <span className="app-face add">
        <Plus size={22} strokeWidth={2.2} />
      </span>
      <span className="app-name t2">Add your own</span>
    </button>
  );
}

/** Add any site as an app: it joins "Yours" and is pinned to the current mood. */
function AddForm({ onDone }: { onDone: () => void }) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const full = asUrl(url) ?? (url.trim() && !/\s/.test(url.trim()) ? `https://${url.trim()}` : '');
  return (
    <div className="launcher-add glass strong">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!full) return;
          const app = { id: uid(), title: title.trim() || niceTitle('', full), url: full };
          useApp.getState().set((s) => ({ apps: [...s.apps.filter((m) => !sameApp(m.url, full)), app] }));
          const here = useApp.getState().spaces.find((sp) => sp.id === useApp.getState().activeSpace);
          if (!here?.links.some((l) => sameApp(l.url, full))) togglePin(app);
          onDone();
        }}
      >
        <h3 className="m-0 text-[17px] font-bold">Add your own app</h3>
        <div className="flex items-center gap-3">
          <span className="app-face !size-12">{full ? <SiteIcon key={hostOf(full)} url={full} size={28} /> : <Plus size={20} className="t3" />}</span>
          <div className="flex-1 flex flex-col gap-2">
            <input className="field" autoFocus placeholder="Address, e.g. figma.com" value={url} onChange={(e) => setUrl(e.target.value)} />
            <input className="field" placeholder="Name (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="pill" onClick={onDone}>
            Cancel
          </button>
          <button className="pill solid" disabled={!full}>
            Add and pin
          </button>
        </div>
      </form>
    </div>
  );
}

/** Opens an app here, or in a new tab (Settings → General). */
function openApp(url: string) {
  if (useApp.getState().settings.appsNewTab) window.open(url, '_blank', 'noopener');
  else location.href = url;
}
