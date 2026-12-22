import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, ChevronUp, EyeOff, Globe, Image as ImageIcon, LayoutGrid, Moon, MoreHorizontal, Move, NotebookPen, Pause, Pencil, Play, Plus, Search, Settings2, SkipForward, Sparkles, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { useMedia, focusTab } from '@/lib/media';
import { allApps, matchApps } from '@/lib/apps';
import { asUrl, engineList, findEngine, searchUrl } from '@/lib/search';
import { hostOf } from '@/lib/feeds';
import { sameApp, setLinks, setSpace } from '@/lib/actions';
import { MAX_MOODS } from '@/lib/migrate';
import { openNotes } from '@/lib/notes';
import { SiteIcon, usePop } from '@/components/ui/kit';
import { SPACE_ICONS } from './mood-icons';
import type { QuickLink } from '@/lib/types';

const useWidth = () => {
  const [w, setW] = useState(innerWidth);
  useEffect(() => {
    const on = () => setW(innerWidth);
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, []);
  return w;
};

/** The bar at the bottom. */
export function CommandBar() {
  const editing = useUI((s) => s.editing);
  return <div className="cmdbar-wrap">{editing ? <EditBar /> : <MainBar />}</div>;
}

function MainBar() {
  const space = useApp((s) => s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]);
  const width = useWidth();
  const { sessions } = useMedia();
  const aiOpen = useUI((s) => s.aiOpen);
  const hasWidget = space.tiles.some((t) => t.type === 'nowplaying');
  // Stays after pausing, so you can resume.
  const sticky = useRef<number | null>(null);
  const live = sessions.find((x) => x.state?.playing || (!x.state && x.audible));
  if (live) sticky.current = live.tabId;
  const playing = hasWidget ? undefined : (live ?? sessions.find((x) => x.tabId === sticky.current && x.state));
  const bar = Math.min(1120, width - 64);
  const room = Math.max(0, Math.floor((bar - 150 - 380 - (playing ? 260 : 0) - 184) / 54));
  const shown = space.links.slice(0, room);
  const newTab = useApp((s) => s.settings.appsNewTab);

  return (
    <div className="cmdbar glass" style={{ width: bar }}>
      <MoodButton />
      {playing && <NowPlayingChip id={playing.tabId} />}
      <SearchField />
      {shown.length > 0 && <span className="cmd-sep" />}
      <nav className="cmd-apps" aria-label={`${space.name} apps`}>
        {shown.map((l) => (
          <a key={l.id} href={l.url} className="orb" aria-label={l.title} {...(newTab ? { target: '_blank', rel: 'noopener' } : {})}>
            <SiteIcon url={l.url} title={l.title} size={24} className="orb-logo" />
            <span className="tip">{l.title}</span>
          </a>
        ))}
        {space.links.length > shown.length && <MoreApps links={space.links.slice(shown.length)} newTab={newTab} />}
      </nav>
      <button className="orb apps-btn" aria-label="All apps" title="All apps" onClick={() => useUI.getState().setApps(true)}>
        <LayoutGrid size={19} strokeWidth={2.2} />
        <span className="tip">All apps</span>
      </button>
      <button
        className={`orb apps-btn ai-btn${aiOpen ? ' is-on' : ''}`}
        aria-label="Assistant"
        aria-pressed={aiOpen}
        title="Assistant (I)"
        onClick={() => useUI.getState().setAiOpen(!aiOpen)}
      >
        <Sparkles size={18} strokeWidth={2.2} />
        <span className="tip">Assistant</span>
      </button>
      <MoreButton />
    </div>
  );
}

/** "+N": apps that didn't fit in the bar. */
function MoreApps({ links, newTab }: { links: QuickLink[]; newTab: boolean }) {
  const { open, setOpen, ref } = usePop();
  return (
    <div className="pop-anchor" ref={ref}>
      <button className="orb apps-btn text-[11.5px] font-semibold t2" aria-label={`${links.length} more apps`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        +{links.length}
        {!open && <span className="tip">More apps</span>}
      </button>
      {open && (
        <div className="menu glass" role="menu" aria-label="More apps">
          {links.map((l) => (
            <a key={l.id} href={l.url} role="menuitem" className="menu-item" {...(newTab ? { target: '_blank', rel: 'noopener' } : {})}>
              <span className="menu-ic quiet">
                <SiteIcon url={l.url} title={l.title} size={18} />
              </span>
              {l.title}
            </a>
          ))}
          <button
            className="menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              useUI.getState().setApps(true);
            }}
          >
            <span className="menu-ic quiet">
              <LayoutGrid size={16} strokeWidth={2.3} />
            </span>
            All apps
          </button>
        </div>
      )}
    </div>
  );
}

/** Mood switcher: click for all, scroll to flip. */
function MoodButton() {
  const spaces = useApp((s) => s.spaces);
  const activeId = useApp((s) => s.activeSpace);
  const space = spaces.find((sp) => sp.id === activeId) ?? spaces[0];
  const { open, setOpen, ref } = usePop();
  const wheelAt = useRef(0);
  const Icon = SPACE_ICONS[space.icon];
  const edit = (id: string) => {
    setOpen(false);
    useUI.getState().editMood(id);
  };

  return (
    <div className="pop-anchor" ref={ref}>
      <button
        className="mood-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Moods (1–9). Scroll to switch"
        onClick={() => setOpen(!open)}
        onWheel={(e) => {
          if (open || spaces.length < 2 || Math.abs(e.deltaY) < 4 || performance.now() - wheelAt.current < 380) return;
          wheelAt.current = performance.now();
          const i = spaces.findIndex((sp) => sp.id === space.id);
          setSpace(spaces[(i + (e.deltaY > 0 ? 1 : -1) + spaces.length) % spaces.length].id);
        }}
      >
        <span className="mood-ic">
          <Icon size={17} strokeWidth={2.3} />
        </span>
        <span className="mood-name">{space.name}</span>
        <ChevronUp size={15} strokeWidth={2.6} className={`t2 transition-transform ${open ? '' : 'rotate-180'}`} />
      </button>
      {open && (
        <div className="menu glass strong" role="menu" aria-label="Moods">
          <div className="menu-title">Moods</div>
          {spaces.map((sp, i) => {
            const I = SPACE_ICONS[sp.icon];
            return (
              <div key={sp.id} className="menu-row" onContextMenu={(e) => (e.preventDefault(), edit(sp.id))}>
                <button
                  className="menu-item"
                  role="menuitemradio"
                  aria-checked={sp.id === space.id}
                  onClick={() => {
                    setSpace(sp.id);
                    setOpen(false);
                  }}
                >
                  <span className="menu-ic">
                    <I size={16} strokeWidth={2.3} />
                  </span>
                  <span className="truncate">{sp.name}</span>
                  <kbd className="menu-key">{i + 1}</kbd>
                </button>
                <button className="menu-edit" aria-label={`Edit ${sp.name}`} title={`Edit ${sp.name}`} onClick={() => edit(sp.id)}>
                  <Pencil size={13} strokeWidth={2.6} />
                </button>
              </div>
            );
          })}
          {spaces.length < MAX_MOODS && (
            <>
              <div className="menu-sep" />
              <button className="menu-item" role="menuitem" onClick={() => edit('new')}>
                <span className="menu-ic quiet">
                  <Plus size={16} strokeWidth={2.4} />
                </span>
                New mood
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Layout, widgets, wallpaper and settings. */
function MoreButton() {
  const { open, setOpen, ref } = usePop();
  const run = (f: () => void) => () => {
    setOpen(false);
    f();
  };
  const ui = useUI.getState;
  const night = useApp((s) => s.settings.night);
  const hidden = useApp((s) => s.settings.hideWidgets);
  const zen = useUI((s) => s.zen);
  const items = [
    { Icon: Move, label: 'Edit layout', key: 'E', run: () => ui().setEditing(true) },
    { Icon: Plus, label: 'Add widget', key: 'W', run: () => ui().setGallery(true) },
    { Icon: NotebookPen, label: 'Notes', key: 'O', run: () => openNotes() },
    { Icon: ImageIcon, label: 'Wallpaper', key: 'B', run: () => ui().openPanel('wallpaper') },
    { Icon: Sparkles, label: 'Zen mode', key: 'Z', on: zen, run: () => ui().setZen(!ui().zen) },
    { Icon: EyeOff, label: 'Hide widgets', key: 'H', on: hidden, run: toggleHidden },
    { Icon: Moon, label: 'Night', key: 'N', on: night, run: toggleNight },
    { Icon: Settings2, label: 'Settings', key: ',', run: () => ui().openPanel() },
  ];
  return (
    <div className="pop-anchor" ref={ref}>
      <button className="orb apps-btn" aria-label="More" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreHorizontal size={20} strokeWidth={2.4} />
        {!open && <span className="tip">More</span>}
      </button>
      {open && (
        <div className="menu glass strong right" role="menu" aria-label="More">
          {items.map((it) => (
            <button
              key={it.label}
              className="menu-item"
              role={it.on === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={it.on}
              onClick={it.on === undefined ? run(it.run) : it.run}
            >
              <span className="menu-ic quiet" style={it.on ? { background: 'var(--accent)', color: '#fff' } : undefined}>
                <it.Icon size={16} strokeWidth={2.3} />
              </span>
              {it.label}
              <kbd className="menu-key">{it.key}</kbd>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const toggleNight = () => useApp.getState().setSettings({ night: !useApp.getState().settings.night });
export function toggleHidden() {
  const v = !useApp.getState().settings.hideWidgets;
  useApp.getState().setSettings({ hideWidgets: v });
  useUI.getState().showToast(v ? 'Widgets hidden. Press H to bring them back' : 'Widgets are back');
}

/** Edit mode: this mood's apps (remove with ×), add apps, add widgets, done. */
function EditBar() {
  const space = useApp((s) => s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]);
  const showToast = useUI((s) => s.showToast);
  const width = useWidth();
  const room = Math.max(0, Math.floor((Math.min(1120, width - 64) - 520) / 54));
  const remove = (l: QuickLink) => {
    const before = space.links;
    setLinks(space.id, before.filter((x) => x.id !== l.id));
    showToast(`${l.title} removed from ${space.name}`, { label: 'Undo', run: () => setLinks(space.id, before) });
  };
  return (
    <div className="cmdbar glass editing">
      <span className="cmd-title">
        Editing <b>{space.name}</b>
      </span>
      <span className="cmd-sep" />
      <nav className="cmd-apps" aria-label={`${space.name} apps`}>
        {space.links.slice(0, room).map((l) => (
          <span key={l.id} className="orb">
            <SiteIcon url={l.url} title={l.title} size={24} className="orb-logo" />
            <button className="orb-x" aria-label={`Remove ${l.title}`} title={`Remove ${l.title}`} onClick={() => remove(l)}>
              <X size={10} strokeWidth={3.2} />
            </button>
          </span>
        ))}
        <button className="orb apps-btn" aria-label="Add apps" title="Add apps" onClick={() => useUI.getState().setApps(true)}>
          <Plus size={19} strokeWidth={2.3} />
        </button>
      </nav>
      <span className="cmd-sep" />
      <button className="pill glass-pill" onClick={() => useUI.getState().setGallery(true)}>
        <Plus size={16} strokeWidth={2.6} /> Add widget
      </button>
      <button className="pill solid" onClick={() => useUI.getState().setEditing(false)}>
        <Check size={16} strokeWidth={2.8} /> Done
      </button>
    </div>
  );
}

interface Suggestion {
  kind: 'search' | 'url' | 'app';
  title: string;
  sub: string;
  url: string;
}

function SearchField() {
  const engineId = useApp((s) => s.settings.searchEngine);
  const customEngines = useApp((s) => s.settings.customEngines);
  const region = useApp((s) => s.interests.region);
  const engine = useMemo(() => findEngine(engineId, customEngines, region), [engineId, customEngines, region]);
  const custom = useApp((s) => s.apps);
  const findApps = useApp((s) => s.settings.searchApps);
  const pinned = useApp((s) => (s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]).links);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const pool = useMemo(() => {
    const list: { title: string; url: string; keys?: string }[] = [...pinned, ...custom];
    for (const a of allApps(region)) if (!list.some((x) => sameApp(x.url, a.url))) list.push(a);
    return list;
  }, [pinned, custom, region]);

  const items = useMemo<Suggestion[]>(() => {
    const t = q.trim();
    if (!t) return [];
    const url = asUrl(t);
    const first: Suggestion = url
      ? { kind: 'url', title: url.replace(/^https?:\/\//, ''), sub: 'Open', url }
      : { kind: 'search', title: t, sub: `Search ${engine.name}`, url: searchUrl(engine, t) };
    const apps = (findApps ? matchApps(pool, t, 5) : []).map((a): Suggestion => ({ kind: 'app', title: a.title, sub: hostOf(a.url), url: a.url }));
    return [first, ...apps];
  }, [q, pool, engine, findApps]);

  // Typing an app's name selects it.
  useEffect(() => {
    const t = q.trim().toLowerCase();
    setSel(items[1] && items[1].title.toLowerCase().startsWith(t) && !asUrl(q) ? 1 : 0);
  }, [items, q]);

  const go = (s: Suggestion | undefined) => {
    if (!s) return;
    const st = useApp.getState().settings;
    if (s.kind === 'app' ? st.appsNewTab : st.searchNewTab) {
      window.open(s.url, '_blank', 'noopener');
      setQ('');
    } else location.href = s.url;
  };

  return (
    <form
      role="search"
      className="cmd-search"
      onSubmit={(e) => {
        e.preventDefault();
        go(items[sel]);
      }}
    >
      <EngineButton current={engine.id} />
      <input
        ref={input}
        id="search-input"
        aria-label="Search the web or open an app"
        placeholder={`Search ${engine.name} or type an app`}
        value={q}
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls="cmd-suggest"
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            if (q) setQ('');
            else input.current?.blur();
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!items.length) return;
            setSel((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
          }
        }}
      />
      {open && items.length > 0 && (
        <ul id="cmd-suggest" className="suggest glass strong" role="listbox">
          {items.map((s, i) => (
            <li
              key={s.kind + s.url}
              role="option"
              aria-selected={i === sel}
              onMouseEnter={() => setSel(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                go(s);
              }}
            >
              <span className="suggest-icon">
                {s.kind === 'app' ? <SiteIcon url={s.url} title={s.title} size={20} /> : s.kind === 'url' ? <Globe size={17} /> : <Search size={17} />}
              </span>
              <span className="truncate font-semibold">{s.title}</span>
              <span className="t3 text-[12.5px] truncate">{s.sub}</span>
              {i === sel && <ArrowUpRight size={15} className="ml-auto t2 shrink-0" />}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

/** Which engine searches: its logo at the start of the search field; click for the others. */
function EngineButton({ current }: { current: string }) {
  const custom = useApp((s) => s.settings.customEngines);
  const region = useApp((s) => s.interests.region);
  const setSettings = useApp((s) => s.setSettings);
  const { open, setOpen, ref } = usePop<HTMLSpanElement>();
  const list = engineList(custom, region);
  const engine = findEngine(current, custom, region);
  return (
    <span className="pop-anchor !static" ref={ref}>
      <button type="button" className="engine-btn" aria-label={`Search with ${engine.name}. Change`} title="Search engine" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SiteIcon key={engine.home} url={engine.home} title={engine.name} size={18} />
        <ChevronDown size={12} strokeWidth={2.8} className="t3" />
      </button>
      {open && (
        <div className="menu glass strong engines" role="menu" aria-label="Search engines">
          <div className="menu-title">Search with</div>
          <div className="engine-grid">
            {list.map((e) => (
              <button
                key={e.id}
                type="button"
                className="menu-item"
                role="menuitemradio"
                aria-checked={e.id === engine.id}
                onClick={() => {
                  setSettings({ searchEngine: e.id });
                  setOpen(false);
                  document.getElementById('search-input')?.focus();
                }}
              >
                <span className="menu-ic logo">
                  <SiteIcon url={e.home} title={e.name} size={18} />
                </span>
                <span className="truncate">{e.name}</span>
                {e.id === engine.id && <Check size={15} strokeWidth={2.8} className="ml-auto shrink-0" style={{ color: 'var(--accent)' }} />}
              </button>
            ))}
          </div>
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpen(false);
              useUI.getState().openPanel('search');
            }}
          >
            <span className="menu-ic quiet">
              <Plus size={16} strokeWidth={2.4} />
            </span>
            Add your own engine
          </button>
        </div>
      )}
    </span>
  );
}

/** What's playing in another tab, as a small chip at the start of the bar. */
function NowPlayingChip({ id }: { id: number }) {
  const { sessions, command } = useMedia();
  const s = sessions.find((x) => x.tabId === id);
  if (!s) return null;
  const st = s.state;
  return (
    <div className="np-chip">
      <button className="np-art" title="Go to tab" onClick={() => focusTab(s)}>
        {st?.art ? <img src={st.art} alt="" /> : s.favicon ? <img src={s.favicon} alt="" className="!size-5 !object-contain" /> : null}
      </button>
      <button className="flex-1 min-w-0 text-left border-0 bg-transparent p-0 leading-tight" onClick={() => focusTab(s)} title={st?.title ?? s.tabTitle}>
        <div className="text-[13px] font-semibold truncate">{st?.title ?? s.tabTitle}</div>
        <div className="text-[11.5px] t2 truncate flex items-center gap-1.5">
          <span className={`eq ${st && !st.playing ? 'paused' : ''}`} style={{ color: 'var(--pink)', height: 9 }}>
            <i />
            <i />
            <i />
          </span>
          {st?.artist || hostOf(s.url || '')}
        </div>
      </button>
      {st && (
        <>
          <button className="ctl size-8 shrink-0" aria-label={st.playing ? 'Pause' : 'Play'} onClick={() => command(s, 'toggle')}>
            {st.playing ? <Pause size={14} fill="currentColor" strokeWidth={0} /> : <Play size={14} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
          </button>
          {st.canNext && (
            <button className="ctl ghost size-8 shrink-0" aria-label="Next" onClick={() => command(s, 'next')}>
              <SkipForward size={14} fill="currentColor" strokeWidth={2.2} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
