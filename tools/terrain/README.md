# Terrain bake

`npm run bake -- <battleId>` turns a DEM and hand-traced period features into
`public/battles/<id>/terrain/`:

- `z{0..N}/{tx}_{ty}.png`: 256-px tiles. `zN` is 2.5 m/px, each lower level is 2× coarser,
  `z0` is a single tile. Edge tiles are padded with transparent pixels.
- `obstacles.json`: `{rects: [x0,y0,x1,y1][], polys: [x,y][][]}` in metres (x east, y south of
  the NW origin). Buildings, walled-farm perimeter walls, free-standing walls and rivers.
- `meta.json`: `{maxZoom, metresPerPixelAtMax: 2.5, widthPx, heightPx}`.

Inputs:

- `public/battles/<id>/battle.json`: `extent {widthM, heightM, utmZone, originLatLon: [lat, lon]}`
  (NW corner).
- `public/battles/<id>/features.geojson`: features in lon/lat (EPSG:4326).
- `data-src/<id>/dem.tif`: the DEM (git-ignored; download it yourself, below).

## 1. Download the DEM (Copernicus GLO-30)

Copernicus GLO-30 is a free 30 m DEM in EPSG:4326, published as 1°×1° Cloud-Optimised GeoTIFFs
in the public AWS bucket `copernicus-dem-30m` (no account needed). Tiles are named after their
south-west corner:

```
Copernicus_DSM_COG_10_N50_00_E004_00_DEM/Copernicus_DSM_COG_10_N50_00_E004_00_DEM.tif
```

covers 50–51°N, 4–5°E (Waterloo). West longitudes use `W`, south latitudes `S`
(e.g. `..._N51_00_W001_00_DEM`).

Work out which tiles the battle extent touches (origin lat/lon, plus `widthM`/`heightM`), then:

```sh
mkdir -p data-src/waterloo && cd data-src/waterloo
T=Copernicus_DSM_COG_10_N50_00_E004_00_DEM
curl -O https://copernicus-dem-30m.s3.amazonaws.com/$T/$T.tif
# or: aws s3 cp --no-sign-request s3://copernicus-dem-30m/$T/$T.tif .
```

## 2. Merge and clip to `dem.tif`

Keep it in EPSG:4326 (the bake reprojects each 2.5 m pixel itself, bilinearly). Clip with a margin
of ~0.01° around the extent so edge pixels have neighbours:

```sh
# several tiles → one virtual mosaic
gdalbuildvrt mosaic.vrt Copernicus_DSM_COG_10_*.tif
# clip: -te <minLon> <minLat> <maxLon> <maxLat>
gdalwarp -te 4.36 50.64 4.46 50.70 -r bilinear -of GTiff -co COMPRESS=DEFLATE mosaic.vrt dem.tif
```

Then `npm run bake -- waterloo`.

## 3. `features.geojson` conventions

A `FeatureCollection` in lon/lat. Every feature has `properties.kind`; features without one are
ignored. Polygons may be `Polygon` or `MultiPolygon` (holes are respected); lines are
`LineString` or `MultiLineString`.

| `kind` | geometry | notes | obstacle? |
| --- | --- | --- | --- |
| `building` | polygon | `roof: "slate"` for slate, default red tile | yes (rect if axis-aligned, else poly) |
| `walled-farm` | polygon | courtyard with 1-px wall outline; put its buildings on top as `building` | its perimeter wall only (1 m), so a garrison fits inside |
| `wall` | line | free-standing wall | yes (1 m thick) |
| `wood` | polygon | seeded random trees | no |
| `orchard` | polygon | trees on a 15 m grid | no |
| `hedge` | line | broken dark-green line | no |
| `road` | line | 3-px (7.5 m) paved/chaussée | no |
| `lane` | line | 2-px track | no |
| `sunken-lane` | line | lane with dark banks and hedges (e.g. the Ohain road) | no |
| `stream` | line | `widthM` (default 4) | no |
| `river` | line | `widthM` (default 10) | yes (buffered by `widthM`) |
| `marsh` | polygon | | no |
| `field` | polygon | `crop`: `wheat`, `rye`, `plowed`, `clover` or `pasture` (default `pasture`) | no |
| `dem-fix` | polygon | `elevation` (m): flattens the DEM inside, to undo modern earthworks such as the Lion's Mound | no |

Optional on every feature:

- `id`: stable id; seeds the tree/furrow dither so a feature looks the same between bakes even if
  others are added (otherwise the seed is `kind:index`).
- `source`: where the trace comes from (map sheet, plate, page), for review. Not used by the bake.

Paint order: elevation bands + hillshade, fields, hedges, marsh, streams/rivers, roads, woods/orchards,
walled farms/walls, buildings. Modern features (the Lion's Mound, motorways, modern buildings) must
not be traced.
