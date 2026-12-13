import type { BattleData, OobNode } from '../data/schema';
import { flattenOob } from '../data/validate';
import type { Casualties } from '../sim/casualties';
import { placeFigures, type Figure } from '../sim/figures';
import { frontage } from '../sim/formation';
import { lodFor, type Lod } from '../sim/lod';
import { meleeKey, resolveOverlap, type Obstacles, type UnitInfo } from '../sim/overlap';
import type { UnitSnapshot } from '../sim/snapshot';
import type { TrackSource } from '../sim/track';
import type { Layers } from './app';
import type { Atlas } from './atlas';
import { BlockLayer } from './blockLayer';
import { blockGroups, lodAlphas } from './blockModel';
import type { Camera } from './camera';
import { FigureLayer } from './figureLayer';
import { Fx } from './fx';

/** Figures are placed for leaf units whose box is within this many metres of the view. */
const VIEW_MARGIN = 200;
/** Smoothing speed caps, metres per battle-minute. */
const SPEED = 65;
const SPEED_ROUTED = 100;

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
  lod: Lod | undefined;
  /** the snapshots of the last update() (shared with the overlays and UI panels) */
  snapshots: ReadonlyMap<string, UnitSnapshot> = new Map();
  private nodes: Map<string, OobNode>;
  /** leaf ids (the only units with figures), OOB pre-order */
  private leaves: string[];
  /** unit id -> its leaf descendants (itself for a leaf) */
  private leafOf = new Map<string, string[]>();
  /** unit id -> figure idx -> last smoothed position (nested: no per-figure string keys) */
  private last = new Map<string, Map<number, Smoothed>>();
  private lastCount = 0;
  private stamp = 0;
  private animTime = 0;

  constructor(
    layers: Layers,
    data: BattleData,
    private track: TrackSource,
    private casualties: Casualties,
    private obstacles: Obstacles,
    atlas: Atlas,
    private camera: Camera,
  ) {
    const flat = flattenOob(data.oob);
    this.nodes = new Map([...flat].map(([id, e]) => [id, e.node]));
    this.leaves = [...flat].filter(([, e]) => !e.node.children?.length).map(([id]) => id);
    const collect = (n: OobNode): string[] => (n.children?.length ? n.children.flatMap(collect) : [n.id]);
    for (const [id, e] of flat) this.leafOf.set(id, collect(e.node));
    this.figures = new FigureLayer(layers.bodies, layers.figures, atlas, this.nodes);
    this.fx = new Fx(layers.fx, this.nodes);
    this.blocks = new BlockLayer(layers.blocks, blockGroups(data.oob), data.meta);
  }

  /** Swap in rebuilt tracks/casualties (the editor, after an edit). The next update should be scrubbed. */
  setSource(track: TrackSource, casualties: Casualties): void {
    this.track = track;
    this.casualties = casualties;
  }

  update(m: number, dtMinutes: number, playing: boolean, scrubbed: boolean, dtSeconds = 0): void {
    const cam = this.camera;
    this.stamp++; // every call, so figures not drawn last frame (e.g. zoomed out) snap on return
    const snaps = this.track.at(m);
    this.snapshots = snaps;
    this.lod = lodFor(cam.metresPerPixel, this.lod);
    const alphas = lodAlphas(cam.metresPerPixel);
    if (playing) this.animTime += dtSeconds;

    this.figures.alpha = alphas.near;
    if (alphas.near > 0) {
      const figs = this.place(snaps, m);
      this.smooth(figs, snaps, dtMinutes, playing && !scrubbed);
      this.figures.draw(figs, this.casualties.bodiesAt(m), snaps, cam, this.animTime);
      if (scrubbed) this.fx.clear();
      else if (playing) this.fx.step(dtMinutes, snaps, figs);
    } else this.fx.clear(); // not stepped while hidden: drop them rather than show stale smoke on return
    this.fx.alpha = alphas.near;
    this.fx.draw(cam);
    this.blocks.draw(snaps, cam, alphas);
  }

  private snapOf(snaps: ReadonlyMap<string, UnitSnapshot>, id: string): UnitSnapshot | undefined {
    const s = snaps.get(id);
    if (s) return s;
    for (const l of this.leafOf.get(id) ?? []) {
      const ls = snaps.get(l);
      if (ls) return ls;
    }
    return undefined;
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
        for (const other of s.meleeWith) {
          const os = this.snapOf(snaps, other);
          if (os && !enemy) enemy = os.pos;
          for (const l of this.leafOf.get(other) ?? [other]) meleePairs.add(meleeKey(id, l));
        }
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
