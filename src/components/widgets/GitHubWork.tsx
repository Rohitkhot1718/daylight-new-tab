import { useState } from 'react';
import { Check, CircleDot, GitPullRequest, X } from 'lucide-react';
import { ago, useGitHub, type GhPR } from '@/lib/github';
import { WIDGETS } from '@/lib/widgets';
import { Empty, SkeletonRows } from '@/components/ui/kit';
import { GhConnect, GhFailed, GhHead } from './github-ui';
import type { WidgetProps } from './registry';

type Tab = 'review' | 'mine' | 'issues' | 'inbox';

function Checks({ pr }: { pr: GhPR }) {
  if (pr.draft) return <span className="gh-tag">Draft</span>;
  return (
    <>
      {pr.review === 'APPROVED' && <span className="gh-tag ok">Approved</span>}
      {pr.review === 'CHANGES_REQUESTED' && <span className="gh-tag bad">Changes</span>}
      {pr.checks && (
        <span className={`gh-check ${pr.checks.toLowerCase()}`} title={pr.checks === 'SUCCESS' ? 'Checks passing' : pr.checks === 'FAILURE' ? 'Checks failing' : 'Checks running'}>
          {pr.checks === 'SUCCESS' ? <Check size={11} strokeWidth={3} /> : pr.checks === 'FAILURE' ? <X size={11} strokeWidth={3} /> : <i />}
        </span>
      )}
    </>
  );
}

export default function GitHubWork({ w, h }: WidgetProps) {
  const s = useGitHub();
  const meta = WIDGETS.githubwork;
  const [pick, setPick] = useState<Tab | null>(null);
  const d = s.data;

  if (!s.token) return <GhConnect h={h} Icon={meta.Icon} tint={meta.tint} title="GitHub Work" />;
  if (!d) {
    return (
      <>
        <GhHead Icon={meta.Icon} tint={meta.tint} title="GitHub Work" s={s} />
        {s.status === 'error' ? <GhFailed error={s.error} /> : <SkeletonRows n={4} h={34} />}
      </>
    );
  }

  const tabs: { id: Tab; label: string; short: string; n: number }[] = [
    { id: 'review', label: 'Review', short: 'Rev', n: d.review.length },
    { id: 'mine', label: 'My PRs', short: 'PRs', n: d.mine.length },
    { id: 'issues', label: 'Issues', short: 'Iss', n: d.assigned.length },
    ...(d.notes ? [{ id: 'inbox' as const, label: 'Inbox', short: 'In', n: d.notes.length }] : []),
  ];
  // Open on the first list that has something in it, until you pick one.
  const tab: Tab = pick && tabs.some((t) => t.id === pick) ? pick : (tabs.find((t) => t.n > 0)?.id ?? 'review');

  const row = (key: string, url: string, title: string, sub: string, extra?: React.ReactNode) => (
    <a key={key} className="gh-prow" href={url} target="_blank" rel="noopener noreferrer">
      <span className="gh-pt">
        <span className="gh-t">{title}</span>
        <span className="gh-sub">{sub}</span>
      </span>
      {extra}
    </a>
  );

  let body: React.ReactNode;
  if (tab === 'review') {
    body = d.review.map((p) => row(p.url, p.url, p.title, `${p.repo} #${p.number} · ${p.author} · ${ago(p.updatedAt)}`, p.draft && <span className="gh-tag">Draft</span>));
  } else if (tab === 'mine') {
    body = d.mine.map((p) => row(p.url, p.url, p.title, `${p.repo} #${p.number} · ${ago(p.updatedAt)}`, <Checks pr={p} />));
  } else if (tab === 'issues') {
    body = d.assigned.map((i) => row(i.url, i.url, i.title, `${i.repo} #${i.number} · ${ago(i.updatedAt)}`));
  } else {
    body = (d.notes ?? []).map((n) => row(n.id, n.url, n.title, `${n.repo} · ${n.reason} · ${ago(n.updatedAt)}`));
  }
  const count = tabs.find((t) => t.id === tab)!.n;
  const empty: Record<Tab, string> = { review: 'No reviews waiting on you', mine: 'No open pull requests', issues: 'No issues assigned to you', inbox: 'Inbox zero' };

  return (
    <>
      <GhHead Icon={meta.Icon} tint={meta.tint} title="GitHub Work" s={s} />
      <div className="gh-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tab} className={t.id === tab ? 'on' : ''} onClick={() => setPick(t.id)}>
            {w >= 400 || t.id === tab ? t.label : t.short}
            {t.n > 0 && <b>{t.n}</b>}
          </button>
        ))}
      </div>
      <div className="gh-list flex-1 min-h-0 w-scroll pr-0.5">
        {count === 0 ? <Empty icon={tab === 'issues' ? <CircleDot size={24} /> : <GitPullRequest size={24} />} title={empty[tab]} /> : body}
      </div>
    </>
  );
}
