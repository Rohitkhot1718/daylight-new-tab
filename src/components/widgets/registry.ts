import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { Tile, WidgetType } from '@/lib/types';
import Clock from './Clock';

/** Every widget gets its tile and its size in pixels, and lays itself out to fit. */
export interface WidgetProps {
  tile: Tile;
  w: number;
  h: number;
}

type Loader = () => Promise<{ default: ComponentType<WidgetProps> }>;

/** Loaded on demand, except the clock. */
const LOADERS: Record<Exclude<WidgetType, 'clock'>, Loader> = {
  nowplaying: () => import('./NowPlaying'),
  recent: () => import('./Recent'),
  docs: () => import('./Docs'),
  photos: () => import('./Photos'),
  launch: () => import('./Launch'),
  weather: () => import('./Weather'),
  notes: () => import('./Notes'),
  sticky: () => import('./Sticky'),
  tasks: () => import('./Tasks'),
  timer: () => import('./Timer'),
  progress: () => import('./Progress'),
  habits: () => import('./Habits'),
  meetings: () => import('./Meetings'),
  bookmarks: () => import('./Bookmarks'),
  calendar: () => import('./Calendar'),
  countdown: () => import('./Countdown'),
  worldclock: () => import('./WorldClock'),
  githubactivity: () => import('./GitHubActivity'),
  githubwork: () => import('./GitHubWork'),
};

/** Start loading these widgets now (before React asks for them). */
export function preloadWidgets(types: WidgetType[]) {
  for (const t of new Set(types)) if (t !== 'clock') LOADERS[t]().catch(() => {});
}

const L = (t: keyof typeof LOADERS): LazyExoticComponent<ComponentType<WidgetProps>> => lazy(LOADERS[t]);

export const WIDGET_COMPONENTS: Record<WidgetType, {
    C: ComponentType<WidgetProps>;
    bleed?: boolean;
    /** No glass panel: floats on the world. */
    bare?: boolean;
    /** Its own solid surface instead of glass (a sticky note). */
    paper?: boolean;
  }> = {
  clock: { C: Clock, bare: true },
  nowplaying: { C: L('nowplaying') },
  recent: { C: L('recent') },
  docs: { C: L('docs') },
  photos: { C: L('photos') },
  launch: { C: L('launch') },
  weather: { C: L('weather') },
  notes: { C: L('notes') },
  sticky: { C: L('sticky'), bleed: true, paper: true },
  tasks: { C: L('tasks') },
  timer: { C: L('timer') },
  progress: { C: L('progress') },
  habits: { C: L('habits') },
  meetings: { C: L('meetings') },
  bookmarks: { C: L('bookmarks') },
  calendar: { C: L('calendar') },
  countdown: { C: L('countdown') },
  worldclock: { C: L('worldclock') },
  githubactivity: { C: L('githubactivity') },
  githubwork: { C: L('githubwork') },
};
