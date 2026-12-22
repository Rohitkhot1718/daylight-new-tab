import { useEffect, useState } from 'react';
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, MapPin, Moon, Sun, type LucideIcon } from 'lucide-react';
import { describe, searchCity } from '@/lib/weather';
import { Modal } from './Modal';
import type { WeatherLocation } from '@/lib/types';

export function iconFor(code: number, isDay = true): { Icon: LucideIcon; color: string } {
  switch (describe(code).kind) {
    case 'clear':
      return isDay ? { Icon: Sun, color: '#ffd60a' } : { Icon: Moon, color: '#e5e5ea' };
    case 'partly':
      return { Icon: isDay ? CloudSun : CloudMoon, color: '#fff' };
    case 'fog':
      return { Icon: CloudFog, color: '#fff' };
    case 'drizzle':
      return { Icon: CloudDrizzle, color: '#64d2ff' };
    case 'rain':
      return { Icon: CloudRain, color: '#64d2ff' };
    case 'snow':
      return { Icon: CloudSnow, color: '#fff' };
    case 'storm':
      return { Icon: CloudLightning, color: '#ffd60a' };
    default:
      return { Icon: Cloud, color: '#fff' };
  }
}

export function WxIcon({ code, isDay, size }: { code: number; isDay?: boolean; size: number }) {
  const { Icon, color } = iconFor(code, isDay);
  return <Icon size={size || '1.15em'} style={{ color, flexShrink: 0, filter: `drop-shadow(0 0 10px ${color}55)` }} fill={color === '#ffd60a' && Icon === Sun ? color : 'none'} strokeWidth={2} aria-hidden />;
}

export function CityPicker({ onPick, onClose }: { onPick: (l: WeatherLocation) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<WeatherLocation[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'empty'>('idle');

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      setStatus('idle');
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setStatus('loading');
      try {
        const r = await searchCity(q.trim(), ctrl.signal);
        setResults(r);
        setStatus(r.length ? 'idle' : 'empty');
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setStatus('error');
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  return (
    <Modal title="Weather location" onClose={onClose}>
      <input className="field" autoFocus placeholder="Search for a city" aria-label="City" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && results[0] && onPick(results[0])} />
      {results.length > 0 && (
        <ul className="set-group mt-3 p-0 m-0 list-none">
          {results.map((r) => (
            <li key={`${r.lat},${r.lon}`}>
              <button className="row w-full border-0 bg-transparent text-left hover:bg-white/5 !justify-start" onClick={() => onPick(r)}>
                <MapPin size={16} className="shrink-0" style={{ color: 'var(--blue)' }} />
                <span className="truncate">
                  <span className="font-semibold">{r.name}</span> <span className="t3">{r.country}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[12.5px] t3 mt-3 px-1 mb-0">
        {status === 'loading' ? 'Searching…' : status === 'empty' ? 'No matches.' : status === 'error' ? 'Search failed. Are you online?' : 'Only the city name is sent to Open-Meteo. Your location is never tracked.'}
      </p>
    </Modal>
  );
}
