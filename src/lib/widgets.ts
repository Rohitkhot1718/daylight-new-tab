import {
  Bookmark,
  CalendarClock,
  CalendarDays,
  Clock3,
  FileText,
  GitCommitHorizontal,
  GitPullRequest,
  Flame,
  Globe2,
  Hourglass,
  History,
  Images,
  ListChecks,
  Music2,
  NotebookPen,
  PanelsTopLeft,
  PieChart,
  StickyNote,
  Sun,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import type { WidgetType } from './types';

export interface Size {
  w: number;
  h: number;
}

export interface WidgetMeta {
  name: string;
  blurb: string;
  Icon: LucideIcon;
  /** Accent used for the gallery chip and small highlights. */
  tint: string;
  /** Sizes in grid cells, smallest first. */
  sizes: Size[];
  def: Size;
  /** The smallest size (sizes[0]). */
  min: Size;
  group: 'Watch & Listen' | 'Stay in the loop' | 'Your stuff' | 'Essentials';
}

function sized(list: [number, number][], w: number, h: number) {
  const sizes = list.map(([w, h]) => ({ w, h }));
  return { sizes, def: { w, h }, min: sizes[0] };
}

/** S, M, L, XL: a size's name among a widget's presets. */
export const sizeName = (i: number, count: number) => (count <= 2 ? ['S', 'L'] : count === 3 ? ['S', 'M', 'L'] : ['S', 'M', 'L', 'XL'])[i] ?? '';

/** How small a widget can go when adjusted freely (below its preset sizes). */
export const FREE_MIN = { w: 2, h: 1 };

export const sameSize = (a: Size, b: Size) => a.w === b.w && a.h === b.h;

export const WIDGETS: Record<WidgetType, WidgetMeta> = {
  clock: {
    name: 'Clock',
    blurb: 'The time, big and calm, with the date.',
    Icon: Clock3,
    tint: '#8e8e93',
    ...sized([[4, 2], [6, 3], [8, 3], [10, 4]], 6, 3),
    group: 'Essentials',
  },
  nowplaying: {
    name: 'Now Playing',
    blurb: 'What’s playing in your other tabs: YouTube, Spotify and more, with controls.',
    Icon: Music2,
    tint: '#ff2d55',
    ...sized([[3, 2], [4, 2], [4, 3], [4, 4]], 3, 2),
    group: 'Watch & Listen',
  },
  recent: {
    name: 'Jump Back In',
    blurb: 'Pick up where you left off: recent pages and closed tabs.',
    Icon: History,
    tint: '#0a84ff',
    ...sized([[3, 2], [4, 2], [4, 3], [6, 3]], 3, 2),
    group: 'Your stuff',
  },
  docs: {
    name: 'Recent Docs',
    blurb: 'Docs, Sheets, Figma, Notion and pull requests you opened lately.',
    Icon: FileText,
    tint: '#5e5ce6',
    ...sized([[3, 2], [4, 3], [6, 3]], 4, 3),
    group: 'Your stuff',
  },
  photos: {
    name: 'Photos',
    blurb: 'Your favourite pictures, slowly drifting by.',
    Icon: Images,
    tint: '#ffd60a',
    ...sized([[2, 2], [3, 3], [4, 3], [4, 4]], 3, 3),
    group: 'Your stuff',
  },
  launch: {
    name: 'Tab Groups',
    blurb: 'Save your tabs as named sets and reopen one as a Chrome tab group in a click.',
    Icon: PanelsTopLeft,
    tint: '#ff9f0a',
    ...sized([[2, 2], [3, 2], [3, 3], [4, 3]], 3, 3),
    group: 'Your stuff',
  },
  weather: {
    name: 'Weather',
    blurb: 'Now and the next hours.',
    Icon: Sun,
    tint: '#ffd60a',
    ...sized([[2, 2], [3, 2], [4, 2], [4, 3]], 3, 2),
    group: 'Essentials',
  },
  notes: {
    name: 'Notes',
    blurb: 'Your starred and latest notes. Click one to open it in Notes.',
    Icon: NotebookPen,
    tint: '#ffd60a',
    ...sized([[2, 2], [3, 3], [4, 3], [4, 4]], 3, 3),
    group: 'Essentials',
  },
  sticky: {
    name: 'Sticky note',
    blurb: 'A coloured note on your screen. Right-click it for colours. Add as many as you like.',
    Icon: StickyNote,
    tint: '#f6c945',
    ...sized([[2, 2], [3, 2], [3, 3], [4, 4]], 2, 2),
    group: 'Essentials',
  },
  tasks: {
    name: 'Tasks',
    blurb: 'Today’s to-dos.',
    Icon: ListChecks,
    tint: '#0a84ff',
    ...sized([[2, 2], [3, 3], [3, 4], [4, 4]], 3, 3),
    group: 'Essentials',
  },
  timer: {
    name: 'Focus',
    blurb: 'A Pomodoro timer that keeps running across tabs.',
    Icon: Timer,
    tint: '#ff9f0a',
    ...sized([[2, 2], [3, 2], [3, 3]], 2, 2),
    group: 'Essentials',
  },
  progress: {
    name: 'Daily Progress',
    blurb: 'Tasks done and focus minutes today, in two rings.',
    Icon: PieChart,
    tint: '#30d158',
    ...sized([[2, 2], [3, 2], [3, 3]], 3, 2),
    group: 'Essentials',
  },
  habits: {
    name: 'Habits',
    blurb: 'Check off daily habits and keep your streak alive.',
    Icon: Flame,
    tint: '#ff9f0a',
    ...sized([[2, 2], [3, 3], [3, 4], [4, 4]], 3, 3),
    group: 'Essentials',
  },
  meetings: {
    name: 'Meetings',
    blurb: 'Today’s meetings with 1-click Join links and optional .ics calendar sync.',
    Icon: CalendarClock,
    tint: '#0a84ff',
    ...sized([[3, 2], [3, 3], [4, 3], [4, 4]], 3, 3),
    group: 'Essentials',
  },
  bookmarks: {
    name: 'Bookmarks',
    blurb: 'Pinned quick links and your Chrome bookmark folders.',
    Icon: Bookmark,
    tint: '#0a84ff',
    ...sized([[2, 2], [3, 2], [4, 3], [6, 3]], 3, 2),
    group: 'Your stuff',
  },
  calendar: {
    name: 'Calendar',
    blurb: 'Your month, with events and reminders you add.',
    Icon: CalendarDays,
    tint: '#ff453a',
    ...sized([[2, 2], [3, 3], [4, 3], [4, 4]], 3, 3),
    group: 'Essentials',
  },
  countdown: {
    name: 'Countdown',
    blurb: 'Days, hours and minutes left until the dates that matter.',
    Icon: Hourglass,
    tint: '#ff9f0a',
    ...sized([[2, 2], [3, 2], [3, 3], [4, 3]], 3, 2),
    group: 'Essentials',
  },
  worldclock: {
    name: 'World Clock',
    blurb: 'The time in the cities your team and family are in.',
    Icon: Globe2,
    tint: '#32ade6',
    ...sized([[2, 2], [3, 2], [3, 3], [4, 3]], 3, 3),
    group: 'Essentials',
  },
  githubactivity: {
    name: 'GitHub Activity',
    blurb: 'Your contribution calendar, streak and top repos.',
    Icon: GitCommitHorizontal,
    tint: '#30a14e',
    ...sized([[3, 2], [4, 2], [4, 3], [6, 3]], 4, 3),
    group: 'Your stuff',
  },
  githubwork: {
    name: 'GitHub Work',
    blurb: 'Reviews waiting on you, your open PRs and their checks, issues and notifications.',
    Icon: GitPullRequest,
    tint: '#8957e5',
    ...sized([[3, 3], [4, 3], [4, 4], [5, 4]], 4, 3),
    group: 'Your stuff',
  },
};

/** Can this widget be on one mood more than once? */
export const isMany = (t: WidgetType) => t === 'sticky';

export const WIDGET_TYPES = Object.keys(WIDGETS) as WidgetType[];
