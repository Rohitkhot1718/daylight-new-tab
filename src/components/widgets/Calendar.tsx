import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ChevronLeft, ChevronRight, Hourglass, Plus, Repeat, TriangleAlert, Video } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { useNow } from '@/lib/hooks';
import { endOf, eventsOn, fmtTime, isoOf, meetsOn, pad, parseIso } from '@/lib/events';
import { useCalendars, useMeetings } from '@/lib/calendars';
import { joinMeeting } from '@/lib/alarms';
import type { CalEvent, Meeting } from '@/lib/types';
import type { WidgetProps } from './registry';

/** Monday = 1 … Sunday = 7, from the browser's locale. */
function firstDayOfWeek(): number {
  try {
    const loc = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    return (loc.getWeekInfo?.() ?? loc.weekInfo)?.firstDay ?? 7;
  } catch {
    return 7;
  }
}

const NO_MEETINGS: Meeting[] = [];
const NO_EVENTS: CalEvent[] = [];

interface Item {
  key: string;
  title: string;
  time: string;
  ev?: CalEvent;
  meeting?: Meeting;
}

/** Month view, or one week when small. */
export default function Calendar({ w, h }: WidgetProps) {
  const now = useNow('minute');
  const hour12 = useApp((s) => s.settings.hour12);
  const events = useApp((s) => s.events) ?? NO_EVENTS;
  const manual = useApp((s) => s.meetings) ?? NO_MEETINGS;
  const synced = useMeetings();
  const paused = useCalendars().google.signInAt > 0;
  const editEvent = useUI((s) => s.editEvent);
  const openPanel = useUI((s) => s.openPanel);

  const todayIso = isoOf(now);
  const [view, setView] = useState(() => ({ y: now.getFullYear(), m: now.getMonth() }));
  const [sel, setSel] = useState(todayIso);
  /** A day in the week on show (small size). */
  const [inWeek, setInWeek] = useState(todayIso);
  // Past midnight in an open tab: if today was picked, the new today is.
  const lastToday = useRef(todayIso);
  useEffect(() => {
    const was = lastToday.current;
    lastToday.current = todayIso;
    setSel((s) => (s === was ? todayIso : s));
    setInWeek((s) => (s === was ? todayIso : s));
  }, [todayIso]);

  const first = firstDayOfWeek() % 7; // 0 = Sunday
  const { y, m } = view;
  const lead = (new Date(y, m, 1).getDay() - first + 7) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const names = Array.from({ length: 7 }, (_, i) => new Date(2026, 1, 1 + ((first + i) % 7)).toLocaleDateString(undefined, { weekday: 'narrow' }));
  const weekend = (col: number) => [0, 6].includes((first + col) % 7);
  const showGrid = h > 260 && w > 200;
  const rows = cells.length / 7;
  // Room left for the day's list under the grid.
  const agendaH = h > 340 ? 112 : h > 270 ? 70 : 44;
  const fs = Math.max(10, Math.min(14, (w - 40) / 16, (h - 90 - agendaH) / ((rows + 1) * 1.9)));

  const itemsOn = (iso: string): Item[] => {
    const own: Item[] = eventsOn(events, iso).map((ev) => ({ key: ev.id, title: ev.title, time: ev.time, ev }));
    const calls: Item[] = [...manual, ...synced]
      .filter((x) => meetsOn(x, iso))
      .map((x) => ({ key: `m${x.id}`, title: x.title, time: x.time, meeting: x }));
    return [...own, ...calls].sort((a, b) => a.time.localeCompare(b.time));
  };

  const month = (d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const hasItems = useMemo(() => {
    const set = new Set<number>();
    for (let d = 1; d <= days; d++) if (itemsOn(month(d)).length) set.add(d);
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, manual, synced, y, m]);

  const step = (by: number) => {
    const d = new Date(y, m + by, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };
  const goTo = (iso: string) => {
    const d = parseIso(iso);
    setSel(iso);
    setInWeek(iso);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  // Small size: one week. The arrows only move it; a day is picked by clicking it.
  const showWeek = !showGrid && h > 175;
  const weekOf = (iso: string): string[] => {
    const d = parseIso(iso);
    const back = (d.getDay() - first + 7) % 7;
    return Array.from({ length: 7 }, (_, i) => isoOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back + i)));
  };
  const week = weekOf(inWeek);
  const picked = week.includes(sel);
  const stepWeek = (by: number) => {
    const d = parseIso(inWeek);
    setInWeek(isoOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + by * 7)));
    setSel(todayIso);
  };
  const dayFs = Math.max(11, Math.min(14, (w - 40) / 16));
  const selItems = itemsOn(sel);
  const selDate = new Date(`${sel}T00:00`);
  const selLabel = sel === todayIso ? 'Today' : selDate.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const nowHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  /** `on`: the day, when the list covers a whole week. */
  const row = (it: Item, on?: string) => {
    const past = !on && sel === todayIso && !!it.time && (it.meeting ? endOf(it.meeting) <= nowHM : it.time < nowHM);
    const body = (
      <>
        {on && <span className="cal-time !min-w-[28px]">{parseIso(on).toLocaleDateString(undefined, { weekday: 'short' })}</span>}
        <span className="cal-time tabular">{fmtTime(it.time, hour12).replace(' ', '\u202f')}</span>
        <span className="truncate flex-1 text-left">{it.title}</span>
        {it.ev && it.ev.remind >= 0 && <Bell size={11} className="t3 shrink-0" />}
        {it.ev && it.ev.countdown && <Hourglass size={11} className="t3 shrink-0" />}
        {it.ev && it.ev.repeat !== 'none' && <Repeat size={11} className="t3 shrink-0" />}
        {it.meeting?.url && (
          <a className="cal-join" href={it.meeting.url} target="_blank" rel="noreferrer" onClick={() => joinMeeting(it.meeting!)} aria-label={`Join ${it.title}`}>
            <Video size={11} /> Join
          </a>
        )}
      </>
    );
    return it.ev ? (
      <button key={`${on}${it.key}`} className={`cal-row ${past ? 'past' : ''}`} onClick={() => editEvent({ id: it.ev!.id })}>
        {body}
      </button>
    ) : (
      <div key={`${on}${it.key}`} className={`cal-row static ${past ? 'past' : ''}`}>
        {body}
      </div>
    );
  };

  // Small size: the picked day's list, or the whole week's when no day in it is picked.
  const list = !showWeek ? itemsOn(todayIso).map((it) => row(it)) : picked ? selItems.map((it) => row(it)) : week.flatMap((iso) => itemsOn(iso).map((it) => row(it, iso)));

  const curMonth = y === now.getFullYear() && m === now.getMonth();

  return (
    <div className="cal h-full flex flex-col min-h-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[12px] font-bold uppercase tracking-wide" style={{ color: 'var(--red)' }}>
            {now.toLocaleDateString(undefined, { weekday: 'long' })}
          </div>
          {showGrid ? (
            <div className="flex items-center gap-0.5 -ml-1.5">
              <button className="ctl ghost size-6" aria-label="Previous month" onClick={() => step(-1)}>
                <ChevronLeft size={14} />
              </button>
              <button
                className="text-[14.5px] font-semibold bg-transparent border-0 p-0 px-0.5 text-inherit cursor-pointer whitespace-nowrap"
                title={curMonth ? '' : 'Back to this month'}
                onClick={() => {
                  setView({ y: now.getFullYear(), m: now.getMonth() });
                  setSel(todayIso);
                }}
              >
                {new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </button>
              <button className="ctl ghost size-6" aria-label="Next month" onClick={() => step(1)}>
                <ChevronRight size={14} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-0.5">
              <button
                className="text-[15px] font-semibold bg-transparent border-0 p-0 text-inherit cursor-pointer whitespace-nowrap"
                title={week.includes(todayIso) ? '' : 'Back to this week'}
                onClick={() => goTo(todayIso)}
              >
                {(picked ? selDate : parseIso(week[3])).toLocaleDateString(undefined, { month: w > 260 ? 'long' : 'short', year: 'numeric' })}
              </button>
              {showWeek && (
                <span className="cal-nav">
                  <button className="ctl ghost size-6" aria-label="Previous week" title="Previous week" onClick={() => stepWeek(-1)}>
                    <ChevronLeft size={14} />
                  </button>
                  <button className="ctl ghost size-6" aria-label="Next week" title="Next week" onClick={() => stepWeek(1)}>
                    <ChevronRight size={14} />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {paused && (
            <button className="ctl ghost size-7" aria-label="Reconnect Google Calendar" title="Google Calendar is paused. Click to reconnect" onClick={() => openPanel('calendars')}>
              <TriangleAlert size={15} color="#ff9f0a" />
            </button>
          )}
          <div className="text-[44px] font-[300] leading-none tracking-[-0.04em] tabular">{now.getDate()}</div>
        </div>
      </div>

      {showGrid ? (
        <>
          <div className="flex-1 min-h-0 grid grid-cols-7 text-center tabular font-semibold mt-1.5" style={{ fontSize: fs, gridAutoRows: '1fr', alignItems: 'center' }}>
            {names.map((n, i) => (
              <div key={`h${i}`} className="t3 text-[0.85em]">
                {n}
              </div>
            ))}
            {cells.map((d, i) => {
              const iso = d ? month(d) : '';
              const isToday = iso === todayIso;
              const picked = iso === sel;
              return (
                <div key={i} className="grid place-items-center">
                  {d && (
                    <button
                      className="cal-day grid place-items-center rounded-full relative"
                      aria-label={`${d} ${new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long' })}${hasItems.has(d) ? ', has events' : ''}`}
                      aria-pressed={picked}
                      onClick={() => setSel(iso)}
                      onDoubleClick={() => editEvent({ date: iso })}
                      style={{
                        width: fs * 2,
                        height: fs * 2,
                        background: isToday ? 'var(--red)' : undefined,
                        boxShadow: isToday ? '0 0 16px rgba(255,69,58,.55)' : picked ? 'inset 0 0 0 1.5px rgba(255,255,255,.7)' : undefined,
                        color: isToday ? '#fff' : weekend(i % 7) ? 'var(--t3)' : undefined,
                      }}
                    >
                      {d}
                      {hasItems.has(d) && <i className="cal-dot" style={{ background: isToday ? '#fff' : 'var(--blue)' }} />}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="cal-agenda" style={{ height: agendaH }}>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11.5px] font-bold uppercase tracking-wide t3">{selLabel}</span>
              <button className="ctl ghost size-6 ml-auto" aria-label={`Add event on ${selLabel}`} title="Add event" onClick={() => editEvent({ date: sel })}>
                <Plus size={14} />
              </button>
            </div>
            <div className="flex-1 min-h-0 w-scroll pr-0.5">
              {selItems.length ? selItems.map((it) => row(it)) : <div className="t3 text-[12.5px]">Nothing planned.</div>}
            </div>
          </div>
        </>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col mt-2">
          {showWeek && (
            <div className="grid grid-cols-7 text-center tabular font-semibold mb-1.5 -mx-1.5" style={{ fontSize: dayFs }}>
              {week.map((iso, i) => {
                const d = parseIso(iso);
                const isToday = iso === todayIso;
                const has = itemsOn(iso).length > 0;
                return (
                  <div key={i} className="grid place-items-center">
                    <span className="t3 text-[0.8em] leading-tight">{names[i]}</span>
                    <button
                      className="cal-day grid place-items-center rounded-full relative"
                      aria-label={`${d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${has ? ', has events' : ''}`}
                      aria-pressed={iso === sel}
                      onClick={() => goTo(iso)}
                      onDoubleClick={() => editEvent({ date: iso })}
                      style={{
                        width: dayFs * 2,
                        height: dayFs * 2,
                        background: isToday ? 'var(--red)' : undefined,
                        boxShadow: iso === sel && !isToday ? 'inset 0 0 0 1.5px rgba(255,255,255,.7)' : undefined,
                        color: isToday ? '#fff' : weekend(i) ? 'var(--t3)' : undefined,
                      }}
                    >
                      {d.getDate()}
                      {has && <i className="cal-dot" style={{ background: isToday ? '#fff' : 'var(--blue)' }} />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar -mx-1.5 px-1.5">
            {list.length ? list : <div className="t3 text-[12.5px]">{!showWeek || (picked && sel === todayIso) ? 'Nothing today.' : picked ? `Nothing on ${selLabel}.` : 'Nothing this week.'}</div>}
          </div>
          <button className="pill glass-pill !h-7 !text-[12px] mt-1.5 self-start" onClick={() => editEvent({ date: !showWeek ? todayIso : picked ? sel : week[0] })}>
            <Plus size={13} /> Add
          </button>
        </div>
      )}
    </div>
  );
}
