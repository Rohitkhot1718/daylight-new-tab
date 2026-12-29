import type { WeatherData, WeatherLocation } from './types';

/** Open-Meteo: free, no API key, sends CORS headers (so no host permission is needed). */

export const FRESH_MS = 30 * 60_000;

export async function searchCity(q: string, signal?: AbortSignal): Promise<WeatherLocation[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(q)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const json = await res.json();
  return (json.results ?? []).map((r: { name: string; country?: string; admin1?: string; latitude: number; longitude: number }) => ({
    name: r.name,
    country: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

/** Forecasts call a trace of rain "drizzle". Unless it's enough to notice, show the clouds instead. */
export function seenCode(code: number, wet: boolean, clouds: number): number {
  const light = (code >= 51 && code <= 55) || code === 61 || code === 80;
  if (!light || wet) return code;
  return clouds < 12 ? 0 : clouds < 38 ? 1 : clouds < 75 ? 2 : 3;
}

export async function fetchWeather(loc: WeatherLocation, units: 'c' | 'f'): Promise<WeatherData> {
  const p = new URLSearchParams({
    latitude: String(loc.lat),
    longitude: String(loc.lon),
    current: 'temperature_2m,weather_code,is_day,precipitation,cloud_cover',
    hourly: 'temperature_2m,weather_code,is_day,precipitation,precipitation_probability,cloud_cover',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,cloud_cover_mean',
    timezone: 'auto',
    forecast_days: '6',
  });
  if (units === 'f') p.set('temperature_unit', 'fahrenheit');
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${p}`);
  if (!res.ok) throw new Error(`Weather failed (${res.status})`);
  const j = await res.json();

  // Times are local to the city ("2026-12-18T14:00"), so compare them as strings.
  const times = j.hourly.time as string[];
  const nowHour = String(j.current.time).slice(0, 13);
  const start = Math.max(0, times.findIndex((t) => t.slice(0, 13) >= nowHour));
  // Some places have no chance of rain in the data: then only the amount counts.
  const likely = (chance: number | null | undefined) => (chance ?? 100) >= 40;
  // Millimetres in the last 15 minutes.
  const code = seenCode(j.current.weather_code, j.current.precipitation >= 0.1, j.current.cloud_cover);
  const hourly = times.slice(start, start + 6).map((t, k) => ({
    hour: Number(t.slice(11, 13)),
    // The first one is labelled "Now", so it matches the current weather.
    temp: k ? j.hourly.temperature_2m[start + k] : j.current.temperature_2m,
    code: k
      ? seenCode(j.hourly.weather_code[start + k], j.hourly.precipitation[start + k] >= 0.2 && likely(j.hourly.precipitation_probability?.[start + k]), j.hourly.cloud_cover[start + k])
      : code,
    isDay: j.hourly.is_day[start + k] === 1,
  }));

  return {
    temp: j.current.temperature_2m,
    code,
    isDay: j.current.is_day === 1,
    hourly,
    daily: (j.daily.time as string[]).map((date, i) => ({
      date,
      max: j.daily.temperature_2m_max[i],
      min: j.daily.temperature_2m_min[i],
      code: seenCode(j.daily.weather_code[i], j.daily.precipitation_sum[i] >= 1 && likely(j.daily.precipitation_probability_max?.[i]), j.daily.cloud_cover_mean[i]),
    })),
  };
}

export const cacheKey = (loc: WeatherLocation, units: string) => `v3|${loc.lat.toFixed(3)},${loc.lon.toFixed(3)},${units}`;

export type WeatherKind = 'clear' | 'partly' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

/** WMO weather code → label + icon family. */
export function describe(code: number): { label: string; kind: WeatherKind } {
  if (code === 0) return { label: 'Clear', kind: 'clear' };
  if (code === 1) return { label: 'Mostly Clear', kind: 'partly' };
  if (code === 2) return { label: 'Partly Cloudy', kind: 'partly' };
  if (code === 3) return { label: 'Cloudy', kind: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Foggy', kind: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', kind: 'drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: code >= 80 ? 'Showers' : 'Rain', kind: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snow', kind: 'snow' };
  if (code >= 95) return { label: 'Thunderstorms', kind: 'storm' };
  return { label: 'Cloudy', kind: 'cloud' };
}

/** Sky behind the widget, like the iPhone Weather widget. */
export function skyOf(kind: WeatherKind | null, isDay: boolean): string {
  if (!isDay) {
    if (kind === 'clear' || kind === 'partly') return 'linear-gradient(180deg, #0b1633 0%, #26365f 100%)';
    return 'linear-gradient(180deg, #1c2230 0%, #3a4356 100%)';
  }
  switch (kind) {
    case 'clear':
      return 'linear-gradient(180deg, #1d6fe0 0%, #59a8f5 100%)';
    case 'partly':
      return 'linear-gradient(180deg, #3b7dd8 0%, #7fb0e8 100%)';
    case 'rain':
    case 'drizzle':
      return 'linear-gradient(180deg, #4a5a70 0%, #74859b 100%)';
    case 'storm':
      return 'linear-gradient(180deg, #2b3242 0%, #525c70 100%)';
    case 'snow':
      return 'linear-gradient(180deg, #7890ab 0%, #aebfd2 100%)';
    case 'fog':
      return 'linear-gradient(180deg, #8592a3 0%, #b3bcc8 100%)';
    case 'cloud':
      return 'linear-gradient(180deg, #5d7590 0%, #8ea3ba 100%)';
    default:
      return 'linear-gradient(180deg, #2f7be0 0%, #6aaef3 100%)';
  }
}
