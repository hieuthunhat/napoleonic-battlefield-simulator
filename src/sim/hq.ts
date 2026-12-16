import type { Arm, BattleData, BattleMeta, Commander, OobNode } from '../data/schema';
import { genericGeneralKey, nationOfUniform } from '../render/generalArt';
import { frontage, slotLayout, CAV_SPACING, GUN_SPACING, INF_SPACING } from './formation';
import { hash2, hashString } from './hash';
import { leafDescendants } from './melee';
import type { UnitSnapshot } from './snapshot';
import { toMinutes } from './time';

export const CORPS_HQ_BEHIND = 300;
export const ADC_PERIOD = 20;
export const ADC_SPEED = 600;
export const ADC_WAIT = 2;
/**
 * No HQ rider (general, staff, escort, galloping aide) comes nearer than this many metres to the footprint of
 * a standing enemy unit (anything but routed or surrendered): the user rule that cavalry never rides over
 * standing enemy troops, with room to spare.
 */
export const HQ_CLEAR = 50;
/** An HQ group that would come within HQ_CLEAR of the enemy steps back toward its own side's rear by this. */
export const HQ_PULL_STEP = 25;
/** ... at most this far; if it is still not clear there, the group is not drawn this frame. */
export const HQ_PULL_MAX = 400;
/** Least half-depth of a unit footprint (metres either side of its position along its facing). */
const MIN_HALF_DEPTH = 15;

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
  /** index into HqSource.sides */
  sideIdx: number;
  /** French side (the enemy is every unit of the other camp) */
  fr: boolean;
  army: boolean;
  art: string;
  general: { name: string; id: string };
  /** `${id}:staff${i}` */
  staffKeys: string[];
  staffArt: string;
  /** `${id}:escort${i}` (army HQs) */
  escortKeys: string[];
  escortArt: string;
  /** farthest rider offset from the general, metres */
  radius: number;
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
  facing: number;
}

/** A leaf unit's constants and its cached footprint half-extents (recomputed when n or formation change). */
interface Leaf {
  sideIdx: number;
  fr: boolean;
  arm: Arm;
  guns?: number;
  n: number;
  formation: string;
  hu: number;
  hv: number;
  /** hypot(hu, hv) */
  rad: number;
  /** last facing seen and its sine and cosine (most units keep their facing from frame to frame) */
  facing: number;
  sin: number;
  cos: number;
}

/** Width (m) of the x-columns footprints are bucketed into, and their number (x wraps every COLS x COL_W). */
const COL_W = 250;
const COLS = 64;
const colOf = (x: number): number => ((Math.floor(x / COL_W) % COLS) + COLS) % COLS;

/**
 * One camp's standing units this frame (struct of arrays): centre, right axis, half-extents, bounding
 * radius; bucketed by x-column (a counting sort, O(n) a frame) so a query only visits the columns it spans.
 */
class Footprints {
  n = 0;
  /** largest bounding radius this frame */
  maxRad = 0;
  x: Float64Array;
  y: Float64Array;
  rx: Float64Array;
  ry: Float64Array;
  hu: Float64Array;
  hv: Float64Array;
  rad: Float64Array;
  /** indices by column: order[start[c] .. start[c + 1]) */
  order: Int32Array;
  start = new Int32Array(COLS + 1);
  private fillAt = new Int32Array(COLS);
  constructor(cap: number) {
    this.x = new Float64Array(cap);
    this.y = new Float64Array(cap);
    this.rx = new Float64Array(cap);
    this.ry = new Float64Array(cap);
    this.hu = new Float64Array(cap);
    this.hv = new Float64Array(cap);
    this.rad = new Float64Array(cap);
    this.order = new Int32Array(cap);
  }

  bucket(): void {
    const { start, fillAt, order, x, n } = this;
    start.fill(0);
    for (let i = 0; i < n; i++) start[colOf(x[i]) + 1]++;
    for (let c = 0; c < COLS; c++) start[c + 1] += start[c];
    fillAt.set(start.subarray(0, COLS));
    for (let i = 0; i < n; i++) order[fillAt[colOf(x[i])]++] = i;
  }
}

/** First and last column (unwrapped) of [x0, x1]; spans every column if it is that wide. */
const colSpan = (x0: number, x1: number): [number, number] => {
  const c0 = Math.floor(x0 / COL_W);
  const c1 = Math.floor(x1 / COL_W);
  return c1 - c0 >= COLS - 1 ? [0, COLS - 1] : [c0, c1];
};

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

/** The two camps: France and her allies against everyone else (Waterloo's British and Prussians are friends). */
const isFr = (side: string): boolean => side === 'fr';

/**
 * Where each commander, his staff, escort and galloping aides are at battle-minute m. Pure.
 *
 * Called every near-zoom frame, so the per-HQ strings (rider keys, art, the general object, the aides'
 * phase) are built once and the side facings and enemy footprints come from one pass over the snapshots.
 *
 * Clearance (HQ_CLEAR): a group that would come near a standing enemy unit steps back toward its own side's
 * rear (HQ_PULL_STEP up to HQ_PULL_MAX) and is dropped for the frame if it is still not clear; an aide whose
 * straight ride from the army HQ to the corps HQ passes near one is not drawn.
 */
export class HqSource {
  private readonly leafOf: Map<string, string[]>;
  private readonly leaves = new Map<string, Leaf>();
  private readonly sides: string[] = [];
  /** side -> nation with generic art (fr, br, pr, ru, au, swe): the first such uniform met on that side */
  private readonly sideNation = new Map<string, string>();
  private readonly sideUniform = new Map<string, string>();
  private readonly sideCav = new Map<string, string>();
  private readonly sourced: { c: Commander; k: HqConst; ts: number[]; until: number }[];
  /** automatic corps HQs; `until`: the battle-minute a fromCorps commander takes over (Infinity if none) */
  private readonly auto: { n: OobNode; k: HqConst; until: number }[] = [];
  /** per-side facing sums, reused */
  private sx: Float64Array;
  private sy: Float64Array;
  /** per side: an army HQ of this side already sends the aides this frame */
  private sending: Uint8Array;
  /** standing units' footprints this frame: [0] the coalition's, [1] the French camp's */
  private fp: [Footprints, Footprints];

  constructor(data: BattleData, meta: BattleMeta) {
    this.leafOf = leafDescendants(data.oob);
    const sideIdx = (side: string): number => {
      let i = this.sides.indexOf(side);
      if (i < 0) i = this.sides.push(side) - 1;
      return i;
    };
    const walk = (n: OobNode): void => {
      if (!this.sideUniform.has(n.side)) this.sideUniform.set(n.side, n.uniform);
      if (!this.sideNation.has(n.side)) {
        const nat = nationOfUniform(n.uniform);
        if (nat) this.sideNation.set(n.side, nat);
      }
      if (n.arm === 'cavalry' && !this.sideCav.has(n.side)) this.sideCav.set(n.side, n.uniform);
      if (n.children?.length) n.children.forEach(walk);
      else {
        this.leaves.set(n.id, {
          sideIdx: sideIdx(n.side), fr: isFr(n.side), arm: n.arm, guns: n.guns, n: -1, formation: '', hu: 0, hv: 0, rad: 0, facing: 0, sin: 0, cos: 1,
        });
      }
    };
    data.oob.forEach(walk);

    const hq = data.hq ?? [];
    this.sourced = [];
    for (const c of hq) {
      this.sourced.push({
        c,
        k: this.konst(c.id, c.name, c.art, c.side, c.rank === 'army', sideIdx(c.side)),
        ts: c.keyframes.map((k) => toMinutes(meta, k.t)),
        until: c.until ? toMinutes(meta, c.until) : Infinity,
      });
    }
    const commanded = new Set(hq.filter((c) => c.commands && !c.fromCorps).map((c) => c.commands!));
    /** corps id -> minute its fromCorps commander's keyframes take over */
    const handover = new Map(hq.filter((c) => c.commands && c.fromCorps).map((c) => [c.commands!, toMinutes(meta, c.keyframes[0].t)]));
    for (const root of data.oob) {
      for (const n of root.children ?? []) {
        if (n.commander && !commanded.has(n.id)) {
          const art = genericGeneralKey(n.uniform) ?? this.sideGeneral(n.side) ?? 'fr-general';
          this.auto.push({ n, k: this.konst(n.id, n.commander, art, n.side, false, sideIdx(n.side)), until: handover.get(n.id) ?? Infinity });
        }
      }
    }
    this.sx = new Float64Array(this.sides.length);
    this.sy = new Float64Array(this.sides.length);
    this.sending = new Uint8Array(this.sides.length);
    let nfr = 0;
    for (const L of this.leaves.values()) if (L.fr) nfr++;
    this.fp = [new Footprints(this.leaves.size - nfr), new Footprints(nfr)];
  }

  /** The side's generic general: its nation's, else its first sourced commander's art. */
  private sideGeneral(side: string): string | undefined {
    const nat = this.sideNation.get(side);
    if (nat) return `${nat}-general`;
    return this.sourced.find((e) => e.c.side === side)?.c.art;
  }

  private konst(id: string, name: string, art: string, side: string, army: boolean, sideIdx: number): HqConst {
    const nat = this.sideNation.get(side);
    // aides and staff in the side's own colours; a side with no generic art of its own uses its general's
    const staffArt = nat ? `${nat}-adc` : (this.sideGeneral(side) ?? art);
    // escorts: the nation's escort, else the side's own first cavalry (or any) uniform; none rather than French
    const escortArt = (nat && ESCORT[nat]) || this.sideCav.get(side) || this.sideUniform.get(side);
    const staff = STAFF.slice(0, army ? 3 : 2);
    const escort = army && escortArt ? ESCORT_OFF : [];
    let radius = 0;
    for (const [f, r] of [...staff, ...escort]) radius = Math.max(radius, Math.hypot(f, r));
    return {
      id,
      side,
      sideIdx,
      fr: isFr(side),
      army,
      art,
      general: { name, id },
      staffKeys: staff.map((_, i) => `${id}:staff${i}`),
      staffArt,
      escortKeys: escort.map((_, i) => `${id}:escort${i}`),
      escortArt: escortArt ?? '',
      radius,
      phase: adcPhase(id),
      adcKeys: new Map(),
    };
  }

  /**
   * One pass over the snapshots: the mean facing of each side's leaves into sx/sy, and the footprint of
   * every standing leaf (not routed or surrendered) into the fp arrays. A footprint is the unit's slot
   * layout extent (formation.ts), at least its frontage wide and MIN_HALF_DEPTH deep either side, centred
   * on its position.
   */
  private scan(snaps: ReadonlyMap<string, UnitSnapshot>): void {
    this.sx.fill(0);
    this.sy.fill(0);
    const { sx, sy, leaves, fp } = this;
    fp[0].n = fp[1].n = 0;
    fp[0].maxRad = fp[1].maxRad = 0;
    snaps.forEach((s, id) => {
      const L = leaves.get(id);
      if (L === undefined) return;
      if (s.facing !== L.facing) {
        L.facing = s.facing;
        L.sin = Math.sin(s.facing);
        L.cos = Math.cos(s.facing);
      }
      const sin = L.sin;
      const cos = L.cos;
      sx[L.sideIdx] += sin;
      sy[L.sideIdx] += cos;
      if (s.state === 'routed' || s.state === 'surrendered') return;
      const n = s.men > 0 ? Math.max(1, Math.round(s.men / 25)) : 1;
      if (n !== L.n || s.formation !== L.formation) footprint(L, n, s.formation);
      const f = fp[L.fr ? 1 : 0];
      const k = f.n++;
      f.x[k] = s.pos[0];
      f.y[k] = s.pos[1];
      f.rx[k] = cos;
      f.ry[k] = sin;
      f.hu[k] = L.hu;
      f.hv[k] = L.hv;
      f.rad[k] = L.rad;
      if (L.rad > f.maxRad) f.maxRad = L.rad;
    });
    fp[0].bucket();
    fp[1].bucket();
  }

  private facingOf(i: number): number {
    const sx = this.sx[i] ?? 0;
    const sy = this.sy[i] ?? 0;
    return sx === 0 && sy === 0 ? 0 : Math.atan2(sx, sy);
  }

  /** Every rider of h's group (drawn at (x, y), facing h.facing) clear of the enemy's standing units? */
  private groupClear(h: Hq, x: number, y: number): boolean {
    const k = h.k;
    const e = this.fp[k.fr ? 0 : 1];
    const fx = Math.sin(h.facing);
    const fy = -Math.cos(h.facing);
    const rx = Math.cos(h.facing);
    const ry = Math.sin(h.facing);
    const reach = HQ_CLEAR + k.radius;
    const { x: ex, y: ey, rad, order, start } = e;
    const [c0, c1] = colSpan(x - reach - e.maxRad, x + reach + e.maxRad);
    for (let c = c0; c <= c1; c++) {
      const cc = ((c % COLS) + COLS) % COLS;
      for (let j = start[cc]; j < start[cc + 1]; j++) {
        const i = order[j];
        const lim = rad[i] + reach;
        if (Math.abs(x - ex[i]) > lim || Math.abs(y - ey[i]) > lim) continue;
        if (near(e, i, x, y)) return false;
        for (let q = 0; q < k.staffKeys.length; q++) {
          const o = STAFF[q];
          if (near(e, i, x + fx * o[0] + rx * o[1], y + fy * o[0] + ry * o[1])) return false;
        }
        for (let q = 0; q < k.escortKeys.length; q++) {
          const o = ESCORT_OFF[q];
          if (near(e, i, x + fx * o[0] + rx * o[1], y + fy * o[0] + ry * o[1])) return false;
        }
      }
    }
    return true;
  }

  /** Clear h of the enemy: as it stands, else stepped back toward its side's rear; false if it cannot be. */
  private clear(h: Hq): boolean {
    if (!this.fp[h.k.fr ? 0 : 1].n) return true;
    const bx = -Math.sin(h.facing);
    const by = Math.cos(h.facing);
    for (let d = 0; d <= HQ_PULL_MAX; d += HQ_PULL_STEP) {
      const x = h.x + bx * d;
      const y = h.y + by * d;
      if (this.groupClear(h, x, y)) {
        h.x = x;
        h.y = y;
        return true;
      }
    }
    return false;
  }

  /** The straight ride a -> b keeps HQ_CLEAR from every standing unit of the other camp? */
  private rideClear(ax: number, ay: number, bx: number, by: number, fr: boolean): boolean {
    const e = this.fp[fr ? 0 : 1];
    const x0 = Math.min(ax, bx) - HQ_CLEAR;
    const x1 = Math.max(ax, bx) + HQ_CLEAR;
    const y0 = Math.min(ay, by) - HQ_CLEAR;
    const y1 = Math.max(ay, by) + HQ_CLEAR;
    const { x: ex, y: ey, rad, order, start } = e;
    const [c0, c1] = colSpan(x0 - e.maxRad, x1 + e.maxRad);
    for (let c = c0; c <= c1; c++) {
      const cc = ((c % COLS) + COLS) % COLS;
      for (let j = start[cc]; j < start[cc + 1]; j++) {
        const i = order[j];
        const cx = ex[i];
        const cy = ey[i];
        const r = rad[i];
        if (cx < x0 - r || cx > x1 + r || cy < y0 - r || cy > y1 + r) continue;
        const rx = e.rx[i];
        const ry = e.ry[i];
        // the ride in the unit's frame: u along its right axis, v along its forward axis
        const au = (ax - cx) * rx + (ay - cy) * ry;
        const av = (ax - cx) * ry - (ay - cy) * rx;
        const bu = (bx - cx) * rx + (by - cy) * ry;
        const bv = (bx - cx) * ry - (by - cy) * rx;
        if (segBoxDist2(au, av, bu, bv, e.hu[i], e.hv[i]) < HQ_CLEAR * HQ_CLEAR) return false;
      }
    }
    return true;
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
    return { k: e.k, x, y, moving, facing: 0 };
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
    return { k: e.k, x: cx - dx * CORPS_HQ_BEHIND, y: cy - dy * CORPS_HQ_BEHIND, moving: mov * 2 > k, facing: 0 };
  }

  private group(h: Hq, out: HqRider[]): void {
    const facing = h.facing;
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
    const hqs: Hq[] = [];
    for (const e of this.sourced) {
      const h = this.sourcedAt(e, m);
      if (h) hqs.push(h);
    }
    for (const e of this.auto) {
      if (m >= e.until) continue;
      const h = this.corpsAt(e, snaps);
      if (h) hqs.push(h);
    }
    const out: HqRider[] = [];
    if (!hqs.length) return out;
    this.scan(snaps);
    let n = 0;
    for (const h of hqs) {
      h.facing = this.facingOf(h.k.sideIdx);
      if (this.clear(h)) hqs[n++] = h;
    }
    hqs.length = n;
    for (const h of hqs) this.group(h, out);

    // aides ride from the first army HQ of each side on the map (hq.json order) to that side's other HQs
    this.sending.fill(0);
    for (const army of hqs) {
      if (!army.k.army || this.sending[army.k.sideIdx]) continue;
      this.sending[army.k.sideIdx] = 1;
      for (const corps of hqs) {
        if (corps.k.army || corps.k.side !== army.k.side) continue;
        this.adc(army, corps, m, out);
      }
    }
    return out;
  }

  private adc(army: Hq, corps: Hq, m: number, out: HqRider[]): void {
    const d = Math.hypot(corps.x - army.x, corps.y - army.y);
    if (d < 1) return;
    const leg = d / ADC_SPEED;
    const total = 2 * leg + ADC_WAIT;
    const t = (((m - corps.k.phase) % ADC_PERIOD) + ADC_PERIOD) % ADC_PERIOD;
    if (t > total) return;
    // no ride past (or through) a standing enemy unit: this cycle's aide is not sent
    if (!this.rideClear(army.x, army.y, corps.x, corps.y, army.k.fr)) return;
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

/** Half-extents of a leaf's footprint for n figures in this formation, into L (cached until they change). */
function footprint(L: Leaf, n: number, formation: string): void {
  const f = formation as UnitSnapshot['formation'];
  let mu = 0;
  let mv = 0;
  for (const [x, y] of slotLayout(L.arm, f, n, L.guns)) {
    mu = Math.max(mu, Math.abs(x));
    mv = Math.max(mv, Math.abs(y));
  }
  const pad = (L.arm === 'cavalry' ? CAV_SPACING : L.arm === 'artillery' ? GUN_SPACING : INF_SPACING) / 2;
  L.n = n;
  L.formation = formation;
  L.hu = Math.max(mu + pad, frontage(L.arm, f, n) / 2);
  L.hv = Math.max(mv + pad, MIN_HALF_DEPTH);
  L.rad = Math.hypot(L.hu, L.hv);
}

/** Is (px, py) within HQ_CLEAR of footprint i? */
function near(e: Footprints, i: number, px: number, py: number): boolean {
  const dx = px - e.x[i];
  const dy = py - e.y[i];
  const rx = e.rx[i];
  const ry = e.ry[i];
  // right axis (rx, ry), forward axis (ry, -rx)
  const du = Math.max(0, Math.abs(dx * rx + dy * ry) - e.hu[i]);
  const dv = Math.max(0, Math.abs(dx * ry - dy * rx) - e.hv[i]);
  return du * du + dv * dv < HQ_CLEAR * HQ_CLEAR;
}

const ptBox2 = (u: number, v: number, hu: number, hv: number): number => {
  const du = Math.max(0, Math.abs(u) - hu);
  const dv = Math.max(0, Math.abs(v) - hv);
  return du * du + dv * dv;
};

const ptSeg2 = (pu: number, pv: number, au: number, av: number, bu: number, bv: number): number => {
  const du = bu - au;
  const dv = bv - av;
  const l2 = du * du + dv * dv;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((pu - au) * du + (pv - av) * dv) / l2)) : 0;
  const x = au + du * t - pu;
  const y = av + dv * t - pv;
  return x * x + y * y;
};

/** Squared distance between segment a-b and the box [-hu, hu] x [-hv, hv] (0 if they meet). */
export function segBoxDist2(au: number, av: number, bu: number, bv: number, hu: number, hv: number): number {
  // Liang-Barsky: does the segment enter the box? Clip t in [0, 1] against the four slabs.
  const du = bu - au;
  const dv = bv - av;
  let t0 = 0;
  let t1 = 1;
  let hit = true;
  for (let s = 0; s < 4 && hit; s++) {
    const p = s === 0 ? -du : s === 1 ? du : s === 2 ? -dv : dv;
    const q = s === 0 ? au + hu : s === 1 ? hu - au : s === 2 ? av + hv : hv - av;
    if (p === 0) hit = q >= 0;
    else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) hit = false;
        else if (r > t0) t0 = r;
      } else if (r < t0) hit = false;
      else if (r < t1) t1 = r;
    }
  }
  if (hit) return 0;
  // apart: the least distance is at an end of the segment or a corner of the box
  let d = Math.min(ptBox2(au, av, hu, hv), ptBox2(bu, bv, hu, hv));
  d = Math.min(d, ptSeg2(-hu, -hv, au, av, bu, bv), ptSeg2(hu, -hv, au, av, bu, bv));
  d = Math.min(d, ptSeg2(-hu, hv, au, av, bu, bv), ptSeg2(hu, hv, au, av, bu, bv));
  return d;
}

/** Battle-minute offset (0..ADC_PERIOD) at which a corps' aide sets out, staggered by hash of its id. */
export const adcPhase = (corpsId: string): number => hash2(hashString(corpsId), 20) * ADC_PERIOD;
