import { useState } from 'react';
import { ArrowLeft, Check, FolderPlus, Pencil, Play, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { browser } from 'wxt/browser';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { uid } from '@/lib/defaults';
import { hostOf } from '@/lib/feeds';
import { WIDGETS } from '@/lib/widgets';
import { SiteIcon, Switch, WHead } from '@/components/ui/kit';
import { asUrl } from '@/lib/search';
import type { WidgetProps } from './registry';

/** The morning routine's tabs, opened quietly in the background. */
export async function launchAll(urls: string[]) {
  for (const url of urls) await (browser.tabs?.create({ url, active: false }) ?? Promise.resolve(window.open(url, '_blank')));
}

const CHROME_COLORS = ['blue', 'orange', 'green', 'purple', 'pink', 'cyan', 'yellow', 'red'] as const;
const DOT: Record<string, string> = { blue: '#0a84ff', orange: '#ff9f0a', green: '#30d158', purple: '#bf5af2', pink: '#ff375f', cyan: '#64d2ff', yellow: '#ffd60a', red: '#ff453a' };

type TabGroupsApi = { update: (id: number, p: { title?: string; color?: string }) => Promise<unknown> };
type GroupingTabs = { group?: (o: { tabIds: number[] }) => Promise<number> };

/** Open sites as one Chrome tab group. */
export async function openGroup(name: string, urls: string[], color: string) {
  if (!browser.tabs) {
    for (const u of urls) window.open(u, '_blank');
    return;
  }
  const ids: number[] = [];
  for (const url of urls) {
    const tab = await browser.tabs.create({ url, active: ids.length === 0 });
    if (tab.id != null) ids.push(tab.id);
  }
  try {
    const group = (browser.tabs as unknown as GroupingTabs).group;
    const groups = (browser as unknown as { tabGroups?: TabGroupsApi }).tabGroups;
    if (ids.length && group) {
      const gid = await group.call(browser.tabs, { tabIds: ids });
      await groups?.update(gid, { title: name, color });
    }
  } catch {
    /* the tabs are open; they just aren't grouped */
  }
}

/** The web pages open in this window, once each. */
async function currentTabs(): Promise<string[]> {
  const tabs = (await browser.tabs?.query({ currentWindow: true })) ?? [];
  const urls = tabs.map((t) => t.url ?? '').filter((u) => /^https?:\/\//i.test(u));
  return [...new Set(urls)].slice(0, 24);
}

interface G {
  id: string;
  name: string;
  urls: string[];
  morning: boolean;
}

/** Saved sets of tabs. */
export default function Launch({ h }: WidgetProps) {
  const launch = useApp((s) => s.launch);
  const set = useApp((s) => s.set);
  const showToast = useUI((s) => s.showToast);
  const meta = WIDGETS.launch;
  const [mode, setMode] = useState<'list' | 'save' | 'edit'>('list');
  const [editId, setEditId] = useState('');
  const [name, setName] = useState('');
  const [draft, setDraft] = useState('');

  const groups: G[] = [
    { id: 'morning', name: 'Morning', urls: launch.urls, morning: true },
    ...(launch.sets ?? []).map((s) => ({ ...s, morning: false })),
  ];
  const cap = (g: G) => (g.morning ? 12 : 24);
  const colorOf = (id: string) => CHROME_COLORS[Math.max(0, groups.findIndex((g) => g.id === id)) % CHROME_COLORS.length];

  const patch = (id: string, p: { name?: string; urls?: string[] }) =>
    set((s) =>
      id === 'morning'
        ? { launch: { ...s.launch, ...(p.urls ? { urls: p.urls } : {}) } }
        : { launch: { ...s.launch, sets: s.launch.sets.map((x) => (x.id === id ? { ...x, ...p } : x)) } },
    );

  const open = async (g: G) => {
    if (!g.urls.length) return showToast(`“${g.name}” has no tabs yet. Tap the pencil to add some.`);
    await openGroup(g.name, g.urls, colorOf(g.id));
    showToast(`Opened ${g.urls.length} tab${g.urls.length > 1 ? 's' : ''} as “${g.name}”`);
  };

  const create = async (fromTabs: boolean) => {
    if (launch.sets.length >= 11) return showToast('That’s the most groups you can keep. Remove one first.');
    const urls = fromTabs ? await currentTabs() : [];
    if (fromTabs && !urls.length) return showToast('There are no web pages open in this window to save.');
    const label = name.trim().slice(0, 40) || `Tabs · ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
    const id = uid();
    set((s) => ({ launch: { ...s.launch, sets: [...s.launch.sets, { id, name: label, urls }] } }));
    setName('');
    if (fromTabs) {
      setMode('list');
      showToast(`Saved ${urls.length} tab${urls.length > 1 ? 's' : ''} as “${label}”`);
    } else {
      setEditId(id);
      setMode('edit');
    }
  };

  const addUrl = (g: G) => {
    const u = asUrl(draft) ?? (draft.trim() ? `https://${draft.trim()}` : '');
    if (!u) return;
    if (g.urls.length >= cap(g)) return showToast(`${g.name} holds ${cap(g)} tabs.`);
    patch(g.id, { urls: [...g.urls, u] });
    setDraft('');
  };

  const removeGroup = (g: G) => {
    const before = launch;
    set((s) => ({ launch: { ...s.launch, sets: s.launch.sets.filter((x) => x.id !== g.id) } }));
    setMode('list');
    showToast(`Removed “${g.name}”`, { label: 'Undo', run: () => set({ launch: before }) });
  };

  const editing = groups.find((g) => g.id === editId);

  /* ---------- edit one group ---------- */
  if (mode === 'edit' && editing) {
    const g = editing;
    return (
      <>
        <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name}>
          <button className="ctl ghost size-7" aria-label="Done" onClick={() => setMode('list')}>
            <Check size={15} />
          </button>
        </WHead>
        <div className="flex-1 min-h-0 flex flex-col gap-1 overflow-y-auto no-scrollbar">
          <div className="flex items-center gap-1.5">
            <button className="ctl ghost size-7 shrink-0" aria-label="Back" onClick={() => setMode('list')}>
              <ArrowLeft size={15} />
            </button>
            {g.morning ? (
              <span className="font-semibold text-[14px]">Morning</span>
            ) : (
              <input className="field !h-8 text-[13.5px] font-semibold" value={g.name} maxLength={40} onChange={(e) => patch(g.id, { name: e.target.value })} aria-label="Group name" />
            )}
          </div>
          {g.urls.map((u, i) => (
            <div key={u + i} className="flex items-center gap-2 h-8 text-[13px] min-w-0">
              <SiteIcon url={u} size={16} />
              <span className="truncate flex-1">{hostOf(u)}</span>
              <button className="ctl ghost size-6" aria-label={`Remove ${hostOf(u)}`} onClick={() => patch(g.id, { urls: g.urls.filter((_, k) => k !== i) })}>
                <X size={12} />
              </button>
            </div>
          ))}
          <form
            className="flex gap-1.5 mt-1"
            onSubmit={(e) => {
              e.preventDefault();
              addUrl(g);
            }}
          >
            <input className="field !h-8 text-[13px]" placeholder="Add a site…" value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button className="ctl size-8" aria-label="Add">
              <Plus size={15} />
            </button>
          </form>
          <button
            className="pill glass-pill !h-8 !text-[12.5px] mt-1 self-start"
            onClick={async () => {
              const urls = await currentTabs();
              if (!urls.length) return showToast('There are no web pages open in this window.');
              patch(g.id, { urls: urls.slice(0, cap(g)) });
              showToast(`“${g.name}” now has the ${Math.min(urls.length, cap(g))} tabs open here`);
            }}
          >
            <RefreshCw size={13} /> Replace with open tabs
          </button>
          {g.morning ? (
            <label className="flex items-center justify-between gap-2 mt-2 text-[12.5px] t2">
              Open on the first tab of each day
              <Switch checked={launch.auto} onChange={(v) => set((s) => ({ launch: { ...s.launch, auto: v } }))} label="Open automatically each morning" />
            </label>
          ) : (
            <button className="pill glass-pill danger !h-8 !text-[12.5px] mt-2 self-start" onClick={() => removeGroup(g)}>
              <Trash2 size={13} /> Delete group
            </button>
          )}
        </div>
      </>
    );
  }

  /* ---------- save current tabs / new group ---------- */
  if (mode === 'save') {
    return (
      <>
        <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name}>
          <button className="ctl ghost size-7" aria-label="Cancel" onClick={() => setMode('list')}>
            <X size={15} />
          </button>
        </WHead>
        <form
          className="flex-1 min-h-0 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void create(true);
          }}
        >
          <input className="field !h-9 text-[13.5px]" autoFocus placeholder="Name it, like “Client X”" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          <button className="pill solid !h-9 justify-center">
            <FolderPlus size={15} /> Save the tabs open here
          </button>
          <button type="button" className="pill glass-pill !h-8 !text-[12.5px] justify-center" onClick={() => void create(false)}>
            Start with an empty group
          </button>
        </form>
      </>
    );
  }

  /* ---------- the list ---------- */
  const rowH = 52;
  const shown = groups.slice(0, Math.max(1, Math.floor((h - 62) / rowH)));
  return (
    <>
      <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name}>
        <button className="ctl ghost size-7" aria-label="Save open tabs as a group" title="Save the tabs open here as a group" onClick={() => setMode('save')}>
          <FolderPlus size={15} />
        </button>
      </WHead>
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {shown.map((g) => (
          <div key={g.id} className="tg-row" style={{ height: rowH - 4 }}>
            <button className="tg-open" onClick={() => void open(g)} aria-label={`Open ${g.name} as a tab group`} title={`Open ${g.urls.length} tabs as a group`}>
              <span className="tg-dot" style={{ background: DOT[colorOf(g.id)] }}>
                <Play size={11} fill="currentColor" strokeWidth={0} />
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[13.5px] font-semibold leading-tight">{g.name}</span>
                <span className="block truncate text-[11.5px] t3 leading-tight">
                  {g.urls.length ? `${g.urls.length} tab${g.urls.length > 1 ? 's' : ''}` : 'Empty'}
                  {g.morning && launch.auto ? ' · opens each morning' : ''}
                </span>
              </span>
              <span className="flex items-center -space-x-1.5 shrink-0">
                {g.urls.slice(0, 3).map((u, i) => (
                  <span key={u + i} className="size-5 rounded-full bg-white/95 grid place-items-center" style={{ boxShadow: '0 0 0 1.5px rgba(30,30,40,.6)', zIndex: 5 - i }}>
                    <SiteIcon url={u} size={12} />
                  </span>
                ))}
              </span>
            </button>
            <button
              className="ctl ghost size-7 shrink-0"
              aria-label={`Edit ${g.name}`}
              onClick={() => {
                setEditId(g.id);
                setDraft('');
                setMode('edit');
              }}
            >
              <Pencil size={13} />
            </button>
          </div>
        ))}
        {groups.length > shown.length && <div className="t3 text-[11.5px] px-1 mt-auto">+{groups.length - shown.length} more. Make the widget taller.</div>}
      </div>
    </>
  );
}
