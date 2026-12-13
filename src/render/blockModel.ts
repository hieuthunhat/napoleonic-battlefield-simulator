import type { Arm, OobNode, UnitState } from '../data/schema';
import { flattenOob, type FlatOobEntry } from '../data/validate';
import { CAV_SPACING, INF_SPACING, slotLayout } from '../sim/formation';
import { FAR_MPP_MAX, farThreshold, NEAR_MPP } from '../sim/lod';
import type { UnitSnapshot } from '../sim/snapshot';

/**
 * Pure model behind the far/mid block layer (no Pixi).
 *
 * OOB depth convention: army(0) › corps(1) › division(2) › brigade(3) › battalion(4).
 * - Brigade of a leaf: its depth-3 ancestor when the leaf is a battalion (depth >= 4), else the leaf itself.
 * - Division of a brigade: its depth-2 ancestor when the brigade is deeper than 2; a depth-2 brigade is its
 *   own division; shallower trees use the brigade's parent (the deepest non-leaf ancestor), else the brigade.
 *
 * Ruling R10: parents without a track have no snapshot, so blocks are aggregated from the snapshots of
 * their LEAF descendants (leaves always have one when they or an ancestor are tracked).
 */

export interface BlockGroups {
  /** brigade id -> leaf ids, OOB pre-order */
  brigades: Map<string, string[]>;
  /** division id -> leaf ids, OOB pre-order */
  divisions: Map<string, string[]>;
  nodes: Map<string, FlatOobEntry>;
}

export interface Block {
  id: string;
  name: string;
  side: string;
  arm: Arm;
  uniform: string;
  men: number;
  /** men-weighted centroid of the members */
  centroid: [number, number];
  /** oriented box: centre, width along the front, depth, facing (radians, 0 = north, clockwise) */
  cx: number;
  cy: number;
  w: number;
  d: number;
  facing: number;
  /** state with the most men */
  state: UnitState;
  moving: boolean;
  /** radians of travel, men-weighted over moving members */
  heading: number;
}

function ancestorAt(id: string, depth: number, nodes: Map<string, FlatOobEntry>): string {
  let cur = id;
  let e = nodes.get(cur)!;
  while (e.depth > depth && e.parentId !== null) {
    cur = e.parentId;
    e = nodes.get(cur)!;
  }
  return cur;
}

export function blockGroups(oob: OobNode[]): BlockGroups {
  const nodes = flattenOob(oob);
  const brigades = new Map<string, string[]>();
  const divisions = new Map<string, string[]>();
  const push = (m: Map<string, string[]>, k: string, v: string) => {
    const l = m.get(k);
    if (l) l.push(v);
    else m.set(k, [v]);
  };
  for (const [id, e] of nodes) {
    if (e.node.children?.length) continue;
    const bde = e.depth >= 4 ? ancestorAt(id, 3, nodes) : id;
    const bdeEntry = nodes.get(bde)!;
    const div = bdeEntry.depth > 2 ? ancestorAt(bde, 2, nodes) : bdeEntry.depth === 2 ? bde : (bdeEntry.parentId ?? bde);
    push(brigades, bde, id);
    push(divisions, div, id);
  }
  return { brigades, divisions, nodes };
}

/** Local slot extents [minX, maxX, minY, maxY] padded by half a spacing; cached per shape. */
const extentCache = new Map<string, [number, number, number, number]>();
function extents(arm: Arm, formation: UnitSnapshot['formation'], n: number, guns?: number): [number, number, number, number] {
  const key = `${arm}|${formation}|${n}|${guns ?? ''}`;
  let e = extentCache.get(key);
  if (e) return e;
  const pad = (arm === 'cavalry' ? CAV_SPACING : INF_SPACING) / 2;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of slotLayout(arm, formation, n, guns)) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (!Number.isFinite(x0)) x0 = x1 = y0 = y1 = 0;
  e = [x0 - pad, x1 + pad, y0 - pad, y1 + pad];
  if (extentCache.size > 4096) extentCache.clear();
  extentCache.set(key, e);
  return e;
}

function circularMean(angles: number[], weights: number[]): number {
  let s = 0, c = 0;
  for (let i = 0; i < angles.length; i++) {
    s += Math.sin(angles[i]) * weights[i];
    c += Math.cos(angles[i]) * weights[i];
  }
  return s === 0 && c === 0 ? (angles[0] ?? 0) : Math.atan2(s, c);
}

/** Aggregate a group's block from its leaves' snapshots; null when none is on the field. */
export function aggregateBlock(
  id: string,
  leafIds: readonly string[],
  snaps: ReadonlyMap<string, UnitSnapshot>,
  nodes: ReadonlyMap<string, FlatOobEntry>,
): Block | null {
  const members: { s: UnitSnapshot; n: OobNode }[] = [];
  for (const lid of leafIds) {
    const s = snaps.get(lid);
    const e = nodes.get(lid);
    if (s && e) members.push({ s, n: e.node });
  }
  if (members.length === 0) return null;

  const men = members.reduce((a, m) => a + m.s.men, 0);
  const w = members.map((m) => (men > 0 ? m.s.men : 1));
  const wsum = w.reduce((a, b) => a + b, 0);

  let gx = 0, gy = 0;
  const byState = new Map<UnitState, number>();
  const byArm = new Map<string, number>();
  let movingW = 0;
  const movH: number[] = [], movW: number[] = [];
  members.forEach(({ s, n }, i) => {
    gx += s.pos[0] * w[i];
    gy += s.pos[1] * w[i];
    byState.set(s.state, (byState.get(s.state) ?? 0) + w[i]);
    const ak = `${n.arm}|${n.uniform}`;
    byArm.set(ak, (byArm.get(ak) ?? 0) + w[i]);
    if (s.moving) {
      movingW += w[i];
      movH.push(s.heading);
      movW.push(w[i]);
    }
  });
  const argmax = <K>(m: Map<K, number>): K => {
    let best: K | undefined, bv = -Infinity;
    for (const [k, v] of m) if (v > bv) { best = k; bv = v; }
    return best!;
  };
  const [arm, uniform] = argmax(byArm).split('|') as [Arm, string];
  const facing = circularMean(members.map((m) => m.s.facing), w);

  // Oriented box in the group frame enclosing every member's slot rectangle.
  const Rx = Math.cos(facing), Ry = Math.sin(facing), Fx = Math.sin(facing), Fy = -Math.cos(facing);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const { s, n } of members) {
    const [ex0, ex1, ey0, ey1] = extents(n.arm, s.formation, Math.max(1, Math.round(s.men / 25)), n.guns);
    const rx = Math.cos(s.facing), ry = Math.sin(s.facing), fx = Math.sin(s.facing), fy = -Math.cos(s.facing);
    for (const lx of [ex0, ex1]) {
      for (const ly of [ey0, ey1]) {
        const px = s.pos[0] + rx * lx - fx * ly;
        const py = s.pos[1] + ry * lx - fy * ly;
        const u = px * Rx + py * Ry, v = px * Fx + py * Fy;
        if (u < u0) u0 = u;
        if (u > u1) u1 = u;
        if (v < v0) v0 = v;
        if (v > v1) v1 = v;
      }
    }
  }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  const entry = nodes.get(id);
  return {
    id,
    name: entry?.node.name ?? id,
    side: members[0].n.side,
    arm,
    uniform,
    men,
    centroid: [gx / wsum, gy / wsum],
    cx: um * Rx + vm * Fx,
    cy: um * Ry + vm * Fy,
    w: u1 - u0,
    d: v1 - v0,
    facing,
    state: argmax(byState),
    moving: movingW > wsum / 2,
    heading: movH.length ? circularMean(movH, movW) : facing,
  };
}

/**
 * Single-link clustering distance: two members belong to the same block when the gap between their
 * footprints (centre distance minus each member's half-extent) is at most this. Wide enough that a
 * brigade's battalions in line, column or chequered squares stay one block; narrow enough that a detached
 * battalion (a garrison, a skirmish screen sent 1 km forward, a brigade split across the field) gets its
 * own block instead of stretching one box across the whole line.
 */
export const CLUSTER_GAP_M = 250;

/** Half the larger side of a member's slot footprint, metres. */
function radiusOf(n: OobNode, s: UnitSnapshot): number {
  const [x0, x1, y0, y1] = extents(n.arm, s.formation, Math.max(1, Math.round(s.men / 25)), n.guns);
  return Math.max(x1 - x0, y1 - y0) / 2;
}

/**
 * Partition the members on the field (leaves with a snapshot) into spatial clusters: single-link, joined
 * when their footprints are within `gap` metres. Deterministic: clusters and their members keep the
 * order of `leafIds` (OOB pre-order). O(k^2) in the group's size, which is a few dozen at most.
 */
export function clusterLeaves(
  leafIds: readonly string[],
  snaps: ReadonlyMap<string, UnitSnapshot>,
  nodes: ReadonlyMap<string, FlatOobEntry>,
  gap = CLUSTER_GAP_M,
): string[][] {
  const ids: string[] = [], xs: number[] = [], ys: number[] = [], rs: number[] = [];
  for (const lid of leafIds) {
    const s = snaps.get(lid);
    const e = nodes.get(lid);
    if (!s || !e) continue;
    ids.push(lid);
    xs.push(s.pos[0]);
    ys.push(s.pos[1]);
    rs.push(radiusOf(e.node, s));
  }
  const k = ids.length;
  if (k <= 1) return k ? [ids] : [];
  const parent = ids.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      const lim = gap + rs[i]! + rs[j]!;
      const dx = xs[i]! - xs[j]!, dy = ys[i]! - ys[j]!;
      if (dx * dx + dy * dy > lim * lim) continue;
      const a = find(i), b = find(j);
      if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); // root = lowest index: order-stable
    }
  }
  const byRoot = new Map<number, string[]>();
  for (let i = 0; i < k; i++) {
    const r = find(i);
    const l = byRoot.get(r);
    if (l) l.push(ids[i]!);
    else byRoot.set(r, [ids[i]!]);
  }
  return [...byRoot.values()];
}

/**
 * One block per spatial cluster of the group's members (see clusterLeaves). `primary` marks the cluster
 * with the most men (ties: the first), the one that carries the group's label.
 */
export function aggregateBlocks(
  id: string,
  leafIds: readonly string[],
  snaps: ReadonlyMap<string, UnitSnapshot>,
  nodes: ReadonlyMap<string, FlatOobEntry>,
  gap = CLUSTER_GAP_M,
): (Block & { primary: boolean })[] {
  const out: (Block & { primary: boolean })[] = [];
  let best = -1, bestMen = -Infinity;
  for (const members of clusterLeaves(leafIds, snaps, nodes, gap)) {
    const b = aggregateBlock(id, members, snaps, nodes);
    if (!b) continue;
    if (b.men > bestMen) {
      bestMen = b.men;
      best = out.length;
    }
    out.push({ ...b, primary: false });
  }
  if (best >= 0) out[best]!.primary = true;
  return out;
}

const BAND = 0.1;
const ramp = (mpp: number, at: number): number => {
  const lo = at * (1 - BAND), hi = at * (1 + BAND);
  return mpp <= lo ? 0 : mpp >= hi ? 1 : (mpp - lo) / (hi - lo);
};

/**
 * Cross-fade weights per LOD from the camera scale (m/px): linear ramps across the ±10% hysteresis
 * bands around the near/mid (4) and mid/far (`far`, see farThreshold) thresholds of `lodFor`.
 * Always sums to 1.
 */
export function lodAlphas(mpp: number, far = FAR_MPP_MAX): { near: number; mid: number; far: number } {
  const toMid = ramp(mpp, NEAR_MPP);
  const toFar = ramp(mpp, far);
  return { near: 1 - toMid, mid: toMid * (1 - toFar), far: toMid * toFar };
}

/** lodAlphas for a camera: the far threshold follows its whole-map fit scale (R36). */
export function cameraLodAlphas(cam: { metresPerPixel: number; fitMpp: number }): { near: number; mid: number; far: number } {
  return lodAlphas(cam.metresPerPixel, farThreshold(cam.fitMpp));
}
