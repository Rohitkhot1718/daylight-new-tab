import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/lib/store';
import { loadStill, loadWall, saveWebThumb, wallThumbKey, webThumbKey } from '@/lib/image';
import { cachedDaily, loadDaily, type DailyPhoto } from '@/lib/daily';
import { activeEnv, DAILY_THUMB_KEY } from '@/lib/boot';

type Scene = 'earth' | 'mars' | 'deep';

function ambientGradient(hour: number): string {
  if (hour >= 5 && hour < 8)
    return 'radial-gradient(120% 80% at 20% 100%, rgba(255, 168, 120, 0.22), transparent 65%), linear-gradient(180deg, rgba(110, 90, 170, 0.14), rgba(255, 190, 140, 0.12))';
  if (hour >= 8 && hour < 16)
    return 'radial-gradient(100% 70% at 80% 0%, rgba(120, 200, 255, 0.14), transparent 65%)';
  if (hour >= 16 && hour < 19)
    return 'radial-gradient(120% 80% at 85% 90%, rgba(255, 150, 75, 0.24), transparent 65%), linear-gradient(180deg, rgba(95, 50, 110, 0.12), rgba(255, 130, 80, 0.16))';
  if (hour >= 19 && hour < 22)
    return 'radial-gradient(110% 80% at 50% 0%, rgba(75, 65, 160, 0.22), transparent 70%), linear-gradient(180deg, rgba(25, 20, 65, 0.18), rgba(70, 30, 85, 0.14))';
  return 'linear-gradient(180deg, rgba(6, 10, 28, 0.30), rgba(10, 12, 24, 0.22))';
}

function AmbientTint() {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 5 * 60_000);
    return () => clearInterval(id);
  }, []);
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        background: ambientGradient(hour),
        transition: 'background 1.2s ease',
      }}
    />
  );
}

/** The wallpaper behind everything. */
export function Environment() {
  const env = useApp(activeEnv);
  const still = useApp((s) => s.settings.reduceMotion);
  const ambient = useApp((s) => !!s.settings.ambientShift);
  return (
    <div className="env" aria-hidden>
      {env.kind === 'orbit' ? (
        <Orbit scene={env.scene} still={still} />
      ) : env.kind === 'daily' ? (
        <Daily />
      ) : env.kind === 'web' ? (
        <WebPhoto key={env.url} url={env.url} />
      ) : (
        <OwnPhoto key={env.id} id={env.id} rev={env.rev} still={still} />
      )}
      {ambient && <AmbientTint />}
      <div className="env-shade" />
      <div className="env-night" />
    </div>
  );
}

/* ---------------- Photo environments ---------------- */

/** Photos drift a few pixels against the pointer, so the world feels deep. */
function useDrift(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    let raf = 0;
    const on = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        el.style.setProperty('--px', `${((e.clientX / innerWidth - 0.5) * -14).toFixed(1)}px`);
        el.style.setProperty('--py', `${((e.clientY / innerHeight - 0.5) * -10).toFixed(1)}px`);
      });
    };
    addEventListener('pointermove', on);
    return () => removeEventListener('pointermove', on);
  }, [ref]);
}

/** `instant`: already cached, so skip the fade. */
function Photo({ url, thumb, instant = false, onDead, children }: { url: string | null; thumb?: string | null; instant?: boolean; onDead?: () => void; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(instant ? url : null);
  const [ready, setReady] = useState(instant && !!url);
  const dead = useRef(onDead);
  dead.current = onDead;
  useDrift(ref);
  useEffect(() => {
    // Shown at once, but still checked below: a web picture may be gone since last time.
    if (!url || url !== first.current) setReady(false);
    first.current = null;
    if (!url) return;
    let gone = false;
    const img = new Image();
    img.src = url;
    img.decode().then(
      () => requestAnimationFrame(() => !gone && setReady(true)),
      () => {
        // It didn't load: keep the blurred copy instead of an empty background.
        if (gone) return;
        setReady(false);
        dead.current?.();
      },
    );
    return () => {
      gone = true;
    };
  }, [url]);
  return (
    <>
      {thumb && !ready && <div className="env-photo thumb" style={{ backgroundImage: `url("${thumb}")` }} />}
      {url && <div ref={ref} className={`env-photo ${ready ? 'ready' : ''}`} style={{ backgroundImage: `url("${url}")` }}>{children}</div>}
    </>
  );
}

function Daily() {
  const [cached] = useState(cachedDaily);
  const [photo, setPhoto] = useState<DailyPhoto | null>(cached);
  useEffect(() => {
    loadDaily()
      .then(setPhoto)
      .catch((e) => console.warn('Daily photo unavailable', e));
  }, []);
  return (
    <>
      <Photo url={photo?.url ?? null} instant={!!cached} thumb={localStorage.getItem(DAILY_THUMB_KEY)} />
      {photo && (
        <a className="env-credit" href={photo.link} target="_blank" rel="noreferrer" style={{ pointerEvents: 'auto' }}>
          {photo.title}
          {photo.credit ? ` · ${photo.credit}` : ''}
        </a>
      )}
    </>
  );
}

/** Your own wallpaper: a picture, a moving picture or a video. `still` keeps live ones from moving. */
function OwnPhoto({ id, rev, still }: { id: string; rev: number; still: boolean }) {
  const [shown, setShown] = useState<{ url: string; video?: string } | null>(null);
  useEffect(() => {
    const made: string[] = [];
    let cancelled = false;
    const link = (b: Blob) => {
      made.push(URL.createObjectURL(b));
      return made[made.length - 1];
    };
    (async () => {
      const { blob, live } = await loadStill(id);
      const moving = live && !still ? await loadWall(id) : undefined;
      if (!blob || cancelled) return;
      if (moving?.type.startsWith('video/')) setShown({ url: link(blob), video: link(moving) });
      else setShown({ url: link(moving ?? blob) });
    })().catch((e) => console.error('Wallpaper load failed', e));
    return () => {
      cancelled = true;
      made.forEach(URL.revokeObjectURL);
    };
  }, [id, rev, still]);
  return (
    <Photo url={shown?.url ?? null} thumb={localStorage.getItem(wallThumbKey(id))}>
      {shown?.video && <LiveVideo key={shown.video} src={shown.video} />}
    </Photo>
  );
}

/** Plays over its still picture, only while the tab is on screen. */
function LiveVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const v = ref.current!;
    v.muted = true;
    const sync = () => (document.hidden ? v.pause() : void v.play().catch(() => {}));
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      v.pause();
    };
  }, [src]);
  return <video ref={ref} className={`env-video ${playing ? 'on' : ''}`} src={src} loop muted playsInline disablePictureInPicture onPlaying={() => setPlaying(true)} />;
}

function WebPhoto({ url }: { url: string }) {
  const [thumb] = useState(() => localStorage.getItem(webThumbKey(url)));
  const [dead, setDead] = useState(false);
  useEffect(() => {
    if (!thumb) saveWebThumb(url).catch(() => {});
  }, [url, thumb]);
  // Gone, and no blurred copy to fall back on: today's photo is better than nothing.
  if (dead && !thumb) return <Daily />;
  return <Photo url={url} thumb={thumb} instant={!!thumb} onDead={() => setDead(true)} />;
}

/* ---------------- Orbit: a live space scene on canvas ---------------- */

interface Star {
  x: number;
  y: number;
  r: number;
  depth: number;
  phase: number;
  speed: number;
  hue: string;
}

const PALETTES: Record<Scene, { nebula: [string, number, number, number, number][]; body?: [string, string, string]; air?: [number, number, number]; lights?: boolean }> = {
  earth: {
    nebula: [
      ['#22307a', 0.82, 0.12, 0.55, 0.55],
      ['#3d1a66', 0.12, 0.22, 0.5, 0.45],
      ['#0b4a6e', 0.55, 0.45, 0.4, 0.3],
      ['#1a1f5c', 0.35, 0.05, 0.45, 0.35],
    ],
    body: ['#2f78d0', '#0c2550', '#01040c'],
    air: [120, 200, 255],
    lights: true,
  },
  mars: {
    nebula: [
      ['#4c1636', 0.8, 0.15, 0.55, 0.5],
      ['#28124f', 0.15, 0.2, 0.5, 0.45],
      ['#5a2a10', 0.5, 0.5, 0.4, 0.25],
    ],
    body: ['#d06a35', '#6a230f', '#140504'],
    air: [255, 170, 130],
  },
  deep: {
    nebula: [
      ['#5a24a6', 0.72, 0.3, 0.55, 0.6],
      ['#0f5a8a', 0.22, 0.7, 0.55, 0.55],
      ['#a1286a', 0.45, 0.45, 0.35, 0.35],
      ['#1f3a8a', 0.15, 0.15, 0.4, 0.4],
      ['#0e6e6a', 0.9, 0.85, 0.4, 0.35],
    ],
  },
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function Orbit({ scene, still }: { scene: Scene; still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const pal = PALETTES[scene];
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const M = 40; // parallax margin, css px
    let W = 0;
    let H = 0;
    let stars: Star[] = [];
    let sky: HTMLCanvasElement;
    let planet: HTMLCanvasElement | null = null;
    let raf = 0;
    let last = 0;
    const target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    const pointer = { x: -1, y: -1, a: 0 };
    let meteor: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
    let nextMeteor = performance.now() + rand(4000, 9000);

    const layer = (w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(w * dpr);
      c.height = Math.ceil(h * dpr);
      const g = c.getContext('2d')!;
      g.scale(dpr, dpr);
      return [c, g] as const;
    };

    function paintSky() {
      const [c, g] = layer(W + M * 2, H + M * 2);
      const w = W + M * 2;
      const h = H + M * 2;
      const base = g.createLinearGradient(0, 0, 0, h);
      base.addColorStop(0, scene === 'mars' ? '#07040a' : '#04050d');
      base.addColorStop(1, scene === 'deep' ? '#05040e' : '#02030a');
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      // Nebula: big soft clouds, layered.
      g.globalCompositeOperation = 'lighter';
      for (const [color, x, y, r, a] of pal.nebula) {
        for (let k = 0; k < 3; k++) {
          const cx = (x + rand(-0.06, 0.06)) * w;
          const cy = (y + rand(-0.06, 0.06)) * h;
          const rr = r * Math.max(w, h) * rand(0.6, 1);
          const grad = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
          grad.addColorStop(0, hexA(color, a * 0.55));
          grad.addColorStop(0.5, hexA(color, a * 0.22));
          grad.addColorStop(1, hexA(color, 0));
          g.fillStyle = grad;
          g.fillRect(0, 0, w, h);
        }
      }
      if (scene === 'deep') {
        // A faint galactic band across the sky.
        g.save();
        g.translate(w / 2, h / 2);
        g.rotate(-0.42);
        const band = g.createLinearGradient(0, -h * 0.22, 0, h * 0.22);
        band.addColorStop(0, 'rgba(160,150,255,0)');
        band.addColorStop(0.5, 'rgba(190,180,255,0.13)');
        band.addColorStop(1, 'rgba(160,150,255,0)');
        g.fillStyle = band;
        g.fillRect(-w, -h * 0.22, w * 2, h * 0.44);
        for (let i = 0; i < (w * h) / 900; i++) {
          const x = rand(-w, w);
          const y = (Math.random() + Math.random() + Math.random() - 1.5) * h * 0.14;
          g.fillStyle = `rgba(220,220,255,${rand(0.05, 0.35)})`;
          g.fillRect(x, y, 1, 1);
        }
        g.restore();
      }
      g.globalCompositeOperation = 'source-over';
      // Dust: tiny static stars that don't twinkle.
      for (let i = 0; i < (w * h) / 1400; i++) {
        g.fillStyle = `rgba(255,255,255,${rand(0.04, 0.22)})`;
        g.fillRect(Math.random() * w, Math.random() * h, 1, 1);
      }
      return c;
    }

    function paintPlanet() {
      if (!pal.body || !pal.air) return null;
      const R = Math.max(W, H) * 1.18;
      const w = W + M * 2;
      const h = Math.min(H, R * 0.36) + M * 2;
      const [c, g] = layer(w, h);
      const cx = w / 2;
      const cy = h - M + R * 0.86; // top of the limb sits ~14% of R above the bottom edge
      const top = cy - R;
      const [lit, mid, dark] = pal.body;
      const [ar, ag, ab] = pal.air;

      // Body, lit from the upper left.
      g.save();
      g.beginPath();
      g.arc(cx, cy, R, 0, Math.PI * 2);
      g.clip();
      const body = g.createRadialGradient(cx - R * 0.35, top - R * 0.05, R * 0.05, cx, cy, R);
      body.addColorStop(0, lit);
      body.addColorStop(0.35, mid);
      body.addColorStop(0.75, dark);
      body.addColorStop(1, dark);
      g.fillStyle = body;
      g.fillRect(0, 0, w, h);
      // Weather / dust: soft streaks across the surface.
      for (let i = 0; i < 160; i++) {
        const x = rand(0, w);
        const y = rand(top, h);
        const near = 1 - Math.min(1, (y - top) / (R * 0.3));
        g.fillStyle = scene === 'mars' ? `rgba(60,15,5,${rand(0.05, 0.18)})` : `rgba(255,255,255,${rand(0.02, 0.09) * (0.4 + near)})`;
        g.beginPath();
        g.ellipse(x, y, rand(30, 160), rand(3, 12), rand(-0.15, 0.15), 0, Math.PI * 2);
        g.fill();
      }
      // City lights on the night side.
      if (pal.lights) {
        for (let i = 0; i < 700; i++) {
          const x = rand(w * 0.45, w);
          const y = rand(top + 6, h);
          if (Math.hypot(x - cx, y - cy) > R - 4) continue;
          g.fillStyle = `rgba(255,${190 + Math.floor(rand(0, 40))},120,${rand(0.15, 0.6)})`;
          g.fillRect(x, y, rand(0.6, 1.6), rand(0.6, 1.4));
        }
      }
      // Terminator: the far side falls into night.
      const night = g.createLinearGradient(cx - R * 0.2, 0, cx + R * 0.55, 0);
      night.addColorStop(0, 'rgba(0,0,0,0)');
      night.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = night;
      g.fillRect(0, 0, w, h);
      g.restore();

      // Atmosphere: a thin glowing rim, brightest on the lit side.
      const air = g.createRadialGradient(cx, cy, R * 0.965, cx, cy, R * 1.06);
      air.addColorStop(0, `rgba(${ar},${ag},${ab},0)`);
      air.addColorStop(0.3, `rgba(${ar},${ag},${ab},0.28)`);
      air.addColorStop(0.36, `rgba(${Math.min(255, ar + 60)},${Math.min(255, ag + 40)},255,0.95)`);
      air.addColorStop(0.46, `rgba(${ar},${ag},${ab},0.35)`);
      air.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = air;
      g.beginPath();
      g.arc(cx, cy, R * 1.06, 0, Math.PI * 2);
      g.fill();

      // Sunrise flare on the limb.
      const a = -Math.PI / 2 - 0.3;
      const fx = cx + Math.cos(a) * R;
      const fy = cy + Math.sin(a) * R;
      const flare = g.createRadialGradient(fx, fy, 0, fx, fy, W * 0.28);
      flare.addColorStop(0, 'rgba(255,255,255,0.95)');
      flare.addColorStop(0.05, scene === 'mars' ? 'rgba(255,210,160,0.6)' : 'rgba(255,236,200,0.55)');
      flare.addColorStop(0.3, `rgba(${ar},${ag},${ab},0.12)`);
      flare.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = flare;
      g.fillRect(0, 0, w, h);
      // Lens streak.
      const streak = g.createLinearGradient(fx - W * 0.45, 0, fx + W * 0.45, 0);
      streak.addColorStop(0, 'rgba(255,255,255,0)');
      streak.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      streak.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = streak;
      g.fillRect(fx - W * 0.45, fy - 0.8, W * 0.9, 1.6);
      g.globalCompositeOperation = 'source-over';
      return c;
    }

    function makeStars() {
      const n = Math.round(((W + M * 2) * (H + M * 2)) / (scene === 'deep' ? 2600 : 3200));
      stars = Array.from({ length: n }, () => {
        const depth = Math.random() ** 2.2;
        const tint = Math.random();
        return {
          x: Math.random() * (W + M * 2),
          y: Math.random() * (H + M * 2),
          r: 0.35 + depth * 1.35,
          depth,
          phase: Math.random() * Math.PI * 2,
          speed: rand(0.4, 1.6),
          hue: tint < 0.12 ? '170,200,255' : tint < 0.2 ? '255,220,190' : '255,255,255',
        };
      });
    }

    function resize() {
      W = innerWidth;
      H = innerHeight;
      canvas.width = Math.ceil(W * dpr);
      canvas.height = Math.ceil(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sky = paintSky();
      planet = paintPlanet();
      makeStars();
      draw(performance.now());
    }

    function draw(t: number) {
      cur.x += (target.x - cur.x) * 0.06;
      cur.y += (target.y - cur.y) * 0.06;
      const drift = still ? 0 : (t / 1000) * 1.2; // slow sideways drift of the whole sky
      ctx.drawImage(sky, -M - cur.x * 10, -M - cur.y * 8, W + M * 2, H + M * 2);

      for (const s of stars) {
        const px = s.depth * 34 + 4;
        let x = s.x - M - cur.x * px - drift * (0.3 + s.depth);
        x = ((x % (W + M * 2)) + W + M * 2) % (W + M * 2) - M;
        const y = s.y - M - cur.y * px * 0.7;
        const tw = still ? 0.85 : 0.6 + 0.4 * Math.sin(t / 1000 * s.speed + s.phase);
        // Stars near the pointer glow a little brighter.
        const d = pointer.a ? Math.hypot(x - pointer.x, y - pointer.y) : 9999;
        const boost = d < 180 ? (1 - d / 180) * 0.6 * pointer.a : 0;
        ctx.globalAlpha = Math.min(1, (0.25 + s.depth * 0.75) * tw + boost);
        ctx.fillStyle = `rgb(${s.hue})`;
        if (s.r < 0.9) ctx.fillRect(x, y, s.r * 1.6, s.r * 1.6);
        else {
          ctx.beginPath();
          ctx.arc(x, y, s.r + boost, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (meteor) {
        meteor.x += meteor.vx;
        meteor.y += meteor.vy;
        meteor.life -= 1;
        const tail = ctx.createLinearGradient(meteor.x, meteor.y, meteor.x - meteor.vx * 14, meteor.y - meteor.vy * 14);
        tail.addColorStop(0, `rgba(255,255,255,${Math.min(1, meteor.life / 20)})`);
        tail.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = tail;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(meteor.x, meteor.y);
        ctx.lineTo(meteor.x - meteor.vx * 14, meteor.y - meteor.vy * 14);
        ctx.stroke();
        if (meteor.life <= 0) meteor = null;
      } else if (!still && t > nextMeteor) {
        const fromLeft = Math.random() < 0.5;
        meteor = { x: rand(W * 0.1, W * 0.9), y: rand(0, H * 0.35), vx: (fromLeft ? 1 : -1) * rand(9, 14), vy: rand(3, 6), life: 38 };
        nextMeteor = t + rand(7000, 16000);
      }

      // A soft light that follows the pointer, like touching the sky.
      if (pointer.a > 0.01) {
        const glow = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 340);
        const [r, g, b] = pal.air ?? [170, 150, 255];
        glow.addColorStop(0, `rgba(${r},${g},${b},${0.07 * pointer.a})`);
        glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = glow;
        ctx.fillRect(pointer.x - 340, pointer.y - 340, 680, 680);
        ctx.globalCompositeOperation = 'source-over';
      }

      if (planet) {
        const ph = planet.height / dpr;
        ctx.drawImage(planet, -M - cur.x * 22, H - ph + M - cur.y * 12, W + M * 2, ph);
      }
    }

    function loop(t: number) {
      raf = requestAnimationFrame(loop);
      if (t - last < 33) return; // ~30 fps is plenty for a backdrop
      last = t;
      draw(t);
    }

    const onMove = (e: PointerEvent) => {
      target.x = e.clientX / W - 0.5;
      target.y = e.clientY / H - 0.5;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.a = 1;
      if (still) draw(performance.now());
    };
    const onLeave = () => (pointer.a = 0);
    let rt: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(rt);
      rt = setTimeout(resize, 120);
    };

    resize();
    if (!still) raf = requestAnimationFrame(loop);
    addEventListener('pointermove', onMove);
    document.addEventListener('pointerleave', onLeave);
    addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(rt);
      removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      removeEventListener('resize', onResize);
    };
  }, [scene, still]);

  return <canvas ref={ref} />;
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
}
