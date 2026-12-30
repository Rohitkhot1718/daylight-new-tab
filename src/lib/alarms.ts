import { browser } from 'wxt/browser';
import { dueReminders, reminderId, startOf } from './events';
import type { CalEvent, Meeting, TimerState } from './types';

/** Wakes the background worker only when something is due. */

export const REMIND_ALARM = 'reminders';
export const FOCUS_ALARM = 'focus';
export const LAST = 'remind:last';
export const SNOOZED = 'remind:snoozed';
/** Upcoming meetings, saved by the new tab for the worker. */
export const MEETINGS = 'remind:meetings';
/** Meetings you joined, so they don't ring again at the start. */
export const JOINED = 'remind:joined';
/** Older missed reminders don't ring. */
export const LOOKBACK = 2 * 60 * 60_000;
const DAY = 86_400_000;

export interface Snoozed {
  /** Event id and the occurrence it was for. */
  id: string;
  startMs: number;
  at: number;
}

const usable = () => typeof browser !== 'undefined' && !!browser.alarms && !!browser.storage?.local;

/** Your events plus the saved meetings. */
export async function withMeetings(events: CalEvent[]): Promise<CalEvent[]> {
  const list = (await browser.storage.local.get(MEETINGS))[MEETINGS];
  return Array.isArray(list) ? [...events, ...(list as CalEvent[])] : events;
}

/** Keys of the meetings joined lately. */
export async function readJoined(): Promise<string[]> {
  if (!usable()) return [];
  const list = (await browser.storage.local.get(JOINED))[JOINED];
  return Array.isArray(list) ? (list as string[]) : [];
}

export async function markJoined(id: string, startMs: number): Promise<void> {
  // Opening the link long before isn't joining.
  if (!usable() || Date.now() < startMs - 31 * 60_000) return;
  await browser.storage.local.set({ [JOINED]: [...(await readJoined()), `${id}:${startMs}`].slice(-50) });
}

/** From a Join link in a widget. */
export const joinMeeting = (m: Meeting) => void (m.time && markJoined(reminderId(m), startOf({ time: m.time } as CalEvent, m.date)));

/** Set the alarm for the next ring after `from`. Looks one day ahead, then looks again. */
export async function armNext(own: CalEvent[], from: number): Promise<void> {
  const events = await withMeetings(own);
  const got = await browser.storage.local.get(SNOOZED);
  const snoozed: Snoozed[] = Array.isArray(got[SNOOZED]) ? (got[SNOOZED] as Snoozed[]) : [];
  const next = dueReminders(events, from, from + DAY)[0]?.remindAt;
  const at = Math.min(next ?? Infinity, ...snoozed.map((s) => s.at));
  if (Number.isFinite(at) || events.length) await browser.alarms.create(REMIND_ALARM, { when: Math.max(Date.now() + 500, Math.min(at, from + DAY)) });
  else await browser.alarms.clear(REMIND_ALARM);
}

/** From the new tab, when it opens and when events change. */
export async function armReminders(events: CalEvent[]): Promise<void> {
  if (!usable()) return;
  const now = Date.now();
  const set = await browser.alarms.get(REMIND_ALARM);
  // One that is due now belongs to the worker: it rings, then sets the next.
  if (set && set.scheduledTime <= now + 1000) return;
  if (set) {
    // Nothing was missed, so an event added for earlier today doesn't ring late.
    await browser.storage.local.set({ [LAST]: now });
    return armNext(events, now);
  }
  const last = (await browser.storage.local.get(LAST))[LAST];
  return armNext(events, Math.max(typeof last === 'number' ? last : now, now - LOOKBACK));
}

/** Ring when the running timer ends (or not at all when it's paused). */
export async function armFocus(t: TimerState): Promise<void> {
  if (!usable()) return;
  if (t.running && t.endsAt) await browser.alarms.create(FOCUS_ALARM, { when: Math.max(Date.now() + 500, t.endsAt) });
  else await browser.alarms.clear(FOCUS_ALARM);
}
