import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/** Portaled to <body> so glass parents can't trap it. */
export function Modal({ title, onClose, children, width = 440, bare = false }: { title?: string; onClose: () => void; children: ReactNode; width?: number; bare?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <>
      <div className="scrim !z-[65]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className={`modal glass strong ${bare ? '!p-0' : ''}`} style={{ width: `min(${width}px, calc(100vw - 32px))` }}>
        {title && (
          <div className="modal-head">
            <h2 className="text-[20px] font-bold tracking-tight">{title}</h2>
            <button className="ctl size-8" aria-label="Close" onClick={onClose}>
              <X size={16} strokeWidth={2.5} />
            </button>
          </div>
        )}
        {/* Only the inside scrolls, so the glass frame and its rounded rim stay whole. */}
        <div className="modal-body soft-scroll">{children}</div>
      </div>
    </>,
    document.body,
  );
}
