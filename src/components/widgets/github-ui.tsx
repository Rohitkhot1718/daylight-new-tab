import { useState, type ReactNode } from 'react';
import { KeyRound, LogOut, RefreshCw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { connect, disconnect, refresh, type GhState } from '@/lib/github';
import { Empty, WHead } from '@/components/ui/kit';

const CLASSIC = 'https://github.com/settings/tokens/new?description=Daylight%20New%20Tab&scopes=repo,read:user,notifications';
const FINE = 'https://github.com/settings/personal-access-tokens/new';

/** Paste a token to connect. Shown by both GitHub widgets until you do. */
export function GhConnect({ h, Icon, tint, title }: { h: number; Icon: LucideIcon; tint: string; title: string }) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const roomy = h >= 230;

  const submit = async () => {
    if (!token.trim() || busy) return;
    setBusy(true);
    setErr('');
    const e = await connect(token);
    setBusy(false);
    if (e) setErr(e);
    else setToken('');
  };

  return (
    <>
      <WHead Icon={Icon} tint={tint} title={title} />
      <form
        className="gh-connect"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p>
          <KeyRound size={14} /> Connect with a GitHub token. It stays on this device and is only sent to GitHub.
        </p>
        {roomy && (
          <p className="gh-how">
            <a href={CLASSIC} target="_blank" rel="noopener noreferrer">
              Create a token
            </a>{' '}
            (read-only use, needs <b>repo</b> and <b>notifications</b>), then paste it here. Prefer a{' '}
            <a href={FINE} target="_blank" rel="noopener noreferrer">
              fine-grained token
            </a>
            ? Pull requests and issues work; notifications won’t.
          </p>
        )}
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          className="gh-input"
          placeholder="ghp_… or github_pat_…"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          aria-label="GitHub token"
        />
        {err && <span className="gh-err">{err}</span>}
        <div className="flex gap-2 items-center">
          <button type="submit" className="pill solid !h-8" disabled={busy || !token.trim()}>
            {busy ? 'Checking…' : 'Connect'}
          </button>
          {!roomy && (
            <a className="gh-link" href={CLASSIC} target="_blank" rel="noopener noreferrer">
              Get a token
            </a>
          )}
        </div>
      </form>
    </>
  );
}

/** Header with refresh and disconnect, for a connected widget. */
export function GhHead({ Icon, tint, title, s, children }: { Icon: LucideIcon; tint: string; title: ReactNode; s: GhState; children?: ReactNode }) {
  const [ask, setAsk] = useState(false);
  return (
    <WHead Icon={Icon} tint={tint} title={title}>
      {children}
      {ask ? (
        <span className="gh-ask">
          Disconnect?
          <button onClick={disconnect}>Yes</button>
          <button onClick={() => setAsk(false)}>No</button>
        </span>
      ) : (
        <>
          <button className="ctl ghost size-7" aria-label="Refresh" title="Refresh" onClick={() => void refresh(0)}>
            <RefreshCw size={14} className={s.status === 'loading' ? 'animate-spin' : ''} />
          </button>
          <button className="ctl ghost size-7" aria-label="Disconnect GitHub" title="Disconnect GitHub" onClick={() => setAsk(true)}>
            <LogOut size={14} />
          </button>
        </>
      )}
    </WHead>
  );
}

/** First load failed (nothing cached to show). */
export function GhFailed({ error }: { error: string }) {
  return (
    <Empty title="Couldn’t load GitHub" hint={error}>
      <button className="pill solid !h-8" onClick={() => void refresh(0)}>
        Try again
      </button>
    </Empty>
  );
}
