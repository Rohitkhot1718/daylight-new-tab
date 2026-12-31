import { useEffect, useRef, useState } from 'react';
import { Crop, ImagePlus, Link2, Play, Sun, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { cachedDaily } from '@/lib/daily';
import { isMoving, LIVE_MAX, loadOriginal, loadStill, saveLive, saveWall, saveWebThumb, wallThumbKey, type View } from '@/lib/image';
import { builtInFor, wallpaperPreview, wallpaperUrl, WALLPAPERS } from '@/lib/wallpapers';
import { addWall, removeWall } from '@/lib/actions';
import { uid } from '@/lib/defaults';
import type { Environment } from '@/lib/types';
import { AdjustPicture } from './AdjustPicture';

const isMedia = (type: string) => /^(image|video)\//.test(type);
const VIDEO_TYPES: Record<string, string> = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };

/** Some sites send a video without saying so; then its ending tells. */
function asMedia(blob: Blob, path: string): Blob | null {
  if (isMedia(blob.type)) return blob;
  const type = VIDEO_TYPES[path.split('.').pop()?.toLowerCase() ?? ''];
  return type && !blob.type.startsWith('text/') ? new Blob([blob], { type }) : null;
}

/** Pick a mood's wallpaper. */
export function WallPicker({ value, onChange }: { value: Environment; onChange: (e: Environment) => void }) {
  const walls = useApp((s) => s.walls);
  const showToast = useUI((s) => s.showToast);
  const daily = cachedDaily();
  const file = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const isBuiltIn = (photo: string) => value.kind === 'web' && builtInFor(value.url)?.photo === photo;

  /** The picture being adjusted: a new one, or a saved one (with its id). */
  const [adjust, setAdjust] = useState<{ file: Blob; view?: View; id?: string } | null>(null);
  /** Goes up when a saved picture changes, so its tile loads again. */
  const [saves, setSaves] = useState(0);

  const keep = async (file: Blob, view: View, aspect: number, id = uid()) => {
    await saveWall(id, file, view, aspect);
    if (!walls.includes(id)) addWall(id);
    setSaves((n) => n + 1);
    onChange({ kind: 'image', id, rev: Date.now() });
  };

  const adjustSaved = async (id: string) => {
    const saved = await loadOriginal(id).catch(() => undefined);
    if (saved) setAdjust({ ...saved, id });
    else showToast('That picture is missing. Add it again.');
  };

  const TOO_BIG = 'That file is over 100 MB. Use a shorter or smaller video.';

  /** A video or a moving picture is used as it is; a still one opens the Adjust window. */
  const begin = async (f: Blob) => {
    const video = f.type.startsWith('video/');
    if (video && f.size > LIVE_MAX) return showToast(TOO_BIG);
    setBusy(true);
    try {
      if (!video && !(await isMoving(f))) return setAdjust({ file: f });
      if (f.size > LIVE_MAX) return showToast(TOO_BIG);
      const id = uid();
      await saveLive(id, f);
      addWall(id);
      onChange({ kind: 'image', id, rev: Date.now() });
    } catch (e) {
      console.error(e);
      showToast(video ? 'Chrome can’t play that video. Try an MP4 or WebM file.' : 'Couldn’t read that image');
    } finally {
      setBusy(false);
    }
  };

  const upload = (f: File | undefined) => {
    if (file.current) file.current.value = '';
    if (!f || busy) return;
    if (!isMedia(f.type)) return showToast('Please choose a picture or a video');
    void begin(f);
  };

  // Called straight from the submit so Chrome sees the click when it asks for the site.
  const fromLink = async () => {
    const url = link.trim();
    let u: URL;
    try {
      u = new URL(url);
      if (!/^https?:$/.test(u.protocol)) throw 0;
    } catch {
      return showToast('Paste the address of a picture or video, starting with https://');
    }
    if (/(^|\.)pinterest\.[a-z.]+$/.test(u.hostname) || u.hostname === 'pin.it')
      return showToast('That’s a pin’s page. Open the pin, right-click the picture and choose “Copy image address”.');
    if (/(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/.test(u.hostname)) return showToast('That’s a video’s page, not a video file. Upload an MP4 or WebM file instead.');
    const ask = browser.permissions?.request({ origins: [`${u.origin}/*`] }).catch(() => false);
    setBusy(true);
    try {
      await ask;
      const stop = new AbortController();
      const res = await fetch(url, { signal: stop.signal });
      if (Number(res.headers.get('content-length')) > LIVE_MAX) {
        stop.abort();
        return showToast(TOO_BIG);
      }
      const media = res.ok ? asMedia(await res.blob(), u.pathname) : null;
      if (!media) throw new Error('not a picture or video');
      setLink('');
      await begin(media);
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
        showToast('That link isn’t a picture or video file. For a picture, right-click it and choose “Copy image address”.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onPaste={(e) => {
        const f = [...e.clipboardData.files].find((x) => isMedia(x.type));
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
            <SavedWall key={saves} id={id} pressed={value.kind === 'image' && value.id === id} onPick={() => onChange({ kind: 'image', id, rev: Date.now() })} onAdjust={() => adjustSaved(id)} />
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
      <input ref={file} type="file" accept="image/*,video/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
      {value.kind === 'web' && !builtInFor(value.url) && <p className="group-hint">This mood uses a picture from the web: {new URL(value.url).hostname}</p>}

      {/* Not a <form>: the picker also sits inside the mood editor's form. */}
      <div className="link-field">
        <Link2 size={16} className="t3 shrink-0" />
        <input
          placeholder="Paste a link to a picture or video, or the picture itself"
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
        On Pinterest: open the pin, right-click the picture, “Copy image address”, paste here. Then you can rotate and crop it. A copy is kept on this device, so it loads instantly and stays even if the pin goes.
        For a live wallpaper, add an MP4, WebM or GIF up to 100 MB. It plays without sound and pauses when the tab is hidden.
      </p>
      {adjust && <AdjustPicture file={adjust.file} view={adjust.view} onSave={(view, aspect) => keep(adjust.file, view, aspect, adjust.id)} onClose={() => setAdjust(null)} />}
    </div>
  );
}

/** A saved wallpaper: its tiny copy at once, then the real thing. */
function SavedWall({ id, pressed, onPick, onAdjust }: { id: string; pressed: boolean; onPick: () => void; onAdjust: () => void }) {
  const [live, setLive] = useState<boolean | null>(null);
  const [src, setSrc] = useState(() => localStorage.getItem(wallThumbKey(id)));
  useEffect(() => {
    let url: string | null = null;
    loadStill(id)
      .then((w) => {
        setLive(w.live);
        if (w.blob) setSrc((url = URL.createObjectURL(w.blob)));
      })
      .catch(() => {});
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return (
    <>
      <button type="button" className="env-tile w-full" style={src ? { backgroundImage: `url("${src}")` } : undefined} aria-pressed={pressed} onClick={onPick} aria-label={live ? 'Your live wallpaper' : 'Your wallpaper'} />
      {live && (
        <span className="wall-live">
          <Play size={9} fill="currentColor" strokeWidth={0} /> Live
        </span>
      )}
      {live === false && (
        <button type="button" className="wall-adjust" title="Rotate, crop or zoom" onClick={onAdjust}>
          <Crop size={12} strokeWidth={2.4} /> Adjust
        </button>
      )}
    </>
  );
}
