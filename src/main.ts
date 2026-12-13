import { createApp } from './render/app';
import { Camera } from './render/camera';
import { TerrainLayer } from './render/terrainLayer';
import type { TerrainMeta } from '../tools/terrain/bake';

async function boot(): Promise<void> {
  const battle = new URLSearchParams(location.search).get('battle') ?? 'test';
  const base = `${import.meta.env.BASE_URL}battles/${encodeURIComponent(battle)}/terrain`;
  const res = await fetch(`${base}/meta.json`);
  if (!res.ok) throw new Error(`Cannot load terrain meta for "${battle}" (${res.status})`);
  const meta = (await res.json()) as TerrainMeta;

  const { app, world, layers } = await createApp(document.getElementById('app') ?? document.body);
  const cam = new Camera(
    window.innerWidth, window.innerHeight,
    meta.widthPx * meta.metresPerPixelAtMax, meta.heightPx * meta.metresPerPixelAtMax,
  );
  const terrain = new TerrainLayer(layers.terrain, base, meta);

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

  app.ticker.add(() => {
    const s = 1 / cam.metresPerPixel;
    world.scale.set(s);
    world.position.set(cam.viewW / 2 - cam.x * s, cam.viewH / 2 - cam.y * s);
    terrain.update(cam);
  });
}

boot().catch((err) => {
  console.error(err);
  document.body.textContent = String(err instanceof Error ? err.message : err);
});
