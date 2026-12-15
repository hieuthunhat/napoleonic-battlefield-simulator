import { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { OobNode } from '../../src/data/schema';
import type { Figure } from '../../src/sim/figures';
import type { UnitSnapshot } from '../../src/sim/snapshot';
import { Camera } from '../../src/render/camera';
import { Fx, GLINT, POOL_MAX } from '../../src/render/fx';
import { CYCLE_MIN } from '../../src/sim/crew';

const node = (id: string, arm: string, extra: object = {}) => ({ id, arm, side: 'a', ...extra }) as unknown as OobNode;
const snap = (id: string, state: string, formation = 'line'): UnitSnapshot =>
  ({ id, pos: [100, 100], facing: 0, formation, state, men: 500, moving: false, heading: 0, meleeWith: [] }) as unknown as UnitSnapshot;
const figs = (id: string, n: number): Figure[] =>
  Array.from({ length: n }, (_, i) => ({ unitId: id, idx: i, x: 100 + i, y: 100, pose: 'stand', frame: 0 }) as unknown as Figure);

function mk(nodes: OobNode[], rng = () => 0) {
  return new Fx(new Container(), new Map(nodes.map((n) => [n.id, n])), rng);
}

describe('Fx', () => {
  it('paused (dt=0) spawns nothing', () => {
    const fx = mk([node('i', 'infantry')]);
    fx.step(0, new Map([['i', snap('i', 'engaged')]]), figs('i', 200));
    expect(fx.count).toBe(0);
  });

  it('spawns smoke for engaged infantry, none for holding', () => {
    const fx = mk([node('i', 'infantry')]);
    fx.step(1, new Map([['i', snap('i', 'holding')]]), figs('i', 200));
    expect(fx.count).toBe(0);
    fx.step(1, new Map([['i', snap('i', 'engaged')]]), figs('i', 200));
    expect(fx.count).toBeGreaterThan(0);
  });

  it('artillery fires per gun, once per drill cycle each, staggered (sim/crew.ts)', () => {
    const fx = mk([node('a', 'artillery', { guns: 4 })]);
    const s = new Map([['a', snap('a', 'engaged', 'battery')]]);
    // one whole cycle in small steps: every gun fired once, never all four in the same step
    let maxPerStep = 0;
    for (let m = 0.05; m <= CYCLE_MIN + 1e-9; m += 0.05) {
      const before = fx.count;
      fx.step(0.05, s, figs('a', 8), 100 + m);
      maxPerStep = Math.max(maxPerStep, fx.count - before);
    }
    const flashes = 4; // particles per shot
    expect(fx.count).toBeGreaterThanOrEqual(4 * flashes - 4); // flashes may have aged out
    expect(maxPerStep).toBeLessThan(4 * flashes);
    // holding guns are silent
    const quiet = mk([node('a', 'artillery', { guns: 4 })]);
    quiet.step(CYCLE_MIN, new Map([['a', snap('a', 'holding', 'battery')]]), figs('a', 8), 100);
    expect(quiet.count).toBe(0);
  });

  it('gun fire is deterministic in the battle minute (same shots for the same clock)', () => {
    const s = new Map([['a', snap('a', 'engaged', 'battery')]]);
    const shots = () => {
      const fx = mk([node('a', 'artillery', { guns: 6 })]);
      const out: number[] = [];
      for (let m = 0.1; m < 2 * CYCLE_MIN; m += 0.1) {
        const before = fx.count;
        fx.step(0.1, s, figs('a', 8), 300 + m);
        if (fx.count > before) out.push(Math.round(m * 10));
      }
      return out;
    };
    expect(shots()).toEqual(shots());
    expect(shots().length).toBeGreaterThan(0);
  });

  it('pool never exceeds 4000', () => {
    const fx = mk([node('a', 'artillery', { guns: 1000 }), node('i', 'infantry')]);
    const s = new Map([['a', snap('a', 'engaged')], ['i', snap('i', 'engaged')]]);
    const f = [...figs('a', 10), ...figs('i', 20000)];
    for (let k = 0; k < 5; k++) {
      fx.step(0.5, s, f);
      expect(fx.count).toBeLessThanOrEqual(POOL_MAX);
    }
    expect(POOL_MAX).toBe(4000);
    expect(fx.count).toBe(POOL_MAX);
  });

  it('clear empties', () => {
    const fx = mk([node('i', 'infantry')]);
    fx.step(1, new Map([['i', snap('i', 'engaged')]]), figs('i', 200));
    expect(fx.count).toBeGreaterThan(0);
    fx.clear();
    expect(fx.count).toBe(0);
  });

  it('particles age out and drift east/north with the wind', () => {
    const fx = mk([node('i', 'infantry')]);
    fx.step(1, new Map([['i', snap('i', 'engaged')]]), figs('i', 200));
    const p = fx.sample()!;
    fx.step(0.5, new Map(), []);
    const q = fx.sample()!;
    expect(q.x - p.x).toBeGreaterThan(0);
    expect(q.y - p.y).toBeLessThan(0);
    fx.step(20, new Map(), []);
    expect(fx.count).toBe(0);
  });

  it('draws without error', () => {
    const fx = mk([node('i', 'infantry')]);
    fx.step(1, new Map([['i', snap('i', 'engaged')]]), figs('i', 200));
    fx.draw(new Camera(800, 600, 4000, 3000));
  });

  it('rebuilds its Graphics only when particles or the view changed, and never while hidden (Task 18)', () => {
    const fx = mk([node('i', 'infantry')]);
    const cam = new Camera(800, 600, 4000, 3000);
    cam.zoomAt(400, 300, 0.25); // zoomed in, so a pan moves the view
    const s = new Map([['i', snap('i', 'engaged')]]);
    fx.alpha = 1;
    fx.step(1, s, figs('i', 200));
    fx.draw(cam);
    expect(fx.redraws).toBe(1);
    fx.step(0, s, figs('i', 200)); // paused
    fx.draw(cam);
    fx.draw(cam);
    expect(fx.redraws).toBe(1);
    cam.pan(10, 0);
    fx.draw(cam);
    expect(fx.redraws).toBe(2);
    fx.alpha = 0; // far zoom: hidden
    fx.step(0.1, s, figs('i', 200));
    fx.draw(cam);
    expect(fx.redraws).toBe(2);
    fx.alpha = 1; // back in view: the pending change is drawn
    fx.draw(cam);
    expect(fx.redraws).toBe(3);
    fx.clear();
    fx.draw(cam);
    expect(fx.redraws).toBe(4);
    fx.clear(); // already empty: nothing to redraw
    fx.draw(cam);
    expect(fx.redraws).toBe(4);
  });

  it('sabre glints: cavalry in melee flashes white, engaged infantry does not', () => {
    const fx = mk([node('c', 'cavalry'), node('i', 'infantry')]);
    expect(GLINT).toBe(0xf4f6f8);
    fx.step(1, new Map([['i', snap('i', 'engaged')]]), figs('i', 200));
    expect(fx.countOf(GLINT)).toBe(0);
    fx.step(1, new Map([['c', snap('c', 'engaged')]]), figs('c', 40));
    expect(fx.countOf(GLINT)).toBe(0);
    fx.step(0.01, new Map([['c', snap('c', 'melee')]]), figs('c', 40));
    expect(fx.countOf(GLINT)).toBeGreaterThan(0);
    fx.step(0.03, new Map(), []); // a glint lives 0.02 min
    expect(fx.countOf(GLINT)).toBe(0);
  });
});
