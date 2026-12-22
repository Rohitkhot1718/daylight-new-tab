import { today } from './defaults';
import type { TimerPhase, TimerSettings, TimerState } from './types';

/** Pomodoro logic. The end time is stored, so tabs stay in sync. */

export const PHASE_LABEL: Record<TimerPhase, string> = { work: 'Focus', short: 'Short break', long: 'Long break' };

export const durationOf = (phase: TimerPhase, s: TimerSettings) =>
  (phase === 'work' ? s.work : phase === 'short' ? s.short : s.long) * 60_000;

export const remainingOf = (t: TimerState, now: number) =>
  t.running && t.endsAt ? Math.max(0, t.endsAt - now) : t.remaining;

export const start = (t: TimerState, now: number): TimerState =>
  t.running ? t : { ...t, running: true, endsAt: now + t.remaining };

export const pause = (t: TimerState, now: number): TimerState =>
  t.running ? { ...t, running: false, endsAt: null, remaining: remainingOf(t, now) } : t;

export const reset = (t: TimerState, s: TimerSettings): TimerState => ({
  ...t,
  running: false,
  endsAt: null,
  remaining: durationOf(t.phase, s),
});

export const setPhase = (t: TimerState, phase: TimerPhase, s: TimerSettings): TimerState => ({
  ...t,
  phase,
  running: false,
  endsAt: null,
  remaining: durationOf(phase, s),
});

/** `finished`: ran to zero, so it counts. */
export function advance(t: TimerState, s: TimerSettings, now: number, finished: boolean): TimerState {
  const day = today(new Date(now));
  let focusMinutes = t.day === day ? t.focusMinutes : 0;
  let completed = t.completed;
  let next: TimerPhase;

  if (t.phase === 'work') {
    if (finished) {
      focusMinutes += s.work;
      completed += 1;
    }
    next = finished && completed % Math.max(1, s.longEvery) === 0 ? 'long' : 'short';
  } else {
    if (t.phase === 'long') completed = 0;
    next = 'work';
  }

  const remaining = durationOf(next, s);
  const run = finished && s.autoStart;
  return {
    ...t,
    phase: next,
    completed,
    day,
    focusMinutes,
    running: run,
    endsAt: run ? now + remaining : null,
    remaining,
  };
}

/** Soft two-note chime, generated (no audio file to ship). */
export function chime() {
  try {
    const ctx = new AudioContext();
    const notes = [659.25, 880];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = ctx.currentTime + i * 0.22;
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.25, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.1);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 1.2);
    });
    setTimeout(() => ctx.close(), 1800);
  } catch {
    /* audio unavailable */
  }
}

export const fmt = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
