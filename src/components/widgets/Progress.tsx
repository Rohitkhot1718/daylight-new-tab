import { useApp } from '@/lib/store';
import { today } from '@/lib/defaults';
import { WIDGETS } from '@/lib/widgets';
import { WHead } from '@/components/ui/kit';
import type { WidgetProps } from './registry';

/** Daily Progress Ring: tasks completed + focus minutes today as dual glowing rings. */
export default function Progress({ w, h }: WidgetProps) {
  const todos = useApp((s) => s.todos);
  const timer = useApp((s) => s.timer);
  const ts = useApp((s) => s.settings.timer);
  const meta = WIDGETS.progress;

  // Today's tasks: what you finished today, out of that plus what's still open.
  const doneCount = todos.filter((t) => t.done && t.doneOn === today()).length;
  const totalTasks = doneCount + todos.filter((t) => !t.done).length;
  const taskRatio = totalTasks > 0 ? doneCount / totalTasks : 0;

  const focusGoal = Math.max(30, ts.work * ts.longEvery);
  const focusMin = timer.day === today() ? timer.focusMinutes : 0;
  const focusRatio = Math.min(1, focusMin / focusGoal);

  const ringSize = Math.max(68, Math.min(w - 36, h - 78, 128));
  const rOuter = 42;
  const rInner = 31;
  const cOuter = 2 * Math.PI * rOuter;
  const cInner = 2 * Math.PI * rInner;
  const wide = w >= 280;

  return (
    <div className="h-full flex flex-col">
      <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name} />
      <div className={`flex-1 min-h-0 flex ${wide ? 'flex-row items-center gap-4' : 'flex-col items-center justify-center gap-2'}`}>
        <div className="relative shrink-0" style={{ width: ringSize, height: ringSize }}>
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={rOuter} fill="none" stroke="rgba(255,255,255,.10)" strokeWidth="7" />
            <circle
              cx="50"
              cy="50"
              r={rOuter}
              fill="none"
              stroke="var(--blue)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={cOuter}
              strokeDashoffset={cOuter * (1 - taskRatio)}
              style={{ transition: 'stroke-dashoffset .7s var(--ease)' }}
            />
            <circle cx="50" cy="50" r={rInner} fill="none" stroke="rgba(255,255,255,.10)" strokeWidth="7" />
            <circle
              cx="50"
              cy="50"
              r={rInner}
              fill="none"
              stroke="var(--orange)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={cInner}
              strokeDashoffset={cInner * (1 - focusRatio)}
              style={{ transition: 'stroke-dashoffset .7s var(--ease)' }}
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <span className="tabular font-semibold leading-none" style={{ fontSize: ringSize * 0.2 }}>
              {Math.round(((taskRatio + focusRatio) / 2) * 100)}%
            </span>
          </div>
        </div>
        <div className={`flex flex-col gap-1.5 min-w-0 ${wide ? 'flex-1' : 'items-center text-center'}`}>
          <div className="flex items-center gap-2 text-[12.5px]">
            <span className="size-2 rounded-full shrink-0" style={{ background: 'var(--blue)' }} />
            <span className="t2 truncate">Tasks</span>
            <span className="font-semibold tabular ml-auto">
              {doneCount}/{totalTasks}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[12.5px]">
            <span className="size-2 rounded-full shrink-0" style={{ background: 'var(--orange)' }} />
            <span className="t2 truncate">Focus</span>
            <span className="font-semibold tabular ml-auto">
              {focusMin}/{focusGoal}m
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
