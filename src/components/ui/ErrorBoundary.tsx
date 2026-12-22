import { Component, type ReactNode } from 'react';

/** Keeps one broken widget or panel from breaking the page. */

const RELOAD_KEY = 'chunk-reload-at';

export const isStaleChunk = (e: unknown) =>
  /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Extension context invalidated/i.test(String((e as Error | undefined)?.message ?? e));

/** Reload once for updated files, never in a loop. */
function reloadOnce(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) || 0) < 15_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

interface Props {
  name: string;
  kind?: 'widget' | 'popup' | 'app';
  /** popup: close what was open so the board is usable again. */
  onError?: () => void;
  children: ReactNode;
}

export class ErrorBoundary extends Component<Props, { error: unknown }> {
  state: { error: unknown } = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error('Unknown error') };
  }
  componentDidCatch(err: unknown) {
    console.error(`[${this.props.name}] crashed`, err);
    if (isStaleChunk(err) && reloadOnce()) return;
    if (this.props.kind === 'popup') {
      this.props.onError?.();
      this.setState({ error: null });
    }
  }
  render() {
    const { error } = this.state;
    if (error == null) return this.props.children;
    const stale = isStaleChunk(error);
    const reload = () => location.reload();
    if (this.props.kind === 'app') {
      return (
        <div style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', padding: 24 }}>
          <div className="glass strong" style={{ maxWidth: 440, padding: '26px 28px', borderRadius: 28, textAlign: 'center' }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>{stale ? 'Daylight was updated' : 'Something went wrong'}</h2>
            <p className="t2" style={{ margin: '0 0 6px', fontSize: 14, lineHeight: 1.45 }}>
              {stale ? 'This tab is from before the update. Reload it to carry on. Nothing was lost.' : 'Reload this tab to carry on. Your widgets and notes are safe.'}
            </p>
            {!stale && (
              <p className="t3" style={{ margin: '0 0 14px', fontSize: 12, wordBreak: 'break-word' }}>
                {String((error as Error)?.message ?? error).slice(0, 200)}
              </p>
            )}
            <button className="pill solid" style={{ marginTop: stale ? 12 : 0 }} onClick={reload}>
              Reload
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="h-full flex flex-col items-center justify-center text-center gap-2">
        <p className="t2">{stale ? `${this.props.name} needs a reload.` : `${this.props.name} hit a problem.`}</p>
        {stale ? (
          <button className="pill sm" onClick={reload}>
            Reload
          </button>
        ) : (
          <button className="pill sm" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        )}
      </div>
    );
  }
}
