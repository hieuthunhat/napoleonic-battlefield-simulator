import { describe, expect, it } from 'vitest';
import type { OobNode } from '../../src/data/schema';
import { bearerSlot, cavalryWaveOffset, cavalryWavePhase, hash2, placeFigures } from '../../src/sim/figures';
import { resolveOverlap } from '../../src/sim/overlap';
import { frontage, slotLayout } from '../../src/sim/formation';
import type { UnitSnapshot } from '../../src/sim/snapshot';

const node = (arm: OobNode['arm'], id = 'u1'): OobNode => ({
  id, name: id, nation: 'fr', side: 'a', arm, uniform: 'blue', men: 500, sourceRefs: ['x'],
});
const snap = (over: Partial<UnitSnapshot> = {}): UnitSnapshot => ({
  id: 'u1', pos: [1000, 2000], facing: 0, formation: 'line', state: 'holding', stateSince: 0,
  men: 500, morale: 80, meleeWith: [], note: null, confidence: 'documented', sourceRefs: ['x'],
  moving: false, heading: 0, ...over,
});
import { hashString } from '../../src/sim/hash';
const ctxOf = (unit: OobNode, sn: UnitSnapshot, m: number) => {
  const uk = hashString(sn.id);
  return { unit, snap: sn, m, uk, uh: hash2(uk, 7), age: m - sn.stateSince };
};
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

describe('flag bearer (stable slot)', () => {
  const bearers = (fs: { bearer?: true; idx: number }[]) => fs.filter((f) => f.bearer).map((f) => f.idx);

  it('is the centre of the front rank', () => {
    // line, 20 figures: 10 files, front rank slots 0..9, centre files 4 and 5 (|x| equal) -> the lower slot
    expect(bearerSlot(slotLayout('infantry', 'line', 20))).toBe(4);
    const col = slotLayout('infantry', 'column', 40);
    const k = bearerSlot(col);
    expect(col[k]![1]).toBe(Math.min(...col.map((p) => p[1])));
    expect(bearerSlot([])).toBe(-1);
  });

  it('never moves between figures while formation and strength persist (all states, every frame)', () => {
    const alive = range(30).filter((i) => i % 7 !== 3); // some figures already fallen
    for (const state of ['holding', 'engaged', 'wavering', 'marching', 'rallying', 'surrendered', 'melee'] as const) {
      for (const formation of ['line', 'column', 'square', 'open-order'] as const) {
        const seen = new Set<number>();
        for (let m = 10; m < 40; m += 0.137) {
          const fs = placeFigures(node('infantry'), snap({ state, formation, stateSince: 5 }), m, alive);
          const b = bearers(fs);
          expect(b, `${state} ${formation}`).toHaveLength(1);
          seen.add(b[0]!);
        }
        expect(seen.size, `${state} ${formation}`).toBe(1);
      }
    }
  });

  it('survives overlap resolution', () => {
    const fs = placeFigures(node('infantry'), snap(), 5, range(20));
    const out = resolveOverlap(fs, new Map([['u1', { side: 'a', arm: 'infantry', facing: 0 }]]), { rects: [], polys: [] }, new Set());
    expect(bearers(out)).toEqual(bearers(fs));
  });
});

describe('rearing cavalry', () => {
  const cav = node('cavalry');
  const eng = snap({ state: 'engaged' });
  const n = 48;
  it('rear only in the phase window 0.35-0.42, at least once per cycle', () => {
    let rearIn = 0;
    for (let m = 0; m < 6; m += 0.05) {
      const fs = placeFigures(cav, eng, m, range(n));
      const rears = fs.filter((f) => f.pose === 'rear');
      if (rears.length) rearIn++;
      for (const f of rears) expect(f.frame).toBe(0);
    }
    expect(rearIn).toBeGreaterThan(0);
  });
  it('no rear figure outside the window', () => {
    for (let m = 0; m < 6; m += 0.05) {
      const fs = placeFigures(cav, eng, m, range(n));
      const k2 = (idx: number) => idx; // alive = range(n): slot k === idx
      for (const f of fs) {
        if (f.pose !== 'rear') continue;
        const ph = cavalryWavePhase(ctxOf(cav, eng, m), k2(f.idx), n);
        expect(ph).toBeGreaterThanOrEqual(0.35);
        expect(ph).toBeLessThan(0.42);
      }
    }
  });
  it('infantry never rear', () => {
    for (let m = 0; m < 6; m += 0.05) {
      expect(placeFigures(node('infantry'), eng, m, range(n)).some((f) => f.pose === 'rear')).toBe(false);
    }
  });
});
