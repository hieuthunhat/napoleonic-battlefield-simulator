import type { OobNode } from '../data/schema';
import type { UnitSnapshot } from './snapshot';

/** unit id -> its leaf descendants in OOB pre-order (itself for a leaf). */
export function leafDescendants(oob: readonly OobNode[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const walk = (n: OobNode): string[] => {
    const leaves = n.children?.length ? n.children.flatMap(walk) : [n.id];
    out.set(n.id, leaves);
    return leaves;
  };
  oob.forEach(walk);
  return out;
}

/**
 * The snapshot a melee figure closes on: the first `meleeWith` opponent with a snapshot, where an
 * opponent without one of its own (an untracked parent, R10) stands in by its first leaf that has one.
 * Shared by the renderer (Scene) and the body positions (Casualties) so both agree.
 */
export function meleeEnemy(
  meleeWith: readonly string[],
  leafOf: ReadonlyMap<string, readonly string[]>,
  get: (id: string) => UnitSnapshot | undefined,
): UnitSnapshot | undefined {
  for (const other of meleeWith) {
    const s = get(other);
    if (s) return s;
    for (const l of leafOf.get(other) ?? []) {
      const ls = l === other ? undefined : get(l);
      if (ls) return ls;
    }
  }
  return undefined;
}
