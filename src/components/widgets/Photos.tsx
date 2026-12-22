import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Images, Trash2 } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { uid } from '@/lib/defaults';
import { deletePhoto, loadPhoto, savePhoto } from '@/lib/image';
import { Empty } from '@/components/ui/kit';
import type { WidgetProps } from './registry';

/** Your pictures with a slow Ken Burns drift. Drop images on it or click + to add. */
export default function Photos(_: WidgetProps) {
  const ids = useApp((s) => s.photos);
  const set = useApp((s) => s.set);
  const showToast = useUI((s) => s.showToast);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [i, setI] = useState(0);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  // Only the picture on screen, the one before it (fading out) and the next are kept loaded.
  const at = ids.length ? i % ids.length : 0;
  const keep = ids.length ? [...new Set([at, at + 1, at - 1 + ids.length].map((n) => ids[n % ids.length]))].join() : '';
  const held = useRef<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    const want = keep ? keep.split(',') : [];
    const drop = Object.keys(held.current).filter((id) => !want.includes(id));
    Promise.all(want.filter((id) => !held.current[id]).map(async (id) => [id, await loadPhoto(id).catch(() => undefined)] as const)).then((pairs) => {
      if (!alive) return;
      const next = { ...held.current };
      for (const [id, blob] of pairs) if (blob) next[id] = URL.createObjectURL(blob);
      for (const id of drop) {
        URL.revokeObjectURL(next[id]);
        delete next[id];
      }
      held.current = next;
      setUrls(next);
    });
    return () => {
      alive = false;
    };
  }, [keep]);
  useEffect(
    () => () => {
      Object.values(held.current).forEach(URL.revokeObjectURL);
      held.current = {};
    },
    [],
  );

  useEffect(() => {
    if (ids.length < 2) return;
    const t = setTimeout(() => setI((n) => (n + 1) % ids.length), 8000);
    return () => clearTimeout(t);
  }, [i, ids.length]);

  const add = async (files: FileList | File[] | null) => {
    const list = Array.from(files ?? []).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    setBusy(true);
    try {
      const added: string[] = [];
      for (const f of list.slice(0, 20)) {
        const id = uid();
        await savePhoto(id, f);
        added.push(id);
      }
      set((s) => ({ photos: [...s.photos, ...added] }));
      setI(ids.length);
      showToast(`${added.length} photo${added.length > 1 ? 's' : ''} added`);
    } catch (e) {
      console.error(e);
      showToast('Couldn’t read that image');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const id = ids[i % ids.length];
    if (!id) return;
    set((s) => ({ photos: s.photos.filter((x) => x !== id) }));
    await deletePhoto(id).catch(() => {});
  };

  const current = ids.length ? ids[i % ids.length] : null;

  return (
    <div
      className="absolute inset-0 overflow-hidden flex flex-col group/photos"
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        add(e.dataTransfer.files);
      }}
    >
      {ids.map((id, k) =>
        urls[id] ? (
          <img
            key={id}
            src={urls[id]}
            alt=""
            className="absolute inset-0 size-full object-cover"
            style={{ opacity: id === current ? 1 : 0, transition: 'opacity 1.4s var(--ease)', animation: id === current ? `kb${k % 2} 9s linear both` : undefined }}
          />
        ) : null,
      )}
      <style>{`@keyframes kb0{from{transform:scale(1.04) translate(0,0)}to{transform:scale(1.14) translate(-2%,-1.5%)}}@keyframes kb1{from{transform:scale(1.14) translate(1.5%,1%)}to{transform:scale(1.04) translate(0,0)}}`}</style>
      {!ids.length && (
        <div className="relative flex-1 flex m-3 rounded-[22px]" style={{ border: '1.5px dashed rgba(255,255,255,.25)', background: over ? 'rgba(255,255,255,.08)' : undefined }}>
          <Empty icon={<Images size={28} />} title="Your photos" hint="Drop pictures here. They stay on this device.">
            <button className="pill sm" onClick={() => file.current?.click()} disabled={busy}>
              <ImagePlus size={14} /> {busy ? 'Adding…' : 'Add photos'}
            </button>
          </Empty>
        </div>
      )}
      {ids.length > 0 && (
        <>
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 to-transparent pointer-events-none" />
          <div className="absolute right-3 top-3 flex gap-1.5 opacity-0 group-hover/photos:opacity-100 transition-opacity">
            <button className="ctl size-8 !bg-black/40 backdrop-blur" aria-label="Add photos" onClick={() => file.current?.click()}>
              <ImagePlus size={15} />
            </button>
            <button className="ctl size-8 !bg-black/40 backdrop-blur" aria-label="Remove this photo" onClick={remove}>
              <Trash2 size={14} />
            </button>
          </div>
          {ids.length > 1 && (
            <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
              {ids.slice(0, 12).map((id, k) => (
                <button key={id} aria-label={`Photo ${k + 1}`} className="h-1.5 rounded-full border-0 p-0 transition-all" style={{ width: id === current ? 16 : 6, background: id === current ? '#fff' : 'rgba(255,255,255,.45)' }} onClick={() => setI(k)} />
              ))}
            </div>
          )}
          {over && <div className="absolute inset-2 rounded-[24px] grid place-items-center bg-black/40 font-semibold" style={{ border: '1.5px dashed #fff' }}>Drop to add</div>}
        </>
      )}
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
    </div>
  );
}
