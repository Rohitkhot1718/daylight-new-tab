import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { COLS, MAX_ROWS, ROWS, drop, inBounds, overlaps, rowsOf, type Rect } from '@/lib/grid';
import { FREE_MIN, WIDGETS } from '@/lib/widgets';
import { arrange, removeTile } from '@/lib/actions';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { WIDGET_COMPONENTS } from '@/components/widgets/registry';
import type { Tile } from '@/lib/types';
import { TileMenu, type MenuAt } from './TileMenu';

/** Inside a widget, these keep their own pointer behaviour (typing, pressing, seeking). */
const NO_DRAG = 'input, textarea, select, button, a[href], label, [contenteditable], [role=slider], .md';

/** False until the first frame, so nothing animates on load. */
let booted = false;

interface Drag {
  id: string;
  mode: 'move' | 'resize';
  dx: number;
  dy: number;
  /** The cell under the pointer. */
  target: Rect;
  /** The layout after dropping here. */
  tiles: Tile[];
}

/** The widget grid of the current mood. */
export function Board() {
  const space = useApp((s) => s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]);
  const setArranging = useUI((s) => s.setArranging);
  const arranging = useUI((s) => s.arranging);
  const editing = useUI((s) => s.editing);
  const wrap = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;

  useLayoutEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gap = box.h < 520 || box.w < 1000 ? 14 : 18;
  const cw = (box.w - gap * (COLS - 1)) / COLS;
  const ch = (box.h - gap * (ROWS - 1)) / ROWS;
  const px = useCallback(
    (r: Rect) => ({ left: r.x * (cw + gap), top: r.y * (ch + gap), width: r.w * cw + (r.w - 1) * gap, height: r.h * ch + (r.h - 1) * gap }),
    [cw, ch, gap],
  );

  const dragAnywhere = useApp((s) => s.settings.dragAnywhere);
  const freeSize = useApp((s) => s.settings.freeSize);
  const adjusting = useUI((s) => s.adjusting);
  /** Any size for this widget: Free sizes are on, or it's being adjusted. */
  const isFree = (id: string) => freeSize || adjusting === id;

  // Adjusting ends with Esc, a click elsewhere, or switching mood.
  useEffect(() => {
    if (!adjusting) return;
    const stop = () => useUI.setState({ adjusting: null });
    const onDown = (e: PointerEvent) => !(e.target as HTMLElement).closest(`[data-tile="${adjusting}"]`) && stop();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stop();
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [adjusting]);
  useEffect(() => useUI.setState({ adjusting: null }), [space.id]);

  /** Start moving or resizing a widget. */
  const start = (e: React.PointerEvent, tile: Tile, mode: Drag['mode'] = 'move') => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (mode === 'move' && !editing && (!dragAnywhere || (e.target as HTMLElement).closest(NO_DRAG))) return;
    e.preventDefault(); // no text selection while dragging
    e.stopPropagation();
    let lifted = editing || mode === 'resize';
    const free = isFree(tile.id);
    const min = free ? FREE_MIN : WIDGETS[tile.type].min;
    const others = space.tiles.filter((t) => t.id !== tile.id);
    /** The size the corner is dragged to, or the nearest one with free space (any size when free, else a preset). */
    const sizeFor = (t: Tile, fw: number, fh: number, rows: number): Rect => {
      const sizes = free
        ? Array.from({ length: COLS * rows }, (_, i) => ({ w: (i % COLS) + 1, h: Math.floor(i / COLS) + 1 })).filter((z) => z.w >= min.w && z.h >= min.h)
        : WIDGETS[t.type].sizes;
      const fits = [{ w: t.w, h: t.h }, ...sizes]
        .map((z) => ({ x: t.x, y: t.y, w: z.w, h: z.h }))
        .filter((r) => inBounds(r) && r.y + r.h <= rows && !others.some((o) => overlaps(o, r)));
      return fits.reduce((a, z) => (Math.hypot(z.w - fw, z.h - fh) < Math.hypot(a.w - fw, a.h - fh) ? z : a), fits[0] ?? t);
    };
    const sx = e.clientX;
    const sy = e.clientY;
    const sc = scroller.current!;
    const st = sc.scrollTop;
    const limit = Math.min(MAX_ROWS, rowsOf(space.tiles) + 3);
    let last: PointerEvent | null = null;
    // Near the top or bottom edge, the board scrolls so a widget can be dragged further.
    let raf = 0;
    const edge = () => {
      raf = 0;
      if (!last) return;
      const r = sc.getBoundingClientRect();
      const v = last.clientY > r.bottom - 70 ? 14 : last.clientY < r.top + 50 ? -14 : 0;
      if (!v) return;
      const before = sc.scrollTop;
      sc.scrollTop += v;
      if (sc.scrollTop !== before) {
        move(last);
        raf = requestAnimationFrame(edge);
      }
    };
    const base = px(tile);
    const tiles = space.tiles;
    const lift = () => {
      lifted = true;
      // So Ctrl+Z after a drag isn't sent to a text box.
      (document.activeElement as HTMLElement | null)?.blur();
      document.documentElement.classList.add('dragging-tile');
      setArranging(true);
      setDrag({ id: tile.id, mode, dx: 0, dy: 0, tiles, target: tile });
    };
    if (lifted) lift();

    function move(ev: PointerEvent) {
      if (!lifted) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        lift();
      }
      last = ev;
      if (!raf) raf = requestAnimationFrame(edge);
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy + (sc.scrollTop - st);
      const target: Rect =
        mode === 'move'
          ? {
              x: Math.max(0, Math.min(COLS - tile.w, Math.round((base.left + dx) / (cw + gap)))),
              y: Math.max(0, Math.min(limit - tile.h, Math.round((base.top + dy) / (ch + gap)))),
              w: tile.w,
              h: tile.h,
            }
          : sizeFor(tile, (base.width + dx + gap) / (cw + gap), (base.height + dy + gap) / (ch + gap), limit);
      const prev = dragRef.current;
      const same = prev && prev.target.x === target.x && prev.target.y === target.y && prev.target.w === target.w && prev.target.h === target.h;
      const next = () => (mode === 'move' ? drop(tiles, tile, target, limit) : tiles.map((t) => (t.id === tile.id ? { ...t, ...target } : t)));
      setDrag({ id: tile.id, mode, dx, dy, target, tiles: same ? prev.tiles : next() });
    }
    const finish = () => {
      cancelAnimationFrame(raf);
      last = null;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('dragging-tile');
    };
    // The click that ends a drag shouldn't also press whatever is under the pointer.
    const eatClick = () => {
      const eat = (ev: MouseEvent) => (ev.stopPropagation(), ev.preventDefault());
      addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', eat, { capture: true }), 0);
    };
    // Esc puts the widget back; the button is still down, so its click comes later.
    function onKey(ev: KeyboardEvent) {
      if (ev.key !== 'Escape' || !lifted) return;
      finish();
      addEventListener('pointerup', eatClick, { once: true });
      setDrag(null);
      setArranging(false);
    }
    const up = () => {
      finish();
      if (!lifted) return; // just a click
      eatClick();
      const d = dragRef.current;
      const to = d?.tiles.find((t) => t.id === tile.id);
      if (d && to && (to.x !== tile.x || to.y !== tile.y || to.w !== tile.w || to.h !== tile.h))
        arrange(space.id, d.tiles, `${WIDGETS[tile.type].name} ${mode === 'move' ? 'moved' : 'resized'}`);
      setDrag(null);
      setArranging(false);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    addEventListener('keydown', onKey);
  };

  // Hidden or Zen: only the clock stays.
  const zen = useUI((s) => s.zen);
  const hide = (useApp((s) => s.settings.hideWidgets) || zen) && !editing;
  const all = drag?.tiles ?? space.tiles;
  const shown = hide ? all.filter((t) => t.type === 'clock') : all;
  const scale = useApp((s) => s.settings.text.scale) / 100;
  const ready = box.w > 0;
  useEffect(() => {
    if (ready) requestAnimationFrame(() => (booted = true));
  }, [ready]);
  // Only a mood switch slides the board in (it remounts per mood), never the first load.
  const lastSpace = useRef(space.id);
  const slideIn = useRef<string | null>(null);
  if (lastSpace.current !== space.id) {
    lastSpace.current = space.id;
    slideIn.current = space.id;
  }

  const rows = Math.min(MAX_ROWS, rowsOf(shown) + (editing ? 3 : 0));
  const height = rows * (ch + gap) - gap;

  // "More below" when widgets continue past the screen.
  const check = useCallback(() => {
    const el = scroller.current;
    setMore(!!el && el.scrollTop + el.clientHeight < el.scrollHeight - 24);
  }, []);
  useEffect(check, [check, height, box.h, space.id]);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [space.id]);

  // A widget just added below the screen: bring it into view.
  const known = useRef<{ space: string; ids: Set<string> }>({ space: space.id, ids: new Set(space.tiles.map((t) => t.id)) });
  useEffect(() => {
    const k = known.current;
    const fresh = k.space === space.id ? space.tiles.find((t) => !k.ids.has(t.id)) : undefined;
    known.current = { space: space.id, ids: new Set(space.tiles.map((t) => t.id)) };
    if (fresh) requestAnimationFrame(() => scroller.current?.querySelector(`[data-tile="${fresh.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }, [space.id, space.tiles]);

  return (
    <div ref={wrap} className="board-wrap">
      <div ref={scroller} className={`board-scroll no-scrollbar ${more ? 'more' : ''}`} onScroll={check}>
      {ready && (
        <div
          key={space.id}
          className={`board ${slideIn.current === space.id ? 'switching' : ''} ${arranging ? 'arranging' : ''} ${editing ? 'editing' : ''}`}
          style={{ '--gap': `${gap}px`, height } as CSSProperties}
          // In edit mode, a click on empty space finishes editing.
          onPointerDown={(e) => editing && e.target === e.currentTarget && useUI.getState().setEditing(false)}
          // Right-click on empty space: add a widget, edit the layout, wallpaper.
          onContextMenu={(e) => {
            if (e.target !== e.currentTarget && !(e.target as HTMLElement).closest('.grid-dots')) return;
            e.preventDefault();
            setMenu({ x: e.clientX, y: e.clientY, tile: null });
          }}
        >
          <div className="grid-dots">
            {Array.from({ length: COLS * rows }, (_, i) => (
              <div key={i} style={px({ x: i % COLS, y: Math.floor(i / COLS), w: 1, h: 1 })} />
            ))}
          </div>
          {drag && <div className="drop-ghost" style={px(drag.tiles.find((t) => t.id === drag.id) ?? drag.target)} />}
          {shown.map((t, i) => {
            const lifted = drag?.id === t.id;
            const orig = space.tiles.find((o) => o.id === t.id) ?? t;
            let style: CSSProperties = px(t);
            if (lifted) {
              const b = px(orig);
              const min = isFree(t.id) ? FREE_MIN : WIDGETS[t.type].min;
              style =
                drag.mode === 'move'
                  ? { ...b, transform: `translate(${drag.dx}px, ${drag.dy}px)` }
                  : { ...b, width: Math.max(px({ ...orig, w: min.w }).width, b.width + drag.dx), height: Math.max(px({ ...orig, h: min.h }).height, b.height + drag.dy) };
            }
            return (
              <TileView
                key={t.id}
                tile={t}
                index={i}
                style={style}
                lifted={lifted}
                editing={editing}
                // Bigger text zooms the widget's contents, so they lay out in a smaller box.
                size={t.type === 'clock' ? { w: Number(style.width), h: Number(style.height) } : { w: Number(style.width) / scale, h: Number(style.height) / scale }}
                menuOpen={menu?.tile === t.id}
                freeSize={freeSize}
                adjusting={adjusting === t.id}
                onMove={(e) => start(e, orig)}
                onResize={(e) => start(e, orig, 'resize')}
                onMenu={(e) => {
                  e.preventDefault();
                  setMenu({ x: e.clientX, y: e.clientY, tile: t.id });
                }}
              />
            );
          })}
        </div>
      )}
      </div>
      {menu && <TileMenu at={menu} onClose={() => setMenu(null)} />}
      {more && !drag && (
        <button
          className="more-below glass"
          aria-label="Scroll down"
          title="More below"
          onClick={() => scroller.current?.scrollBy({ top: scroller.current.clientHeight * 0.8, behavior: 'smooth' })}
        >
          <ChevronDown size={18} strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
}

function TileView({
  tile,
  index,
  style,
  lifted,
  editing,
  size,
  menuOpen,
  freeSize,
  adjusting,
  onMove,
  onResize,
  onMenu,
}: {
  tile: Tile;
  index: number;
  style: CSSProperties;
  lifted: boolean;
  editing: boolean;
  size: { w: number; h: number };
  menuOpen: boolean;
  freeSize: boolean;
  adjusting: boolean;
  onMove: (e: React.PointerEvent) => void;
  onResize: (e: React.PointerEvent) => void;
  onMenu: (e: React.MouseEvent) => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [enter] = useState(booted);
  const meta = WIDGETS[tile.type];
  const { C, bleed, bare, paper } = WIDGET_COMPONENTS[tile.type];
  const stickyColor = useApp((s) => (tile.type === 'sticky' ? s.stickies[tile.id]?.color : undefined));
  const isPaper = !!paper && !!stickyColor && stickyColor !== 'glass';
  const sizes = meta.sizes;

  // A gentle tilt toward the pointer: the panel feels like a physical pane of glass.
  const tilt = (e: React.PointerEvent) => {
    const el = body.current;
    if (!el || lifted || editing || bare || isPaper || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    const k = 1.6 / Math.max(1, Math.sqrt((r.width * r.height) / 90000));
    el.style.setProperty('--rx', `${(-y * k).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(x * k).toFixed(2)}deg`);
  };
  const untilt = () => {
    body.current?.style.removeProperty('--rx');
    body.current?.style.removeProperty('--ry');
  };

  return (
    <section
      data-tile={tile.id}
      className={`tile type-${tile.type} ${bare ? 'bare' : ''} ${isPaper ? 'paper' : ''} ${lifted ? 'lifted' : ''} ${menuOpen ? 'menu-on' : ''} ${adjusting ? 'adjusting' : ''}`}
      style={style}
      aria-label={meta.name}
      onPointerMove={tilt}
      onPointerLeave={untilt}
      // Text fields and links keep the browser's own menu.
      onContextMenu={(e) => {
        const t = e.target as HTMLElement;
        if (t.closest('input, textarea, select, [contenteditable]') && !t.closest('.sticky-text')) return;
        if (t.closest('a[href]') && !editing) return;
        onMenu(e);
      }}
    >
      <div
        ref={body}
        className={`tile-body ${bare || isPaper ? '' : 'glass'} ${enter ? 'enter' : ''}`}
        style={{ '--delay': `${index * 30}ms` } as CSSProperties}
        // Drag to move, any time (in edit mode the whole widget is the handle).
        onPointerDown={onMove}
      >
        <div className={`tile-content ${bleed ? 'bleed' : ''}`} inert={editing || undefined}>
          <ErrorBoundary name={meta.name}>
            <Suspense fallback={null}>
              <C tile={tile} w={size.w} h={size.h} />
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>
      {editing && (
        <>
          <button className="chrome tile-close" aria-label={`Remove ${meta.name}`} title="Remove" onClick={() => removeTile(tile.id)}>
            <X size={13} strokeWidth={3} />
          </button>
          <span className="chrome tile-name">{meta.name}</span>
        </>
      )}
      {/* Adjust (right-click → Adjust): drag the corner to any size, then Done. */}
      {adjusting && (
        <button className="chrome tile-done" onClick={() => useUI.setState({ adjusting: null })}>
          <Check size={13} strokeWidth={3} /> Done
        </button>
      )}
      {/* Resize corner */}
      {(adjusting || freeSize || (editing && sizes.length > 1)) && (
        <button
          className={`chrome resize ${editing || adjusting ? '' : 'hover-only'}`}
          aria-label={`Resize ${meta.name}`}
          title={adjusting || freeSize ? 'Drag to resize' : 'Drag to resize (snaps to its sizes)'}
          onPointerDown={onResize}
        >
          <svg viewBox="0 0 30 30" width="30" height="30" aria-hidden>
            <path d="M26 6 A20 20 0 0 1 6 26" fill="none" stroke="rgba(255,255,255,.85)" strokeWidth="4.5" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </section>
  );
}
