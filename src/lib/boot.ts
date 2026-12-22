import { wallThumbKey, webThumbKey } from './image';
import { fontFamily } from './fonts';
import type { AppState, Environment, Look, Settings } from './types';

/** First-paint cache. Keep in sync with public/boot.js. */
export const BOOT_KEY = 'boot';
export const DAILY_KEY = 'daily-photo';
export const DAILY_THUMB_KEY = 'daily-thumb';

export interface BootCache {
  /** earth | mars | deep | daily | image | web */
  env: string;
  rm: boolean;
  /** Night mode. */
  night?: boolean;
  /** Text shadow under widget text. */
  shadow?: boolean;
  /** The clock's colon blinks. */
  blink?: boolean;
  /** Your tab name. */
  title?: string;
  /** localStorage key of the wallpaper's tiny copy. */
  thumb?: string;
  /** The full wallpaper, when it's a web address. */
  full?: string;
  /** CSS variables for the widget look. */
  vars: Record<string, string>;
}

const envName = (e: Environment) => (e.kind === 'orbit' ? e.scene : e.kind);

/** The world of the mood that's open. */
export const activeEnv = (s: Pick<AppState, 'spaces' | 'activeSpace'>): Environment =>
  (s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0])?.env ?? { kind: 'orbit', scene: 'earth' };

const TINTS: Record<Look['tint'], [number, number, number]> = {
  graphite: [70, 72, 84],
  midnight: [8, 10, 18],
  frost: [255, 255, 255],
};

/** The widget look as CSS variables (used by .glass, tiles and the wallpaper). */
export function lookVars(l: Look, reduceTransparency = false): Record<string, string> {
  const [r, g, b] = TINTS[l.tint];
  // Frost reads as solid much sooner than dark glass: scale it down.
  const a = reduceTransparency ? 0.92 : (l.fill / 100) * (l.tint === 'frost' ? 0.45 : 1);
  return {
    '--w-fill': `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`,
    '--w-blur': !reduceTransparency && l.blur ? `blur(${l.blur}px) saturate(${100 + Math.min(40, l.blur)}%)` : 'none',
    '--r-tile': `${l.radius}px`,
    '--accent': l.accent,
    '--wall-dim': (l.dim / 100).toFixed(2),
    '--wall-blur': reduceTransparency ? '0px' : `${l.wallBlur}px`,
  };
}

/** Everything the page's look needs as CSS variables: the widget look, fonts and the clock. */
export function styleVars(st: Settings): Record<string, string> {
  const c = st.clock;
  return {
    ...lookVars(st.look, !!st.reduceTransparency),
    '--font': fontFamily(st.text.font),
    '--text-scale': String(st.text.scale / 100),
    '--clock-font': c.font === 'text' ? fontFamily(st.text.font) : fontFamily(c.font),
    '--clock-weight': String(c.weight),
    '--clock-color': c.color === 'white' ? '#fff' : c.color === 'accent' ? st.look.accent : c.color,
    '--clock-fade': (1 - c.fade / 100).toFixed(2),
  };
}

export function applySettings(s: Pick<AppState, 'spaces' | 'activeSpace' | 'settings'>) {
  const root = document.documentElement;
  const l = s.settings.look;
  const rt = !!s.settings.reduceTransparency;
  const lightGlass = l.tint === 'frost' && (rt || l.fill * 0.45 >= 22);
  root.dataset.env = envName(activeEnv(s));
  root.toggleAttribute('data-reduce-motion', s.settings.reduceMotion);
  root.toggleAttribute('data-reduce-transparency', rt);
  root.toggleAttribute('data-light-glass', lightGlass);
  root.toggleAttribute('data-night', s.settings.night);
  root.toggleAttribute('data-shadow', s.settings.text.shadow);
  root.toggleAttribute('data-blink', s.settings.clock.blink);
  for (const [k, v] of Object.entries(styleVars(s.settings))) root.style.setProperty(k, v);
  document.title = s.settings.tabTitle.trim() || 'New Tab';
}

export function writeBootCache(s: Pick<AppState, 'spaces' | 'activeSpace' | 'settings'>) {
  try {
    const env = activeEnv(s);
    const st = s.settings;
    const b: BootCache = { env: envName(env), rm: st.reduceMotion, night: st.night, shadow: st.text.shadow, blink: st.clock.blink, title: st.tabTitle.trim() || undefined, vars: styleVars(st) };
    if (env.kind === 'image') b.thumb = wallThumbKey(env.id);
    if (env.kind === 'web') {
      b.thumb = webThumbKey(env.url);
      b.full = env.url;
    }
    localStorage.setItem(BOOT_KEY, JSON.stringify(b));
  } catch {
    /* quota or disabled: first paint uses the CSS defaults */
  }
}
