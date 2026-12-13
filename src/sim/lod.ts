export type Lod = 'far' | 'mid' | 'near';

const FAR = 12;
const NEAR = 4;
const H = 0.1;

const plain = (mpp: number): Lod => (mpp > FAR ? 'far' : mpp >= NEAR ? 'mid' : 'near');

/** Level of detail for a camera scale (m/px). `prev` adds a 10% hysteresis band at each threshold. */
export function lodFor(mpp: number, prev?: Lod): Lod {
  if (!prev) return plain(mpp);
  if (prev === 'near') return mpp > NEAR * (1 + H) ? plain(mpp) : 'near';
  if (prev === 'far') return mpp < FAR * (1 - H) ? plain(mpp) : 'far';
  // mid
  if (mpp < NEAR * (1 - H)) return 'near';
  if (mpp > FAR * (1 + H)) return 'far';
  return 'mid';
}
