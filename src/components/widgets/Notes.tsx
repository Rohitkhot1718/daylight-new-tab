import { Plus, Star } from 'lucide-react';
import { useApp } from '@/lib/store';
import { WIDGETS } from '@/lib/widgets';
import { openNotes, ordered, snippetOf, titleOf, when } from '@/lib/notes';
import { WHead } from '@/components/ui/kit';
import type { WidgetProps } from './registry';

export default function Notes({ w }: WidgetProps) {
  const notes = useApp((s) => s.notes);
  const hour12 = useApp((s) => s.settings.hour12);
  const meta = WIDGETS.notes;
  const small = w < 260;
  const list = ordered(notes);

  return (
    <>
      <WHead Icon={meta.Icon} tint={meta.tint} title={<button className="nw-title" onClick={() => openNotes()}>Notes</button>}>
        {notes.length > 0 && <span className="t3 text-[12px] tabular mr-1">{notes.length}</span>}
        <button className="ctl size-7" aria-label="New note" title="New note" onClick={() => openNotes({ create: true })}>
          <Plus size={15} strokeWidth={2.6} />
        </button>
      </WHead>
      {list.length ? (
        <ul className="nw-list w-scroll flex-1 min-h-0 pr-0.5">
          {list.map((n, i) => (
            <li key={n.id} style={{ animationDelay: `${i * 40}ms` }}>
              <button className="nw-note" title={`Open “${titleOf(n)}”`} onClick={() => openNotes({ id: n.id })}>
                <span className="nw-row">
                  <b>{titleOf(n)}</b>
                  {n.star && <Star className="nw-star" size={11} fill="currentColor" strokeWidth={0} aria-label="Starred" />}
                  <time>{when(n.at, hour12)}</time>
                </span>
                {!small && <span className="nw-snip">{snippetOf(n) || 'No more text'}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button className="nw-empty" onClick={() => openNotes({ create: true })}>
          <span>No notes yet</span>
          <span className="t3">Click to write one</span>
        </button>
      )}
    </>
  );
}
