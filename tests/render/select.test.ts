import { describe, expect, it } from 'vitest';
import type { OobNode } from '../../src/data/schema';
import { Camera } from '../../src/render/camera';
import { distToBox, pickUnit, UnitIndex } from '../../src/render/select';
import type { UnitSnapshot } from '../../src/sim/snapshot';

const n = (id: string, men: number, children?: OobNode[]): OobNode =>
  ({ id, name: id, nation: 'x', side: 'a', arm: 'infantry', uniform: 'fr-line', men, sourceRefs: ['s'], ...(children ? { children } : {}) });
// army(0) › corps(1) › division(2) › brigade(3) › battalions(4)
const oob = [n('army', 1000, [n('corps', 1000, [n('div', 1000, [n('bde', 1000, [n('b1', 500), n('b2', 500)])])])])];
const snap = (id: string, x: number, y: number): UnitSnapshot => ({
  id, pos: [x, y], facing: 0, formation: 'line', state: 'holding', stateSince: 0, men: 500, morale: 80,
  meleeWith: [], note: null, confidence: 'estimated', sourceRefs: ['s'], moving: false, heading: 0,
});

describe('select', () => {
  it('distToBox is 0 inside and measures from the edge outside', () => {
    const b = { cx: 0, cy: 0, w: 100, d: 10, facing: 0 };
    expect(distToBox(b, 10, 2)).toBe(0);
    expect(distToBox(b, 60, 0)).toBeCloseTo(10);
    expect(distToBox(b, 0, 25)).toBeCloseTo(20);
    // rotated 90°: the front runs north-south
    expect(distToBox({ ...b, facing: Math.PI / 2 }, 0, 45)).toBeCloseTo(0);
  });

  it('picks the nearest leaf within 24 px when figures are shown, else nothing', () => {
    const idx = new UnitIndex(oob);
    const snaps = new Map([['b1', snap('b1', 400, 500)], ['b2', snap('b2', 600, 500)]]);
    const cam = new Camera(1000, 1000, 1000, 1000); // 1 m/px, centred on 500,500
    const near = { near: 1, mid: 0, far: 0 };
    expect(pickUnit(idx, snaps, cam, 590, 500, near)).toBe('b2');
    expect(pickUnit(idx, snaps, cam, 400, 510, near)).toBe('b1');
    expect(pickUnit(idx, snaps, cam, 500, 900, near)).toBeNull();
  });

  it('zoomed out to blocks, a click picks the block unit', () => {
    const idx = new UnitIndex(oob);
    const snaps = new Map([['b1', snap('b1', 400, 500)], ['b2', snap('b2', 600, 500)]]);
    const cam = new Camera(1000, 1000, 1000, 1000);
    expect(pickUnit(idx, snaps, cam, 590, 500, { near: 0, mid: 1, far: 0 })).toBe('bde');
    expect(pickUnit(idx, snaps, cam, 590, 500, { near: 0, mid: 0, far: 1 })).toBe('div');
  });

  it('an untracked parent still has a box from its leaves', () => {
    const idx = new UnitIndex(oob);
    const b = idx.box('army', new Map([['b1', snap('b1', 400, 500)], ['b2', snap('b2', 600, 500)]]));
    expect(b?.cx).toBeCloseTo(500);
    expect(idx.box('army', new Map())).toBeNull();
  });

  it('a block split into spatial clusters is picked on a cluster, not in the gap between them', () => {
    const idx = new UnitIndex(oob);
    const snaps = new Map([['b1', snap('b1', 500, 500)], ['b2', snap('b2', 4500, 500)]]);
    const cam = new Camera(1000, 200, 5000, 1000); // 5 m/px, whole map
    const mid = { near: 0, mid: 1, far: 0 };
    const [gx, gy] = cam.worldToScreen(2500, 500);
    expect(pickUnit(idx, snaps, cam, gx, gy, mid)).toBeNull();
    const [bx, by] = cam.worldToScreen(4500, 500);
    expect(pickUnit(idx, snaps, cam, bx, by, mid)).toBe('bde');
    expect(idx.boxes('bde', snaps)).toHaveLength(2);
    expect(idx.box('bde', snaps)!.w).toBeGreaterThan(4000); // framing still spans both
  });
});

