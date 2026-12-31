import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Clock as ClockIcon,
  Download,
  MapPin,
  Navigation,
  Type,
  Eye,
  Heart,
  Image as ImageIcon,
  Keyboard,
  Layers,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  SlidersHorizontal,
  Timer,
  Trash2,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useApp, resetAll, snapshot } from '@/lib/store';
import { useUI, type PanelTab } from '@/lib/ui-store';
import { REGIONS } from '@/lib/regions';
import { cachedDaily } from '@/lib/daily';
import { loadStill } from '@/lib/image';
import { SiteList } from '@/components/ui/SiteList';
import { migrate, MAX_MOODS } from '@/lib/migrate';
import { reset as resetTimer } from '@/lib/timer';
import { setEnv } from '@/lib/actions';
import { engineList, findEngine } from '@/lib/search';
import { SCENE_PREVIEW } from '@/lib/scenes';
import { builtInFor, wallpaperPreview } from '@/lib/wallpapers';
import { defaultClock, defaultLook, defaultText, uid } from '@/lib/defaults';
import { FONTS, fontFamily } from '@/lib/fonts';
import { wallColors } from '@/lib/palette';
import { setWeatherLocation, useWeatherFeed } from '@/lib/use-weather';
import { describe } from '@/lib/weather';
import { CityPicker, WxIcon } from '@/components/ui/weather-ui';
import { Group, Row, Seg, SiteIcon, Slider, Switch } from '@/components/ui/kit';
import { SPACE_ICONS } from '@/components/shell/mood-icons';
import { WallPicker } from './WallPicker';
import { AiSettings } from './AiSettings';
import { CalendarSettings } from './CalendarSettings';
import type { ClockStyle, Environment, FontId, Interests, Look, TextStyle, TimerSettings } from '@/lib/types';

const SECTIONS: { id: PanelTab; label: string; Icon: LucideIcon; blurb: string }[] = [
  { id: 'general', label: 'General', Icon: SlidersHorizontal, blurb: 'You, your apps and the basics.' },
  { id: 'appearance', label: 'Appearance', Icon: Palette, blurb: 'How widgets sit on your wallpaper: blur, glass, corners and colour.' },
  { id: 'clock', label: 'Clock', Icon: ClockIcon, blurb: 'Font, size, colour and what sits around the time. Weather too.' },
  { id: 'text', label: 'Fonts & text', Icon: Type, blurb: 'The font and text size of your widgets and the bar.' },
  { id: 'wallpaper', label: 'Wallpaper', Icon: ImageIcon, blurb: 'Each mood can have its own.' },
  { id: 'search', label: 'Search', Icon: Search, blurb: 'Pick an engine here or from the bar. Add any site that has search.' },
  { id: 'moods', label: 'Moods', Icon: Layers, blurb: 'Up to 9. Keys 1–9 switch, or scroll over the mood button.' },
  { id: 'foryou', label: 'For You', Icon: Heart, blurb: 'Your country and regional apps.' },
  { id: 'timer', label: 'Focus timer', Icon: Timer, blurb: 'Session lengths for the Focus Timer widget.' },
  { id: 'calendars', label: 'Calendars', Icon: CalendarDays, blurb: 'Show your meetings in the Calendar and Meetings widgets.' },
  { id: 'ai', label: 'AI', Icon: Sparkles, blurb: 'Enter your provider, base URL, key and model.' },
  { id: 'shortcuts', label: 'Shortcuts', Icon: Keyboard, blurb: 'Everything is a key away.' },
  { id: 'data', label: 'Backup & privacy', Icon: Download, blurb: 'Your data stays on this device.' },
];

/** Settings: a window with sections down the left, like a system settings app. */
export default function Settings() {
  const open = useUI((s) => s.panelOpen);
  const tab = useUI((s) => s.panelTab);
  const close = useUI((s) => s.closePanel);
  const openTab = useUI((s) => s.openPanel);
  const [peek, setPeek] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [tab]);
  if (!open) return null;
  const sec = SECTIONS.find((x) => x.id === tab) ?? SECTIONS[0];
  const canPeek = tab === 'appearance' || tab === 'wallpaper' || tab === 'clock' || tab === 'text';

  return (
    <>
      <div className={`scrim ${peek ? 'peek' : ''}`} onClick={close} />
      <div className={`settings glass strong ${peek ? 'peek' : ''}`} role="dialog" aria-modal="true" aria-label="Settings">
        <nav className="settings-nav" aria-label="Settings sections">
          <h2>Settings</h2>
          {SECTIONS.map((x) => (
            <button key={x.id} aria-current={x.id === sec.id} onClick={() => openTab(x.id)}>
              <x.Icon size={17} strokeWidth={2.2} />
              {x.label}
            </button>
          ))}
        </nav>
        <section className="settings-main">
          <header className="settings-head">
            <div className="min-w-0">
              <h3>{sec.label}</h3>
              <p>{sec.blurb}</p>
            </div>
            {canPeek && (
              <button
                className="pill sm glass-pill"
                title="Hold to see your new tab"
                onPointerDown={() => setPeek(true)}
                onPointerUp={() => setPeek(false)}
                onPointerLeave={() => setPeek(false)}
              >
                <Eye size={15} /> Hold to peek
              </button>
            )}
            <button className="ctl size-9" aria-label="Close" onClick={close}>
              <X size={17} strokeWidth={2.4} />
            </button>
          </header>
          <div ref={body} className="settings-body soft-scroll">
            {sec.id === 'general' && <General />}
            {sec.id === 'appearance' && <Appearance />}
            {sec.id === 'clock' && <ClockPage />}
            {sec.id === 'text' && <TextPage />}
            {sec.id === 'wallpaper' && <Wallpaper />}
            {sec.id === 'search' && <SearchSettings />}
            {sec.id === 'moods' && <Moods />}
            {sec.id === 'foryou' && <ForYou />}
            {sec.id === 'timer' && <TimerSettingsPage />}
            {sec.id === 'calendars' && <CalendarSettings />}
            {sec.id === 'ai' && <AiSettings />}
            {sec.id === 'shortcuts' && <Shortcuts />}
            {sec.id === 'data' && <Data />}
          </div>
        </section>
      </div>
    </>
  );
}

/* ---------- General ---------- */

function General() {
  const s = useApp((st) => st.settings);
  const setS = useApp((st) => st.setSettings);
  const set = useApp((st) => st.set);
  const launch = useApp((st) => st.launch);
  return (
    <>
      <Group title="You">
        <Row label="Your name" hint="For the greeting under the clock">
          <input className="field !w-44 !h-9" placeholder="Name" value={s.name} maxLength={40} onChange={(e) => setS({ name: e.target.value })} />
        </Row>
        <Row label="Tab name" hint="What the browser tab says">
          <input className="field !w-44 !h-9" placeholder="New Tab" value={s.tabTitle} maxLength={40} onChange={(e) => setS({ tabTitle: e.target.value })} />
        </Row>
      </Group>
      <Group title="Apps">
        <Row label="Open apps in a new tab" hint="Keeps this page open behind them">
          <Switch checked={s.appsNewTab} onChange={(v) => setS({ appsNewTab: v })} />
        </Row>
        <Row label="Most visited in Apps" hint="Your top sites, from Chrome, in the Apps launcher">
          <Switch checked={s.dockTopSites} onChange={(v) => setS({ dockTopSites: v })} />
        </Row>
      </Group>
      <Group title="Widgets">
        <Row label="Widget sizes" hint={s.freeSize ? 'Drag a widget’s corner to make it any size' : 'Each widget comes in a few sizes. Right-click one to pick'}>
          <Seg
            value={s.freeSize ? 'free' : 'preset'}
            options={[
              { v: 'preset', l: 'Preset' },
              { v: 'free', l: 'Free' },
            ]}
            onChange={(v) => setS({ freeSize: v === 'free' })}
          />
        </Row>
        <Row label="Drag to move without editing" hint="Press on an empty part of a widget and move it. Off: only in Edit layout (E)">
          <Switch checked={s.dragAnywhere} onChange={(v) => setS({ dragAnywhere: v })} />
        </Row>
      </Group>
      <Group title="Quiet">
        <Row label="Hide widgets" hint="Only the clock stays. H toggles it">
          <Switch checked={s.hideWidgets} onChange={(v) => setS({ hideWidgets: v })} />
        </Row>
        <Row label="Night" hint="Dims the wallpaper and widgets until you point at them. N toggles it">
          <Switch checked={s.night} onChange={(v) => setS({ night: v })} />
        </Row>
      </Group>
      <Group title="Start my day" hint="Opens these sites the first time you open a new tab each day.">
        <Row label="Open automatically each morning">
          <Switch checked={launch.auto} onChange={(v) => set((st) => ({ launch: { ...st.launch, auto: v } }))} />
        </Row>
        <div className="flex flex-col gap-1 px-4 py-3">
          <SiteList urls={launch.urls} max={12} onChange={(urls) => set((st) => ({ launch: { ...st.launch, urls } }))} />
        </div>
      </Group>
    </>
  );
}

/* ---------- Appearance ---------- */

const ACCENTS = ['#7c6cff', '#0a84ff', '#2dd4bf', '#34c759', '#ffb020', '#ff6b4a', '#ff4f8b', '#e5e5ea'];

const PRESETS: { id: string; label: string; look: Partial<Look> }[] = [
  { id: 'glass', label: 'Glass', look: { blur: 40, fill: 26, tint: 'graphite' } },
  { id: 'clear', label: 'Clear', look: { blur: 6, fill: 10, tint: 'midnight' } },
  { id: 'frost', label: 'Frosted', look: { blur: 50, fill: 40, tint: 'frost' } },
  { id: 'solid', label: 'Solid', look: { blur: 30, fill: 72, tint: 'midnight' } },
];

interface Vibe {
  id: string;
  label: string;
  note: string;
  swatch: [string, string];
  look: Partial<Look>;
  clock: Partial<ClockStyle>;
  text: Partial<TextStyle>;
}

const VIBES: Vibe[] = [
  {
    id: 'liquid',
    label: 'Liquid Glass',
    note: 'Calm & airy',
    swatch: ['#7c6cff', '#464854'],
    look: { blur: 40, fill: 26, tint: 'graphite', radius: 30, accent: '#7c6cff', dim: 12 },
    clock: { font: 'outfit', weight: 250, color: 'white', fade: 10 },
    text: { font: 'manrope', shadow: false },
  },
  {
    id: 'editorial',
    label: 'Editorial',
    note: 'Serif & gold',
    swatch: ['#ffb020', '#181820'],
    look: { blur: 32, fill: 34, tint: 'midnight', radius: 20, accent: '#ffb020', dim: 20 },
    clock: { font: 'playfair', weight: 400, color: 'white', fade: 6 },
    text: { font: 'manrope', shadow: false },
  },
  {
    id: 'oled',
    label: 'Stealth OLED',
    note: 'Deep contrast',
    swatch: ['#0a84ff', '#080a12'],
    look: { blur: 20, fill: 76, tint: 'midnight', radius: 24, accent: '#0a84ff', dim: 36 },
    clock: { font: 'space', weight: 300, color: 'white', fade: 10 },
    text: { font: 'default', shadow: false },
  },
  {
    id: 'frost',
    label: 'Warm Frost',
    note: 'Bright & soft',
    swatch: ['#ff6b4a', '#ffffff'],
    look: { blur: 48, fill: 40, tint: 'frost', radius: 28, accent: '#ff6b4a', dim: 8 },
    clock: { font: 'quicksand', weight: 400, color: 'white', fade: 0 },
    text: { font: 'quicksand', shadow: true },
  },
  {
    id: 'neon',
    label: 'Neon Mint',
    note: 'Accent clock',
    swatch: ['#2dd4bf', '#1f2430'],
    look: { blur: 50, fill: 22, tint: 'graphite', radius: 34, accent: '#2dd4bf', dim: 16 },
    clock: { font: 'sora', weight: 300, color: 'accent', fade: 12 },
    text: { font: 'sora', shadow: false },
  },
  {
    id: 'indigo',
    label: 'Deep Indigo',
    note: 'Calm twilight',
    swatch: ['#ff4f8b', '#121324'],
    look: { blur: 36, fill: 48, tint: 'midnight', radius: 26, accent: '#ff4f8b', dim: 24 },
    clock: { font: 'outfit', weight: 300, color: 'white', fade: 14 },
    text: { font: 'sora', shadow: false },
  },
];

function useLook() {
  const look = useApp((s) => s.settings.look);
  const setS = useApp((s) => s.setSettings);
  return [look, (p: Partial<Look>) => setS({ look: { ...useApp.getState().settings.look, ...p } })] as const;
}

/** What the open mood's wallpaper looks like, small. */
function useWallPreview(env: Environment): string {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const id = env.kind === 'image' ? env.id : null;
  useEffect(() => {
    if (!id) return;
    let url: string | null = null;
    loadStill(id)
      .then(({ blob: b }) => b && setBlobUrl((url = URL.createObjectURL(b))))
      .catch(() => {});
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  if (env.kind === 'orbit') return SCENE_PREVIEW[env.scene];
  if (env.kind === 'daily') {
    const d = cachedDaily();
    return d ? `center / cover url("${d.small}")` : '#222';
  }
  if (env.kind === 'web') {
    const b = builtInFor(env.url);
    return `center / cover url("${b ? wallpaperPreview(b.photo) : env.url}")`;
  }
  return blobUrl ? `center / cover url("${blobUrl}")` : '#222';
}

function Appearance() {
  const [look, patch] = useLook();
  const rm = useApp((s) => s.settings.reduceMotion);
  const rt = useApp((s) => !!s.settings.reduceTransparency);
  const amb = useApp((s) => !!s.settings.ambientShift);
  const setS = useApp((s) => s.setSettings);
  const env = useApp((s) => (s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]).env);
  const bg = useWallPreview(env);
  const preset = PRESETS.find((p) => Object.entries(p.look).every(([k, v]) => look[k as keyof Look] === v))?.id;

  const applyVibe = (v: Vibe) => {
    const st = useApp.getState().settings;
    const before = { look: st.look, clock: st.clock, text: st.text };
    setS({
      look: { ...st.look, ...v.look },
      clock: { ...st.clock, ...v.clock },
      text: { ...st.text, ...v.text },
    });
    useUI.getState().showToast(`Applied ${v.label}`, { label: 'Undo', run: () => setS(before) });
  };

  return (
    <>
      <div className="look-preview" style={{ background: bg }}>
        <div className="look-shade" />
        <div className="look-card">
          <div className="text-[12px] font-semibold opacity-80">Weather</div>
          <div className="text-[34px] font-light leading-none mt-1">24°</div>
          <div className="text-[12px] opacity-75 mt-1">Clear · Pune</div>
        </div>
        <div className="look-card wide">
          <div className="text-[12px] font-semibold opacity-80">Up next</div>
          <div className="text-[14px] mt-1.5">Ship the new tab ✨</div>
          <div className="text-[12px] opacity-70 mt-0.5">2 tasks to go</div>
        </div>
      </div>

      <Group title="Vibes" hint="Changes glass, font, clock and accent together.">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-2.5">
          {VIBES.map((v) => {
            const active = look.accent === v.look.accent && look.tint === v.look.tint && look.fill === v.look.fill;
            return (
              <button
                key={v.id}
                className="flex items-center gap-2.5 text-left rounded-[14px] px-3 py-2.5 border-0 transition-colors"
                style={{
                  background: active ? 'color-mix(in srgb, var(--accent) 22%, transparent)' : 'rgba(255,255,255,.06)',
                  boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                }}
                onClick={() => applyVibe(v)}
              >
                <span
                  className="size-7 rounded-full shrink-0 border border-white/20"
                  style={{ background: `linear-gradient(135deg, ${v.swatch[0]}, ${v.swatch[1]})` }}
                />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold truncate">{v.label}</span>
                  <span className="block text-[11px] t3 truncate">{v.note}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Group>

      <Group title="Widget style">
        <div className="preset-row">
          {PRESETS.map((p) => (
            <button key={p.id} className="toggle-chip" aria-pressed={preset === p.id} onClick={() => patch(p.look)}>
              {p.label}
            </button>
          ))}
        </div>
        <Row label="Blur" hint="How much of the wallpaper shows through">
          <Slider label="Blur" value={look.blur} min={0} max={60} unit="px" onChange={(v) => patch({ blur: v })} />
        </Row>
        <Row label="Glass" hint="0 is see-through, 90 is nearly solid">
          <Slider label="Glass opacity" value={look.fill} min={0} max={90} unit="%" onChange={(v) => patch({ fill: v })} />
        </Row>
        <Row label="Tint">
          <div className="w-[230px]">
            <Seg
              value={look.tint}
              onChange={(v) => patch({ tint: v })}
              options={[
                { v: 'graphite', l: 'Graphite' },
                { v: 'midnight', l: 'Dark' },
                { v: 'frost', l: 'Light' },
              ]}
            />
          </div>
        </Row>
        <Row label="Corners">
          <Slider label="Corner roundness" value={look.radius} min={8} max={40} unit="px" onChange={(v) => patch({ radius: v })} />
        </Row>
      </Group>

      <Group title="Accent" hint="Switches, sliders, selection and the mood button.">
        <div className="swatches">
          {ACCENTS.map((c) => (
            <button key={c} className="swatch" style={{ background: c }} aria-label={`Accent ${c}`} aria-pressed={look.accent === c} onClick={() => patch({ accent: c })} />
          ))}
          <label className="swatch custom" title="Any colour">
            <input type="color" value={look.accent} onChange={(e) => patch({ accent: e.target.value })} />
            <Plus size={14} strokeWidth={2.6} />
          </label>
        </div>
      </Group>

      <Group>
        <Row label="Ambient time-of-day" hint="Subtle Dawn, Day, Golden Hour, Evening & Night tint over the wallpaper">
          <Switch checked={amb} onChange={(v) => setS({ ambientShift: v })} />
        </Row>
        <Row label="Reduce transparency" hint="Replaces glass blur with solid cards for faster GPU performance">
          <Switch checked={rt} onChange={(v) => setS({ reduceTransparency: v })} />
        </Row>
        <Row label="Reduce motion" hint="Stills the live worlds and turns off animations">
          <Switch checked={rm} onChange={(v) => setS({ reduceMotion: v })} />
        </Row>
        <button className="row w-full border-0 bg-transparent !justify-start gap-3 font-semibold hover:bg-white/5" onClick={() => patch(defaultLook())}>
          <RotateCcw size={16} /> Reset look
        </button>
      </Group>
    </>
  );
}

/* ---------- Clock ---------- */

function useClockStyle() {
  const c = useApp((s) => s.settings.clock);
  const setS = useApp((s) => s.setSettings);
  return [c, (p: Partial<ClockStyle>) => setS({ clock: { ...useApp.getState().settings.clock, ...p } })] as const;
}

/** Font choices as buttons, each written in its own font. */
function FontGrid({ value, onChange, sample, same }: { value: string; onChange: (id: FontId | 'text') => void; sample: (name: string) => string; same?: string }) {
  return (
    <div className="font-grid">
      {same && (
        <button className="font-opt" aria-pressed={value === 'text'} onClick={() => onChange('text')}>
          <span className="font-sample" style={{ fontFamily: 'var(--font)' }}>
            {sample('Same')}
          </span>
          <span className="font-name">Same as text</span>
          <span className="font-note">{same}</span>
        </button>
      )}
      {FONTS.map((f) => (
        <button key={f.id} className="font-opt" aria-pressed={value === f.id} onClick={() => onChange(f.id)}>
          <span className="font-sample" style={{ fontFamily: f.family }}>
            {sample(f.name)}
          </span>
          <span className="font-name">{f.name}</span>
          <span className="font-note">{f.note}</span>
        </button>
      ))}
    </div>
  );
}

function ClockPreview() {
  const c = useApp((s) => s.settings.clock);
  const textFont = useApp((s) => s.settings.text.font);
  const hour12 = useApp((s) => s.settings.hour12);
  const name = useApp((s) => s.settings.name.trim());
  const env = useApp((s) => (s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]).env);
  const { data } = useWeatherFeed(c.weather);
  const bg = useWallPreview(env);
  const now = new Date();
  const parts = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: c.seconds ? '2-digit' : undefined, hour12 }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value;
  const date =
    c.date === 'off'
      ? ''
      : now.toLocaleDateString(undefined, c.date === 'long' ? { weekday: 'long', month: 'long', day: 'numeric' } : c.date === 'short' ? { weekday: 'short', month: 'short', day: 'numeric' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
  const ampm = hour12 && c.ampm ? get('dayPeriod') : undefined;
  const resolvedFont = fontFamily(c.font === 'text' ? textFont : c.font);
  return (
    <div className="look-preview clock-preview" style={{ background: bg }}>
      <div className="look-shade" />
      <div className="hero-clock" data-align="center">
        {(date || (c.weather && data)) && (
          <div className="hero-date" style={{ fontSize: 12 }}>
            {date && <span>{date}</span>}
            {c.weather && data && (
              <span className="hero-wx">
                <WxIcon code={data.code} isDay={data.isDay} size={0} />
                {Math.round(data.temp)}°
              </span>
            )}
          </div>
        )}
        <div
          className="hero-time tabular"
          style={{
            fontSize: 72 * (0.55 + (c.size / 100) * 0.45),
            fontFamily: resolvedFont,
            fontWeight: c.weight,
          }}
        >
          {get('hour')}
          <span className="hero-colon">:</span>
          {get('minute')}
          {(c.seconds || ampm) && (
            <span className="hero-side">
              {c.seconds && <span className="hero-sec">{get('second')}</span>}
              {ampm && <span className="hero-ampm">{ampm}</span>}
            </span>
          )}
        </div>
        {c.greeting && (
          <div className="hero-brief" style={{ fontSize: 13 }}>
            <span>
              {now.getHours() < 5 ? 'Good night' : now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'}
              {name ? `, ${name}` : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function ClockColors() {
  const [c, patch] = useClockStyle();
  const env = useApp((s) => (s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]).env);
  const accent = useApp((s) => s.settings.look.accent);
  const [fromWall, setFromWall] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    wallColors(env)
      .then((x) => live && setFromWall(x))
      .catch(() => live && setFromWall([]));
    return () => {
      live = false;
    };
  }, [env]);
  const custom = c.color.startsWith('#') && !fromWall.includes(c.color);
  return (
    <div className="swatches">
      <button className="swatch" style={{ background: '#fff' }} aria-label="White" title="White" aria-pressed={c.color === 'white'} onClick={() => patch({ color: 'white' })} />
      <button className="swatch" style={{ background: accent }} aria-label="Accent colour" title="Your accent colour" aria-pressed={c.color === 'accent'} onClick={() => patch({ color: 'accent' })} />
      {fromWall.length > 0 && <span className="swatch-sep" title="From your wallpaper" />}
      {fromWall.map((x) => (
        <button key={x} className="swatch" style={{ background: x }} aria-label={`From your wallpaper ${x}`} title="From your wallpaper" aria-pressed={c.color === x} onClick={() => patch({ color: x })} />
      ))}
      <label className="swatch custom" title="Any colour" aria-pressed={custom} style={custom ? { background: c.color } : undefined}>
        <input type="color" value={c.color.startsWith('#') ? c.color : '#ffffff'} onChange={(e) => patch({ color: e.target.value })} />
        <Plus size={14} strokeWidth={2.6} />
      </label>
    </div>
  );
}

function WeatherPlace() {
  const loc = useApp((s) => s.weather.location);
  const units = useApp((s) => s.settings.units);
  const setS = useApp((s) => s.setSettings);
  const showToast = useUI((u) => u.showToast);
  const [picking, setPicking] = useState(false);
  const { data, locating, locate } = useWeatherFeed();
  return (
    <>
      <div className="row">
        <span className="flex items-center gap-3 min-w-0">
          <span className="menu-ic">{data ? <WxIcon code={data.code} isDay={data.isDay} size={17} /> : <MapPin size={16} />}</span>
          <span className="flex flex-col min-w-0">
            <span className="font-semibold truncate">{loc ? loc.name : 'No location yet'}</span>
            <span className="text-[12px] t3 truncate">{data ? `${Math.round(data.temp)}° · ${describe(data.code).label}` : loc ? 'Loading…' : 'Pick a city, or let Chrome find you'}</span>
          </span>
        </span>
        <span className="flex gap-2 shrink-0">
          <button className="pill sm" disabled={locating} onClick={() => locate().catch(() => showToast('Chrome couldn’t find you. Pick a city instead'))}>
            <Navigation size={12} fill="currentColor" strokeWidth={0} /> {locating ? 'Finding…' : 'My location'}
          </button>
          <button className="pill sm" onClick={() => setPicking(true)}>
            <MapPin size={13} /> City
          </button>
        </span>
      </div>
      <Row label="Temperature">
        <div className="w-[120px]">
          <Seg value={units} onChange={(v) => setS({ units: v })} options={[{ v: 'c', l: '°C' }, { v: 'f', l: '°F' }]} />
        </div>
      </Row>
      {picking && (
        <CityPicker
          onClose={() => setPicking(false)}
          onPick={(l) => {
            setWeatherLocation(l);
            setPicking(false);
          }}
        />
      )}
    </>
  );
}

function ClockPage() {
  const [c, patch] = useClockStyle();
  const hour12 = useApp((s) => s.settings.hour12);
  const textFont = useApp((s) => s.settings.text.font);
  const setS = useApp((s) => s.setSettings);
  return (
    <>
      <ClockPreview />

      <Group title="Font">
        <FontGrid value={c.font} onChange={(font) => patch({ font })} sample={() => '12:45'} same={FONTS.find((f) => f.id === textFont)?.name} />
      </Group>

      <Group title="Look">
        <Row label="Size" hint="Of the biggest that fits its space">
          <Slider label="Clock size" value={c.size} min={40} max={100} unit="%" onChange={(v) => patch({ size: v })} />
        </Row>
        <Row label="Weight" hint="Thin to bold">
          <Slider label="Clock weight" value={c.weight} min={100} max={800} step={50} onChange={(v) => patch({ weight: v })} />
        </Row>
        <Row label="Fade" hint="The digits melt into the wallpaper toward the bottom">
          <Slider label="Clock fade" value={c.fade} min={0} max={100} step={5} unit="%" onChange={(v) => patch({ fade: v })} />
        </Row>
        <div className="row !block">
          <div className="mb-2.5">
            <div>Colour</div>
            <div className="text-[12px] t3">White, your accent, colours picked from your wallpaper, or any colour</div>
          </div>
          <ClockColors />
        </div>
      </Group>

      <Group title="Time">
        <Row label="24-hour time" hint="Here and in every widget">
          <Switch checked={!hour12} onChange={(v) => setS({ hour12: !v })} />
        </Row>
        <Row label="Seconds">
          <Switch checked={c.seconds} onChange={(v) => patch({ seconds: v })} />
        </Row>
        {hour12 && (
          <Row label="AM / PM">
            <Switch checked={c.ampm} onChange={(v) => patch({ ampm: v })} />
          </Row>
        )}
        <Row label="Blinking colon">
          <Switch checked={c.blink} onChange={(v) => patch({ blink: v })} />
        </Row>
      </Group>

      <Group title="Around the time">
        <Row label="Date">
          <div className="w-[260px]">
            <Seg
              value={c.date}
              onChange={(v) => patch({ date: v })}
              options={[
                { v: 'long', l: 'Long' },
                { v: 'short', l: 'Short' },
                { v: 'numeric', l: '19/12' },
                { v: 'off', l: 'Off' },
              ]}
            />
          </div>
        </Row>
        <Row label="Weather beside the date" hint="An icon and the temperature">
          <Switch checked={c.weather} onChange={(v) => patch({ weather: v })} />
        </Row>
        <Row label="Greeting line" hint="Good morning, your tasks and the weather under the time">
          <Switch checked={c.greeting} onChange={(v) => patch({ greeting: v })} />
        </Row>
        <Row label="Daily quote" hint="A calm line under the greeting (click it to cycle)">
          <Switch checked={c.quote !== false} onChange={(v) => patch({ quote: v })} />
        </Row>
        {c.quote !== false && (
          <Row label="Personal mantra" hint="Optional — overrides the daily quote">
            <input
              type="text"
              className="field w-56 text-[13px]"
              placeholder="Leave blank for daily rotation"
              value={c.customQuote ?? ''}
              onChange={(e) => patch({ customQuote: e.target.value })}
            />
          </Row>
        )}
      </Group>

      <Group title="Weather" hint="Used by the clock and the Weather widget. Only the city is sent to Open-Meteo.">
        <WeatherPlace />
      </Group>

      <Group>
        <button className="row w-full border-0 bg-transparent !justify-start gap-3 font-semibold hover:bg-white/5" onClick={() => setS({ clock: defaultClock() })}>
          <RotateCcw size={16} /> Reset clock
        </button>
      </Group>
    </>
  );
}

/* ---------- Fonts & text ---------- */

function TextPage() {
  const t = useApp((s) => s.settings.text);
  const setS = useApp((s) => s.setSettings);
  const patch = (p: Partial<TextStyle>) => setS({ text: { ...useApp.getState().settings.text, ...p } });
  const env = useApp((s) => (s.spaces.find((sp) => sp.id === s.activeSpace) ?? s.spaces[0]).env);
  const bg = useWallPreview(env);
  return (
    <>
      <div className="look-preview" style={{ background: bg }}>
        <div className="look-shade" />
        <div className={`look-card text-sample ${t.shadow ? 'shadowed' : ''}`} style={{ zoom: t.scale / 100, fontFamily: fontFamily(t.font) }}>
          <div className="text-[12px] font-semibold opacity-80">Up next</div>
          <div className="text-[15px] font-semibold mt-1.5">Ship the new tab</div>
          <div className="text-[13px] opacity-70 mt-0.5">The quick brown fox jumps over the lazy dog · 2 tasks to go</div>
        </div>
      </div>

      <Group title="Font" hint="For widgets, the bar and this window. The clock follows it unless you pick its own in Clock.">
        <FontGrid value={t.font} onChange={(font) => font !== 'text' && patch({ font })} sample={() => 'Aa'} />
      </Group>

      <Group title="Text">
        <Row label="Text size" hint="Inside widgets. The widgets keep their size">
          <Slider label="Text size" value={t.scale} min={85} max={125} unit="%" onChange={(v) => patch({ scale: v })} />
        </Row>
        <Row label="Text shadow" hint="Easier to read on bright wallpapers and clear glass">
          <Switch checked={t.shadow} onChange={(v) => patch({ shadow: v })} />
        </Row>
        <button className="row w-full border-0 bg-transparent !justify-start gap-3 font-semibold hover:bg-white/5" onClick={() => setS({ text: defaultText() })}>
          <RotateCcw size={16} /> Reset text
        </button>
      </Group>
    </>
  );
}

/* ---------- Wallpaper ---------- */

function Wallpaper() {
  const spaces = useApp((s) => s.spaces);
  const activeId = useApp((s) => s.activeSpace);
  const [moodId, setMoodId] = useState(activeId);
  const mood = spaces.find((sp) => sp.id === moodId) ?? spaces[0];
  const [look, patch] = useLook();
  const all = () => useApp.getState().set((s) => ({ spaces: s.spaces.map((sp) => ({ ...sp, env: mood.env })) }));

  return (
    <>
      {spaces.length > 1 && (
        <div className="mood-tabs">
          {spaces.map((sp) => {
            const I = SPACE_ICONS[sp.icon];
            return (
              <button key={sp.id} className="toggle-chip" aria-pressed={sp.id === mood.id} onClick={() => setMoodId(sp.id)}>
                <I size={14} strokeWidth={2.4} /> {sp.name}
              </button>
            );
          })}
          <button className="pill sm ml-auto" onClick={all} title={`Use ${mood.name}’s wallpaper for every mood`}>
            Use for all moods
          </button>
        </div>
      )}
      <WallPicker value={mood.env} onChange={(e) => setEnv(mood.id, e)} />

      <Group title="Make widgets easier to read" hint="Applies to every photo wallpaper.">
        <Row label="Dim">
          <Slider label="Dim wallpaper" value={look.dim} min={0} max={60} unit="%" onChange={(v) => patch({ dim: v })} />
        </Row>
        <Row label="Blur">
          <Slider label="Blur wallpaper" value={look.wallBlur} min={0} max={30} unit="px" onChange={(v) => patch({ wallBlur: v })} />
        </Row>
      </Group>
    </>
  );
}

/* ---------- Search ---------- */

function SearchSettings() {
  const s = useApp((st) => st.settings);
  const region = useApp((st) => st.interests.region);
  const setS = useApp((st) => st.setSettings);
  const showToast = useUI((u) => u.showToast);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const current = findEngine(s.searchEngine, s.customEngines, region).id;

  const add = () => {
    const n = name.trim();
    let u = url.trim();
    if (!n || !u) return;
    if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
    if (!u.includes('%s')) return showToast('Put %s where the search words go, e.g. https://example.com/search?q=%s');
    const id = `c-${uid()}`;
    setS({ customEngines: [...s.customEngines, { id, name: n.slice(0, 30), url: u }].slice(0, 12), searchEngine: id });
    setName('');
    setUrl('');
  };
  const remove = (id: string) =>
    setS({ customEngines: s.customEngines.filter((e) => e.id !== id), ...(s.searchEngine === id ? { searchEngine: 'google' } : {}) });

  return (
    <>
      <Group title="Search with">
        <div className="engine-list">
          {engineList(s.customEngines, region).map((e) => (
            <div key={e.id} className="engine-opt" aria-pressed={e.id === current}>
              <button onClick={() => setS({ searchEngine: e.id })}>
                <span className="menu-ic logo">
                  <SiteIcon url={e.home} title={e.name} size={18} />
                </span>
                <span className="truncate">{e.name}</span>
              </button>
              {e.id.startsWith('c-') && (
                <button className="ctl ghost size-7" aria-label={`Remove ${e.name}`} onClick={() => remove(e.id)}>
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      </Group>
      <Group title="While you search">
        <Row label="Open results in">
          <div className="w-[190px]">
            <Seg value={s.searchNewTab ? 'new' : 'same'} onChange={(v) => setS({ searchNewTab: v === 'new' })} options={[{ v: 'same', l: 'This tab' }, { v: 'new', l: 'New tab' }]} />
          </div>
        </Row>
        <Row label="Find my apps" hint="Type “git” and Enter opens GitHub">
          <Switch checked={s.searchApps} onChange={(v) => setS({ searchApps: v })} />
        </Row>
      </Group>
      <Group title="Add your own" hint="Search anything on the site, copy the address of the results and replace your words with %s.">
        <form
          className="flex gap-2 p-3.5 flex-wrap"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input className="field !h-9 !w-36" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="field !h-9 flex-1 min-w-[220px]" placeholder="https://www.flipkart.com/search?q=%s" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="pill sm solid" disabled={!name.trim() || !url.trim()}>
            Add
          </button>
        </form>
      </Group>
    </>
  );
}

/* ---------- Moods ---------- */

function Moods() {
  const spaces = useApp((s) => s.spaces);
  const activeId = useApp((s) => s.activeSpace);
  const editMood = useUI((s) => s.editMood);
  return (
    <Group hint="Right-click a mood in the mood menu to edit it from anywhere.">
      {spaces.map((sp, i) => {
        const I = SPACE_ICONS[sp.icon];
        return (
          <div key={sp.id} className="row">
            <span className="flex items-center gap-3 min-w-0">
              <span className="menu-ic" style={sp.id === activeId ? { background: 'var(--accent)', color: '#fff' } : undefined}>
                <I size={16} strokeWidth={2.3} />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-semibold truncate">{sp.name}</span>
                <span className="text-[12px] t3">
                  {sp.tiles.length} widgets · {sp.links.length} apps · key {i + 1}
                </span>
              </span>
            </span>
            <button className="pill sm" onClick={() => editMood(sp.id)}>
              <Pencil size={13} /> Edit
            </button>
          </div>
        );
      })}
      {spaces.length < MAX_MOODS && (
        <button className="row w-full border-0 bg-transparent !justify-start gap-3 font-semibold hover:bg-white/5" style={{ color: 'var(--accent)' }} onClick={() => editMood('new')}>
          <Plus size={17} /> New mood
        </button>
      )}
    </Group>
  );
}

/* ---------- Focus timer ---------- */

function TimerSettingsPage() {
  const s = useApp((st) => st.settings);
  const setS = useApp((st) => st.setSettings);
  const set = useApp((st) => st.set);
  const setTimer = (patch: Partial<TimerSettings>) => {
    const next = { ...s.timer, ...patch };
    setS({ timer: next });
    set((st) => (st.timer.running ? {} : { timer: resetTimer(st.timer, next) }));
  };
  return (
    <>
      <Group title="Focus timer">
        {(
          [
            ['work', 'Focus', 5, 90, 'min'],
            ['short', 'Short break', 1, 30, 'min'],
            ['long', 'Long break', 5, 60, 'min'],
            ['longEvery', 'Long break after', 2, 8, 'sessions'],
          ] as const
        ).map(([k, label, min, max, unit]) => (
          <Row key={k} label={label}>
            <span className="flex items-center gap-2 text-[13px] t2">
              <input
                type="number"
                className="field !w-16 !h-8 text-center tabular !px-2"
                min={min}
                max={max}
                value={s.timer[k]}
                onChange={(e) => {
                  const n = Math.round(Number(e.target.value));
                  if (Number.isFinite(n) && n >= min && n <= max) setTimer({ [k]: n });
                }}
              />
              {unit}
            </span>
          </Row>
        ))}
        <Row label="Sound when time is up">
          <Switch checked={s.timer.sound} onChange={(v) => setTimer({ sound: v })} />
        </Row>
        <Row label="Start next session automatically">
          <Switch checked={s.timer.autoStart} onChange={(v) => setTimer({ autoStart: v })} />
        </Row>
      </Group>

    </>
  );
}

/* ---------- Shortcuts ---------- */

function Shortcuts() {
  return (
    <Group>
      {[
        ['/  or  Ctrl K', 'Search or open an app'],
        ['1 – 9', 'Switch mood (or scroll over the mood button)'],
        ['A', 'All apps'],
        ['I', 'Assistant'],
        ['E', 'Edit layout'],
        ['Ctrl Z', 'Undo the last layout change'],
        ['W', 'Add widget'],
        ['B', 'Wallpaper'],
        ['C', 'Clock settings'],
        ['O', 'Notes'],
        ['Right-click', 'A widget: its sizes, options and Remove'],
        ['H', 'Hide widgets (only the clock stays)'],
        ['Z', 'Zen mode (clock only, hides bar)'],
        ['N', 'Night'],
        [',', 'Settings'],
        ['Esc', 'Close'],
      ].map(([k, l]) => (
        <Row key={k} label={l}>
          <kbd className="kbd !font-sans">{k}</kbd>
        </Row>
      ))}
    </Group>
  );
}

/* ---------- For You: what the feeds show ---------- */

function useInterests() {
  const i = useApp((s) => s.interests);
  const set = useApp((s) => s.set);
  const patch = (p: Partial<Interests>) => set((s) => ({ interests: { ...s.interests, ...p } }));
  return [i, patch] as const;
}

function ForYou() {
  const [i, patch] = useInterests();
  return (
    <Group title="Where you are" hint="Picks regional apps, like amazon.in and Indian services in Apps.">
      <Row label="Country">
        <select className="field !w-44 !h-9" value={i.region} onChange={(e) => patch({ region: e.target.value })}>
          {REGIONS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </Row>
    </Group>
  );
}

/* ---------- Data ---------- */

function Data() {
  const replace = useApp((s) => s.replace);
  const showToast = useUI((u) => u.showToast);
  const file = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const exportJson = () => {
    const data = snapshot();
    const state = { ...data, weather: { location: data.weather.location, cache: null } };
    const blob = new Blob([JSON.stringify({ app: 'daylight-newtab', exportedAt: new Date().toISOString(), state }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `daylight-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const importJson = async (f: File | undefined) => {
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const raw = parsed?.state ?? parsed;
      if (typeof raw !== 'object' || !raw || !('settings' in raw)) throw new Error('not a backup');
      const next = migrate(raw);
      // Pictures aren't part of the backup file.
      next.spaces = next.spaces.map((sp) => (sp.env.kind === 'image' ? { ...sp, env: { kind: 'daily' } } : sp));
      next.photos = [];
      next.walls = [];
      replace(next);
      showToast('Backup restored');
    } catch {
      showToast('That file isn’t a valid backup');
    } finally {
      if (file.current) file.current.value = '';
    }
  };

  return (
    <>
      <Group title="Backup" hint="Includes moods, widgets, apps, look, interests, tasks and notes. Your own pictures aren’t included.">
        <button className="row w-full border-0 bg-transparent !justify-start gap-3 font-semibold hover:bg-white/5" style={{ color: 'var(--teal)' }} onClick={exportJson}>
          <Download size={17} /> Export backup
        </button>
        <button className="row w-full border-0 bg-transparent !justify-start gap-3 font-semibold hover:bg-white/5" style={{ color: 'var(--teal)' }} onClick={() => file.current?.click()}>
          <Upload size={17} /> Restore from file
        </button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => importJson(e.target.files?.[0])} />
      </Group>

      <Group title="Privacy">
        <ul className="px-4 py-3 m-0 text-[13px] leading-relaxed space-y-1.5 t2 list-disc pl-8">
          <li>Everything is saved on this device. No account, no tracking.</li>
          <li>Your browsing history never leaves this device.</li>
          <li>Weather gets your location, and Google gets the site names of your apps and bookmarks to show logos.</li>
          <li>Google Calendar is read-only. Your meetings come straight from Google to this device.</li>
          <li>The assistant sends your chat, and the items it needs (meetings too), only to the AI provider you add.</li>
        </ul>
      </Group>

      <Group>
        {confirmReset ? (
          <div className="row">
            <span>Erase everything?</span>
            <span className="flex gap-2">
              <button className="pill sm" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
              <button
                className="pill sm !bg-[var(--red)]"
                onClick={() => void resetAll()}
              >
                Erase
              </button>
            </span>
          </div>
        ) : (
          <button className="row w-full border-0 bg-transparent !justify-center font-semibold hover:bg-white/5" style={{ color: 'var(--red)' }} onClick={() => setConfirmReset(true)}>
            Reset everything
          </button>
        )}
      </Group>
    </>
  );
}
