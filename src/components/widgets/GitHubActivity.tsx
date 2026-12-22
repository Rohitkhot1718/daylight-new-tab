import { useMemo } from 'react';
import { GitCommitHorizontal, Star } from 'lucide-react';
import { ago, streakOf, useGitHub } from '@/lib/github';
import { WIDGETS } from '@/lib/widgets';
import { SkeletonRows } from '@/components/ui/kit';
import { GhConnect, GhFailed, GhHead } from './github-ui';
import type { WidgetProps } from './registry';

const LEVELS = ['var(--well)', '#0e4429', '#006d32', '#26a641', '#39d353'];
const level = (n: number, max: number) => (n <= 0 ? 0 : Math.min(4, Math.ceil((n / Math.max(max, 4)) * 4)));

/** Your contribution calendar, streak and top repos. */
export default function GitHubActivity({ w, h }: WidgetProps) {
  const s = useGitHub();
  const meta = WIDGETS.githubactivity;
  const d = s.data;

  const calc = useMemo(() => {
    if (!d) return null;
    const { current, longest } = streakOf(d.days);
    const max = Math.max(0, ...d.days.map((x) => x.n));
    const today = d.days[d.days.length - 1]?.n ?? 0;
    return { current, longest, max, today };
  }, [d]);

  if (!s.token) return <GhConnect h={h} Icon={meta.Icon} tint={meta.tint} title="GitHub Activity" />;
  if (!d || !calc) {
    return (
      <>
        <GhHead Icon={meta.Icon} tint={meta.tint} title="GitHub Activity" s={s} />
        {s.status === 'error' ? <GhFailed error={s.error} /> : <SkeletonRows n={3} h={34} />}
      </>
    );
  }

  const cell = w >= 420 ? 12 : 10;
  const gap = 3;
  const inner = w - 36;
  const weeksFit = Math.max(4, Math.floor((inner + gap) / (cell + gap)));
  // Whole weeks, oldest first; the first column starts on a Sunday.
  const lead = new Date(d.days[0].date + 'T00:00:00').getDay();
  const padded = [...Array(lead).fill(null), ...d.days] as ({ date: string; n: number } | null)[];
  const weeks: ({ date: string; n: number } | null)[][] = [];
  for (let i = 0; i < padded.length; i += 7) weeks.push(padded.slice(i, i + 7));
  const shown = weeks.slice(-weeksFit);
  const showStats = h >= 150;
  const gridH = 7 * (cell + gap);
  const reposRoom = h - 44 - (showStats ? 60 : 0) - gridH - 40;
  const top = [...d.repos].sort((a, b) => b.stars - a.stars || b.pushedAt.localeCompare(a.pushedAt)).slice(0, Math.max(0, Math.min(4, Math.floor(reposRoom / 30))));
  const stat = (n: number | string, label: string) => (
    <div className="gh-stat">
      <b>{n}</b>
      <span>{label}</span>
    </div>
  );

  return (
    <>
      <GhHead Icon={meta.Icon} tint={meta.tint} title="GitHub Activity" s={s}>
        {w >= 260 && (
          <a className="gh-user" href={d.profile} target="_blank" rel="noopener noreferrer" title="Open your profile">
            @{d.login}
          </a>
        )}
      </GhHead>
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
        {showStats && (
          <div className="gh-stats">
            {stat(calc.today, 'today')}
            {stat(calc.current, calc.current === 1 ? 'day streak' : 'day streak')}
            {w >= 230 && stat(calc.longest, 'longest')}
            {w >= 300 && stat(d.total.toLocaleString(), 'this year')}
          </div>
        )}
        <div className="gh-heat" style={{ gap }} aria-label={`${d.total} contributions in the last year`}>
          {shown.map((wk, i) => (
            <div key={i} className="flex flex-col" style={{ gap }}>
              {Array.from({ length: 7 }, (_, r) => {
                const x = wk[r];
                return (
                  <i
                    key={r}
                    title={x ? `${x.n} on ${x.date}` : undefined}
                    style={{ width: cell, height: cell, background: x ? LEVELS[level(x.n, calc.max)] : 'transparent' }}
                  />
                );
              })}
            </div>
          ))}
        </div>
        {top.length > 0 && (
          <div className="gh-list">
            {top.map((r) => (
              <a key={r.full} className="gh-row" href={r.url} target="_blank" rel="noopener noreferrer">
                <i className="gh-dot" style={{ background: r.langColor }} title={r.lang || undefined} />
                <span className="gh-t">{r.name}</span>
                {r.stars > 0 && (
                  <span className="gh-m">
                    <Star size={11} /> {r.stars}
                  </span>
                )}
                <span className="gh-m">{ago(r.pushedAt)}</span>
              </a>
            ))}
          </div>
        )}
        {!showStats && (
          <div className="gh-m flex items-center gap-1">
            <GitCommitHorizontal size={12} /> {calc.today} today · {calc.current} day streak
          </div>
        )}
      </div>
    </>
  );
}
