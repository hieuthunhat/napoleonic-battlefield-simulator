import { CanvasTextMetrics, Container, Graphics, Text, TextStyle, type TextStyleOptions } from 'pixi.js';
import type { Place } from '../../tools/terrain/bake';
import type { HqRider } from '../sim/hq';
import type { SnapshotSource, UnitSnapshot } from '../sim/snapshot';
import type { BlockLabel } from './blockLayer';
import type { Block } from './blockModel';
import type { Camera } from './camera';
import { DETAIL_MPP } from './detailAtlas';
import { STAR_ABOVE_COARSE, STAR_ABOVE_DETAIL } from './hqLayer';
import { generalLabelRiders, labelFontSize, labelKindShown, placeLabels, shortName, TextSizeCache, type LabelCandidate, type LabelKind } from './labels';
import type { UnitIndex } from './select';


export interface OverlayToggles {
  names: boolean;
  places: boolean;
  trails: boolean;
  estimated: boolean;
  commanders?: boolean;
}

/** Movement trail: the last TRAIL_MIN battle-minutes, sampled every TRAIL_STEP. */
export const TRAIL_MIN = 60;
const TRAIL_STEP = 2;
const SELECT_COL = 0xffe14d;
const SELECT_HEX = '#ffe14d';
const EST_COL = 0xffffff;
const MARGIN_PX = 40;
/** Unit label lift above its box, px. */
const LABEL_GAP_PX = 3;
/** Place names are this many px larger than unit names. */
const PLACE_EXTRA_PX = 3;
/** Block labels of a tier fading out below this alpha do not compete for space. */
const MIN_LABEL_ALPHA = 0.05;

type Family = 'unit' | 'place';
const STYLES: Record<Family, TextStyleOptions> = {
  unit: { fontFamily: 'monospace', fontWeight: 'bold', fill: '#ffffff', stroke: { color: '#000000', width: 3 } },
  place: {
    fontFamily: 'Georgia, serif',
    fontStyle: 'italic',
    fill: '#3b2f1a',
    stroke: { color: 'rgba(255,250,230,0.85)', width: 4 },
  },
};
const measure = (family: Family) => (text: string, fontSize: number): { w: number; h: number } => {
  const m = CanvasTextMetrics.measureText(text, new TextStyle({ ...STYLES[family], fontSize }));
  return { w: m.width, h: m.height };
};

interface LabelText {
  t: Text;
  family: Family;
  sel: boolean;
}

interface Pending {
  text: string;
  family: Family;
  /** anchor point: bottom-centre for units, centre for places */
  x: number;
  y: number;
  alpha: number;
}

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
  private labels = new Container();
  /** label key ('u:' + unit id, 'p:' + place index) -> its Text, created on first placement */
  private texts = new Map<string, LabelText>();
  private sizes: Record<Family, TextSizeCache> = { unit: new TextSizeCache(measure('unit')), place: new TextSizeCache(measure('place')) };
  private fontSize = 0;
  /** trail samples keyed by battle-minute (grid-aligned), for `trailId` */
  private trailId: string | null = null;
  private samples = new Map<number, [number, number] | null>();

  constructor(
    layer: Container,
    private index: UnitIndex,
    private source: SnapshotSource,
    private places: Place[],
  ) {
    layer.addChild(this.g, this.labels);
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
    blockLabels: readonly BlockLabel[] = [],
    riders: readonly HqRider[] = [],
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

    this.drawLabels(cam, snaps, selected, selParts.find((b) => b.primary) ?? null, toggles, alphas, blockLabels, inView, riders);
  }

  /**
   * Every map label competes in one greedy pass (labels.ts): the selection, place names, block names
   * (division, brigade) and leaf names, in that priority; a label overlapping a placed one is hidden.
   */
  private drawLabels(
    cam: Camera,
    snaps: ReadonlyMap<string, UnitSnapshot>,
    selected: string | null,
    selMain: Block | null,
    toggles: OverlayToggles,
    alphas: { near: number },
    blockLabels: readonly BlockLabel[],
    inView: (x: number, y: number) => boolean,
    riders: readonly HqRider[] = [],
  ): void {
    const fs = labelFontSize(cam.viewW, cam.viewH);
    if (fs !== this.fontSize) {
      this.fontSize = fs;
      for (const l of this.texts.values()) l.t.style.fontSize = this.sizeOf(l.family);
    }
    const cands: LabelCandidate[] = [];
    const pending = new Map<string, Pending>();
    const add = (key: string, kind: LabelKind, men: number, p: Pending): void => {
      const { w, h } = this.sizes[p.family].get(p.text, this.sizeOf(p.family));
      const y0 = p.family === 'place' ? p.y - h / 2 : p.y - h;
      cands.push({ key, kind, men, x0: p.x - w / 2, y0, x1: p.x + w / 2, y1: y0 + h });
      pending.set(key, p);
    };
    const unitAt = (b: Block): [number, number] => {
      const top = Math.min(...screenCorners(b, cam, 4, 10).map((p) => p[1]));
      return [cam.worldToScreen(b.cx, b.cy)[0], top - LABEL_GAP_PX];
    };

    if (selMain && selected) {
      const [x, y] = unitAt(selMain);
      if (inView(x, y)) add('u:' + selected, 'selected', selMain.men, { text: shortName(selMain.name), family: 'unit', x, y, alpha: 1 });
    }
    {
      const lift = (cam.metresPerPixel <= DETAIL_MPP ? STAR_ABOVE_DETAIL : STAR_ABOVE_COARSE) / cam.metresPerPixel + LABEL_GAP_PX;
      for (const { general, rider } of generalLabelRiders(riders, toggles.commanders, alphas.near)) {
        const r = riders[rider]!;
        const [x, sy] = cam.worldToScreen(r.x, r.y);
        const y = sy - lift;
        if (inView(x, y)) add('g:' + general.id, 'general', 0, { text: general.name, family: 'unit', x, y, alpha: alphas.near });
      }
    }
    if (labelKindShown('place', toggles)) {
      this.places.forEach((p, i) => {
        const [x, y] = cam.worldToScreen(p.x, p.y);
        if (inView(x, y)) add('p:' + i, 'place', 0, { text: p.name, family: 'place', x, y, alpha: 1 });
      });
    }
    for (const bl of blockLabels) {
      if (bl.id === selected || bl.alpha < MIN_LABEL_ALPHA || !labelKindShown(bl.tier, toggles)) continue;
      const [x, sy] = cam.worldToScreen(bl.x, bl.y);
      const y = sy - bl.liftPx;
      if (inView(x, y)) add('u:' + bl.id, bl.tier, bl.men, { text: shortName(bl.name), family: 'unit', x, y, alpha: bl.alpha });
    }
    if (labelKindShown('leaf', toggles) && alphas.near >= 0.5) {
      for (const id of this.index.leaves) {
        if (id === selected) continue;
        const b = this.index.box(id, snaps);
        if (!b) continue;
        const [x, y] = unitAt(b);
        if (inView(x, y)) add('u:' + id, 'leaf', b.men, { text: shortName(b.name), family: 'unit', x, y, alpha: 1 });
      }
    }

    const shown = placeLabels(cands);
    for (const l of this.texts.values()) l.t.visible = false;
    for (const key of shown) {
      const p = pending.get(key)!;
      const l = this.text(key, p);
      const sel = key === 'u:' + selected;
      if (l.sel !== sel) {
        l.sel = sel;
        l.t.style.fill = sel ? SELECT_HEX : '#ffffff';
      }
      l.t.visible = true;
      l.t.alpha = p.alpha;
      l.t.position.set(Math.round(p.x), Math.round(p.y));
    }
  }

  private sizeOf(family: Family): number {
    return family === 'place' ? this.fontSize + PLACE_EXTRA_PX : this.fontSize;
  }

  private text(key: string, p: Pending): LabelText {
    let l = this.texts.get(key);
    if (!l) {
      const t = new Text({ text: p.text, style: { ...STYLES[p.family], fontSize: this.sizeOf(p.family) } });
      t.anchor.set(0.5, p.family === 'place' ? 0.5 : 1);
      this.labels.addChild(t);
      this.texts.set(key, (l = { t, family: p.family, sel: false }));
    } else if (l.t.text !== p.text) l.t.text = p.text;
    return l;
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
