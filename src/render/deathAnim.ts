import type { Arm } from '../data/schema';
import { hash2, hashString } from '../sim/hash';
import type { DeathCause } from '../sim/deathCause';

/**
 * Pure death-animation timelines, ported from the approved dev preview (src/preview/deaths.ts).
 * Preview texels are 0.5 m; seconds are real seconds. Offsets: dx east, dy south, dz up (metres),
 * rot in screen radians (positive = clockwise on screen, i.e. falling east).
 */
export type AnimKind = 'topple' | 'knock' | 'horse-falls' | 'rider-falls';

export interface AnimFrame {
  dx: number;
  dy: number;
  dz: number;
  rot: number;
  scaleY: number;
  sprite: 'stand' | 'fallen' | 'riderless' | 'lying' | 'rider-foot';
  alpha: number;
  done: boolean;
}

export const ANIM_MAX_SECONDS = 2.5;

const GRAVITY = 60; // m/s² (preview 120 texels/s²)
const TEXEL = 0.5;
const MAX_KNOCK_DRIFT = 1; // m: total horizontal flight displacement
const RIDERLESS_SPEED = 8; // m/s
const FADE_START = 1.2;
const FADE_END = 2.0;

const frame = (p: Partial<AnimFrame>): AnimFrame => ({
  dx: 0, dy: 0, dz: 0, rot: 0, scaleY: 1, sprite: 'stand', alpha: 1, done: false, ...p,
});

export function animKind(cause: DeathCause, arm: Arm, idx: number, unitId: string): AnimKind {
  if (arm === 'cavalry') return hash2(idx, hashString(unitId) + 313) < 0.5 ? 'horse-falls' : 'rider-falls';
  return cause === 'musket' || cause === 'bayonet' ? 'topple' : 'knock';
}

/** Musket hit: flinch back, knees go, topple forward (or back), then lie. dirX is the man's facing. */
export function toppleAt(t: number, dirX: 1 | -1, forward: boolean): AnimFrame {
  const fallDir = (forward ? 1 : -1) * dirX;
  if (t < 0.1) return frame({ dx: -dirX * TEXEL });
  if (t < 0.3) {
    const p = (t - 0.1) / 0.2;
    return frame({ dx: -dirX * TEXEL * (1 - p), scaleY: 1 - p * 0.3 });
  }
  if (t < 0.62) {
    const p = (t - 0.3) / 0.32;
    return frame({ scaleY: 0.7, rot: fallDir * p * p * Math.PI / 2 });
  }
  return frame({ sprite: 'fallen', done: true }); // equals the static body exactly
}

/** Thrown clear (roundshot, shell, canister, sabre, thrown rider): ballistic arc, tumbling, lands lying. */
export function knockAt(t: number, v: [number, number], vz: number, spin: number): AnimFrame {
  const tLand = vz > 0 ? Math.max(0.05, (2 * vz) / GRAVITY) : 0.05;
  if (t >= tLand) return frame({ sprite: 'fallen', done: true });
  const run = Math.hypot(v[0], v[1]) * tLand;
  const k = run > MAX_KNOCK_DRIFT ? MAX_KNOCK_DRIFT / run : 1;
  return frame({
    dx: v[0] * k * t,
    dy: v[1] * k * t,
    dz: Math.max(0, vz * t - 0.5 * GRAVITY * t * t),
    rot: spin * t,
  });
}

/** Horse hit: rears, goes down on its side, legs out, squashed side-on. */
export function horseFallsAt(t: number, dirX: 1 | -1): AnimFrame {
  if (t < 0.35) return frame({ rot: -dirX * Math.sin((t / 0.35) * Math.PI / 2) * 0.55 });
  if (t < 0.6) {
    const p = (t - 0.35) / 0.25;
    return frame({ rot: -dirX * (0.55 - p * 0.75), scaleY: 1 - p * 0.25 });
  }
  if (t < 0.85) {
    const p = (t - 0.6) / 0.25;
    return frame({ rot: dirX * p * 0.25, scaleY: 0.75 - p * 0.35, sprite: 'lying' });
  }
  return frame({ sprite: 'fallen', done: true });
}

/**
 * Rider thrown, the riderless horse shies the way it came, turns at 0.45 s and gallops `away` (unit
 * vector, away from the enemy), fading out rather than crossing any unit.
 */
export function riderlessAt(t: number, away: [number, number]): AnimFrame {
  const post = Math.max(0, t - 0.45);
  const d = RIDERLESS_SPEED * 0.9 * post; // holds still until it turns: never drifts toward the enemy
  const alpha = t <= FADE_START ? 1 : Math.max(0, 1 - (t - FADE_START) / (FADE_END - FADE_START));
  return frame({ dx: away[0] * d, dy: away[1] * d, sprite: 'riderless', alpha, done: t >= FADE_END });
}
