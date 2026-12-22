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

function tinyCopy(src: CanvasImageSource, w: number, h: number): string {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = Math.max(1, Math.round((h / w) * 48));
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

async function encode(file: Blob, maxW: number): Promise<{ blob: Blob; thumb: string }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxW / bmp.width);
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
  const thumb = tinyCopy(bmp, w, h);
  bmp.close();
  return { blob, thumb };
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

export async function saveWall(id: string, file: Blob): Promise<void> {
  const { blob, thumb } = await encode(file, 2560);
  await tx('readwrite', (s) => s.put(blob, wallKey(id)));
  setThumb(wallThumbKey(id), thumb);
}

export async function deleteWall(id: string) {
  localStorage.removeItem(wallThumbKey(id));
  await tx('readwrite', (s) => s.delete(wallKey(id)));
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
  const { blob } = await encode(file, 1800);
  await tx('readwrite', (s) => s.put(blob, `photo:${id}`));
}

export const deletePhoto = (id: string) => tx('readwrite', (s) => s.delete(`photo:${id}`));
