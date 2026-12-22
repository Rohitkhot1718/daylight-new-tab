import { DAILY_THUMB_KEY } from './boot';
import { wallThumbKey, webThumbKey } from './image';
import type { Environment } from './types';

const SCENE_COLORS: Record<string, string[]> = {
  earth: ['#8cc4ff', '#ffd98a', '#9be8d8', '#c9b8ff', '#ffb3a1'],
  mars: ['#ffb38a', '#ffd6a6', '#f5a3a3', '#d8c4ff', '#ffe7c2'],
  deep: ['#b8a8ff', '#8fd3ff', '#ffb8e1', '#a8ffe0', '#fff0b3'],
};

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return hex(f(0) * 255, f(8) * 255, f(4) * 255);
}

/** The wallpaper's small copy, if this device has one. */
function thumbOf(env: Environment): string | null {
  try {
    if (env.kind === 'image') return localStorage.getItem(wallThumbKey(env.id));
    if (env.kind === 'web') return localStorage.getItem(webThumbKey(env.url));
    if (env.kind === 'daily') return localStorage.getItem(DAILY_THUMB_KEY);
  } catch {
    /* storage off */
  }
  return null;
}

/** Five readable clock colours from the wallpaper. */
export async function wallColors(env: Environment): Promise<string[]> {
  if (env.kind === 'orbit') return SCENE_COLORS[env.scene] ?? SCENE_COLORS.earth;
  const src = thumbOf(env);
  if (!src) return [];
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, 32, 32);
  const px = ctx.getImageData(0, 0, 32, 32).data;

  // Hue buckets, weighted by how colourful each pixel is.
  const bins = Array.from({ length: 12 }, () => ({ w: 0, s: 0, l: 0, h: 0 }));
  for (let i = 0; i < px.length; i += 4) {
    const [h, s, l] = hsl(px[i], px[i + 1], px[i + 2]);
    if (l < 0.08 || l > 0.97) continue;
    const w = 0.15 + s;
    const b = bins[Math.floor(h / 30) % 12];
    b.w += w;
    b.s += s * w;
    b.l += l * w;
    b.h += h * w;
  }
  const out = bins
    .filter((b) => b.w > 4)
    .sort((a, b) => b.w - a.w)
    .slice(0, 5)
    .map((b) => fromHsl(b.h / b.w, Math.min(0.85, (b.s / b.w) * 1.25 + 0.1), Math.max(0.72, Math.min(0.86, b.l / b.w + 0.3))));
  return [...new Set(out)];
}
