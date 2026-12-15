import type { Arm, BattleData, OobNode } from '../data/schema';
import { flattenOob } from '../data/validate';
import { placeFigures } from './figures';
import { hash2, hashString } from './hash';
import { leafDescendants, meleeEnemy } from './melee';
import type { UnitSnapshot } from './snapshot';
import type { TrackSource } from './track';

const MEN_PER_FIGURE = 25;

export interface Body {
  x: number;
  y: number;
  uniform: string;
  arm: Arm;
  unitId: string;
  idx: number;
  /** battle-minute of death (bodiesAt(m) only returns t < m) */
  t: number;
}

/** One continuous stretch during which a given death-rank is dead. */
interface Interval {
  rank: number;
  /** death time: the men curve crossed (rank+0.5)*25 here  */
  t: number;
  /** dead for t < m < end */
  end: number;
  /** lazily computed body position */
  pos?: [number, number];
  /** the position also depended on melee opponents' snapshots (not only the unit's own source track) */
  enemyDep?: boolean;
}

interface UnitCas {
  node: OobNode;
  /** TrackSource.sourceKeyframes of the unit when built: everything below is a function of it */
  src: readonly unknown[] | undefined;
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
 * Figures missing when a unit first appears died off-map: they are neither alive nor bodies.
 */
export class Casualties {
  private units = new Map<string, UnitCas>();
  private ids: string[] = [];
  /** unit id -> leaf descendants: a melee opponent without a snapshot stands in by its leaves (as in Scene) */
  private leafOf: Map<string, string[]>;

  /**
   * `prev`: the casualties of an earlier version of the same battle (same OOB), e.g. before an editor
   * change. A unit whose source keyframes are the same array is reused with its cached body positions,
   * except positions that also depended on melee opponents, which are recomputed.
   */
  constructor(private data: BattleData, private track: TrackSource, prev?: Casualties) {
    const nodes = flattenOob(data.oob);
    this.leafOf = leafDescendants(data.oob);
    for (const [id, { node }] of nodes) {
      if (node.children?.length) continue;
      const src = track.sourceKeyframes(id);
      const old = prev?.units.get(id);
      if (old && src && old.src === src && old.node === node) {
        for (const iv of old.intervals) if (iv.enemyDep) iv.pos = undefined;
        this.units.set(id, old);
        continue;
      }
      const bps = track.menBreakpoints(id);
      if (!bps || bps.length === 0) continue;
      this.units.set(id, { ...this.build(node, bps), src });
    }
    this.ids = [...this.units.keys()].sort();
  }

  private build(node: OobNode, bps: number[]): Omit<UnitCas, 'src'> {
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
      // Figures missing at first appearance died off-map: neither alive nor bodies (they may be revived).
      let dead = men[0]! < T;
      let open: Interval | null = null;
      for (let i = 0; i + 1 < bps.length; i++) {
        const a = men[i]!;
        const b = men[i + 1]!;
        const m0 = bps[i]!;
        const m1 = bps[i + 1]!;
        if (!dead && b < T) {
          open = { rank: r, t: m0 + ((a - T) / (a - b)) * (m1 - m0), end: Infinity };
          intervals.push(open);
          dead = true;
        } else if (dead && b >= T) {
          if (open) open.end = m0 + ((T - a) / (b - a)) * (m1 - m0);
          open = null;
          dead = false;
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
        if (m >= iv.end || m <= iv.t) continue;
        const pos = this.position(u, iv);
        out.push({ x: pos[0], y: pos[1], uniform: u.node.uniform, arm: u.node.arm, unitId: id, idx: u.perm[iv.rank]!, t: iv.t });
      }
    }
    return out;
  }

  /** Where the figure stood at its death time, with the ranks alive just before it fell. */
  private position(u: UnitCas, iv: Interval): [number, number] {
    if (iv.pos) return iv.pos;
    const id = u.node.id;
    // One unit (and its melee opponents) only: a full track.at() per body made a seek cost ~1 s.
    const snap = this.track.unitAt(id, iv.t);
    let pos: [number, number] = [0, 0];
    if (snap) {
      const count = iv.rank + 1;
      const self = u.perm[iv.rank]!;
      const alive: number[] = [];
      for (let idx = 0; idx < u.maxFigures; idx++) if (u.rank[idx]! < count || idx === self) alive.push(idx);
      if (snap.meleeWith.length > 0) iv.enemyDep = true;
      const enemy = meleeEnemy(snap.meleeWith, this.leafOf, (e) => this.track.unitAt(e, iv.t));
      const fig = placeFigures(u.node, snap, iv.t, alive, enemy?.pos, self)[0];
      if (fig) pos = [fig.x, fig.y];
    }
    iv.pos = pos;
    return pos;
  }
}
