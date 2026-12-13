import { Container, Graphics, Text } from 'pixi.js';
import type { Place } from '../../tools/terrain/bake';
import type { SnapshotSource, UnitSnapshot } from '../sim/snapshot';
import type { Block } from './blockModel';
import type { Camera } from './camera';
import type { UnitIndex } from './select';


export interface OverlayToggles {
  names: boolean;
  places: boolean;
  trails: boolean;
  estimated: boolean;
}

/** Movement trail: the last TRAIL_MIN battle-minutes, sampled every TRAIL_STEP. */
export const TRAIL_MIN = 60;
const TRAIL_STEP = 2;
const SELECT_COL = 0xffe14d;
const EST_COL = 0xffffff;
const MARGIN_PX = 40;

/** Screen corners of an oriented box, padded by `padPx` and at least `minPx` across. */
function screenCorners(b: Pick<Block, 'cx' | 'cy' | 'w' | 'd' | 'facing'>, cam: Camera, padPx: number, minPx = 0): [number, number][] {
  const mpp = cam.metresPerPixel;
  const hw = Math.max(b.w / 2 + padPx * mpp, (minPx / 2) * mpp);
  const hd = Math.max(b.d / 2 + padPx * mpp, (minPx / 2) * mpp);
  const rx = Math.cos(b.facing), ry = Math.sin(b.facing), fx = Math.sin(b.facing), fy = -Math.cos(b.facing);
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) =>
    cam.worldToScreen(b.cx + rx * hw * u + fx * hd * v, b.cy + ry * hw * u + fy * hd * v),
  );
}

function dashedPoly(g: Graphics, pts: [number, number][], on = 4, off = 3): void {
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i]!, [bx, by] = pts[(i + 1) % pts.length]!;
    const len = Math.hypot(bx - ax, by - ay);
    if (len === 0) continue;
    const ux = (bx - ax) / len, uy = (by - ay) / len;
    for (let s = 0; s < len; s += on + off) {
      const e = Math.min(len, s + on);
      g.moveTo(ax + ux * s, ay + uy * s).lineTo(ax + ux * e, ay + uy * e);
    }
  }
}

/**
 * Screen-space map overlays on `layers.overlay` (ruling R22): selected-unit highlight, its movement
 * trail, dotted outlines on `estimated` snapshots, unit-name and place-name labels.
 */
export class Overlays {
  private g = new Graphics();
  private placeLabels = new Container();
  private unitLabels = new Container();
  private placeTexts: { p: Place; t: Text }[] = [];
  private unitTexts = new Map<string, Text>();
  /** trail samples keyed by battle-minute (grid-aligned), for `trailId` */
  private trailId: string | null = null;
  private samples = new Map<number, [number, number] | null>();

  constructor(
    layer: Container,
    private index: UnitIndex,
    private source: SnapshotSource,
    places: Place[],
  ) {
    layer.addChild(this.g, this.placeLabels, this.unitLabels);
    for (const p of places) {
      const t = new Text({
        text: p.name,
        style: {
          fontFamily: 'Georgia, serif',
          fontStyle: 'italic',
          fontSize: 16,
          fill: '#3b2f1a',
          stroke: { color: 'rgba(255,250,230,0.85)', width: 4 },
        },
        resolution: 2,
      });
      t.anchor.set(0.5, 0.5);
      this.placeLabels.addChild(t);
      this.placeTexts.push({ p, t });
    }
  }

  /** Swap the snapshot source (the editor, after an edit); drops the cached trail. */
  setSource(source: SnapshotSource): void {
    this.source = source;
    this.trailId = null;
    this.samples.clear();
  }

  update(
    cam: Camera,
    m: number,
    snaps: ReadonlyMap<string, UnitSnapshot>,
    selected: string | null,
    toggles: OverlayToggles,
    alphas: { near: number; mid: number; far: number },
  ): void {
    const g = this.g;
    g.clear();
    const inView = (sx: number, sy: number): boolean =>
      sx > -MARGIN_PX && sy > -MARGIN_PX && sx < cam.viewW + MARGIN_PX && sy < cam.viewH + MARGIN_PX;

    // Units of the tier that is drawn: leaves (figures), brigade blocks or division blocks.
    const tier = alphas.near >= 0.5 ? this.index.leaves : alphas.mid >= alphas.far ? this.index.brigades : this.index.divisions;

    if (toggles.estimated) {
      for (const id of tier) {
        const est = (this.index.leafOf.get(id) ?? [id]).some((l) => snaps.get(l)?.confidence === 'estimated');
        if (!est) continue;
        for (const b of this.index.boxes(id, snaps)) {
          const pts = screenCorners(b, cam, 3, 6);
          if (!pts.some(([x, y]) => inView(x, y))) continue;
          dashedPoly(g, pts);
        }
      }
      g.stroke({ width: 1, color: EST_COL, alpha: 0.85 });
    }

    const sel = selected ? this.index.box(selected, snaps) : null;
    if (toggles.trails && selected) this.drawTrail(cam, m, selected, sel ? sel.centroid : null);
    // outline each spatial cluster (as the blocks are drawn); the label goes on the largest
    const selParts = sel && selected ? this.index.boxes(selected, snaps) : [];
    for (const b of selParts) g.poly(screenCorners(b, cam, 4, 10).flat(), true).stroke({ width: 2, color: SELECT_COL });

    // Place names.
    this.placeLabels.visible = toggles.places;
    if (toggles.places) {
      for (const { p, t } of this.placeTexts) {
        const [sx, sy] = cam.worldToScreen(p.x, p.y);
        t.visible = inView(sx, sy);
        t.position.set(Math.round(sx), Math.round(sy));
      }
    }

    // Unit names: leaves while figures are shown (blocks carry their own labels), plus the selection.
    for (const t of this.unitTexts.values()) t.visible = false;
    if (toggles.names && alphas.near >= 0.5) {
      for (const id of this.index.leaves) {
        if (id === selected) continue;
        const b = this.index.box(id, snaps);
        if (b) this.label(id, b, cam, false, inView);
      }
    }
    const selMain = selParts.find((b) => b.primary);
    if (selMain && selected) this.label(selected, selMain, cam, true, inView);
  }

  private label(id: string, b: Block, cam: Camera, isSel: boolean, inView: (x: number, y: number) => boolean): void {
    const pts = screenCorners(b, cam, 4, 10);
    const top = Math.min(...pts.map((p) => p[1]));
    const [sx] = cam.worldToScreen(b.cx, b.cy);
    if (!inView(sx, top)) return;
    let t = this.unitTexts.get(id);
    if (!t) {
      t = new Text({
        text: b.name,
        style: { fontFamily: 'monospace', fontWeight: 'bold', fontSize: 12, fill: '#ffffff', stroke: { color: '#000000', width: 3 } },
        resolution: 2,
      });
      t.anchor.set(0.5, 1);
      this.unitTexts.set(id, t);
      this.unitLabels.addChild(t);
    }
    t.style.fill = isSel ? '#ffe14d' : '#ffffff';
    t.visible = true;
    t.position.set(Math.round(sx), Math.round(top - 3));
  }

  private drawTrail(cam: Camera, m: number, id: string, now: [number, number] | null): void {
    if (id !== this.trailId || this.samples.size > 400) {
      this.trailId = id;
      this.samples.clear();
    }
    const pts: ([number, number] | null)[] = [];
    const last = Math.floor(m / TRAIL_STEP) * TRAIL_STEP;
    for (let t = last - TRAIL_MIN; t <= last; t += TRAIL_STEP) {
      if (t <= m - TRAIL_MIN - 1e-9) continue;
      pts.push(this.sample(id, t));
    }
    if (m > last) pts.push(now);
    const g = this.g;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (!a || !b) continue;
      const [ax, ay] = cam.worldToScreen(a[0], a[1]);
      const [bx, by] = cam.worldToScreen(b[0], b[1]);
      g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 2, color: SELECT_COL, alpha: 0.25 + 0.65 * (i / (pts.length - 1)) });
    }
  }

  private sample(id: string, t: number): [number, number] | null {
    let p = this.samples.get(t);
    if (p === undefined) {
      const b = this.index.box(id, this.source.at(t));
      p = b ? b.centroid : null;
      this.samples.set(t, p);
    }
    return p;
  }
}
