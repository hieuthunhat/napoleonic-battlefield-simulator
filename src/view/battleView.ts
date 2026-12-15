/**
 * The battle view shared by the replay and the keyframe editor: data + terrain loading, the DOM layout
 * (map, timeline, forces bar, side column), the renderer, selection, map input and the frame loop.
 * Callers choose the side-column panels and may take over map drags (the editor's unit moves).
 */
import { loadBattle } from '../data/load';
import type { BattleData, BattleMeta } from '../data/schema';
import { stressBattle, stressTarget } from '../data/stress';
import { createApp, type Layers } from '../render/app';
import { buildAtlas } from '../render/atlas';
import { buildDetailAtlas } from '../render/detailAtlas';
import { cameraLodAlphas } from '../render/blockModel';
import { Camera, wheelZoomFactor } from '../render/camera';
import { Overlays } from '../render/overlays';
import { Scene } from '../render/scene';
import { pickUnit, UnitIndex } from '../render/select';
import { TerrainLayer } from '../render/terrainLayer';
import { Casualties } from '../sim/casualties';
import type { Obstacles } from '../sim/overlap';
import { buildTimeline, dateText } from '../sim/time';
import { TrackSource } from '../sim/track';
import { createAbout } from '../ui/about';
import { h, setText } from '../ui/dom';
import { createMusic } from '../ui/music';
import { EventsPanel } from '../ui/events';
import { ForcesBar } from '../ui/forces';
import { OobTree } from '../ui/oobTree';
import { TimelineBar } from '../ui/timeline';
import { HqSource } from '../sim/hq';
import { Toggles } from '../ui/toggles';
import { arrivalOf, UnitCard } from '../ui/unitCard';
import type { Place, TerrainMeta } from '../../tools/terrain/bake';

/** Panels that need snapshots (card, forces, events) refresh at most this often while playing. */
const UI_INTERVAL_MS = 200;
/** A pointer that moves further than this between down and up is a pan, not a click. */
export const CLICK_SLOP_PX = 4;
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

/** The standard panels, built by the view; the caller arranges them in the side column. */
export interface ViewPanels {
  card: UnitCard;
  events: EventsPanel;
  oob: OobTree;
  toggles: Toggles;
}

/** A map drag taken over by the caller (instead of panning). x, y are canvas-local pixels. */
export interface MapDrag {
  move(x: number, y: number, e: PointerEvent): void;
  /** `moved` is false for a click (the pointer stayed within CLICK_SLOP_PX). */
  end(x: number, y: number, moved: boolean, e: PointerEvent): void;
}

export interface ViewOptions {
  /** Document title after the battle name, e.g. "Napoleonic Battle Replay". */
  titleSuffix: string;
  back: { href: string; text: string };
  side(panels: ViewPanels, ctx: { meta: BattleMeta; index: UnitIndex }): HTMLElement[];
  /** Extra top-bar items, before the About button. */
  topbar?: HTMLElement[];
  /** March-music player in the top bar, next to About. */
  music?: boolean;
  /** Pointer down (left button) on the map: return a drag to take it over, or null for pan/click-select. */
  mapDrag?(x: number, y: number, e: PointerEvent): MapDrag | null;
  onSelect?(id: string | null): void;
  /** Every frame, after the scene and overlays. */
  onFrame?(): void;
}

export interface BattleView {
  readonly root: string;
  readonly battle: string;
  readonly meta: BattleMeta;
  readonly data: BattleData;
  readonly track: TrackSource;
  readonly bar: TimelineBar;
  readonly cam: Camera;
  readonly scene: Scene;
  readonly index: UnitIndex;
  readonly layers: Layers;
  readonly canvas: HTMLCanvasElement;
  readonly selected: string | null;
  readonly panels: ViewPanels;
  select(id: string | null): void;
  frameUnit(id: string): void;
  /** Replace the battle data (same OOB and events): rebuilds tracks and casualties, snaps figures. */
  setData(d: BattleData): void;
  /** Refresh the card/forces/events panels on the next frame. */
  refreshPanels(): void;
}

export async function bootBattleView(mount: HTMLElement, root: string, battle: string, opts: ViewOptions): Promise<BattleView> {
  const base = `${root}/battles/${encodeURIComponent(battle)}/terrain`;
  const res = await fetch(`${base}/meta.json`);
  if (!res.ok) throw new Error(`Cannot load terrain meta for "${battle}" (${res.status})`);
  const tmeta = (await res.json()) as TerrainMeta;
  const [loaded, o, places] = await Promise.all([
    loadBattle(root, battle),
    fetchJsonOr<Partial<Obstacles>>(`${base}/obstacles.json`, {}),
    fetchJsonOr<Place[]>(`${base}/places.json`, []),
  ]);
  // ?battle=test&stress=N: fixture-only synthetic scale test (no-op for every other battle).
  let data = stressBattle(loaded, stressTarget(battle, location.search));
  const obstacles: Obstacles = { rects: o.rects ?? [], polys: o.polys ?? [] };
  const meta = data.meta;
  document.title = `${meta.name} · ${opts.titleSuffix}`;

  // ---------- DOM layout (prototype: map + timeline + forces on the left, panels on the right) ----------
  let track = new TrackSource(data);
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
  const panels: ViewPanels = { card, events, oob, toggles };
  const about = createAbout(meta, { music: opts.music, root });
  const back = h('a', { class: 'back', href: opts.back.href }, opts.back.text);
  const year = Number.parseInt(meta.date.slice(0, 4), 10);
  const music = opts.music ? createMusic(data.oob, Number.isFinite(year) ? year : undefined) : null;
  if (music) back.addEventListener('click', () => music.stop()); // leaving the battle
  const mapEl = h('div', { class: 'map' });
  const dateEl = h('span', { class: 'muted' }, dateText(meta, bar.m));
  mount.replaceChildren(
    h(
      'div',
      { class: 'replay' },
      h(
        'div',
        { class: 'main' },
        h(
          'header',
          { class: 'topbar' },
          back,
          h('span', { class: 'title' }, meta.name),
          dateEl,
          h('span', { class: 'spacer' }),
          ...(opts.topbar ?? []),
          ...(music ? [music.el] : []),
          about.button,
        ),
        mapEl,
        bar.el,
        forces.el,
      ),
      h('aside', { class: 'side' }, ...opts.side(panels, { meta, index })),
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
  const atlas = buildAtlas();
  // period colours and headgear follow the battle's year
  const detailAtlas = buildDetailAtlas({ year: Number(data.meta.date.slice(0, 4)) || undefined });
  let casualties = new Casualties(data, track);
  const scene = new Scene(layers, data, track, casualties, obstacles, atlas, cam, detailAtlas, new HqSource(data, data.meta));
  const overlays = new Overlays(layers.overlay, index, track, places);
  // dev only: lets the browser checks drive the clock and camera (as music.ts exposes __music)
  if (import.meta.env.DEV) (window as unknown as { __view?: object }).__view = { cam, bar, scene, index };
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
    opts.onSelect?.(id);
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
    cam.zoomAt(x, y, wheelZoomFactor(e.deltaY, e.deltaMode));
  }, { passive: false });
  let drag: { x: number; y: number; x0: number; y0: number; moved: boolean; custom: MapDrag | null } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const [x, y] = local(e);
    const custom = opts.mapDrag?.(x, y, e) ?? null;
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, custom };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > CLICK_SLOP_PX) drag.moved = true;
    if (!drag.moved) return;
    if (drag.custom) {
      const [x, y] = local(e);
      drag.custom.move(x, y, e);
      canvas.style.cursor = 'move';
      return;
    }
    cam.pan(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointerup', (e) => {
    if (drag?.custom) {
      const [x, y] = local(e);
      drag.custom.end(x, y, drag.moved, e);
    } else if (drag && !drag.moved) {
      const [x, y] = local(e);
      const id = pickUnit(index, scene.snapshots, cam, x, y, cameraLodAlphas(cam));
      if (id) select(id);
    }
    drag = null;
    canvas.style.cursor = '';
  });
  canvas.addEventListener('pointercancel', (e) => {
    if (drag?.custom) {
      const [x, y] = local(e);
      drag.custom.end(x, y, false, e);
    }
    drag = null;
    canvas.style.cursor = '';
  });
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
    scene.showCommanders = toggles.state.commanders;
    scene.update(bar.m, dtMinutes, bar.playing, bar.scrubbed, dtSeconds);
    bar.scrubbed = false;
    const snaps = scene.snapshots;
    overlays.update(cam, bar.m, snaps, selected, toggles.state, cameraLodAlphas(cam), scene.blocks.labels, scene.hqRiders);
    opts.onFrame?.();
    bar.sync();
    const now = performance.now();
    if (uiDirty || now - lastUi >= UI_INTERVAL_MS) {
      uiDirty = false;
      lastUi = now;
      card.update(selected, bar.m, snaps);
      forces.update(snaps);
      events.update(bar.m);
      setText(dateEl, dateText(meta, bar.m));
    }
  });

  return {
    root,
    battle,
    meta,
    get data() { return data; },
    get track() { return track; },
    bar,
    cam,
    scene,
    index,
    layers,
    canvas,
    get selected() { return selected; },
    panels,
    select,
    frameUnit,
    setData(d: BattleData): void {
      data = d;
      track = new TrackSource(d); // reuses the tracks of unchanged units
      casualties = new Casualties(d, track, casualties); // and their casualties and body positions
      scene.setSource(track, casualties);
      overlays.setSource(track);
      bar.scrubbed = true;
      uiDirty = true;
    },
    refreshPanels(): void {
      uiDirty = true;
    },
  };
}
