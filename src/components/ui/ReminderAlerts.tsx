import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BellRing, Check, Video, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { useMeetings } from '@/lib/calendars';
import { useNow } from '@/lib/hooks';
import { markJoined, readJoined } from '@/lib/alarms';
import { dueReminders, fmtTime, meetingReminders, startedText, type Due } from '@/lib/events';

/** Reminder cards shown while a tab is open. */
const KEY = 'remind:ui';
const CATCH_UP = 30 * 60_000;
const SNOOZE = 10 * 60_000;

interface Seen {
  done: string[];
  snooze: Record<string, number>;
}

function load(): Seen {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as Seen | null;
    return { done: Array.isArray(s?.done) ? s!.done.slice(-200) : [], snooze: s?.snooze && typeof s.snooze === 'object' ? s.snooze : {} };
  } catch {
    return { done: [], snooze: {} };
  }
}
const save = (s: Seen) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full: it will just ring again */
  }
};
const keyOf = (d: Due) => `${d.ev.id}:${d.startMs}:${d.phase}`;

export function ReminderAlerts() {
  const own = useApp((s) => s.events);
  const manual = useApp((s) => s.meetings);
  const minutes = useApp((s) => s.settings.meetingRemind);
  const synced = useMeetings();
  const now = useNow('minute');
  const day = now.toDateString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const events = useMemo(() => [...own, ...meetingReminders([...(manual ?? []), ...synced], minutes)], [own, manual, synced, minutes, day]);
  const hour12 = useApp((s) => s.settings.hour12);
  const [open, setOpen] = useState<Due[]>([]);

  useEffect(() => {
    let off = false;
    const tick = async () => {
      const joined = await readJoined().catch((): string[] => []);
      if (off) return;
      const now = Date.now();
      const seen = load();
      const due = dueReminders(events, now - CATCH_UP, now).filter((d) => !joined.includes(`${d.ev.id}:${d.startMs}`) && !seen.done.includes(keyOf(d)) && !(seen.snooze[keyOf(d)] > now));
      // A snoozed one that is ready again.
      for (const [k, at] of Object.entries(seen.snooze)) {
        if (at > now) continue;
        const [id, start, phase] = k.split(':');
        const ev = events.find((e) => e.id === id);
        if (ev && !seen.done.includes(k)) due.push({ ev, startMs: Number(start), remindAt: at, phase: phase === 'start' ? 'start' : 'before' });
      }
      // "start" replaces "before" for the same event.
      const uniq = due.filter((d, i) => due.findIndex((o) => keyOf(o) === keyOf(d)) === i);
      const keep = uniq.filter((d) => d.phase === 'start' || !uniq.some((o) => o.phase === 'start' && o.ev.id === d.ev.id && o.startMs === d.startMs));
      setOpen((cur) => {
        const next = keep.slice(-3);
        return cur.length === next.length && cur.every((c, i) => keyOf(c) === keyOf(next[i])) ? cur : next;
      });
    };
    void tick();
    const t = setInterval(() => void tick(), 15_000);
    return () => {
      off = true;
      clearInterval(t);
    };
  }, [events]);

  const done = (d: Due) => {
    const seen = load();
    seen.done.push(keyOf(d));
    delete seen.snooze[keyOf(d)];
    save(seen);
    setOpen((o) => o.filter((x) => keyOf(x) !== keyOf(d)));
  };
  const snooze = (d: Due) => {
    const seen = load();
    const at = Date.now() + SNOOZE;
    seen.snooze[keyOf(d)] = at;
    save(seen);
    useUI.getState().showToast(`Snoozed · rings again at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12 })}`);
    setOpen((o) => o.filter((x) => keyOf(x) !== keyOf(d)));
  };

  if (!open.length) return null;
  return createPortal(
    <div className="rem-stack" role="alert">
      {open.map((d) => (
        <div key={keyOf(d)} className="rem-card glass">
          <span className="rem-ico">
            <BellRing size={17} />
          </span>
          <div className="rem-body">
            <b>{d.ev.title}</b>
            <span>
              {d.phase === 'start' && d.ev.meeting ? startedText(d.ev.time, d.startMs, now.getTime(), hour12) : d.phase === 'start' && d.ev.time ? `Time’s up · ${fmtTime(d.ev.time, hour12)}` : d.ev.time ? `${d.ev.meeting && d.startMs <= now.getTime() ? 'Started' : 'Starts'} at ${fmtTime(d.ev.time, hour12)}` : 'Today'}
            </span>
            <div className="rem-actions">
              {d.ev.meeting?.url && (
                <a href={d.ev.meeting.url} target="_blank" rel="noreferrer" onClick={() => (void markJoined(d.ev.id, d.startMs), done(d))}>
                  <Video size={13} /> Join
                </a>
              )}
              <button type="button" className="rem-done" onClick={() => done(d)}>
                <Check size={13} /> Done
              </button>
              <button type="button" onClick={() => snooze(d)}>
                {d.ev.meeting?.url ? 'Snooze' : 'Snooze 10 min'}
              </button>
            </div>
          </div>
          <button type="button" className="rem-x" aria-label="Dismiss" onClick={() => done(d)}>
            <X size={14} />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}
