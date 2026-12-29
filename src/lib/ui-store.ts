import { create } from 'zustand';

/** Session-only UI state (never persisted). */
interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

export type PanelTab = 'general' | 'appearance' | 'clock' | 'text' | 'wallpaper' | 'search' | 'moods' | 'foryou' | 'timer' | 'calendars' | 'ai' | 'shortcuts' | 'data';

export interface EventDraft {
  id?: string;
  date?: string;
  countdown?: boolean;
}

interface UI {
  galleryOpen: boolean;
  panelOpen: boolean;
  panelTab: PanelTab;
  /** A tile is being dragged or resized (shows the grid). */
  arranging: boolean;
  /** Edit mode: move, resize and remove controls. */
  editing: boolean;
  toast: Toast | null;
  /** The Apps launcher. */
  appsOpen: boolean;
  /** Mood editor: a mood's id, 'new', or closed. */
  moodEditor: string | null;
  /** The Notes app, and the note open in it. */
  notesOpen: boolean;
  noteId: string | null;
  /** A widget being adjusted to any size (right-click → Adjust): drag its corner. */
  adjusting: string | null;
  /** The event being edited, or a new one. */
  eventEditor: EventDraft | null;
  /** The assistant side panel. */
  aiOpen: boolean;
  setAiOpen: (v: boolean) => void;
  /** Ephemeral Zen mode: hides non-clock widgets and the command bar. */
  zen: boolean;
  editEvent: (d: EventDraft | null) => void;
  setApps: (v: boolean) => void;
  editMood: (id: string | null) => void;
  setGallery: (v: boolean) => void;
  openPanel: (tab?: PanelTab) => void;
  closePanel: () => void;
  setArranging: (v: boolean) => void;
  setEditing: (v: boolean) => void;
  setZen: (v: boolean) => void;
  showToast: (text: string, action?: Toast['action']) => void;
  hideToast: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useUI = create<UI>()((set, get) => ({
  galleryOpen: false,
  panelOpen: false,
  panelTab: 'general',
  arranging: false,
  editing: false,
  toast: null,
  appsOpen: false,
  moodEditor: null,
  notesOpen: false,
  noteId: null,
  adjusting: null,
  zen: false,
  aiOpen: false,
  setAiOpen: (aiOpen) => set({ aiOpen }),
  eventEditor: null,
  editEvent: (eventEditor) => set({ eventEditor }),
  setApps: (appsOpen) => set({ appsOpen, ...(appsOpen ? { panelOpen: false, galleryOpen: false } : {}) }),
  editMood: (moodEditor) => set({ moodEditor }),
  setGallery: (galleryOpen) => set({ galleryOpen, ...(galleryOpen ? { panelOpen: false } : {}) }),
  openPanel: (tab) => set({ panelOpen: true, galleryOpen: false, panelTab: tab ?? get().panelTab }),
  closePanel: () => set({ panelOpen: false }),
  setArranging: (arranging) => set({ arranging }),
  setEditing: (editing) => set({ editing, ...(editing ? { zen: false } : {}) }),
  setZen: (zen) => set({ zen, ...(zen ? { editing: false, panelOpen: false, galleryOpen: false, appsOpen: false, aiOpen: false } : {}) }),
  showToast: (text, action) => {
    clearTimeout(toastTimer);
    set({ toast: { id: Date.now(), text, action } });
    toastTimer = setTimeout(() => set({ toast: null }), 5000);
  },
  hideToast: () => set({ toast: null }),
}));
