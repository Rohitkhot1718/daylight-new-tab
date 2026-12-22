import { useMemo, useState } from 'react';
import { Check, Globe2, Moon, Pencil, Plus, Sun, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { useNow } from '@/lib/hooks';
import { WIDGETS } from '@/lib/widgets';
import { diffLabel, findCities, localZone } from '@/lib/cities';
import { Empty, WHead } from '@/components/ui/kit';
import type { WorldClock as City } from '@/lib/types';
import type { WidgetProps } from './registry';

const NONE: City[] = [];

const dayKey = (at: Date, zone: string) => at.toLocaleDateString('en-CA', { timeZone: zone });

/** Cities' local times, with how far each is from you. */
export default function WorldClock({ w, h }: WidgetProps) {
  const now = useNow('minute');
  const clocks = useApp((s) => s.clocks) ?? NONE;
  const hour12 = useApp((s) => s.settings.hour12);
  const set = useApp((s) => s.set);
  const showToast = useUI((s) => s.showToast);
  const meta = WIDGETS.worldclock;
  const [mode, setMode] = useState<'view' | 'add' | 'edit'>('view');
  const [q, setQ] = useState('');

  const here = localZone();
  const results = useMemo(() => findCities(q, clocks), [q, clocks]);

  const timeIn = (zone: string) =>
    new Intl.DateTimeFormat(undefined, { timeZone: zone, hour: 'numeric', minute: '2-digit', hour12 }).format(now);
  const hourIn = (zone: string) => Number(new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).format(now)) % 24;
  const dayWord = (zone: string) => {
    const a = new Date(`${dayKey(now, zone)}T00:00`).getTime();
    const b = new Date(`${dayKey(now, here)}T00:00`).getTime();
    const d = Math.round((a - b) / 864e5);
    return d === 0 ? '' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : d > 0 ? `+${d} days` : `${d} days`;
  };

  const add = (c: City) => {
    if (clocks.length >= 12) return showToast('12 cities is the limit. Remove one first.');
    set((s) => ({ clocks: [...s.clocks, c] }));
    setQ('');
    setMode('view');
  };
  const remove = (i: number) => {
    const before = clocks;
    set((s) => ({ clocks: s.clocks.filter((_, k) => k !== i) }));
    showToast(`Removed ${before[i].name}`, { label: 'Undo', run: () => set({ clocks: before }) });
  };

  const rows = [{ name: 'Here', zone: here, mine: true }, ...clocks.map((c) => ({ ...c, mine: false }))];
  const rowH = h > 260 ? 48 : 44;
  const fit = Math.max(1, Math.floor((h - 62) / rowH));
  const shown = rows.slice(0, fit);
  const wide = w > 230;

  return (
    <>
      <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name}>
        {mode === 'view' && clocks.length > 0 && (
          <button className="ctl ghost size-7" aria-label="Edit cities" title="Edit cities" onClick={() => setMode('edit')}>
            <Pencil size={13} />
          </button>
        )}
        {mode === 'edit' ? (
          <button className="ctl ghost size-7" aria-label="Done" onClick={() => setMode('view')}>
            <Check size={15} />
          </button>
        ) : (
          <button
            className="ctl ghost size-7"
            aria-label={mode === 'add' ? 'Cancel' : 'Add a city'}
            title={mode === 'add' ? 'Cancel' : 'Add a city'}
            onClick={() => {
              setQ('');
              setMode(mode === 'add' ? 'view' : 'add');
            }}
          >
            {mode === 'add' ? <X size={15} /> : <Plus size={15} />}
          </button>
        )}
      </WHead>

      {mode === 'add' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-1.5">
          <input
            className="field !h-8 text-[13px]"
            autoFocus
            placeholder="City, e.g. London or Tokyo"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) add(results[0]);
              if (e.key === 'Escape') {
                e.stopPropagation();
                setMode('view');
              }
            }}
          />
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
            {results.map((c) => (
              <button key={c.name + c.zone} className="wc-pick" onClick={() => add(c)}>
                <span className="truncate flex-1 text-left">{c.name}</span>
                <span className="t3 tabular text-[12px]">{timeIn(c.zone)}</span>
              </button>
            ))}
            {q.trim() && !results.length && <div className="t3 text-[12.5px] px-1 py-2">No city called “{q.trim()}”. Try a bigger city nearby.</div>}
            {!q.trim() && <div className="t3 text-[12.5px] px-1 py-1">Type a city name.</div>}
          </div>
        </div>
      ) : !clocks.length ? (
        <Empty icon={<Globe2 size={26} />} title="Add a city" hint={h > 170 ? 'See what time it is for your team, family or a flight.' : undefined}>
          <button className="pill solid !h-8" onClick={() => setMode('add')}>
            <Plus size={14} /> Add city
          </button>
        </Empty>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {shown.map((r, i) => {
            const hr = hourIn(r.zone);
            const day = hr >= 6 && hr < 19;
            const sub = r.mine ? [dayWord(r.zone)].filter(Boolean).join(' · ') : [dayWord(r.zone), diffLabel(r.zone, now)].filter(Boolean).join(' · ');
            return (
              <div key={r.name + r.zone + i} className="wc-row" style={{ height: rowH - 4 }}>
                {day ? <Sun size={15} className="shrink-0" style={{ color: '#ffd60a' }} /> : <Moon size={15} className="shrink-0 t3" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-semibold leading-tight">{r.name}</div>
                  {(wide || h > 150) && sub && <div className="truncate text-[11.5px] t3 leading-tight">{sub}</div>}
                </div>
                <span className="tabular text-[19px] font-[350] tracking-[-0.02em] shrink-0">{timeIn(r.zone)}</span>
                {mode === 'edit' && !r.mine && (
                  <button className="ctl ghost size-6 shrink-0" aria-label={`Remove ${r.name}`} onClick={() => remove(i - 1)}>
                    <X size={12} />
                  </button>
                )}
              </div>
            );
          })}
          {rows.length > shown.length && <div className="t3 text-[11.5px] px-1 mt-auto">+{rows.length - shown.length} more. Make the widget taller.</div>}
        </div>
      )}
    </>
  );
}
