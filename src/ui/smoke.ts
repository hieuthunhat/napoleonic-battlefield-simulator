/**
 * Pixel smoke drifting over the painting backdrops: a low-resolution canvas (one cell = PX screen pixels,
 * shown with `image-rendering: pixelated`) with soft grey puffs that drift sideways, swell and wrap round.
 * Nothing runs when the user prefers reduced motion, the tab is hidden or the element is off the page.
 */
import { h } from './dom';

const PX = 6;
const PUFFS = 16;
const FPS = 30;

interface Puff {
  x: number;
  y: number;
  r: number;
  vx: number;
  a: number;
  phase: number;
  shade: number;
}

export interface Smoke {
  el: HTMLCanvasElement;
  dispose(): void;
}

const reducedMotion = (): boolean =>
  typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createSmoke(): Smoke {
  const el = h('canvas', { class: 'backdrop-smoke', 'aria-hidden': 'true' });
  if (reducedMotion()) return { el, dispose() {} };
  const ctx = el.getContext('2d');
  if (!ctx) return { el, dispose() {} };

  let w = 0, hgt = 0;
  const puffs: Puff[] = [];
  const spawn = (p: Puff | null, anywhere: boolean): Puff => {
    const q = p ?? ({} as Puff);
    q.r = 5 + Math.random() * 14;
    q.vx = -(0.6 + Math.random() * 1.6); // cells per second, drifting left
    q.x = anywhere ? Math.random() * (w + 2 * q.r) - q.r : w + q.r;
    q.y = hgt * (0.35 + Math.random() * 0.65);
    q.a = 0.07 + Math.random() * 0.13;
    q.phase = Math.random() * Math.PI * 2;
    q.shade = 200 + Math.floor(Math.random() * 45);
    return q;
  };
  const resize = (): void => {
    const nw = Math.max(1, Math.ceil(window.innerWidth / PX));
    const nh = Math.max(1, Math.ceil(window.innerHeight / PX));
    if (nw === w && nh === hgt) return;
    w = el.width = nw;
    hgt = el.height = nh;
    puffs.length = 0;
    for (let i = 0; i < PUFFS; i++) puffs.push(spawn(null, true));
  };

  let raf = 0;
  let last = 0;
  let stopped = false;
  const frame = (t: number): void => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    if (!el.isConnected || document.hidden) {
      last = t;
      return;
    }
    if (t - last < 1000 / FPS) return;
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    resize();
    ctx.clearRect(0, 0, w, hgt);
    for (const p of puffs) {
      p.x += p.vx * dt;
      p.phase += dt * 0.5;
      if (p.x < -p.r * 1.5) spawn(p, false);
      const r = p.r * (1 + 0.12 * Math.sin(p.phase));
      const y = p.y + Math.sin(p.phase * 0.7) * 2;
      // three stacked discs: a soft core with a ragged rim
      for (let k = 0; k < 3; k++) {
        const ox = (k - 1) * r * 0.55;
        const oy = (k === 1 ? -0.25 : 0.1) * r;
        ctx.fillStyle = `rgba(${p.shade},${p.shade},${p.shade - 8},${p.a})`;
        ctx.beginPath();
        ctx.arc(Math.round(p.x + ox), Math.round(y + oy), Math.max(1, Math.round(r * (k === 1 ? 0.75 : 0.55))), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
  raf = requestAnimationFrame(frame);
  return {
    el,
    dispose() {
      stopped = true;
      cancelAnimationFrame(raf);
    },
  };
}
