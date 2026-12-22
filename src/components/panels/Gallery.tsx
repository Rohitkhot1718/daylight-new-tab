import { Plus } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { isMany, WIDGET_TYPES, WIDGETS } from '@/lib/widgets';
import { addWidget } from '@/lib/actions';
import { Modal } from '@/components/ui/Modal';

/** Add a widget to the current space. It drops into the first gap big enough. */
export default function Gallery() {
  const close = () => useUI.getState().setGallery(false);
  const space = useApp((s) => s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]);
  const on = new Set(space.tiles.map((t) => t.type));

  return (
    <Modal title={`Add to ${space.name}`} onClose={close} width={820}>
      <p className="t2 text-[13px] mt-0 mb-3">Click a widget to add it. It fills a gap on your screen if one fits, otherwise it goes below and the page scrolls. Right-click a widget to change its size or remove it; press E to move widgets around.</p>
      <section>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {WIDGET_TYPES.map((t) => {
            const m = WIDGETS[t];
            const alreadyOn = on.has(t) && !isMany(t);
            return (
              <button
                key={t}
                disabled={alreadyOn}
                className={`group relative text-left rounded-[20px] p-3.5 border-0 bg-white/[.06] transition-colors flex flex-col gap-2 min-h-[128px] ${
                  alreadyOn ? 'opacity-55 cursor-not-allowed' : 'hover:bg-white/[.11]'
                }`}
                onClick={() => addWidget(t) && close()}
              >
                <span className="wicon !size-9 !rounded-[12px]" style={{ background: `linear-gradient(160deg, ${m.tint}, color-mix(in srgb, ${m.tint} 65%, #000))` }}>
                  <m.Icon size={19} strokeWidth={2.2} />
                </span>
                <span className="text-[14px] font-semibold">{m.name}</span>
                <span className="text-[12px] t3 leading-snug">{m.blurb}</span>
                {alreadyOn ? (
                  <span className="absolute top-3.5 right-3.5 text-[10.5px] font-semibold t3">Added</span>
                ) : (
                  <span className="absolute bottom-3 right-3 ctl solid size-7 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Plus size={15} strokeWidth={2.6} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
    </Modal>
  );
}
