import { useEffect, useRef, useState } from 'react';
import { Maximize, Minimize, RotateCcw, RotateCw } from 'lucide-react';
import { useUI } from '@/lib/ui-store';
import { clampView, drawView, WHOLE, wholeZoom, type View } from '@/lib/image';
import { Modal } from '@/components/ui/Modal';
import { Slider } from '@/components/ui/kit';

const MAX_ZOOM = 4;

/** Rotate, move and zoom a picture inside a frame shaped like the screen. */
export function AdjustPicture({ file, view: from, onSave, onClose }: { file: Blob; view?: View; onSave: (view: View, aspect: number) => Promise<void>; onClose: () => void }) {
  const [aspect] = useState(() => innerWidth / innerHeight);
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  const [view, setView] = useState<View>(from ?? WHOLE);
  const [saving, setSaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    let gone = false;
    let made: ImageBitmap | null = null;
    createImageBitmap(file).then(
      (b) => {
        if (gone) return b.close();
        setBmp((made = b));
      },
      () => {
        if (gone) return;
        useUI.getState().showToast('Couldn’t read that image');
        close.current();
      },
    );
    return () => {
      gone = true;
      made?.close();
    };
  }, [file]);

  // First in line, so Esc closes only this and not the panel behind it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close.current();
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, []);

  const change = (f: (v: View) => View) => bmp && setView((v) => clampView(bmp, f(v), aspect));
  const least = bmp ? wholeZoom(bmp, view.turns, aspect) : 1;
  /** Zoom around the middle. */
  const zoomTo = (f: (zoom: number) => number) =>
    change((v) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(least, f(v.zoom)));
      return { ...v, zoom, x: (v.x * zoom) / v.zoom, y: (v.y * zoom) / v.zoom };
    });
  /** Move by a part of the frame. */
  const moveBy = (dx: number, dy: number) => change((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));

  useEffect(() => {
    const el = canvas.current;
    if (!el || !bmp) return;
    const w = Math.round(el.clientWidth * devicePixelRatio);
    const h = Math.round(w / aspect);
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    drawView(el.getContext('2d')!, bmp, view, aspect);
  }, [bmp, view, aspect]);

  // React's own wheel listener can't stop the page from scrolling.
  const zoomRef = useRef(zoomTo);
  zoomRef.current = zoomTo;
  useEffect(() => {
    const el = canvas.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomRef.current((z) => z * Math.exp(-e.deltaY / 600));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const turn = (by: 1 | 3) => change((v) => ({ ...WHOLE, turns: (v.turns + by) % 4 }));
  const tall = !!bmp && (view.turns % 2 ? bmp.width / bmp.height : bmp.height / bmp.width) > 1;

  const save = async () => {
    setSaving(true);
    try {
      await onSave(view, aspect);
      onClose();
    } catch (e) {
      console.error(e);
      useUI.getState().showToast('Couldn’t save that picture');
      setSaving(false);
    }
  };

  return (
    <Modal title="Adjust wallpaper" onClose={onClose} width={760}>
      <canvas
        ref={canvas}
        className="adjust-frame"
        style={{ aspectRatio: aspect, width: `min(100%, calc((100vh - 290px) * ${aspect}))` }}
        tabIndex={0}
        role="img"
        aria-label="Your picture. Drag or use the arrow keys to move it."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const r = e.currentTarget.getBoundingClientRect();
          moveBy((d.x - e.clientX) / r.width, (d.y - e.clientY) / r.height);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key];
          if (!by) return;
          e.preventDefault();
          moveBy(by[0], by[1]);
        }}
      />
      <p className="t3 text-[12.5px] text-center mt-3 mb-0">{tall ? 'This picture is tall. If it’s on its side, rotate it.' : 'Drag to move it. Scroll to zoom.'}</p>
      <div className="flex flex-wrap items-center gap-2 mt-4">
        <button type="button" className="pill" disabled={!bmp} onClick={() => turn(3)}>
          <RotateCcw size={15} /> Rotate left
        </button>
        <button type="button" className="pill" disabled={!bmp} onClick={() => turn(1)}>
          <RotateCw size={15} /> Rotate right
        </button>
        {least < 0.995 && (
          <button type="button" className="pill" onClick={() => setView((v) => ({ ...WHOLE, turns: v.turns, zoom: v.zoom < 1 ? 1 : least }))}>
            {view.zoom < 1 ? <Maximize size={15} /> : <Minimize size={15} />} {view.zoom < 1 ? 'Fill screen' : 'Whole picture'}
          </button>
        )}
        <span className="flex-1 flex justify-end">
          <Slider label="Zoom" value={Math.round(view.zoom * 100)} min={Math.floor(least * 100)} max={MAX_ZOOM * 100} unit="%" onChange={(z) => zoomTo(() => z / 100)} />
        </span>
      </div>
      <div className="flex items-center gap-2 mt-5">
        <button type="button" className="pill" disabled={!bmp} onClick={() => setView(WHOLE)}>
          Reset
        </button>
        <span className="flex-1" />
        <button type="button" className="pill" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="pill solid" disabled={!bmp || saving} onClick={save}>
          {saving ? 'Saving…' : 'Use picture'}
        </button>
      </div>
    </Modal>
  );
}
