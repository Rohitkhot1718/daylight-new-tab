import { useApp } from './store';
import { today } from './defaults';
import { cachedMeetings, eventsOn, fmtTime, isoOf, meetsOn, nextStart } from './events';
import { peekGitHub } from './github';

/** Your day as plain text, for the assistant. */
const shift = (iso: string, d: number) => {
  const [y, m, dd] = iso.split('-').map(Number);
  return isoOf(new Date(y, m - 1, dd + d));
};

export function gather(): string {
  const s = useApp.getState();
  const day = today();
  const h12 = s.settings.hour12;
  const now = new Date();
  const lines: string[] = [`Now: ${now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}, ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`];

  const slot = (time: string, title: string) => `${time ? fmtTime(time, h12) : 'All day'}: ${title}`;
  const seen = new Set<string>();
  const agenda = (iso: string) => {
    const out: { time: string; title: string }[] = [];
    for (const e of eventsOn(s.events ?? [], iso)) out.push({ time: e.time, title: e.title });
    for (const m of [...(s.meetings ?? []), ...cachedMeetings()]) if (meetsOn(m, iso)) out.push({ time: m.time, title: m.title });
    return out
      .filter((x) => {
        const k = `${iso}|${x.time}|${x.title}`;
        return seen.has(k) ? false : (seen.add(k), true);
      })
      .sort((a, b) => a.time.localeCompare(b.time));
  };

  const t = agenda(day);
  lines.push('', 'Today’s events and meetings:', ...(t.length ? t.map((x) => `- ${slot(x.time, x.title)}`) : ['- none']));
  const tm = agenda(shift(day, 1));
  if (tm.length) lines.push('', 'Tomorrow:', ...tm.slice(0, 4).map((x) => `- ${slot(x.time, x.title)}`));

  const soon = (s.events ?? [])
    .filter((e) => e.countdown)
    .map((e) => ({ e, at: nextStart(e, now.getTime()) }))
    .filter((x) => x.at > now.getTime() && x.at - now.getTime() < 7 * 86_400_000 && !t.some((y) => y.title === x.e.title))
    .slice(0, 3);
  if (soon.length) lines.push('', 'Countdowns this week:', ...soon.map((x) => `- ${x.e.title} (${new Date(x.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })})`));

  const open = (s.todos ?? []).filter((x) => !x.done).slice(0, 15);
  lines.push('', 'Open tasks:', ...(open.length ? open.map((x) => `- ${x.text}`) : ['- none']));

  const habits = (s.habits ?? []).filter((x) => !x.days.includes(day));
  if (habits.length) lines.push('', 'Habits not done yet today:', ...habits.slice(0, 6).map((x) => `- ${x.name}`));

  const gh = peekGitHub().data;
  if (gh) {
    const bad = gh.mine.filter((p) => p.checks === 'FAILURE' || p.review === 'CHANGES_REQUESTED');
    const parts: string[] = [];
    if (gh.review.length) parts.push('Reviews waiting on the user:', ...gh.review.slice(0, 5).map((p) => `- ${p.repo} #${p.number} ${p.title} (by ${p.author})`));
    if (bad.length) parts.push('Own pull requests that need attention (failing checks or changes requested):', ...bad.slice(0, 4).map((p) => `- ${p.repo} #${p.number} ${p.title}${p.review === 'CHANGES_REQUESTED' ? ' (changes requested)' : ' (checks failing)'}`));
    const calm = gh.mine.length - bad.length;
    if (calm > 0) parts.push(`Other open pull requests of the user: ${calm}`);
    if (gh.assigned.length) parts.push('Issues assigned to the user:', ...gh.assigned.slice(0, 4).map((i) => `- ${i.repo} #${i.number} ${i.title}`));
    if (parts.length) lines.push('', 'GitHub:', ...parts);
  }
  return lines.join('\n');
}
