/** Built-in wallpapers from Unsplash. */
export const WALLPAPERS = [
  { id: 'mist', name: 'Misty forest', photo: '1418065460487-3e41a6c84dc5' },
  { id: 'lake', name: 'Mirror lake', photo: '1493246507139-91e8fad9978e' },
  { id: 'clouds', name: 'Above the clouds', photo: '1506905925346-21bda4d32df4' },
  { id: 'peaks', name: 'Starry peaks', photo: '1519681393784-d120267933ba' },
  { id: 'sail', name: 'Night sail', photo: '1534447677768-be436bb09401' },
  { id: 'dusk', name: 'Ocean dusk', photo: '1475924156734-496f6cac6ec1' },
  { id: 'city', name: 'City lights', photo: '1514565131-fce0801e5785' },
  { id: 'orbit', name: 'Earth from orbit', photo: '1446776811953-b23d57bd21aa' },
] as const;

const BASE = 'https://images.unsplash.com/photo-';

/** Sharp on this screen without fetching more pixels than it has. */
const width = () => (typeof screen !== 'undefined' && screen.width * devicePixelRatio > 2200 ? 2560 : 1920);

export const wallpaperUrl = (photo: string, w = width()) => `${BASE}${photo}?w=${w}&q=80&auto=format&fit=crop`;
export const wallpaperPreview = (photo: string) => `${BASE}${photo}?w=360&h=220&q=60&auto=format&fit=crop`;

/** Which built-in wallpaper a web environment is, if any. */
export const builtInFor = (url: string) => WALLPAPERS.find((w) => url.startsWith(BASE + w.photo));
