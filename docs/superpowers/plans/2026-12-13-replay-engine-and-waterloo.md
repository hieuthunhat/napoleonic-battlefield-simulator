# Replay Engine + Waterloo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser app that replays the Battle of Waterloo (18 Jun 1815, 11:00–21:30) on real period terrain in the approved pixel-art style. It is built on an engine, terrain pipeline and keyframe editor that the next three battles reuse.

**Architecture:** Battle data (JSON) is validated with zod and turned into per-unit **snapshots** by a pure track interpolator, behind a `SnapshotSource` interface that a future command-mode simulation can replace. A pure, deterministic figure layer derives every soldier's position from (snapshot, time, figure index). PixiJS draws terrain tiles, figures, blocks and particles. Terrain is baked offline from a DEM plus hand-traced period features into a pixel-art tile pyramid.

**Tech Stack:** TypeScript 5, Vite 6, PixiJS 8, zod 3, Vitest 2, proj4, `geotiff` + `pngjs` (terrain tool, Node), tsx (scripts).

**Spec:** `docs/superpowers/specs/2026-12-13-napoleonic-battle-replay-design.md`
**Visual reference:** `docs/prototype/waterloo-replay-prototype.html`. Open it in a browser. Its functions `slots`, `updateUnit`, `drawSoldier`, `drawFlag`, `drawGuns`, `spawn`, the `NAT` palette and the terrain bake are the behaviour and look to port.

## Global Constraints

- Desktop browser, nothing to install, static hosting (built `dist/` must work from any static host under a sub-path).
- Look must match the prototype: palettes, figure sprites (infantry 2×3 px, cavalry 4×4 px incl. rider), flags, smoke, dust, flashes, state markers (yellow "!" wavering, red "!" routed, white flag + raised hands surrendered).
- 1 figure = 25 men (`MEN_PER_FIGURE = 25`).
- Finest terrain zoom ≈ **2.5 m per pixel**; figures at true ground scale. Infantry file spacing 0.6 m per man → a figure every 25 men in 2 ranks ≈ 7.5 m apart along the line (= 3 px). Cavalry ≈ 12.5 m (5 px).
- Performance: 60 fps target, 30 fps floor, mid-range laptop, ~20,000 figures (Leipzig scale). Waterloo (~190k men ≈ 7,600 figures) must hit 60 fps.
- Coordinates: metres in a local UTM projection for each battle, origin at the map's north-west corner, **x east, y south**. Time: battle-minutes (float) since `battle.start`.
- Unit states: `forming-up | marching | holding | engaged | melee | wavering | routed | rallying | surrendered`. Formations: `line | column | square | open-order | garrison | battery`.
- Opposing figures never overlap each other or buildings/walls, **except** between units in the same documented `melee` span.
- Every keyframe and event carries ≥1 `sourceRef` and a `confidence` of `documented | reconstructed | estimated`.
- Modern features (Lion's Mound, motorways, modern buildings) are excluded from terrain.
- Command mode is out of scope; the renderer reads only `SnapshotSource`, never keyframes.

## Review Focus

1. **Scrubbing to any time**: before a unit's first keyframe it is absent; after its last it holds its last state; the start, end, and an exact keyframe time all render without error. → Task 4 tests.
2. **Degenerate tracks**: a unit with one keyframe, two keyframes at the same `t`, a child with no track (inherits parent), a unit whose men reach 0 (destroyed: no figures, bodies remain, card says "Destroyed"). → Tasks 4, 7, 13 tests.
3. **Scrub backwards then play**: figures and bodies are identical to a fresh jump to the same time (determinism). → Task 7 test.
4. **Missing terrain tile / failed fetch**: renders the fallback grass colour and logs once. It does not throw or blank the map. → Task 10 test.
5. **Camera extremes and resize**: zoom clamps to [whole-map fit, 2.5 m/px × 2]; panning cannot leave the map; resizing the window keeps the centre. → Task 10 test.

---

## File Structure

```
package.json  tsconfig.json  vite.config.ts  index.html  editor.html
src/
  data/schema.ts        zod schemas + inferred types
  data/load.ts          fetch + parse a battle directory → BattleData
  data/validate.ts      semantic checks → ValidationIssue[]
  sim/time.ts           battle-minute conversion, day segments, clock text
  sim/snapshot.ts       UnitSnapshot type, SnapshotSource interface
  sim/track.ts          TrackSource: keyframe interpolation → snapshots
  sim/formation.ts      slot layouts per formation
  sim/figures.ts        deterministic per-figure positions & poses
  sim/casualties.ts     death order, death times, body positions
  sim/overlap.ts        obstacle / enemy separation, melee exemption
  sim/lod.ts            zoom → level of detail
  render/app.ts         Pixi bootstrap, layer stack, frame loop
  render/camera.ts      Camera: zoom/pan/clamp, screen↔world
  render/terrainLayer.ts  tile pyramid loading
  render/atlas.ts       procedural sprite atlas from palettes
  render/figureLayer.ts near-zoom figures, flags, guns, markers
  render/blockLayer.ts  far/mid unit blocks + labels
  render/fx.ts          smoke, dust, flashes (pooled particles)
  render/palette.ts     uniform & terrain palettes (shared with tools/)
  ui/*.ts               battleSelect, timeline, unitCard, events, oobTree, forces, toggles
  main.ts               app entry
  editor/main.ts        keyframe editor entry
tools/
  terrain/bake.ts       DEM + features.geojson → tiles/ + obstacles.json
  terrain/raster.ts     pure helpers: hillshade, band, feature rasterising
  validate.ts           CLI: validate all battles
public/battles/waterloo/  battle.json oob.json tracks.json events.json features.geojson terrain/
tests/                  mirrors src/ and tools/
```

---

### Task 1: Project scaffold and battle data schema

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts` (`base: './'`), `index.html`, `src/data/schema.ts`
- Test: `tests/data/schema.test.ts`

**Interfaces:**
- Produces (all exported from `src/data/schema.ts`, types via `z.infer`):
  - `Arm = 'infantry'|'cavalry'|'artillery'`, `Confidence`, `UnitState`, `Formation` (values from Global Constraints)
  - `SourceSchema {id, citation, url?}`
  - `BattleMetaSchema {id, name, date, belligerents: {id,name,colour}[], start: string /*ISO local*/, end: string, segments: {start,end}[] /*≥1; nights are gaps*/, extent: {widthM, heightM, utmZone, originLatLon:[lat,lon]}, outcome, sources: Source[]}`
  - `OobNodeSchema {id, name, commander?, nation, side /*belligerent id*/, arm, uniform /*palette key*/, men, guns?, sourceRefs: string[], children?: OobNode[]}` (recursive via `z.lazy`)
  - `KeyframeSchema {t: string, pos: [x,y], facing: number /*deg, 0=north, clockwise*/, formation, state, men, morale /*0–100*/, waypoints?: [x,y][] /*path from previous kf*/, meleeWith?: string[], note?, confidence, sourceRefs: string[] /*min 1*/}`
  - `TracksSchema = Record<unitId, Keyframe[]>`
  - `EventSchema {t, text, units: string[], sourceRefs: string[] /*min 1*/}`
  - `BattleData {meta, oob: OobNode[], tracks, events}`

- [ ] **Step 1: Scaffold.** `npm create vite@latest . -- --template vanilla-ts`, then add `pixi.js@^8 zod@^3 proj4` and dev deps `vitest tsx geotiff pngjs @types/pngjs`. Scripts: `dev`, `build`, `test` (`vitest run`), `validate` (`tsx tools/validate.ts`), `bake` (`tsx tools/terrain/bake.ts`).
- [ ] **Step 2: Write failing tests**: `accepts a minimal valid battle` (one army, one brigade, two keyframes, one event); `rejects keyframe without sourceRefs`; `rejects meleeWith on a non-melee state` (use `.superRefine`); `rejects morale 120`; `rejects unknown formation 'wedge'`.
- [ ] **Step 3: Run** `npx vitest run tests/data/schema.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 4: Implement `src/data/schema.ts`.**
- [ ] **Step 5: Run tests.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: scaffold project and battle data schema`.

### Task 2: Semantic validator, loader and CLI

**Files:**
- Create: `src/data/validate.ts`, `src/data/load.ts`, `tools/validate.ts`
- Test: `tests/data/validate.test.ts`

**Interfaces:**
- Consumes: Task 1 schemas.
- Produces:
  - `validateBattle(d: BattleData): ValidationIssue[]`, where `ValidationIssue {level:'error'|'warn', path:string, message:string}`
  - `loadBattle(baseUrl: string, id: string): Promise<BattleData>` (fetches the four JSON files, zod-parses, throws on schema error)
  - `flattenOob(oob): Map<string, {node: OobNode, parentId: string|null, depth: number}>`

- [ ] **Step 1: Failing tests**, one per rule:
  - `error: keyframe t outside every segment`
  - `error: tracks key not in OOB`
  - `error: meleeWith id not in OOB`
  - `error: meleeWith unit not in melee at that t (must be reciprocal within ±5 min)`
  - `error: sourceRef not in meta.sources`
  - `error: keyframes not sorted by t`
  - `warn: keyframe men > OOB men`
  - `warn: gap > 30 battle-minutes between keyframes of a brigade-level unit (spec done bar)`
  - `warn: children's men sum > parent men by > 10%`
  - `ok: minimal battle → []`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement `validateBattle`, `flattenOob`, `loadBattle`.** Brigade level = OOB nodes whose children are absent or are battalions (depth ≥ 3 under army, or no children).
- [ ] **Step 4: Implement `tools/validate.ts`**: for each dir in `public/battles/*`, read from disk, parse, print issues, and exit 1 on any error.
- [ ] **Step 5: Run tests.** Expected: PASS. Then run `npm run validate` (no battles yet). Expected: "0 battles, 0 errors", exit 0.
- [ ] **Step 6: Commit** `feat: battle validator, loader and validate CLI`.

### Task 3: Time model

**Files:**
- Create: `src/sim/time.ts`
- Test: `tests/sim/time.test.ts`

**Interfaces:**
- Produces:
  - `toMinutes(meta, iso: string): number` (minutes since `meta.start`)
  - `clockText(meta, m: number): string` (`"16:30"`; multi-day battles: `"18 Oct 16:30"`)
  - `Timeline` built by `buildTimeline(meta)`:
    - `{ length: number /*playable minutes, nights removed*/, toBattle(p: number): number, toPlayable(m: number): number, gaps: {at: number /*playable pos*/, label: string}[] }`

- [ ] **Step 1: Failing tests:**
  - `single segment: toBattle is identity, length = end−start`
  - `two segments with a night: toBattle skips the gap, gaps has one marker at the first segment's length`
  - `toPlayable(minute inside a gap) clamps to the start of the next segment`
  - `clockText single-day omits the date, multi-day includes it`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: battle time model with collapsed nights`.

### Task 4: Snapshots and track interpolation

**Files:**
- Create: `src/sim/snapshot.ts`, `src/sim/track.ts`
- Test: `tests/sim/track.test.ts`

**Interfaces:**
- Consumes: `BattleData`, `flattenOob`, `toMinutes`.
- Produces:
  - `UnitSnapshot {id, pos: [x,y], facing: number /*rad, 0=north*/, formation, state, stateSince: number, men, morale, meleeWith: string[], note: string|null, confidence, sourceRefs, moving: boolean, heading: number /*rad of travel*/}`
  - `interface SnapshotSource { at(m: number): Map<string, UnitSnapshot> }`: units absent from the map are not on the field
  - `class TrackSource implements SnapshotSource`, constructed with `(data: BattleData)`

- [ ] **Step 1: Failing tests:**
  - `before first keyframe → absent`
  - `after last keyframe → last values, moving=false`
  - `midway between two keyframes → pos/men/morale linearly interpolated; formation/state from the earlier kf`
  - `with waypoints → pos at 50% of time lies at 50% of the polyline's arc length`
  - `two keyframes with equal t → the later one wins, no NaN`
  - `single keyframe → constant from its t onward`
  - `child without a track inherits the parent pos offset by its layout slot (children spread along parent's front, 1.2× child frontage apart), parent formation/state, and men scaled by the child's OOB share`
  - `stateSince = t of the earliest consecutive kf with the same state`
  - `note = latest non-empty note at or before t`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Precompute each unit's keyframes in minutes plus cumulative polyline lengths at construction. `at()` uses binary search per unit.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: snapshot interface and keyframe track source`.

### Task 5: Formation layouts

**Files:**
- Create: `src/sim/formation.ts`
- Test: `tests/sim/formation.test.ts`

**Interfaces:**
- Produces:
  - `slotLayout(arm: Arm, formation: Formation, n: number, guns?: number): [number, number][]`: local metres, `x` = along the front (right positive), `y` = depth behind the front (positive), centred on the unit position
  - `frontage(arm, formation, n): number` (metres)
  - Constants: `INF_SPACING = 7.5`, `CAV_SPACING = 12.5`, `GUN_SPACING = 20`

- [ ] **Step 1: Failing tests:**
  - `line: 2 ranks, 40 figures → x spans 19×7.5 m, two y values 0 and 7.5`
  - `column: ≤8 files wide`
  - `square: all slots on the perimeter of a square, centred on 0,0`
  - `open-order: deterministic (same n → identical array), width ≥ n×5.5 m`
  - `garrison: all slots within a 40×35 m box`
  - `battery: guns×20 m frontage, crew 2 per gun behind`
  - `cavalry line uses 12.5 m spacing`
  - `n=0 → []`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, porting the prototype's `slots()` scaled from px to metres (×2.5).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: formation slot layouts`.

### Task 6: Deterministic figure placement and state behaviour

**Files:**
- Create: `src/sim/figures.ts`
- Test: `tests/sim/figures.test.ts`

**Interfaces:**
- Consumes: `UnitSnapshot`, `slotLayout`, `OobNode` (arm, uniform).
- Produces:
  - `Pose = 'stand'|'walk'|'fire'|'hands-up'|'fallen'`
  - `Figure {unitId, idx, x, y, pose, frame: 0|1}`
  - `placeFigures(unit: OobNode, snap: UnitSnapshot, m: number, alive: number[] /*figure idx*/, enemyPos?: [x,y]): Figure[]`: pure; the same inputs give identical output
  - `hash2(a: number, b: number): number` (0..1, exported for reuse)

Behaviours, ported from the prototype and scaled to metres:
- slot → world via unit facing
- **wavering**: 30% of figures 7–20 m behind their slot, plus ±2.5 m jitter keyed on `floor(m*4)`
- **routed**: scatter radius `min(120, 15 + 4.25*(m−stateSince))` m, biased away from the facing
- **rallying**: for the first 4 min, slots offset by a shrinking random spread
- **surrendered**: tight cluster radius 15 m, pose `hands-up`
- **engaged cavalry**: squadron waves of 6 files; phase `((m/6) + squadron*0.17 + unitHash*0.3) % 1`; advance 0–60 m with smoothstep (0–.35 advance, .35–.5 hold, .5–.8 withdraw, .8–1 re-form)
- **melee**: the figures of both units are scattered across a contact zone. The zone is a 60 × 40 m ellipse at the midpoint of the two unit positions. Each figure is placed at a hashed point in the zone, with jitter keyed on `floor(m*6)`.
- **marching**: pose `walk`, `frame = (floor(m*8)+idx)&1`
- **engaged infantry**: pose `fire` for ~3% of figures, chosen by a hash of `floor(m*10)`

- [ ] **Step 1: Failing tests:**
  - `same inputs twice → deep-equal output (determinism)`
  - `line facing north: all figures within frontage/2 of pos in x`
  - `routed: mean distance from pos grows between stateSince+1 and stateSince+10`
  - `engaged cavalry: max forward offset ≤ 60 m, and at phase 0.9 all squadrons are within 5 m of their slots`
  - `melee: figures of both units within the contact ellipse`
  - `surrendered: every pose is hands-up`
  - `alive=[] → []`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: deterministic figure placement with state behaviours`.

### Task 7: Casualties and bodies

**Files:**
- Create: `src/sim/casualties.ts`
- Test: `tests/sim/casualties.test.ts`

**Interfaces:**
- Consumes: `TrackSource` keyframes (minutes), `placeFigures`, `hash2`.
- Produces:
  - `class Casualties`, constructed with `(data: BattleData, track: TrackSource)`
  - `aliveAt(unitId, m): number[]`: figure indices still standing; death order is a seeded permutation of `0..maxFigures−1` per unit; alive count = `round(men(m)/25)`
  - `bodiesAt(m): {x, y, uniform, arm}[]`: every figure dead by `m`, at its position at its death time. Death time is found by solving the men curve for the threshold `(rank+1)*25` and computing the position once with `placeFigures`. Cache per figure.

- [ ] **Step 1: Failing tests:**
  - `aliveAt shrinks as men drop; count = round(men/25)`
  - `bodiesAt(m2) ⊇ bodiesAt(m1) for m2>m1`
  - `bodiesAt(m) after scrubbing back and forth equals a fresh Casualties instance at m (determinism)`
  - `unit reaching men=0 → aliveAt empty, bodies = all its figures`
  - `men increasing between keyframes (reinforcement) → figures revive, no duplicate bodies`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: deterministic casualties and bodies`.

### Task 8: Overlap resolution

**Files:**
- Create: `src/sim/overlap.ts`
- Test: `tests/sim/overlap.test.ts`

**Interfaces:**
- Consumes: `Figure[]`, obstacles from `obstacles.json` (Task 9 format: `{rects: [x0,y0,x1,y1][], polys: [x,y][][]}` in metres), side per unit, melee pairs.
- Produces:
  - `resolveOverlap(figs: Figure[], unitSide: Map<string,string>, obstacles: Obstacles, meleePairs: Set<string> /*"a|b" sorted*/): Figure[]`
  - Each figure is pushed out of any building/wall obstacle and out of the bounding box (+5 m) of every opposing unit. The push goes along the reverse of its own unit's facing, falling back to the nearest edge. Figures whose units are in `meleePairs` are exempt from each other. Use a uniform grid (50 m cells) so it runs in O(n).

- [ ] **Step 1: Failing tests:**
  - `cavalry figure inside an enemy square's box → moved outside it`
  - `figure inside a building rect → moved outside`
  - `melee pair → figures left mixed`
  - `friendly overlap is untouched`
  - `8,000 figures resolve in < 8 ms (performance guard, generous on CI)`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: overlap resolution with melee exemption`.

### Task 9: Terrain bake tool

**Files:**
- Create: `tools/terrain/raster.ts`, `tools/terrain/bake.ts`, `src/render/palette.ts`
- Test: `tests/tools/raster.test.ts`

**Interfaces:**
- Consumes: `battle.json` extent; a DEM GeoTIFF at `data-src/<battle>/dem.tif` (git-ignored; Copernicus GLO-30, downloaded manually, steps in `tools/terrain/README.md`); `features.geojson` in lon/lat.
- Feature `properties.kind` is one of:
  - `building`, `walled-farm`, `wall`
  - `wood`, `orchard`, `hedge`
  - `road`, `lane`, `sunken-lane`
  - `stream`, `river`, `marsh`
  - `field`, with `crop`: `wheat | rye | plowed | clover | pasture`
  - `dem-fix`, a polygon with `elevation`, used to undo modern earthworks such as the Lion's Mound
- Produces:
  - `public/battles/<id>/terrain/z{0..N}/{tx}_{ty}.png`: 256-px tiles, z=N at 2.5 m/px, each lower level ×2 coarser, z0 fits in one tile
  - `public/battles/<id>/terrain/obstacles.json`: buildings, walled farms, walls and rivers as rects/polys in metres
  - `public/battles/<id>/terrain/meta.json`: `{maxZoom, metresPerPixelAtMax: 2.5, widthPx, heightPx}`
  - `src/render/palette.ts` exports `TERRAIN`, `CROPS`, `UNIFORMS`, the prototype's colours. Add `ru` (dark green coat), `au` (white coat), `pr`, `fr-line`, `fr-guard`, `fr-cuirassier`, `fr-lancer`, `br-line`, `br-rifles`, `kgl`, `brunswick`, `nl`, `nassau`, `br-heavy-cav`, `br-light-cav`. Keys match OOB `uniform`.

- [ ] **Step 1: Failing tests** (synthetic 64×64 DEM, no files):
  - `hillshade: NE-facing slope lighter than SW-facing`
  - `band index stays within the palette length`
  - `rasterise a field polygon: furrow rows every 3 px in the crop palette`
  - `road polyline: 3-px core with edge colour`
  - `dem-fix polygon flattens the elevation inside it`
  - `tile pyramid: z0 is 1 tile; zN tile count = ceil(widthPx/256)×ceil(heightPx/256)`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement `raster.ts`**, ported from the prototype's `bake()`, `road()`, `forest()`, `bld()`, `wall()`, all seeded and deterministic. Then implement `bake.ts`: reproject with proj4 to UTM, resample the DEM bilinearly to 2.5 m, apply the dem-fixes, paint the bands and hillshade, rasterise the features in order (fields, hedges, streams, roads, woods, buildings), cut the tiles, downsample for the lower zooms, and write the obstacles.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: terrain bake pipeline`.

### Task 10: Renderer core: app, camera, terrain layer, LOD

**Files:**
- Create: `src/render/app.ts`, `src/render/camera.ts`, `src/render/terrainLayer.ts`, `src/sim/lod.ts`, `src/main.ts`
- Test: `tests/render/camera.test.ts`, `tests/sim/lod.test.ts`, `tests/render/terrainLayer.test.ts`

**Interfaces:**
- Produces:
  - `class Camera`, constructed with `(viewW, viewH, worldW, worldH)`
    - fields: `metresPerPixel`, `x`, `y` (world centre)
    - methods: `zoomAt(screenX, screenY, factor)`, `pan(dxScreen, dyScreen)`, `resize(w, h)`, `worldToScreen`, `screenToWorld`, `frame(bbox)`
    - clamps zoom to [fit-whole-map, 1.25 m/px], and clamps the centre so the view never leaves the map
  - `lodFor(metresPerPixel): 'far'|'mid'|'near'`: far > 12, mid 4–12, near < 4, with a 10% hysteresis band given the previous LOD
  - `TerrainLayer.update(camera)`: chooses the zoom level, loads visible tiles, evicts with LRU (max 256). A failed tile shows a `TERRAIN.fallback` rect and logs once per URL.
  - `createApp(canvasParent): {app, layers: {terrain, bodies, figures, fx, blocks, overlay}}`

- [ ] **Step 1: Failing tests:**
  - camera:
    - `zoomAt keeps the world point under the cursor fixed`
    - `zoom clamps at both ends`
    - `pan clamps at the map edges`
    - `resize keeps the centre`
  - LOD: `thresholds and hysteresis`
  - terrainLayer, with mocked fetch: `404 tile → fallback sprite, single console.warn`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `main.ts` mounts the app. For now it loads a battle id from the `?battle=` query and shows terrain only. Mouse wheel zooms, drag pans, dblclick frames the selected unit (wired in Task 13).
- [ ] **Step 4: Run tests.** Expected: PASS. Then run `npm run dev` with a stub `public/battles/test/` (a tiny 2-tile bake of the synthetic DEM, committed as a fixture). Pan and zoom by hand: crisp pixels (`TextureStyle.defaultOptions.scaleMode = 'nearest'`).
- [ ] **Step 5: Commit** `feat: renderer core with camera, terrain tiles, LOD`.

### Task 11: Sprites, figure layer, block layer

**Files:**
- Create: `src/render/atlas.ts`, `src/render/figureLayer.ts`, `src/render/blockLayer.ts`
- Test: `tests/render/atlas.test.ts`

**Interfaces:**
- Consumes: `UNIFORMS`, `Figure[]`, bodies, snapshots, `lodFor`.
- Produces:
  - `buildAtlas(): {texture, frame(uniform, arm, pose, frame, facingQuadrant): Rectangle}`: drawn into an offscreen canvas at startup, prototype pixel layouts, covering every uniform × pose
  - `FigureLayer.draw(figs, bodies, snapshots, camera)`: pooled `Sprite`s in a `ParticleContainer`; flags per unit (bearer is the figure nearest the slot centre; white flag when surrendered; none when routed); guns for batteries; "!" markers; y-sorted
  - `BlockLayer.draw(snapshots, oob, camera, lod)`:
    - far: one block per division, coloured by side, with label and state icon, plus an arrow showing the heading if moving
    - mid: one block per brigade, shaped by its formation frontage, with a flag
    - cross-fade alpha across the hysteresis band

- [ ] **Step 1: Failing test**: `atlas has a frame for every UNIFORMS key × arm × pose × frame`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Wire into `main.ts`'s frame loop:
  1. `snapshots = track.at(m)`
  2. for each unit on screen: `placeFigures` → `resolveOverlap`
  3. `figureLayer` / `blockLayer` draw by LOD

  During playback only, smooth each figure toward its target at ≤ 65 m per battle-minute (routed 100). On a scrub, snap to the target.
- [ ] **Step 4: Run tests.** Expected: PASS. Open `?battle=test` (fixture now includes a 2-unit oob/tracks). Check visually against the prototype at near zoom.
- [ ] **Step 5: Commit** `feat: sprite atlas, figure and block layers`.

### Task 12: Effects

**Files:**
- Create: `src/render/fx.ts`
- Test: `tests/render/fx.test.ts`

**Interfaces:**
- Produces: `Fx.step(dtMinutes, snapshots, figs)` and `Fx.draw(camera)`, with a pool of 4,000 particles.
- Spawn rates are the prototype's, per figure per battle-minute:
  - engaged infantry: smoke 0.13 (column 0.04)
  - artillery: 0.9 per gun
  - marching dust: 0.05 (cavalry 0.12)
  - engaged cavalry: flash pixels
- Wind drift +3.5 m/min east, −1 m/min north.
- `Fx.clear()` is called on every scrub. Nothing spawns while paused.

- [ ] **Step 1: Failing tests**: `paused (dt=0) spawns nothing`, `pool never exceeds 4000`, `clear empties`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: smoke, dust and flash effects`.

### Task 13: Replay UI

**Files:**
- Create: `src/ui/battleSelect.ts`, `src/ui/timeline.ts`, `src/ui/unitCard.ts`, `src/ui/events.ts`, `src/ui/oobTree.ts`, `src/ui/forces.ts`, `src/ui/toggles.ts`, `src/ui/style.css`
- Modify: `src/main.ts`, `index.html`
- Test: `tests/ui/unitCard.test.ts`, `tests/ui/timeline.test.ts` (jsdom)

**Interfaces:**
- Consumes: `Timeline`, `clockText`, snapshots, `flattenOob`, `BattleData.events`, `Camera.frame`.
- Produces: the UI per spec §5.1. Specifics:
  - **battle select**: reads `public/battles/index.json` (`[{id, name, date, thumbnail}]`)
  - **timeline**:
    - play/pause (Space), speed options 0.5/1/2/4 battle-min per second, default 1
    - "next event" button (N), scrubber in playable minutes, event ticks, night-gap markers
  - **unit card**:
    - parent chain, commander, nation, formation, state (coloured as the prototype's `STCOL`)
    - men now/start, morale bar, note, confidence and sources
    - "Not yet on the field (arrives HH:MM)" before the unit's first keyframe; "Destroyed" at men=0
  - **events**: click → jump and select the first involved unit
  - **OOB tree**: click → select and `camera.frame`
  - **forces**: totals per belligerent
  - **toggles**: unit names, place names, movement trails (last 60 min of the selected unit), and show-estimated (dotted outline on `estimated` snapshots)
  - an **About** dialog listing `meta.sources`

- [ ] **Step 1: Failing tests:**
  - unit card:
    - `before arrival shows "Not yet on the field (arrives 16:30)"`
    - `men 0 → "Destroyed"`
    - `shows confidence and source citations`
  - timeline:
    - `Space toggles play`
    - `next event jumps to the first event after now`
    - `the scrubber value maps through Timeline.toBattle`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS. Then `npm run dev`, fixture battle: every control works by hand.
- [ ] **Step 5: Commit** `feat: replay UI panels and controls`.

### Task 14: Keyframe editor

**Files:**
- Create: `editor.html`, `src/editor/main.ts`, `src/editor/io.ts`, `vite-plugin-battle-save.ts` (dev-server middleware: `POST /__save/<battle>/<file>` writes JSON into `public/battles/`; dev only)
- Test: `tests/editor/io.test.ts`

**Interfaces:**
- Consumes: the full renderer, `TrackSource`, `validateBattle`.
- Produces: an editor at `/editor.html?battle=<id>`:
  - same map and timeline, plus a side panel
  - pick a unit in the OOB tree, drag it on the map → upsert a keyframe at the current time
  - Alt-drag adds waypoints to the segment ending at this keyframe
  - fields: formation, state, men, morale, facing (rotate with R/Shift-R), meleeWith picker, note, confidence, sources multi-select
  - delete keyframe; copy the previous keyframe forward
  - live validation list (click an issue → jump to it)
  - Ctrl-S saves via the middleware
- `upsertKeyframe(tracks, unitId, kf): Tracks` (keeps sorting; replaces within ±0.5 min) and `deleteKeyframe(...)` in `io.ts`.

- [ ] **Step 1: Failing tests:**
  - `upsert inserts in order`
  - `upsert replaces within 0.5 min`
  - `delete removes only that kf`
  - `round-trip through JSON keeps the schema valid`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS. Then by hand: create, move, save and reload a keyframe on the fixture battle; the file on disk changes; `npm run validate` passes.
- [ ] **Step 5: Commit** `feat: keyframe editor`.

### Task 15: Waterloo terrain

**Files:**
- Create: `public/battles/waterloo/battle.json`, `public/battles/waterloo/features.geojson`, the baked `public/battles/waterloo/terrain/**`, `public/battles/index.json`
- Test: `npm run validate` and `npm run bake waterloo` succeed

**Content:**
- Extent: about 6 × 5 km covering:
  - Mont-Saint-Jean (N) to Rossomme (S)
  - Braine-l'Alleud road / Merbe-Braine (W) to Frischermont and the Bois de Paris (E)
- Segments: 1815-06-18T11:00 to 21:30.
- Sources for tracing (georeference them in QGIS, then trace into GeoJSON):
  - the Ferraris map (1770s)
  - W.B. Craan's survey (1816)
  - Siborne's model plans
- Must include:
  - Hougoumont: château, farm buildings, chapel, walled garden, orchard and wood
  - La Haye Sainte (walled farm, gravel pit, abatis), Papelotte, La Haie, Frischermont, Smohain
  - Plancenoit village and church, La Belle Alliance, Rossomme, Mont-Saint-Jean farm and village
  - the Ohain road (sunken where it was), the Brussels and Nivelles chaussées
  - the Smohain stream and the Lasne valley
  - the Bois de Paris
  - field parcels with crop where documented (tall rye in the valley)
- `dem-fix` polygons for the Lion's Mound and the ridge spoil area.

- [ ] **Step 1:** Download the DEM tile(s) into `data-src/waterloo/` per the README.
- [ ] **Step 2:** Write `battle.json`: meta, extent, sources list with full citations.
- [ ] **Step 3:** Trace `features.geojson`. Each feature's `properties.source` names the map it was traced from.
- [ ] **Step 4:** Run `npm run bake waterloo`. Expected: tiles + `obstacles.json` written, no errors.
- [ ] **Step 5:** Open `/?battle=waterloo` (terrain only). Compare against Craan's map: the farms, roads and ridge are where they should be, and no Lion's Mound appears.
- [ ] **Step 6: Commit** `data: Waterloo terrain`. Commit baked tiles too, so static hosting needs no build-time GIS.

### Task 16: Waterloo order of battle

**Files:**
- Create: `public/battles/waterloo/oob.json`
- Test: `npm run validate`

**Content:**
- **Armée du Nord** units on the field:
  - I, II and VI Corps
  - the Imperial Guard
  - III and IV Cavalry Corps, plus the attached cavalry divisions
  - artillery, including the Grand Battery
- **Wellington's army**:
  - every division and brigade incl. KGL, Hanoverian, Brunswick, Nassau and Netherlands units
  - cavalry brigades, batteries
- **Prussian** IV Corps (Bülow), II Corps elements, I Corps (Zieten) elements that reached the field
- Down to brigade everywhere. Down to battalion for:
  - Hougoumont (Coldstream, 3rd Foot Guards, Nassau and Hanoverian detachments, Bauduin/Soye/Foy attackers)
  - La Haye Sainte (2nd Light Bn KGL plus reinforcements)
  - Ompteda's brigade
  - the Middle Guard battalions of the final attack
- Strengths at the start of the battle.
- Sources, preferring free ones:
  - the Nafziger collection (CARL)
  - Siborne, *History of the War in France and Belgium in 1815* (public domain)
  - with citations to Adkin and Hofschröer for checks
- `uniform` keys from Task 9.

- [ ] **Step 1:** Compile, checking army totals against the sources (≈73k French, ≈68k Allied, ≈50k Prussian by the evening).
- [ ] **Step 2:** Run `npm run validate`. Expected: no errors; warnings only for intentional parent/child mismatches, each with a note.
- [ ] **Step 3: Commit** `data: Waterloo order of battle`.

### Task 17: Waterloo tracks and events

**Files:**
- Create: `public/battles/waterloo/tracks.json`, `public/battles/waterloo/events.json`
- Test: `npm run validate` gives 0 errors and 0 "gap > 30 min" warnings. Every famous-moment event below exists.

Done bar (spec §5.7): every brigade tracked; keyframes ≤ 30 min apart plus every key moment; battalion level at Hougoumont, La Haye Sainte, Papelotte and the Guard's attack; `estimated` flagged.

Enter the data with the editor in five phases, **one commit each**. Run `npm run validate` after each. Watch the phase back in the app before committing.

- [ ] **Step 1: 11:00–13:30.**
  - deployment
  - Reille's attack on Hougoumont (incl. the north-gate break-in as `melee`)
  - the Grand Battery opens
  - Commit `data: Waterloo tracks 11:00–13:30`.
- [ ] **Step 2: 13:30–15:00.**
  - d'Erlon's I Corps attack
  - Bijlandt's brigade breaks
  - Picton's counter-attack
  - the Union and Household Brigade charge as `melee` through the columns
  - the British cavalry are cut up by Jacquinot's lancers
  - Commit.
- [ ] **Step 3: 15:00–18:00.**
  - Ney's massed cavalry charges against the squares: cavalry waves; **no melee unless documented**
  - Bülow reaches Plancenoit (~16:30)
  - Lobau's VI Corps
  - Commit.
- [ ] **Step 4: 18:00–19:30.**
  - La Haye Sainte falls (`melee`, then surrendered/routed garrison)
  - Ompteda's battalion ridden down (`melee`)
  - Young and Old Guard fighting at Plancenoit
  - Zieten arrives at Papelotte
  - Commit.
- [ ] **Step 5: 19:30–21:30.**
  - the Middle Guard's attack, then Maitland's Guards and Colborne's 52nd
  - "La Garde recule"
  - general advance, French collapse, the Guard squares retiring
  - Wellington and Blücher meet near La Belle Alliance (event)
  - Commit.

### Task 18: Performance check and static build

**Files:**
- Create: `tools/perf.md` (method + results), `.github/workflows/pages.yml` (optional; only if the user wants hosting)
- Modify: whatever the profile shows is hot

- [ ] **Step 1:** Run `npm run build && npx vite preview`, open `?battle=waterloo`, and jump to 16:30 and 19:45. Use the Chrome Performance panel at near zoom (centre) and far zoom.
  - Expected: ≥ 60 fps at both.
  - Record the results in `tools/perf.md`.
- [ ] **Step 2: Synthetic scale test.**
  - Run `?battle=test&stress=20000`. The query flag makes the fixture loader clone units up to 20,000 figures.
  - Expected: ≥ 30 fps zoomed in and zoomed out.
  - If it misses: cull off-screen units before `placeFigures`, and skip `resolveOverlap` for units far from the enemy.
- [ ] **Step 3:** Run `npm test && npm run validate`. Expected: all pass.
- [ ] **Step 4: Commit** `perf: verify Waterloo and 20k-figure performance`.

---

**Follow-up plans (not in this plan):** Austerlitz, Borodino and Leipzig. Each repeats Tasks 15–17 for its battle. Leipzig also exercises multi-segment timelines and the 20k-figure path for real.
