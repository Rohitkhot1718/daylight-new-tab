/** Each entry is a host permission, so keep it short. */
export const MEDIA_MATCHES = [
  '*://*.youtube.com/*',
  '*://open.spotify.com/*',
  '*://soundcloud.com/*',
  '*://music.apple.com/*',
  '*://*.jiosaavn.com/*',
  '*://gaana.com/*',
  '*://www.deezer.com/*',
  '*://*.twitch.tv/*',
  '*://vimeo.com/*',
  '*://www.netflix.com/*',
  '*://www.primevideo.com/*',
  '*://www.hotstar.com/*',
];

export type MediaSite = 'youtube' | 'ytmusic' | 'spotify' | 'soundcloud' | 'other';

export interface MediaState {
  site: MediaSite;
  title: string;
  artist: string;
  art: string;
  playing: boolean;
  /** Seconds. */
  position: number;
  duration: number;
  canNext: boolean;
  canPrev: boolean;
  canSeek: boolean;
  ad: boolean;
}

export type MediaCommand = 'toggle' | 'next' | 'prev' | 'seek';
