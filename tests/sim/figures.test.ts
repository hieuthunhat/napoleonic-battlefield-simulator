import { describe, expect, it } from 'vitest';
import type { OobNode } from '../../src/data/schema';
import { cavalryWaveOffset, hash2, placeFigures } from '../../src/sim/figures';
import { frontage } from '../../src/sim/formation';
import type { UnitSnapshot } from '../../src/sim/snapshot';

const node = (arm: OobNode['arm'], id = 'u1'): OobNode => ({
  id, name: id, nation: 'fr', side: 'a', arm, uniform: 'blue', men: 500, sourceRefs: ['x'],
});
const snap = (over: Partial<UnitSnapshot> = {}): UnitSnapshot => ({
  id: 'u1', pos: [1000, 2000], facing: 0, formation: 'line', state: 'holding', stateSince: 0,
  men: 500, morale: 80, meleeWith: [], note: null, confidence: 'documented', sourceRefs: ['x'],
  moving: false, heading: 0, ...over,
});
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const meanDist = (fs: { x: number; y: number }[], p: [number, number]) =>
  fs.reduce((a, f) => a + Math.hypot(f.x - p[0], f.y - p[1]), 0) / fs.length;

describe('placeFigures', () => {
  it('is deterministic', () => {
    const a = placeFigures(node('infantry'), snap({ state: 'wavering' }), 12.34, range(20));
    const b = placeFigures(node('infantry'), snap({ state: 'wavering' }), 12.34, range(20));
    expect(a).toEqual(b);
  });
  it('tags figures of a split square with their battalion sub-square, and only those', () => {
    const big = placeFigures(node('infantry'), snap({ formation: 'square', men: 2400 }), 5, range(96));
    expect(new Set(big.map((f) => f.sub))).toEqual(new Set([0, 1, 2, 3]));
    const small = placeFigures(node('infantry'), snap({ formation: 'square', men: 600 }), 5, range(24));
    expect(small.every((f) => f.sub === undefined)).toBe(true);
    const routed = placeFigures(node('infantry'), snap({ formation: 'square', state: 'routed' }), 5, range(96));
    expect(routed.every((f) => f.sub === undefined)).toBe(true);
  });
  it('re-exports hash2', () => expect(hash2(1, 2)).toBeGreaterThanOrEqual(0));
  it('line facing north: all figures within frontage/2 of pos in x', () => {
    const fs = placeFigures(node('infantry'), snap(), 5, range(20));
    const half = frontage('infantry', 'line', 20) / 2;
    expect(fs).toHaveLength(20);
    for (const f of fs) expect(Math.abs(f.x - 1000)).toBeLessThanOrEqual(half);
    // ranks are behind (south of) the front when facing north
    expect(Math.max(...fs.map((f) => f.y))).toBeGreaterThan(2000);
  });
  it('routed: mean distance from pos grows', () => {
    const s = snap({ state: 'routed', stateSince: 10 });
    const d1 = meanDist(placeFigures(node('infantry'), s, 11, range(40)), s.pos);
    const d2 = meanDist(placeFigures(node('infantry'), s, 20, range(40)), s.pos);
    expect(d2).toBeGreaterThan(d1);
  });
  it('engaged cavalry: max forward offset <= 60 m; phase 0.9 near slots', () => {
    const s = snap({ state: 'engaged' });
    const rest = placeFigures(node('cavalry'), snap(), 0, range(24));
    let maxFwd = 0;
    for (let m = 0; m < 30; m += 0.37) {
      const fs = placeFigures(node('cavalry'), s, m, range(24));
      fs.forEach((f, i) => {
        // facing north: forward = -y; wobble is lateral only
        maxFwd = Math.max(maxFwd, rest[i].y - f.y);
      });
    }
    expect(maxFwd).toBeLessThanOrEqual(60.0001);
    expect(maxFwd).toBeGreaterThan(30);
    expect(cavalryWaveOffset(0.9)).toBeLessThan(5);
    expect(cavalryWaveOffset(0.35)).toBeCloseTo(60);
    expect(cavalryWaveOffset(0.8)).toBeCloseTo(0);
  });
  it('melee: figures of both units within the contact ellipse', () => {
    const a = snap({ id: 'a', state: 'melee', pos: [1000, 2000] });
    const b = snap({ id: 'b', state: 'melee', pos: [1040, 2030] });
    const mid = [1020, 2015];
    const ang = Math.atan2(30, 40);
    const check = (fs: { x: number; y: number }[]) => {
      for (const f of fs) {
        const dx = f.x - mid[0], dy = f.y - mid[1];
        const u = dx * Math.cos(ang) + dy * Math.sin(ang);
        const v = -dx * Math.sin(ang) + dy * Math.cos(ang);
        expect((u / 30) ** 2 + (v / 20) ** 2).toBeLessThanOrEqual(1.0001);
      }
    };
    for (const m of [3, 3.4, 9.9]) {
      check(placeFigures(node('infantry', 'a'), a, m, range(30), b.pos));
      check(placeFigures(node('infantry', 'b'), b, m, range(30), a.pos));
    }
  });
  it('melee without enemyPos behaves as engaged', () => {
    expect(placeFigures(node('infantry'), snap({ state: 'melee' }), 3, range(5))).toHaveLength(5);
  });
  it('surrendered: every pose is hands-up, tight cluster', () => {
    const fs = placeFigures(node('infantry'), snap({ state: 'surrendered' }), 5, range(30));
    for (const f of fs) {
      expect(f.pose).toBe('hands-up');
      expect(Math.hypot(f.x - 1000, f.y - 2000)).toBeLessThanOrEqual(15.0001);
    }
  });
  it('marching walks with alternating frames; stand otherwise', () => {
    const w = placeFigures(node('infantry'), snap({ state: 'marching' }), 1, range(4));
    expect(w.every((f) => f.pose === 'walk')).toBe(true);
    expect(w.map((f) => f.frame)).toEqual([0, 1, 0, 1]);
    const h = placeFigures(node('infantry'), snap(), 1, range(4));
    expect(h.every((f) => f.pose === 'stand' && f.frame === 0)).toBe(true);
  });
  it('wavering pushes some figures 7-20 m behind slot', () => {
    const base = placeFigures(node('infantry'), snap(), 5, range(100));
    const wav = placeFigures(node('infantry'), snap({ state: 'wavering' }), 5, range(100));
    const moved = wav.filter((f, i) => Math.hypot(f.x - base[i].x, f.y - base[i].y) > 3);
    expect(moved.length).toBeGreaterThan(15);
    expect(moved.length).toBeLessThan(45);
  });
  it('rallying spread shrinks to zero after 4 min', () => {
    const s = snap({ state: 'rallying', stateSince: 0 });
    const base = placeFigures(node('infantry'), snap(), 5, range(10));
    expect(placeFigures(node('infantry'), s, 5, range(10))).toEqual(base);
    expect(placeFigures(node('infantry'), s, 0.5, range(10))).not.toEqual(base);
  });
  it('alive=[] gives []', () => {
    expect(placeFigures(node('infantry'), snap(), 1, [])).toEqual([]);
  });
});
