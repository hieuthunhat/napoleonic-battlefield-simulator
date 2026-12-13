import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { afterAll, describe, expect, it } from 'vitest';
import { TERRAIN } from '../../src/render/palette';
import { getPx, hexRgb } from '../../tools/terrain/raster';
import {
  bakeTerrain, checkFeatureIds, checkNoData, conditionDsm, DEM_MARGIN, demWindow, featurePlaces, featuresToObstacles, inRings,
  paintTerrain, type MetreFeature,
} from '../../tools/terrain/bake';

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

describe('DEM preparation (CLI)', () => {
  // A 1° tile of 3600x3600 PixelIsPoint samples with its NW corner at 51N 4E, like Copernicus GLO-30.
  const geo = { ox: 4, oy: 51, rx: 1 / 3600, ry: -1 / 3600, half: 0, dw: 3600, dh: 3600 };

  it('takes a window round the extent, with a margin clamped to the tile', () => {
    const win = demWindow([[4.377, 50.696], [4.4706, 50.696], [4.377, 50.651], [4.4706, 50.651]], geo);
    expect(DEM_MARGIN).toBeGreaterThanOrEqual(12); // ≥ the conditioning's reach (3+3+1+1+3) + bilinear
    expect(win.i0).toBe(Math.floor(0.377 * 3600) - DEM_MARGIN);
    expect(win.j0).toBe(Math.floor((51 - 50.696) * 3600) - DEM_MARGIN);
    expect(win.i0 + win.w).toBeGreaterThan(0.4706 * 3600 + DEM_MARGIN);
    expect(win.j0 + win.h).toBeGreaterThan((51 - 50.651) * 3600 + DEM_MARGIN);
    const edge = demWindow([[4.0, 51.0], [4.01, 50.99]], geo);
    expect([edge.i0, edge.j0]).toEqual([0, 0]);
  });

  it('refuses an extent outside the DEM with a clear message', () => {
    expect(() => demWindow([[3.99, 50.7], [4.05, 50.65]], geo)).toThrow(/falls outside the DEM \(lon 4\.0000\.\.4\.9997/);
    expect(() => demWindow([[4.4, 51.01], [4.5, 50.9]], geo)).toThrow(/download or merge a tile/);
  });

  it('refuses nodata in the window', () => {
    const win = { i0: 100, j0: 200, w: 3, h: 2 };
    expect(() => checkNoData([1, 2, 3, 4, 5, 6], win, -32767, geo)).not.toThrow();
    expect(() => checkNoData([1, 2, 3, 4, -32767, 6], win, -32767, geo)).toThrow(/1 nodata sample\(s\).*lon 4\.0281, lat 50\.9442/);
    expect(() => checkNoData([1, NaN, 3, 4, 5, -9999], win, null, geo)).toThrow(/2 nodata sample/);
  });

  it('point in polygon (even-odd, holes)', () => {
    const outer: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const hole: [number, number][] = [[4, 4], [6, 4], [6, 6], [4, 6]];
    expect(inRings([outer], 2, 2)).toBe(true);
    expect(inRings([outer, hole], 5, 5)).toBe(false);
    expect(inRings([outer], 11, 5)).toBe(false);
  });

  it('strips narrow bumps (houses, trees) and pits (cuttings) but keeps a broad ridge', () => {
    const w = 60, h = 40;
    const ridge = (x: number) => 100 + 20 * Math.exp(-(((x - 30) / 12) ** 2));
    const g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = ridge(x);
    g[20 * w + 10] += 25; // a house / tree clump on the slope
    for (let y = 0; y < h; y++) g[y * w + 45] -= 8; // a narrow road cutting
    const clean = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) clean[y * w + x] = ridge(x);
    const c = conditionDsm(g, w, h), c0 = conditionDsm(clean, w, h);
    expect(Math.abs(c[20 * w + 10] - c0[20 * w + 10])).toBeLessThan(0.5); // bump gone
    expect(Math.abs(c[20 * w + 45] - c0[20 * w + 45])).toBeLessThan(2); // most of the 8 m cutting filled (it sits on a slope)
    expect(c0[20 * w + 30]).toBeGreaterThan(ridge(30) - 3); // crest kept within a few metres
    expect(Math.abs(c0[20 * w + 15] - ridge(15))).toBeLessThan(1.5); // slopes barely move
    expect(() => conditionDsm(g, w, h + 1)).toThrow(/grid length/);
  });
});

describe('dem-fix applied once', () => {
  const w = 80, h = 60;
  const elev = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) elev[y * w + x] = 100 + x * 0.3 + 5 * Math.sin(y / 7);
  const fix: MetreFeature = { kind: 'dem-fix', geom: 'polygon', parts: [[[50, 50], [130, 50], [130, 110], [50, 110]]], props: { elevation: 90 } };
  const same = (a: { data: Uint8Array }, b: { data: Uint8Array }) => Buffer.from(a.data).equals(Buffer.from(b.data));

  it('demFixApplied: the already-flattened DEM is not flattened again (no hard-edged step)', () => {
    const skipped = paintTerrain(elev, w, h, [fix], { demFixApplied: true });
    const without = paintTerrain(elev, w, h, []);
    expect(same(skipped, without)).toBe(true);
  });

  it('by default (fixtures, synthetic DEM) the dem-fix is still applied', () => {
    expect(same(paintTerrain(elev, w, h, [fix]), paintTerrain(elev, w, h, []))).toBe(false);
  });
});

describe('feature ids', () => {
  const f = (id?: string) => ({ geometry: null, properties: id === undefined ? {} : { id } });
  it('accepts unique ids and features without one', () => {
    expect(() => checkFeatureIds({ features: [f('a'), f('b'), f(), f()] })).not.toThrow();
  });
  it('refuses duplicate ids, naming them', () => {
    expect(() => checkFeatureIds({ features: [f('a'), f('b'), f('a'), f('b'), f('c')] })).toThrow(/duplicate feature id\(s\): a, b/);
  });
});

describe('water and earthwork features', () => {
  const w = 80, h = 60; // 200 m x 150 m
  const elev = new Float32Array(w * h).fill(100);
  const pond: MetreFeature = {
    kind: 'water', geom: 'polygon', parts: [[[50, 50], [110, 50], [110, 90], [50, 90]]], props: { id: 'pond' },
  };
  const bank: MetreFeature = {
    kind: 'earthwork', geom: 'line', parts: [[[20, 120], [180, 120]]], props: { id: 'redoubt' },
  };
  const grass = new Set(TERRAIN.grass.map((c) => hexRgb(c).join(',')));
  const rgb = (r: ReturnType<typeof paintTerrain>, x: number, y: number) => getPx(r, x, y).slice(0, 3).join(',');

  it('water: a polygon obstacle in polys, painted in the water colour', () => {
    const ob = featuresToObstacles([pond]);
    expect(ob.rects).toEqual([]);
    expect(ob.polys).toEqual([[[50, 50], [110, 50], [110, 90], [50, 90]]]);
    const r = paintTerrain(elev, w, h, [pond]);
    // centre of the pond: (80, 70) m = (32, 28) px
    const water = new Set([TERRAIN.water, TERRAIN.waterLight].map((c) => hexRgb(c).join(',')));
    let wet = 0;
    for (let y = 22; y < 34; y++) for (let x = 22; x < 42; x++) if (water.has(rgb(r, x, y))) wet++;
    expect(wet).toBeGreaterThan(12 * 20 * 0.8);
    expect(grass.has(rgb(r, 5, 5))).toBe(true); // outside untouched
  });

  it('water: a closing vertex is dropped from the obstacle ring', () => {
    const closed: MetreFeature = { ...pond, parts: [[[50, 50], [110, 50], [110, 90], [50, 90], [50, 50]]] };
    expect(featuresToObstacles([closed]).polys).toEqual([[[50, 50], [110, 50], [110, 90], [50, 90]]]);
  });

  it('earthwork: paints a non-grass bank and is not an obstacle', () => {
    expect(featuresToObstacles([bank])).toEqual({ rects: [], polys: [] });
    const r = paintTerrain(elev, w, h, [bank]);
    // line at y = 120 m = 48 px; default 6 m wide = 2.4 px each side
    let painted = 0;
    for (let y = 45; y < 52; y++) for (let x = 10; x < 70; x++) if (!grass.has(rgb(r, x, y))) painted++;
    expect(painted).toBeGreaterThan(60 * 2.5); // bank, inner slope and ditch rows
    // the line runs east, so its left (enemy side) is north: light bank north, dark ditch south
    const north = rgb(r, 40, 47), south = rgb(r, 40, 49);
    expect(north).not.toBe(south);
    const lum = (c: string) => c.split(',').map(Number).reduce((a, b) => a + b, 0);
    expect(lum(north)).toBeGreaterThan(lum(south));
    expect(grass.has(rgb(r, 40, 30))).toBe(true);
    // the ditch is in front of the parapet (enemy side): darker than the bank face
    expect(lum(rgb(r, 40, 46))).toBeLessThan(lum(north));
  });

  it('water: passable (frozen) ponds are painted but not obstacles', () => {
    const ice: MetreFeature = { ...pond, props: { id: 'ice', passable: true } };
    expect(featuresToObstacles([ice])).toEqual({ rects: [], polys: [] });
  });

  it('earthwork widthM widens the bank', () => {
    const count = (f: MetreFeature) => {
      const r = paintTerrain(elev, w, h, [f]);
      let n = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!grass.has(rgb(r, x, y))) n++;
      return n;
    };
    expect(count({ ...bank, props: { widthM: 15 } })).toBeGreaterThan(count(bank));
  });
});
