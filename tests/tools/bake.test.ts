import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { afterAll, describe, expect, it } from 'vitest';
import { bakeTerrain, featurePlaces, featuresToObstacles, type MetreFeature } from '../../tools/terrain/bake';

const feats: MetreFeature[] = [
  { kind: 'building', geom: 'polygon', parts: [[[10, 10], [30, 10], [30, 20], [10, 20]]], props: {} },
  { kind: 'building', geom: 'polygon', parts: [[[50, 50], [60, 55], [55, 65], [45, 60]]], props: { roof: 'slate' } },
  { kind: 'walled-farm', geom: 'polygon', parts: [[[80, 80], [120, 80], [120, 110], [80, 110]]], props: {} },
  { kind: 'wall', geom: 'line', parts: [[[0, 140], [40, 140]]], props: {} },
  { kind: 'river', geom: 'line', parts: [[[0, 150], [100, 150], [160, 120]]], props: { widthM: 10 } },
  { kind: 'wood', geom: 'polygon', parts: [[[100, 0], [150, 0], [150, 40], [100, 40]]], props: {} },
  { kind: 'hedge', geom: 'line', parts: [[[0, 60], [40, 60]]], props: {} },
  { kind: 'stream', geom: 'line', parts: [[[0, 70], [40, 70]]], props: {} },
  { kind: 'marsh', geom: 'polygon', parts: [[[0, 0], [10, 0], [10, 10], [0, 10]]], props: {} },
  { kind: 'field', geom: 'polygon', parts: [[[40, 100], [70, 100], [70, 130], [40, 130]]], props: { crop: 'rye' } },
  { kind: 'road', geom: 'line', parts: [[[0, 30], [160, 30]]], props: {} },
  { kind: 'dem-fix', geom: 'polygon', parts: [[[60, 0], [90, 0], [90, 20], [60, 20]]], props: { elevation: 100 } },
];

describe('obstacles', () => {
  const ob = featuresToObstacles(feats);
  it('axis-aligned building is a rect, rotated building is a poly', () => {
    expect(ob.rects).toContainEqual([10, 10, 30, 20]);
    expect(ob.polys).toContainEqual([[50, 50], [60, 55], [55, 65], [45, 60]]);
  });
  it('walled farm becomes thin wall polys along its perimeter (garrison space stays free)', () => {
    // The farm interior (100, 95) is not inside any obstacle.
    const inPoly = (p: [number, number][], x: number, y: number): boolean => {
      let ins = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [xi, yi] = p[i], [xj, yj] = p[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
      }
      return ins;
    };
    const hit = (x: number, y: number): boolean =>
      ob.rects.some(([a, b, c, d]) => x > a && x < c && y > b && y < d) || ob.polys.some((p) => inPoly(p, x, y));
    expect(hit(100, 95)).toBe(false);
    expect(hit(100, 80)).toBe(true); // on the north wall
    expect(hit(20, 140)).toBe(true); // free-standing wall
    expect(hit(20, 141)).toBe(false); // ~1 m thick
    expect(hit(50, 150)).toBe(true); // river
    expect(hit(50, 157)).toBe(false); // 10 m wide
    expect(hit(130, 135)).toBe(true); // second river segment
  });
  it('woods, hedges, streams, marsh, fields, roads, orchards, dem-fixes are passable', () => {
    const passable = feats.filter((f) => !['building', 'walled-farm', 'wall', 'river'].includes(f.kind));
    passable.push({ kind: 'orchard', geom: 'polygon', parts: [[[0, 0], [20, 0], [20, 20], [0, 20]]], props: {} });
    expect(passable.length).toBe(8);
    expect(featuresToObstacles(passable)).toEqual({ rects: [], polys: [] });
    // Full list: 1 rect (axis-aligned building); polys = 1 rotated building + walled farm
    // (4 wall quads + 4 corner joins) + 1 wall quad + river (2 quads + 1 bend join) = 13.
    expect(ob.rects.length).toBe(1);
    expect(ob.polys.length).toBe(13);
  });
  it('river bends have no unblocked wedge on the outside of the bend', () => {
    // Bend at (100,150): east, then up towards (160,120). Outside of the bend is to the south-east.
    const inPoly = (p: [number, number][], x: number, y: number): boolean => {
      let ins = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [xi, yi] = p[i], [xj, yj] = p[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
      }
      return ins;
    };
    expect(ob.polys.some((p) => inPoly(p, 101, 154.5))).toBe(true);
  });
});

describe('featurePlaces', () => {
  it('named features become place labels at their bbox centre; unnamed ones are skipped', () => {
    const places = featurePlaces([
      { kind: 'walled-farm', geom: 'polygon', parts: [[[80, 80], [120, 80], [120, 110], [80, 110]]], props: { name: 'Hougoumont' } },
      { kind: 'road', geom: 'line', parts: [[[0, 0], [100, 50]]], props: { name: 'Chaussée' } },
      { kind: 'wood', geom: 'polygon', parts: [[[0, 0], [10, 0], [10, 10]]], props: {} },
      { kind: 'wood', geom: 'polygon', parts: [[[0, 0], [10, 0], [10, 10]]], props: { name: '  ' } },
    ]);
    expect(places).toEqual([
      { name: 'Hougoumont', x: 100, y: 95 },
      { name: 'Chaussée', x: 50, y: 25 },
    ]);
  });

  it('a named line is labelled halfway along its length, on the line', () => {
    // L-shaped road: 100 m east then 300 m south; total 400, midpoint 200 m along = (100, 100).
    // (The bbox centre would be (50, 150), off the road.)
    const [p] = featurePlaces([
      { kind: 'road', geom: 'line', parts: [[[0, 0], [100, 0], [100, 300]]], props: { name: 'Chemin' } },
    ]);
    expect(p).toEqual({ name: 'Chemin', x: 100, y: 100 });
  });

  it('a multi-part line uses its longest part', () => {
    const [p] = featurePlaces([
      { kind: 'road', geom: 'line', parts: [[[0, 0], [10, 0]], [[0, 50], [0, 250]]], props: { name: 'R' } },
    ]);
    expect(p).toEqual({ name: 'R', x: 0, y: 150 });
  });
});

describe('bakeTerrain', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bake-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('writes tiles, obstacles.json and meta.json deterministically', () => {
    const w = 300, h = 70; // 750 m x 175 m
    const elev = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) elev[y * w + x] = 100 + 10 * Math.sin(x / 30) + y * 0.05;
    const meta = bakeTerrain({ elev, w, h, features: feats, outDir: dir });
    expect(meta).toEqual({ maxZoom: 1, metresPerPixelAtMax: 2.5, widthPx: 300, heightPx: 70 });
    expect(JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))).toEqual(meta);
    const ob = JSON.parse(readFileSync(join(dir, 'obstacles.json'), 'utf8'));
    expect(ob).toEqual(featuresToObstacles(feats));
    expect(JSON.parse(readFileSync(join(dir, 'places.json'), 'utf8'))).toEqual(featurePlaces(feats));
    expect(readdirSync(join(dir, 'z0')).sort()).toEqual(['0_0.png']);
    expect(readdirSync(join(dir, 'z1')).sort()).toEqual(['0_0.png', '1_0.png']);
    const thumb = PNG.sync.read(readFileSync(join(dir, 'thumbnail.png')));
    expect([thumb.width, thumb.height]).toEqual([150, 35]);
    const png = PNG.sync.read(readFileSync(join(dir, 'z1', '0_0.png')));
    expect([png.width, png.height]).toEqual([256, 256]);
    expect(png.data[3]).toBe(255);
    expect(existsSync(join(dir, 'z1', '1_1.png'))).toBe(false);
    // dem-fix (60..90 m x 0..20 m) did not mutate the caller's DEM
    expect(elev[4 * w + 30]).toBeCloseTo(100 + 10 * Math.sin(1) + 0.2, 4);
    const first = readFileSync(join(dir, 'z1', '0_0.png'));
    bakeTerrain({ elev, w, h, features: feats, outDir: dir });
    expect(readFileSync(join(dir, 'z1', '0_0.png')).equals(first)).toBe(true);
  });
});
