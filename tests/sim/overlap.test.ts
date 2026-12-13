import { describe, expect, it } from 'vitest';
import type { Figure } from '../../src/sim/figures';
import { meleeKey, resolveOverlap, type Obstacles, type UnitInfo } from '../../src/sim/overlap';

const none: Obstacles = { rects: [], polys: [] };
const fig = (unitId: string, idx: number, x: number, y: number): Figure => ({
  unitId, idx, x, y, pose: 'stand', frame: 0,
});
/** Grid of figures, `n` x `n`, spacing 7.5 m, top-left at (x0, y0). */
const block = (unitId: string, x0: number, y0: number, n: number): Figure[] => {
  const out: Figure[] = [];
  for (let i = 0; i < n * n; i++) out.push(fig(unitId, i, x0 + (i % n) * 7.5, y0 + Math.floor(i / n) * 7.5));
  return out;
};
const info = (side: string, arm: UnitInfo['arm'], facing = 0): UnitInfo => ({ side, arm, facing });
const inBox = (f: Figure, x0: number, y0: number, x1: number, y1: number): boolean =>
  f.x > x0 && f.x < x1 && f.y > y0 && f.y < y1;

describe('resolveOverlap', () => {
  // Square occupies 100..137.5 square; box grown by 5 m => 95..142.5.
  const square = block('sq', 100, 100, 6);
  const units = new Map<string, UnitInfo>([
    ['sq', info('B', 'infantry')],
    ['cav', info('A', 'cavalry', 0)], // facing north: recoils south (+y)
  ]);

  it("cavalry figure inside an enemy square's box is moved outside it, backwards", () => {
    const cav = [fig('cav', 0, 120, 110)];
    const out = resolveOverlap([...square, ...cav], units, none, new Set());
    const c = out.find((f) => f.unitId === 'cav')!;
    expect(inBox(c, 95, 95, 142.5, 142.5)).toBe(false);
    expect(c.x).toBeCloseTo(120, 6);
    expect(c.y).toBeGreaterThanOrEqual(142.5);
  });

  it('does not mutate the input and returns new objects', () => {
    const cav = fig('cav', 0, 120, 110);
    const out = resolveOverlap([cav], new Map(units), none, new Set());
    expect(cav.y).toBe(110);
    expect(out[0]).not.toBe(cav);
  });

  it('infantry square is not pushed by overlapping enemy cavalry', () => {
    const cav = block('cav', 110, 110, 3);
    const out = resolveOverlap([...square, ...cav], units, none, new Set());
    for (const s of square) {
      const o = out.find((f) => f.unitId === 'sq' && f.idx === s.idx)!;
      expect([o.x, o.y]).toEqual([s.x, s.y]);
    }
    for (const c of out.filter((f) => f.unitId === 'cav')) {
      expect(inBox(c, 95, 95, 142.5, 142.5)).toBe(false);
    }
  });

  it('falls back to the nearest edge when the unit facing is degenerate', () => {
    const u = new Map(units);
    u.set('cav', info('A', 'cavalry', Number.NaN));
    const out = resolveOverlap([...square, fig('cav', 0, 98, 120)], u, none, new Set());
    const c = out.find((f) => f.unitId === 'cav')!;
    expect(inBox(c, 95, 95, 142.5, 142.5)).toBe(false);
    expect(c.x).toBeLessThan(95);
  });

  it('boxes are oriented in the unit frame, not world axis-aligned', () => {
    // Diagonal line facing 45 deg (forward = NE, right = SE), 60 m wide along its right axis.
    const k = Math.SQRT1_2;
    const line: Figure[] = [];
    for (let i = 0; i <= 8; i++) line.push(fig('ln', i, 500 + i * 7.5 * k, 500 + i * 7.5 * k));
    const u = new Map<string, UnitInfo>([['ln', info('B', 'infantry', Math.PI / 4)], ['cav', info('A', 'cavalry', 0)]]);
    // (540,500) lies inside the world AABB of the line but ~28 m off the oriented box.
    const outside = fig('cav', 0, 540, 500);
    // (521,521) lies on the line axis, inside the oriented box.
    const inside = fig('cav', 1, 521, 521);
    const out = resolveOverlap([...line, outside, inside], u, none, new Set());
    const o = out.find((f) => f.unitId === 'cav' && f.idx === 0)!;
    const i = out.find((f) => f.unitId === 'cav' && f.idx === 1)!;
    expect([o.x, o.y]).toEqual([540, 500]);
    expect([i.x, i.y]).not.toEqual([521, 521]);
    expect(i.x).toBeCloseTo(521, 6);
    expect(i.y).toBeGreaterThan(521);
  });

  it('infantry is not pushed out of an enemy cavalry box', () => {
    const cavUnit = block('cav', 100, 100, 6);
    const inf = [fig('sq', 0, 120, 110)];
    const u = new Map<string, UnitInfo>([['sq', info('B', 'infantry', 0)], ['cav', info('A', 'cavalry', 0)]]);
    const out = resolveOverlap([...cavUnit, ...inf], u, none, new Set());
    const f = out.find((q) => q.unitId === 'sq')!;
    expect([f.x, f.y]).toEqual([120, 110]);
  });

  it('equal-rank infantry versus infantry is pushed out of the enemy box', () => {
    const u = new Map<string, UnitInfo>([['sq', info('B', 'infantry', 0)], ['inf', info('A', 'infantry', 0)]]);
    const out = resolveOverlap([...square, fig('inf', 0, 120, 110)], u, none, new Set());
    const f = out.find((q) => q.unitId === 'inf')!;
    expect(inBox(f, 95, 95, 142.5, 142.5)).toBe(false);
  });

  it('melee pair leaves figures mixed', () => {
    const cav = [fig('cav', 0, 120, 110)];
    const out = resolveOverlap([...square, ...cav], units, none, new Set([meleeKey('cav', 'sq')]));
    const c = out.find((f) => f.unitId === 'cav')!;
    expect([c.x, c.y]).toEqual([120, 110]);
  });

  it('meleeKey is order independent', () => {
    expect(meleeKey('b', 'a')).toBe('a|b');
    expect(meleeKey('a', 'b')).toBe('a|b');
  });

  it('friendly overlap is untouched', () => {
    const u = new Map(units);
    u.set('cav', info('B', 'cavalry', 0));
    const out = resolveOverlap([...square, fig('cav', 0, 120, 110)], u, none, new Set());
    const c = out.find((f) => f.unitId === 'cav')!;
    expect([c.x, c.y]).toEqual([120, 110]);
  });

  it('figure inside a building rect is moved outside', () => {
    const obs: Obstacles = { rects: [[200, 200, 220, 210]], polys: [] };
    const out = resolveOverlap([fig('sq', 0, 202, 205)], units, obs, new Set());
    const f = out[0];
    expect(inBox(f, 200, 200, 220, 210)).toBe(false);
    expect(f.x).toBeCloseTo(199.5, 6);
    expect(f.y).toBe(205);
  });

  it('figure inside a polygon obstacle is moved outside', () => {
    const tri: [number, number][] = [[0, 0], [40, 0], [0, 40]];
    const out = resolveOverlap([fig('sq', 0, 5, 10)], units, { rects: [], polys: [tri] }, new Set());
    const f = out[0];
    expect(f.x).toBeCloseTo(-0.5, 6);
    expect(f.y).toBe(10);
  });

  it('obstacles apply even to units in melee', () => {
    const obs: Obstacles = { rects: [[200, 200, 220, 210]], polys: [] };
    const out = resolveOverlap([fig('cav', 0, 210, 205)], units, obs, new Set([meleeKey('cav', 'sq')]));
    expect(inBox(out[0], 200, 200, 220, 210)).toBe(false);
  });

  it('cavalry pushed out of the box is then pushed out of a building behind it', () => {
    const obs: Obstacles = { rects: [[100, 142, 140, 150]], polys: [] };
    const out = resolveOverlap([...square, fig('cav', 0, 120, 110)], units, obs, new Set());
    const c = out.find((f) => f.unitId === 'cav')!;
    expect(inBox(c, 100, 142, 140, 150)).toBe(false);
  });

  it('a split square gets one box per battalion sub-square: cavalry may stand in the interval, not in a square', () => {
    // two sub-squares of the same unit, 100..137.5 and 200..237.5 (x), 100..137.5 (y)
    const sq2 = [...block('sq', 100, 100, 6), ...block('sq', 200, 100, 6).map((f) => ({ ...f, idx: f.idx + 36 }))]
      .map((f, i) => ({ ...f, sub: i < 36 ? 0 : 1 }));
    const gap = fig('cav', 0, 170, 120);
    const inside = fig('cav', 1, 220, 110);
    const out = resolveOverlap([...sq2, gap, inside], units, none, new Set());
    const [g, s] = out.filter((f) => f.unitId === 'cav');
    expect([g!.x, g!.y]).toEqual([170, 120]);
    expect(inBox(s!, 195, 95, 242.5, 142.5)).toBe(false);
    // without the sub tags the unit's single box spans the interval and the gap figure is pushed out
    const merged = resolveOverlap([...sq2.map(({ sub: _s, ...f }) => f), gap], units, none, new Set());
    expect(merged.find((f) => f.unitId === 'cav')!.y).toBeGreaterThan(142);
  });

  it('8,000 figures resolve in < 8 ms (performance guard)', () => {
    const us = new Map<string, UnitInfo>();
    const figs: Figure[] = [];
    // 40 units, 200 figures each = 8,000; two sides facing each other, cavalry beside enemy squares.
    for (let k = 0; k < 40; k++) {
      const id = `u${k}`;
      const side = k < 20 ? 'A' : 'B';
      const cav = k % 5 === 0;
      us.set(id, info(side, cav ? 'cavalry' : 'infantry', side === 'A' ? 0 : 180));
      const col = k % 20;
      const bx = col * 120;
      const by = side === 'A' ? 1000 : 1000 + (cav ? 20 : 150);
      for (let i = 0; i < 200; i++) figs.push(fig(id, i, bx + (i % 20) * 4, by + Math.floor(i / 20) * 7.5));
    }
    const obs: Obstacles = {
      rects: Array.from({ length: 60 }, (_, i) => [i * 40, 1100, i * 40 + 10, 1110] as [number, number, number, number]),
      polys: [],
    };
    const melee = new Set<string>();
    resolveOverlap(figs, us, obs, melee);
    let best = Infinity;
    for (let r = 0; r < 5; r++) {
      const t0 = performance.now();
      resolveOverlap(figs, us, obs, melee);
      best = Math.min(best, performance.now() - t0);
    }
    expect(figs.length).toBe(8000);
    expect(best).toBeLessThan(8);
  });
});
