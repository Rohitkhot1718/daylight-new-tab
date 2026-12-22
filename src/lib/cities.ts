import type { WorldClock } from './types';

/** Cities for the World Clock. */
const LIST: [string, string][] = [
  ['Bengaluru', 'Asia/Kolkata'], ['Mumbai', 'Asia/Kolkata'], ['New Delhi', 'Asia/Kolkata'], ['Pune', 'Asia/Kolkata'],
  ['Hyderabad', 'Asia/Kolkata'], ['Chennai', 'Asia/Kolkata'], ['Kolkata', 'Asia/Kolkata'],
  ['London', 'Europe/London'], ['Dublin', 'Europe/Dublin'], ['Lisbon', 'Europe/Lisbon'], ['Paris', 'Europe/Paris'],
  ['Berlin', 'Europe/Berlin'], ['Madrid', 'Europe/Madrid'], ['Rome', 'Europe/Rome'], ['Amsterdam', 'Europe/Amsterdam'],
  ['Zurich', 'Europe/Zurich'], ['Stockholm', 'Europe/Stockholm'], ['Warsaw', 'Europe/Warsaw'], ['Prague', 'Europe/Prague'],
  ['Athens', 'Europe/Athens'], ['Helsinki', 'Europe/Helsinki'], ['Kyiv', 'Europe/Kyiv'], ['Istanbul', 'Europe/Istanbul'],
  ['Moscow', 'Europe/Moscow'], ['Reykjavik', 'Atlantic/Reykjavik'],
  ['Cairo', 'Africa/Cairo'], ['Lagos', 'Africa/Lagos'], ['Nairobi', 'Africa/Nairobi'], ['Johannesburg', 'Africa/Johannesburg'],
  ['Casablanca', 'Africa/Casablanca'],
  ['Dubai', 'Asia/Dubai'], ['Abu Dhabi', 'Asia/Dubai'], ['Riyadh', 'Asia/Riyadh'], ['Doha', 'Asia/Qatar'],
  ['Tel Aviv', 'Asia/Jerusalem'], ['Tehran', 'Asia/Tehran'], ['Karachi', 'Asia/Karachi'], ['Dhaka', 'Asia/Dhaka'],
  ['Kathmandu', 'Asia/Kathmandu'], ['Colombo', 'Asia/Colombo'], ['Tashkent', 'Asia/Tashkent'],
  ['Bangkok', 'Asia/Bangkok'], ['Ho Chi Minh City', 'Asia/Ho_Chi_Minh'], ['Jakarta', 'Asia/Jakarta'],
  ['Singapore', 'Asia/Singapore'], ['Kuala Lumpur', 'Asia/Kuala_Lumpur'], ['Manila', 'Asia/Manila'],
  ['Hong Kong', 'Asia/Hong_Kong'], ['Shanghai', 'Asia/Shanghai'], ['Beijing', 'Asia/Shanghai'], ['Taipei', 'Asia/Taipei'],
  ['Seoul', 'Asia/Seoul'], ['Tokyo', 'Asia/Tokyo'],
  ['Perth', 'Australia/Perth'], ['Adelaide', 'Australia/Adelaide'], ['Brisbane', 'Australia/Brisbane'],
  ['Sydney', 'Australia/Sydney'], ['Melbourne', 'Australia/Melbourne'], ['Auckland', 'Pacific/Auckland'],
  ['Honolulu', 'Pacific/Honolulu'], ['Anchorage', 'America/Anchorage'],
  ['Los Angeles', 'America/Los_Angeles'], ['San Francisco', 'America/Los_Angeles'], ['Seattle', 'America/Los_Angeles'],
  ['Vancouver', 'America/Vancouver'], ['Phoenix', 'America/Phoenix'], ['Denver', 'America/Denver'],
  ['Chicago', 'America/Chicago'], ['Dallas', 'America/Chicago'], ['Houston', 'America/Chicago'], ['Austin', 'America/Chicago'],
  ['Mexico City', 'America/Mexico_City'], ['New York', 'America/New_York'], ['Boston', 'America/New_York'],
  ['Washington DC', 'America/New_York'], ['Atlanta', 'America/New_York'], ['Miami', 'America/New_York'],
  ['Toronto', 'America/Toronto'], ['Bogotá', 'America/Bogota'], ['Lima', 'America/Lima'], ['Santiago', 'America/Santiago'],
  ['São Paulo', 'America/Sao_Paulo'], ['Buenos Aires', 'America/Argentina/Buenos_Aires'],
  ['UTC', 'UTC'],
];

export const CITIES: WorldClock[] = LIST.map(([name, zone]) => ({ name, zone }));

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** The device's own zone, as it would be listed. */
export const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const prettyZone = (z: string) => z.split('/').pop()!.replace(/_/g, ' ');

/** Matches cities, then any time zone name. */
export function findCities(query: string, have: WorldClock[], limit = 6): WorldClock[] {
  const q = fold(query.trim());
  if (!q) return [];
  const taken = new Set(have.map((c) => `${c.name}|${c.zone}`));
  const starts: WorldClock[] = [];
  const within: WorldClock[] = [];
  for (const c of CITIES) {
    if (taken.has(`${c.name}|${c.zone}`)) continue;
    const n = fold(c.name);
    if (n.startsWith(q)) starts.push(c);
    else if (n.includes(q) || fold(c.zone).includes(q)) within.push(c);
  }
  const out = [...starts, ...within];
  if (out.length < limit) {
    let zones: string[] = [];
    try {
      zones = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
    } catch {
      /* older Chrome */
    }
    const seen = new Set(out.map((c) => c.zone));
    for (const z of zones) {
      if (seen.has(z) || !fold(z.replace(/_/g, ' ')).includes(q)) continue;
      const c = { name: prettyZone(z), zone: z };
      if (!taken.has(`${c.name}|${c.zone}`)) out.push(c);
    }
  }
  return out.slice(0, limit);
}

/** The zone's UTC offset in minutes at a moment (so +5:30 is 330). */
export function offsetMin(zone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}

/** "+5:30", "−8", or "Same time", relative to this device. */
export function diffLabel(zone: string, at: Date): string {
  const d = offsetMin(zone, at) - -at.getTimezoneOffset();
  if (d === 0) return 'Same time';
  const a = Math.abs(d);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return `${d < 0 ? '−' : '+'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}h`;
}
