import type { UnitState } from '../data/schema';
import { hash2 } from './hash';

/**
 * Visual gun crews (decorative only: unit men, figures, bodies and casualties are untouched).
 *
 * A battery has ~20 men per gun, but at 25 men per figure that is less than one figure per gun, so the
 * renderer draws every gun with its own crew of up to four, serving the piece in a period drill cycle:
 * sponge -> load -> ram -> aim -> fire (the gun recoils) -> run the gun back up -> ready. Everything here is
 * a pure function of the battle minute and the data, so scrubbing the replay is stable.
 *
 * Local frame as in formation.ts: x along the front (right positive), y depth behind the front (the muzzle
 * points to -y). Crew spots are relative to the gun's (recoiled) centre.
 */

/** Full crew drawn per gun. */
export const CREW_FULL = 4;
/**
 * Crew per gun by strength (men now / men at the start): >= 75 % -> 4, >= 50 % -> 3, >= 25 % -> 2, else 1
 * while the battery has anyone left. Each lost quarter of the battery costs every gun one number.
 */
export const CREW_THRESHOLDS = [0.75, 0.5, 0.25] as const;

/**
 * One serve-the-gun cycle in battle-minutes. Playback "normal" is 1 battle-minute per real second
 * (ui/timeline.ts), so a cycle reads as 4 s (8 s slow, 2 s fast, 1 s very fast).
 */
export const CYCLE_MIN = 4;
/** Phase of the shot within the cycle. */
export const FIRE_AT = 0.62;
/** Recoil distance, metres (the gun jumps back, then the crew run it up again). */
export const RECOIL_M = 1.5;
/** Fraction of a segment spent walking from the previous spot. */
const MOVE = 0.035;

export type CrewPose = 'stand' | 'walk' | 'ram' | 'load' | 'aim' | 'match' | 'linstock';
export type Task = 'sponge' | 'load' | 'ram' | 'aim' | 'fire' | 'runup' | 'ready';

/** Drill segments: [start phase, task]; each runs to the next start (the last to 1). */
export const SEGMENTS: readonly (readonly [number, Task])[] = [
  [0, 'sponge'],
  [0.18, 'load'],
  [0.3, 'ram'],
  [0.44, 'aim'],
  [0.58, 'fire'],
  [0.66, 'runup'],
  [0.88, 'ready'],
];

/** Duties: No.1 sponge and ram (right of the muzzle), No.2 load (left), No.3 lay (trail), No.4 fire (vent). */
type Duty = 0 | 1 | 2 | 3;
const SPONGE: Duty = 0, LOAD: Duty = 1, AIM: Duty = 2, FIRE: Duty = 3;
/** Duties per man for a crew of n (index n - 1): short crews double up. */
const DUTIES: readonly (readonly (readonly Duty[])[])[] = [
  [[SPONGE, LOAD, AIM, FIRE]],
  [[SPONGE, LOAD], [AIM, FIRE]],
  [[SPONGE], [LOAD], [AIM, FIRE]],
  [[SPONGE], [LOAD], [AIM], [FIRE]],
];
const ACTIVE: Record<Duty, readonly Task[]> = { 0: ['sponge', 'ram'], 1: ['load'], 2: ['aim'], 3: ['fire'] };

/**
 * Spots in metres from the gun centre. Figures are drawn larger than life (a man is ~4 m wide in the detailed
 * atlas, a gun ~6 m across the wheels), so the men stand clear of the wheels (|x| >= 5) to keep the piece
 * readable, and every gun's crew stays inside its 20 m interval.
 */
type Spot = readonly [number, number];
const R_MUZZLE: Spot = [5.5, -3.5];
const L_MUZZLE: Spot = [-5.5, -3.5];
const R_CLEAR: Spot = [7, 0.5];
const L_CLEAR: Spot = [-7, 0.5];
const R_WHEEL: Spot = [5, -0.5];
const L_WHEEL: Spot = [-5, -0.5];
const TRAIL: Spot = [0, 6.5];
const TRAIL_AIM: Spot = [0, 5.5];
const VENT_HOME: Spot = [6.5, 4];
const VENT: Spot = [4.5, 2];

interface Act {
  spot: Spot;
  pose: CrewPose;
}

/** What the holder of `duty` does during `task` (active when the task is his, else his stand-by place). */
function act(duty: Duty, task: Task, active: boolean): Act {
  if (active) {
    switch (duty) {
      case SPONGE: return { spot: R_MUZZLE, pose: 'ram' };
      case LOAD: return { spot: L_MUZZLE, pose: 'load' };
      case AIM: return { spot: TRAIL_AIM, pose: 'aim' };
      default: return { spot: VENT, pose: 'linstock' };
    }
  }
  switch (duty) {
    case SPONGE:
      return task === 'aim' || task === 'fire' ? { spot: R_CLEAR, pose: 'stand' }
        : task === 'runup' ? { spot: R_WHEEL, pose: 'walk' } : { spot: R_MUZZLE, pose: 'stand' };
    case LOAD:
      return task === 'aim' || task === 'fire' ? { spot: L_CLEAR, pose: 'stand' }
        : task === 'runup' ? { spot: L_WHEEL, pose: 'walk' } : { spot: L_MUZZLE, pose: 'stand' };
    case AIM:
      return { spot: TRAIL, pose: 'stand' };
    default:
      return { spot: VENT_HOME, pose: 'match' };
  }
}

function actOf(duties: readonly Duty[], task: Task): Act {
  for (const d of duties) if (ACTIVE[d].includes(task)) return act(d, task, true);
  return act(duties[0]!, task, false);
}

/** Crew per gun for a strength ratio (men now / men at full strength); 0 only when nobody is left. */
export function crewPerGun(strength: number): number {
  if (!(strength > 0)) return 0;
  let n = CREW_FULL;
  for (const t of CREW_THRESHOLDS) if (strength < t) n--;
  return n;
}

/** States in which the guns are served (the drill cycle runs and the guns fire), as fx.ts fires them. */
export const servesGuns = (state: UnitState): boolean => state === 'engaged' || state === 'melee' || state === 'wavering';

/** States in which the crew is drawn at the guns (otherwise the battery's own figures are drawn). */
export const crewAtGuns = (state: UnitState): boolean =>
  state !== 'marching' && state !== 'routed' && state !== 'surrendered';

/**
 * Per-gun phase offset in [0, 1): golden-ratio spacing by gun index (neighbours far apart in phase, so the
 * battery fires a rolling salvo rather than all at once), turned by a per-unit hash.
 */
export function gunOffset(unitKey: number, gun: number): number {
  const v = hash2(unitKey, 977) + gun * 0.6180339887;
  return v - Math.floor(v);
}

/** Cycle phase in [0, 1) of a gun at battle minute m. */
export function gunPhase(m: number, unitKey: number, gun: number): number {
  const v = m / CYCLE_MIN + gunOffset(unitKey, gun);
  return v - Math.floor(v);
}

/** Number of shots the gun fires in (m0, m1] (a shot at each cycle's FIRE_AT). */
export function shotsBetween(m0: number, m1: number, unitKey: number, gun: number): number {
  if (!(m1 > m0)) return 0;
  const off = gunOffset(unitKey, gun) - FIRE_AT;
  // shot k at cycle position c = m/CYCLE + off = k (integer)
  return Math.floor(m1 / CYCLE_MIN + off) - Math.floor(m0 / CYCLE_MIN + off);
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Recoil (metres back along -forward) at a cycle phase: jump back at the shot, run up again 0.70-0.86. */
export function recoilAt(phase: number): number {
  if (phase < FIRE_AT) return 0;
  if (phase < FIRE_AT + 0.02) return RECOIL_M * ((phase - FIRE_AT) / 0.02);
  if (phase < 0.7) return RECOIL_M;
  if (phase < 0.86) return RECOIL_M * (1 - smooth((phase - 0.7) / 0.16));
  return 0;
}

function segmentAt(phase: number): number {
  let s = 0;
  while (s + 1 < SEGMENTS.length && phase >= SEGMENTS[s + 1]![0]) s++;
  return s;
}

/** The drill task at a phase. */
export const taskAt = (phase: number): Task => SEGMENTS[segmentAt(phase)]![1];

/** Output of crewMan; reused by callers to avoid allocation. */
export interface CrewMan {
  /** local x (right along the front), metres from the gun's recoiled centre */
  x: number;
  /** local depth behind the gun centre, metres */
  y: number;
  pose: CrewPose;
  frame: 0 | 1;
}

/**
 * Man `i` of a crew of `n` (1..4) at cycle `phase`; `served` false = stand-by (ready places, no drill).
 * Writes into `out` and returns it.
 */
export function crewMan(i: number, n: number, phase: number, served: boolean, out: CrewMan): CrewMan {
  const duties = DUTIES[Math.max(1, Math.min(CREW_FULL, n)) - 1]![Math.min(i, n - 1)]!;
  if (!served) {
    const a = actOf(duties, 'ready');
    out.x = a.spot[0];
    out.y = a.spot[1];
    out.pose = a.pose;
    out.frame = 0;
    return out;
  }
  const s = segmentAt(phase);
  const [start, task] = SEGMENTS[s]!;
  const a = actOf(duties, task);
  const t = (phase - start) / MOVE;
  let pose = a.pose;
  if (t < 1) {
    const prev = actOf(duties, SEGMENTS[(s + SEGMENTS.length - 1) % SEGMENTS.length]![1]).spot;
    out.x = prev[0] + (a.spot[0] - prev[0]) * t;
    out.y = prev[1] + (a.spot[1] - prev[1]) * t;
    if (prev[0] !== a.spot[0] || prev[1] !== a.spot[1]) pose = 'walk';
  } else {
    out.x = a.spot[0];
    out.y = a.spot[1];
  }
  out.pose = pose;
  out.frame = pose === 'walk' ? ((Math.floor(phase * 48) & 1) as 0 | 1) : pose === 'ram' ? ((Math.floor(phase * 28) & 1) as 0 | 1) : 0;
  return out;
}
