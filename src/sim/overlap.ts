import type { Arm } from '../data/schema';
import type { Figure } from './figures';

export interface Obstacles {
  rects: [number, number, number, number][];
  polys: [number, number][][];
}
export interface UnitInfo {
  side: string;
  arm: Arm;
  /** radians, 0 = north, clockwise */
  facing: number;
}

export const meleeKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

const CELL = 50;
const BOX_MARGIN = 5;
const OBSTACLE_MARGIN = 0.5;
const MAX_RAY = 200;
const EPS = 1e-9;

/** Lower rank yields: cavalry is pushed out of anything, infantry/artillery only out of each other. */
const yieldRank = (arm: Arm): number => (arm === 'cavalry' ? 0 : 1);

/** Oriented unit box: local u along `right`, v along `forward`. */
interface Box {
  id: string;
  side: string;
  rank: number;
  rx: number; ry: number; // right axis
  fx: number; fy: number; // forward axis
  umin: number; umax: number; vmin: number; vmax: number;
  /** insertion order: boxes are tested in this order */
  order: number;
}
interface Mover { side: string; rank: number; dx: number; dy: number; ok: boolean }

const cellKey = (ix: number, iy: number): number => (ix + 8192) * 16384 + (iy + 8192);

function addToGrid<T>(grid: Map<number, T[]>, x0: number, y0: number, x1: number, y1: number, item: T): void {
  const ix0 = Math.floor(x0 / CELL), ix1 = Math.floor(x1 / CELL);
  const iy0 = Math.floor(y0 / CELL), iy1 = Math.floor(y1 / CELL);
  for (let ix = ix0; ix <= ix1; ix++) {
    for (let iy = iy0; iy <= iy1; iy++) {
      const k = cellKey(ix, iy);
      const list = grid.get(k);
      if (list) list.push(item);
      else grid.set(k, [item]);
    }
  }
}

/**
 * One oriented box per unit, except a square split into battalion sub-squares (Figure.sub), which gets one
 * box per sub-square: the intervals of the chequer stay open, so cavalry may ride between the squares (as
 * at Waterloo) but is still pushed out of every square. `id` stays the unit id for the melee/self tests.
 */
function buildBoxes(figs: Figure[], units: Map<string, UnitInfo>): Map<string, Box> {
  const boxes = new Map<string, Box>();
  for (const f of figs) {
    const u = units.get(f.unitId);
    if (!u) continue;
    const key = f.sub === undefined ? f.unitId : `${f.unitId}#${f.sub}`;
    let b = boxes.get(key);
    if (!b) {
      const a = Number.isFinite(u.facing) ? u.facing : 0;
      b = {
        id: f.unitId, side: u.side, rank: yieldRank(u.arm),
        rx: Math.cos(a), ry: Math.sin(a), fx: Math.sin(a), fy: -Math.cos(a),
        umin: Infinity, umax: -Infinity, vmin: Infinity, vmax: -Infinity,
        order: boxes.size,
      };
      boxes.set(key, b);
    }
    const pu = f.x * b.rx + f.y * b.ry;
    const pv = f.x * b.fx + f.y * b.fy;
    if (pu < b.umin) b.umin = pu;
    if (pu > b.umax) b.umax = pu;
    if (pv < b.vmin) b.vmin = pv;
    if (pv > b.vmax) b.vmax = pv;
  }
  for (const b of boxes.values()) {
    b.umin -= BOX_MARGIN; b.umax += BOX_MARGIN; b.vmin -= BOX_MARGIN; b.vmax += BOX_MARGIN;
  }
  return boxes;
}

/** Move (x,y) out of box b; returns the new position via out. Direction (dx,dy) is the preferred push. */
function pushOutOfBox(b: Box, x: number, y: number, m: Mover, out: [number, number]): void {
  const pu = x * b.rx + y * b.ry;
  const pv = x * b.fx + y * b.fy;
  if (m.ok) {
    const du = m.dx * b.rx + m.dy * b.ry;
    const dv = m.dx * b.fx + m.dy * b.fy;
    let t = Infinity;
    if (du > EPS) t = Math.min(t, (b.umax - pu) / du);
    else if (du < -EPS) t = Math.min(t, (b.umin - pu) / du);
    if (dv > EPS) t = Math.min(t, (b.vmax - pv) / dv);
    else if (dv < -EPS) t = Math.min(t, (b.vmin - pv) / dv);
    if (t <= MAX_RAY) {
      t += OBSTACLE_MARGIN;
      out[0] = x + m.dx * t;
      out[1] = y + m.dy * t;
      return;
    }
  }
  // nearest edge, in the box's own frame
  const dL = pu - b.umin, dR = b.umax - pu, dB = pv - b.vmin, dF = b.vmax - pv;
  const mn = Math.min(dL, dR, dB, dF);
  let nu = pu, nv = pv;
  if (mn === dL) nu = b.umin - OBSTACLE_MARGIN;
  else if (mn === dR) nu = b.umax + OBSTACLE_MARGIN;
  else if (mn === dB) nv = b.vmin - OBSTACLE_MARGIN;
  else nv = b.vmax + OBSTACLE_MARGIN;
  // axes are orthonormal: world = u*right + v*forward
  out[0] = nu * b.rx + nv * b.fx;
  out[1] = nu * b.ry + nv * b.fy;
}

type Poly = { pts: [number, number][] };
export type Obst = { kind: 0; r: [number, number, number, number] } | { kind: 1; p: Poly };

function pushOutOfObstacle(o: Obst, x: number, y: number, out: [number, number]): boolean {
  if (o.kind === 0) {
    const [x0, y0, x1, y1] = o.r;
    if (!(x > x0 && x < x1 && y > y0 && y < y1)) return false;
    const dL = x - x0, dR = x1 - x, dT = y - y0, dB = y1 - y;
    const mn = Math.min(dL, dR, dT, dB);
    out[0] = x; out[1] = y;
    if (mn === dL) out[0] = x0 - OBSTACLE_MARGIN;
    else if (mn === dR) out[0] = x1 + OBSTACLE_MARGIN;
    else if (mn === dT) out[1] = y0 - OBSTACLE_MARGIN;
    else out[1] = y1 + OBSTACLE_MARGIN;
    return true;
  }
  const pts = o.p.pts;
  let inside = false;
  let best = Infinity, bx = x, by = y;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    const ex = xi - xj, ey = yi - yj;
    const l2 = ex * ex + ey * ey;
    let t = l2 > 0 ? ((x - xj) * ex + (y - yj) * ey) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = xj + ex * t, cy = yj + ey * t;
    const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (d < best) { best = d; bx = cx; by = cy; }
  }
  if (!inside) return false;
  const d = Math.sqrt(best);
  if (d > 0) {
    out[0] = bx + ((bx - x) / d) * OBSTACLE_MARGIN;
    out[1] = by + ((by - y) / d) * OBSTACLE_MARGIN;
  } else {
    out[0] = bx; out[1] = by;
  }
  return true;
}

/** Static obstacles never change: their grid is built once per Obstacles object (not per frame). */
const obstGrids = new WeakMap<Obstacles, Map<number, Obst[]>>();

export function obstacleGrid(obstacles: Obstacles): Map<number, Obst[]> {
  const cached = obstGrids.get(obstacles);
  if (cached) return cached;
  const obstGrid = new Map<number, Obst[]>();
  for (const r of obstacles.rects) {
    addToGrid(obstGrid, r[0], r[1], r[2], r[3], { kind: 0, r } as Obst);
  }
  for (const pts of obstacles.polys) {
    if (pts.length < 3) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    addToGrid(obstGrid, x0, y0, x1, y1, { kind: 1, p: { pts } } as Obst);
  }
  obstGrids.set(obstacles, obstGrid);
  return obstGrid;
}

/**
 * Keep opposing figures out of each other's unit boxes and everyone out of obstacles.
 * Units in `meleePairs` are exempt from each other. One pass; returns new Figure objects.
 */
export function resolveOverlap(
  figs: Figure[],
  units: Map<string, UnitInfo>,
  obstacles: Obstacles,
  meleePairs: Set<string>,
): Figure[] {
  const boxes = buildBoxes(figs, units);
  // One grid per (side, yield rank): a figure only walks the boxes that may push it (the other sides, at
  // its own yield rank or above) instead of every box in its cell. In a dense battle most of a cell's boxes
  // are its own side's.
  const grids = new Map<string, { side: string; rank: number; grid: Map<number, Box[]> }>();
  for (const b of boxes.values()) {
    // world AABB of the oriented box's corners
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const u of [b.umin, b.umax]) {
      for (const v of [b.vmin, b.vmax]) {
        const x = u * b.rx + v * b.fx, y = u * b.ry + v * b.fy;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    const gk = `${b.side}|${b.rank}`;
    let g = grids.get(gk);
    if (!g) grids.set(gk, (g = { side: b.side, rank: b.rank, grid: new Map() }));
    addToGrid(g.grid, x0, y0, x1, y1, b);
  }
  const obstGrid = obstacleGrid(obstacles);

  const movers = new Map<string, Mover & { grids: Map<number, Box[]>[] }>();
  const tmp: [number, number] = [0, 0];
  const out: Figure[] = new Array(figs.length);
  const lists: Box[][] = [];
  const heads: number[] = [];
  let lastId = '';
  let mover: (Mover & { grids: Map<number, Box[]>[] }) | undefined;
  for (let i = 0; i < figs.length; i++) {
    const f = figs[i];
    let x = f.x, y = f.y;
    if (f.unitId !== lastId) {
      lastId = f.unitId;
      mover = movers.get(lastId);
      if (!mover) {
        const u = units.get(lastId);
        if (u) {
          const a = u.facing;
          const ok = Number.isFinite(a);
          const rank = yieldRank(u.arm);
          const mine: Map<number, Box[]>[] = [];
          for (const g of grids.values()) if (g.side !== u.side && g.rank >= rank) mine.push(g.grid);
          mover = { side: u.side, rank, dx: ok ? -Math.sin(a) : 0, dy: ok ? Math.cos(a) : 0, ok, grids: mine };
          movers.set(lastId, mover);
        }
      }
    }
    if (mover && mover.grids.length > 0) {
      const cell = cellKey(Math.floor(x / CELL), Math.floor(y / CELL));
      lists.length = 0;
      for (const g of mover.grids) {
        const l = g.get(cell);
        if (l) lists.push(l);
      }
      if (lists.length > 0) {
        // walk the cell's eligible boxes in box order (a k-way merge when more than one grid has some)
        for (let k = 0; k < lists.length; k++) heads[k] = 0;
        for (;;) {
          let best = -1;
          for (let k = 0; k < lists.length; k++) {
            if (heads[k]! < lists[k]!.length && (best < 0 || lists[k]![heads[k]!]!.order < lists[best]![heads[best]!]!.order)) best = k;
          }
          if (best < 0) break;
          const b = lists[best]![heads[best]!++]!;
          if (b.id === f.unitId) continue;
          const pu = x * b.rx + y * b.ry;
          const pv = x * b.fx + y * b.fy;
          if (pu <= b.umin || pu >= b.umax || pv <= b.vmin || pv >= b.vmax) continue;
          if (meleePairs.size > 0 && meleePairs.has(meleeKey(f.unitId, b.id))) continue;
          pushOutOfBox(b, x, y, mover, tmp);
          x = tmp[0]; y = tmp[1];
        }
      }
    }
    const oc = obstGrid.get(cellKey(Math.floor(x / CELL), Math.floor(y / CELL)));
    if (oc) {
      for (let k = 0; k < oc.length; k++) {
        if (pushOutOfObstacle(oc[k], x, y, tmp)) { x = tmp[0]; y = tmp[1]; }
      }
    }
    // explicit literal (one hidden class), not a spread: this runs for every figure on screen each frame
    const o: Figure = { unitId: f.unitId, idx: f.idx, x, y, pose: f.pose, frame: f.frame };
    if (f.sub !== undefined) o.sub = f.sub;
    if (f.bearer) o.bearer = true;
    out[i] = o;
  }
  return out;
}
