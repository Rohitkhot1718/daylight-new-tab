import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useUI } from '@/lib/ui-store';
import { hostOf } from '@/lib/feeds';
import { asUrl } from '@/lib/search';
import { SiteIcon } from './kit';

/** An editable list of sites. */
export function SiteList({ urls, max, onChange }: { urls: string[]; max: number; onChange: (urls: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const u = asUrl(draft) ?? (draft.trim() ? `https://${draft.trim()}` : '');
    if (!u) return;
    if (urls.length >= max) return useUI.getState().showToast(`This list holds ${max} sites.`);
    onChange([...urls, u]);
    setDraft('');
  };
  return (
    <>
      {urls.map((u, i) => (
        <div key={u + i} className="flex items-center gap-2 h-8 shrink-0 text-[13px] min-w-0">
          <SiteIcon url={u} size={16} />
          <span className="truncate flex-1" title={u}>
            {hostOf(u)}
          </span>
          <button type="button" className="ctl ghost size-6" aria-label={`Remove ${hostOf(u)}`} onClick={() => onChange(urls.filter((_, k) => k !== i))}>
            <X size={12} />
          </button>
        </div>
      ))}
      <form
        className="flex gap-1.5 mt-1"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input className="field !h-8 text-[13px]" placeholder="Add a site…" aria-label="Add a site" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="ctl size-8 shrink-0" aria-label="Add">
          <Plus size={15} />
        </button>
      </form>
    </>
  );
}
