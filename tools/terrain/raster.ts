/**
 * Pixel operations for the terrain bake, on a plain RGBA buffer (no canvas in Node).
 * Ported from the prototype's `bake()`, `road()`, `forest()`/`tree()`, `bld()`, `wall()`
 * (docs/prototype/waterloo-replay-prototype.html). All coordinates are pixels of the
 * finest grid (2.5 m/px); a pixel (x, y) covers [x, x+1) × [y, y+1). Everything is seeded.
 */
import { CROPS, TERRAIN, type Crop } from '../../src/render/palette';
import { hash2, mulberry32 } from '../../src/sim/hash';

export interface Raster {
  w: number;
  h: number;
  data: Uint8Array;
}
export type Pt = [number, number];
export type RGB = [number, number, number];

export const TILE = 256;

// ---------- basics ----------

export const createRaster = (w: number, h: number): Raster => ({ w, h, data: new Uint8Array(w * h * 4) });

export const hexRgb = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

export const getPx = (r: Raster, x: number, y: number): [number, number, number, number] => {
  const o = (y * r.w + x) * 4;
  return [r.data[o], r.data[o + 1], r.data[o + 2], r.data[o + 3]];
};

const set = (r: Raster, x: number, y: number, c: RGB): void => {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= r.w || y >= r.h) return;
  const o = (y * r.w + x) * 4;
  r.data[o] = c[0]; r.data[o + 1] = c[1]; r.data[o + 2] = c[2]; r.data[o + 3] = 255;
};

/** Blend black at `alpha` (0..1) over an existing pixel; the prototype's '#00000040' shadow. */
const darken = (r: Raster, x: number, y: number, alpha: number): void => {
  if (x < 0 || y < 0 || x >= r.w || y >= r.h) return;
  const o = (y * r.w + x) * 4;
  for (let k = 0; k < 3; k++) r.data[o + k] = Math.round(r.data[o + k] * (1 - alpha));
  r.data[o + 3] = Math.max(r.data[o + 3], Math.round(255 * alpha));
};

/** The prototype's `T(c, x, y, w, h)` fillRect. */
const rect = (r: Raster, x: number, y: number, w: number, h: number, c: RGB): void => {
  x |= 0; y |= 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(r, x + i, y + j, c);
};

const C = {
  grass: TERRAIN.grass.map(hexRgb),
  hedge: hexRgb(TERRAIN.hedge),
  hedgeDark: hexRgb(TERRAIN.hedgeDark),
  water: hexRgb(TERRAIN.water),
  waterLight: hexRgb(TERRAIN.waterLight),
  waterEdge: hexRgb(TERRAIN.waterEdge),
  marsh: TERRAIN.marsh.map(hexRgb),
  marshWater: hexRgb(TERRAIN.marshWater),
  treeShadow: hexRgb(TERRAIN.treeShadow),
  treeDark: hexRgb(TERRAIN.treeDark),
  tree: hexRgb(TERRAIN.tree),
  treeMid: hexRgb(TERRAIN.treeMid),
  treeHi: hexRgb(TERRAIN.treeHi),
  treeSpeck: hexRgb(TERRAIN.treeSpeck),
  wall: hexRgb(TERRAIN.wall),
  courtyard: hexRgb(TERRAIN.courtyard),
  roofTile: TERRAIN.roofTile.map(hexRgb),
  roofTileRidge: hexRgb(TERRAIN.roofTileRidge),
  roofSlate: TERRAIN.roofSlate.map(hexRgb),
  roofSlateRidge: hexRgb(TERRAIN.roofSlateRidge),
  eave: hexRgb(TERRAIN.eave),
  earthBank: hexRgb(TERRAIN.earthBank),
  earthBankHi: hexRgb(TERRAIN.earthBankHi),
  earthSlope: hexRgb(TERRAIN.earthSlope),
  earthDitch: hexRgb(TERRAIN.earthDitch),
};
const SHADOW_ALPHA = parseInt(TERRAIN.shadow.slice(7, 9), 16) / 255;

// ---------- geometry helpers ----------

/** Even-odd scanline fill over all rings (holes work); calls fn for each pixel whose centre is inside. */
export function fillPolygon(rings: Pt[][], w: number, h: number, fn: (x: number, y: number) => void): void {
  let y0 = Infinity, y1 = -Infinity;
  for (const ring of rings) for (const [, y] of ring) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const ys = Math.max(0, Math.floor(y0)), ye = Math.min(h - 1, Math.ceil(y1));
  const xs: number[] = [];
  for (let y = ys; y <= ye; y++) {
    const cy = y + 0.5;
    xs.length = 0;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if (yi > cy !== yj > cy) xs.push(xi + ((cy - yi) * (xj - xi)) / (yj - yi));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      // pixel centres x+0.5 in [xs[k], xs[k+1])
      const a = Math.max(0, Math.ceil(xs[k] - 0.5)), b = Math.min(w - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
      for (let x = a; x <= b; x++) fn(x, y);
    }
  }
}

const pointInRings = (rings: Pt[][], x: number, y: number): boolean => {
  let ins = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
  }
  return ins;
};

const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
  const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
  let t = l2 > 0 ? ((px - ax) * ex + (py - ay) * ey) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - ex * t, py - ay - ey * t);
};

const ringsDist = (rings: Pt[][], x: number, y: number): number => {
  let d = Infinity;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      d = Math.min(d, segDist(x, y, ring[j][0], ring[j][1], ring[i][0], ring[i][1]));
    }
  }
  return d;
};

const bbox = (rings: Pt[][]): [number, number, number, number] => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ring of rings) {
    for (const [x, y] of ring) {
      if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
    }
  }
  return [x0, y0, x1, y1];
};

/**
 * Paint every pixel whose centre lies within `radius` of the polyline; fn gets the distance and the
 * side of the nearest segment (-1 left, 1 right, 0 on it; left = counter-clockwise of the direction of
 * travel on screen, y south: a line drawn east has its left to the north).
 * Pixels are visited once (the minimum distance over all segments).
 */
function strokePolyline(
  r: Raster, pts: Pt[], radius: number, fn: (x: number, y: number, d: number, side: -1 | 0 | 1) => void,
): void {
  const best = new Map<number, { d: number; side: -1 | 0 | 1 }>();
  for (let s = 0; s + 1 < pts.length; s++) {
    const [ax, ay] = pts[s], [bx, by] = pts[s + 1];
    const xs = Math.max(0, Math.floor(Math.min(ax, bx) - radius)), xe = Math.min(r.w - 1, Math.ceil(Math.max(ax, bx) + radius));
    const ys = Math.max(0, Math.floor(Math.min(ay, by) - radius)), ye = Math.min(r.h - 1, Math.ceil(Math.max(ay, by) + radius));
    for (let y = ys; y <= ye; y++) {
      for (let x = xs; x <= xe; x++) {
        const d = segDist(x + 0.5, y + 0.5, ax, ay, bx, by);
        if (d >= radius) continue;
        const k = y * r.w + x;
        const prev = best.get(k);
        if (prev === undefined || d < prev.d) {
          const cross = (bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax);
          best.set(k, { d, side: cross < 0 ? -1 : cross > 0 ? 1 : 0 });
        }
      }
    }
  }
  for (const [k, { d, side }] of best) fn(k % r.w, Math.floor(k / r.w), d, side);
}

/** The prototype's DDA walk: one point per pixel of length, integer-truncated. */
function walk(pts: Pt[], fn: (x: number, y: number) => void): void {
  for (let s = 0; s + 1 < pts.length; s++) {
    const [a, b] = [pts[s], pts[s + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let k = 0; k <= n; k++) fn((a[0] + ((b[0] - a[0]) * k) / n) | 0, (a[1] + ((b[1] - a[1]) * k) / n) | 0);
  }
}

// ---------- elevation ----------

/**
 * Height span (normalised) the map's main relief (BAND_LO..BAND_HI percentiles) is stretched over:
 * bands 2..6 like the prototype; ground below BAND_LO (deep side valleys) falls to the darker bands 0..1.
 */
const H_SPAN = 1.5;
/**
 * Elevation percentiles that define the main relief, so a deep side valley or a high corner does not
 * flatten the battlefield into one band (Waterloo: p30 ≈ 108 m valley floor, p95 ≈ 134 m crests).
 */
const BAND_LO = 0.3;
const BAND_HI = 0.95;
/** Relief below this (m) is not stretched to the full band range. */
const MIN_RELIEF_M = 10;
/** Metres of elevation per normalised unit for the hillshade term. */
const SLOPE_UNIT_M = 5;

/**
 * The prototype's band formula, verbatim: floor(2 + h*2.6 + light*55 + dither), clamped to the palette.
 * `h` is normalised height, `light` the normalised rise towards the NE neighbour
 * (prototype: light = height(x+1, y-1) - h).
 */
export function bandIndex(h: number, light: number, x: number, y: number): number {
  const i = Math.floor(2 + h * 2.6 + light * 55 + (hash2(x, y) - 0.5) * 0.9);
  return Math.max(0, Math.min(C.grass.length - 1, i));
}

/**
 * Paint elevation bands + hillshade, prototype direction: a pixel whose NE neighbour is higher
 * gets lighter, so SW-facing slopes are lit and NE-facing slopes are darker.
 * Heights are normalised over the map's own typical relief (BAND_LO..BAND_HI percentiles).
 */
export function paintBands(r: Raster, elev: Float32Array, w: number, h: number): void {
  const sorted = Float32Array.from(elev.subarray(0, w * h)).sort();
  const pct = (p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const mn = pct(BAND_LO), mx = pct(BAND_HI);
  const scale = H_SPAN / Math.max(mx - mn, MIN_RELIEF_M);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const e = elev[y * w + x];
      const ne = elev[Math.max(0, y - 1) * w + Math.min(w - 1, x + 1)];
      set(r, x, y, C.grass[bandIndex((e - mn) * scale, (ne - e) / SLOPE_UNIT_M, x, y)]);
    }
  }
}

/** Set the elevation inside the polygon to `elevation` (undo modern earthworks). Mutates `elev`. */
export function applyDemFix(elev: Float32Array, w: number, h: number, rings: Pt[][], elevation: number): void {
  fillPolygon(rings, w, h, (x, y) => { elev[y * w + x] = elevation; });
}

// ---------- features ----------

/** Fields: furrows every 3 px (orient 0 = rows, 1 = columns), ragged 2-px edge as in the prototype. */
export function paintField(r: Raster, rings: Pt[][], crop: Crop, seed: number, orient?: 0 | 1): void {
  const c = CROPS[crop].map(hexRgb);
  const o = orient ?? (hash2(seed, 7) < 0.5 ? 0 : 1);
  const [bx, by] = bbox(rings);
  const fx = Math.floor(bx), fy = Math.floor(by);
  fillPolygon(rings, r.w, r.h, (x, y) => {
    if (ringsDist(rings, x + 0.5, y + 0.5) < 2 && hash2(x, y * 7) < 0.45) return;
    const row = o ? (x - fx) % 3 : (y - fy) % 3;
    set(r, x, y, row === 0 ? c[1] : hash2(x * 3, y) < 0.12 ? c[2] : c[0]);
  });
}

/** Hedge line: broken 1-px dark green, as on the prototype's field edges and hedged road. */
export function paintHedge(r: Raster, pts: Pt[]): void {
  walk(pts, (x, y) => {
    const h = hash2(x, y);
    if (h < 0.7) set(r, x, y, h < 0.45 ? C.hedge : C.hedgeDark);
  });
}

export type RoadKind = 'road' | 'lane' | 'sunken-lane';
const ROADS: Record<RoadKind, { w: number; col: RGB; edge: RGB; hedge: boolean }> = {
  road: { w: 3, col: hexRgb(TERRAIN.road), edge: hexRgb(TERRAIN.roadEdge), hedge: false },
  lane: { w: 2, col: hexRgb(TERRAIN.lane), edge: hexRgb(TERRAIN.laneEdge), hedge: false },
  'sunken-lane': { w: 2, col: hexRgb(TERRAIN.lane), edge: hexRgb(TERRAIN.sunkenEdge), hedge: true },
};

/**
 * Road polyline: `w`-px core in the road colour with 1-px edge each side and 20% edge specks
 * (prototype `road()`, centred). Sunken lanes get dark banks and hedges like the Ohain road.
 */
export function paintRoad(r: Raster, pts: Pt[], kind: RoadKind): void {
  const s = ROADS[kind];
  const core = s.w / 2, edge = core + 1;
  strokePolyline(r, pts, s.hedge ? edge + 1 : edge, (x, y, d) => {
    if (d < core) set(r, x, y, hash2(x * 5, y * 3) < 0.2 ? s.edge : s.col);
    else if (d < edge) set(r, x, y, s.edge);
    else if (hash2(x, y) < 0.6) set(r, x, y, hash2(y, x) < 0.6 ? C.hedge : C.hedgeDark);
  });
}

/** Stream or river: water core with darker banks and a few light glints. */
export function paintWater(r: Raster, pts: Pt[], widthPx: number): void {
  const core = Math.max(1, widthPx) / 2;
  strokePolyline(r, pts, core + 1, (x, y, d) => {
    if (d < core) set(r, x, y, hash2(x * 7, y * 5) < 0.1 ? C.waterLight : C.water);
    else set(r, x, y, C.waterEdge);
  });
}

/** Pond, lake or wide river reach (polygon): water fill, 1-px darker shore, a few light glints. */
export function paintWaterArea(r: Raster, rings: Pt[][]): void {
  fillPolygon(rings, r.w, r.h, (x, y) => {
    if (ringsDist(rings, x + 0.5, y + 0.5) < 1) set(r, x, y, C.waterEdge);
    else set(r, x, y, hash2(x * 7, y * 5) < 0.1 ? C.waterLight : C.water);
  });
}

/**
 * Earthwork (redoubt, flèche, entrenchment) along a polyline, `widthPx` wide: the parapet's lit face in a
 * light earth tone on the line's left (draw the line so its left faces the enemy), the inner slope in a
 * darker earth on the right, and a 1-px dark ditch line beyond it.
 */
export function paintEarthwork(r: Raster, pts: Pt[], widthPx: number): void {
  const hw = Math.max(1, widthPx) / 2;
  strokePolyline(r, pts, hw + 1, (x, y, d, side) => {
    if (side <= 0 && d < hw) set(r, x, y, hash2(x * 5, y * 3) < 0.15 ? C.earthBankHi : C.earthBank);
    else if (side <= 0) set(r, x, y, C.earthDitch); // ditch dug in front of the parapet, enemy side
    else if (d < hw) set(r, x, y, C.earthSlope);
  });
}

/** Marsh: dithered wet greens with standing-water specks, ragged edge. */
export function paintMarsh(r: Raster, rings: Pt[][], seed: number): void {
  fillPolygon(rings, r.w, r.h, (x, y) => {
    if (ringsDist(rings, x + 0.5, y + 0.5) < 2 && hash2(x + seed, y * 7) < 0.5) return;
    const h = hash2(x * 3 + seed, y * 5);
    set(r, x, y, h < 0.15 ? C.marshWater : C.marsh[Math.floor(hash2(x, y + seed) * C.marsh.length)]);
  });
}

/** The prototype's `tree()`: 4×4 crown with shadow below-right and highlights top-left. */
export function paintTree(r: Raster, x: number, y: number, dark: boolean): void {
  x |= 0; y |= 0;
  rect(r, x, y + 1, 4, 3, C.treeShadow);
  rect(r, x - 1, y - 1, 4, 4, dark ? C.treeDark : C.tree);
  rect(r, x - 1, y - 1, 2, 2, C.treeMid);
  rect(r, x - 1, y - 1, 1, 1, C.treeHi);
  if (hash2(x, y) < 0.3) rect(r, x + 1, y, 1, 1, C.treeSpeck);
}

/** Trees per px² of wood, from the prototype's forests (≈260 trees in a 46×28 ellipse). */
const WOOD_DENSITY = 0.06;

/** Wood: seeded random trees inside the polygon, painted north to south (prototype `forest()`). */
export function paintWood(r: Raster, rings: Pt[][], seed: number): void {
  let area = 0;
  fillPolygon(rings, r.w, r.h, () => { area++; });
  const n = Math.round(area * WOOD_DENSITY);
  if (n === 0) return;
  // sample only over the on-map part of the bbox (plus a crown's margin), so a wood crossing the
  // map edge keeps its density: `n` counts only the area inside the raster
  const [bx0, by0, bx1, by1] = bbox(rings);
  const x0 = Math.max(bx0, -2), y0 = Math.max(by0, -2), x1 = Math.min(bx1, r.w + 2), y1 = Math.min(by1, r.h + 2);
  const rnd = mulberry32(seed);
  const pts: Pt[] = [];
  for (let tries = 0; pts.length < n && tries < n * 50; tries++) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
    if (pointInRings(rings, x, y)) pts.push([x, y]);
  }
  pts.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of pts) paintTree(r, x, y, rnd() < 0.4);
}

/** Orchard: trees on a 6-px grid with jitter (prototype Hougoumont orchard). */
export function paintOrchard(r: Raster, rings: Pt[][], seed: number): void {
  const [x0, y0, x1, y1] = bbox(rings);
  for (let y = Math.floor(y0) + 2; y < y1; y += 6) {
    for (let x = Math.floor(x0) + 2; x < x1; x += 6) {
      const tx = x + ((hash2(x + seed, y) * 2) | 0);
      if (pointInRings(rings, tx + 0.5, y + 0.5)) paintTree(r, tx, y, false);
    }
  }
}

/** Collect the pixels of a polygon as a set of y*w+x. */
const pixelSet = (r: Raster, rings: Pt[][]): Set<number> => {
  const s = new Set<number>();
  fillPolygon(rings, r.w, r.h, (x, y) => s.add(y * r.w + x));
  return s;
};

/**
 * Building (prototype `bld()`): shadow 1 px right/below, alternating roof rows, ridge row
 * at mid-height, dark eave on the bottom row. Works for any polygon; rows follow the bbox.
 */
export function paintBuilding(r: Raster, rings: Pt[][], slate: boolean): void {
  const s = pixelSet(r, rings);
  if (s.size === 0) return;
  let top = Infinity, bot = -Infinity;
  for (const k of s) { const y = Math.floor(k / r.w); if (y < top) top = y; if (y > bot) bot = y; }
  const ridge = top + ((bot - top + 1) >> 1);
  for (const k of s) {
    const x = k % r.w, y = Math.floor(k / r.w);
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]] as const) {
      const nx = x + dx, ny = y + dy;
      if (nx < r.w && ny < r.h && !s.has(ny * r.w + nx)) darken(r, nx, ny, SHADOW_ALPHA);
    }
  }
  const rows = slate ? C.roofSlate : C.roofTile;
  for (const k of s) {
    const x = k % r.w, y = Math.floor(k / r.w);
    const below = y + 1 >= r.h || !s.has(k + r.w);
    const c = below ? C.eave : y === ridge ? (slate ? C.roofSlateRidge : C.roofTileRidge) : rows[(y - top) % 2];
    set(r, x, y, c);
  }
}

/** Walled farm (prototype `wall()` on a polygon): courtyard fill with a 1-px wall outline. */
export function paintWalledFarm(r: Raster, rings: Pt[][]): void {
  const s = pixelSet(r, rings);
  for (const k of s) {
    const x = k % r.w, y = Math.floor(k / r.w);
    const edge = x === 0 || y === 0 || x === r.w - 1 || y === r.h - 1 ||
      !s.has(k - 1) || !s.has(k + 1) || !s.has(k - r.w) || !s.has(k + r.w);
    set(r, x, y, edge ? C.wall : C.courtyard);
  }
}

/** Free-standing wall: 1-px line in the wall colour. */
export function paintWall(r: Raster, pts: Pt[]): void {
  walk(pts, (x, y) => set(r, x, y, C.wall));
}

// ---------- tiles ----------

/** Smallest N with ceil(w/2^N) ≤ 256 and ceil(h/2^N) ≤ 256. */
export function maxZoomFor(w: number, h: number): number {
  let n = 0;
  while (Math.ceil(w / 2 ** n) > TILE || Math.ceil(h / 2 ** n) > TILE) n++;
  return n;
}

/** 2× box downsample (ceil size); partial blocks at the right/bottom edge average what exists. */
export function downsample2x(r: Raster): Raster {
  const out = createRaster(Math.ceil(r.w / 2), Math.ceil(r.h / 2));
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const acc = [0, 0, 0, 0];
      let n = 0;
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 2; i++) {
          const sx = x * 2 + i, sy = y * 2 + j;
          if (sx >= r.w || sy >= r.h) continue;
          const o = (sy * r.w + sx) * 4;
          for (let k = 0; k < 4; k++) acc[k] += r.data[o + k];
          n++;
        }
      }
      const o = (y * out.w + x) * 4;
      for (let k = 0; k < 4; k++) out.data[o + k] = Math.round(acc[k] / n);
    }
  }
  return out;
}

/** levels[z] for z = 0..N; levels[N] is the input raster itself. */
export function buildPyramid(r: Raster): Raster[] {
  const n = maxZoomFor(r.w, r.h);
  const levels: Raster[] = new Array(n + 1);
  levels[n] = r;
  for (let z = n - 1; z >= 0; z--) levels[z] = downsample2x(levels[z + 1]);
  return levels;
}

/** Cut into 256×256 tiles; edge tiles are padded with transparent pixels. */
export function cutTiles(r: Raster): { tx: number; ty: number; tile: Raster }[] {
  const out: { tx: number; ty: number; tile: Raster }[] = [];
  for (let ty = 0; ty < Math.ceil(r.h / TILE); ty++) {
    for (let tx = 0; tx < Math.ceil(r.w / TILE); tx++) {
      const tile = createRaster(TILE, TILE);
      const x0 = tx * TILE, y0 = ty * TILE;
      const cw = Math.min(TILE, r.w - x0), ch = Math.min(TILE, r.h - y0);
      for (let y = 0; y < ch; y++) {
        const src = ((y0 + y) * r.w + x0) * 4;
        tile.data.set(r.data.subarray(src, src + cw * 4), y * TILE * 4);
      }
      out.push({ tx, ty, tile });
    }
  }
  return out;
}
