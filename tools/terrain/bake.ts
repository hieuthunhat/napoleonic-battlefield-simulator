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
import proj4 from 'proj4';
import { CROPS, type Crop } from '../../src/render/palette';
import { hashString } from '../../src/sim/hash';
import type { Obstacles } from '../../src/sim/overlap';
import {
  applyDemFix, buildPyramid, createRaster, cutTiles, paintBands, paintBuilding, paintField, paintHedge,
  paintMarsh, paintOrchard, paintRoad, paintWall, paintWalledFarm, paintWater, paintWood, type Pt, type Raster,
} from './raster';

export const M_PER_PX = 2.5;
/** Free-standing and farm walls as obstacles: thickness in metres. */
const WALL_THICK_M = 1;
const STREAM_WIDTH_M = 4;
const RIVER_WIDTH_M = 10;

export type FeatureKind =
  | 'building' | 'walled-farm' | 'wall'
  | 'wood' | 'orchard' | 'hedge'
  | 'road' | 'lane' | 'sunken-lane'
  | 'stream' | 'river' | 'marsh'
  | 'field' | 'dem-fix';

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
 * so a garrison can stand inside. Walls → thin polys. Rivers → buffered polys.
 * Woods, hedges, streams, marsh, fields and roads are passable.
 */
export function featuresToObstacles(features: MetreFeature[]): Obstacles {
  const ob: Obstacles = { rects: [], polys: [] };
  for (const f of features) {
    if (f.kind === 'building' && f.geom === 'polygon') {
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

/** Paint everything onto one raster at 2.5 m/px. `elev` is not mutated. */
export function paintTerrain(elev: Float32Array, w: number, h: number, features: MetreFeature[]): Raster {
  const e = new Float32Array(elev);
  for (const f of features) {
    if (f.kind === 'dem-fix' && f.geom === 'polygon' && typeof f.props.elevation === 'number') {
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
  each(['stream', 'river'], ({ f, px }) => {
    const wm = num(f.props.widthM, f.kind === 'river' ? RIVER_WIDTH_M : STREAM_WIDTH_M);
    px.forEach((p) => paintWater(r, p, wm / M_PER_PX));
  });
  each(['road', 'lane', 'sunken-lane'], ({ f, px }) => px.forEach((p) => paintRoad(r, p, f.kind as 'road')));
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
  elev: Float32Array; w: number; h: number; features: MetreFeature[]; outDir: string;
}): TerrainMeta {
  const { elev, w, h, features, outDir } = opts;
  if (elev.length !== w * h) throw new Error(`elev length ${elev.length} != ${w}x${h}`);
  const levels = buildPyramid(paintTerrain(elev, w, h, features));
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

// ---------- CLI ----------

type Ring = [number, number][];
interface GeoFeature {
  geometry: { type: string; coordinates: unknown } | null;
  properties: Record<string, unknown> | null;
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
  const utm = proj4('WGS84', `+proj=utm +zone=${utmZone} +datum=WGS84 +units=m +no_defs`);
  const [e0, n0] = utm.forward([originLatLon[1], originLatLon[0]]);
  const project = ([lon, lat]: Pt): Pt => {
    const [e, n] = utm.forward([lon, lat]);
    return [e - e0, n0 - n];
  };
  const features = geojsonToMetres(JSON.parse(readFileSync(join(battleDir, 'features.geojson'), 'utf8')), project);

  // DEM (EPSG:4326 for Copernicus GLO-30) → bilinear onto the 2.5 m grid.
  const tiff = await fromFile(resolve('data-src', battleId, 'dem.tif'));
  const img = await tiff.getImage();
  const [ox, oy] = img.getOrigin();
  const [rx, ry] = img.getResolution();
  const dw = img.getWidth(), dh = img.getHeight();
  // PixelIsArea (1, default): sample i sits at origin + (i + 0.5) * res; PixelIsPoint (2): at origin + i * res.
  const half = (img.getGeoKeys() as { GTRasterTypeGeoKey?: number } | null)?.GTRasterTypeGeoKey === 2 ? 0 : 0.5;
  const band = (await img.readRasters({ samples: [0] }))[0] as ArrayLike<number>;
  const at = (i: number, j: number): number =>
    band[Math.max(0, Math.min(dh - 1, j)) * dw + Math.max(0, Math.min(dw - 1, i))];
  const w = Math.ceil(widthM / M_PER_PX), h = Math.ceil(heightM / M_PER_PX);
  const elev = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [lon, lat] = utm.inverse([e0 + (x + 0.5) * M_PER_PX, n0 - (y + 0.5) * M_PER_PX]);
      const fi = (lon - ox) / rx - half, fj = (lat - oy) / ry - half;
      const i0 = Math.floor(fi), j0 = Math.floor(fj), u = fi - i0, v = fj - j0;
      elev[y * w + x] =
        at(i0, j0) * (1 - u) * (1 - v) + at(i0 + 1, j0) * u * (1 - v) +
        at(i0, j0 + 1) * (1 - u) * v + at(i0 + 1, j0 + 1) * u * v;
    }
  }
  const outDir = join(battleDir, 'terrain');
  mkdirSync(outDir, { recursive: true });
  const meta = bakeTerrain({ elev, w, h, features, outDir });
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
