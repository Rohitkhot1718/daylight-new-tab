import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { DOC_STYLE, recentDocs, type DocItem } from '@/lib/activity';
import { timeAgo } from '@/lib/feeds';
import { WIDGETS } from '@/lib/widgets';
import { Empty, SkeletonRows, WHead } from '@/components/ui/kit';
import type { WidgetProps } from './registry';

/** Documents opened lately, from history. */
export default function Docs({ w }: WidgetProps) {
  const [docs, setDocs] = useState<DocItem[] | null>(null);
  const meta = WIDGETS.docs;

  useEffect(() => {
    const load = () => recentDocs(24).then(setDocs).catch(() => setDocs([]));
    load();
    const onVis = () => !document.hidden && load();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const cols = w > 620 ? 2 : 1;
  return (
    <>
      <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name}>
        {docs && docs.length > 0 && <span className="text-[12px] t3">Last 30 days</span>}
      </WHead>
      {!docs ? (
        <SkeletonRows n={4} h={44} />
      ) : !docs.length ? (
        <Empty icon={<FileText size={26} />} title="No documents yet" hint="Google Docs, Sheets, Figma, Notion, GitHub PRs and Jira tickets you open will appear here." />
      ) : (
        <div className="flex-1 min-h-0 w-scroll -mx-2 pr-0.5">
          <div className="grid gap-x-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
            {docs.map((d) => {
              const st = DOC_STYLE[d.kind];
              return (
                <a key={d.url} href={d.url} className="row-hover flex items-center gap-3 px-2 py-2 min-w-0">
                  <span
                    className="shrink-0 w-[30px] h-[36px] rounded-[7px] grid place-items-end justify-center pb-1 text-[8.5px] font-extrabold uppercase tracking-wide relative overflow-hidden"
                    style={{ background: `linear-gradient(165deg, ${st.color}, color-mix(in srgb, ${st.color} 65%, #000))`, color: st.color === '#e6e6e6' || st.color === '#ffd02f' ? '#111' : '#fff' }}
                  >
                    <span className="absolute top-0 right-0 size-2.5 bg-white/40" style={{ clipPath: 'polygon(0 0, 100% 100%, 0 100%)' }} />
                    {st.label.slice(0, 5)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold truncate">{d.title}</span>
                    <span className="block text-[11.5px] t3 truncate">
                      {st.label} · {timeAgo(d.at)}
                      {d.visits > 3 ? ` · opened ${d.visits}×` : ''}
                    </span>
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
