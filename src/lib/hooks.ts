import { useEffect, useState } from 'react';

/** Current time, updated on the second or minute. */
export function useNow(unit: 'second' | 'minute' = 'minute'): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const ms = unit === 'second' ? 1000 : 60_000;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      t = setTimeout(tick, ms - (d.getTime() % ms) + 5);
    };
    t = setTimeout(tick, ms - (Date.now() % ms) + 5);
    const onVis = () => {
      if (document.hidden) return;
      clearTimeout(t);
      tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [unit]);
  return now;
}

/** Close on outside click / Escape. */
export function useDismiss(ref: React.RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close, ref]);
}

/** True when the user is typing somewhere (so single-key shortcuts stay out of the way). */
export const isTyping = () => {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
};
