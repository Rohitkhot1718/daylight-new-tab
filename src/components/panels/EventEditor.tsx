import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Hourglass, Trash2 } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { uid } from '@/lib/defaults';
import { fmtTime, isoOf, REMINDERS, REPEATS, timeLeft, nextStart } from '@/lib/events';
import { Switch } from '@/components/ui/kit';
import type { CalEvent, Repeat } from '@/lib/types';

/** The next half hour, as HH:MM: a sensible start for a new event. */
function nextSlot(): string {
  const d = new Date(Date.now() + 30 * 60_000);
  d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Add or change a dated event: a reminder, a countdown, or both. */
export default function EventEditor() {
  const draft = useUI((s) => s.eventEditor)!;
  const close = () => useUI.getState().editEvent(null);
  const existing = useApp.getState().events.find((e) => e.id === draft.id);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [date, setDate] = useState(existing?.date ?? draft.date ?? isoOf(new Date()));
  const [allDay, setAllDay] = useState(existing ? !existing.time : !!draft.countdown);
  const [time, setTime] = useState(existing?.time || nextSlot());
  const [repeat, setRepeat] = useState<Repeat>(existing?.repeat ?? 'none');
  const [remind, setRemind] = useState(existing?.remind ?? (draft.countdown ? -1 : 15));
  const [countdown, setCountdown] = useState(existing?.countdown ?? draft.countdown ?? false);
  const titleRef = useRef<HTMLInputElement>(null);
  const hour12 = useApp((s) => s.settings.hour12);

  // What will be saved, in words, so a wrong time is obvious before you press Add.
  const summary = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
    const probe: CalEvent = { id: '', title: '', date, time: allDay || !time ? '' : time, repeat, remind: -1, countdown: false };
    const at = nextStart(probe, Date.now());
    const left = timeLeft(probe, at, new Date());
    const day = new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    const when = `${day} · ${probe.time ? fmtTime(probe.time, hour12) : 'all day'}`;
    if (left.over) return `${when} · that time has already passed`;
    return `${when} · ${['Today', 'Tomorrow', 'Now'].includes(left.text) ? left.text.toLowerCase() : `in ${left.text}`}`;
  }, [date, time, allDay, repeat, hour12]);

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const save = () => {
    const name = title.trim();
    if (!name) {
      titleRef.current?.focus();
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const ev: CalEvent = {
      id: existing?.id ?? uid(),
      title: name.slice(0, 120),
      date,
      time: allDay || !time ? '' : time,
      repeat,
      remind,
      countdown,
    };
    const { set } = useApp.getState();
    set((s) => ({ events: existing ? s.events.map((e) => (e.id === ev.id ? ev : e)) : [...s.events, ev].slice(0, 300) }));
    const bits: string[] = [];
    if (remind >= 0) bits.push('reminder set');
    if (countdown) bits.push(`counting down · ${timeLeft(ev, nextStart(ev, Date.now()), new Date()).text}`);
    useUI.getState().showToast(`${existing ? 'Saved' : 'Added'} “${ev.title}”${bits.length ? ' · ' + bits.join(' · ') : ''}`);
    close();
  };

  const remove = () => {
    if (!existing) return;
    const before = useApp.getState().events;
    useApp.getState().set((s) => ({ events: s.events.filter((e) => e.id !== existing.id) }));
    useUI.getState().showToast(`Removed “${existing.title}”`, { label: 'Undo', run: () => useApp.getState().set({ events: before }) });
    close();
  };

  return createPortal(
    <>
      <div className="scrim !z-[65]" onClick={close} />
      <section className="event-editor glass strong" role="dialog" aria-modal="true" aria-label={existing ? 'Edit event' : 'New event'}>
        <h2>{existing ? 'Edit event' : draft.countdown ? 'New countdown' : 'New event'}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input
            ref={titleRef}
            className="field"
            placeholder={draft.countdown ? 'What are you counting down to?' : 'Title, like “Dentist” or “Sprint review”'}
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="ee-pair">
            <input className="field" type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
            <input className="field" type="time" aria-label="Time" value={time} disabled={allDay} onChange={(e) => setTime(e.target.value)} />
          </div>
          <p className="ee-summary" aria-live="polite">
            {summary}
          </p>
          <label className="ee-line">
            All day
            <Switch
              checked={allDay}
              label="All day"
              onChange={(v) => {
                setAllDay(v);
                // An all-day event reminds at 9:00; "15 minutes before" makes no sense there.
                if (v && remind > 0 && remind < 1440) setRemind(0);
              }}
            />
          </label>
          <label className="ee-field">
            Repeat
            <select className="field" value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
              {REPEATS.map((r) => (
                <option key={r.v} value={r.v}>
                  {r.l}
                </option>
              ))}
            </select>
          </label>
          <label className="ee-field">
            <span className="inline-flex items-center gap-1.5">
              <Bell size={13} /> Remind me
            </span>
            <select className="field" value={remind} onChange={(e) => setRemind(Number(e.target.value))}>
              {REMINDERS.filter((r) => !allDay || r.v === -1 || r.v === 0 || r.v === 1440).map((r) => (
                <option key={r.v} value={r.v}>
                  {r.l === 'At the time' && allDay ? 'At 9:00 that day' : r.l}
                </option>
              ))}
            </select>
          </label>
          <label className="ee-line">
            <span className="inline-flex items-center gap-1.5">
              <Hourglass size={13} /> Show in Countdown
            </span>
            <Switch checked={countdown} onChange={setCountdown} label="Show in Countdown" />
          </label>
          <footer>
            {existing && (
              <button type="button" className="pill glass-pill danger" onClick={remove}>
                <Trash2 size={14} /> Delete
              </button>
            )}
            <span className="flex-1" />
            <button type="button" className="pill glass-pill" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="pill solid">
              {existing ? 'Save' : 'Add'}
            </button>
          </footer>
        </form>
      </section>
    </>,
    document.body,
  );
}
