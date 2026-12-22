import { DAILY_KEY, DAILY_THUMB_KEY } from './boot';

/** Bing's photo of the day, cached until the next one is out. */
export interface DailyPhoto {
  /** When the next photo is due (ms). */
  until: number;
  /** Sized for this screen (UHD only on screens that can show it). */
  url: string;
  /** The same photo, small, for previews. */
  small: string;
  title: string;
  credit: string;
  link: string;
}

export function cachedDaily(): DailyPhoto | null {
  try {
    const d = JSON.parse(localStorage.getItem(DAILY_KEY) || 'null');
    return d && d.small ? d : null; // older caches had only the 4K file
  } catch {
    return null;
  }
}

/** A 4K JPEG is 2–4 MB to download and decode on every new tab; most screens need 1920 px. */
const sizeFor = () => (screen.width * devicePixelRatio > 2200 ? 'UHD' : '1920x1080');

/** Bing says when this photo came out (UTC, YYYYMMDDHHMM); the next follows a day later. */
function nextPhotoAt(out: string): number {
  const m = out.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  const next = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + 86_400_000 : 0;
  // Not out yet on their side, or no date: look again in half an hour.
  return Math.max(next, Date.now() + 30 * 60_000);
}

export async function loadDaily(): Promise<DailyPhoto> {
  const c = cachedDaily();
  if (c && c.until > Date.now()) return c;
  const res = await fetch('https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=en-US');
  if (!res.ok) throw new Error(`Daily photo failed (${res.status})`);
  const img = (await res.json()).images?.[0];
  if (!img) throw new Error('No daily photo');
  const [title, credit] = String(img.copyright ?? '').split(/\s*\((?=©)/);
  const base = `https://www.bing.com${img.urlbase}`;
  const photo: DailyPhoto = {
    until: nextPhotoAt(String(img.fullstartdate ?? '')),
    url: `${base}_${sizeFor()}.jpg`,
    small: `${base}_400x240.jpg`,
    title: img.title || title || 'Photo of the day',
    credit: (credit ?? '').replace(/\)$/, '') || title,
    link: img.copyrightlink || 'https://www.bing.com',
  };
  localStorage.setItem(DAILY_KEY, JSON.stringify(photo));
  saveThumb(photo.small).catch(() => {});
  return photo;
}

/** Tiny blurred copy for boot.js. */
async function saveThumb(url: string) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 27;
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  localStorage.setItem(DAILY_THUMB_KEY, c.toDataURL('image/jpeg', 0.7));
}
