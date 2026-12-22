import type { FontId } from './types';

/** Fonts you can pick, shipped with the extension. */
export const FONTS: { id: FontId; name: string; family: string; note: string }[] = [
  {
    id: 'default',
    name: 'Default',
    family: "'SF Pro Display', 'SF Pro Text', -apple-system, BlinkMacSystemFont, 'Inter Variable', 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif",
    note: 'SF Pro on a Mac, Inter elsewhere',
  },
  { id: 'segoe', name: 'Segoe UI', family: "'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif", note: 'Windows’ own' },
  { id: 'manrope', name: 'Manrope', family: "'Manrope Variable', system-ui, sans-serif", note: 'Clean, geometric' },
  { id: 'outfit', name: 'Outfit', family: "'Outfit Variable', system-ui, sans-serif", note: 'Round and modern' },
  { id: 'space', name: 'Space Grotesk', family: "'Space Grotesk Variable', system-ui, sans-serif", note: 'Techy, quirky' },
  { id: 'sora', name: 'Sora', family: "'Sora Variable', system-ui, sans-serif", note: 'Wide and bold' },
  { id: 'quicksand', name: 'Quicksand', family: "'Quicksand Variable', system-ui, sans-serif", note: 'Soft and friendly' },
  { id: 'playfair', name: 'Playfair', family: "'Playfair Display Variable', Georgia, serif", note: 'Elegant serif' },
  { id: 'mono', name: 'JetBrains Mono', family: "'JetBrains Mono Variable', ui-monospace, Consolas, monospace", note: 'Code' },
];

export const FONT_IDS = FONTS.map((f) => f.id);

export const fontFamily = (id: FontId) => (FONTS.find((f) => f.id === id) ?? FONTS[0]).family;
