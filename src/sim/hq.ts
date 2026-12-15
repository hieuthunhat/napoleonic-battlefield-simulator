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

interface Hq {
  id: string;
  name: string;
  art: string;
  side: string;
  army: boolean;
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

/** Where each commander, his staff, escort and galloping aides are at battle-minute m. Pure. */
export class HqSource {
  private readonly leafOf: Map<string, string[]>;
  private readonly sideOfLeaf = new Map<string, string>();
  private readonly sideUniform = new Map<string, string>();
  private readonly sideCav = new Map<string, string>();
  private readonly sourced: { c: Commander; ts: number[]; until: number }[];
  private readonly auto: OobNode[] = [];

  constructor(data: BattleData, meta: BattleMeta) {
    this.leafOf = leafDescendants(data.oob);
    const walk = (n: OobNode): void => {
      if (!this.sideUniform.has(n.side)) this.sideUniform.set(n.side, n.uniform);
      if (n.arm === 'cavalry' && !this.sideCav.has(n.side)) this.sideCav.set(n.side, n.uniform);
      if (n.children?.length) n.children.forEach(walk);
      else this.sideOfLeaf.set(n.id, n.side);
    };
    data.oob.forEach(walk);

    const hq = data.hq ?? [];
    this.sourced = hq.map((c) => ({
      c,
      ts: c.keyframes.map((k) => toMinutes(meta, k.t)),
      until: c.until ? toMinutes(meta, c.until) : Infinity,
    }));
    const commanded = new Set(hq.map((c) => c.commands).filter((x): x is string => !!x));
    for (const root of data.oob) {
      for (const n of root.children ?? []) if (n.commander && !commanded.has(n.id)) this.auto.push(n);
    }
  }

  private sideFacing(side: string, snaps: ReadonlyMap<string, UnitSnapshot>): number {
    let sx = 0;
    let sy = 0;
    for (const [id, s] of snaps) {
      if (this.sideOfLeaf.get(id) !== side) continue;
      sx += Math.sin(s.facing);
      sy += Math.cos(s.facing);
    }
    return sx === 0 && sy === 0 ? 0 : Math.atan2(sx, sy);
  }

  private sourcedAt(e: { c: Commander; ts: number[]; until: number }, m: number): Hq | null {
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
    return { id: c.id, name: c.name, art: c.art, side: c.side, army: c.rank === 'army', x, y, moving };
  }

  private corpsAt(n: OobNode, snaps: ReadonlyMap<string, UnitSnapshot>): Hq | null {
    let cx = 0;
    let cy = 0;
    let fx = 0;
    let fy = 0;
    let k = 0;
    let mov = 0;
    for (const id of this.leafOf.get(n.id) ?? []) {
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
    return {
      id: n.id,
      name: n.commander ?? n.name,
      art: genericGeneralKey(n.uniform),
      side: n.side,
      army: false,
      x: cx - dx * CORPS_HQ_BEHIND,
      y: cy - dy * CORPS_HQ_BEHIND,
      moving: mov * 2 > k,
    };
  }

  private group(h: Hq, facing: number, out: HqRider[]): void {
    const fx = Math.sin(facing);
    const fy = -Math.cos(facing);
    const rx = Math.cos(facing);
    const ry = Math.sin(facing);
    const put = (key: string, art: string, off: [number, number], general?: HqRider['general']): void => {
      const r: HqRider = { key, art, x: h.x + fx * off[0] + rx * off[1], y: h.y + fy * off[0] + ry * off[1], facing, moving: h.moving };
      if (general) r.general = general;
      out.push(r);
    };
    put(h.id, h.art, [0, 0], { name: h.name, id: h.id });
    const nat = nationOf(this.sideUniform.get(h.side) ?? h.art);
    const staffArt = `${nat}-adc`;
    STAFF.slice(0, h.army ? 3 : 2).forEach((o, i) => put(`${h.id}:staff${i}`, staffArt, o));
    if (h.army) {
      const esc = ESCORT[nat] ?? this.sideCav.get(h.side) ?? this.sideUniform.get(h.side) ?? 'fr-guard-cav';
      ESCORT_OFF.forEach((o, i) => put(`${h.id}:escort${i}`, esc, o));
    }
  }

  at(m: number, snaps: ReadonlyMap<string, UnitSnapshot>): HqRider[] {
    const hqs: Hq[] = [];
    for (const e of this.sourced) {
      const h = this.sourcedAt(e, m);
      if (h) hqs.push(h);
    }
    for (const n of this.auto) {
      const h = this.corpsAt(n, snaps);
      if (h) hqs.push(h);
    }
    const out: HqRider[] = [];
    const facings = new Map<string, number>();
    const facingOf = (side: string): number => {
      let f = facings.get(side);
      if (f === undefined) facings.set(side, (f = this.sideFacing(side, snaps)));
      return f;
    };
    for (const h of hqs) this.group(h, facingOf(h.side), out);

    for (const army of hqs.filter((h) => h.army)) {
      for (const corps of hqs) {
        if (corps.army || corps.side !== army.side) continue;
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
    const t = (((m - adcPhase(corps.id)) % ADC_PERIOD) + ADC_PERIOD) % ADC_PERIOD;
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
    const nat = nationOf(this.sideUniform.get(army.side) ?? army.art);
    out.push({
      key: `${army.id}:adc:${corps.id}`,
      art: `${nat}-adc`,
      x: army.x + (corps.x - army.x) * f,
      y: army.y + (corps.y - army.y) * f,
      facing,
      moving,
    });
  }
}

/** Battle-minute offset (0..ADC_PERIOD) at which a corps' aide sets out, staggered by hash of its id. */
export const adcPhase = (corpsId: string): number => hash2(hashString(corpsId), 20) * ADC_PERIOD;
