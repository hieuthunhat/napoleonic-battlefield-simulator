import { describe, expect, it } from 'vitest';
import type { Arm, OobNode } from '../../src/data/schema';
import { CANISTER_RANGE, deathCause, GUN_RANGE, MUSKET_RANGE, SHELL_P } from '../../src/sim/deathCause';
import type { UnitSnapshot } from '../../src/sim/snapshot';

const node = (id: string, side: string, arm: Arm): OobNode =>
  ({ id, name: id, nation: 'X', side, arm, uniform: 'u', men: 500, sourceRefs: [] }) as OobNode;
const snap = (id: string, x: number, state: UnitSnapshot['state'], meleeWith: string[] = []): UnitSnapshot =>
  ({
    id, pos: [x, 0], facing: 0, formation: 'line', state, stateSince: 0, men: 500, morale: 80,
    meleeWith, note: null, confidence: 'documented', sourceRefs: [], moving: false, heading: 0,
  }) as UnitSnapshot;

function world(units: { id: string; side: string; arm: Arm; x: number; state: UnitSnapshot['state']; melee?: string[] }[]) {
  const snaps = new Map(units.map((u) => [u.id, snap(u.id, u.x, u.state, u.melee)]));
  const nodes = new Map(units.map((u) => [u.id, node(u.id, u.side, u.arm)]));
  const leafOf = new Map(units.map((u) => [u.id, [u.id]]));
  return { snaps, nodes, leafOf };
}
const victim = { id: 'v', side: 'fr', arm: 'infantry' as Arm, x: 0, state: 'engaged' as const };

describe('deathCause', () => {
  it('constants', () => {
    expect([MUSKET_RANGE, GUN_RANGE, CANISTER_RANGE, SHELL_P]).toEqual([250, 1500, 350, 0.2]);
  });
  it('melee with cavalry -> sabre, with infantry -> bayonet', () => {
    let w = world([{ ...victim, state: 'melee', melee: ['e'] }, { id: 'e', side: 'al', arm: 'cavalry', x: 10, state: 'melee' }]);
    let r = deathCause(w.snaps.get('v')!, 3, w.snaps, w.nodes, w.leafOf);
    expect(r.cause).toBe('sabre');
    expect(r.from?.id).toBe('e');
    w = world([{ ...victim, state: 'melee', melee: ['e'] }, { id: 'e', side: 'al', arm: 'infantry', x: 10, state: 'melee' }]);
    r = deathCause(w.snaps.get('v')!, 3, w.snaps, w.nodes, w.leafOf);
    expect(r.cause).toBe('bayonet');
    expect(r.from?.id).toBe('e');
  });
  it('lone engaged enemy infantry at 200 m -> musket from it', () => {
    const w = world([victim, { id: 'e', side: 'al', arm: 'infantry', x: 200, state: 'engaged' }]);
    const r = deathCause(w.snaps.get('v')!, 1, w.snaps, w.nodes, w.leafOf);
    expect(r.cause).toBe('musket');
    expect(r.from).toEqual({ id: 'e', pos: [200, 0] });
  });
  it('battery at 300 m -> canister; at 1000 m roundshot/shell with ~20% shell', () => {
    let w = world([victim, { id: 'g', side: 'al', arm: 'artillery', x: 300, state: 'engaged' }]);
    const c = deathCause(w.snaps.get('v')!, 1, w.snaps, w.nodes, w.leafOf);
    expect(c.cause).toBe('canister');
    expect(c.from?.id).toBe('g');
    w = world([victim, { id: 'g', side: 'al', arm: 'artillery', x: 1000, state: 'engaged' }]);
    let shell = 0;
    for (let i = 0; i < 1000; i++) {
      const r = deathCause(w.snaps.get('v')!, i, w.snaps, w.nodes, w.leafOf);
      expect(['roundshot', 'shell']).toContain(r.cause);
      expect(r.from?.id).toBe('g');
      if (r.cause === 'shell') shell++;
    }
    expect(shell / 1000).toBeGreaterThan(0.15);
    expect(shell / 1000).toBeLessThan(0.25);
  });
  it('ignores same-side units and non-engaged batteries; out of range gives musket without from', () => {
    let w = world([victim, { id: 'f', side: 'fr', arm: 'infantry', x: 100, state: 'engaged' }, { id: 'g', side: 'fr', arm: 'artillery', x: 300, state: 'engaged' }]);
    expect(deathCause(w.snaps.get('v')!, 1, w.snaps, w.nodes, w.leafOf)).toEqual({ cause: 'musket' });
    w = world([victim, { id: 'g', side: 'al', arm: 'artillery', x: 300, state: 'holding' }]);
    expect(deathCause(w.snaps.get('v')!, 1, w.snaps, w.nodes, w.leafOf)).toEqual({ cause: 'musket' });
    w = world([victim, { id: 'e', side: 'al', arm: 'infantry', x: 400, state: 'engaged' }, { id: 'g', side: 'al', arm: 'artillery', x: 1600, state: 'engaged' }]);
    expect(deathCause(w.snaps.get('v')!, 1, w.snaps, w.nodes, w.leafOf)).toEqual({ cause: 'musket' });
  });
  it('artillery death with no enemy battery falls back to musket and never throws', () => {
    const w = world([victim]);
    for (let i = 0; i < 50; i++) expect(deathCause(w.snaps.get('v')!, i, w.snaps, w.nodes, w.leafOf).cause).toBe('musket');
    // battery snapshot present but its OOB node missing
    const s = new Map(w.snaps).set('g', snap('g', 300, 'engaged'));
    expect(() => deathCause(w.snaps.get('v')!, 1, s, w.nodes, w.leafOf)).not.toThrow();
    expect(deathCause(w.snaps.get('v')!, 1, s, w.nodes, w.leafOf).cause).toBe('musket');
  });
  it('is pure', () => {
    const w = world([victim, { id: 'e', side: 'al', arm: 'infantry', x: 100, state: 'engaged' }, { id: 'g', side: 'al', arm: 'artillery', x: 800, state: 'engaged' }]);
    for (let i = 0; i < 30; i++) {
      const a = deathCause(w.snaps.get('v')!, i, w.snaps, w.nodes, w.leafOf);
      expect(deathCause(w.snaps.get('v')!, i, w.snaps, w.nodes, w.leafOf)).toEqual(a);
    }
  });
});
