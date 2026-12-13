import { describe, expect, it } from 'vitest';
import type { OobNode } from '../../src/data/schema';
import { leafDescendants, meleeEnemy } from '../../src/sim/melee';
import type { UnitSnapshot } from '../../src/sim/snapshot';

const n = (id: string, children?: OobNode[]) => ({ id, children }) as unknown as OobNode;
const s = (id: string, x: number) => ({ id, pos: [x, 0] }) as unknown as UnitSnapshot;

describe('meleeEnemy', () => {
  const leafOf = leafDescendants([n('army', [n('div', [n('a'), n('b')]), n('c')])]);
  it('maps every unit to its leaves in OOB order', () => {
    expect(leafOf.get('army')).toEqual(['a', 'b', 'c']);
    expect(leafOf.get('a')).toEqual(['a']);
  });
  it('own snapshot first, then the first leaf with one, in meleeWith order', () => {
    const snaps = new Map([['b', s('b', 2)], ['c', s('c', 3)]]);
    expect(meleeEnemy(['div'], leafOf, (id) => snaps.get(id))?.id).toBe('b');
    expect(meleeEnemy(['c', 'div'], leafOf, (id) => snaps.get(id))?.id).toBe('c');
    expect(meleeEnemy(['a'], leafOf, (id) => snaps.get(id))).toBeUndefined();
    expect(meleeEnemy(['ghost'], leafOf, (id) => snaps.get(id))).toBeUndefined();
  });
});
