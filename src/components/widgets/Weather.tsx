import { useState } from 'react';
import { CloudSun, MapPin, Navigation } from 'lucide-react';
import { useApp } from '@/lib/store';
import { describe } from '@/lib/weather';
import { setWeatherLocation, useWeatherFeed } from '@/lib/use-weather';
import { Empty } from '@/components/ui/kit';
import { CityPicker, WxIcon } from '@/components/ui/weather-ui';
import type { WidgetProps } from './registry';

/** Glow behind the panel that matches the sky. */
const glowOf = (code: number, isDay: boolean) => {
  const k = describe(code).kind;
  if (!isDay) return 'radial-gradient(120% 90% at 100% 0%, rgba(94,92,230,.38), transparent 60%)';
  if (k === 'clear' || k === 'partly') return 'radial-gradient(120% 90% at 100% 0%, rgba(255,190,60,.35), transparent 60%), radial-gradient(100% 80% at 0% 100%, rgba(10,132,255,.25), transparent 60%)';
  if (k === 'rain' || k === 'drizzle' || k === 'storm') return 'radial-gradient(120% 90% at 100% 0%, rgba(100,210,255,.22), transparent 60%)';
  return 'radial-gradient(120% 90% at 100% 0%, rgba(200,210,230,.18), transparent 60%)';
};

export default function Weather({ w, h }: WidgetProps) {
  const hour12 = useApp((s) => s.settings.hour12);
  const unit = useApp((s) => (s.settings.units === 'c' ? 'C' : 'F'));
  const [picking, setPicking] = useState(false);
  const { loc, data: d, failed, locating, locate: findMe } = useWeatherFeed();
  const locate = () => findMe().catch(() => setPicking(true));

  const picker = picking && (
    <CityPicker
      onClose={() => setPicking(false)}
      onPick={(l) => {
        setWeatherLocation(l);
        setPicking(false);
      }}
    />
  );

  if (!loc) {
    return (
      <>
        <Empty icon={h > 170 ? <CloudSun size={30} /> : undefined} title={locating ? 'Finding you…' : 'Weather'}>
          <button className="pill sm" disabled={locating} onClick={locate}>
            <Navigation size={12} fill="currentColor" strokeWidth={0} /> Use my location
          </button>
          <button className="pill sm" onClick={() => setPicking(true)}>
            <MapPin size={13} /> Pick a city
          </button>
        </Empty>
        {picker}
      </>
    );
  }

  const today = d?.daily[0];
  const hours = Math.max(0, Math.min(6, Math.floor((w - 40) / 54)));
  const showHourly = d && h > 170 && hours >= 3;
  const showDaily = d && h > 330;
  const fmtHour = (hr: number) => (hour12 ? `${hr % 12 || 12}${hr < 12 ? 'a' : 'p'}` : `${String(hr).padStart(2, '0')}`);

  return (
    <>
      {d && <div className="absolute inset-0 pointer-events-none" style={{ background: glowOf(d.code, d.isDay) }} />}
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button className="flex items-center gap-1.5 border-0 bg-transparent p-0 font-semibold text-[14px] min-w-0" title="Change location" onClick={() => setPicking(true)}>
            <span className="truncate">{loc.name}</span>
            <Navigation size={11} fill="currentColor" strokeWidth={0} className="shrink-0" />
          </button>
          <div className="text-[52px] font-[300] leading-none tracking-[-0.04em] tabular mt-1">{d ? `${Math.round(d.temp)}°${unit}` : '--'}</div>
        </div>
        {d && <WxIcon code={d.code} isDay={d.isDay} size={34} />}
      </div>
      <div className="relative text-[13px] font-semibold mt-1">{d ? describe(d.code).label : failed ? 'Couldn’t update' : 'Loading…'}</div>
      {today && (
        <div className="relative text-[12.5px] t2 tabular">
          H:{Math.round(today.max)}° L:{Math.round(today.min)}°
        </div>
      )}
      {showHourly && (
        <div className="relative flex justify-between mt-auto pt-3 border-t border-white/10">
          {d!.hourly.slice(0, hours).map((hr, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5 text-[12px] font-medium">
              <span className="t2">{i === 0 ? 'Now' : fmtHour(hr.hour)}</span>
              <WxIcon code={hr.code} isDay={hr.isDay} size={18} />
              <span className="tabular">{Math.round(hr.temp)}°</span>
            </div>
          ))}
        </div>
      )}
      {showDaily && (
        <div className="relative flex flex-col gap-1 mt-3">
          {d!.daily.slice(1, 6).map((day) => (
            <div key={day.date} className="flex items-center gap-3 text-[13px] h-7">
              <span className="w-10 font-medium">{new Date(`${day.date}T12:00`).toLocaleDateString(undefined, { weekday: 'short' })}</span>
              <WxIcon code={day.code} size={16} />
              <span className="ml-auto t2 tabular w-8 text-right">{Math.round(day.min)}°</span>
              <span className="w-16 h-1 rounded-full bg-gradient-to-r from-sky-400 to-amber-300 opacity-80" />
              <span className="tabular w-8">{Math.round(day.max)}°</span>
            </div>
          ))}
        </div>
      )}
      {picker}
    </>
  );
}

