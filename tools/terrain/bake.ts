/**
 * Terrain bake: DEM + period features (metres) → pixel-art tile pyramid, obstacles, meta.
 *
 *   npm run bake -- <battleId>
 *
 * reads public/battles/<id>/battle.json + features.geojson and data-src/<id>/dem.tif and
 * writes public/battles/<id>/terrain/. `bakeTerrain` itself does no file reading, so tests
 * and fixtures can feed it a synthetic DEM.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import { CROPS, type Crop } from '../../src/render/palette';
import { hashString } from '../../src/sim/hash';
import type { Obstacles } from '../../src/sim/overlap';
import {
  applyDemFix, buildPyramid, createRaster, cutTiles, paintBands, paintBuilding, paintField, paintHedge,
  paintEarthwork, paintMarsh, paintOrchard, paintRoad, paintWall, paintWalledFarm, paintWater, paintWaterArea, paintWood,
  type Pt, type Raster,
} from './raster';
import { battleProjection } from './projection';

export const M_PER_PX = 2.5;
/** Free-standing and farm walls as obstacles: thickness in metres. */
const WALL_THICK_M = 1;
const STREAM_WIDTH_M = 4;
const RIVER_WIDTH_M = 10;
/** Earthwork (redoubt, flèche) bank width when the feature has no `widthM`. */
const EARTHWORK_WIDTH_M = 6;

export type FeatureKind =
  | 'building' | 'walled-farm' | 'wall'
  | 'wood' | 'orchard' | 'hedge'
  | 'road' | 'lane' | 'sunken-lane'
  | 'stream' | 'river' | 'marsh'
  /** pond, lake or wide river reach as a polygon: painted as water, an obstacle */
  | 'water'
  /** redoubt / flèche bank (line, left side faces the enemy): painted, passable */
  | 'earthwork'
  | 'field' | 'dem-fix'
  /** label only: not painted, not an obstacle; its name goes to places.json */
  | 'place';

/**
 * A feature in battle metres (x east, y south of the NW origin). `parts` are polygon rings
 * (all rings of all polygons, filled even-odd so holes work) or polyline parts.
 */
export interface MetreFeature {
  kind: FeatureKind | string;
  geom: 'polygon' | 'line';
  parts: Pt[][];
  props: Record<string, unknown>;
}

export interface TerrainMeta {
  maxZoom: number;
  metresPerPixelAtMax: number;
  widthPx: number;
  heightPx: number;
}

const toPx = (parts: Pt[][]): Pt[][] => parts.map((p) => p.map(([x, y]) => [x / M_PER_PX, y / M_PER_PX] as Pt));
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const seedOf = (f: MetreFeature, i: number): number =>
  hashString(typeof f.props.id === 'string' ? f.props.id : `${f.kind}:${i}`);

// ---------- obstacles ----------

/** Open ring (drop a closing vertex equal to the first). */
const openRing = (ring: Pt[]): Pt[] =>
  ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
    ? ring.slice(0, -1)
    : ring;

/** [x0,y0,x1,y1] if the ring is an axis-aligned rectangle, else null. */
function asRect(ring: Pt[]): [number, number, number, number] | null {
  const r = openRing(ring);
  if (r.length !== 4) return null;
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = r[i], [bx, by] = r[(i + 1) % 4];
    if (ax !== bx && ay !== by) return null;
  }
  const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return x0 < x1 && y0 < y1 ? [x0, y0, x1, y1] : null;
}

/** Octagon circumscribing a disc of radius r at (x, y): fills the wedge at a polyline bend. */
const joinPoly = (x: number, y: number, r: number): [number, number][] => {
  const R = r / Math.cos(Math.PI / 8);
  return Array.from({ length: 8 }, (_, k) => {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    return [x + Math.cos(a) * R, y + Math.sin(a) * R] as [number, number];
  });
};

/**
 * One quad per segment, `width` metres wide, centred on the line, plus a join octagon at each
 * interior vertex (every vertex when `closed`) so bends leave no unblocked wedge.
 */
function bufferLine(pts: Pt[], width: number, closed = false): [number, number][][] {
  const out: [number, number][][] = [];
  const hw = width / 2;
  const line = closed ? [...pts, pts[0]] : pts;
  for (let s = 0; s + 1 < line.length; s++) {
    const [ax, ay] = line[s], [bx, by] = line[s + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len === 0) continue;
    const nx = (-(by - ay) / len) * hw, ny = ((bx - ax) / len) * hw;
    out.push([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]);
  }
  const joins = closed ? pts : pts.slice(1, -1);
  for (const [x, y] of joins) out.push(joinPoly(x, y, hw));
  return out;
}

/**
 * Buildings → rect/poly footprints. Walled farms → their perimeter walls only (thin polys),
 * so a garrison can stand inside. Walls → thin polys. Rivers → buffered polys. Water polygons (ponds,
 * wide rivers) → their rings as polys, unless `passable: true` (ice). Woods, hedges, streams, marsh, fields, roads and earthworks
 * (a garrison stands on them and a storming column reaches it) are passable.
 */
export function featuresToObstacles(features: MetreFeature[]): Obstacles {
  const ob: Obstacles = { rects: [], polys: [] };
  for (const f of features) {
    if (f.kind === 'water' && f.geom === 'polygon') {
      if (f.props.passable === true) continue; // frozen pond crossed on the ice (Austerlitz)
      for (const ring of f.parts) ob.polys.push(openRing(ring).map(([x, y]) => [x, y]));
    } else if (f.kind === 'building' && f.geom === 'polygon') {
      for (const ring of f.parts) {
        const rc = asRect(ring);
        if (rc) ob.rects.push(rc);
        else ob.polys.push(openRing(ring).map(([x, y]) => [x, y]));
      }
    } else if (f.kind === 'walled-farm' || f.kind === 'wall') {
      for (const part of f.parts) {
        if (f.geom === 'polygon') ob.polys.push(...bufferLine(openRing(part), WALL_THICK_M, true));
        else ob.polys.push(...bufferLine(part, WALL_THICK_M));
      }
    } else if (f.kind === 'river') {
      for (const part of f.parts) ob.polys.push(...bufferLine(part, num(f.props.widthM, RIVER_WIDTH_M)));
    }
  }
  return ob;
}

// ---------- place names ----------

/** A map label for a named feature (props.name), in battle metres: terrain/places.json. */
export interface Place {
  name: string;
  x: number;
  y: number;
}

/** The point halfway along a polyline's length. */
function midpointAlong(pts: Pt[]): Pt {
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(d);
    total += d;
  }
  let rest = total / 2;
  for (let i = 1; i < pts.length; i++) {
    const d = seg[i - 1];
    if (rest <= d && d > 0) {
      const f = rest / d;
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
    }
    rest -= d;
  }
  return pts[pts.length - 1];
}

const lineLength = (pts: Pt[]): number =>
  pts.reduce((a, p, i) => (i === 0 ? 0 : a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])), 0);

/**
 * Named features → labels. Polygons: the centre of their bounding box. Lines (roads, streams): the
 * point halfway along the longest part, so the label sits on the line.
 */
export function featurePlaces(features: MetreFeature[]): Place[] {
  const out: Place[] = [];
  for (const f of features) {
    const name = typeof f.props.name === 'string' ? f.props.name.trim() : '';
    if (!name) continue;
    if (f.geom === 'line') {
      let longest: Pt[] | undefined, len = -1;
      for (const part of f.parts) {
        const l = lineLength(part);
        if (part.length > 0 && l > len) { len = l; longest = part; }
      }
      if (longest) {
        const [x, y] = midpointAlong(longest);
        out.push({ name, x, y });
      }
      continue;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const part of f.parts) {
      for (const [x, y] of part) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
    if (x0 <= x1) out.push({ name, x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
  }
  return out;
}

// ---------- bake ----------

/**
 * Paint everything onto one raster at 2.5 m/px. `elev` is not mutated. `demFixApplied`: the caller already
 * flattened the dem-fix polygons into `elev` (the CLI does it before smoothing), so they are not re-applied:
 * a second, hard-edged flattening on top of the smoothed surface would leave a visible step.
 */
export function paintTerrain(
  elev: Float32Array, w: number, h: number, features: MetreFeature[], opts: { demFixApplied?: boolean } = {},
): Raster {
  const e = new Float32Array(elev);
  for (const f of features) {
    if (!opts.demFixApplied && f.kind === 'dem-fix' && f.geom === 'polygon' && typeof f.props.elevation === 'number') {
      applyDemFix(e, w, h, toPx(f.parts), f.props.elevation);
    }
  }
  const r = createRaster(w, h);
  paintBands(r, e, w, h);
  const indexed = features.map((f, i) => ({ f, seed: seedOf(f, i), px: toPx(f.parts) }));
  const each = (kinds: string[], fn: (x: (typeof indexed)[number]) => void): void => {
    for (const x of indexed) if (kinds.includes(x.f.kind)) fn(x);
  };
  each(['field'], ({ f, seed, px }) => {
    const crop = (typeof f.props.crop === 'string' && f.props.crop in CROPS ? f.props.crop : 'pasture') as Crop;
    if (f.geom === 'polygon') paintField(r, px, crop, seed);
  });
  each(['hedge'], ({ px }) => px.forEach((p) => paintHedge(r, p)));
  each(['marsh'], ({ f, seed, px }) => { if (f.geom === 'polygon') paintMarsh(r, px, seed); });
  each(['water'], ({ f, px }) => { if (f.geom === 'polygon') paintWaterArea(r, px); });
  each(['stream', 'river'], ({ f, px }) => {
    const wm = num(f.props.widthM, f.kind === 'river' ? RIVER_WIDTH_M : STREAM_WIDTH_M);
    px.forEach((p) => paintWater(r, p, wm / M_PER_PX));
  });
  each(['road', 'lane', 'sunken-lane'], ({ f, px }) => px.forEach((p) => paintRoad(r, p, f.kind as 'road')));
  each(['earthwork'], ({ f, px }) => {
    if (f.geom !== 'line') return;
    const wm = num(f.props.widthM, EARTHWORK_WIDTH_M);
    px.forEach((p) => paintEarthwork(r, p, wm / M_PER_PX));
  });
  each(['wood', 'orchard'], ({ f, seed, px }) => {
    if (f.geom !== 'polygon') return;
    if (f.kind === 'wood') paintWood(r, px, seed);
    else paintOrchard(r, px, seed);
  });
  each(['walled-farm', 'wall'], ({ f, px }) => {
    if (f.geom === 'polygon') paintWalledFarm(r, px);
    else px.forEach((p) => paintWall(r, p));
  });
  each(['building'], ({ f, px }) => { if (f.geom === 'polygon') paintBuilding(r, px, f.props.roof === 'slate'); });
  return r;
}

const writePng = (path: string, r: Raster): void => {
  const png = new PNG({ width: r.w, height: r.h });
  png.data = Buffer.from(r.data.buffer, r.data.byteOffset, r.data.byteLength);
  writeFileSync(path, PNG.sync.write(png));
};

/**
 * Bake the terrain into outDir: z{0..N}/{tx}_{ty}.png, obstacles.json, places.json, meta.json, and
 * thumbnail.png (the whole map at z0, unpadded, for the battle-select card).
 */
export function bakeTerrain(opts: {
  elev: Float32Array; w: number; h: number; features: MetreFeature[]; outDir: string; demFixApplied?: boolean;
}): TerrainMeta {
  const { elev, w, h, features, outDir } = opts;
  if (elev.length !== w * h) throw new Error(`elev length ${elev.length} != ${w}x${h}`);
  const levels = buildPyramid(paintTerrain(elev, w, h, features, { demFixApplied: opts.demFixApplied }));
  const maxZoom = levels.length - 1;
  for (let z = 0; z <= maxZoom; z++) {
    const dir = join(outDir, `z${z}`);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const { tx, ty, tile } of cutTiles(levels[z])) writePng(join(dir, `${tx}_${ty}.png`), tile);
  }
  writePng(join(outDir, 'thumbnail.png'), levels[0]);
  const meta: TerrainMeta = { maxZoom, metresPerPixelAtMax: M_PER_PX, widthPx: w, heightPx: h };
  writeFileSync(join(outDir, 'obstacles.json'), JSON.stringify(featuresToObstacles(features)));
  writeFileSync(join(outDir, 'places.json'), JSON.stringify(featurePlaces(features)));
  writeFileSync(join(outDir, 'meta.json'), JSON.stringify(meta, null, 2));
  return meta;
}

// ---------- DEM preparation ----------

/** DEM georeferencing: origin, resolution (deg), sample-centre offset (0 PixelIsPoint, 0.5 PixelIsArea), size. */
export interface DemGeo {
  ox: number; oy: number; rx: number; ry: number; half: number; dw: number; dh: number;
}
/** A window of DEM samples: [i0, i0+w) × [j0, j0+h). */
export interface DemWindow {
  i0: number; j0: number; w: number; h: number;
}

/** Opening radius (samples): bumps narrower than ~(2r+1)×30 m ≈ 210 m (houses, tree belts, copses) are removed. */
const DSM_OPEN_R = 3;
/** Closing radius (samples): pits narrower than ~90 m (road cuttings) are filled. */
const DSM_CLOSE_R = 1;
/** Box-blur passes of radius 1 afterwards (≈ Gaussian σ 42 m): rounds the square filter's corners. */
const DSM_BLUR_PASSES = 3;
/**
 * Extra samples read around the extent so the smoothing and the bilinear edge have real neighbours:
 * the conditioning's full reach (opening 2r, closing 2r, one per blur pass) plus one for bilinear.
 */
export const DEM_MARGIN = 2 * DSM_OPEN_R + 2 * DSM_CLOSE_R + DSM_BLUR_PASSES + 1;

/**
 * The DEM samples covering the extent's corners (lon/lat), plus a margin clamped to the raster.
 * Throws if the extent itself is not inside the DEM, e.g. the wrong tile was downloaded.
 */
export function demWindow(corners: Pt[], g: DemGeo): DemWindow {
  const fis = corners.map(([lon]) => (lon - g.ox) / g.rx - g.half);
  const fjs = corners.map(([, lat]) => (lat - g.oy) / g.ry - g.half);
  const a = Math.floor(Math.min(...fis)), b = Math.ceil(Math.max(...fis));
  const c = Math.floor(Math.min(...fjs)), d = Math.ceil(Math.max(...fjs));
  if (a < 0 || c < 0 || b > g.dw - 1 || d > g.dh - 1) {
    const lons = corners.map((p) => p[0]), lats = corners.map((p) => p[1]);
    const lon0 = g.ox + g.half * g.rx, lat0 = g.oy + g.half * g.ry;
    const lon1 = lon0 + (g.dw - 1) * g.rx, lat1 = lat0 + (g.dh - 1) * g.ry;
    const f = (v: number): string => v.toFixed(4);
    throw new Error(
      `battle extent (lon ${f(Math.min(...lons))}..${f(Math.max(...lons))}, lat ${f(Math.min(...lats))}..${f(Math.max(...lats))}) ` +
      `falls outside the DEM (lon ${f(Math.min(lon0, lon1))}..${f(Math.max(lon0, lon1))}, ` +
      `lat ${f(Math.min(lat0, lat1))}..${f(Math.max(lat0, lat1))}): download or merge a tile that covers it`,
    );
  }
  const i0 = Math.max(0, a - DEM_MARGIN), j0 = Math.max(0, c - DEM_MARGIN);
  const i1 = Math.min(g.dw - 1, b + DEM_MARGIN), j1 = Math.min(g.dh - 1, d + DEM_MARGIN);
  return { i0, j0, w: i1 - i0 + 1, h: j1 - j0 + 1 };
}

/** Throws if any sample in the window is nodata (the GDAL nodata value, NaN, or below -1000 m). */
export function checkNoData(grid: ArrayLike<number>, win: DemWindow, noData: number | null, g: Omit<DemGeo, 'dw' | 'dh'>): void {
  let bad = 0, first = -1;
  for (let k = 0; k < grid.length; k++) {
    const v = grid[k];
    if (!Number.isFinite(v) || v === noData || v < -1000) {
      bad++;
      if (first < 0) first = k;
    }
  }
  if (bad === 0) return;
  const i = win.i0 + (first % win.w), j = win.j0 + Math.floor(first / win.w);
  const lon = g.ox + (i + g.half) * g.rx, lat = g.oy + (j + g.half) * g.ry;
  throw new Error(
    `DEM has ${bad} nodata sample(s) in the battle extent (first at lon ${lon.toFixed(4)}, lat ${lat.toFixed(4)}): ` +
    'fill the void or use another tile',
  );
}

/** Even-odd point-in-polygon over all rings. */
export function inRings(rings: Pt[][], x: number, y: number): boolean {
  let ins = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
  }
  return ins;
}

/** Separable square min/max/mean filter of radius r (edge samples are clamped). */
function filter2d(src: Float32Array, w: number, h: number, r: number, op: 'min' | 'max' | 'mean'): Float32Array {
  const pass = (a: Float32Array, horiz: boolean): Float32Array => {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = op === 'min' ? Infinity : op === 'max' ? -Infinity : 0;
        for (let d = -r; d <= r; d++) {
          const v = horiz ? a[y * w + Math.max(0, Math.min(w - 1, x + d))] : a[Math.max(0, Math.min(h - 1, y + d)) * w + x];
          acc = op === 'min' ? Math.min(acc, v) : op === 'max' ? Math.max(acc, v) : acc + v;
        }
        out[y * w + x] = op === 'mean' ? acc / (2 * r + 1) : acc;
      }
    }
    return out;
  };
  return pass(pass(src, true), false);
}


/**
 * Surface model → bare-earth approximation at the DEM's own resolution: a grey-scale opening strips
 * houses and tree belts, a closing fills narrow cuttings, a light blur removes the 30 m staircase.
 * Broad landforms (ridges, valleys a few hundred metres wide) are kept.
 */
export function conditionDsm(grid: Float32Array, w: number, h: number): Float32Array {
  if (grid.length !== w * h) throw new Error(`grid length ${grid.length} != ${w}x${h}`);
  let g = filter2d(filter2d(grid, w, h, DSM_OPEN_R, 'min'), w, h, DSM_OPEN_R, 'max');
  g = filter2d(filter2d(g, w, h, DSM_CLOSE_R, 'max'), w, h, DSM_CLOSE_R, 'min');
  for (let k = 0; k < DSM_BLUR_PASSES; k++) g = filter2d(g, w, h, 1, 'mean');
  return g;
}

// ---------- CLI ----------

type Ring = [number, number][];
interface GeoFeature {
  geometry: { type: string; coordinates: unknown } | null;
  properties: Record<string, unknown> | null;
}

/** Throws if two features share a `properties.id` (ids seed the dither and are how reviewers refer to features). */
export function checkFeatureIds(fc: { features: GeoFeature[] }): void {
  const seen = new Set<string>(), dup = new Set<string>();
  for (const f of fc.features) {
    const id = f.properties?.id;
    if (typeof id !== 'string') continue;
    if (seen.has(id)) dup.add(id);
    seen.add(id);
  }
  if (dup.size) throw new Error(`features.geojson: duplicate feature id(s): ${[...dup].join(', ')}`);
}

/** GeoJSON (lon/lat) → MetreFeatures via `project([lon, lat]) → [x, y]` metres. */
export function geojsonToMetres(fc: { features: GeoFeature[] }, project: (ll: Pt) => Pt): MetreFeature[] {
  const out: MetreFeature[] = [];
  for (const gf of fc.features) {
    const props = gf.properties ?? {};
    const g = gf.geometry;
    if (!g || typeof props.kind !== 'string') continue;
    const pr = (ring: Ring): Pt[] => ring.map(([lon, lat]) => project([lon, lat]));
    const c = g.coordinates;
    if (g.type === 'Polygon') out.push({ kind: props.kind, geom: 'polygon', parts: (c as Ring[]).map(pr), props });
    else if (g.type === 'MultiPolygon') out.push({ kind: props.kind, geom: 'polygon', parts: (c as Ring[][]).flat().map(pr), props });
    else if (g.type === 'LineString') out.push({ kind: props.kind, geom: 'line', parts: [pr(c as Ring)], props });
    else if (g.type === 'MultiLineString') out.push({ kind: props.kind, geom: 'line', parts: (c as Ring[]).map(pr), props });
  }
  return out;
}

export async function main(battleId: string): Promise<void> {
  const { fromFile } = await import('geotiff');
  const battleDir = resolve('public/battles', battleId);
  const battle = JSON.parse(readFileSync(join(battleDir, 'battle.json'), 'utf8'));
  const { widthM, heightM, utmZone, originLatLon } = battle.extent as {
    widthM: number; heightM: number; utmZone: number; originLatLon: [number, number];
  };
  const proj = battleProjection({ utmZone, originLatLon });
  const project = (ll: Pt): Pt => proj.project(ll);
  const fc = JSON.parse(readFileSync(join(battleDir, 'features.geojson'), 'utf8'));
  checkFeatureIds(fc);
  const features = geojsonToMetres(fc, project);

  // DEM (EPSG:4326 for Copernicus GLO-30, clipped or the whole 1° tile) → bilinear onto the 2.5 m grid.
  const tiff = await fromFile(resolve('data-src', battleId, 'dem.tif'));
  const img = await tiff.getImage();
  const [ox, oy] = img.getOrigin();
  const [rx, ry] = img.getResolution();
  const dw = img.getWidth(), dh = img.getHeight();
  // PixelIsArea (1, default): sample i sits at origin + (i + 0.5) * res; PixelIsPoint (2): at origin + i * res.
  const half = (img.getGeoKeys() as { GTRasterTypeGeoKey?: number } | null)?.GTRasterTypeGeoKey === 2 ? 0 : 0.5;
  const w = Math.ceil(widthM / M_PER_PX), h = Math.ceil(heightM / M_PER_PX);
  const lonLatOf = (x: number, y: number): Pt => proj.inverse([x * M_PER_PX, y * M_PER_PX]);
  const win = demWindow([lonLatOf(0, 0), lonLatOf(w, 0), lonLatOf(0, h), lonLatOf(w, h)], { ox, oy, rx, ry, half, dw, dh });
  const band = (await img.readRasters({ samples: [0], window: [win.i0, win.j0, win.i0 + win.w, win.j0 + win.h] }))[0] as ArrayLike<number>;
  const grid = Float32Array.from(band);
  checkNoData(grid, win, img.getGDALNoData(), { ox, oy, rx, ry, half });
  // Copernicus GLO-30 is a surface model: undo modern earthworks first, then strip trees and houses.
  const sampleMetres = (i: number, j: number): Pt =>
    project([ox + (win.i0 + i + half) * rx, oy + (win.j0 + j + half) * ry]);
  for (const f of features) {
    if (f.kind === 'dem-fix' && f.geom === 'polygon' && typeof f.props.elevation === 'number') {
      for (let j = 0; j < win.h; j++) {
        for (let i = 0; i < win.w; i++) if (inRings(f.parts, ...sampleMetres(i, j))) grid[j * win.w + i] = f.props.elevation;
      }
    }
  }
  const dem = conditionDsm(grid, win.w, win.h);
  const at = (i: number, j: number): number =>
    dem[Math.max(0, Math.min(win.h - 1, j - win.j0)) * win.w + Math.max(0, Math.min(win.w - 1, i - win.i0))];
  const elev = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [lon, lat] = lonLatOf(x + 0.5, y + 0.5);
      const fi = (lon - ox) / rx - half, fj = (lat - oy) / ry - half;
      const i0 = Math.floor(fi), j0 = Math.floor(fj), u = fi - i0, v = fj - j0;
      elev[y * w + x] =
        at(i0, j0) * (1 - u) * (1 - v) + at(i0 + 1, j0) * u * (1 - v) +
        at(i0, j0 + 1) * (1 - u) * v + at(i0 + 1, j0 + 1) * u * v;
    }
  }
  const outDir = join(battleDir, 'terrain');
  mkdirSync(outDir, { recursive: true });
  const meta = bakeTerrain({ elev, w, h, features, outDir, demFixApplied: true });
  console.log(`baked ${battleId}: ${w}x${h} px, z0..z${meta.maxZoom}, ${features.length} features → ${outDir}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const id = process.argv[2];
  if (!id) {
    console.error('usage: npm run bake -- <battleId>');
    process.exit(1);
  }
  main(id).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
