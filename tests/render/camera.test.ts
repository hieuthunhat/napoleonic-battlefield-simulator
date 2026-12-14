import { describe, expect, it } from 'vitest';
import { Camera, MIN_MPP, wheelZoomFactor } from '../../src/render/camera';

const mk = () => new Camera(800, 600, 4000, 3000); // fit = 5 m/px

describe('Camera', () => {
  it('starts fitted to the whole map, centred', () => {
    const c = mk();
    expect(c.metresPerPixel).toBeCloseTo(5);
    expect(c.x).toBeCloseTo(2000);
    expect(c.y).toBeCloseTo(1500);
  });

  it('zoomAt keeps the world point under the cursor fixed', () => {
    const c = mk();
    c.zoomAt(400, 300, 0.5); // 2.5 m/px at centre
    const before = c.screenToWorld(250, 180);
    c.zoomAt(250, 180, 0.6);
    const after = c.screenToWorld(250, 180);
    expect(c.metresPerPixel).toBeCloseTo(1.5);
    expect(after[0]).toBeCloseTo(before[0], 6);
    expect(after[1]).toBeCloseTo(before[1], 6);
  });

  it('zoom clamps at both ends', () => {
    const c = mk();
    c.zoomAt(400, 300, 100);
    expect(c.metresPerPixel).toBeCloseTo(5);
    c.zoomAt(400, 300, 1e-6);
    // 0.25 m/px: a detailed-atlas texel (0.5 m) is exactly 2 px
    expect(MIN_MPP).toBe(0.25);
    expect(c.metresPerPixel).toBeCloseTo(0.25);
  });

  it('pan clamps at the map edges', () => {
    const c = mk();
    c.zoomAt(400, 300, 0.25); // 1.25 m/px: view is 1000 x 750 m
    c.pan(1e6, 1e6); // drag right/down => view moves west/north
    expect(c.x).toBeCloseTo(500);
    expect(c.y).toBeCloseTo(375);
    c.pan(-1e6, -1e6);
    expect(c.x).toBeCloseTo(3500);
    expect(c.y).toBeCloseTo(2625);
  });

  it('centres the map on an axis where the view is larger than the map', () => {
    const c = new Camera(1000, 200, 1000, 1000); // fit = 5 (height-limited)
    expect(c.x).toBeCloseTo(500);
    c.pan(300, 0);
    expect(c.x).toBeCloseTo(500);
  });

  it('resize keeps the centre', () => {
    const c = mk();
    c.zoomAt(400, 300, 0.2);
    c.pan(-100, 50);
    const [x, y] = [c.x, c.y];
    c.resize(1000, 500);
    expect(c.x).toBeCloseTo(x);
    expect(c.y).toBeCloseTo(y);
  });

  it('worldToScreen and screenToWorld are inverse', () => {
    const c = mk();
    c.zoomAt(100, 100, 0.3);
    const [wx, wy] = c.screenToWorld(321, 123);
    const [sx, sy] = c.worldToScreen(wx, wy);
    expect(sx).toBeCloseTo(321);
    expect(sy).toBeCloseTo(123);
  });

  it('frame fits a bbox with a 10% margin, clamped', () => {
    const c = mk();
    c.frame([1000, 1000, 1400, 1300]);
    expect(c.x).toBeCloseTo(1200);
    expect(c.y).toBeCloseTo(1150);
    // 400 m * 1.2 / 800 px = 0.6
    expect(c.metresPerPixel).toBeCloseTo(0.6);
    c.frame([1000, 1000, 1100, 1100]); // 0.15 -> clamped to MIN_MPP
    expect(c.metresPerPixel).toBeCloseTo(0.25);
    c.frame([0, 0, 4000, 3000]);
    expect(c.metresPerPixel).toBeCloseTo(5);
  });

  it('R19: a small map is never shown finer than MIN_MPP; it is letterboxed, centred', () => {
    const c = new Camera(800, 600, 120, 90); // whole map fits at 0.15 m/px
    expect(c.metresPerPixel).toBeCloseTo(0.25);
    expect(c.fitMpp).toBeCloseTo(0.25);
    c.zoomAt(100, 100, 0.1);
    expect(c.metresPerPixel).toBeCloseTo(0.25);
    expect(c.x).toBeCloseTo(60);
    expect(c.y).toBeCloseTo(45);
    c.pan(500, -500);
    expect([c.x, c.y]).toEqual([60, 45]);
    c.zoomAt(100, 100, 10);
    expect(c.metresPerPixel).toBeCloseTo(0.25);
    c.frame([0, 0, 10, 10]);
    expect(c.metresPerPixel).toBeCloseTo(0.25);
    const [sx, sy] = c.worldToScreen(60, 45);
    expect([sx, sy]).toEqual([400, 300]);
  });
});

describe('wheelZoomFactor', () => {
  it('one mouse notch is x1.15 in pixels, lines or pages', () => {
    expect(wheelZoomFactor(100, 0)).toBeCloseTo(1.15);
    expect(wheelZoomFactor(-100, 0)).toBeCloseTo(1 / 1.15);
    expect(wheelZoomFactor(3, 1)).toBeCloseTo(1.15); // Firefox: 3 lines per notch
    expect(wheelZoomFactor(1, 2)).toBeCloseTo(1.15); // a page is clamped to one notch
    expect(wheelZoomFactor(1000, 0)).toBeCloseTo(1.15); // clamped
  });
  it('small trackpad deltas zoom proportionally and compose', () => {
    expect(wheelZoomFactor(0)).toBe(1);
    const f = wheelZoomFactor(4);
    expect(f).toBeGreaterThan(1);
    expect(f).toBeLessThan(1.01);
    let acc = 1;
    for (let i = 0; i < 25; i++) acc *= wheelZoomFactor(4); // 25 x 4 px = one notch
    expect(acc).toBeCloseTo(1.15, 6);
    expect(wheelZoomFactor(-4) * wheelZoomFactor(4)).toBeCloseTo(1, 12);
    expect(wheelZoomFactor(Number.NaN)).toBe(1);
  });
});
