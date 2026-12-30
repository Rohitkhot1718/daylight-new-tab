import { Fragment, useEffect, useRef, useState } from 'react';
import { CalendarClock, Plus, RefreshCw, Settings2, Video, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { today, uid } from '@/lib/defaults';
import { endOf, fmtTime } from '@/lib/events';
import { joinMeeting } from '@/lib/alarms';
import { refreshCalendars, useCalendars, useMeetings } from '@/lib/calendars';
import { WIDGETS } from '@/lib/widgets';
import { WHead } from '@/components/ui/kit';
import type { Meeting } from '@/lib/types';
import type { WidgetProps } from './registry';

const EMPTY: Meeting[] = [];

function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

/** "Tomorrow · Wed, Dec 30" */
function dayLabel(iso: string, todayIso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  if (iso === todayIso) return `Today · ${date}`;
  return iso === shiftDay(todayIso, 1) ? `Tomorrow · ${date}` : date;
}

function toMins(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default function Meetings(_props: WidgetProps) {
  const manual = useApp((s) => s.meetings) ?? EMPTY;
  const icsUrl = useApp((s) => s.icsUrl ?? '');
  const synced = useMeetings();
  const { busy, google } = useCalendars();
  const linked = !!icsUrl || !!google.email;
  const hour12 = useApp((s) => s.settings.hour12);
  const set = useApp((s) => s.set);
  const openPanel = useUI((s) => s.openPanel);
  const showToast = useUI((s) => s.showToast);

  const day = today();
  const endDay = shiftDay(day, 7);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(day);
  const [time, setTime] = useState('10:00');
  const [link, setLink] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);
  const [nowMins, setNowMins] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const id = setInterval(() => {
      const d = new Date();
      setNowMins(d.getHours() * 60 + d.getMinutes());
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  const addManual = () => {
    const t = title.trim();
    if (!t) {
      titleRef.current?.focus();
      showToast('Enter a meeting title');
      return;
    }
    let cleanUrl: string | undefined;
    if (link.trim()) {
      const raw = link.trim();
      cleanUrl = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    }
    const next: Meeting = { id: uid(), title: t, date: date || day, time: time || '09:00', url: cleanUrl };
    set({ meetings: [...manual.filter((m) => m.date >= day), next] });
    setTitle('');
    setDate(day);
    setLink('');
    setAdding(false);
  };

  const removeManual = (id: string) => set({ meetings: manual.filter((m) => m.id !== id) });

  const upcomingManual = manual.filter((m) => m.date >= day).map((m) => ({ ...m, isManual: true as const }));
  // One that began earlier and is still going shows as today.
  const upcomingSynced = synced
    .filter((m) => (m.until ?? m.date) >= day && m.date <= endDay)
    .map((m) => ({ ...m, date: m.date < day ? day : m.date, isManual: false as const }));
  const all = [...upcomingManual, ...upcomingSynced].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));

  return (
    <div className="flex h-full flex-col gap-2">
      <WHead Icon={WIDGETS.meetings.Icon} tint={WIDGETS.meetings.tint} title="Meetings">
          {linked && (
            <button
              type="button"
              onClick={() => void refreshCalendars()}
              title="Refresh calendars"
              aria-label="Refresh calendars"
              className="flex h-6 w-6 items-center justify-center rounded-lg t3 hover:bg-white/10 hover:t1 transition-colors"
            >
              <RefreshCw size={12} className={busy ? 'animate-spin' : ''} />
            </button>
          )}
          <button
            type="button"
            onClick={() => openPanel('calendars')}
            title="Calendar settings"
            aria-label="Calendar settings"
            className="flex h-6 w-6 items-center justify-center rounded-lg t3 hover:bg-white/10 hover:t1 transition-colors"
          >
            <Settings2 size={13} />
          </button>
          <button
            type="button"
            onClick={() => setAdding(!adding)}
            title="Add meeting"
            aria-label="Add meeting"
            className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors ${adding ? 't1 bg-white/15' : 't2 hover:bg-white/10 hover:t1'}`}
          >
            <Plus size={14} strokeWidth={2.4} />
          </button>
      </WHead>

      {google.signInAt > 0 && (
        <button type="button" onClick={() => openPanel('calendars')} className="rounded-xl bg-white/8 px-2.5 py-1.5 text-left text-[12px] t1 hover:bg-white/15 transition-colors">
          Google Calendar is paused. <b>Reconnect</b>
        </button>
      )}

      {adding && (
        <form
          className="flex flex-col gap-1.5 rounded-xl p-2"
          style={{ background: 'var(--well)' }}
          onSubmit={(e) => {
            e.preventDefault();
            addManual();
          }}
        >
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Meeting title…"
            autoFocus
            className="w-full min-w-0 bg-transparent text-[12.5px] t1 placeholder:t3 outline-none"
          />
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-w-0 flex-1 rounded-lg px-1.5 py-1 text-[11px] t1 outline-none"
              style={{ background: 'var(--ctl)' }}
            />
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="min-w-0 flex-1 rounded-lg px-1.5 py-1 text-[11px] t1 outline-none"
              style={{ background: 'var(--ctl)' }}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="Meet / Zoom link (optional)"
              className="min-w-0 flex-1 bg-transparent text-[11px] t2 placeholder:t3 outline-none"
            />
            <button type="button" onClick={() => setAdding(false)} className="rounded-lg px-2 py-1 text-[11px] t2 hover:bg-white/10">
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white"
              style={{ background: 'var(--accent)' }}
            >
              Add
            </button>
          </div>
        </form>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-0.5 w-scroll pr-0.5">
        {all.length === 0 ? (
          <div className="flex flex-1 flex-col items-start justify-center gap-2 py-1">
            <div className="flex items-center gap-1.5 text-[12.5px] t2">
              <CalendarClock size={15} className="t3" />
              <span>No upcoming meetings in the next 7 days.</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium t2 hover:bg-white/20 transition-colors"
              >
                + Add meeting
              </button>
              {!linked && (
                <button
                  type="button"
                  onClick={() => openPanel('calendars')}
                  className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium t2 hover:bg-white/20 transition-colors"
                >
                  Connect a calendar
                </button>
              )}
            </div>
          </div>
        ) : (
          all.map((m, i) => {
            const isToday = m.date === day;
            const diff = isToday && m.time ? toMins(m.time) - nowMins : 9999; // all-day: never “now” or past
            const over = isToday && !!m.time && toMins(endOf(m)) <= nowMins;
            const live = isToday && diff <= 0 && !over;
            const soon = isToday && diff > 0 && diff <= 60;
            return (
              <Fragment key={m.id}>
                {m.date !== all[i - 1]?.date && <h4 className={`px-2 text-[11px] font-semibold t2 ${i ? 'mt-1.5' : ''}`}>{dayLabel(m.date, day)}</h4>}
                <div
                  className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/5 transition-colors ${over ? 'opacity-50' : ''}`}
                >
                  <span className="w-[58px] shrink-0 whitespace-nowrap text-[11px] font-semibold tabular-nums t2 leading-tight">
                    {fmtTime(m.time, hour12)}
                  </span>
                  <span title={m.title} className="min-w-0 flex-1 truncate text-[13px] t1">{m.title}</span>
                  {live && (
                    <span className="rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold" style={{ background: 'rgba(48, 209, 88, 0.2)', color: '#30d158' }}>
                      Now
                    </span>
                  )}
                  {soon && (
                    <span className="rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums" style={{ background: 'rgba(255, 159, 10, 0.18)', color: '#ff9f0a' }}>
                      In {diff}m
                    </span>
                  )}
                  {m.url && (
                    <a
                      href={m.url}
                    onClick={() => joinMeeting(m)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Video size={11} />
                      Join
                    </a>
                  )}
                  {m.isManual && (
                    <button
                      type="button"
                      onClick={() => removeManual(m.id)}
                      aria-label={`Remove ${m.title}`}
                      className="opacity-0 group-hover:opacity-100 t3 hover:t1 transition-opacity"
                    >
                      <X size={13} strokeWidth={2.4} />
                    </button>
                  )}
                </div>
              </Fragment>
            );
          })
        )}
      </div>
    </div>
  );
}
