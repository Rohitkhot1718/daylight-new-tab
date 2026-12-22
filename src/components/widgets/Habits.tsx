import { useState } from 'react';
import { Check, Flame, Plus, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { today, uid } from '@/lib/defaults';
import { WIDGETS } from '@/lib/widgets';
import { WHead } from '@/components/ui/kit';
import type { Habit } from '@/lib/types';
import type { WidgetProps } from './registry';

function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function streakFor(days: string[], now: string): number {
  const set = new Set(days);
  let cur = set.has(now) ? now : shiftDay(now, -1);
  let count = 0;
  while (set.has(cur)) {
    count++;
    cur = shiftDay(cur, -1);
  }
  return count;
}

const STARTERS = ['Deep work', 'Drink water', 'Read 20m'];
const EMPTY: Habit[] = [];

export default function Habits(_props: WidgetProps) {
  const habits = useApp((s) => s.habits) ?? EMPTY;
  const set = useApp((s) => s.set);
  const [draft, setDraft] = useState('');
  const now = today();
  const doneCount = habits.filter((h) => h.days.includes(now)).length;

  const setHabits = (next: Habit[]) => set({ habits: next });

  const add = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setHabits([...habits, { id: uid(), name: clean, days: [] }]);
    setDraft('');
  };

  const toggle = (id: string) => {
    setHabits(
      habits.map((h) => {
        if (h.id !== id) return h;
        const has = h.days.includes(now);
        const days = has ? h.days.filter((d) => d !== now) : [...h.days.slice(-89), now];
        return { ...h, days };
      }),
    );
  };

  const remove = (id: string) => setHabits(habits.filter((h) => h.id !== id));

  return (
    <div className="flex h-full flex-col gap-2">
      <WHead Icon={WIDGETS.habits.Icon} tint={WIDGETS.habits.tint} title="Habits">
        {habits.length > 0 && (
          <span className="text-[12px] font-medium tabular-nums t3">
            {doneCount}/{habits.length} today
          </span>
        )}
      </WHead>

      <div className="flex min-h-0 flex-1 flex-col gap-1.5 w-scroll pr-0.5">
        {habits.length === 0 ? (
          <div className="flex flex-1 flex-col justify-center gap-2 py-1">
            <p className="text-[12px] t3">Track daily habits & build streaks.</p>
            <div className="flex flex-wrap gap-1.5">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => add(s)}
                  className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium t2 hover:bg-white/20 transition-colors"
                >
                  + {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          habits.map((h) => {
            const done = h.days.includes(now);
            const streak = streakFor(h.days, now);
            return (
              <div
                key={h.id}
                className="group flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/5 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => toggle(h.id)}
                  aria-label={`Mark ${h.name} ${done ? 'not done' : 'done'}`}
                  aria-pressed={done}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                  style={
                    done
                      ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }
                      : { borderColor: 'rgba(255,255,255,0.28)' }
                  }
                >
                  {done && <Check size={12} strokeWidth={3} />}
                </button>
                <span className={`min-w-0 flex-1 truncate text-[13px] ${done ? 't2' : 't1'}`}>{h.name}</span>
                {streak > 0 && (
                  <span
                    className="flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                    style={{ background: 'rgba(255, 159, 10, 0.16)', color: '#ff9f0a' }}
                    title={`${streak}-day streak`}
                  >
                    <Flame size={11} strokeWidth={2.4} />
                    {streak}d
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => remove(h.id)}
                  aria-label={`Remove ${h.name}`}
                  className="opacity-0 group-hover:opacity-100 t3 hover:t1 transition-opacity"
                >
                  <X size={13} strokeWidth={2.4} />
                </button>
              </div>
            );
          })
        )}
      </div>

      <form
        className="flex items-center gap-1.5 rounded-xl bg-white/8 px-2.5 py-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          add(draft);
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a habit…"
          className="min-w-0 flex-1 bg-transparent text-[12px] t1 placeholder:t3 outline-none"
        />
        <button
          type="submit"
          aria-label="Add habit"
          className="flex h-5 w-5 items-center justify-center rounded-lg t2 hover:bg-white/15 hover:t1 transition-colors"
        >
          <Plus size={14} strokeWidth={2.4} />
        </button>
      </form>
    </div>
  );
}
