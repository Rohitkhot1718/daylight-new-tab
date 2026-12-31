/** Pictures, kept as Blobs in IndexedDB. */

const DB = 'canvas-newtab';
const STORE = 'files';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** How a picture sits in its frame. */
export interface View {
  /** Quarter turns clockwise. */
  turns: number;
  /** 1 just fills the frame; less shows more of the picture. */
  zoom: number;
  /** Middle of the part on show, from the middle of the picture, in frame sizes. */
  x: number;
  y: number;
}

export const WHOLE: View = { turns: 0, zoom: 1, x: 0, y: 0 };

/** The turned picture's size, and the size of the part on show, in its own pixels. */
function measure(bmp: ImageBitmap, v: View, aspect: number) {
  const [w, h] = v.turns % 2 ? [bmp.height, bmp.width] : [bmp.width, bmp.height];
  const cw = Math.min(w, h * aspect) / v.zoom;
  return { w, h, cw, ch: cw / aspect };
}

/** Keeps the frame filled. */
export function clampView(bmp: ImageBitmap, v: View, aspect: number): View {
  const { w, h, cw, ch } = measure(bmp, v, aspect);
  const mx = Math.max(0, (w / cw - 1) / 2);
  const my = Math.max(0, (h / ch - 1) / 2);
  return { ...v, x: Math.max(-mx, Math.min(mx, v.x)), y: Math.max(-my, Math.min(my, v.y)) };
}

/** The zoom that shows the whole picture. */
export function wholeZoom(bmp: ImageBitmap, turns: number, aspect: number): number {
  const { w, h } = measure(bmp, { ...WHOLE, turns }, aspect);
  return Math.min(w, h * aspect) / Math.max(w, h * aspect);
}

/** The wallpaper is shown this much bigger than the window (.env-photo), so it can drift. */
const BLEED = 1.04 * 1.04;

/** Draws the part on show. `bleed` adds a hidden margin around it. */
export function drawView(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, bmp: ImageBitmap, v: View, aspect: number, bleed = 1) {
  const { width, height } = ctx.canvas;
  const { cw, ch } = measure(bmp, v, aspect);
  const put = (k: number, x: number, y: number) => {
    ctx.setTransform(1, 0, 0, 1, width / 2 - x * k, height / 2 - y * k);
    ctx.rotate((v.turns * Math.PI) / 2);
    ctx.scale(k, k);
    ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  };
  ctx.imageSmoothingQuality = 'high';
  // Behind it: the same picture filling the frame, blurred where there would be empty bars.
  const bars = v.zoom < 1;
  if (bars) ctx.filter = `blur(${Math.round(width * 0.025)}px) brightness(0.7)`;
  put((width / measure(bmp, { ...WHOLE, turns: v.turns }, aspect).cw) * (bars ? 1.2 : 1), 0, 0);
  ctx.filter = 'none';
  put(width / (cw * bleed), v.x * cw, v.y * ch);
}

function tinyCopy(src: CanvasImageSource, w: number, h: number): string {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = Math.max(1, Math.round((h / w) * 48));
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

async function encode(file: Blob, maxW: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxW / bmp.width);
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
  bmp.close();
  return blob;
}

const setThumb = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* the placeholder is optional */
  }
};

/** Delete every picture: wallpapers and the Photos widget's. */
export const clearPictures = () => tx('readwrite', (s) => s.clear());

/* ---- saved wallpapers ---- */

// v5 stored one photo under "wallpaper" with its thumb in "boot-thumb"; it keeps those keys.
const wallKey = (id: string) => (id === 'wallpaper' ? 'wallpaper' : `wall:${id}`);
export const wallThumbKey = (id: string) => (id === 'wallpaper' ? 'boot-thumb' : `wthumb:${id}`);

export const loadWall = (id: string) => tx<Blob | undefined>('readonly', (s) => s.get(wallKey(id)));

/** The picture as it came, and how it was adjusted. */
interface Original {
  file: Blob;
  view: View;
}

const originalKey = (id: string) => `orig:${id}`;

/** What to adjust: the original, or the saved copy of an older wallpaper. */
export async function loadOriginal(id: string): Promise<{ file: Blob; view?: View } | undefined> {
  const kept = await tx<Original | undefined>('readonly', (s) => s.get(originalKey(id)));
  if (kept) return kept;
  const file = await loadWall(id);
  return file && { file };
}

export async function saveWall(id: string, file: Blob, view: View, aspect: number): Promise<void> {
  const bmp = await createImageBitmap(file);
  const w = Math.max(1, Math.min(2560, Math.round(measure(bmp, view, aspect).cw * BLEED)));
  const canvas = new OffscreenCanvas(w, Math.max(1, Math.round(w / aspect)));
  drawView(canvas.getContext('2d')!, bmp, view, aspect, BLEED);
  bmp.close();
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
  await tx('readwrite', (s) => {
    s.put({ file, view } satisfies Original, originalKey(id));
    return s.put(blob, wallKey(id));
  });
  setThumb(wallThumbKey(id), tinyCopy(canvas, canvas.width, canvas.height));
}

/* ---- live wallpapers: a video or a moving picture, kept as it came ---- */

export const LIVE_MAX = 100 * 1024 * 1024;

const stillKey = (id: string) => `still:${id}`;

/** A wallpaper that doesn't move: a live one's still picture, or the picture itself. */
export async function loadStill(id: string): Promise<{ blob?: Blob; live: boolean }> {
  const still = await tx<Blob | undefined>('readonly', (s) => s.get(stillKey(id)));
  return still ? { blob: still, live: true } : { blob: await loadWall(id), live: false };
}

/** A GIF, WebP or PNG with more than one frame. */
export async function isMoving(file: Blob): Promise<boolean> {
  if (!/^image\/(gif|webp|png|avif)$/.test(file.type) || typeof ImageDecoder === 'undefined') return false;
  try {
    const dec = new ImageDecoder({ data: await file.arrayBuffer(), type: file.type });
    // Chrome calls every GIF animated, so count the frames.
    await Promise.all([dec.tracks.ready, dec.completed]);
    const moving = (dec.tracks.selectedTrack?.frameCount ?? 1) > 1;
    dec.close();
    return moving;
  } catch {
    return false;
  }
}

/** The first frame of a video. Throws if Chrome can't play it. */
async function firstFrame(file: Blob): Promise<ImageBitmap> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  try {
    await new Promise<void>((ok, fail) => {
      const late = setTimeout(() => fail(new Error('The video took too long to open')), 20_000);
      video.onloadeddata = () => (clearTimeout(late), ok());
      video.onerror = () => (clearTimeout(late), fail(new Error('Chrome can’t play this video')));
      video.muted = true;
      video.preload = 'auto';
      video.src = url;
    });
    // Sound only: no picture to show.
    if (!video.videoWidth) throw new Error('No picture in this video');
    return await createImageBitmap(video);
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

export async function saveLive(id: string, file: Blob): Promise<void> {
  const frame = file.type.startsWith('video/') ? await firstFrame(file) : await createImageBitmap(file);
  const k = Math.min(1, 1920 / frame.width);
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(frame.width * k)), Math.max(1, Math.round(frame.height * k)));
  canvas.getContext('2d')!.drawImage(frame, 0, 0, canvas.width, canvas.height);
  frame.close();
  const still = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
  await tx('readwrite', (s) => {
    s.put(still, stillKey(id));
    return s.put(file, wallKey(id));
  });
  setThumb(wallThumbKey(id), tinyCopy(canvas, canvas.width, canvas.height));
}

export async function deleteWall(id: string) {
  localStorage.removeItem(wallThumbKey(id));
  await tx('readwrite', (s) => {
    s.delete(originalKey(id));
    s.delete(stillKey(id));
    return s.delete(wallKey(id));
  });
}

/* ---- web wallpapers: only the tiny copy is kept here ---- */

const hash = (s: string) => [...s].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7).toString(36);
export const webThumbKey = (url: string) => `wthumb:web:${hash(url)}`;

/** Skipped if the site blocks cross-origin reads. */
export async function saveWebThumb(url: string): Promise<void> {
  const key = webThumbKey(url);
  if (localStorage.getItem(key)) return;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  await img.decode();
  setThumb(key, tinyCopy(img, img.naturalWidth, img.naturalHeight));
}

/* ---- Photos widget ---- */

export const loadPhoto = (id: string) => tx<Blob | undefined>('readonly', (s) => s.get(`photo:${id}`));

export async function savePhoto(id: string, file: File): Promise<void> {
  const blob = await encode(file, 1800);
  await tx('readwrite', (s) => s.put(blob, `photo:${id}`));
}

export const deletePhoto = (id: string) => tx('readwrite', (s) => s.delete(`photo:${id}`));
