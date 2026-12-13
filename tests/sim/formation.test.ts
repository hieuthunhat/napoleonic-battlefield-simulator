import { describe, expect, it } from 'vitest';
import {
  CAV_SPACING,
  GUN_SPACING,
  INF_SPACING,
  frontage,
  gunPositions,
  slotLayout,
} from '../../src/sim/formation';
import { hash2 } from '../../src/sim/hash';

const xs = (s: [number, number][]) => s.map((p) => p[0]);
const ys = (s: [number, number][]) => s.map((p) => p[1]);
const span = (v: number[]) => Math.max(...v) - Math.min(...v);

describe('hash2', () => {
  it('is deterministic and in [0,1)', () => {
    expect(hash2(3, 71)).toBe(hash2(3, 71));
    for (let i = 0; i < 100; i++) {
      const h = hash2(i, 11);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
    }
  });
});

describe('slotLayout', () => {
  it('n=0 gives []', () => {
    expect(slotLayout('infantry', 'line', 0)).toEqual([]);
    expect(frontage('infantry', 'line', 0)).toBe(0);
  });

  it('line: 2 ranks, 40 figures span 19 x 7.5 m, y 0 and 7.5', () => {
    const s = slotLayout('infantry', 'line', 40);
    expect(s).toHaveLength(40);
    expect(span(xs(s))).toBeCloseTo(19 * INF_SPACING);
    expect([...new Set(ys(s))].sort((a, b) => a - b)).toEqual([0, INF_SPACING]);
  });

  it('column: at most 8 files wide', () => {
    const s = slotLayout('infantry', 'column', 40);
    expect(new Set(xs(s)).size).toBeLessThanOrEqual(8);
    expect(new Set(xs(slotLayout('cavalry', 'column', 40))).size).toBeLessThanOrEqual(6);
  });

  it('square: slots on perimeter of a square centred on 0,0', () => {
    const s = slotLayout('infantry', 'square', 40);
    expect(s).toHaveLength(40);
    const h = Math.max(...s.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
    for (const [x, y] of s) expect(Math.max(Math.abs(x), Math.abs(y))).toBeCloseTo(h);
    expect(Math.min(...xs(s))).toBeCloseTo(-h);
    expect(Math.max(...xs(s))).toBeCloseTo(h);
    expect(Math.min(...ys(s))).toBeCloseTo(-h);
    expect(Math.max(...ys(s))).toBeCloseTo(h);
  });

  it('open-order: deterministic, width >= n x 5.5 m', () => {
    const a = slotLayout('infantry', 'open-order', 40);
    expect(slotLayout('infantry', 'open-order', 40)).toEqual(a);
    expect(span(xs(a))).toBeGreaterThanOrEqual(40 * 5.5);
    const b = slotLayout('infantry', 'open-order', 10);
    expect(span(xs(b))).toBeGreaterThanOrEqual(10 * 5.5);
  });

  it('garrison: all slots within a 40 x 35 m box', () => {
    for (const [x, y] of slotLayout('infantry', 'garrison', 200)) {
      expect(Math.abs(x)).toBeLessThanOrEqual(20);
      expect(Math.abs(y)).toBeLessThanOrEqual(17.5);
    }
  });

  it('battery: guns x 20 m frontage, crew 2 per gun behind', () => {
    const g = gunPositions(4);
    expect(g).toEqual([
      [-30, 0],
      [-10, 0],
      [10, 0],
      [30, 0],
    ]);
    const s = slotLayout('artillery', 'battery', 8, 4);
    expect(s).toHaveLength(8);
    for (const [, y] of s) expect(y).toBeGreaterThan(0);
    for (const [gx] of g) {
      expect(s.filter(([x]) => Math.abs(x - gx) < GUN_SPACING / 2)).toHaveLength(2);
    }
    expect(frontage('artillery', 'battery', 8)).toBe(4 * GUN_SPACING);
  });

  it('artillery ignores the formation argument; missing guns -> ceil(n/2)', () => {
    expect(slotLayout('artillery', 'line', 8, 4)).toEqual(slotLayout('artillery', 'battery', 8, 4));
    expect(slotLayout('artillery', 'line', 7)).toEqual(slotLayout('artillery', 'battery', 7, 4));
  });

  it('cavalry line uses 12.5 m spacing', () => {
    const s = slotLayout('cavalry', 'line', 20);
    expect(span(xs(s))).toBeCloseTo(9 * CAV_SPACING);
    expect(frontage('cavalry', 'line', 20)).toBeCloseTo(10 * CAV_SPACING);
  });

  it('frontage includes one spacing; single figure nonzero', () => {
    expect(frontage('infantry', 'line', 40)).toBeCloseTo(20 * INF_SPACING);
    expect(frontage('infantry', 'line', 1)).toBeGreaterThan(0);
  });

  it('every formation works for every arm without throwing', () => {
    for (const arm of ['infantry', 'cavalry', 'artillery'] as const)
      for (const f of ['line', 'column', 'square', 'open-order', 'garrison', 'battery'] as const)
        expect(slotLayout(arm, f, 13)).toHaveLength(13);
  });
});
