import { describe, expect, it } from 'vitest';
import type { OobNode } from '../../src/data/schema';
import { aggregateBlock, aggregateBlocks, blockGroups, cameraLodAlphas, CLUSTER_GAP_M, clusterLeaves, lodAlphas } from '../../src/render/blockModel';
import type { UnitSnapshot } from '../../src/sim/snapshot';

const node = (id: string, men: number, children?: OobNode[], arm: OobNode['arm'] = 'infantry'): OobNode => ({
  id, name: id.toUpperCase(), nation: 'France', side: 'fr', arm, uniform: 'fr-line', men, sourceRefs: ['s1'], children,
});

// army(0) › corps(1) › division(2) › brigade(3) › battalion(4); plus a battery leaf at depth 3
const oob: OobNode[] = [
  node('army', 3000, [
    node('corps', 3000, [
      node('div', 3000, [
        node('bde1', 1200, [node('bn1', 600), node('bn2', 600)]),
        node('bde2', 1500, [node('bn3', 1500)]),
        node('bty', 150, undefined, 'artillery'),
      ]),
    ]),
  ]),
  // shallow tree: army › brigade (leaf)
  { ...node('army2', 800, [node('lonely', 800)]), side: 'al' },
];

const snap = (id: string, x: number, y: number, men: number, state: UnitSnapshot['state'] = 'holding', moving = false): UnitSnapshot => ({
  id, pos: [x, y], facing: 0, formation: 'line', state, stateSince: 0, men, morale: 80, meleeWith: [], note: null,
  confidence: 'estimated', sourceRefs: ['s1'], moving, heading: Math.PI / 2,
});

describe('blockGroups', () => {
  it('brigade = depth-3 ancestor of battalions, else the leaf; division = depth-2 ancestor', () => {
    const g = blockGroups(oob);
    expect(g.brigades.get('bde1')).toEqual(['bn1', 'bn2']);
    expect(g.brigades.get('bde2')).toEqual(['bn3']);
    expect(g.brigades.get('bty')).toEqual(['bty']);
    expect(g.divisions.get('div')).toEqual(['bn1', 'bn2', 'bn3', 'bty']);
    expect(g.divisions.has('corps')).toBe(false);
  });

  it('shallow tree: the deepest non-leaf ancestor of the brigade is the division', () => {
    const g = blockGroups(oob);
    expect(g.brigades.get('lonely')).toEqual(['lonely']);
    expect(g.divisions.get('army2')).toEqual(['lonely']);
  });
});

describe('aggregateBlock (R10)', () => {
  const g = blockGroups(oob);

  it('division: men-weighted centroid, summed men, dominant state from descendants', () => {
    const snaps = new Map([
      ['bn1', snap('bn1', 100, 100, 600, 'engaged')],
      ['bn2', snap('bn2', 200, 100, 600, 'engaged')],
      ['bn3', snap('bn3', 400, 400, 1000, 'wavering')],
    ]);
    const b = aggregateBlock('div', g.divisions.get('div')!, snaps, g.nodes)!;
    expect(b.men).toBe(2200);
    expect(b.centroid[0]).toBeCloseTo((100 * 600 + 200 * 600 + 400 * 1000) / 2200);
    expect(b.centroid[1]).toBeCloseTo((100 * 1200 + 400 * 1000) / 2200);
    expect(b.state).toBe('engaged'); // 1200 men engaged vs 1000 wavering
    expect(b.side).toBe('fr');
    expect(b.name).toBe('DIV');
  });

  it('box encloses every member (facing north: u = x, v = -y)', () => {
    const snaps = new Map([
      ['bn1', snap('bn1', 100, 100, 600)],
      ['bn3', snap('bn3', 400, 300, 1000)],
    ]);
    const b = aggregateBlock('div', g.divisions.get('div')!, snaps, g.nodes)!;
    expect(b.cx - b.w / 2).toBeLessThan(100);
    expect(b.cx + b.w / 2).toBeGreaterThan(400);
    expect(b.cy - b.d / 2).toBeLessThan(100);
    expect(b.cy + b.d / 2).toBeGreaterThan(300);
    expect(b.facing).toBeCloseTo(0);
  });

  it('moving when the men-weighted majority moves; heading from movers', () => {
    const snaps = new Map([
      ['bn1', snap('bn1', 100, 100, 600, 'marching', true)],
      ['bn2', snap('bn2', 120, 100, 600, 'marching', true)],
      ['bn3', snap('bn3', 400, 400, 500)],
    ]);
    const b = aggregateBlock('div', g.divisions.get('div')!, snaps, g.nodes)!;
    expect(b.moving).toBe(true);
    expect(b.heading).toBeCloseTo(Math.PI / 2);
  });

  it('absent when no descendant has a snapshot', () => {
    expect(aggregateBlock('div', g.divisions.get('div')!, new Map(), g.nodes)).toBeNull();
  });

  it('zero men everywhere: plain mean centroid', () => {
    const snaps = new Map([
      ['bn1', snap('bn1', 0, 0, 0)],
      ['bn2', snap('bn2', 10, 20, 0)],
    ]);
    const b = aggregateBlock('bde1', g.brigades.get('bde1')!, snaps, g.nodes)!;
    expect(b.centroid).toEqual([5, 10]);
  });
});

describe('clusterLeaves / aggregateBlocks (no giant blocks)', () => {
  const g = blockGroups(oob);
  const div = g.divisions.get('div')!; // bn1, bn2, bn3, bty
  // a single battalion-figure footprint, so the gap is ~ centre distance (radius ~ a few metres)
  const tiny = (id: string, x: number, y: number, men = 25) => snap(id, x, y, men);

  it('the link distance is ~250 m between footprints', () => {
    expect(CLUSTER_GAP_M).toBe(250);
    const near = new Map([['bn1', tiny('bn1', 0, 0)], ['bn2', tiny('bn2', 250, 0)]]);
    expect(clusterLeaves(div, near, g.nodes)).toEqual([['bn1', 'bn2']]);
    const far = new Map([['bn1', tiny('bn1', 0, 0)], ['bn2', tiny('bn2', 275, 0)]]);
    expect(clusterLeaves(div, far, g.nodes)).toEqual([['bn1'], ['bn2']]);
  });

  it('single-link: a chain of close members is one cluster; a detached member is its own', () => {
    const snaps = new Map([
      ['bty', tiny('bty', 3500, 0)],
      ['bn3', tiny('bn3', 400, 0)],
      ['bn1', tiny('bn1', 0, 0)],
      ['bn2', tiny('bn2', 200, 0)],
    ]);
    // order follows the OOB (leafIds), not the snapshot map
    expect(clusterLeaves(div, snaps, g.nodes)).toEqual([['bn1', 'bn2', 'bn3'], ['bty']]);
  });

  it('wide lines side by side stay one block (gap measured between footprints, not centres)', () => {
    // 1500 men in line = 30 files x 7.5 m = ~225 m frontage each; centres 400 m apart, gap ~175 m
    const snaps = new Map([['bn1', snap('bn1', 0, 0, 1500)], ['bn3', snap('bn3', 400, 0, 1500)]]);
    expect(clusterLeaves(div, snaps, g.nodes)).toEqual([['bn1', 'bn3']]);
  });

  it('one block per cluster, each enclosing only its members; the label goes on the largest', () => {
    const snaps = new Map([
      ['bn1', snap('bn1', 0, 0, 600)],
      ['bn2', snap('bn2', 100, 0, 600)],
      ['bty', snap('bty', 3000, 0, 150)],
    ]);
    const bs = aggregateBlocks('div', div, snaps, g.nodes);
    expect(bs).toHaveLength(2);
    expect(bs.map((b) => b.men)).toEqual([1200, 150]);
    expect(bs.map((b) => b.primary)).toEqual([true, false]);
    for (const b of bs) expect(b.w).toBeLessThan(400); // not one 3 km slab
    expect(bs.every((b) => b.id === 'div' && b.name === 'DIV')).toBe(true);
    const one = aggregateBlock('div', div, snaps, g.nodes)!;
    expect(one.w).toBeGreaterThan(3000); // the old single box, still used for framing
  });

  it('is deterministic and empty without snapshots', () => {
    const snaps = new Map([['bn2', snap('bn2', 900, 0, 600)], ['bn1', snap('bn1', 0, 0, 600)]]);
    const a = aggregateBlocks('div', div, snaps, g.nodes);
    const b = aggregateBlocks('div', div, new Map([...snaps].reverse()), g.nodes);
    expect(a).toEqual(b);
    expect(a.map((x) => x.primary)).toEqual([true, false]); // equal men: the first wins
    expect(aggregateBlocks('div', div, new Map(), g.nodes)).toEqual([]);
  });
});

describe('lodAlphas', () => {
  it('is pure near/mid/far outside the bands and cross-fades inside them', () => {
    expect(lodAlphas(2)).toEqual({ near: 1, mid: 0, far: 0 });
    expect(lodAlphas(8)).toEqual({ near: 0, mid: 1, far: 0 });
    expect(lodAlphas(20)).toEqual({ near: 0, mid: 0, far: 1 });
    const a = lodAlphas(4);
    expect(a.near).toBeCloseTo(0.5);
    expect(a.mid).toBeCloseTo(0.5);
    const b = lodAlphas(12);
    expect(b.mid).toBeCloseTo(0.5);
    expect(b.far).toBeCloseTo(0.5);
    for (const m of [3.7, 4.3, 11, 13]) {
      const c = lodAlphas(m);
      expect(c.near + c.mid + c.far).toBeCloseTo(1);
    }
  });

  it('R36: the far band follows the fit scale; the whole Waterloo view is pure division blocks', () => {
    expect(cameraLodAlphas({ metresPerPixel: 7.54, fitMpp: 7.54 })).toEqual({ near: 0, mid: 0, far: 1 });
    const mid = cameraLodAlphas({ metresPerPixel: 5, fitMpp: 7.54 });
    expect(mid.mid).toBe(1);
    expect(cameraLodAlphas({ metresPerPixel: 2, fitMpp: 7.54 }).near).toBe(1);
    const fade = lodAlphas(6, 6);
    expect(fade.mid).toBeCloseTo(0.5);
    expect(fade.far).toBeCloseTo(0.5);
    // large map: still 12
    expect(cameraLodAlphas({ metresPerPixel: 8, fitMpp: 40 })).toEqual({ near: 0, mid: 1, far: 0 });
  });
});
