import { useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { browser } from 'wxt/browser';
import { recentlyClosed, recentPages, type Closed, type Visit } from '@/lib/activity';
import { hostOf, timeAgo } from '@/lib/feeds';
import { WIDGETS } from '@/lib/widgets';
import { Chips, Empty, SiteIcon, SkeletonRows, WHead } from '@/components/ui/kit';
import type { WidgetProps } from './registry';

type Tab = 'recent' | 'closed';

/** Pick up where you left off: the last sites you were on, and tabs you closed. */
export default function Recent({ w }: WidgetProps) {
  const [tab, setTab] = useState<Tab>('recent');
  const [pages, setPages] = useState<Visit[] | null>(null);
  const [closed, setClosed] = useState<Closed[] | null>(null);
  const meta = WIDGETS.recent;

  useEffect(() => {
    const load = () => {
      recentPages(16).then(setPages).catch(() => setPages([]));
      recentlyClosed().then(setClosed).catch(() => setClosed([]));
    };
    load();
    const onVis = () => !document.hidden && load();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const cols = Math.max(1, Math.min(4, Math.floor((w - 24) / 190)));
  const list = tab === 'recent' ? pages : closed;

  return (
    <>
      <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name}>
        <Chips<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { v: 'recent', l: 'Recent' },
            { v: 'closed', l: 'Closed tabs' },
          ]}
        />
      </WHead>
      {!list ? (
        <SkeletonRows n={2} h={40} />
      ) : !list.length ? (
        <Empty icon={<History size={24} />} title={tab === 'recent' ? 'No recent pages yet' : 'No closed tabs'} />
      ) : (
        <div key={tab} className="grid gap-x-2 -mx-2 flex-1 min-h-0 content-start w-scroll pr-0.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {tab === 'recent'
            ? (list as Visit[]).map((v) => (
                <a key={v.url} href={v.url} className="row-hover flex items-center gap-3 px-2 h-[50px] min-w-0">
                  <span className="size-8 rounded-[10px] bg-white/90 grid place-items-center shrink-0">
                    <SiteIcon url={v.url} title={v.title} size={18} local />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold truncate">{v.title}</span>
                    <span className="block text-[11.5px] t3 truncate">
                      {hostOf(v.url)} · {timeAgo(v.at)}
                    </span>
                  </span>
                </a>
              ))
            : (list as Closed[]).map((c) => (
                <button key={c.sessionId} className="row-hover flex items-center gap-3 px-2 h-[50px] min-w-0 text-left border-0 bg-transparent" onClick={() => browser.sessions.restore(c.sessionId)} title="Reopen">
                  <span className="size-8 rounded-[10px] bg-white/90 grid place-items-center shrink-0">
                    <SiteIcon url={c.url} title={c.title} size={18} local />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold truncate">{c.title}</span>
                    <span className="block text-[11.5px] t3 truncate">
                      {hostOf(c.url)} · {timeAgo(c.at)}
                    </span>
                  </span>
                  <RotateCcw size={14} className="t3 shrink-0" />
                </button>
              ))}
        </div>
      )}
    </>
  );
}
