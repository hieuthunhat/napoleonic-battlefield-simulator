import type { OobNode } from '../data/schema';
import { flattenOob, type FlatOobEntry } from '../data/validate';
import type { UnitSnapshot } from '../sim/snapshot';
import { aggregateBlock, aggregateBlocks, blockGroups, type Block } from './blockModel';
import type { Camera } from './camera';

/** Max screen distance for a click to pick a unit. */
export const PICK_PX = 24;

/**
 * Unit geometry for selection: each unit's box is aggregated from its leaf descendants' snapshots
 * (a leaf is its own single member), so untracked parents (ruling R10) still have a position.
 */
export class UnitIndex {
  readonly nodes: Map<string, FlatOobEntry>;
  readonly leaves: string[];
  readonly leafOf = new Map<string, string[]>();
  readonly brigades: string[];
  readonly divisions: string[];

  constructor(oob: OobNode[]) {
    this.nodes = flattenOob(oob);
    const collect = (n: OobNode): string[] => (n.children?.length ? n.children.flatMap(collect) : [n.id]);
    for (const [id, e] of this.nodes) this.leafOf.set(id, collect(e.node));
    this.leaves = [...this.nodes].filter(([, e]) => !e.node.children?.length).map(([id]) => id);
    const g = blockGroups(oob);
    this.brigades = [...g.brigades.keys()];
    this.divisions = [...g.divisions.keys()];
  }

  /** One box enclosing every member on the field (framing, trails). */
  box(id: string, snaps: ReadonlyMap<string, UnitSnapshot>): Block | null {
    return aggregateBlock(id, this.leafOf.get(id) ?? [id], snaps, this.nodes);
  }

  /** One box per spatial cluster of members, as the block layer draws them; `primary` = most men. */
  boxes(id: string, snaps: ReadonlyMap<string, UnitSnapshot>): (Block & { primary: boolean })[] {
    return aggregateBlocks(id, this.leafOf.get(id) ?? [id], snaps, this.nodes);
  }
}

/** Distance in metres from (x, y) to an oriented box (0 inside). */
export function distToBox(b: Pick<Block, 'cx' | 'cy' | 'w' | 'd' | 'facing'>, x: number, y: number): number {
  const dx = x - b.cx, dy = y - b.cy;
  // along the front (right vector) and along the facing (forward vector)
  const u = dx * Math.cos(b.facing) + dy * Math.sin(b.facing);
  const v = dx * Math.sin(b.facing) - dy * Math.cos(b.facing);
  const ou = Math.max(0, Math.abs(u) - b.w / 2), ov = Math.max(0, Math.abs(v) - b.d / 2);
  return Math.hypot(ou, ov);
}

/** Nearest of `ids` whose box is within `maxPx` screen pixels of (sx, sy); null if none. */
export function nearestUnit(
  index: UnitIndex,
  ids: readonly string[],
  snaps: ReadonlyMap<string, UnitSnapshot>,
  cam: Camera,
  sx: number,
  sy: number,
  maxPx = PICK_PX,
): string | null {
  const [wx, wy] = cam.screenToWorld(sx, sy);
  const limit = maxPx * cam.metresPerPixel;
  let best: string | null = null, bestScore = Infinity;
  for (const id of ids) {
    // the drawn blocks: one per spatial cluster, so a click in the gap between two clusters misses
    for (const b of index.boxes(id, snaps)) {
      const d = distToBox(b, wx, wy);
      if (d > limit) continue;
      // Ties (e.g. the point is inside several boxes) go to the closer centre.
      const score = d + 1e-3 * Math.hypot(wx - b.cx, wy - b.cy);
      if (score < bestScore) { bestScore = score; best = id; }
    }
  }
  return best;
}

/**
 * Click picking (ruling R22): the nearest unit within PICK_PX, trying the tier that is drawn first.
 * While figures are visible that is leaves, then brigade and division blocks; when zoomed out to
 * blocks, the dominant block tier comes first so a click on a block selects that block's unit.
 */
export function pickUnit(
  index: UnitIndex,
  snaps: ReadonlyMap<string, UnitSnapshot>,
  cam: Camera,
  sx: number,
  sy: number,
  alphas: { near: number; mid: number; far: number },
): string | null {
  const tiers =
    alphas.near > 0
      ? [index.leaves, index.brigades, index.divisions]
      : alphas.mid >= alphas.far
        ? [index.brigades, index.divisions, index.leaves]
        : [index.divisions, index.brigades, index.leaves];
  for (const ids of tiers) {
    const id = nearestUnit(index, ids, snaps, cam, sx, sy);
    if (id) return id;
  }
  return null;
}
