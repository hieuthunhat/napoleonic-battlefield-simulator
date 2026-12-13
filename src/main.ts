import './ui/style.css';
import { loadBattle } from './data/load';
import { createApp } from './render/app';
import { buildAtlas } from './render/atlas';
import { lodAlphas } from './render/blockModel';
import { Camera } from './render/camera';
import { Overlays } from './render/overlays';
import { Scene } from './render/scene';
import { pickUnit, UnitIndex } from './render/select';
import { TerrainLayer } from './render/terrainLayer';
import { Casualties } from './sim/casualties';
import type { Obstacles } from './sim/overlap';
import { buildTimeline } from './sim/time';
import { TrackSource } from './sim/track';
import { createAbout } from './ui/about';
import { showBattleSelect } from './ui/battleSelect';
import { h } from './ui/dom';
import { EventsPanel } from './ui/events';
import { ForcesBar } from './ui/forces';
import { OobTree } from './ui/oobTree';
import { TimelineBar } from './ui/timeline';
import { Toggles } from './ui/toggles';
import { arrivalOf, UnitCard } from './ui/unitCard';
import type { Place, TerrainMeta } from '../tools/terrain/bake';

/** Panels that need snapshots (card, forces, events) refresh at most this often while playing. */
const UI_INTERVAL_MS = 200;
/** A pointer that moves further than this between down and up is a pan, not a click. */
const CLICK_SLOP_PX = 4;
/** Double-click framing never zooms in further than this (finest terrain zoom). */
const FRAME_MIN_MPP = 2.5;
/** Minimum half-size of the framed area, metres. */
const FRAME_MIN_R = 150;

async function fetchJsonOr<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url);
    return res.ok ? ((await res.json()) as T) : fallback;
  } catch {
    return fallback;
  }
}

const LEGEND = `<div class="panel-head">What you'll see</div><div class="pad legend">
<b>Forming up</b>: men shuffle into formation<br><b>Marching</b>: legs moving, dust behind<br>
<b>Engaged</b>: musket flashes, smoke drifting<br><b>Square</b>: hollow box against cavalry<br>
<b style="color:#b8860b">Wavering</b>: ragged, men drifting back, yellow !<br>
<b style="color:#c00">Routed</b>: scattering away, red !<br><b>Rallying</b>: men regroup on the flag<br>
<b style="color:#666">Surrendered</b>: hands up, white flag<br>Fallen soldiers stay on the ground.</div>`;

async function bootReplay(mount: HTMLElement, root: string, battle: string): Promise<void> {
  const base = `${root}/battles/${encodeURIComponent(battle)}/terrain`;
  const res = await fetch(`${base}/meta.json`);
  if (!res.ok) throw new Error(`Cannot load terrain meta for "${battle}" (${res.status})`);
  const tmeta = (await res.json()) as TerrainMeta;
  const [data, o, places] = await Promise.all([
    loadBattle(root, battle),
    fetchJsonOr<Partial<Obstacles>>(`${base}/obstacles.json`, {}),
    fetchJsonOr<Place[]>(`${base}/places.json`, []),
  ]);
  const obstacles: Obstacles = { rects: o.rects ?? [], polys: o.polys ?? [] };
  const meta = data.meta;
  document.title = `${meta.name} · Napoleonic Battle Replay`;

  // ---------- DOM layout (prototype: map + timeline + forces on the left, panels on the right) ----------
  const track = new TrackSource(data);
  const index = new UnitIndex(data.oob);
  const tl = buildTimeline(meta);
  const events = new EventsPanel(meta, data.events, (ev, m) => {
    bar.seek(m);
    if (ev.units[0]) select(ev.units[0]);
  });
  const t0 = Number(new URLSearchParams(location.search).get('t') ?? 0);
  const bar = new TimelineBar(meta, tl, events.events.map((e) => e.m), Number.isFinite(t0) ? t0 : 0);
  const ownArrival = (id: string): number | undefined => track.menBreakpoints(id)?.[0];
  const card = new UnitCard({ meta, nodes: index.nodes, arrival: ownArrival });
  const forces = new ForcesBar(meta, data.oob);
  const toggles = new Toggles();
  const oob = new OobTree(meta, data.oob, (id) => {
    select(id);
    frameUnit(id);
  });
  const about = createAbout(meta);
  const back = h('a', { class: 'back', href: location.pathname }, '← Battles');
  const mapEl = h('div', { class: 'map' });
  const legend = h('div', { class: 'panel' });
  legend.innerHTML = LEGEND;
  mount.replaceChildren(
    h(
      'div',
      { class: 'replay' },
      h(
        'div',
        { class: 'main' },
        h('header', { class: 'topbar' }, back, h('span', { class: 'title' }, meta.name), h('span', { class: 'muted' }, meta.date), h('span', { class: 'spacer' }), about.button),
        mapEl,
        bar.el,
        forces.el,
      ),
      h('aside', { class: 'side' }, card.el, events.el, oob.el, toggles.el, legend),
    ),
    about.dialog,
  );

  // ---------- renderer ----------
  const { app, world, layers } = await createApp(mapEl);
  const cam = new Camera(
    mapEl.clientWidth, mapEl.clientHeight,
    tmeta.widthPx * tmeta.metresPerPixelAtMax, tmeta.heightPx * tmeta.metresPerPixelAtMax,
  );
  const terrain = new TerrainLayer(layers.terrain, base, tmeta);
  const scene = new Scene(layers, data, track, new Casualties(data, track), obstacles, buildAtlas(), cam);
  const overlays = new Overlays(layers.overlay, index, track, places);
  new ResizeObserver(() => {
    cam.resize(mapEl.clientWidth, mapEl.clientHeight);
    app.resize();
  }).observe(mapEl);

  // ---------- selection ----------
  let selected: string | null = null;
  let uiDirty = true;
  function select(id: string | null): void {
    selected = id;
    oob.setSelected(id);
    uiDirty = true;
  }
  /** Frame a unit: where it is now, or where it first appears if it has not arrived yet. */
  function frameUnit(id: string): void {
    let b = index.box(id, track.at(bar.m));
    const arrive = arrivalOf(id, ownArrival, index.leafOf.get(id) ?? []);
    if (!b && arrive !== undefined) b = index.box(id, track.at(arrive));
    if (!b) return;
    const r = Math.max(b.w, b.d, 2 * FRAME_MIN_R) / 2;
    cam.frame([b.cx - r, b.cy - r, b.cx + r, b.cy + r]);
    if (cam.metresPerPixel < FRAME_MIN_MPP) cam.zoomAt(cam.viewW / 2, cam.viewH / 2, FRAME_MIN_MPP / cam.metresPerPixel);
  }

  // ---------- map input: wheel zoom, drag pan, click select, double-click frame ----------
  const canvas = app.canvas;
  const local = (e: MouseEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [x, y] = local(e);
    cam.zoomAt(x, y, e.deltaY < 0 ? 1 / 1.15 : 1.15);
  }, { passive: false });
  let drag: { x: number; y: number; x0: number; y0: number; moved: boolean } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > CLICK_SLOP_PX) drag.moved = true;
    if (!drag.moved) return;
    cam.pan(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved) {
      const [x, y] = local(e);
      const id = pickUnit(index, scene.snapshots, cam, x, y, lodAlphas(cam.metresPerPixel));
      if (id) select(id);
    }
    drag = null;
    canvas.style.cursor = '';
  });
  canvas.addEventListener('pointercancel', () => { drag = null; canvas.style.cursor = ''; });
  canvas.addEventListener('dblclick', () => { if (selected) frameUnit(selected); });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && selected && !about.dialog.open) select(null);
  });

  // ---------- frame loop ----------
  // Order: clock.tick → world transform → terrain → scene (consumes `scrubbed`) → clear `scrubbed`.
  let lastUi = -Infinity;
  app.ticker.add((ticker) => {
    const dtSeconds = Math.min(ticker.deltaMS / 1000, 0.25);
    const dtMinutes = bar.tick(dtSeconds);
    const s = 1 / cam.metresPerPixel;
    world.scale.set(s);
    world.position.set(cam.viewW / 2 - cam.x * s, cam.viewH / 2 - cam.y * s);
    terrain.update(cam);
    if (bar.scrubbed) uiDirty = true;
    scene.update(bar.m, dtMinutes, bar.playing, bar.scrubbed, dtSeconds);
    bar.scrubbed = false;
    const snaps = scene.snapshots;
    overlays.update(cam, bar.m, snaps, selected, toggles.state, lodAlphas(cam.metresPerPixel));
    bar.sync();
    const now = performance.now();
    if (uiDirty || now - lastUi >= UI_INTERVAL_MS) {
      uiDirty = false;
      lastUi = now;
      card.update(selected, bar.m, snaps);
      forces.update(snaps);
      events.update(bar.m);
    }
  });
}

async function boot(): Promise<void> {
  const mount = document.getElementById('app') ?? document.body;
  const root = import.meta.env.BASE_URL.replace(/\/$/, '');
  const battle = new URLSearchParams(location.search).get('battle');
  if (battle) await bootReplay(mount, root, battle);
  else await showBattleSelect(mount, root);
}

boot().catch((err) => {
  console.error(err);
  const mount = document.getElementById('app') ?? document.body;
  mount.replaceChildren(
    h('div', { class: 'fatal' }, String(err instanceof Error ? err.message : err), h('br'), h('a', { href: location.pathname }, '← Battles')),
  );
});
