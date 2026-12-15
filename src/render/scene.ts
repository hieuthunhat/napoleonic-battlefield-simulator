import type { BattleData, OobNode } from '../data/schema';
import { flattenOob } from '../data/validate';
import type { Body, Casualties } from '../sim/casualties';
import { placeFigures, type Figure } from '../sim/figures';
import { frontage } from '../sim/formation';
import { farThreshold, lodFor, type Lod } from '../sim/lod';
import { leafDescendants, meleeEnemy } from '../sim/melee';
import { meleeKey, resolveOverlap, type Obstacles, type UnitInfo } from '../sim/overlap';
import type { SnapshotSource, UnitSnapshot } from '../sim/snapshot';
import type { Layers } from './app';
import type { Atlas } from './atlas';
import { BlockLayer } from './blockLayer';
import { blockGroups, lodAlphas } from './blockModel';
import type { Camera } from './camera';
import { DeathFx, newDeaths } from './deathFx';
import { FigureLayer } from './figureLayer';
import { HqLayer } from './hqLayer';
import type { HqRider, HqSource } from '../sim/hq';
import { Fx } from './fx';

/** Figures are placed for leaf units whose box is within this many metres of the view. */
const VIEW_MARGIN = 200;
/** Smoothing speed caps, metres per battle-minute. */
const SPEED = 65;
const SPEED_ROUTED = 100;
/**
 * Most battle-minutes one real frame can play: the top speed (4 battle-minutes a second) times the longest
 * frame the loop passes on (0.25 s). A playing frame that moves further jumped a gap in the timeline
 * (Leipzig's nights) and is treated as a scrub.
 */
export const MAX_FRAME_MINUTES = 1;

interface Smoothed {
  x: number;
  y: number;
  /** update() call that last touched this entry */
  stamp: number;
}

/**
 * Per-frame compositor: snapshots → figures (placed, overlap-resolved, smoothed) → FigureLayer, and
 * aggregated blocks → BlockLayer, cross-faded by zoom.
 */
export class Scene {
  readonly figures: FigureLayer;
  readonly blocks: BlockLayer;
  readonly fx: Fx;
  readonly deaths: DeathFx;
  readonly hqLayer: HqLayer;
  /** commanders on the map (the `commanders` toggle) */
  showCommanders = true;
  /** the riders drawn by the last update(), for the name labels */
  hqRiders: readonly HqRider[] = [];
  lod: Lod | undefined;
  /** the snapshots of the last update() (shared with the overlays and UI panels) */
  snapshots: ReadonlyMap<string, UnitSnapshot> = new Map();
  private nodes: Map<string, OobNode>;
  /** leaf ids (the only units with figures), OOB pre-order */
  private leaves: string[];
  /** unit id -> its leaf descendants (itself for a leaf) */
  private leafOf: Map<string, string[]>;
  /** unit id -> figure idx -> last smoothed position (nested: no per-figure string keys) */
  private last = new Map<string, Map<number, Smoothed>>();
  private lastCount = 0;
  private stamp = 0;
  private animTime = 0;
  /** battle minute of the previous update(): a playing frame animates the deaths in (mPrev, m] */
  private mPrev = NaN;
  private hideBody = (b: Body): boolean => this.deaths.hides(b);

  constructor(
    layers: Layers,
    data: BattleData,
    private track: SnapshotSource,
    private casualties: Casualties,
    private obstacles: Obstacles,
    private atlas: Atlas,
    private camera: Camera,
    /** detailed atlas for close zoom (detailAtlas.ts); optional */
    private detail?: Atlas,
    private hq?: HqSource,
  ) {
    const flat = flattenOob(data.oob);
    this.nodes = new Map([...flat].map(([id, e]) => [id, e.node]));
    this.leaves = [...flat].filter(([, e]) => !e.node.children?.length).map(([id]) => id);
    this.leafOf = leafDescendants(data.oob);
    this.figures = new FigureLayer(layers.bodies, layers.figures, atlas, this.nodes, detail);
    this.fx = new Fx(layers.fx, this.nodes);
    this.deaths = new DeathFx(layers.figures, layers.fx, this.nodes, this.leafOf);
    this.hqLayer = new HqLayer(layers.figures);
    this.blocks = new BlockLayer(layers.blocks, blockGroups(data.oob), data.meta);
  }

  /** Swap in rebuilt tracks/casualties (the editor, after an edit). The next update should be scrubbed. */
  setSource(track: SnapshotSource, casualties: Casualties): void {
    this.track = track;
    this.casualties = casualties;
  }

  update(m: number, dtMinutes: number, playing: boolean, scrubbed: boolean, dtSeconds = 0): void {
    const cam = this.camera;
    // across a night gap one playing frame jumps hours: a scrub, so the night's deaths do not all spawn
    if (dtMinutes > MAX_FRAME_MINUTES + 1e-6) scrubbed = true;
    this.stamp++; // every call, so figures not drawn last frame (e.g. zoomed out) snap on return
    const snaps = this.track.at(m);
    this.snapshots = snaps;
    const far = farThreshold(cam.fitMpp); // R36
    this.lod = lodFor(cam.metresPerPixel, this.lod, far);
    const alphas = lodAlphas(cam.metresPerPixel, far);
    if (playing) this.animTime += dtSeconds;

    this.figures.alpha = alphas.near;
    if (alphas.near > 0) {
      const figs = this.place(snaps, m);
      this.smooth(figs, snaps, dtMinutes, playing && !scrubbed);
      const bodies = this.casualties.bodiesAt(m);
      if (scrubbed) this.deaths.clear();
      else if (playing) {
        // only this frame's deaths: (mPrev, m], and never more than the frame's own dtMinutes (at most
        // MAX_FRAME_MINUTES, larger jumps are scrubs above) back, so a jump that was not flagged as a
        // scrub still cannot replay a burst of old deaths
        const from = Math.max(this.mPrev, m - dtMinutes);
        if (from < m) this.deaths.spawn(newDeaths(bodies, from, m), snaps, cam);
        this.deaths.step(dtSeconds);
      }
      this.figures.draw(figs, bodies, snaps, cam, this.animTime, m, this.hideBody);
      this.deaths.draw(this.figures.usesDetail(cam.metresPerPixel) && this.detail ? this.detail : this.atlas, cam);
      if (this.hq && this.showCommanders) {
        this.hqRiders = this.hq.at(m, snaps);
        this.hqLayer.draw(this.hqRiders, this.figures.usesDetail(cam.metresPerPixel) && this.detail ? this.detail : this.atlas, cam, this.animTime, true);
      } else this.dropHq();
      if (scrubbed) this.fx.clear();
      else if (playing) this.fx.step(dtMinutes, snaps, figs, m);
    } else {
      this.fx.clear(); // not stepped while hidden: drop them rather than show stale smoke on return
      this.deaths.clear(); // and no death replays on zooming back in
      this.dropHq();
    }
    this.mPrev = m;
    this.deaths.alpha = alphas.near;
    this.hqLayer.alpha = alphas.near;
    this.fx.alpha = alphas.near;
    this.fx.draw(cam);
    this.blocks.draw(snaps, cam, alphas);
  }

  private dropHq(): void {
    if (this.hqRiders.length) this.hqLayer.clear();
    this.hqRiders = [];
  }

  private place(snaps: ReadonlyMap<string, UnitSnapshot>, m: number): Figure[] {
    const cam = this.camera;
    const [x0, y0] = cam.screenToWorld(0, 0);
    const [x1, y1] = cam.screenToWorld(cam.viewW, cam.viewH);
    const figs: Figure[] = [];
    const units = new Map<string, UnitInfo>();
    const meleePairs = new Set<string>();
    for (const id of this.leaves) {
      const s = snaps.get(id);
      const node = this.nodes.get(id)!;
      if (!s) continue;
      const half = frontage(node.arm, s.formation, Math.round(s.men / 25)) / 2 + VIEW_MARGIN;
      if (s.pos[0] + half < x0 || s.pos[0] - half > x1 || s.pos[1] + half < y0 || s.pos[1] - half > y1) continue;
      let enemy: [number, number] | undefined;
      if (s.state === 'melee') {
        enemy = meleeEnemy(s.meleeWith, this.leafOf, (u) => snaps.get(u))?.pos;
        for (const other of s.meleeWith) for (const l of this.leafOf.get(other) ?? [other]) meleePairs.add(meleeKey(id, l));
      }
      const alive = this.casualties.aliveAt(id, m);
      if (alive.length === 0) continue;
      for (const f of placeFigures(node, s, m, alive, enemy)) figs.push(f);
      units.set(id, { side: node.side, arm: node.arm, facing: s.facing });
    }
    return resolveOverlap(figs, units, this.obstacles, meleePairs);
  }

  /** Playback: glide toward targets at a capped speed. Otherwise (paused, scrub, first sight): snap. */
  private smooth(figs: Figure[], snaps: ReadonlyMap<string, UnitSnapshot>, dtMinutes: number, glide: boolean): void {
    const now = this.stamp;
    const prev = now - 1;
    let unitId = '';
    let unit: Map<number, Smoothed> | undefined;
    for (const f of figs) {
      if (f.unitId !== unitId || !unit) {
        unitId = f.unitId;
        unit = this.last.get(unitId);
        if (!unit) this.last.set(unitId, (unit = new Map()));
      }
      const e = unit.get(f.idx);
      if (!e) {
        unit.set(f.idx, { x: f.x, y: f.y, stamp: now });
        this.lastCount++;
        continue;
      }
      if (glide && e.stamp === prev) {
        const step = (snaps.get(f.unitId)?.state === 'routed' ? SPEED_ROUTED : SPEED) * dtMinutes;
        const dx = f.x - e.x, dy = f.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d > step && d > 0) {
          e.x += (dx / d) * step;
          e.y += (dy / d) * step;
          f.x = e.x;
          f.y = e.y;
        } else {
          e.x = f.x;
          e.y = f.y;
        }
      } else {
        e.x = f.x;
        e.y = f.y;
      }
      e.stamp = now;
    }
    if (this.lastCount > 2 * figs.length + 1024) {
      let n = 0;
      for (const [id, u] of this.last) {
        for (const [idx, e] of u) if (e.stamp !== now) u.delete(idx);
        if (u.size === 0) this.last.delete(id);
        n += u.size;
      }
      this.lastCount = n;
    }
  }
}
