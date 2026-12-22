import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Clock3, Image as ImageIcon, Scaling, Move, NotebookPen, Plus, Settings2, Timer, Trash2 } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { sizeName, WIDGETS } from '@/lib/widgets';
import { removeTile, resizeTile } from '@/lib/actions';
import { STICKY_COLORS, createNote, editNote, openNotes, setSticky } from '@/lib/notes';
import { useDismiss } from '@/lib/hooks';

/** Where the menu opens, and for which widget (null: the empty board). */
export interface MenuAt {
  x: number;
  y: number;
  tile: string | null;
}

/** The right-click menu. */
export function TileMenu({ at, onClose }: { at: MenuAt; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y, ready: false });
  const tile = useApp((s) => (at.tile ? (s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]).tiles.find((t) => t.id === at.tile) : undefined));
  const sticky = useApp((s) => (at.tile ? s.stickies[at.tile] : undefined));
  const editing = useUI((s) => s.editing);
  const ui = useUI.getState;
  useDismiss(ref, true, onClose);

  // Keep it on screen: open toward the free side of the pointer.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    const left = at.x + w + 8 > innerWidth ? Math.max(8, at.x - w) : at.x;
    const top = at.y + h + 8 > innerHeight ? Math.max(8, at.y - h) : at.y;
    setPos({ left, top, ready: true });
    el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [at.x, at.y]);

  // Esc closes; scrolling or resizing the window too (the menu would be left behind).
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    const gone = () => onClose();
    document.addEventListener('keydown', key, true);
    addEventListener('resize', gone);
    addEventListener('blur', gone);
    document.addEventListener('scroll', gone, true);
    return () => {
      document.removeEventListener('keydown', key, true);
      removeEventListener('resize', gone);
      removeEventListener('blur', gone);
      document.removeEventListener('scroll', gone, true);
    };
  }, [onClose]);

  const run = (f: () => void) => () => {
    onClose();
    f();
  };

  let content: ReactNode;
  if (at.tile && !tile) content = null;
  else if (tile) {
    const meta = WIDGETS[tile.type];
    const big = Math.max(...meta.sizes.map((z) => Math.max(z.w, z.h)));
    const extra: { Icon: typeof Plus; label: string; run: () => void }[] = [];
    if (tile.type === 'notes') {
      extra.push({ Icon: Plus, label: 'New note', run: () => openNotes({ create: true }) });
      extra.push({ Icon: NotebookPen, label: 'Open Notes', run: () => openNotes() });
    }
    if (tile.type === 'sticky' && sticky?.text.trim())
      extra.push({
        Icon: NotebookPen,
        label: 'Copy to Notes',
        run: () => {
          const id = createNote();
          editNote(id, { body: sticky.text });
          openNotes({ id });
        },
      });
    if (tile.type === 'clock') extra.push({ Icon: Clock3, label: 'Clock settings', run: () => ui().openPanel('clock') });
    if (tile.type === 'timer') extra.push({ Icon: Timer, label: 'Timer settings', run: () => ui().openPanel('timer') });

    content = (
      <>
        <div className="ctx-title">{meta.name}</div>
        {tile.type === 'sticky' && (
          <div className="ctx-swatches" role="radiogroup" aria-label="Colour">
            {STICKY_COLORS.map((c) => (
              <button
                key={c.color}
                role="radio"
                aria-checked={(sticky?.color ?? STICKY_COLORS[0].color) === c.color}
                aria-label={c.name}
                title={c.name}
                style={
                  c.color === 'glass'
                    ? { background: 'rgba(255, 255, 255, 0.2)', border: '1px solid rgba(255, 255, 255, 0.45)' }
                    : { background: c.color }
                }
                // Recolour in place and stay open, so shades can be compared.
                onClick={() => setSticky(tile.id, { color: c.color })}
              />
            ))}
          </div>
        )}
        {meta.sizes.length > 1 && (
          <div className="ctx-sizes" role="radiogroup" aria-label="Size">
            {meta.sizes.map((z, i) => {
              const on = z.w === tile.w && z.h === tile.h;
              const name = sizeName(i, meta.sizes.length);
              return (
                <button key={`${z.w}x${z.h}`} role="radio" aria-checked={on} title={`Size ${name}`} aria-label={`Size ${name}`} onClick={() => resizeTile(tile.id, z)}>
                  <i style={{ width: `${(z.w / big) * 100}%`, height: `${(z.h / big) * 100}%` }} />
                  <span>{name}</span>
                </button>
              );
            })}
            <button
              role="radio"
              aria-checked={!meta.sizes.some((z) => z.w === tile.w && z.h === tile.h)}
              title="Adjust: drag the corner to any size, smaller or bigger"
              aria-label="Adjust to any size"
              onClick={run(() => useUI.setState({ adjusting: tile.id, editing: false }))}
            >
              <Scaling size={17} strokeWidth={2.2} />
              <span>Adjust</span>
            </button>
          </div>
        )}
        {(extra.length > 0 || !editing) && <div className="menu-sep" />}
        {extra.map((it) => (
          <Item key={it.label} Icon={it.Icon} label={it.label} onClick={run(it.run)} />
        ))}
        {!editing && <Item Icon={Move} label="Edit layout" k="E" onClick={run(() => ui().setEditing(true))} />}
        <div className="menu-sep" />
        <Item Icon={Trash2} label="Remove widget" danger onClick={run(() => removeTile(tile.id))} />
      </>
    );
  } else
    content = (
      <>
        <Item Icon={Plus} label="Add widget" k="W" onClick={run(() => ui().setGallery(true))} />
        {!editing && <Item Icon={Move} label="Edit layout" k="E" onClick={run(() => ui().setEditing(true))} />}
        <Item Icon={ImageIcon} label="Wallpaper" k="B" onClick={run(() => ui().openPanel('wallpaper'))} />
        <Item Icon={Settings2} label="Settings" k="," onClick={run(() => ui().openPanel())} />
      </>
    );

  if (!content) return null;
  return createPortal(
    <div
      ref={ref}
      className="ctx-menu glass strong"
      role="menu"
      style={{ left: pos.left, top: pos.top, visibility: pos.ready ? 'visible' : 'hidden' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {content}
    </div>,
    document.body,
  );
}

function Item({ Icon, label, k, danger, onClick }: { Icon: typeof Plus; label: string; k?: string; danger?: boolean; onClick: () => void }) {
  return (
    <button className={`ctx-item ${danger ? 'danger' : ''}`} role="menuitem" onClick={onClick}>
      <Icon size={15} strokeWidth={2.3} />
      {label}
      {k && <kbd className="menu-key">{k}</kbd>}
    </button>
  );
}
