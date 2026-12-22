import { useEffect, useState } from 'react';
import { useApp } from './store';
import { cacheKey, fetchWeather, FRESH_MS } from './weather';
import type { WeatherData, WeatherLocation } from './types';

/** Where you are: Chrome's location, named by BigDataCloud's free reverse geocoder. */
export function locateMe(): Promise<WeatherLocation> {
  return new Promise<GeolocationPosition>((ok, fail) =>
    navigator.geolocation.getCurrentPosition(ok, fail, { timeout: 10_000, maximumAge: 6 * 3600_000 }),
  ).then(async ({ coords }) => {
    const lat = Math.round(coords.latitude * 100) / 100;
    const lon = Math.round(coords.longitude * 100) / 100;
    let name = 'Your location';
    let country: string | undefined;
    try {
      const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
      const j = await r.json();
      name = j.city || j.locality || j.principalSubdivision || name;
      country = j.countryName || undefined;
    } catch {
      /* keep the generic name */
    }
    return { name, country, lat, lon };
  });
}

export const setWeatherLocation = (l: WeatherLocation) => useApp.getState().set((s) => ({ weather: { ...s.weather, location: l } }));

// One request at a time.
let inflight: Promise<void> | null = null;
let autoTried = false;

/** Shared weather, refreshed every 30 minutes. */
export function useWeatherFeed(enabled = true) {
  const loc = useApp((s) => s.weather.location);
  const units = useApp((s) => s.settings.units);
  const cache = useApp((s) => s.weather.cache);
  const [failed, setFailed] = useState(false);
  const [locating, setLocating] = useState(false);
  const key = loc ? cacheKey(loc, units) : '';
  const data: WeatherData | null = cache?.key === key ? cache.data : null;

  useEffect(() => {
    if (!enabled || loc || autoTried || localStorage.getItem('geo-tried')) return;
    autoTried = true;
    localStorage.setItem('geo-tried', '1');
    setLocating(true);
    locateMe()
      .then((l) => useApp.getState().set((s) => ({ weather: { ...s.weather, location: s.weather.location ?? l } })))
      .catch(() => {})
      .finally(() => setLocating(false));
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!enabled || !loc) return;
    const refresh = async () => {
      const c = useApp.getState().weather.cache;
      if ((c?.key === key && Date.now() - c.fetchedAt < FRESH_MS) || !navigator.onLine) return;
      if (!inflight)
        inflight = fetchWeather(loc, units)
          .then((d) => useApp.getState().set((s) => ({ weather: { ...s.weather, cache: { fetchedAt: Date.now(), key, data: d } } })))
          .finally(() => (inflight = null));
      try {
        await inflight;
        setFailed(false);
      } catch {
        setFailed(true);
      }
    };
    refresh();
    const onVis = () => !document.hidden && refresh();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const locate = () => {
    setLocating(true);
    return locateMe()
      .then(setWeatherLocation)
      .finally(() => setLocating(false));
  };

  return { loc, data, failed, locating, locate };
}
