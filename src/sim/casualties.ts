import type { Arm, BattleData, OobNode } from '../data/schema';
import { flattenOob } from '../data/validate';
import { placeFigures } from './figures';
import { hash2, hashString } from './hash';
import type { TrackSource } from './track';

const MEN_PER_FIGURE = 25;

export interface Body {
  x: number;
  y: number;
  uniform: string;
  arm: Arm;
  unitId: string;
  idx: number;
}

/** One continuous stretch during which a given death-rank is dead. */
interface Interval {
  rank: number;
  /** death time: the men curve crossed (rank+0.5)*25 here (or the unit first appeared already depleted) */
  t: number;
  /** dead for t < m < end (or t <= m < end when `initial`) */
  end: number;
  initial: boolean;
  /** lazily computed body position */
  pos?: [number, number];
}

interface UnitCas {
  node: OobNode;
  maxFigures: number;
  first: number;
  /** perm[rank] = figure idx dying at that rank */
  perm: number[];
  rank: number[];
  /** sorted by figure idx for deterministic output */
  intervals: Interval[];
}

/**
 * Deterministic casualties. Only LEAF units (no OOB children) get figures and bodies: a parent's men
 * are represented by its children's figures. A unit is covered if it ever has a snapshot (own track
 * or inherited from a tracked ancestor).
 *
 * Figure idx is alive at m iff the unit is present and rank[idx] < round(men(m)/25), where rank is a
 * seeded permutation (Fisher-Yates over hash2 keyed by the unit id). Everything is a pure function of
 * m; the position cache only memoises values that are themselves pure functions of the data.
 * A unit that first appears already depleted has its missing figures as bodies from its first
 * appearance (death time = first appearance).
 */
export class Casualties {
  private units = new Map<string, UnitCas>();
  private ids: string[] = [];

  constructor(private data: BattleData, private track: TrackSource) {
    const nodes = flattenOob(data.oob);
    for (const [id, { node }] of nodes) {
      if (node.children?.length) continue;
      const bps = track.menBreakpoints(id);
      if (!bps || bps.length === 0) continue;
      this.units.set(id, this.build(node, bps));
    }
    this.ids = [...this.units.keys()].sort();
  }

  private build(node: OobNode, bps: number[]): UnitCas {
    const id = node.id;
    const men = bps.map((m) => this.track.menAt(id, m));
    const maxFigures = Math.round(Math.max(node.men, ...men) / MEN_PER_FIGURE);
    const uk = hashString(id);
    const perm = Array.from({ length: maxFigures }, (_, i) => i);
    for (let i = maxFigures - 1; i > 0; i--) {
      const j = Math.floor(hash2(i, uk) * (i + 1));
      [perm[i], perm[j]] = [perm[j]!, perm[i]!];
    }
    const rank = new Array<number>(maxFigures);
    perm.forEach((idx, r) => (rank[idx] = r));

    const intervals: Interval[] = [];
    for (let r = 0; r < maxFigures; r++) {
      const T = (r + 0.5) * MEN_PER_FIGURE; // dead iff men < T  <=>  round(men/25) <= r
      let open: Interval | null = null;
      if (men[0]! < T) {
        open = { rank: r, t: bps[0]!, end: Infinity, initial: true };
        intervals.push(open);
      }
      for (let i = 0; i + 1 < bps.length; i++) {
        const a = men[i]!;
        const b = men[i + 1]!;
        const m0 = bps[i]!;
        const m1 = bps[i + 1]!;
        if (!open && b < T) {
          open = { rank: r, t: m0 + ((a - T) / (a - b)) * (m1 - m0), end: Infinity, initial: false };
          intervals.push(open);
        } else if (open && b >= T) {
          open.end = m0 + ((T - a) / (b - a)) * (m1 - m0);
          open = null;
        }
      }
    }
    intervals.sort((p, q) => perm[p.rank]! - perm[q.rank]! || p.t - q.t);
    return { node, maxFigures, first: bps[0]!, perm, rank, intervals };
  }

  aliveAt(unitId: string, m: number): number[] {
    const u = this.units.get(unitId);
    if (!u || m < u.first) return [];
    const count = Math.min(u.maxFigures, Math.max(0, Math.round(this.track.menAt(unitId, m) / MEN_PER_FIGURE)));
    const out: number[] = [];
    for (let idx = 0; idx < u.maxFigures; idx++) if (u.rank[idx]! < count) out.push(idx);
    return out;
  }

  bodiesAt(m: number): Body[] {
    const out: Body[] = [];
    for (const id of this.ids) {
      const u = this.units.get(id)!;
      if (m < u.first) continue;
      for (const iv of u.intervals) {
        if (m >= iv.end || (iv.initial ? m < iv.t : m <= iv.t)) continue;
        const pos = this.position(u, iv);
        out.push({ x: pos[0], y: pos[1], uniform: u.node.uniform, arm: u.node.arm, unitId: id, idx: u.perm[iv.rank]! });
      }
    }
    return out;
  }

  /** Where the figure stood at its death time, with the ranks alive just before it fell. */
  private position(u: UnitCas, iv: Interval): [number, number] {
    if (iv.pos) return iv.pos;
    const id = u.node.id;
    const snaps = this.track.at(iv.t);
    const snap = snaps.get(id);
    let pos: [number, number] = [0, 0];
    if (snap) {
      const count = iv.initial
        ? Math.max(0, Math.round(this.track.menAt(id, iv.t) / MEN_PER_FIGURE))
        : iv.rank + 1;
      const self = u.perm[iv.rank]!;
      const alive: number[] = [];
      for (let idx = 0; idx < u.maxFigures; idx++) if (u.rank[idx]! < count || idx === self) alive.push(idx);
      const enemy = snap.meleeWith.map((e) => snaps.get(e)).find((s) => s !== undefined);
      const fig = placeFigures(u.node, snap, iv.t, alive, enemy?.pos).find((f) => f.idx === self);
      if (fig) pos = [fig.x, fig.y];
    }
    iv.pos = pos;
    return pos;
  }
}
