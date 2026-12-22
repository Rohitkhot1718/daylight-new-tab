import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Link2, Sun, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { cachedDaily } from '@/lib/daily';
import { loadWall, saveWall, saveWebThumb, wallThumbKey } from '@/lib/image';
import { builtInFor, wallpaperPreview, wallpaperUrl, WALLPAPERS } from '@/lib/wallpapers';
import { addWall, removeWall } from '@/lib/actions';
import { uid } from '@/lib/defaults';
import type { Environment } from '@/lib/types';

/** Pick a mood's wallpaper. */
export function WallPicker({ value, onChange }: { value: Environment; onChange: (e: Environment) => void }) {
  const walls = useApp((s) => s.walls);
  const showToast = useUI((s) => s.showToast);
  const daily = cachedDaily();
  const file = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const isBuiltIn = (photo: string) => value.kind === 'web' && builtInFor(value.url)?.photo === photo;

  const keep = async (blob: Blob) => {
    const id = uid();
    await saveWall(id, blob);
    addWall(id);
    onChange({ kind: 'image', id, rev: Date.now() });
  };

  const upload = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return showToast('Please choose an image file');
    setBusy(true);
    try {
      await keep(f);
    } catch (e) {
      console.error(e);
      showToast('Couldn’t read that image');
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  };

  // Called straight from the submit so Chrome sees the click when it asks for the site.
  const fromLink = async () => {
    const url = link.trim();
    let u: URL;
    try {
      u = new URL(url);
      if (!/^https?:$/.test(u.protocol)) throw 0;
    } catch {
      return showToast('Paste a picture’s address, starting with https://');
    }
    if (/(^|\.)pinterest\.[a-z.]+$/.test(u.hostname) || u.hostname === 'pin.it')
      return showToast('That’s a pin’s page. Open the pin, right-click the picture and choose “Copy image address”.');
    const ask = browser.permissions?.request({ origins: [`${u.origin}/*`] }).catch(() => false);
    setBusy(true);
    try {
      await ask;
      const res = await fetch(url);
      const blob = await res.blob();
      if (!res.ok || !blob.type.startsWith('image/')) throw new Error('not an image');
      await keep(blob);
      setLink('');
    } catch {
      // No copy allowed: use it straight from the web, if it's a picture at all.
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        onChange({ kind: 'web', url });
        setLink('');
        showToast('Using it from the web. If the site removes it, it’ll go blank.');
      } catch {
        showToast('That link isn’t a picture. Right-click the picture and choose “Copy image address”.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onPaste={(e) => {
        const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
        if (f) {
          e.preventDefault();
          upload(f);
        }
      }}
    >
      <div className="wall-grid">
        {WALLPAPERS.map((w) => (
          <button type="button"
            key={w.id}
            className="env-tile"
            style={{ backgroundImage: `url("${wallpaperPreview(w.photo)}")` }}
            aria-pressed={isBuiltIn(w.photo)}
            onClick={() => {
              const url = wallpaperUrl(w.photo);
              saveWebThumb(url).catch(() => {});
              onChange({ kind: 'web', url });
            }}
          >
            <span>{w.name}</span>
          </button>
        ))}
        <button type="button"
          className="env-tile"
          style={{ backgroundImage: daily ? `url("${daily.small}")` : 'linear-gradient(135deg,#3a6186,#89253e)' }}
          aria-pressed={value.kind === 'daily'}
          onClick={() => onChange({ kind: 'daily' })}
        >
          <span className="flex items-center gap-1.5">
            <Sun size={13} strokeWidth={2.6} /> Photo of the day
          </span>
        </button>
      </div>

      <h3 className="group-title">Yours</h3>
      <div className="wall-grid">
        {walls.map((id) => (
          <div key={id} className="relative group">
            <SavedWall id={id} pressed={value.kind === 'image' && value.id === id} onPick={() => onChange({ kind: 'image', id, rev: Date.now() })} />
            <button type="button" className="app-del !top-1.5 !right-1.5" aria-label="Delete this wallpaper" title="Delete" onClick={() => removeWall(id)}>
              <X size={11} strokeWidth={3} />
            </button>
          </div>
        ))}
        <button type="button" className="env-tile add" onClick={() => file.current?.click()} disabled={busy}>
          <ImagePlus size={20} />
          <b>{busy ? 'Saving…' : 'Upload'}</b>
        </button>
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
      {value.kind === 'web' && !builtInFor(value.url) && <p className="group-hint">This mood uses a picture from the web: {new URL(value.url).hostname}</p>}

      {/* Not a <form>: the picker also sits inside the mood editor's form. */}
      <div className="link-field">
        <Link2 size={16} className="t3 shrink-0" />
        <input
          placeholder="Paste a picture’s link (Pinterest, anywhere) or the picture itself"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (link.trim() && !busy) fromLink();
          }}
        />
        <button type="button" className="pill sm" disabled={!link.trim() || busy} onClick={fromLink}>
          Use
        </button>
      </div>
      <p className="group-hint">
        On Pinterest: open the pin, right-click the picture, “Copy image address”, paste here. A copy is kept on this device, so it loads instantly and stays even if the pin goes.
      </p>
    </div>
  );
}

/** A saved wallpaper: its tiny copy at once, then the real thing. */
function SavedWall({ id, pressed, onPick }: { id: string; pressed: boolean; onPick: () => void }) {
  const [src, setSrc] = useState(() => localStorage.getItem(wallThumbKey(id)));
  useEffect(() => {
    let url: string | null = null;
    loadWall(id)
      .then((b) => b && setSrc((url = URL.createObjectURL(b))))
      .catch(() => {});
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return <button type="button" className="env-tile w-full" style={src ? { backgroundImage: `url("${src}")` } : undefined} aria-pressed={pressed} onClick={onPick} aria-label="Your wallpaper" />;
}
