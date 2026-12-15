import type { BattleData, BattleMeta, Commander, OobNode } from '../data/schema';
import { genericGeneralKey } from '../render/generalArt';
import { hash2, hashString } from './hash';
import { leafDescendants } from './melee';
import type { UnitSnapshot } from './snapshot';
import { toMinutes } from './time';

export const CORPS_HQ_BEHIND = 300;
export const ADC_PERIOD = 20;
export const ADC_SPEED = 600;
export const ADC_WAIT = 2;

export interface HqRider {
  key: string;
  /** GENERALS key, or a cavalry uniform for escorts */
  art: string;
  x: number;
  y: number;
  /** radians, 0 = north, clockwise */
  facing: number;
  moving: boolean;
  general?: { name: string; id: string };
}

/** One HQ's constants, built once: names, art, rider keys, its aides' phase. */
interface HqConst {
  id: string;
  side: string;
  army: boolean;
  art: string;
  general: { name: string; id: string };
  /** `${id}:staff${i}` */
  staffKeys: string[];
  staffArt: string;
  /** `${id}:escort${i}` (army HQs) */
  escortKeys: string[];
  escortArt: string;
  /** adcPhase(id) */
  phase: number;
  /** `${armyId}:adc:${id}` per army HQ id, filled on first use */
  adcKeys: Map<string, string>;
}

interface Hq {
  k: HqConst;
  x: number;
  y: number;
  moving: boolean;
}

const ESCORT: Record<string, string> = {
  fr: 'fr-guard-cav',
  br: 'br-heavy-cav',
  pr: 'pr-cav',
  ru: 'ru-cuirassier',
  au: 'au-cuirassier',
};

/** Offsets (forward, right) in metres in the HQ frame, behind and around the general. */
const STAFF: [number, number][] = [[-9, -7], [-9, 7], [-16, 0]];
const ESCORT_OFF: [number, number][] = [[-30, -8], [-30, 8], [-38, -3], [-38, 3]];

const nationOf = (uniform: string): string => genericGeneralKey(uniform).slice(0, 2);

/**
 * Where each commander, his staff, escort and galloping aides are at battle-minute m. Pure.
 *
 * Called every near-zoom frame: the per-HQ strings are built once, the side facings come from one pass
 * over the snapshots, and a repeat call with the same (m, snapshots) returns the previous result.
 */
export class HqSource {
  private readonly leafOf: Map<string, string[]>;
  /** leaf id -> index into `sides` */
  private readonly sideOfLeaf = new Map<string, number>();
  private readonly sides: string[] = [];
  private readonly sideUniform = new Map<string, string>();
  private readonly sideCav = new Map<string, string>();
  private readonly sourced: { c: Commander; k: HqConst; ts: number[]; until: number }[];
  private readonly auto: { n: OobNode; k: HqConst }[] = [];
  /** per-side facing sums, reused */
  private sx: Float64Array;
  private sy: Float64Array;
  private last: { m: number; snaps: ReadonlyMap<string, UnitSnapshot>; out: HqRider[] } | null = null;

  constructor(data: BattleData, meta: BattleMeta) {
    this.leafOf = leafDescendants(data.oob);
    const sideIdx = (side: string): number => {
      let i = this.sides.indexOf(side);
      if (i < 0) i = this.sides.push(side) - 1;
      return i;
    };
    const walk = (n: OobNode): void => {
      if (!this.sideUniform.has(n.side)) this.sideUniform.set(n.side, n.uniform);
      if (n.arm === 'cavalry' && !this.sideCav.has(n.side)) this.sideCav.set(n.side, n.uniform);
      if (n.children?.length) n.children.forEach(walk);
      else this.sideOfLeaf.set(n.id, sideIdx(n.side));
    };
    data.oob.forEach(walk);

    const hq = data.hq ?? [];
    this.sourced = hq.map((c) => ({
      c,
      k: this.konst(c.id, c.name, c.art, c.side, c.rank === 'army'),
      ts: c.keyframes.map((k) => toMinutes(meta, k.t)),
      until: c.until ? toMinutes(meta, c.until) : Infinity,
    }));
    const commanded = new Set(hq.map((c) => c.commands).filter((x): x is string => !!x));
    for (const root of data.oob) {
      for (const n of root.children ?? []) {
        if (n.commander && !commanded.has(n.id)) {
          this.auto.push({ n, k: this.konst(n.id, n.commander ?? n.name, genericGeneralKey(n.uniform), n.side, false) });
        }
      }
    }
    for (const e of [...this.sourced, ...this.auto]) sideIdx(e.k.side);
    this.sx = new Float64Array(this.sides.length);
    this.sy = new Float64Array(this.sides.length);
  }

  private konst(id: string, name: string, art: string, side: string, army: boolean): HqConst {
    const nat = nationOf(this.sideUniform.get(side) ?? art);
    return {
      id,
      side,
      army,
      art,
      general: { name, id },
      staffKeys: STAFF.slice(0, army ? 3 : 2).map((_, i) => `${id}:staff${i}`),
      staffArt: `${nat}-adc`,
      escortKeys: army ? ESCORT_OFF.map((_, i) => `${id}:escort${i}`) : [],
      escortArt: ESCORT[nat] ?? this.sideCav.get(side) ?? this.sideUniform.get(side) ?? 'fr-guard-cav',
      phase: adcPhase(id),
      adcKeys: new Map(),
    };
  }

  /** Mean facing of each side's leaves on the field, into sx/sy (one pass over the snapshots). */
  private sideFacings(snaps: ReadonlyMap<string, UnitSnapshot>): void {
    this.sx.fill(0);
    this.sy.fill(0);
    const { sx, sy, sideOfLeaf } = this;
    snaps.forEach((s, id) => {
      const i = sideOfLeaf.get(id);
      if (i === undefined) return;
      sx[i] += Math.sin(s.facing);
      sy[i] += Math.cos(s.facing);
    });
  }

  private facingOf(side: string): number {
    const i = this.sides.indexOf(side);
    const sx = this.sx[i] ?? 0;
    const sy = this.sy[i] ?? 0;
    return sx === 0 && sy === 0 ? 0 : Math.atan2(sx, sy);
  }

  private sourcedAt(e: { c: Commander; k: HqConst; ts: number[]; until: number }, m: number): Hq | null {
    const { c, ts } = e;
    if (m < ts[0] || m > e.until) return null;
    let x: number;
    let y: number;
    let moving = false;
    const last = ts.length - 1;
    if (m >= ts[last]) [x, y] = c.keyframes[last].pos;
    else {
      let i = 0;
      while (ts[i + 1] <= m) i++;
      const a = c.keyframes[i].pos;
      const b = c.keyframes[i + 1].pos;
      const f = ts[i + 1] === ts[i] ? 0 : (m - ts[i]) / (ts[i + 1] - ts[i]);
      x = a[0] + (b[0] - a[0]) * f;
      y = a[1] + (b[1] - a[1]) * f;
      moving = a[0] !== b[0] || a[1] !== b[1];
    }
    return { k: e.k, x, y, moving };
  }

  private corpsAt(e: { n: OobNode; k: HqConst }, snaps: ReadonlyMap<string, UnitSnapshot>): Hq | null {
    let cx = 0;
    let cy = 0;
    let fx = 0;
    let fy = 0;
    let k = 0;
    let mov = 0;
    for (const id of this.leafOf.get(e.n.id) ?? []) {
      const s = snaps.get(id);
      if (!s) continue;
      k++;
      cx += s.pos[0];
      cy += s.pos[1];
      fx += Math.sin(s.facing);
      fy += Math.cos(s.facing);
      if (s.moving) mov++;
    }
    if (!k) return null;
    cx /= k;
    cy /= k;
    const len = Math.hypot(fx, fy);
    const dx = len ? fx / len : 0;
    const dy = len ? -fy / len : 0; // y is south
    return { k: e.k, x: cx - dx * CORPS_HQ_BEHIND, y: cy - dy * CORPS_HQ_BEHIND, moving: mov * 2 > k };
  }

  private group(h: Hq, facing: number, out: HqRider[]): void {
    const fx = Math.sin(facing);
    const fy = -Math.cos(facing);
    const rx = Math.cos(facing);
    const ry = Math.sin(facing);
    const k = h.k;
    out.push({ key: k.id, art: k.art, x: h.x, y: h.y, facing, moving: h.moving, general: k.general });
    for (let i = 0; i < k.staffKeys.length; i++) {
      const o = STAFF[i];
      out.push({ key: k.staffKeys[i], art: k.staffArt, x: h.x + fx * o[0] + rx * o[1], y: h.y + fy * o[0] + ry * o[1], facing, moving: h.moving });
    }
    for (let i = 0; i < k.escortKeys.length; i++) {
      const o = ESCORT_OFF[i];
      out.push({ key: k.escortKeys[i], art: k.escortArt, x: h.x + fx * o[0] + rx * o[1], y: h.y + fy * o[0] + ry * o[1], facing, moving: h.moving });
    }
  }

  at(m: number, snaps: ReadonlyMap<string, UnitSnapshot>): HqRider[] {
    const prev = this.last;
    if (prev && prev.m === m && prev.snaps === snaps) return prev.out;
    const hqs: Hq[] = [];
    for (const e of this.sourced) {
      const h = this.sourcedAt(e, m);
      if (h) hqs.push(h);
    }
    for (const e of this.auto) {
      const h = this.corpsAt(e, snaps);
      if (h) hqs.push(h);
    }
    const out: HqRider[] = [];
    if (hqs.length) this.sideFacings(snaps);
    for (const h of hqs) this.group(h, this.facingOf(h.k.side), out);

    for (const army of hqs) {
      if (!army.k.army) continue;
      for (const corps of hqs) {
        if (corps.k.army || corps.k.side !== army.k.side) continue;
        this.adc(army, corps, m, out);
      }
    }
    this.last = { m, snaps, out };
    return out;
  }

  private adc(army: Hq, corps: Hq, m: number, out: HqRider[]): void {
    const d = Math.hypot(corps.x - army.x, corps.y - army.y);
    if (d < 1) return;
    const leg = d / ADC_SPEED;
    const total = 2 * leg + ADC_WAIT;
    const t = (((m - corps.k.phase) % ADC_PERIOD) + ADC_PERIOD) % ADC_PERIOD;
    if (t > total) return;
    const outward = Math.atan2(corps.x - army.x, -(corps.y - army.y));
    let f: number;
    let facing = outward;
    let moving = true;
    if (t <= leg) f = t / leg;
    else if (t <= leg + ADC_WAIT) {
      f = 1;
      moving = false;
    } else {
      f = 1 - (t - leg - ADC_WAIT) / leg;
      facing = outward + Math.PI;
    }
    let key = corps.k.adcKeys.get(army.k.id);
    if (key === undefined) corps.k.adcKeys.set(army.k.id, (key = `${army.k.id}:adc:${corps.k.id}`));
    out.push({
      key,
      art: army.k.staffArt,
      x: army.x + (corps.x - army.x) * f,
      y: army.y + (corps.y - army.y) * f,
      facing,
      moving,
    });
  }
}

/** Battle-minute offset (0..ADC_PERIOD) at which a corps' aide sets out, staggered by hash of its id. */
export const adcPhase = (corpsId: string): number => hash2(hashString(corpsId), 20) * ADC_PERIOD;
