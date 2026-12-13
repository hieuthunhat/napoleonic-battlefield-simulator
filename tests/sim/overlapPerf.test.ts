import { describe, expect, it } from 'vitest';
import type { Figure } from '../../src/sim/figures';
import { meleeKey, obstacleGrid, resolveOverlap, type Obstacles, type UnitInfo } from '../../src/sim/overlap';

/** Deterministic crowded scene: 60 units, two sides, mixed arms/facings, split squares, melee pairs. */
function crowdedScene() {
  let s = 12345;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const figs: Figure[] = [];
  const units = new Map<string, UnitInfo>();
  const arms = ['infantry', 'cavalry', 'artillery'] as const;
  for (let u = 0; u < 60; u++) {
    const id = `u${u}`;
    const facing = rnd() * Math.PI * 2;
    units.set(id, { side: u % 2 ? 'A' : 'B', arm: arms[u % 3], facing });
    const cx = rnd() * 600, cy = rnd() * 400, n = 10 + Math.floor(rnd() * 40);
    for (let i = 0; i < n; i++) {
      const f: Figure = { unitId: id, idx: i, x: cx + (i % 8) * 7.5 + rnd() * 3, y: cy + Math.floor(i / 8) * 7.5, pose: 'stand', frame: 0 };
      if (u % 7 === 0) f.sub = i % 3;
      figs.push(f);
    }
  }
  const obstacles: Obstacles = {
    rects: [[100, 100, 160, 140], [400, 250, 420, 300]],
    polys: [[[300, 50], [360, 60], [340, 120], [290, 100]]],
  };
  const melee = new Set([meleeKey('u1', 'u2'), meleeKey('u5', 'u10')]);
  return { figs, units, obstacles, melee };
}

const fingerprint = (out: Figure[]): string => {
  let a = 0, b = 0;
  out.forEach((f, i) => {
    a += f.x * (1 + (i % 13));
    b += f.y * (1 + (i % 7));
  });
  return `${out.length}:${a.toFixed(6)}:${b.toFixed(6)}`;
};

describe('resolveOverlap performance changes (Task 18)', () => {
  it('per-unit candidate boxes give the same output as the per-figure grid lookup they replaced', () => {
    const { figs, units, obstacles, melee } = crowdedScene();
    const out = resolveOverlap(figs, units, obstacles, melee);
    // Fingerprint of the pre-optimisation implementation (commit 3f94c60) on this scene; 547 figures move.
    expect(fingerprint(out)).toBe('1770:4239085.848139:1523115.565838');
    expect(out.filter((f, i) => f.x !== figs[i]!.x || f.y !== figs[i]!.y).length).toBe(547);
    // every other field is carried over (the copy is an explicit literal now, not a spread)
    out.forEach((f, i) => expect({ ...f, x: 0, y: 0 }).toEqual({ ...figs[i]!, x: 0, y: 0 }));
  });

  it('builds the static obstacle grid once per Obstacles object', () => {
    const obstacles: Obstacles = { rects: [[0, 0, 10, 10]], polys: [] };
    const g = obstacleGrid(obstacles);
    expect(obstacleGrid(obstacles)).toBe(g);
    expect(obstacleGrid({ rects: [[0, 0, 10, 10]], polys: [] })).not.toBe(g);
    const f: Figure = { unitId: 'a', idx: 0, x: 4, y: 5, pose: 'stand', frame: 0 };
    const units = new Map<string, UnitInfo>([['a', { side: 'A', arm: 'infantry', facing: 0 }]]);
    for (let k = 0; k < 2; k++) {
      const [o] = resolveOverlap([f], units, obstacles, new Set());
      expect(o!.x).toBeCloseTo(-0.5, 9); // pushed out through the nearest (west) edge, both times
    }
  });
});
