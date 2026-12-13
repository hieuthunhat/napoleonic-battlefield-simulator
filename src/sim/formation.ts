import type { Arm, Formation } from '../data/schema';
import { hash2 } from './hash';

export const INF_SPACING = 7.5;
export const CAV_SPACING = 12.5;
export const GUN_SPACING = 20;

type Slot = [number, number];

const spacingOf = (arm: Arm): number =>
  arm === 'cavalry' ? CAV_SPACING : arm === 'artillery' ? GUN_SPACING : INF_SPACING;

const defaultGuns = (n: number): number => Math.max(1, Math.ceil(n / 2));

/** Gun positions along the front, centred on x=0, y=0. */
export function gunPositions(guns: number): Slot[] {
  const out: Slot[] = [];
  for (let g = 0; g < guns; g++) out.push([(g - (guns - 1) / 2) * GUN_SPACING, 0]);
  return out;
}

/**
 * Local figure slots in metres: x along the front (right positive), y = depth behind the front.
 * Artillery always uses the battery layout (crew figures, 2 per gun behind each gun).
 * Any formation is valid for any arm.
 */
export function slotLayout(arm: Arm, formation: Formation, n: number, guns?: number): Slot[] {
  const out: Slot[] = [];
  if (n <= 0) return out;
  const sp = spacingOf(arm);

  if (arm === 'artillery' || formation === 'battery') {
    const g = Math.max(1, guns ?? defaultGuns(n));
    for (let i = 0; i < n; i++) {
      const gi = i % g;
      const r = Math.floor(i / g);
      out.push([(gi - (g - 1) / 2) * GUN_SPACING + (r % 2 ? 5 : -5), 12.5 + Math.floor(r / 2) * 7.5]);
    }
  } else if (formation === 'line') {
    const files = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) out.push([((i % files) - (files - 1) / 2) * sp, Math.floor(i / files) * sp]);
  } else if (formation === 'column') {
    const files = Math.min(arm === 'cavalry' ? 6 : 8, n);
    const ranks = Math.ceil(n / files);
    for (let i = 0; i < n; i++)
      out.push([((i % files) - (files - 1) / 2) * sp, (Math.floor(i / files) - (ranks - 1) / 2) * sp]);
  } else if (formation === 'square') {
    const side = Math.max(15, Math.ceil(n / 4) * sp);
    const h = side / 2;
    for (let i = 0; i < n; i++) {
      const q = (i / n) * 4;
      const e = Math.floor(q);
      const v = (q - e) * side - h;
      out.push(e === 0 ? [v, -h] : e === 1 ? [h, v] : e === 2 ? [-v, h] : [-h, -v]);
    }
  } else if (formation === 'open-order') {
    // Stratified along the front so the width is guaranteed >= n x 5.5 m; jitter on interior figures only.
    const w = Math.max(100, n * 5.5);
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) - 0.5 : 0;
      const interior = i > 0 && i < n - 1;
      const jitter = interior ? (hash2(i, 71) - 0.5) * 0.5 * (w / n) : 0;
      out.push([t * w + jitter, (hash2(i, 73) - 0.5) * 35]);
    }
  } else {
    // garrison
    for (let i = 0; i < n; i++) out.push([(hash2(i, 31) - 0.5) * 40, (hash2(i, 37) - 0.5) * 35]);
  }
  return out;
}

/**
 * Frontage in metres: the x-extent of slotLayout (max x - min x) plus one spacing for the arm,
 * so a single figure has nonzero frontage. 0 for n = 0. Artillery/battery frontage is guns x GUN_SPACING.
 */
export function frontage(arm: Arm, formation: Formation, n: number): number {
  if (n <= 0) return 0;
  if (arm === 'artillery' || formation === 'battery') return defaultGuns(n) * GUN_SPACING;
  const x = slotLayout(arm, formation, n).map((p) => p[0]);
  return Math.max(...x) - Math.min(...x) + spacingOf(arm);
}
