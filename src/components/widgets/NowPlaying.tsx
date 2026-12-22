import { useState } from 'react';
import { ExternalLink, Music2, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { fmtTime, focusTab, livePosition, toggleMute, useMedia, useTicker, type Session } from '@/lib/media';
import { WIDGETS } from '@/lib/widgets';
import { Empty, WHead } from '@/components/ui/kit';
import type { WidgetProps } from './registry';

const SITE_NAME: Record<string, string> = { youtube: 'YouTube', ytmusic: 'YouTube Music', spotify: 'Spotify', soundcloud: 'SoundCloud' };

const QUICK = [
  { name: 'YouTube', url: 'https://www.youtube.com', color: '#ff0033' },
  { name: 'YT Music', url: 'https://music.youtube.com', color: '#ff4e45' },
  { name: 'Spotify', url: 'https://open.spotify.com', color: '#1ed760' },
];

/** Whatever is playing in your other tabs, with live progress and controls. */
export default function NowPlaying({ w, h }: WidgetProps) {
  const { sessions, command } = useMedia();
  const [pick, setPick] = useState<number | null>(null);
  const s = sessions.find((x) => x.tabId === pick) ?? sessions[0];
  useTicker(500, !!s?.state?.playing);
  const meta = WIDGETS.nowplaying;

  if (!s) {
    return (
      <>
        <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name} />
        <Empty icon={h > 210 ? <Music2 size={26} /> : undefined} title="Nothing playing" hint={h > 210 ? 'Play a video or a song in another tab and it shows up here.' : undefined}>
          <span className="flex gap-2 flex-nowrap">
            {QUICK.slice(0, w < 340 ? 2 : 3).map((q) => (
              <a key={q.name} href={q.url} className="pill sm">
                <i className="size-2 rounded-full" style={{ background: q.color }} />
                {q.name}
              </a>
            ))}
          </span>
        </Empty>
      </>
    );
  }

  const st = s.state;
  const pos = livePosition(s);
  const pct = st?.duration ? Math.min(100, (pos / st.duration) * 100) : 0;
  const tall = h > 300 && w < h * 1.25;
  const pad = h < 200 ? 16 : 20;
  const video = st?.site === 'youtube';
  // Tall: artwork on top (16:9 for videos). Compact: artwork on the left.
  const artW = tall ? (video ? Math.min(w - pad * 2, ((h - 200) * 16) / 9) : Math.min(w - pad * 2, h - 210)) : video ? Math.min(((h - pad * 2) * 4) / 3, w * 0.42) : Math.min(h - pad * 2, w * 0.36);
  const artH = tall ? (video ? (artW * 9) / 16 : artW) : video ? (artW * 3) / 4 : artW;
  const source = st ? SITE_NAME[st.site] ?? hostName(s.url) : hostName(s.url);
  const btn = h < 200 ? 32 : 40;
  // Room left for the text column; narrow columns drop the time labels so the controls fit.
  const colW = tall ? w - pad * 2 : w - pad * 2 - artW - 16;
  const showTimes = colW >= btn * 3 + 6 + 8 + 88;

  const controls = st && (
    <div className="flex items-center gap-1">
      <button className="ctl ghost" style={{ width: btn, height: btn }} aria-label="Previous" disabled={!st.canPrev} onClick={() => command(s, 'prev')}>
        <SkipBack size={btn * 0.42} fill="currentColor" strokeWidth={2.2} />
      </button>
      <button className="ctl solid" style={{ width: btn + 6, height: btn + 6 }} aria-label={st.playing ? 'Pause' : 'Play'} onClick={() => command(s, 'toggle')}>
        {st.playing ? <Pause size={btn * 0.45} fill="currentColor" strokeWidth={0} /> : <Play size={btn * 0.45} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />}
      </button>
      <button className="ctl ghost" style={{ width: btn, height: btn }} aria-label="Next" disabled={!st.canNext} onClick={() => command(s, 'next')}>
        <SkipForward size={btn * 0.42} fill="currentColor" strokeWidth={2.2} />
      </button>
    </div>
  );

  return (
    <div className="absolute inset-0 overflow-hidden">
      {st?.art && <img src={st.art} alt="" className="np-backdrop absolute inset-0 size-full object-cover scale-150 blur-[44px] opacity-60 saturate-150" />}
      <div className="np-scrim absolute inset-0 bg-black/30" />
      <div className={`relative h-full flex ${tall ? 'flex-col items-center text-center' : 'items-center'}`} style={{ padding: pad, gap: tall ? 14 : 16 }}>
        <button
          className="poster shrink-0 border-0 p-0 !rounded-[16px]"
          style={{ width: artW, height: artH }}
          onClick={() => focusTab(s)}
          title="Go to tab"
        >
          {st?.art ? <img src={st.art} alt="" /> : <div className="size-full grid place-items-center">{s.favicon ? <img src={s.favicon} alt="" className="!size-8 !object-contain" /> : <Music2 size={28} />}</div>}
        </button>
        <div className={`min-w-0 flex-1 flex flex-col justify-center ${tall ? 'w-full' : 'self-stretch'}`}>
          <div className={`flex items-center gap-1.5 text-[11.5px] font-semibold t2 ${tall ? 'justify-center' : ''}`}>
            <span className={`eq ${st && !st.playing ? 'paused' : ''}`} style={{ color: 'var(--pink)', height: 10 }}>
              <i />
              <i />
              <i />
            </span>
            <span className="truncate">
              {st?.ad ? 'Ad · ' : ''}
              {source}
            </span>
            {sessions.length > 1 && (
              <span className="flex gap-1 ml-auto shrink-0">
                {sessions.slice(0, 4).map((x) => (
                  <button key={x.tabId} aria-label={`Show ${x.state?.title ?? x.tabTitle}`} className="size-[7px] rounded-full border-0 p-0" style={{ background: x.tabId === s.tabId ? '#fff' : 'rgba(255,255,255,.3)' }} onClick={() => setPick(x.tabId)} />
                ))}
              </span>
            )}
          </div>
          <div className={`text-[15px] font-bold leading-tight mt-1 ${h < 200 ? 'truncate' : 'clamp-2'}`} title={st?.title ?? s.tabTitle}>
            {st?.title ?? s.tabTitle}
          </div>
          {st?.artist && <div className="text-[12.5px] t2 truncate">{st.artist}</div>}
          {st ? (
            <>
              <div
                className={`progress mt-2.5 ${st.canSeek ? 'seek' : ''}`}
                role="slider"
                aria-label="Playback position"
                aria-valuemin={0}
                aria-valuemax={Math.round(st.duration)}
                aria-valuenow={Math.round(pos)}
                onClick={(e) => {
                  if (!st.canSeek || !st.duration) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  command(s, 'seek', ((e.clientX - r.left) / r.width) * st.duration);
                }}
              >
                <i style={{ width: `${pct}%` }} />
              </div>
              <div className={`flex items-center text-[11px] t3 tabular mt-1.5 ${showTimes ? 'justify-between' : 'justify-center'}`}>
                {showTimes && <span className="w-10 text-left">{fmtTime(pos)}</span>}
                {controls}
                {showTimes && <span className="w-10 text-right">-{fmtTime(Math.max(0, st.duration - pos))}</span>}
              </div>
            </>
          ) : (
            <div className={`flex items-center gap-2 mt-3 ${tall ? 'justify-center' : ''}`}>
              <button className="pill sm" onClick={() => toggleMute(s)}>
                {s.muted ? <VolumeX size={14} /> : <Volume2 size={14} />} {s.muted ? 'Unmute' : 'Mute'}
              </button>
              <button className="pill sm" onClick={() => focusTab(s)}>
                <ExternalLink size={13} /> Go to tab
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const hostName = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Tab';
  }
};

export type { Session };
