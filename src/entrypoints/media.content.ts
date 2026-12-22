import { MEDIA_MATCHES, type MediaCommand, type MediaSite, type MediaState } from '@/lib/media-sites';

/** Reads and controls the media player on the page. */
export default defineContentScript({
  matches: MEDIA_MATCHES,
  runAt: 'document_idle',
  main() {
    const w = window as unknown as { __ntMedia?: boolean };
    if (w.__ntMedia) return; // injected twice (on install + by manifest)
    w.__ntMedia = true;

    browser.runtime.onMessage.addListener((msg: any, _sender, sendResponse) => {
      if (msg?.type === 'np:get') sendResponse(read());
      else if (msg?.type === 'np:cmd') {
        run(msg.cmd as MediaCommand, msg.value as number | undefined);
        setTimeout(() => sendResponse(read()), 250);
        return true;
      }
    });
  },
});

const host = location.hostname;
const site: MediaSite = host === 'music.youtube.com' ? 'ytmusic' : host.endsWith('youtube.com') ? 'youtube' : host === 'open.spotify.com' ? 'spotify' : host === 'soundcloud.com' ? 'soundcloud' : 'other';

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);

function mediaEl(): HTMLMediaElement | null {
  if (site === 'youtube') return $<HTMLVideoElement>('video.html5-main-video') ?? $('video');
  const all = Array.from(document.querySelectorAll<HTMLMediaElement>('video, audio')).filter((m) => m.duration > 0);
  return all.find((m) => !m.paused) ?? all.sort((a, b) => b.currentTime - a.currentTime)[0] ?? null;
}

const clock = (t: string | null | undefined) => {
  if (!t) return 0;
  return t
    .trim()
    .split(':')
    .map(Number)
    .reduce((acc, n) => acc * 60 + (Number.isFinite(n) ? n : 0), 0);
};

function art(meta: MediaMetadata | null): string {
  const list = meta?.artwork ?? [];
  const best = [...list].sort((a, b) => parseInt(b.sizes ?? '0') - parseInt(a.sizes ?? '0'))[0];
  if (best?.src) return best.src;
  if (site === 'youtube') {
    const v = new URLSearchParams(location.search).get('v');
    if (v) return `https://i.ytimg.com/vi/${v}/hqdefault.jpg`;
  }
  return '';
}

function read(): MediaState | null {
  const meta = navigator.mediaSession?.metadata ?? null;
  const el = mediaEl();
  const base = {
    site,
    title: meta?.title || document.title.replace(/^\(\d+\)\s*/, '').replace(/ [-–|] (YouTube|YouTube Music|Spotify|SoundCloud)$/, ''),
    artist: meta?.artist || '',
    art: art(meta),
    ad: site === 'youtube' && !!$('.ad-showing'),
  };

  if (site === 'spotify') {
    const btn = $('[data-testid="control-button-playpause"]');
    if (!btn) return null;
    const label = btn.getAttribute('aria-label') ?? '';
    return {
      ...base,
      playing: /pause/i.test(label),
      position: clock($('[data-testid="playback-position"]')?.textContent),
      duration: clock($('[data-testid="playback-duration"]')?.textContent),
      canNext: !!$('[data-testid="control-button-skip-forward"]'),
      canPrev: !!$('[data-testid="control-button-skip-back"]'),
      canSeek: false,
    };
  }

  if (site === 'soundcloud' && $('.playControls__play')) {
    return {
      ...base,
      playing: !!$('.playControls__play.playing'),
      position: clock($('.playbackTimeline__timePassed span[aria-hidden]')?.textContent),
      duration: clock($('.playbackTimeline__duration span[aria-hidden]')?.textContent),
      canNext: true,
      canPrev: true,
      canSeek: false,
    };
  }

  if (!el || !(el.duration > 0)) return null;
  if (site === 'youtube' && !location.pathname.startsWith('/watch') && !location.pathname.startsWith('/shorts')) return null;
  return {
    ...base,
    artist: base.artist || (site === 'youtube' ? ($('#owner #channel-name a')?.textContent ?? '').trim() : ''),
    playing: !el.paused,
    position: el.currentTime,
    duration: Number.isFinite(el.duration) ? el.duration : 0,
    canNext: site === 'youtube' ? !!$('.ytp-next-button') : site === 'ytmusic' ? !!$('.next-button') : false,
    canPrev: site === 'ytmusic',
    canSeek: Number.isFinite(el.duration),
  };
}

const click = (sel: string) => ($(sel) as HTMLElement | null)?.click();

function run(cmd: MediaCommand, value?: number) {
  const el = mediaEl();
  switch (site) {
    case 'spotify':
      if (cmd === 'toggle') click('[data-testid="control-button-playpause"]');
      if (cmd === 'next') click('[data-testid="control-button-skip-forward"]');
      if (cmd === 'prev') click('[data-testid="control-button-skip-back"]');
      return;
    case 'soundcloud':
      if (cmd === 'toggle') click('.playControls__play');
      if (cmd === 'next') click('.skipControl__next');
      if (cmd === 'prev') click('.skipControl__previous');
      return;
    case 'ytmusic':
      if (cmd === 'next') return click('.next-button');
      if (cmd === 'prev') return click('.previous-button');
      break;
    case 'youtube':
      if (cmd === 'next') return click('.ytp-next-button');
      break;
  }
  if (!el) return;
  if (cmd === 'toggle') el.paused ? el.play().catch(() => {}) : el.pause();
  if (cmd === 'seek' && typeof value === 'number' && Number.isFinite(el.duration)) el.currentTime = Math.max(0, Math.min(el.duration, value));
}
