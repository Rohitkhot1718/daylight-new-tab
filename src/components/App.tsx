import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { applySettings } from '@/lib/boot';
import { isTyping } from '@/lib/hooks';
import { today } from '@/lib/defaults';
import { setSpace, undoTiles } from '@/lib/actions';
import { openNotes } from '@/lib/notes';
import { Environment } from './shell/Environment';
import { CommandBar, toggleHidden, toggleNight } from './shell/CommandBar';
import { Board } from './board/Board';
import { Toast } from './ui/Toast';
import { ReminderAlerts } from './ui/ReminderAlerts';
import { preloadWidgets } from './widgets/registry';

// Not needed for first paint: loaded on demand (and preloaded when the browser is idle).
const loadSettings = () => import('./panels/Settings');
const loadApps = () => import('./panels/Apps');
const Settings = lazy(loadSettings);
const Apps = lazy(loadApps);
const Gallery = lazy(() => import('./panels/Gallery'));
const MoodEditor = lazy(() => import('./panels/MoodEditor'));
const NotesApp = lazy(() => import('./panels/NotesApp'));
const EventEditor = lazy(() => import('./panels/EventEditor'));
const AiPanel = lazy(() => import('./panels/AiPanel'));

/** Moves the glass light with the pointer. */
function usePointerLight() {
  useEffect(() => {
    let raf = 0;
    let x = -9999;
    let y = -9999;
    let lit = new Set<HTMLElement>();
    const paint = () => {
      raf = 0;
      if (document.hidden || document.querySelector('[role=dialog]')) return;
      // Read all positions first, then write, to avoid extra layouts.
      const near: [HTMLElement, DOMRect][] = [];
      for (const el of document.querySelectorAll<HTMLElement>('.board .glass, .cmdbar.glass')) {
        const r = el.getBoundingClientRect();
        if (x > r.left - 260 && x < r.right + 260 && y > r.top - 260 && y < r.bottom + 260) near.push([el, r]);
      }
      const now = new Set(near.map(([el]) => el));
      for (const el of lit) {
        if (now.has(el)) continue;
        el.style.removeProperty('--mx');
        el.style.removeProperty('--my');
      }
      for (const [el, r] of near) {
        el.style.setProperty('--mx', `${x - r.left}px`);
        el.style.setProperty('--my', `${y - r.top}px`);
      }
      lit = now;
    };
    const on = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const off = () => {
      x = y = -9999;
      if (!raf) raf = requestAnimationFrame(paint);
    };
    addEventListener('pointermove', on, { passive: true });
    document.addEventListener('pointerleave', off);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', on);
      document.removeEventListener('pointerleave', off);
    };
  }, []);
}

export function App() {
  const settings = useApp((s) => s.settings);
  const spaces = useApp((s) => s.spaces);
  const activeSpace = useApp((s) => s.activeSpace);
  const galleryOpen = useUI((s) => s.galleryOpen);
  const panelOpen = useUI((s) => s.panelOpen);
  const appsOpen = useUI((s) => s.appsOpen);
  const moodEditor = useUI((s) => s.moodEditor);
  const notesOpen = useUI((s) => s.notesOpen);
  const eventEditor = useUI((s) => s.eventEditor);
  const zen = useUI((s) => s.zen);
  const aiOpen = useUI((s) => s.aiOpen);
  const [panelLoaded, setPanelLoaded] = useState(false);

  // A panel that fails closes itself, so the board stays usable.
  const closePopups = () => {
    setPanelLoaded(false);
    useUI.setState({ galleryOpen: false, appsOpen: false, moodEditor: null, notesOpen: false, eventEditor: null, panelOpen: false });
    useUI.getState().showToast('That panel couldn’t open. Reload this tab and try again.', { label: 'Reload', run: () => location.reload() });
  };

  useLayoutEffect(() => applySettings({ settings, spaces, activeSpace }), [settings, spaces, activeSpace]);
  useEffect(() => {
    if (panelOpen) setPanelLoaded(true);
  }, [panelOpen]);
  usePointerLight();

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
    idle(() => {
      void loadSettings();
      void loadApps();
      // Other moods' widgets, so switching is instant too.
      preloadWidgets(useApp.getState().spaces.flatMap((sp) => sp.tiles.map((t) => t.type)));
    });
    performance.mark('nt:widgets-ready');

    // Start My Day: the first new tab of the day opens the routine (once, even with many tabs).
    const { launch, set } = useApp.getState();
    if (launch.auto && launch.urls.length && launch.lastRun !== today()) {
      set((s) => ({ launch: { ...s.launch, lastRun: today() } }));
      import('./widgets/Launch')
        .then((m) => m.launchAll(launch.urls))
        .then(() => useUI.getState().showToast(`Good morning. Opened ${launch.urls.length} tabs for you.`));
    }
  }, []);

  // Clicking away from a note stops typing in it.
  useEffect(() => {
    const away = (e: PointerEvent) => {
      const a = document.activeElement as HTMLElement | null;
      if (!a || a === document.body || !a.matches('textarea, [contenteditable=""], [contenteditable="true"]')) return;
      const t = e.target as Element | null;
      if (t && (a.contains(t) || t.closest('textarea, input, select, [contenteditable=""], [contenteditable="true"], label'))) return;
      a.blur();
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ui = useUI.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (ui.editing) ui.setEditing(false);
        requestAnimationFrame(() => document.getElementById('search-input')?.focus());
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        if (isTyping() || ui.arranging || document.querySelector('[role=dialog]')) return;
        e.preventDefault();
        if (undoTiles()) ui.showToast('Layout change undone');
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (ui.panelOpen) ui.closePanel();
        else if (ui.galleryOpen) ui.setGallery(false);
        else if (ui.editing && !ui.arranging) ui.setEditing(false);
        else if (ui.zen) ui.setZen(false);
        return;
      }
      if (isTyping() || document.querySelector('[role=dialog]')) return;
      if (e.key === '/') {
        e.preventDefault();
        if (ui.editing) ui.setEditing(false);
        requestAnimationFrame(() => document.getElementById('search-input')?.focus());
      } else if (/^[1-9]$/.test(e.key)) {
        const sp = useApp.getState().spaces[Number(e.key) - 1];
        if (sp) setSpace(sp.id);
      } else if (e.key === 'e' || e.key === 'E') ui.setEditing(!ui.editing);
      else if (e.key === 'w' || e.key === 'W') ui.setGallery(true);
      else if (e.key === 'a' || e.key === 'A') ui.setApps(true);
      else if (e.key === 'b' || e.key === 'B') ui.openPanel('wallpaper');
      else if (e.key === 'h' || e.key === 'H') toggleHidden();
      else if (e.key === 'z' || e.key === 'Z') ui.setZen(!ui.zen);
      else if (e.key === 'n' || e.key === 'N') toggleNight();
      else if (e.key === 'c' || e.key === 'C') ui.openPanel('clock');
      else if (e.key === 'o' || e.key === 'O') openNotes();
      else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault(); // so the letter isn't typed into the panel's box
        ui.setAiOpen(!ui.aiOpen);
      }
      else if (e.key === ',') ui.openPanel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <Environment />
      <main className="shell">
        <Board />
        {!zen && <CommandBar />}
      </main>
      {zen && (
        <button
          type="button"
          className="glass fixed bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-full px-3.5 py-1.5 text-xs font-medium t2 opacity-35 hover:opacity-100 transition-opacity"
          onClick={() => useUI.getState().setZen(false)}
        >
          Exit Zen · Z
        </button>
      )}
      <Toast />
      <ReminderAlerts />
      <ErrorBoundary name="Panel" kind="popup" onError={closePopups}>
      <Suspense fallback={null}>
        {galleryOpen && <Gallery />}
        {appsOpen && <Apps />}
        {moodEditor && <MoodEditor key={moodEditor} />}
        {notesOpen && <NotesApp />}
        {eventEditor && <EventEditor />}
        {aiOpen && !zen && <AiPanel />}
        {(panelOpen || panelLoaded) && <Settings />}
      </Suspense>
      </ErrorBoundary>
    </>
  );
}
