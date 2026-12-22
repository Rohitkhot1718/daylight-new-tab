import { useMemo } from 'react';
import { Hourglass, Plus } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { useNow } from '@/lib/hooks';
import { WIDGETS } from '@/lib/widgets';
import { fmtTime, isoOf, nextStart, timeLeft } from '@/lib/events';
import { Empty, WHead } from '@/components/ui/kit';
import type { CalEvent } from '@/lib/types';
import type { WidgetProps } from './registry';

const NONE: CalEvent[] = [];

/** How long until the dates that matter. Anything with "Show in Countdown" on appears here. */
export default function Countdown({ w, h }: WidgetProps) {
  const now = useNow('minute');
  const events = useApp((s) => s.events) ?? NONE;
  const hour12 = useApp((s) => s.settings.hour12);
  const editEvent = useUI((s) => s.editEvent);
  const meta = WIDGETS.countdown;

  const list = useMemo(
    () =>
      events
        .filter((e) => e.countdown)
        .map((ev) => {
          const at = nextStart(ev, now.getTime());
          return { ev, at, left: timeLeft(ev, at, now) };
        })
        .filter((x) => !x.left.over)
        .sort((a, b) => a.at - b.at),
    // Recomputed each minute with `now`.
    [events, now],
  );

  const add = () => editEvent({ countdown: true, date: isoOf(new Date(Date.now() + 7 * 864e5)) });
  const hero = list[0];
  const showHero = !!hero && h >= 120;
  const rowH = 34;
  const room = Math.max(0, h - 76 - (showHero ? (h >= 190 ? 108 : 84) : 0));
  const rest = list.slice(showHero ? 1 : 0, (showHero ? 1 : 0) + Math.max(showHero ? 0 : 1, Math.floor(room / rowH)));
  const heroSize = w < 210 ? 30 : w < 300 ? 38 : 46;

  return (
    <>
      <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name}>
        <button className="ctl ghost size-7" aria-label="Add a countdown" title="Add a countdown" onClick={add}>
          <Plus size={15} />
        </button>
      </WHead>
      {!list.length ? (
        <Empty icon={<Hourglass size={26} />} title="Nothing to count down to" hint={h > 170 ? 'Add a date, or switch on “Show in Countdown” for any calendar event.' : undefined}>
          <button className="pill solid !h-8" onClick={add}>
            <Plus size={14} /> Add
          </button>
        </Empty>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          {showHero && (
            <button className="cd-hero" onClick={() => editEvent({ id: hero.ev.id })} title="Edit">
              <span className="cd-big tabular" style={{ fontSize: heroSize, color: hero.left.soon ? 'var(--orange, #ff9f0a)' : undefined }}>
                {hero.left.text}
              </span>
              <span className="cd-title truncate">{hero.ev.title}</span>
              <span className="cd-date t3 truncate">
                {new Date(hero.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
                {hero.ev.time ? ` · ${fmtTime(hero.ev.time, hour12)}` : ''}
              </span>
            </button>
          )}
          <div className="flex-1 min-h-0 overflow-hidden">
            {rest.map(({ ev, left }) => (
              <button key={ev.id} className="cd-row" onClick={() => editEvent({ id: ev.id })}>
                <span className="truncate flex-1 text-left">{ev.title}</span>
                <span className="tabular font-semibold shrink-0" style={{ color: left.soon ? 'var(--orange, #ff9f0a)' : undefined }}>
                  {left.text}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
