import { useState } from 'react';
import { useApp } from '@/lib/store';
import { useNow } from '@/lib/hooks';
import { describe } from '@/lib/weather';
import { useWeatherFeed } from '@/lib/use-weather';
import { COLS } from '@/lib/grid';
import { pickDailyQuote } from '@/lib/quotes';
import { WxIcon } from '@/components/ui/weather-ui';
import type { ClockStyle } from '@/lib/types';
import type { WidgetProps } from './registry';

function greeting(h: number) {
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** One calm line about your day, from what's already on this device: weather and tasks. */
function useBriefing(now: Date, skipWeather: boolean): string[] {
  const name = useApp((s) => s.settings.name.trim());
  const unit = useApp((s) => (s.settings.units === 'c' ? 'C' : 'F'));
  const weather = useApp((s) => s.weather);
  const left = useApp((s) => s.todos.filter((t) => !t.done).length);
  const any = useApp((s) => s.todos.length > 0);
  const out = [`${greeting(now.getHours())}${name ? `, ${name}` : ''}`];
  const c = weather.cache;
  if (!skipWeather && c && weather.location && now.getTime() - c.fetchedAt < 3 * 3600_000)
    out.push(`${Math.round(c.data.temp)}°${unit} and ${describe(c.data.code).label.toLowerCase()} in ${weather.location.name}`);
  if (any) out.push(left ? `${left} ${left === 1 ? 'task' : 'tasks'} to go` : 'All tasks done');
  return out;
}

const DATE_FORMATS: Record<Exclude<ClockStyle['date'], 'off'>, Intl.DateTimeFormatOptions> = {
  long: { weekday: 'long', month: 'long', day: 'numeric' },
  short: { weekday: 'short', month: 'short', day: 'numeric' },
  numeric: { day: '2-digit', month: '2-digit', year: 'numeric' },
};

/** The weather beside the date: an icon and the temperature. */
function DateWeather() {
  const unit = useApp((s) => (s.settings.units === 'c' ? 'C' : 'F'));
  const { data } = useWeatherFeed();
  if (!data) return null;
  return (
    <span className="hero-wx" title={describe(data.code).label}>
      <WxIcon code={data.code} isDay={data.isDay} size={0} />
      {Math.round(data.temp)}°{unit}
    </span>
  );
}

export default function Clock({ tile, w, h }: WidgetProps) {
  const c = useApp((s) => s.settings.clock);
  const now = useNow(c.seconds ? 'second' : 'minute');
  const hour12 = useApp((s) => s.settings.hour12);
  const brief = useBriefing(now, c.weather);
  const [quoteOffset, setQuoteOffset] = useState(0);

  const parts = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: c.seconds ? '2-digit' : undefined, hour12 }).formatToParts(now);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '';
  const ss = c.seconds ? parts.find((p) => p.type === 'second')?.value : undefined;
  const ampm = hour12 && c.ampm ? parts.find((p) => p.type === 'dayPeriod')?.value : undefined;
  const date = c.date === 'off' ? '' : now.toLocaleDateString(undefined, DATE_FORMATS[c.date]);
  const align = tile.x === 0 ? 'start' : tile.x + tile.w === COLS ? 'end' : 'center';

  // Fit the width, then the height left after the date and briefing lines; then your size.
  const label = h > 150 ? Math.min(19, Math.max(13, h * 0.064)) : 12;
  const showTop = !!date || c.weather;
  const showBrief = c.greeting && h > 170 && w > 300 && brief.length > 0;
  const showQuote = c.quote !== false && h > 195 && w > 320;
  const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const quoteText = showQuote ? pickDailyQuote(dayKey, quoteOffset, c.customQuote) : '';
  const isCustomQuote = !!c.customQuote?.trim();
  const room = h - (showTop ? label * 2.4 : label * 0.6) - (showBrief ? label * 2.6 : 0) - (showQuote ? label * 2.0 : 0);
  const chars = hh.length + mm.length + 0.5 + (ampm ? 1.4 : 0) + (ss ? 1.3 : 0);
  const fit = Math.max(28, Math.min((w * 0.96) / (chars * 0.6), room * 0.94));
  const size = Math.max(24, fit * (c.size / 100));

  return (
    <div className="hero-clock" data-align={align} aria-label={`${hh}:${mm}${ampm ? ` ${ampm}` : ''}${date ? `, ${date}` : ''}`}>
      {showTop && (
        <div className="hero-date" style={{ fontSize: label }}>
          {date && <span>{date}</span>}
          {c.weather && <DateWeather />}
        </div>
      )}
      <div className="hero-time tabular" style={{ fontSize: size }} aria-hidden>
        {hh}
        <span className="hero-colon">:</span>
        {mm}
        {(ss || ampm) && (
          <span className="hero-side">
            {ss && <span className="hero-sec">{ss}</span>}
            {ampm && <span className="hero-ampm">{ampm}</span>}
          </span>
        )}
      </div>
      {showBrief && (
        <div className="hero-brief" style={{ fontSize: label * 1.05 }}>
          {brief.map((b, i) => (
            <span key={i}>{b}</span>
          ))}
        </div>
      )}
      {showQuote && (
        <button
          type="button"
          className="hero-quote"
          style={{ fontSize: Math.max(12, label * 0.84) }}
          onClick={isCustomQuote ? undefined : () => setQuoteOffset((n) => n + 1)}
          title={isCustomQuote ? undefined : 'Click for another quote'}
        >
          “{quoteText}”
        </button>
      )}
    </div>
  );
}
