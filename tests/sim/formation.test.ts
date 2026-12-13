import { describe, expect, it } from 'vitest';
import {
  CAV_SPACING,
  GUN_SPACING,
  INF_SPACING,
  frontage,
  gunPositions,
  slotLayout,
  SUB_SQUARE_MIN_FIGURES,
  subSquareCount,
  subSquareOf,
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
    const s = slotLayout('infantry', 'square', 24);
    expect(s).toHaveLength(24);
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

describe('square: battalion sub-squares (R30)', () => {
  /** the pre-R30 single perimeter square's side */
  const oldSide = (n: number) => Math.max(15, Math.ceil(n / 4) * INF_SPACING);
  const groups = (n: number) => {
    const s = slotLayout('infantry', 'square', n);
    const out = new Map<number, [number, number][]>();
    s.forEach((p, i) => {
      const g = subSquareOf('square', n, i);
      if (!out.has(g)) out.set(g, []);
      out.get(g)!.push(p);
    });
    return out;
  };

  it('small squares (Maitland-size) keep the single perimeter layout', () => {
    for (const n of [8, 20, 28, 30, SUB_SQUARE_MIN_FIGURES - 1]) {
      expect(subSquareCount('square', n)).toBe(1);
      expect(subSquareOf('square', n, 0)).toBe(-1);
      const s = slotLayout('infantry', 'square', n);
      expect(span(xs(s))).toBeCloseTo(oldSide(n));
      expect(span(ys(s))).toBeCloseTo(oldSide(n));
    }
  });

  it('k = max(3, round(n x 25 / 600)) sub-squares above the threshold; none for other formations', () => {
    expect(subSquareCount('square', SUB_SQUARE_MIN_FIGURES)).toBe(3);
    expect(subSquareCount('square', 68)).toBe(3);
    expect(subSquareCount('square', 96)).toBe(4);
    expect(subSquareCount('square', 105)).toBe(4);
    expect(subSquareCount('square', 200)).toBe(8);
    expect(subSquareCount('line', 200)).toBe(0);
    expect(groups(96).size).toBe(4);
  });

  it('each sub-square is a perimeter square about 45 m a side for a 600-man battalion', () => {
    for (const pts of groups(96).values()) {
      expect(pts).toHaveLength(24);
      expect(span(xs(pts))).toBeCloseTo(45);
      expect(span(ys(pts))).toBeCloseTo(45);
    }
  });

  it('no two slots coincide and sub-squares do not overlap (interval >= 0.5 side)', () => {
    for (const n of [33, 47, 58, 68, 80, 96, 105, 160, 240]) {
      const s = slotLayout('infantry', 'square', n);
      expect(new Set(s.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`)).size).toBe(n);
      const bb = [...groups(n).values()].map((p) => [Math.min(...xs(p)), Math.min(...ys(p)), Math.max(...xs(p)), Math.max(...ys(p))]);
      const side = bb[0]![2]! - bb[0]![0]!;
      for (let i = 0; i < bb.length; i++)
        for (let j = i + 1; j < bb.length; j++) {
          const [a, b] = [bb[i]!, bb[j]!];
          const gap = Math.max(b[0]! - a[2]!, a[0]! - b[2]!, b[1]! - a[3]!, a[1]! - b[3]!);
          expect(gap).toBeGreaterThanOrEqual(side * 0.5);
        }
    }
  });

  it('footprint (frontage and depth) is no larger than the old single square', () => {
    for (let n = SUB_SQUARE_MIN_FIGURES; n <= 400; n++) {
      const s = slotLayout('infantry', 'square', n);
      expect(s).toHaveLength(n);
      expect(span(xs(s))).toBeLessThanOrEqual(oldSide(n) + 1e-9);
      expect(span(ys(s))).toBeLessThanOrEqual(oldSide(n) + 1e-9);
      expect(frontage('infantry', 'square', n)).toBeLessThanOrEqual(oldSide(n) + INF_SPACING + 1e-9);
    }
  });
});
