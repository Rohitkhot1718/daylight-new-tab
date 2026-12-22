import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { favicon, hostOf, logoSources } from '@/lib/feeds';
import { useUI } from '@/lib/ui-store';

/** Widget title row. */
export function WHead({ Icon, tint, title, children }: { Icon: LucideIcon; tint: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="whead">
      <button
        className="wicon"
        title="Edit layout"
        aria-label="Edit layout"
        style={{ background: `linear-gradient(160deg, ${tint}, color-mix(in srgb, ${tint} 70%, #000))` }}
        onClick={() => useUI.getState().setEditing(true)}
      >
        <Icon size={15} strokeWidth={2.4} />
      </button>
      <h3>{title}</h3>
      <div className="ml-auto flex items-center gap-1 min-w-0">{children}</div>
    </div>
  );
}

export function Empty({ icon, title, hint, children }: { icon?: ReactNode; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-1.5 px-3">
      {icon && <div className="t3 mb-1">{icon}</div>}
      <div className="font-semibold text-[14px]">{title}</div>
      {hint && <div className="t3 text-[12.5px] leading-snug max-w-[260px]">{hint}</div>}
      {children && <div className="mt-2 flex gap-2 flex-wrap justify-center">{children}</div>}
    </div>
  );
}

export function SkeletonRows({ n = 4, h = 40 }: { n?: number; h?: number }) {
  return (
    <div className="flex flex-col gap-2.5 flex-1 min-h-0 overflow-hidden">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: h, opacity: 1 - i * 0.15 }} />
      ))}
    </div>
  );
}

const PALETTE = ['#ff375f', '#ff9f0a', '#30d158', '#64d2ff', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff453a'];
export const colorFor = (s: string) => PALETTE[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length];

/** Site logo. `local`: never ask Google. */
export function SiteIcon({ url, title, size = 18, className = '', local = false }: { url: string; title?: string; size?: number; className?: string; local?: boolean }) {
  const sources = local ? [favicon(url, 64)].filter(Boolean) : logoSources(url, size * 2);
  const [i, setI] = useState(0);
  const label = (title || hostOf(url) || '?').replace(/^www\./, '');
  if (i >= sources.length)
    return (
      <span
        className={`grid place-items-center rounded-[6px] font-bold text-white shrink-0 ${className}`}
        style={{ width: size, height: size, fontSize: size * 0.55, background: colorFor(label) }}
        aria-hidden
      >
        {label[0]?.toUpperCase()}
      </span>
    );
  return (
    <img
      key={sources[i]}
      src={sources[i]}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
      // Google answers 404 when it has no icon; a 16 px image is its generic globe.
      onLoad={(e) => e.currentTarget.naturalWidth < 17 && sources[i].includes('gstatic') && setI(i + 1)}
      onError={() => setI(i + 1)}
    />
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <input type="checkbox" role="switch" aria-label={label} className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

export function Group({ title, hint, children }: { title?: string; hint?: string; children: ReactNode }) {
  return (
    <section>
      {title ? <h3 className="group-title">{title}</h3> : <div className="h-5" />}
      <div className="set-group">{children}</div>
      {hint && <p className="group-hint">{hint}</p>}
    </section>
  );
}

export function Row({ label, hint, children }: { label: ReactNode; hint?: string; children?: ReactNode }) {
  return (
    <label className="row">
      <span className="flex flex-col min-w-0">
        <span>{label}</span>
        {hint && <span className="text-[12px] t3">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

/** Chips to filter a list inside a widget (fits as many as there's room for). */
export function Chips<T extends string>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 overflow-hidden min-w-0">
      {options.map((o) => (
        <button key={o.v} className="chip" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

/** A menu that pops up from a button: closes on a click outside it or Esc. */
export function usePop<T extends HTMLElement = HTMLDivElement>() {
  const [open, setOpen] = useState(false);
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [open]);
  return { open, setOpen, ref };
}

/** A slider with its value filled in the accent colour. */
export function Slider({ value, min, max, step = 1, onChange, label, unit = '' }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label: string; unit?: string }) {
  return (
    <span className="slider-row">
      <input
        type="range"
        className="slider"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output className="tabular">
        {value}
        {unit}
      </output>
    </span>
  );
}
