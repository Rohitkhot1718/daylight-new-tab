import { MEDIA_MATCHES } from '@/lib/media-sites';
import { dueReminders, fmtTime, startedText } from '@/lib/events';
import { armFocus, armNext, FOCUS_ALARM, LAST, LOOKBACK, markJoined, readJoined, REMIND_ALARM, SNOOZED, withMeetings, type Snoozed } from '@/lib/alarms';
import { advance } from '@/lib/timer';
import type { AppState, CalEvent } from '@/lib/types';

/** Media reader for open tabs, reminders, and the focus timer. */

const SNOOZE_MIN = 10;

interface Saved {
  events?: CalEvent[];
  settings?: { hour12?: boolean };
}

async function readState(): Promise<Saved> {
  const got = (await browser.storage.local.get('app')) as { app?: { state?: Saved } };
  return got.app?.state ?? {};
}

function sentence(ev: CalEvent, startMs: number, now: number, hour12: boolean): string {
  if (!ev.time) {
    const days = Math.round((new Date(new Date(startMs).toDateString()).getTime() - new Date(new Date(now).toDateString()).getTime()) / 864e5);
    return days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  }
  const mins = Math.round((startMs - now) / 60_000);
  const at = fmtTime(ev.time, hour12);
  if (mins <= 0) return `Now · ${at}`;
  if (mins < 60) return `In ${mins} min · ${at}`;
  if (mins < 1440) return `In ${Math.round(mins / 60)} h · ${at}`;
  return `Tomorrow · ${at}`;
}

/** Rings from a hidden page. False when it couldn't. */
async function ring(): Promise<boolean> {
  try {
    if (await browser.offscreen.hasDocument()) return true;
    await browser.offscreen.createDocument({ url: '/ring.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Rings for a meeting' });
    return true;
  } catch {
    return false;
  }
}

async function notify(ev: CalEvent, startMs: number, hour12: boolean, snoozed = false, phase = 'before') {
  const text = phase === 'start' && ev.meeting ? startedText(ev.time, startMs, Date.now(), hour12) : phase === 'start' && ev.time ? `Time’s up · ${fmtTime(ev.time, hour12)}` : sentence(ev, startMs, Date.now(), hour12);
  if (phase === 'start') await browser.notifications.clear(`ev:${ev.id}:${startMs}:before`);
  const snooze = { title: `Snooze ${SNOOZE_MIN} min` };
  await browser.notifications.create(`ev:${ev.id}:${startMs}:${phase}`, {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png' as never),
    title: ev.title,
    message: snoozed ? `${text} (snoozed)` : text,
    priority: 2,
    buttons: ev.meeting?.url ? [{ title: 'Join' }, snooze] : [snooze],
    requireInteraction: !!ev.time,
    silent: ev.meeting ? await ring() : false,
  });
}

async function check() {
  const now = Date.now();
  const got = await browser.storage.local.get([LAST, SNOOZED]);
  const last = Math.max(typeof got[LAST] === 'number' ? (got[LAST] as number) : now, now - LOOKBACK);
  const state = await readState();
  const own = Array.isArray(state.events) ? state.events : [];
  const events = await withMeetings(own);
  const hour12 = state.settings?.hour12 === true;

  const joined = await readJoined();
  const due = dueReminders(events, last, now);
  for (const { ev, startMs, phase } of due) {
    // Joined already, or the start is due too.
    if (joined.includes(`${ev.id}:${startMs}`)) continue;
    if (phase === 'before' && due.some((d) => d.phase === 'start' && d.ev.id === ev.id && d.startMs === startMs)) continue;
    await notify(ev, startMs, hour12, false, phase);
  }

  const snoozed: Snoozed[] = Array.isArray(got[SNOOZED]) ? (got[SNOOZED] as Snoozed[]) : [];
  const keep: Snoozed[] = [];
  for (const s of snoozed) {
    if (s.at > now) {
      keep.push(s);
      continue;
    }
    const ev = events.find((e) => e.id === s.id);
    if (ev) await notify(ev, s.startMs, hour12, true);
  }
  await browser.storage.local.set({ [LAST]: now, [SNOOZED]: keep });
  await armNext(own, now);
}

const FOCUS_ID = 'focus';
/** Ended longer ago than this: no notification. */
const FOCUS_LATE = 10 * 60_000;

async function focusDone() {
  // A new tab in front chimes and moves the timer on by itself. Give it a moment to save that.
  await new Promise((r) => setTimeout(r, 2500));
  const got = (await browser.storage.local.get('app')) as { app?: { state?: AppState } };
  const state = got.app?.state;
  const t = state?.timer;
  if (!state || !t?.running || !t.endsAt) return;
  const now = Date.now();
  if (t.endsAt > now) return armFocus(t); // changed meanwhile
  const ts = state.settings.timer;
  const next = advance(t, ts, now, true);
  await browser.storage.local.set({ app: { state: { ...state, timer: next }, writer: 'background', at: now } });
  await armFocus(next);
  if (now - t.endsAt > FOCUS_LATE) return;
  const mins = next.phase === 'work' ? ts.work : next.phase === 'long' ? ts.long : ts.short;
  const what = next.phase === 'work' ? `${mins} minutes of focus` : `a ${mins}-minute break`;
  await browser.notifications.create(FOCUS_ID, {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png' as never),
    title: t.phase === 'work' ? 'Focus session done' : 'Break’s over',
    message: next.running ? `Started ${what}.` : `Next: ${what}. Open a new tab to start it.`,
    priority: 2,
    silent: !ts.sound,
  });
}

export default defineBackground(() => {
  /** Ring what was missed while the browser was closed, and set the next alarms. */
  const wake = async () => {
    await check().catch(() => {});
    const got = (await browser.storage.local.get('app')) as { app?: { state?: AppState } };
    if (got.app?.state?.timer) await armFocus(got.app.state.timer);
  };

  browser.runtime.onInstalled.addListener(async () => {
    void wake();
    const tabs = await browser.tabs.query({ url: MEDIA_MATCHES });
    for (const tab of tabs) {
      if (!tab.id) continue;
      browser.scripting.executeScript({ target: { tabId: tab.id }, files: ['/content-scripts/media.js'] }).catch(() => {});
    }
  });
  // Alarms can be dropped when the browser restarts.
  browser.runtime.onStartup.addListener(() => void wake());

  browser.alarms.onAlarm.addListener((a) => {
    if (a.name === REMIND_ALARM) check().catch(() => {});
    else if (a.name === FOCUS_ALARM) focusDone().catch(() => {});
  });

  // Click the notification: open a new tab (this extension's page).
  browser.notifications.onClicked.addListener((id) => {
    browser.notifications.clear(id);
    browser.tabs.create({}).catch(() => {});
  });

  // "Join" opens the call. "Snooze" rings again in ten minutes.
  browser.notifications.onButtonClicked.addListener(async (id, button) => {
    browser.notifications.clear(id);
    if (!id.startsWith('ev:')) return;
    const [, evId, start] = id.split(':');
    const url = (await withMeetings([])).find((e) => e.id === evId)?.meeting?.url;
    if (url && button === 0) {
      await markJoined(evId, Number(start));
      await browser.tabs.create({ url });
      return;
    }
    const got = await browser.storage.local.get(SNOOZED);
    const list: Snoozed[] = Array.isArray(got[SNOOZED]) ? (got[SNOOZED] as Snoozed[]) : [];
    list.push({ id: evId, startMs: Number(start), at: Date.now() + SNOOZE_MIN * 60_000 });
    await browser.storage.local.set({ [SNOOZED]: list });
    const events = (await readState()).events;
    await armNext(Array.isArray(events) ? events : [], Date.now());
  });
});
