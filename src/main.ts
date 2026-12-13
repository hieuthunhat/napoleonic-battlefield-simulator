import { Text } from 'pixi.js';
import { loadBattle } from './data/load';
import type { BattleMeta } from './data/schema';
import { createApp } from './render/app';
import { buildAtlas } from './render/atlas';
import { Camera } from './render/camera';
import { Scene } from './render/scene';
import { TerrainLayer } from './render/terrainLayer';
import { Casualties } from './sim/casualties';
import type { Obstacles } from './sim/overlap';
import { buildTimeline, clockText } from './sim/time';
import { TrackSource } from './sim/track';
import type { TerrainMeta } from '../tools/terrain/bake';

async function loadObstacles(url: string): Promise<Obstacles> {
  try {
    const res = await fetch(url);
    if (!res.ok) return { rects: [], polys: [] };
    const o = (await res.json()) as Partial<Obstacles>;
    return { rects: o.rects ?? [], polys: o.polys ?? [] };
  } catch {
    return { rects: [], polys: [] };
  }
}

interface Clock {
  m: number;
  playing: boolean;
  /** true for the frame after a jump (snap figures instead of smoothing) */
  scrubbed: boolean;
  /** advance by real seconds; returns battle-minutes elapsed */
  tick(dtSeconds: number): number;
}

/**
 * Temporary time driver until Task 13's timeline: ?t= (battle-minutes, default 0), 1 battle-minute
 * per real second, Space play/pause, ←/→ ±5 min.
 */
function makeClock(meta: BattleMeta): Clock {
  const tl = buildTimeline(meta);
  const t0 = Number(new URLSearchParams(location.search).get('t') ?? 0);
  const clock: Clock = {
    m: tl.toBattle(tl.toPlayable(Number.isFinite(t0) ? t0 : 0)),
    playing: true,
    scrubbed: true,
    tick(dt) {
      if (!this.playing) return 0;
      const p = tl.toPlayable(this.m);
      const next = Math.min(tl.length, p + dt);
      const before = this.m;
      this.m = tl.toBattle(next);
      if (next >= tl.length) this.playing = false;
      return this.m - before;
    },
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') clock.playing = !clock.playing;
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      const p = tl.toPlayable(clock.m) + (e.code === 'ArrowLeft' ? -5 : 5);
      clock.m = tl.toBattle(Math.max(0, Math.min(tl.length, p)));
      clock.scrubbed = true;
    } else return;
    e.preventDefault();
  });
  return clock;
}

async function boot(): Promise<void> {
  const battle = new URLSearchParams(location.search).get('battle') ?? 'test';
  const root = import.meta.env.BASE_URL.replace(/\/$/, '');
  const battleBase = `${root}/battles/${encodeURIComponent(battle)}`;
  const base = `${battleBase}/terrain`;
  const res = await fetch(`${base}/meta.json`);
  if (!res.ok) throw new Error(`Cannot load terrain meta for "${battle}" (${res.status})`);
  const meta = (await res.json()) as TerrainMeta;
  const [data, obstacles] = await Promise.all([loadBattle(root, battle), loadObstacles(`${base}/obstacles.json`)]);

  const { app, world, layers } = await createApp(document.getElementById('app') ?? document.body);
  const cam = new Camera(
    window.innerWidth, window.innerHeight,
    meta.widthPx * meta.metresPerPixelAtMax, meta.heightPx * meta.metresPerPixelAtMax,
  );
  const terrain = new TerrainLayer(layers.terrain, base, meta);
  const track = new TrackSource(data);
  const scene = new Scene(layers, data, track, new Casualties(data, track), obstacles, buildAtlas(), cam);

  const canvas = app.canvas;
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1 / 1.15 : 1.15);
  }, { passive: false });
  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    cam.pan(e.clientX - drag.x, e.clientY - drag.y);
    drag = { x: e.clientX, y: e.clientY };
  });
  const end = (): void => { drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('dblclick', () => { /* TODO(Task 13): frame the selected unit */ });
  window.addEventListener('resize', () => cam.resize(window.innerWidth, window.innerHeight));

  const clock = makeClock(data.meta);
  const clockLabel = new Text({
    text: '',
    style: { fontFamily: 'monospace', fontSize: 14, fill: '#ffffff', stroke: { color: '#000000', width: 3 } },
  });
  clockLabel.position.set(10, 8);
  layers.overlay.addChild(clockLabel);

  app.ticker.add((ticker) => {
    const dtSeconds = Math.min(ticker.deltaMS / 1000, 0.25);
    const dtMinutes = clock.tick(dtSeconds);
    const s = 1 / cam.metresPerPixel;
    world.scale.set(s);
    world.position.set(cam.viewW / 2 - cam.x * s, cam.viewH / 2 - cam.y * s);
    terrain.update(cam);
    scene.update(clock.m, dtMinutes, clock.playing, clock.scrubbed, dtSeconds);
    clock.scrubbed = false;
    clockLabel.text = `${clockText(data.meta, clock.m)} ${clock.playing ? '▶' : '❚❚'}`;
  });
}

boot().catch((err) => {
  console.error(err);
  document.body.textContent = String(err instanceof Error ? err.message : err);
});
