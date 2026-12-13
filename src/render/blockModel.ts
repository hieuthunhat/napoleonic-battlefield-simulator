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
