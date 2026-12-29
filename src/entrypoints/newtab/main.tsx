import { createRoot } from 'react-dom/client';
import { startCalendarSync } from '@/lib/calendars';
import { initStore, useApp } from '@/lib/store';
import { App } from '@/components/App';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { preloadWidgets } from '@/components/widgets/registry';
import '@/styles/app.css';

performance.mark('nt:script-start');

initStore().then(() => {
  // Fetch this mood's widget code alongside the first render instead of after it.
  const s = useApp.getState();
  preloadWidgets((s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]).tiles.map((t) => t.type));
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary name="Daylight" kind="app">
      <App />
    </ErrorBoundary>,
  );
  requestIdleCallback(startCalendarSync, { timeout: 2000 });
  requestAnimationFrame(() => performance.mark('nt:first-render'));
});
