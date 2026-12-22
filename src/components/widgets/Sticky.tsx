import { useApp } from '@/lib/store';
import { setSticky, STICKY_COLORS } from '@/lib/notes';
import type { WidgetProps } from './registry';

const IDEAS = ['Write something worth remembering', 'A thought, a list, a reminder…', 'What’s on your mind?', 'Jot it down before it’s gone'];

/** A sticky note: click and type. Right-click it for colours. Each one keeps its own text. */
export default function Sticky({ tile, w, h }: WidgetProps) {
  const note = useApp((s) => s.stickies[tile.id]);
  const text = note?.text ?? '';
  const color = note?.color ?? STICKY_COLORS[0].color;
  const isGlass = !color || color === 'glass';
  const at = note?.at;
  const size = w * h < 70000 ? 16 : 15.5;

  return (
    <div className={`sticky ${isGlass ? 'sticky-glass' : ''}`} style={isGlass ? undefined : ({ '--note': color } as React.CSSProperties)}>
      <textarea
        className="sticky-text no-scrollbar"
        style={{ fontSize: size }}
        maxLength={4000}
        aria-label="Sticky note"
        placeholder={IDEAS[tile.id.charCodeAt(tile.id.length - 1) % IDEAS.length]}
        value={text}
        onChange={(e) => setSticky(tile.id, { text: e.target.value, at: Date.now() })}
        onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
      />
      {at && <time className="sticky-date">{new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time>}
    </div>
  );
}
