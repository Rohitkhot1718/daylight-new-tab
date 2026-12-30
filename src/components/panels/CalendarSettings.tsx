import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { connect, disconnect, refreshCalendars, saveIcs, showCalendar, useCalendars } from '@/lib/calendars';
import { clientIdProblem, redirectUrl } from '@/lib/google';
import { useApp } from '@/lib/store';
import { Group, Row, Switch } from '@/components/ui/kit';

/** Settings → Calendars. */
export function CalendarSettings() {
  const { google } = useCalendars();
  return (
    <>
      {google.email ? <GoogleConnected /> : <GoogleSetup />}
      <IcsLink />
      <Reminders />
    </>
  );
}

const Ext = ({ to, children }: { to: string; children: string }) => (
  <a href={`https://console.cloud.google.com/${to}`} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);

const Problem = ({ text }: { text: string }) => (text ? <p className="gh-err m-0 px-4 py-2.5">{text}</p> : null);

function GoogleSetup() {
  const { google } = useCalendars();
  const [id, setId] = useState(google.clientId);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const link = redirectUrl();

  const submit = async () => {
    const clean = id.trim();
    const bad = clientIdProblem(clean);
    setErr(bad);
    if (bad) return;
    setBusy(true);
    setErr(await connect(clean));
    setBusy(false);
  };

  return (
    <Group title="Google Calendar" hint="Read-only. Your meetings come straight from Google to this device. You don’t need a client secret or billing.">
      <ol className="cal-steps">
        <li>
          <Ext to="projectcreate">Create a Google Cloud project</Ext>. It’s free.
        </li>
        <li>
          <Ext to="apis/library/calendar-json.googleapis.com">Open the Google Calendar API</Ext> and click <b>Enable</b>.
        </li>
        <li>
          <Ext to="auth/overview">Set up the consent screen</Ext>. Work account: choose <b>Internal</b> if you can. Otherwise choose <b>External</b>, then <b>Audience → Publish app</b>.
        </li>
        <li>
          <Ext to="auth/clients">Create a client</Ext> of type <b>Web application</b>, with this link under <b>Authorized redirect URIs</b>:
          <div className="cal-redirect">
            <code>{link}</code>
            <button
              type="button"
              className="pill sm glass-pill"
              onClick={() =>
                void navigator.clipboard.writeText(link).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
              }
            >
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </li>
        <li>Paste the client ID here and connect.</li>
      </ol>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input className="field !h-9" spellCheck={false} autoComplete="off" placeholder="…apps.googleusercontent.com" aria-label="Google client ID" value={id} onChange={(e) => setId(e.target.value)} />
        <button type="submit" className="pill solid" disabled={busy || !id.trim()}>
          {busy ? 'Connecting…' : 'Connect'}
        </button>
      </form>
      <Problem text={err} />
    </Group>
  );
}

function GoogleConnected() {
  const { google, googleError, googleAt, busy } = useCalendars();
  const [ask, setAsk] = useState(false);
  const [err, setErr] = useState('');
  const paused = google.signInAt > 0;
  const when = googleAt ? `Updated ${new Date(googleAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Not read yet';

  return (
    <>
      <Group title="Google Calendar">
        <div className="row">
          <span className="flex flex-col min-w-0">
            <span className="truncate">{google.email}</span>
            <span className="text-[12px] t3">{paused ? 'Paused. Google wants you to sign in again.' : when}</span>
          </span>
          <span className="flex gap-2">
            {paused ? (
              <button className="pill sm solid" onClick={() => void connect(google.clientId).then(setErr)}>
                Reconnect
              </button>
            ) : (
              <button className="pill sm glass-pill" disabled={busy} onClick={() => void refreshCalendars()}>
                {busy ? 'Refreshing…' : 'Refresh'}
              </button>
            )}
            {ask ? (
              <>
                <button className="pill sm" onClick={() => setAsk(false)}>
                  Cancel
                </button>
                <button className="pill sm !bg-[var(--red)]" onClick={disconnect}>
                  Disconnect
                </button>
              </>
            ) : (
              <button className="pill sm glass-pill" onClick={() => setAsk(true)}>
                Disconnect
              </button>
            )}
          </span>
        </div>
        <Problem text={err || googleError} />
      </Group>
      <Group title="Show these calendars">
        {google.calendars.map((c) => (
          <Row
            key={c.id}
            label={
              <span className="flex items-center gap-2.5">
                <i className="size-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                {c.name}
              </span>
            }
          >
            <Switch checked={c.on} onChange={(v) => showCalendar(c.id, v)} label={c.name} />
          </Row>
        ))}
      </Group>
    </>
  );
}

const BEFORE = [-1, 5, 10, 15, 30];

function Reminders() {
  const minutes = useApp((s) => s.settings.meetingRemind ?? 10);
  const setS = useApp((s) => s.setSettings);
  return (
    <Group title="Meeting reminders" hint="Other people’s calendars, focus time and all-day events don’t ring. Chrome must be running.">
      <Row label="Ring and show a pop-up" hint="And again when it starts, unless you’ve joined">
        <select className="field !w-44 !h-9" value={minutes} onChange={(e) => setS({ meetingRemind: Number(e.target.value) })} aria-label="Meeting reminder">
          {BEFORE.map((m) => (
            <option key={m} value={m}>
              {m < 0 ? 'Never' : `${m} minutes before`}
            </option>
          ))}
        </select>
      </Row>
    </Group>
  );
}

function IcsLink() {
  const saved = useApp((s) => s.icsUrl ?? '');
  const { icsError } = useCalendars();
  const [link, setLink] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  const submit = async () => {
    setBusy(true);
    setDone(false);
    const e = await saveIcs(link);
    setErr(e);
    setDone(!e);
    setBusy(false);
  };

  return (
    <Group title="Calendar link (.ics)" hint="For Outlook, Apple and other calendars. Anyone with this link can read your calendar, so treat it like a password. Leave it empty and save to remove it.">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          className="field !h-9"
          spellCheck={false}
          autoComplete="off"
          placeholder="https://…/calendar.ics"
          aria-label="Calendar link"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            setDone(false);
          }}
        />
        <button type="submit" className="pill glass-pill" disabled={busy || (!link.trim() && !saved)}>
          {busy ? 'Loading…' : done ? 'Saved' : 'Save'}
        </button>
      </form>
      <Problem text={err || icsError} />
    </Group>
  );
}
