import { useEffect, useRef, useState } from 'react';
import { Headphones, Pause, Play, RotateCcw, SkipForward, VolumeX } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useNow } from '@/lib/hooks';
import { today } from '@/lib/defaults';
import { chime } from '@/lib/chime';
import { advance, durationOf, fmt, pause, PHASE_LABEL, remainingOf, reset, start } from '@/lib/timer';
import { playSoundscape, SOUNDSCAPES, type SoundscapeId } from '@/lib/soundscape';
import { WIDGETS } from '@/lib/widgets';
import { WHead } from '@/components/ui/kit';
import type { WidgetProps } from './registry';

/** Pomodoro focus timer: a glowing ring, shared by every open tab. */
export default function Timer({ w, h }: WidgetProps) {
  const t = useApp((s) => s.timer);
  const ts = useApp((s) => s.settings.timer);
  const set = useApp((s) => s.set);
  const now = useNow('second').getTime();
  const rem = remainingOf(t, now);
  const total = durationOf(t.phase, ts);
  const progress = total ? Math.min(1, Math.max(0, rem / total)) : 1;
  const firedFor = useRef<number | null>(null);

  // Only a visible tab finishes it; otherwise background.ts does.
  useEffect(() => {
    if (!t.running || !t.endsAt || rem > 0 || document.hidden || firedFor.current === t.endsAt) return;
    firedFor.current = t.endsAt;
    if (ts.sound) chime();
    set((s) => ({ timer: advance(s.timer, s.settings.timer, Date.now(), true) }));
  }, [rem, t.running, t.endsAt, ts.sound, set]);

  const tabTitle = useApp((s) => s.settings.tabTitle);
  const [sound, setSound] = useState<SoundscapeId>('rain');
  const [soundMuted, setSoundMuted] = useState(false);

  // Only play focus music while the Focus timer is actively running (and not muted).
  useEffect(() => {
    const active = t.running && !soundMuted ? sound : 'off';
    playSoundscape(active);
  }, [t.running, sound, soundMuted]);

  useEffect(() => () => playSoundscape('off'), []);

  const pickSound = (id: SoundscapeId) => {
    if (sound === id && !soundMuted) {
      setSoundMuted(true);
    } else {
      setSound(id);
      setSoundMuted(false);
    }
  };

  useEffect(() => {
    const base = tabTitle.trim() || 'New Tab';
    document.title = t.running ? `${fmt(rem)} · ${PHASE_LABEL[t.phase]}` : base;
  }, [rem, t.running, t.phase, tabTitle]);
  useEffect(() => () => void (document.title = useApp.getState().settings.tabTitle.trim() || 'New Tab'), []);

  const toggle = () => set((s) => ({ timer: s.timer.running ? pause(s.timer, Date.now()) : start(s.timer, Date.now()) }));
  const color = t.phase === 'work' ? '#ff9f0a' : '#30d158';
  const size = Math.max(72, Math.min(w - 40, h - 150));
  const R = 44;
  const C = 2 * Math.PI * R;
  const focusToday = t.day === today() ? t.focusMinutes : 0;
  const tracks = SOUNDSCAPES.filter((x) => x.id !== 'off');

  return (
    <div className="h-full flex flex-col items-center">
      <div className="w-full">
        <WHead Icon={WIDGETS.timer.Icon} tint={color} title={PHASE_LABEL[t.phase]}>
          <span className="t3 text-[12px] font-medium truncate">{focusToday} min today</span>
        </WHead>
      </div>
      <div className="relative my-auto" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden style={{ filter: `drop-shadow(0 0 ${t.running ? 10 : 0}px ${color}88)`, transition: 'filter .6s' }}>
          <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="6" />
          <circle cx="50" cy="50" r={R} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} style={{ transition: 'stroke-dashoffset 1s linear' }} />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div className="text-center">
            <div className="tabular font-[300] leading-none tracking-[-0.03em]" style={{ fontSize: size * 0.24 }} role="timer" aria-live="off">
              {fmt(rem)}
            </div>
            {size > 120 && <div className="t3 text-[12px] mt-1">{t.phase === 'work' ? `Session ${Math.min(t.completed + 1, ts.longEvery)} of ${ts.longEvery}` : 'Breathe'}</div>}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button className="ctl ghost size-9" aria-label="Reset" onClick={() => set((s) => ({ timer: reset(s.timer, s.settings.timer) }))}>
          <RotateCcw size={15} strokeWidth={2.4} />
        </button>
        <button className="ctl size-11" style={{ background: `${color}33`, color }} aria-label={t.running ? 'Pause' : 'Start'} onClick={toggle}>
          {t.running ? <Pause size={18} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
        </button>
        <button className="ctl ghost size-9" aria-label="Skip to next" onClick={() => set((s) => ({ timer: advance(s.timer, s.settings.timer, Date.now(), false) }))}>
          <SkipForward size={15} fill="currentColor" strokeWidth={0} />
        </button>
      </div>
      <div className="w-full flex items-center justify-center gap-1 mt-2 pt-2 border-t border-white/[.08]">
        <Headphones size={12} className="t3 shrink-0 mr-0.5" />
        {tracks.map((tr) => {
          const selected = sound === tr.id;
          const active = selected && !soundMuted;
          return (
            <button
              key={tr.id}
              className="border-0 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors"
              style={{
                background: active ? `${color}30` : selected ? 'rgba(255,255,255,.10)' : 'transparent',
                color: active ? color : selected ? 'var(--t1)' : 'var(--t3)',
              }}
              title={t.running ? `Play ${tr.label}` : `Plays ${tr.label} when Focus starts`}
              aria-pressed={active}
              onClick={() => pickSound(tr.id)}
            >
              {tr.label}
            </button>
          );
        })}
        {sound !== 'off' && (
          <button
            className="border-0 rounded-full p-1 ml-0.5 transition-colors"
            style={{
              background: soundMuted ? 'rgba(255,255,255,.14)' : 'transparent',
              color: soundMuted ? 'var(--t1)' : 'var(--t3)',
            }}
            title={soundMuted ? 'Resume music' : 'Pause music'}
            aria-label={soundMuted ? 'Resume music' : 'Pause music'}
            onClick={() => setSoundMuted((m) => !m)}
          >
            {soundMuted ? <Play size={11} fill="currentColor" strokeWidth={0} /> : <VolumeX size={12} strokeWidth={2.2} />}
          </button>
        )}
      </div>
    </div>
  );
}
