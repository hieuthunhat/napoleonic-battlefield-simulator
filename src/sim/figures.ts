import type { OobNode } from '../data/schema';
import { slotLayout, subSquareOf } from './formation';
import { hash2, hashString } from './hash';
import type { UnitSnapshot } from './snapshot';

export { hash2 } from './hash';

export type Pose = 'stand' | 'walk' | 'fire' | 'hands-up' | 'fallen' | 'rear';
export interface Figure {
  unitId: string;
  idx: number;
  x: number;
  y: number;
  pose: Pose;
  frame: 0 | 1;
  /** battalion sub-square of a split square (formation.ts subSquareOf); absent otherwise */
  sub?: number;
  /** carries the unit's colours: the figure in the formation's bearer slot (see bearerSlot) */
  bearer?: true;
}

type Vec = [number, number];

const CAV_WAVE_MAX = 60;
const CAV_SQUADRON_FILES = 6;
const MELEE_SEMI_MAJOR = 30;
const MELEE_SEMI_MINOR = 20;
const SURRENDER_RADIUS = 15;
const FIRE_FRACTION = 0.03;

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

/** Forward advance in metres (0..60) of a cavalry squadron at wave phase 0..1. */
export function cavalryWaveOffset(phase: number): number {
  const p = phase - Math.floor(phase);
  const adv = p < 0.35 ? p / 0.35 : p < 0.5 ? 1 : p < 0.8 ? 1 - (p - 0.5) / 0.3 : 0;
  return smoothstep(adv) * CAV_WAVE_MAX;
}

export interface Ctx {
  unit: OobNode;
  snap: UnitSnapshot;
  m: number;
  /** integer key derived from the unit id */
  uk: number;
  /** 0..1 per-unit phase offset */
  uh: number;
  age: number;
}

/** Local offsets (x right, y depth behind front) added to a slot. */
type Offset = Vec;

const routedLocal = (c: Ctx, idx: number): Vec => {
  const sp = Math.min(120, 15 + 4.25 * Math.max(0, c.age));
  return [(hash2(idx, c.uk) - 0.5) * 2 * sp, (hash2(idx, c.uk + 50) - 0.25) * sp];
};

const surrenderedLocal = (idx: number): Vec => {
  const a = hash2(idx, 11) * Math.PI * 2;
  const r = Math.sqrt(hash2(idx, 13)) * SURRENDER_RADIUS;
  return [Math.cos(a) * r, Math.sin(a) * r];
};

/** Wave phase 0..1 of the cavalry squadron holding slot k of n. */
export const cavalryWavePhase = (c: Ctx, k: number, n: number): number => {
  const files = Math.ceil(n / 2);
  const squadron = Math.floor((k % files) / CAV_SQUADRON_FILES);
  return (c.m / 6 + squadron * 0.17 + c.uh * 0.3) % 1;
};

const cavalryWaveOffsetFor = (c: Ctx, idx: number, k: number, n: number): Offset => {
  const phase = cavalryWavePhase(c, k, n);
  const lx = phase >= 0.35 && phase < 0.5 ? Math.sin(((phase - 0.35) / 0.15) * Math.PI * 2 + idx) * 5 : 0;
  return [lx, -cavalryWaveOffset(phase)];
};

const waveringOffset = (c: Ctx, idx: number): Offset => {
  if (c.unit.arm === 'cavalry') return [(hash2(idx, 89) - 0.5) * 15, 10 + hash2(idx, 87) * 20];
  if (hash2(idx, c.uk + 9) >= 0.3) return [0, 0];
  const t = Math.floor(c.m * 4);
  return [(hash2(idx, 2000 + t) - 0.5) * 5, 7 + hash2(idx, 2) * 13 + (hash2(idx, 3000 + t) - 0.5) * 5];
};

const rallyingOffset = (c: Ctx, idx: number): Offset => {
  if (c.age >= 4) return [0, 0];
  const s = (4 - c.age) * 10;
  return [(hash2(idx, 5) - 0.5) * s, (hash2(idx, 6) - 0.5) * s];
};

/**
 * Melee contact zone: ellipse (semi-axes 30 x 20 m) centred on the midpoint of the two units,
 * major axis along the line joining them. Both units use the same zone.
 */
const meleePoint = (c: Ctx, idx: number, enemy: Vec): Vec => {
  const [px, py] = c.snap.pos;
  const dx = enemy[0] - px;
  const dy = enemy[1] - py;
  const len = Math.hypot(dx, dy);
  const ax: Vec = len > 1e-6 ? [dx / len, dy / len] : [0, -1];
  const bx: Vec = [-ax[1], ax[0]];
  const a = hash2(idx, c.uk) * Math.PI * 2;
  const r = Math.sqrt(hash2(idx, c.uk + 1));
  const t = Math.floor(c.m * 6);
  let u = Math.cos(a) * r + (hash2(idx, 4000 + t) - 0.5) * 0.2;
  let v = Math.sin(a) * r + (hash2(idx, 5000 + t) - 0.5) * 0.2;
  const norm = Math.hypot(u, v);
  if (norm > 1) {
    u /= norm;
    v /= norm;
  }
  const cx = (px + enemy[0]) / 2;
  const cy = (py + enemy[1]) / 2;
  return [
    cx + ax[0] * u * MELEE_SEMI_MAJOR + bx[0] * v * MELEE_SEMI_MINOR,
    cy + ax[1] * u * MELEE_SEMI_MAJOR + bx[1] * v * MELEE_SEMI_MINOR,
  ];
};

const poseOf = (c: Ctx, idx: number): { pose: Pose; frame: 0 | 1 } => {
  const { state } = c.snap;
  if (state === 'surrendered') return { pose: 'hands-up', frame: 0 };
  if (state === 'marching') return { pose: 'walk', frame: ((Math.floor(c.m * 8) + idx) & 1) as 0 | 1 };
  if (state === 'engaged' && c.unit.arm === 'infantry' && hash2(idx, Math.floor(c.m * 10)) < FIRE_FRACTION)
    return { pose: 'fire', frame: 0 };
  return { pose: 'stand', frame: 0 };
};

/**
 * The colour party's slot: the centre of the front rank (smallest depth, then nearest the centre line,
 * then the lowest slot). A function of the slot layout only, so the flag stays on one figure while the
 * formation and strength persist instead of hopping between figures as the centroid jitters.
 */
export function bearerSlot(slots: readonly Vec[]): number {
  let minY = Infinity;
  for (const [, y] of slots) if (y < minY) minY = y;
  let best = -1, bestX = Infinity;
  for (let k = 0; k < slots.length; k++) {
    const [x, y] = slots[k]!;
    if (y > minY + 0.5) continue;
    const ax = Math.abs(x);
    if (ax < bestX - 1e-9) {
      bestX = ax;
      best = k;
    }
  }
  return best;
}

/**
 * Pure: world position and pose of every living figure. `alive[k]` is the figure index that
 * takes slot k, so ranks close up as men fall. Same inputs give identical output.
 * `onlyIdx`: return just that figure (as placed among all of `alive`), e.g. for one body's position.
 */
export function placeFigures(
  unit: OobNode,
  snap: UnitSnapshot,
  m: number,
  alive: number[],
  enemyPos?: Vec,
  onlyIdx?: number,
): Figure[] {
  const n = alive.length;
  if (n === 0) return [];
  const uk = hashString(snap.id);
  const c: Ctx = { unit, snap, m, uk, uh: hash2(uk, 7), age: m - snap.stateSince };
  const state = snap.state;
  const slots = slotLayout(unit.arm, snap.formation, n, unit.guns);
  const fx = Math.sin(snap.facing);
  const fy = -Math.cos(snap.facing);
  const rx = Math.cos(snap.facing);
  const ry = Math.sin(snap.facing);
  const cavWave = unit.arm === 'cavalry' && (state === 'engaged' || (state === 'melee' && !enemyPos));
  const bearerK = bearerSlot(slots);

  const out: Figure[] = [];
  for (let k = 0; k < n; k++) {
    const idx = alive[k];
    if (onlyIdx !== undefined && idx !== onlyIdx) continue;
    let x: number;
    let y: number;
    let sub = -1;
    if (state === 'melee' && enemyPos) {
      [x, y] = meleePoint(c, idx, enemyPos);
    } else {
      let [lx, ly]: Vec = state === 'surrendered' ? [0, 0] : slots[k];
      let off: Offset = [0, 0];
      if (state === 'routed') [lx, ly] = routedLocal(c, idx);
      else if (state === 'surrendered') [lx, ly] = surrenderedLocal(idx);
      else if (cavWave) off = cavalryWaveOffsetFor(c, idx, k, n);
      else if (state === 'wavering') off = waveringOffset(c, idx);
      else if (state === 'rallying') off = rallyingOffset(c, idx);
      if (state !== 'routed' && state !== 'surrendered') sub = subSquareOf(snap.formation, n, k);
      lx += off[0];
      ly += off[1];
      x = snap.pos[0] + rx * lx - fx * ly;
      y = snap.pos[1] + ry * lx - fy * ly;
    }
    const fig: Figure = { unitId: snap.id, idx, x, y, ...poseOf(c, idx) };
    if (cavWave) {
      const ph = cavalryWavePhase(c, k, n);
      if (ph >= 0.35 && ph < 0.42 && hash2(idx, 77) < 0.5) {
        fig.pose = 'rear';
        fig.frame = 0;
      }
    }
    if (sub >= 0) fig.sub = sub;
    if (k === bearerK) fig.bearer = true;
    out.push(fig);
  }
  return out;
}
