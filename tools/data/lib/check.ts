import type { BattleData, OobNode } from '../../../src/data/schema';
import { flattenOob } from '../../../src/data/validate';
import { placeFigures, type Figure } from '../../../src/sim/figures';
import { meleeKey, type Obstacles } from '../../../src/sim/overlap';
import { TrackSource } from '../../../src/sim/track';
import { clockText, toMinutes } from '../../../src/sim/time';
import { MEN_PER_FIGURE } from './layout';

/** Half a file: a box round a unit's figures, so one-rank lines still have an inside. */
const BOX_MARGIN = 3;
/** Friends sharing a melee enemy are exempt only if each has a figure within this distance of one of its figures. */
export const SHARED_MELEE_RANGE = 100;
/** Sub-step (battle-minutes) used over any interval in which cavalry is moving, engaged or in melee. */
export const CAVALRY_STEP_MIN = 0.25;
/** Cavalry figures keep at least this many metres from enemy infantry figures they are not in melee with. */
export const CAVALRY_CLEARANCE = 10;
/** Cavalry states that make an interval worth sampling finely (surging waves, charges, pursuits). */
const CAV_ACTIVE = new Set(['marching', 'engaged', 'melee', 'wavering', 'routed', 'rallying']);

interface Box {
  id: string;
  side: string;
  rx: number; ry: number; fx: number; fy: number;
  umin: number; umax: number; vmin: number; vmax: number;
  /** world-space bounds of the figures (plus margin), for a cheap reject */
  x0: number; y0: number; x1: number; y1: number;
}

function inPoly(pts: [number, number][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A friendly pair let off by the shared-melee exemption (for --verbose logging). */
export interface SharedMeleeExemption {
  a: string;
  b: string;
  enemy: string;
  first: string;
  samples: number;
}

export interface SanityOptions {
  /** finer step over intervals with active cavalry (default CAVALRY_STEP_MIN; set equal to stepM to disable) */
  cavalryStepM?: number;
  /** collects friendly pairs exempted because they fight a common enemy close by */
  exempted?: SharedMeleeExemption[];
  /** collects friendly pairs ('a|b') let off because both are routed (fugitives of one flight intermix) */
  routedExempt?: Set<string>;
}

export interface SanityIssue {
  kind: 'friendly-overlap' | 'enemy-overlap' | 'obstacle' | 'clearance' | 'out-of-bounds';
  a: string;
  b?: string;
  first: string;
  samples: number;
  /** most figures involved in one sample (out-of-bounds: most metres beyond the map's edge) */
  worst: number;
}

/**
 * Data-level look at what the renderer will draw, before anti-overlap: figures of one leaf inside another
 * leaf's oriented box (friendly or enemy) and figures inside buildings or walls. Exempt, as in the renderer's
 * resolveOverlap: the two sides of a melee pair (`meleeWith`, either direction, a parent standing for its
 * leaves). Also exempt: two friendly leaves in melee with a common enemy at that moment (intermixed in the
 * same melee) — but only when both have figures within SHARED_MELEE_RANGE of that enemy's figures; the
 * renderer never separates friends, so this only relaxes the data check. Also exempt: two friendly leaves that are
 * both routed at that moment (fugitives of one flight run together; the renderer draws them intermixed). A routed
 * leaf against a formed friend, or against an enemy, is still an issue.
 * Samples every `stepM` battle-minutes over [fromM, toM]. Over any step interval in which some cavalry leaf is
 * on the move or fighting at either end, it also samples every `cavalryStepM`; those extra samples look only at
 * pairs involving such a cavalry leaf (and its obstacle hits): charges and waves surge between keyframes.
 * Clearance: a cavalry figure closer than CAVALRY_CLEARANCE to a figure of an enemy infantry leaf it is not in
 * melee with is an issue (`clearance`, a = the cavalry leaf, b = the infantry leaf): horsemen pressed against a
 * square's face read as contact the sources do not record.
 * Out of bounds: a keyframe in [fromM, toM] whose position or a waypoint lies outside the map (`meta.extent`,
 * [0, widthM] x [0, heightM]) is an issue (`out-of-bounds`, a = the unit, samples = points outside, worst = the
 * most metres beyond the edge): units may stand on the edge to enter or leave, never beyond it.
 */
export function sanityCheck(
  data: BattleData, obstacles: Obstacles, fromM: number, toM: number, stepM = 5, opts: SanityOptions = {},
): SanityIssue[] {
  const fine = opts.cavalryStepM ?? CAVALRY_STEP_MIN;
  const flat = flattenOob(data.oob);
  const leaves = [...flat].filter(([, e]) => !e.node.children?.length).map(([id, e]) => [id, e.node] as [string, OobNode]);
  const src = new TrackSource(data);
  const issues = new Map<string, SanityIssue>();
  const note = (kind: SanityIssue['kind'], a: string, b: string | undefined, m: number, count: number) => {
    const key = `${kind}|${a}|${b ?? ''}`;
    const it = issues.get(key);
    if (it) {
      it.samples++;
      it.worst = Math.max(it.worst, count);
    } else issues.set(key, { kind, a, b, first: clockText(data.meta, m), samples: 1, worst: count });
  };
  const { widthM, heightM } = data.meta.extent;
  for (const [id, list] of Object.entries(data.tracks)) {
    for (const k of list) {
      const m = toMinutes(data.meta, k.t);
      if (m < fromM || m > toM) continue;
      for (const [x, y] of [k.pos, ...(k.waypoints ?? [])]) {
        const out = Math.max(-x, x - widthM, -y, y - heightM);
        if (out > 0) note('out-of-bounds', id, undefined, m, Math.ceil(out));
      }
    }
  }
  const polys = [...obstacles.polys, ...obstacles.rects.map(([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as [number, number][])];
  const polyBox = polys.map((p) => {
    const xs = p.map((q) => q[0]);
    const ys = p.map((q) => q[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
  });

  const cavalry = leaves.filter(([, n]) => n.arm === 'cavalry').map(([id]) => id);
  const activeCav = (m: number): Set<string> => {
    const at = src.at(m);
    return new Set(cavalry.filter((id) => {
      const s = at.get(id);
      return !!s && CAV_ACTIVE.has(s.state);
    }));
  };
  /** sample times; `only` = the cavalry leaves a sub-step sample is restricted to */
  const times: { m: number; only?: Set<string> }[] = [];
  for (let m = fromM; m <= toM + 1e-9; m += stepM) {
    times.push({ m });
    const next = m + stepM;
    if (fine < stepM && next <= toM + 1e-9) {
      const only = new Set([...activeCav(m), ...activeCav(next)]);
      if (only.size) for (let k = 1; k * fine < stepM - 1e-9; k++) times.push({ m: m + k * fine, only });
    }
  }
  const exempt = new Map<string, SharedMeleeExemption>();
  const near = (fa: Figure[], fb: Figure[]): boolean => {
    const r2 = SHARED_MELEE_RANGE * SHARED_MELEE_RANGE;
    for (const p of fa) for (const q of fb) if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 <= r2) return true;
    return false;
  };

  for (const { m, only } of times) {
    const snaps = src.at(m);
    const figsBy = new Map<string, Figure[]>();
    const melee = new Set<string>();
    /** leaf -> the leaves it is in melee with (both directions, parents expanded to their leaves) */
    const foes = new Map<string, Set<string>>();
    const addFoe = (a: string, b: string) => {
      if (!foes.has(a)) foes.set(a, new Set());
      foes.get(a)!.add(b);
    };
    for (const [id, node] of leaves) {
      const s = snaps.get(id);
      if (!s) continue;
      const n = Math.round(s.men / MEN_PER_FIGURE);
      if (n <= 0) continue;
      let enemy: [number, number] | undefined;
      for (const o of s.meleeWith) {
        const os = snaps.get(o) ?? [...snaps.values()].find((x) => flat.get(x.id)?.parentId === o);
        if (os && !enemy) enemy = os.pos;
        melee.add(meleeKey(id, o));
        addFoe(id, o);
        addFoe(o, id);
        for (const [lid, e] of flat) {
          if (e.parentId !== o) continue;
          melee.add(meleeKey(id, lid));
          addFoe(id, lid);
          addFoe(lid, id);
        }
      }
      figsBy.set(id, placeFigures(node, s, m, Array.from({ length: n }, (_, i) => i), s.state === 'melee' ? enemy : undefined));
    }
    // one box per leaf, or per battalion sub-square of a split square (as the renderer's resolveOverlap)
    const boxes: Box[] = [];
    const aabb = new Map<string, [number, number, number, number]>();
    for (const [id, figs] of figsBy) {
      const s = snaps.get(id)!;
      const a = s.facing;
      const byKey = new Map<number, Box>();
      for (const f of figs) {
        const key = f.sub ?? -1;
        let b = byKey.get(key);
        if (!b) {
          b = {
            id, side: flat.get(id)!.node.side,
            rx: Math.cos(a), ry: Math.sin(a), fx: Math.sin(a), fy: -Math.cos(a),
            umin: Infinity, umax: -Infinity, vmin: Infinity, vmax: -Infinity,
            x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity,
          };
          byKey.set(key, b);
        }
        b.x0 = Math.min(b.x0, f.x - BOX_MARGIN); b.x1 = Math.max(b.x1, f.x + BOX_MARGIN);
        b.y0 = Math.min(b.y0, f.y - BOX_MARGIN); b.y1 = Math.max(b.y1, f.y + BOX_MARGIN);
        const u = f.x * b.rx + f.y * b.ry;
        const v = f.x * b.fx + f.y * b.fy;
        b.umin = Math.min(b.umin, u); b.umax = Math.max(b.umax, u);
        b.vmin = Math.min(b.vmin, v); b.vmax = Math.max(b.vmax, v);
      }
      const all: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const b of byKey.values()) {
        b.umin -= BOX_MARGIN; b.umax += BOX_MARGIN; b.vmin -= BOX_MARGIN; b.vmax += BOX_MARGIN;
        boxes.push(b);
        all[0] = Math.min(all[0], b.x0); all[1] = Math.min(all[1], b.y0);
        all[2] = Math.max(all[2], b.x1); all[3] = Math.max(all[3], b.y1);
      }
      aabb.set(id, all);
    }
    const routed = new Set([...figsBy.keys()].filter((id) => snaps.get(id)!.state === 'routed'));
    for (const [id, figs] of figsBy) {
      const side = flat.get(id)!.node.side;
      const garrison = snaps.get(id)!.formation === 'garrison';
      let inObst = 0;
      if (!only || only.has(id)) for (const f of figs) {
        for (let i = 0; i < polys.length; i++) {
          const bb = polyBox[i]!;
          if (f.x < bb[0] || f.x > bb[2] || f.y < bb[1] || f.y > bb[3]) continue;
          if (inPoly(polys[i]!, f.x, f.y)) { inObst++; break; }
        }
      }
      if (inObst >= (garrison ? 4 : 2) && (!only || only.has(id))) note('obstacle', id, garrison ? 'garrison' : undefined, m, inObst);
      const myFoes = foes.get(id);
      const [mx0, my0, mx1, my1] = aabb.get(id)!;
      const counted = new Map<string, number>();
      for (const b of boxes) {
        if (b.x0 > mx1 || b.x1 < mx0 || b.y0 > my1 || b.y1 < my0) continue;
        if (only && !only.has(id) && !only.has(b.id)) continue;
        if (b.id === id || melee.has(meleeKey(id, b.id))) continue;
        // two routed leaves of one side are fugitives in the same flight, intermixed: not an overlap (counted as a
        // routed-flight exemption); a routed leaf running into formed friends still is
        if (b.side === side && routed.has(id) && routed.has(b.id)) {
          if (opts.routedExempt) opts.routedExempt.add([id, b.id].sort().join('|'));
          continue;
        }
        // friends fighting the same enemy, both close to it, are intermixed in that melee: not an overlap
        if (b.side === side && myFoes) {
          const other = figsBy.get(b.id)!;
          const shared = [...myFoes].find((f) => foes.get(b.id)?.has(f) && figsBy.has(f) && near(figs, figsBy.get(f)!) && near(other, figsBy.get(f)!));
          if (shared) {
            if (opts.exempted) {
              const key = [id, b.id].sort().join('|') + '|' + shared;
              const e = exempt.get(key);
              if (e) e.samples++;
              else exempt.set(key, { a: id, b: b.id, enemy: shared, first: clockText(data.meta, m), samples: 1 });
            }
            continue;
          }
        }
        let c = 0;
        for (const f of figs) {
          const u = f.x * b.rx + f.y * b.ry;
          const v = f.x * b.fx + f.y * b.fy;
          if (u > b.umin && u < b.umax && v > b.vmin && v < b.vmax) c++;
        }
        if (c > 0) counted.set(b.id, (counted.get(b.id) ?? 0) + c);
      }
      // a sub-step sample (`only` set) looks only at the active cavalry leaves; clearance always has the cavalry
      // leaf as `id`, so the test is on `id` alone
      if (flat.get(id)!.node.arm === 'cavalry' && (!only || only.has(id))) {
        const r = CAVALRY_CLEARANCE;
        const r2 = r * r;
        for (const [oid, ofigs] of figsBy) {
          const o = flat.get(oid)!.node;
          if (o.arm !== 'infantry' || o.side === side || melee.has(meleeKey(id, oid))) continue;
          const [ox0, oy0, ox1, oy1] = aabb.get(oid)!;
          if (ox0 - r > mx1 || ox1 + r < mx0 || oy0 - r > my1 || oy1 + r < my0) continue;
          let c = 0;
          for (const f of figs) {
            if (f.x < ox0 - r || f.x > ox1 + r || f.y < oy0 - r || f.y > oy1 + r) continue;
            if (ofigs.some((q) => (q.x - f.x) ** 2 + (q.y - f.y) ** 2 < r2)) c++;
          }
          if (c > 0) note('clearance', id, oid, m, c);
        }
      }
      for (const [bid, c] of counted) note(flat.get(bid)!.node.side === side ? 'friendly-overlap' : 'enemy-overlap', id, bid, m, c);
    }
  }
  if (opts.exempted) opts.exempted.push(...exempt.values());
  return [...issues.values()];
}
