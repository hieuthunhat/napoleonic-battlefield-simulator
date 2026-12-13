export type Lod = 'far' | 'mid' | 'near';

/** Figures below this scale (m/px); fixed. */
export const NEAR_MPP = 4;
/** Absolute upper bound of the mid/far threshold (m/px). */
export const FAR_MPP_MAX = 12;
/** The far threshold never comes closer than this to the near one, so the brigade tier always exists. */
const FAR_MIN = NEAR_MPP * 1.5;
/** Fit zoom sits this factor above the far threshold: beyond its hysteresis band (+10%), so pure far. */
const FIT_OVER_FAR = 1.25;
const H = 0.1;

/**
 * Ruling R36: the mid/far threshold follows the battle's whole-map fit scale, so the fit view shows the
 * division tier (spec §5.2): fit / 1.25, clamped to [6, 12] m/px. A small map whose fit scale is below
 * the band never reaches the far tier.
 */
export function farThreshold(fitMpp?: number): number {
  if (fitMpp === undefined || !Number.isFinite(fitMpp)) return FAR_MPP_MAX;
  return Math.min(FAR_MPP_MAX, Math.max(FAR_MIN, fitMpp / FIT_OVER_FAR));
}

const plain = (mpp: number, far: number): Lod => (mpp > far ? 'far' : mpp >= NEAR_MPP ? 'mid' : 'near');

/**
 * Level of detail for a camera scale (m/px). `prev` adds a 10% hysteresis band at each threshold.
 * `far`: the mid/far threshold (see farThreshold); default the absolute 12 m/px.
 */
export function lodFor(mpp: number, prev?: Lod, far = FAR_MPP_MAX): Lod {
  if (!prev) return plain(mpp, far);
  if (prev === 'near') return mpp > NEAR_MPP * (1 + H) ? plain(mpp, far) : 'near';
  if (prev === 'far') return mpp < far * (1 - H) ? plain(mpp, far) : 'far';
  // mid
  if (mpp < NEAR_MPP * (1 - H)) return 'near';
  if (mpp > far * (1 + H)) return 'far';
  return 'mid';
}
