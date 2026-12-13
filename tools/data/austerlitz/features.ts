/**
 * Austerlitz features.geojson generator.
 *
 *   npx tsx tools/data/austerlitz/features.ts
 *
 * Reads two OpenStreetMap extracts and the Copernicus DEM from the git-ignored data-src/austerlitz/
 * and writes public/battles/austerlitz/features.geojson. The extracts are Overpass API results
 * (`out geom`) for the bbox 49.075,16.675,49.225,16.89:
 *
 * - osm-main.json: place nodes, peaks, historic=*, places of worship, waterways, highways
 *   (tertiary and up), railways, landuse forest/vineyard/orchard/quarry/landfill, natural
 *   wood/water/wetland, parks, aerodromes;
 * - osm-buildings.json: building=*, places of worship, landuse residential/farmyard, barrier=wall.
 *
 * What comes from where:
 * - Surviving villages, churches, the Sokolnitz castle, park and pheasantry, roads, streams and the
 *   northern woods: OSM positions. Village outlines are the OSM buildings inside a compact core round
 *   the church, so the 1805 villages read as small clusters, not the modern sprawl.
 * - The drained Satschan, Mönitz and Kobelnitz ponds: the flat pond beds in the Copernicus DEM,
 *   traced at the bed level plus a margin, split at the Telnitz dam.
 * - dem-fix: the D1 motorway, the railways, the Žuráň quarry and the Mohyla míru (1910–12).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import proj4 from 'proj4';

type LL = [number, number]; // [lon, lat]
type Pt = [number, number]; // metres, x east, y south of the origin
interface OsmGeomPt { lat: number; lon: number }
interface OsmEl {
  type: 'node' | 'way' | 'relation'; id: number; lat?: number; lon?: number;
  tags?: Record<string, string>; geometry?: OsmGeomPt[];
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
  members?: { type: string; role: string; geometry?: OsmGeomPt[] }[];
}

const ROOT = resolve(import.meta.dirname, '..', '..', '..');
const battle = JSON.parse(readFileSync(resolve(ROOT, 'public/battles/austerlitz/battle.json'), 'utf8'));
const { widthM, heightM, utmZone, originLatLon } = battle.extent as {
  widthM: number; heightM: number; utmZone: number; originLatLon: [number, number];
};
const utm = proj4('WGS84', `+proj=utm +zone=${utmZone} +datum=WGS84 +units=m +no_defs`);
const [E0, N0] = utm.forward([originLatLon[1], originLatLon[0]]);
const toM = ([lon, lat]: LL): Pt => { const [e, n] = utm.forward([lon, lat]); return [e - E0, N0 - n]; };
const toLL = ([x, y]: Pt): LL => utm.inverse([E0 + x, N0 - y]) as LL;
const r6 = (v: number): number => Math.round(v * 1e6) / 1e6;
const llOut = (p: LL): LL => [r6(p[0]), r6(p[1])];

const load = (f: string): OsmEl[] => JSON.parse(readFileSync(resolve(ROOT, 'data-src/austerlitz', f), 'utf8')).elements;
const MAIN = load('osm-main.json');
const BLD = load('osm-buildings.json');
const geomLL = (g: OsmGeomPt[]): LL[] => g.map((p) => [p.lon, p.lat]);

// ---------- geometry helpers (metres) ----------
const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
function ringArea(r: Pt[]): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}
const centroid = (r: Pt[]): Pt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
function inRing(p: Pt, r: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
}
function dp(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let best = -1, bi = 0;
  const L = dist(a, b) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / L;
    if (d > best) { best = d; bi = i; }
  }
  if (best <= tol) return [a, b];
  return [...dp(pts.slice(0, bi + 1), tol).slice(0, -1), ...dp(pts.slice(bi), tol)];
}
/** Douglas–Peucker on a ring (closing vertex optional): split at the vertex farthest from the first. */
function dpRing(ring: Pt[], tol: number): Pt[] {
  const r = ring.length > 1 && dist(ring[0], ring[ring.length - 1]) < 0.01 ? ring.slice(0, -1) : ring;
  if (r.length < 5) return r;
  let k = 1;
  r.forEach((p, i) => { if (dist(p, r[0]) > dist(r[k], r[0])) k = i; });
  return [...dp(r.slice(0, k + 1), tol).slice(0, -1), ...dp([...r.slice(k), r[0]], tol).slice(0, -1)];
}
function chaikin(pts: Pt[], n: number, closed: boolean): Pt[] {
  let p = pts;
  for (let k = 0; k < n; k++) {
    const q: Pt[] = closed ? [] : [p[0]];
    const m = closed ? p.length : p.length - 1;
    for (let i = 0; i < m; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}
/** Chain line parts end to end (greedy, joining ends closer than `tol` m). */
function chain(parts: Pt[][], tol = 15): Pt[][] {
  const left = parts.map((p) => p.slice());
  const out: Pt[][] = [];
  while (left.length) {
    let cur = left.shift()!;
    for (let grew = true; grew;) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const p = left[i];
        const e = cur[cur.length - 1], s = cur[0];
        if (dist(e, p[0]) < tol) cur = [...cur, ...p.slice(1)];
        else if (dist(e, p[p.length - 1]) < tol) cur = [...cur, ...p.slice().reverse().slice(1)];
        else if (dist(s, p[p.length - 1]) < tol) cur = [...p.slice(0, -1), ...cur];
        else if (dist(s, p[0]) < tol) cur = [...p.slice().reverse().slice(0, -1), ...cur];
        else continue;
        left.splice(i, 1); grew = true; break;
      }
    }
    out.push(cur);
  }
  return out;
}
/** Resample a polyline every `step` m. */
function resample(pts: Pt[], step: number): Pt[] {
  const out: Pt[] = [pts[0]];
  let carry = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], L = dist(a, b);
    let t = step - carry;
    while (t <= L) { out.push([a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]); t += step; }
    carry = L - (t - step);
  }
  if (dist(out[out.length - 1], pts[pts.length - 1]) > step * 0.3) out.push(pts[pts.length - 1]);
  return out;
}
/** Normal (unit, pointing left of travel) at vertex i. */
function normalAt(pts: Pt[], i: number): Pt {
  const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
  const L = dist(a, b) || 1;
  return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
}
/** A band polygon round a smooth polyline: left offset forward, right offset back. */
function band(pts: Pt[], hwLeft: number, hwRight = hwLeft): Pt[] {
  const L: Pt[] = [], R: Pt[] = [];
  pts.forEach((p, i) => {
    const n = normalAt(pts, i);
    L.push([p[0] + n[0] * hwLeft, p[1] + n[1] * hwLeft]);
    R.push([p[0] - n[0] * hwRight, p[1] - n[1] * hwRight]);
  });
  return [...L, ...R.reverse()];
}
const inExtent = ([x, y]: Pt, m = 0): boolean => x >= -m && y >= -m && x <= widthM + m && y <= heightM + m;
/** Split a line where it leaves the extent (+margin) or enters any of `holes`. */
function clipLine(pts: Pt[], holes: Pt[][] = [], margin = 200): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  for (const p of resample(pts, 10)) {
    const ok = inExtent(p, margin) && !holes.some((h) => inRing(p, h));
    if (ok) cur.push(p);
    else if (cur.length) { if (cur.length > 1) out.push(cur); cur = []; }
  }
  if (cur.length > 1) out.push(cur);
  return out.map((l) => dp(l, 2));
}
/** Sutherland–Hodgman clip of a ring to the extent (+margin). */
function clipRing(ring: Pt[], m = 50): Pt[] {
  const edges: [(p: Pt) => boolean, (a: Pt, b: Pt) => Pt][] = [
    [(p) => p[0] >= -m, (a, b) => { const t = (-m - a[0]) / (b[0] - a[0]); return [-m, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[0] <= widthM + m, (a, b) => { const t = (widthM + m - a[0]) / (b[0] - a[0]); return [widthM + m, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[1] >= -m, (a, b) => { const t = (-m - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), -m]; }],
    [(p) => p[1] <= heightM + m, (a, b) => { const t = (heightM + m - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), heightM + m]; }],
  ];
  let out = ring;
  for (const [inside, cut] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) return out;
  }
  return out;
}

// ---------- DEM ----------
const { fromFile } = await import('geotiff');
const tiff = await fromFile(resolve(ROOT, 'data-src/austerlitz/dem.tif'));
const img = await tiff.getImage();
const [ox, oy] = img.getOrigin();
const [rx, ry] = img.getResolution();
const corners = [toLL([-500, -500]), toLL([widthM + 500, -500]), toLL([-500, heightM + 500]), toLL([widthM + 500, heightM + 500])];
const di0 = Math.floor((Math.min(...corners.map((c) => c[0])) - ox) / rx), di1 = Math.ceil((Math.max(...corners.map((c) => c[0])) - ox) / rx);
const dj0 = Math.floor((Math.max(...corners.map((c) => c[1])) - oy) / ry), dj1 = Math.ceil((Math.min(...corners.map((c) => c[1])) - oy) / ry);
const DW = di1 - di0, DH = dj1 - dj0;
const DEM = (await img.readRasters({ samples: [0], window: [di0, dj0, di1, dj1] }))[0] as Float32Array;
const demCell = (i: number, j: number): number => DEM[Math.max(0, Math.min(DH - 1, j)) * DW + Math.max(0, Math.min(DW - 1, i))];
/** Bilinear DEM height at a lon/lat. */
function elevLL([lon, lat]: LL): number {
  const fi = (lon - ox) / rx - 0.5 - di0, fj = (lat - oy) / ry - 0.5 - dj0;
  const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
  return demCell(i, j) * (1 - u) * (1 - v) + demCell(i + 1, j) * u * (1 - v) + demCell(i, j + 1) * (1 - u) * v + demCell(i + 1, j + 1) * u * v;
}
const elevM = (p: Pt): number => elevLL(toLL(p));
const median = (a: number[]): number => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/**
 * The flat bed of a drained pond: cells connected to `seed` and lower than `level`, inside the
 * lon/lat box and the `keep` predicate, traced by marching squares on the cell grid and smoothed.
 */
function basin(seed: LL, level: number, box: [number, number, number, number], keep: (ll: LL) => boolean = () => true): Pt[] {
  const [w, s, e, n] = box;
  const i0 = Math.floor((w - ox) / rx) - di0, i1 = Math.ceil((e - ox) / rx) - di0;
  const j0 = Math.floor((n - oy) / ry) - dj0, j1 = Math.ceil((s - oy) / ry) - dj0;
  const W = i1 - i0 + 3, H = j1 - j0 + 3; // one empty cell of padding each side
  const cellLL = (i: number, j: number): LL => [ox + (di0 + i0 - 1 + i + 0.5) * rx, oy + (dj0 + j0 - 1 + j + 0.5) * ry];
  const low = new Uint8Array(W * H);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const ll = cellLL(i, j);
    if (demCell(i0 - 1 + i, j0 - 1 + j) < level && keep(ll)) low[j * W + i] = 1;
  }
  // flood from the seed
  const si = Math.round((seed[0] - ox) / rx - 0.5 - di0 - i0 + 1), sj = Math.round((seed[1] - oy) / ry - 0.5 - dj0 - j0 + 1);
  const mask = new Uint8Array(W * H);
  const stack = [sj * W + si];
  if (!low[stack[0]]) throw new Error(`basin seed ${seed} is not below ${level} (${demCell(i0 - 1 + si, j0 - 1 + sj)})`);
  while (stack.length) {
    const k = stack.pop()!;
    if (mask[k] || !low[k]) continue;
    mask[k] = 1;
    stack.push(k - 1, k + 1, k - W, k + W);
  }
  // close 1 cell (fill single-cell notches and pinholes)
  const dil = mask.map((_, k) => (mask[k] || mask[k - 1] || mask[k + 1] || mask[k - W] || mask[k + W] ? 1 : 0));
  const clo = dil.map((_, k) => (k % W === 0 || k % W === W - 1 || k < W || k >= W * (H - 1) ? 0 : dil[k] && dil[k - 1] && dil[k + 1] && dil[k - W] && dil[k + W] ? 1 : 0));
  // boundary edges of the cell mask, as directed edges (mask on the left), then chained
  const key = (x: number, y: number): string => `${x},${y}`;
  const next = new Map<string, [number, number]>();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!clo[j * W + i]) continue;
    if (!clo[(j - 1) * W + i]) next.set(key(i, j), [i + 1, j]);
    if (!clo[(j + 1) * W + i]) next.set(key(i + 1, j + 1), [i, j + 1]);
    if (!clo[j * W + i - 1]) next.set(key(i, j + 1), [i, j]);
    if (!clo[j * W + i + 1]) next.set(key(i + 1, j), [i + 1, j + 1]);
  }
  let best: Pt[] = [];
  const seen = new Set<string>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const ring: Pt[] = [];
    let k = start;
    while (!seen.has(k)) {
      seen.add(k);
      const [x, y] = k.split(',').map(Number);
      const ll: LL = [ox + (di0 + i0 - 1 + x) * rx, oy + (dj0 + j0 - 1 + y) * ry];
      ring.push(toM(ll));
      const nx = next.get(k);
      if (!nx) break;
      k = key(nx[0], nx[1]);
    }
    if (Math.abs(ringArea(ring)) > Math.abs(ringArea(best))) best = ring;
  }
  return chaikin(dpRing(best, 15), 1, true);
}

// ---------- output ----------
interface Feat { type: 'Feature'; properties: Record<string, unknown>; geometry: Record<string, unknown> }
const features: Feat[] = [];
const ids = new Set<string>();
function add(props: Record<string, unknown>, geometry: Record<string, unknown>): void {
  const id = props.id as string;
  if (ids.has(id)) throw new Error(`duplicate id ${id}`);
  ids.add(id);
  features.push({ type: 'Feature', properties: props, geometry });
}
const polyGeom = (rings: Pt[][]): Record<string, unknown> => ({
  type: 'Polygon',
  coordinates: rings.map((r) => { const c = r.map((p) => llOut(toLL(p))); return [...c, c[0]]; }),
});
const polyGeomLL = (rings: LL[][]): Record<string, unknown> => ({
  type: 'Polygon',
  coordinates: rings.map((r) => { const c = r.map(llOut); const [a, b] = [c[0], c[c.length - 1]]; return a[0] === b[0] && a[1] === b[1] ? c : [...c, a]; }),
});
const lineGeom = (parts: Pt[][]): Record<string, unknown> =>
  parts.length === 1
    ? { type: 'LineString', coordinates: parts[0].map((p) => llOut(toLL(p))) }
    : { type: 'MultiLineString', coordinates: parts.map((l) => l.map((p) => llOut(toLL(p)))) };
/** A small square label polygon (kind place). */
const labelSquare = (c: LL, half = 12): Pt[] => { const [x, y] = toM(c); return [[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]]; };

const OSM = 'OpenStreetMap, extract of 14 Dec 2026';

// ---------- 1. ponds (drained in the 19th century) ----------
// The dam between the Satschan and Mönitz ponds: the scarp at lon 16.7160 (Telnitz–Satschan road).
const DAM_LON = 16.716;
const satschan = basin([16.728, 49.094], 188.9, [16.70, 49.080, 16.745, 49.101], ([lon]) => lon >= DAM_LON);
const monitz = basin([16.700, 49.083], 188.9, [16.684, 49.074, 16.7185, 49.098], ([lon, lat]) => lon < DAM_LON && lat < 49.0965);
const satschanUpper = basin([16.752, 49.097], 190.0, [16.738, 49.088, 16.768, 49.104], ([lon]) => lon >= 16.742);
const kobelnitzSeedElev = elevLL([16.7268, 49.1415]);
const kobelnitz = basin([16.7268, 49.1415], kobelnitzSeedElev + 1.2, [16.719, 49.129, 16.736, 49.152]);
add({
  kind: 'water', id: 'satschan-pond', name: 'Satschan pond', passable: true, confidence: 'low',
  source: `Copernicus GLO-30: the flat pond bed north of Žatčany below 188.9 m, east of the Telnitz dam (lon ${DAM_LON}); OSM 'Žatčanské rybníky' site board (49.0924, 16.7327); drained in the 19th century. Frozen on 2 Dec 1805 (Duffy; Goetz): passable on the ice`,
}, polyGeom([satschan]));
add({
  kind: 'water', id: 'monitz-pond', name: 'Mönitz pond', confidence: 'low',
  source: `Copernicus GLO-30: the flat pond bed between Telnitz and Měnín below 188.9 m, west of the Telnitz dam (lon ${DAM_LON}); drained in the 19th century; Duffy, Goetz (positions of the ponds)`,
}, polyGeom([monitz]));
add({
  kind: 'marsh', id: 'satschan-upper-marsh', confidence: 'low',
  source: 'Copernicus GLO-30: the flat Litava floodplain upstream of the Satschan pond below 190.0 m (pond head, wet meadows)',
}, polyGeom([satschanUpper]));
add({
  kind: 'water', id: 'kobelnitz-pond', name: 'Kobelnitz pond', confidence: 'low',
  source: `Copernicus GLO-30: the flat Goldbach valley floor west of Kobylnice within ${(1.2).toFixed(1)} m of the bed; OSM 'Na Rybníku' (49.1428, 16.7265); Kobelnitz pond on period maps of the battle`,
}, polyGeom([kobelnitz]));
const PONDS = [satschan, monitz, kobelnitz];

// ---------- 2. streams ----------
const STREAMS: { name: string; label?: string; id: string; widthM: number; conf: string }[] = [
  { name: 'Říčka', label: 'Goldbach', id: 'stream-goldbach', widthM: 5, conf: 'medium' },
  { name: 'Litava', label: 'Litava', id: 'stream-litava', widthM: 7, conf: 'medium' },
  { name: 'Pracký potok', id: 'stream-pratzebach', widthM: 2, conf: 'medium' },
  { name: 'Roketnice', id: 'stream-roketnice', widthM: 3, conf: 'medium' },
  { name: 'Romza', id: 'stream-romza', widthM: 2, conf: 'medium' },
  { name: 'Jiříkovický potok', id: 'stream-jirikovice', widthM: 2, conf: 'medium' },
  { name: 'Tvaroženský potok', id: 'stream-bosenitz', widthM: 2, conf: 'medium' },
  { name: 'Pozořický potok', id: 'stream-posoritz', widthM: 2, conf: 'medium' },
  { name: 'Kovalovický potok', id: 'stream-kowalowitz', widthM: 2, conf: 'medium' },
  { name: 'Holubický potok', id: 'stream-holubitz', widthM: 2, conf: 'medium' },
  { name: 'Velešovický potok', id: 'stream-welspitz', widthM: 2, conf: 'medium' },
  { name: 'Rakovec', id: 'stream-rakovec', widthM: 3, conf: 'medium' },
  { name: 'Vážanský potok', id: 'stream-wazan', widthM: 2, conf: 'medium' },
  { name: 'Hoštěradský potok', id: 'stream-hostieradek', widthM: 2, conf: 'medium' },
  { name: 'Šaratický potok (HMZ Šarat. II)', id: 'stream-scharatitz', widthM: 2, conf: 'medium' },
  { name: 'Otnický potok', id: 'stream-otnitz', widthM: 2, conf: 'medium' },
  { name: 'Slavkovský potok', id: 'stream-austerlitz', widthM: 2, conf: 'medium' },
  { name: 'Dunávka', id: 'stream-dunavka', widthM: 2, conf: 'medium' },
  { name: 'Hranečnický potok', id: 'stream-hranecnice', widthM: 2, conf: 'medium' },
  { name: 'Milešovický potok', id: 'stream-milesovice', widthM: 2, conf: 'medium' },
];
const streamParts = new Map<string, Pt[][]>();
for (const s of STREAMS) {
  const ways = MAIN.filter((e) => e.type === 'way' && e.tags?.waterway && e.tags?.name === s.name && !e.tags?.tunnel && e.geometry);
  const parts = chain(ways.map((w) => geomLL(w.geometry!).map(toM)));
  const clipped = parts.flatMap((p) => clipLine(p, PONDS));
  if (!clipped.length) continue;
  streamParts.set(s.id, parts);
  add({
    kind: 'stream', id: s.id, widthM: s.widthM, confidence: s.conf, ...(s.label ? { name: s.label } : {}),
    source: `${OSM}: waterway '${s.name}' (OSM course; regulated reaches follow the old line only roughly)`,
  }, lineGeom(clipped));
}

// The marshy Goldbach meadows, Kobelnitz to Telnitz (Duffy; Goetz: the Goldbach's marshy banks).
{
  const gb = streamParts.get('stream-goldbach')!;
  const inReach = (p: Pt): boolean => { const ll = toLL(p); return ll[1] > 49.0985 && ll[1] < 49.1300; };
  const reach = gb.map((l) => l.filter(inReach)).reduce((a, b) => (b.length > a.length ? b : a));
  console.log('goldbach parts', gb.map((l) => l.length), 'reach', reach.length);
  const smooth = chaikin(dp(resample(reach, 20), 25), 3, false);
  add({
    kind: 'marsh', id: 'goldbach-meadows', name: 'Goldbach meadows', confidence: 'low',
    source: 'Band ±60 m round the OSM Goldbach (Říčka) from below Kobylnice to Telnitz: the marshy Goldbach meadows (Duffy, Austerlitz 1805; Goetz, 1805: Austerlitz); width estimated',
  }, polyGeom([band(smooth, 60)]));
}

// ---------- 3. roads ----------
{
  const olm = MAIN.filter((e) => e.type === 'way' && e.tags?.ref === '430' && /secondary/.test(e.tags?.highway ?? '') && e.geometry);
  // chain with a wide tolerance (the 430 is split at junctions and where it runs beside the D1), drop stubs
  const pathLen = (l: Pt[]): number => l.reduce((s, p, i) => (i ? s + dist(l[i - 1], p) : 0), 0);
  const parts = chain(olm.map((w) => geomLL(w.geometry!).map(toM)), 25)
    .filter((l) => pathLen(l) > 150)
    .sort((a, b) => pathLen(b) - pathLen(a));
  const joined = chain(parts, 250).flatMap((p) => clipLine(p));
  add({
    kind: 'road', id: 'road-brunn-olmutz', name: 'Brünn–Olmütz road', confidence: 'medium',
    source: `${OSM}: road 430 (the old imperial road Brno–Vyškov–Olomouc, past Kandia, the Santon, Krug and the Posoritz post), not the D1; gaps under 250 m at junctions joined straight`,
  }, lineGeom(joined));
  // Austerlitz road: from the Posoritz post (Stará Pošta, Kovalovice) to road 50, then road 50 into Austerlitz.
  const post: Pt = toM([16.8262, 49.1852]);
  const r50 = MAIN.filter((e) => e.type === 'way' && e.tags?.ref === '50' && e.tags?.highway === 'primary' && e.geometry);
  const r50parts = chain(r50.map((w) => geomLL(w.geometry!).map(toM)), 25);
  const main50 = r50parts.reduce((a, b) => (b.length > a.length ? b : a));
  // orient north-west → south-east, cut at the vertex nearest the post
  const line50 = main50[0][1] > main50[main50.length - 1][1] ? main50.slice().reverse() : main50;
  let bi = 0;
  line50.forEach((p, i) => { if (dist(p, post) < dist(line50[bi], post)) bi = i; });
  const aust = [post, ...line50.slice(bi)];
  add({
    kind: 'road', id: 'road-brunn-austerlitz', name: 'Austerlitz road', confidence: 'low',
    source: `${OSM}: road 50 into Slavkov; joined to the Olmütz road at the Posoritz post house (OSM 'Stará Pošta', Kovalovice), where the Austerlitz road branched (Duffy; Goetz). Alignment between the post and road 50 is a straight join`,
  }, lineGeom(clipLine(aust)));
  // Village-to-village roads: OSM tertiary/secondary roads that link the battle villages (old field roads, later metalled).
  const LANES: [string, string][] = [
    ['380', 'Brünn–Sokolnitz–Telnitz road'], ['416', 'Telnitz–Augezd–Krenowitz–Austerlitz road'], ['417', 'Brünn–Kobelnitz–Pratzen–Krenowitz road'],
    ['418', 'Sokolnitz–Augezd–Otnitz road'], ['4182', 'Telnitz–Sokolnitz road'], ['4183', 'Sokolnitz–Kobelnitz road (past the pheasantry)'],
    ['4171', 'Kobelnitz–Schlapanitz–Bellowitz road'], ['15286', 'Schlapanitz–Girschikowitz road'], ['15287', 'Schlapanitz–Puntowitz road'],
    ['4174', 'Kobelnitz–Girschikowitz–Olmütz road lane'], ['4175', 'Girschikowitz–Blasowitz road'], ['4178', 'Puntowitz–Pratzen road'],
    ['4176', 'Augezd–Pratzen road'], ['4179', 'Blasowitz–Pratzen–Zbeischow–Scharatitz road'], ['4161', 'Holubitz–Krenowitz road'],
    ['3839', 'Bosenitz–Siwitz–Posoritz road'], ['4165', 'Scharatitz–Hostieradek road'], ['4166', 'Hostieradek–Otnitz road'], ['4164', 'Zbeischow–Krenowitz road'],
  ];
  for (const [ref, nm] of LANES) {
    const ways = MAIN.filter((e) => e.type === 'way' && e.tags?.ref === ref && /secondary|tertiary/.test(e.tags?.highway ?? '') && e.geometry);
    const parts = chain(chain(ways.map((w) => geomLL(w.geometry!).map(toM)), 25), 60).flatMap((p) => clipLine(p));
    if (!parts.length) continue;
    add({
      kind: 'lane', id: `lane-${ref}`, confidence: 'low',
      source: `${OSM}: road ${ref} (${nm}); a village road in 1805, modern bypasses not checked against the Franziszeischer Kataster`,
    }, lineGeom(parts));
  }
}

// ---------- 4. villages ----------
interface Village { id: string; name: string; cz: string; c: LL; r: number }
const VILLAGES: Village[] = [
  { id: 'telnitz', name: 'Telnitz', cz: 'Telnice', c: [16.71827, 49.1021], r: 260 },
  { id: 'sokolnitz', name: 'Sokolnitz', cz: 'Sokolnice', c: [16.72124, 49.11404], r: 270 },
  { id: 'kobelnitz', name: 'Kobelnitz', cz: 'Kobylnice', c: [16.73167, 49.13973], r: 230 },
  { id: 'puntowitz', name: 'Puntowitz', cz: 'Ponětovice', c: [16.7423, 49.15216], r: 150 },
  { id: 'schlapanitz', name: 'Schlapanitz', cz: 'Šlapanice', c: [16.72657, 49.16965], r: 360 },
  { id: 'bellowitz', name: 'Bellowitz', cz: 'Bedřichovice', c: [16.72011, 49.18056], r: 170 },
  { id: 'girschikowitz', name: 'Girschikowitz', cz: 'Jiříkovice', c: [16.75811, 49.16794], r: 200 },
  { id: 'blasowitz', name: 'Blasowitz', cz: 'Blažovice', c: [16.78488, 49.16314], r: 220 },
  { id: 'holubitz', name: 'Holubitz', cz: 'Holubice', c: [16.81219, 49.17775], r: 220 },
  { id: 'bosenitz', name: 'Bosenitz', cz: 'Tvarožná', c: [16.77576, 49.19033], r: 250 },
  { id: 'pratzen', name: 'Pratzen', cz: 'Prace', c: [16.76435, 49.13777], r: 230 },
  { id: 'krenowitz', name: 'Krenowitz', cz: 'Křenovice', c: [16.82877, 49.14097], r: 290 },
  { id: 'augezd', name: 'Augezd', cz: 'Újezd u Brna', c: [16.75651, 49.10449], r: 290 },
  { id: 'zbeischow', name: 'Zbeischow', cz: 'Zbýšov', c: [16.80683, 49.13049], r: 150 },
  { id: 'satschan', name: 'Satschan', cz: 'Žatčany', c: [16.73206, 49.08988], r: 220 },
  { id: 'monitz', name: 'Mönitz', cz: 'Měnín', c: [16.69482, 49.08418], r: 280 },
  { id: 'austerlitz', name: 'Austerlitz', cz: 'Slavkov u Brna', c: [16.8757, 49.1540], r: 380 },
  { id: 'siwitz', name: 'Siwitz', cz: 'Sivice', c: [16.78158, 49.20378], r: 200 },
  { id: 'posoritz', name: 'Posoritz', cz: 'Pozořice', c: [16.78908, 49.20848], r: 240 },
  { id: 'welatitz', name: 'Welatitz', cz: 'Velatice', c: [16.7510, 49.1988], r: 170 },
  { id: 'kowalowitz', name: 'Kowalowitz', cz: 'Kovalovice', c: [16.81826, 49.2049], r: 180 },
  { id: 'welspitz', name: 'Welspitz', cz: 'Velešovice', c: [16.84816, 49.17797], r: 210 },
  { id: 'hostieradek', name: 'Hostieradek', cz: 'Hostěrádky', c: [16.7836, 49.11623], r: 190 },
  { id: 'scharatitz', name: 'Scharatitz', cz: 'Šaratice', c: [16.80205, 49.11688], r: 220 },
  { id: 'birnbaum', name: 'Birnbaum', cz: 'Hrušky', c: [16.83348, 49.1292], r: 150 },
  { id: 'wazan', name: 'Wazan', cz: 'Vážany nad Litavou', c: [16.85362, 49.12928], r: 200 },
  { id: 'otnitz', name: 'Otnitz', cz: 'Otnice', c: [16.814, 49.08634], r: 260 },
  { id: 'kritschen', name: 'Kritschen', cz: 'Podolí', c: [16.72605, 49.19022], r: 180 },
  { id: 'lateiner', name: 'Latein', cz: 'Brno-Slatina', c: [16.69169, 49.17725], r: 220 },
  { id: 'losch', name: 'Lösch', cz: 'Brno-Líšeň', c: [16.69486, 49.20567], r: 240 },
  { id: 'dworska', name: 'Dworska', cz: 'Dvorska', c: [16.70075, 49.14073], r: 120 },
];
const KEEP_BLD = /^(yes|house|farm|farm_auxiliary|barn|stable|church|chapel|residential|civic|detached|semidetached_house|terrace|public|castle|religious|cowshed|outbuilding|presbytery|bell_tower|manor)$/;
const BIG_OK = /^(church|chapel|castle|civic|religious|manor|presbytery)$/;
const buildingWays = BLD.filter((e) => e.type === 'way' && e.tags?.building && e.geometry && e.geometry.length >= 4);
const used = new Set<number>();
/** Village core radius factor: 1805 villages were compact (period maps), smaller than the modern built-up area. */
const CORE = 0.8;
let nBuildings = 0;
for (const v of VILLAGES) {
  const c = toM(v.c);
  if (!inExtent(c, 150)) continue;
  add({
    kind: 'place', id: `${v.id}-label`, name: v.name, confidence: 'high',
    source: `${OSM}: church / village green of ${v.cz}`,
  }, polyGeom([labelSquare(v.c)]));
  let n = 0;
  for (const b of buildingWays) {
    if (used.has(b.id)) continue;
    const t = b.tags!;
    const ring = geomLL(b.geometry!).map(toM);
    if (dist(ring[0], ring[ring.length - 1]) < 0.01) ring.pop();
    const cc = centroid(ring);
    if (dist(cc, c) > v.r * CORE || !inExtent(cc)) continue;
    const kind = t.building;
    const isBig = BIG_OK.test(kind) || t.amenity === 'place_of_worship' || t.historic === 'castle';
    if (!KEEP_BLD.test(kind) && !isBig) continue;
    const a = Math.abs(ringArea(ring));
    if (a < 50 || (a > 650 && !isBig) || (a > 4000 && t.historic !== 'castle')) continue;
    used.add(b.id);
    n++;
    add({
      kind: 'building', id: `${v.id}-b${b.id}`, confidence: 'low',
      ...(/church|chapel|castle/.test(kind) || t.historic === 'castle' ? { roof: 'slate' } : {}),
      source: `${OSM}: building way ${b.id} in the old core of ${v.cz} (within ${v.r} m of the church); 1805 standing not checked against the Franziszeischer Kataster`,
    }, polyGeom([dpRing(ring, 0.8)]));
  }
  nBuildings += n;
}

// ---------- 5. Sokolnitz castle, park, pheasantry ----------
{
  const castle = MAIN.find((e) => e.type === 'relation' && e.id === 1387462)!;
  const outer = castle.members!.filter((m) => m.role === 'outer' && m.geometry);
  const rings = chain(outer.map((m) => geomLL(m.geometry!).map(toM)), 1);
  for (const [k, r] of rings.entries()) {
    if (dist(r[0], r[r.length - 1]) < 0.5) r.pop();
    add({
      kind: 'building', id: `sokolnitz-castle-${k}`, roof: 'slate', confidence: 'high', ...(k === 0 ? { name: 'Sokolnitz castle' } : {}),
      source: `${OSM}: zámek Sokolnice (relation 1387462); the 18th-century castle stood in 1805`,
    }, polyGeom([dpRing(r, 0.8)]));
  }
  const park = MAIN.find((e) => e.type === 'way' && e.id === 96217969)!;
  add({
    kind: 'wood', id: 'sokolnitz-park', confidence: 'medium',
    source: `${OSM}: Zámecký park Sokolnice (way 96217969): the castle's walled park`,
  }, polyGeomLL([geomLL(park.geometry!)]));
  const pheas = MAIN.find((e) => e.type === 'relation' && e.id === 7163945)!;
  const prings = chain(pheas.members!.filter((m) => m.role === 'outer' && m.geometry).map((m) => geomLL(m.geometry!).map(toM)), 1);
  add({
    kind: 'wood', id: 'sokolnitz-pheasantry', name: 'Pheasantry', confidence: 'medium',
    source: `${OSM}: Bažantnice forest (relation 7163945), 'vstup do bažantnice' gate at 49.1211, 16.7264; the walled pheasantry north of the castle (Duffy; Goetz)`,
  }, polyGeom(prings.map((r) => dpRing(r, 1))));
  for (const wid of [487390686, 487395276, 1374454085, 488717833]) {
    const w = BLD.find((e) => e.type === 'way' && e.id === wid);
    if (!w) continue;
    add({
      kind: 'wall', id: `sokolnitz-wall-${wid}`, confidence: 'medium',
      source: `${OSM}: barrier=wall way ${wid} (surviving park / pheasantry wall)`,
    }, lineGeom([geomLL(w.geometry!).map(toM)]));
  }
}

// ---------- 6. woods and vineyards ----------
{
  // The wooded hills north of the Olmütz road (Bosenitz, Posoritz, Lösch): OSM forest relations, clipped.
  const WOODS: [string, number, string][] = [
    ['relation', 11998072, 'north-woods-horakov'], ['relation', 11998074, 'north-woods-posoritz'], ['relation', 10806448, 'north-woods-kowalowitz'],
    ['relation', 21497970, 'north-woods-hady'], ['relation', 26020, 'north-woods-mokra'], ['way', 26105233, 'north-woods-velka-baba'],
    ['relation', 25730, 'south-woods-zdanice'],
  ];
  for (const [type, id, fid] of WOODS) {
    const e = MAIN.find((x) => x.type === type && x.id === id);
    if (!e) continue;
    const rings = type === 'way'
      ? [geomLL(e.geometry!).map(toM)]
      : chain(e.members!.filter((m) => m.role === 'outer' && m.geometry).map((m) => geomLL(m.geometry!).map(toM)), 1);
    const clipped = rings.map((r) => clipRing(dpRing(r, 4))).filter((r) => r.length >= 3 && Math.abs(ringArea(r)) > 20000);
    clipped.forEach((r, k) => add({
      kind: 'wood', id: `${fid}-${k}`, confidence: 'low',
      source: `${OSM}: forest ${type} ${id}, clipped to the map; the hill woods are old forest, their 1805 edges not checked against the Kataster`,
    }, polyGeom([r])));
  }
  // Vineyards (drawn as orchard). The 1805 vineyards lay on the slopes east of the Goldbach above
  // Telnitz and Sokolnitz (Duffy, Austerlitz 1805; Goetz, 1805: Austerlitz): Legrand's 3e Ligne held
  // the Telnitz vineyards on the knoll east of the village. OSM has only small modern row parcels
  // there, so the blocks are traced by hand on the Copernicus slope, outside the Goldbach meadows.
  // Staré Vinohrady ('old vineyards') is left bare: no source used here puts 1805 vineyards on the summit.
  const VINE_LL: [string, string, LL[], string][] = [
    ['telnitz-vineyards-knoll', 'Telnitz vineyards', [
      [16.7218, 49.1000], [16.7240, 49.0993], [16.7268, 49.0995], [16.7288, 49.1005], [16.7292, 49.1025],
      [16.7282, 49.1042], [16.7262, 49.1050], [16.7238, 49.1048], [16.7222, 49.1038], [16.7215, 49.1020],
    ], 'the knoll east of Telnitz (≈207 m, 16.722–16.729 E, 49.099–49.105 N, Copernicus GLO-30), where the 3e Ligne held the vineyards (Duffy; Goetz); outline traced on the slope above the 200 m line; small OSM vineyard parcels survive at its south foot (ways 336913149, 1516994376)'],
    ['telnitz-vineyards-northeast', '', [
      [16.7232, 49.1058], [16.7262, 49.1056], [16.7292, 49.1062], [16.7305, 49.1080], [16.7300, 49.1100],
      [16.7280, 49.1108], [16.7250, 49.1106], [16.7232, 49.1095], [16.7226, 49.1075],
    ], 'the slope north-east of Telnitz between the Goldbach and the rise towards Augezd (16.723–16.731 E, 49.106–49.111 N); vineyards above Telnitz (Duffy; Goetz); extent estimated from the slope'],
  ];
  for (const [id, name, ring, where] of VINE_LL) {
    add({
      kind: 'orchard', id, ...(name ? { name } : {}), confidence: 'low',
      source: `Vineyard block on ${where}`,
    }, polyGeomLL([ring]));
  }
  const vinOf = (id: number): OsmEl | undefined => MAIN.find((e) => e.type === 'way' && e.id === id && e.tags?.landuse === 'vineyard' && e.geometry);
  // Sokolnitz: the small OSM row parcels on the slope north-east of the village, merged into one block (convex hull).
  {
    const ids = [1058609345, 1058609346, 1058609347, 1058609348, 1058609349];
    const pts: Pt[] = ids.flatMap((id) => { const e = vinOf(id); return e ? geomLL(e.geometry!).map(toM) : []; });
    if (pts.length >= 3) {
      const P = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cross = (o: Pt, a: Pt, b: Pt): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo: Pt[] = [], hi: Pt[] = [];
      for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of [...P].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
      const hull = [...lo.slice(0, -1), ...hi.slice(0, -1)];
      add({
        kind: 'orchard', id: 'sokolnitz-vineyards', confidence: 'low',
        source: `${OSM}: vineyard ways ${ids.join(', ')} merged into one block, on the slope north-east of Sokolnitz (16.735–16.741 E, 49.118–49.120 N); vineyards above Sokolnitz (Duffy; Goetz), 1805 extent not checked against the Kataster`,
      }, polyGeom([dpRing(hull, 1)]));
    }
  }
  // North of Augezd: one large modern OSM parcel (way 91567349) on the slope below Stará hora.
  {
    const e = vinOf(91567349);
    if (e) {
      add({
        kind: 'orchard', id: 'vineyard-91567349', confidence: 'low',
        source: `${OSM}: vineyard way 91567349, north of Augezd on the slope below Stará hora (16.753–16.765 E, 49.114–49.119 N); modern parcel outline, its 1805 extent not established`,
      }, polyGeom([dpRing(geomLL(e.geometry!).map(toM), 1)]));
    }
  }
}

// ---------- 6b. fields (generated) ----------
{
  // Open-field parcels between the villages, as on the Waterloo map: shapes and crops are generated
  // (December: ploughed land, winter rye, stubble/fallow), positions avoid the ponds, marsh, woods and
  // village cores. Seeded so the pattern is stable between runs.
  let seed = 1805;
  const rnd = (): number => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const avoid: Pt[][] = [];
  for (const f of features) {
    const k = f.properties.kind;
    if (!['water', 'marsh', 'wood', 'orchard'].includes(k as string)) continue;
    for (const ring of (f.geometry.coordinates as LL[][])) avoid.push(ring.map(toM));
  }
  const cores = VILLAGES.map((v) => ({ c: toM(v.c), r: v.r * CORE + 70 }));
  // roads, lanes and streams are kept clear of parcels (resampled every 15 m)
  const linePts: Pt[] = [];
  for (const f of features) {
    if (!['road', 'lane', 'stream'].includes(f.properties.kind as string)) continue;
    const g = f.geometry as { type: string; coordinates: LL[] | LL[][] };
    const parts = (g.type === 'LineString' ? [g.coordinates] : g.coordinates) as LL[][];
    for (const l of parts) linePts.push(...resample(l.map(toM), 15));
  }
  const lineGrid = new Map<string, Pt[]>();
  for (const p of linePts) {
    const k = `${Math.floor(p[0] / 500)},${Math.floor(p[1] / 500)}`;
    (lineGrid.get(k) ?? lineGrid.set(k, []).get(k)!).push(p);
  }
  const crossesLine = (ring: Pt[], cx: number, cy: number): boolean => {
    const gx0 = Math.floor(cx / 500), gy0 = Math.floor(cy / 500);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const p of lineGrid.get(`${gx0 + dx},${gy0 + dy}`) ?? []) if (inRing(p, ring)) return true;
    }
    return false;
  };
  const SP = 480;
  let n = 0;
  for (let gy = 0; gy * SP < heightM; gy++) for (let gx = 0; gx * SP < widthM; gx++) {
    const roll = rnd(), jx = rnd(), jy = rnd(), lr = rnd(), wr = rnd(), ar = rnd(), cr = rnd();
    if (roll < 0.25) continue;
    const cx = (gx + 0.5) * SP + (jx - 0.5) * 140, cy = (gy + 0.5) * SP + (jy - 0.5) * 140;
    // blocks of ~1.2 km share an orientation (furlongs), jittered per parcel
    const blockAngle = ((Math.abs(Math.sin(Math.floor(cx / 1500) * 12.9898 + Math.floor(cy / 1500) * 78.233) * 43758.5453) % 1) - 0.5) * 0.6;
    const ang = blockAngle + (ar - 0.5) * 0.15 + (wr < 0.5 ? 0 : Math.PI / 2);
    const L = 240 + lr * 180, W = 110 + ((wr * 2) % 1) * 110;
    const [ux, uy] = [Math.cos(ang), Math.sin(ang)], [vx, vy] = [-uy, ux];
    const ring: Pt[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + ux * a * L / 2 + vx * b * W / 2, cy + uy * a * L / 2 + vy * b * W / 2] as Pt);
    const probe = [...ring, [cx, cy] as Pt];
    if (!probe.every((p) => inExtent(p))) continue;
    if (probe.some((p) => avoid.some((a) => inRing(p, a)))) continue;
    if (probe.some((p) => cores.some((v) => dist(p, v.c) < v.r))) continue;
    const pad: Pt[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + ux * a * (L / 2 + 12) + vx * b * (W / 2 + 12), cy + uy * a * (L / 2 + 12) + vy * b * (W / 2 + 12)] as Pt);
    if (crossesLine(pad, cx, cy)) continue;
    const crop = cr < 0.45 ? 'plowed' : cr < 0.75 ? 'rye' : 'pasture';
    add({
      kind: 'field', id: `field-${gx}-${gy}`, crop, confidence: 'low',
      source: 'Open-field parcel pattern between the villages (Franziszeischer Kataster strip fields); parcel shapes and December crops (ploughland, winter rye, stubble) generated',
    }, polyGeom([ring]));
    n++;
  }
  console.log('fields', n);
}

// ---------- 7. landmarks (labels) ----------
const LANDMARKS: [string, string, LL, string, string][] = [
  ['zuran', 'Žuráň', [16.73842, 49.17976], 'high', `${OSM}: Žuráň peak (286 m), Napoleon's command post`],
  ['santon', 'Santon', [16.76387, 49.18847], 'high', `${OSM}: Santon peak (296 m) and chapel`],
  ['pratzeberg', 'Pratzeberg', [16.76352, 49.12795], 'high', `${OSM}: Pracký kopec (324 m), the summit of the Pratzen plateau`],
  ['stare-vinohrady', 'Staré Vinohrady', [16.787, 49.149], 'medium', 'Copernicus GLO-30 summit of the northern Pratzen plateau (≈298 m) at the OSM 1805 memorial (49.1480, 16.7861)'],
  ['pratzen-heights', 'Pratzen heights', [16.775, 49.140], 'medium', 'Pratzen plateau centre, Copernicus GLO-30 relief'],
  ['posoritz-post', 'Posoritz post', [16.8262, 49.1852], 'medium', `${OSM}: Stará Pošta, Kovalovice (the old post house on the Olmütz road)`],
  ['krug', 'Krug', [16.7995, 49.1846], 'low', `${OSM}: 'Holubice, kruh' on road 430; the Krug inn on the Olmütz road west of Holubitz (position estimated)`],
  ['kandia', 'Kandia', [16.70578, 49.18721], 'medium', `${OSM}: locality Kandie on the Olmütz road`],
  ['stara-hora', 'Stará hora', [16.76916, 49.11379], 'high', `${OSM}: Stará hora (307 m)`],
];
for (const [id, name, c, conf, src] of LANDMARKS) add({ kind: 'place', id: `${id}-label`, name, confidence: conf, source: src }, polyGeom([labelSquare(c)]));

// ---------- 8. dem-fix: modern earthworks ----------
{
  /** Flatten a corridor round a line in short pieces, each at the median height of the ground either side. */
  const centres: Pt[] = [];
  const corridor = (idBase: string, lines: Pt[][], half: number, probe: number, src: string, pieceM = 200): void => {
    let k = 0;
    for (const l of lines) {
      const pts = resample(l, pieceM / 4);
      for (let i = 0; i + 4 < pts.length + 3; i += 4) {
        const seg = pts.slice(i, Math.min(pts.length, i + 5));
        if (seg.length < 2) continue;
        if (!seg.some((p) => inExtent(p, 300))) continue;
        const mid = seg[Math.floor(seg.length / 2)];
        if (centres.some((c) => dist(c, mid) < half)) continue; // the other carriageway / a parallel track
        centres.push(mid);
        const samples: number[] = [];
        seg.forEach((p, j) => {
          const n = normalAt(seg, j);
          samples.push(elevM([p[0] + n[0] * probe, p[1] + n[1] * probe]), elevM([p[0] - n[0] * probe, p[1] - n[1] * probe]));
        });
        const elevation = Math.round(median(samples) * 10) / 10;
        add({ kind: 'dem-fix', id: `${idBase}-${k++}`, elevation, confidence: 'medium', source: src }, polyGeom([band(seg, half)]));
      }
    }
  };
  const d1 = MAIN.filter((e) => e.type === 'way' && /^motorway/.test(e.tags?.highway ?? '') && e.geometry);
  const d1main = chain(d1.filter((e) => e.tags!.highway === 'motorway').map((w) => geomLL(w.geometry!).map(toM)), 30);
  corridor('dem-fix-d1', d1main, 45, 110, `${OSM}: D1 motorway (1970s–80s): cuttings and embankments flattened to the ground ±110 m either side (Copernicus GLO-30 median)`);
  const links = chain(d1.filter((e) => e.tags!.highway === 'motorway_link').map((w) => geomLL(w.geometry!).map(toM)), 10);
  corridor('dem-fix-d1-link', links, 25, 70, `${OSM}: D1 junction ramps flattened to the ground ±70 m either side (Copernicus GLO-30 median)`);
  const rail = MAIN.filter((e) => e.type === 'way' && e.tags?.railway === 'rail' && e.geometry);
  const railLines = chain(rail.map((w) => geomLL(w.geometry!).map(toM)), 20);
  corridor('dem-fix-rail', railLines, 22, 80, `${OSM}: railway embankments and cuttings (Brno–Přerov 1869, Brno–Veselí 1887) flattened to the ground ±80 m either side (Copernicus GLO-30 median)`);
  // Mohyla míru on the Pratzeberg (1910–12).
  const mound = toM([16.76245, 49.12816]);
  const ringAt = (c: Pt, r: number, n = 24): Pt[] => Array.from({ length: n }, (_, k) => [c[0] + Math.cos((2 * Math.PI * k) / n) * r, c[1] + Math.sin((2 * Math.PI * k) / n) * r] as Pt);
  add({
    kind: 'dem-fix', id: 'dem-fix-mohyla-miru', elevation: Math.round(median(ringAt(mound, 70).map(elevM)) * 10) / 10, confidence: 'medium',
    source: `${OSM}: Mohyla míru (Cairn of Peace, 1910–12) on the Pratzeberg, flattened to the hilltop (Copernicus GLO-30 ring at 70 m)`,
  }, polyGeom([ringAt(mound, 40)]));
  // The Žuráň quarry (modern), south of the hill.
  const q = MAIN.find((e) => e.tags?.landuse === 'quarry' && e.type === 'way' && e.bounds !== undefined && e.bounds.minlat > 49.169 && e.bounds.minlat < 49.17);
  if (q?.geometry) {
    const r = geomLL(q.geometry).map(toM);
    const c = centroid(r);
    const outside = r.map((p) => { const d = dist(p, c) || 1; return elevM([p[0] + ((p[0] - c[0]) / d) * 60, p[1] + ((p[1] - c[1]) / d) * 60]); });
    add({
      kind: 'dem-fix', id: 'dem-fix-zuran-quarry', elevation: Math.round(median(outside) * 10) / 10, confidence: 'low',
      source: `${OSM}: quarry way ${q.id} south of the Žuráň (modern), filled to the ground 60 m outside its rim (Copernicus GLO-30 median)`,
    }, polyGeom([dpRing(r, 2)]));
  }
}

const out = resolve(ROOT, 'public/battles/austerlitz/features.geojson');
writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features }));
const count = new Map<string, number>();
for (const f of features) count.set(f.properties.kind as string, (count.get(f.properties.kind as string) ?? 0) + 1);
console.log(`${features.length} features (${nBuildings} village buildings):`, Object.fromEntries(count));
