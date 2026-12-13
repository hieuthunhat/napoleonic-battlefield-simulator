import { describe, expect, it } from 'vitest';
import { CROPS, TERRAIN } from '../../src/render/palette';
import {
  applyDemFix,
  bandIndex,
  buildPyramid,
  createRaster,
  cutTiles,
  downsample2x,
  getPx,
  hexRgb,
  maxZoomFor,
  paintBands,
  paintField,
  paintRoad,
  paintWood,
  type Raster,
} from '../../tools/terrain/raster';

const N = 64;
const dem = (f: (x: number, y: number) => number): Float32Array => {
  const e = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) e[y * N + x] = f(x, y);
  return e;
};
const key = (c: readonly number[]): string => `${c[0]},${c[1]},${c[2]}`;
const hexKey = (h: string): string => key(hexRgb(h));
const pxKey = (r: Raster, x: number, y: number): string => key(getPx(r, x, y));
const brightness = (r: Raster, x: number, y: number): number => {
  const [a, b, c] = getPx(r, x, y);
  return a + b + c;
};

describe('terrain raster', () => {
  it('hillshade (prototype direction): NE-facing slope darker than SW-facing', () => {
    // A ridge along the NW–SE diagonal (x = y). Pixels with x > y slope down towards the NE,
    // pixels with x < y slope down towards the SW. Equal heights on both sides by symmetry.
    const e = dem((x, y) => 120 - Math.abs(x - y) * 0.4);
    const r = createRaster(N, N);
    paintBands(r, e, N, N);
    let ne = 0, sw = 0, nNe = 0, nSw = 0;
    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        if (x - y > 4) { ne += brightness(r, x, y); nNe++; }
        if (y - x > 4) { sw += brightness(r, x, y); nSw++; }
      }
    }
    expect(nNe).toBe(nSw);
    expect(ne / nNe).toBeLessThan(sw / nSw);
  });

  it('band index stays within the palette length', () => {
    for (const h of [-50, -1, 0, 0.5, 1, 3, 100]) {
      for (const light of [-10, -0.1, 0, 0.1, 10]) {
        for (let x = 0; x < 8; x++) {
          const i = bandIndex(h, light, x, 3);
          expect(Number.isInteger(i)).toBe(true);
          expect(i).toBeGreaterThanOrEqual(0);
          expect(i).toBeLessThan(TERRAIN.grass.length);
        }
      }
    }
    // Every painted pixel is a grass band colour, even on wild elevations.
    const e = dem((x, y) => (x * 37 + y * 91) % 400 - 200);
    const r = createRaster(N, N);
    paintBands(r, e, N, N);
    const grass = new Set(TERRAIN.grass.map(hexKey));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) expect(grass.has(pxKey(r, x, y))).toBe(true);
  });

  it('rasterise a field polygon: furrow rows every 3 px in the crop palette', () => {
    const r = createRaster(N, N);
    paintBands(r, dem(() => 100), N, N);
    const ring: [number, number][] = [[10, 10], [50, 10], [50, 40], [10, 40]];
    paintField(r, [ring], 'wheat', 7, 0);
    const [base, furrow, speck] = CROPS.wheat.map(hexKey);
    // Interior (2+ px from the ragged edge): rows (y-10)%3===0 are furrows, others base/speck.
    for (let y = 13; y < 37; y++) {
      for (let x = 13; x < 47; x++) {
        const k = pxKey(r, x, y);
        if ((y - 10) % 3 === 0) expect(k).toBe(furrow);
        else expect([base, speck]).toContain(k);
      }
    }
    // Orientation 1: furrows run in columns.
    const r2 = createRaster(N, N);
    paintField(r2, [ring], 'plowed', 7, 1);
    const p = CROPS.plowed.map(hexKey);
    for (let x = 13; x < 47; x++) {
      const k = pxKey(r2, x, 20);
      if ((x - 10) % 3 === 0) expect(k).toBe(p[1]);
      else expect([p[0], p[2]]).toContain(k);
    }
    // Outside the polygon is untouched.
    expect(getPx(r2, 5, 5)[3]).toBe(0);
  });

  it('road polyline: 3-px core with edge colour', () => {
    const r = createRaster(N, N);
    paintRoad(r, [[4, 32.5], [60, 32.5]], 'road');
    const core = hexKey(TERRAIN.road), edge = hexKey(TERRAIN.roadEdge);
    let coreCount = 0, total = 0;
    for (let x = 10; x < 54; x++) {
      for (const y of [31, 32, 33]) {
        const k = pxKey(r, x, y);
        expect([core, edge]).toContain(k);
        total++;
        if (k === core) coreCount++;
      }
      expect(pxKey(r, x, 30)).toBe(edge);
      expect(pxKey(r, x, 34)).toBe(edge);
      expect(getPx(r, x, 29)[3]).toBe(0);
      expect(getPx(r, x, 35)[3]).toBe(0);
    }
    expect(coreCount / total).toBeGreaterThan(0.7);
  });

  it('dem-fix polygon flattens the elevation inside it', () => {
    // A 30 m mound centred at (32, 32), like the Lion's Mound.
    const e = dem((x, y) => 110 + Math.max(0, 30 - Math.hypot(x - 32, y - 32) * 2));
    const before = e[5 * N + 5];
    applyDemFix(e, N, N, [[[16, 16], [48, 16], [48, 48], [16, 48]]], 112);
    for (let y = 16; y < 48; y++) for (let x = 16; x < 48; x++) expect(e[y * N + x]).toBe(112);
    expect(e[5 * N + 5]).toBe(before);
    expect(e[50 * N + 50]).toBe(110);
  });

  it('tile pyramid: z0 is 1 tile; zN tile count = ceil(widthPx/256)×ceil(heightPx/256)', () => {
    const w = 600, h = 300;
    const r = createRaster(w, h);
    for (let i = 0; i < r.data.length; i += 4) { r.data[i] = 200; r.data[i + 3] = 255; }
    const N2 = maxZoomFor(w, h);
    expect(N2).toBe(2);
    const levels = buildPyramid(r);
    expect(levels.length).toBe(N2 + 1);
    expect(levels[N2]).toBe(r);
    expect(cutTiles(levels[0]).length).toBe(1);
    expect(cutTiles(levels[N2]).length).toBe(Math.ceil(w / 256) * Math.ceil(h / 256));
    for (const t of cutTiles(levels[1])) {
      expect(t.tile.w).toBe(256);
      expect(t.tile.h).toBe(256);
    }
    expect([levels[1].w, levels[1].h]).toEqual([300, 150]);
    expect([levels[0].w, levels[0].h]).toEqual([150, 75]);
    expect(maxZoomFor(256, 256)).toBe(0);
    expect(maxZoomFor(257, 10)).toBe(1);
  });

  it('2x downsample box-averages', () => {
    const r = createRaster(3, 2);
    const set = (x: number, y: number, v: number): void => {
      const o = (y * 3 + x) * 4;
      r.data[o] = v; r.data[o + 1] = v; r.data[o + 2] = v; r.data[o + 3] = 255;
    };
    set(0, 0, 0); set(1, 0, 100); set(0, 1, 100); set(1, 1, 200); set(2, 0, 50); set(2, 1, 70);
    const d = downsample2x(r);
    expect([d.w, d.h]).toEqual([2, 1]);
    expect(getPx(d, 0, 0)).toEqual([100, 100, 100, 255]);
    expect(getPx(d, 1, 0)).toEqual([60, 60, 60, 255]);
  });

  it('a wood crossing the map edge is as dense on the map as one inside it', () => {
    const count = (ring: [number, number][]) => {
      const r = createRaster(N, N);
      paintWood(r, [ring], 7);
      let n = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (getPx(r, x, y)[3] !== 0) n++;
      return n;
    };
    const inside = count([[0, 0], [N, 0], [N, N], [0, N]]);
    const huge = count([[0, 0], [N * 20, 0], [N * 20, N * 20], [0, N * 20]]);
    expect(huge).toBeGreaterThan(inside * 0.8);
  });

  it('woods are seeded and deterministic', () => {
    const ring: [number, number][] = [[8, 8], [56, 12], [50, 56], [10, 50]];
    const a = createRaster(N, N), b = createRaster(N, N), c = createRaster(N, N);
    paintWood(a, [ring], 3);
    paintWood(b, [ring], 3);
    paintWood(c, [ring], 4);
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
    expect(Buffer.from(a.data).equals(Buffer.from(c.data))).toBe(false);
    const treeCols = new Set([TERRAIN.treeShadow, TERRAIN.tree, TERRAIN.treeDark, TERRAIN.treeMid, TERRAIN.treeHi, TERRAIN.treeSpeck].map(hexKey));
    let painted = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (getPx(a, x, y)[3] === 0) continue;
        painted++;
        expect(treeCols.has(pxKey(a, x, y))).toBe(true);
      }
    }
    expect(painted).toBeGreaterThan(500);
  });
});
