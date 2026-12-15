# Performance check (Task 18)

## Verdict

| Target | M2, 1× | Mid-range stand-in (M2 at 2× CPU throttle) |
|---|---|---|
| Waterloo ≥ 60 fps, near and far zoom | Met | Met at near and far zoom. **Missed at 19:45 in the near/mid cross-fade band (45 fps).** |
| ≥ 30 fps with ~20,000 figures | Met (37 fps) | **At risk: 18–22 fps.** On a real mid-range laptop this floor is unverified, and on these numbers likely missed. |

4× throttling is a **pessimistic bound**, not the mid-range stand-in.

## Targets (plan, Task 18)

- Waterloo, `?battle=waterloo`, at 16:30 and 19:45, near zoom (centre) and far zoom: **≥ 60 fps**.
- Synthetic scale test, `?battle=test&stress=20000`, zoomed in and zoomed out: **≥ 30 fps**.

## Hardware: please read this first

- Apple M2 (8 CPU cores, 10-core GPU), 16 GB RAM, macOS (Darwin 27.2). Chrome 158.
- Canvas 1106 × 663 CSS px at devicePixelRatio 2, so the backing store is 2212 × 1326. The display runs at 60 Hz.

**Caveat:** this machine is not a "mid-range laptop". It is faster than the plan's reference machine. As a
stand-in for one, the key scenarios were also run with Chrome DevTools **2× CPU throttling**. Every scenario
was also run with **4× throttling** as a pessimistic bound. Throttling slows the
main thread only; it does not slow the GPU.

## Method

1. `npm run build && npx vite preview --port 4173`. This is the production build; port 5173 was already in use.
2. The chrome-devtools MCP loaded the page with `tools/perf/sampler.js` as the init script. The sampler wraps
   `requestAnimationFrame` and records the duration of every callback, which covers the Pixi ticker: clock,
   scene, overlays, panels and the WebGL render submit.
3. `tools/perf/run.js` was evaluated in the page. It starts playback at speed "normal", which is about
   1 battle-min per second, so each run drifts about 15 battle-minutes. For each zoom it:
   - resets to fit (whole map);
   - wheels N notches in (× 1/1.15 each) at the view centre;
   - settles for 0.7 s;
   - samples for 3 s.

   It reports:
   - **fps**: the mean rAF interval.
   - **work**: the summed rAF callback time per frame, mean and p95. This is the main-thread headroom
     number; the GPU time is not included.
4. Zooms (Waterloo, where fit is 7.54 m/px):

   | Name | Notches | m/px | What is drawn |
   |---|---|---|---|
   | near | 7 | 2.84 | figures |
   | nearWide | 6 | 3.26 | the widest view that draws figures only |
   | fade | 5 | 3.75 | inside the 3.6–4.4 m/px near/mid cross-fade, so figures **and** brigade blocks are drawn: the heaviest band |
   | far | 0 | 7.54 | fit. Measured with brigade blocks only: at the time the far threshold was an absolute 12 m/px, which the whole Waterloo map never reached at this canvas size. See the R36 note below. |

   **R36 (after these measurements):** the mid/far threshold now follows the whole-map fit scale:
   `fit / 1.25`, clamped to 6–12 m/px (`farThreshold` in `src/sim/lod.ts`). The near threshold stays at
   4 m/px and 12 m/px remains the upper bound. Here fit is 7.54 m/px, so the far threshold is 6.03 m/px
   (cross-fade 5.43–6.64) and the fit view draws division blocks. Blocks are also split into spatial
   clusters (single-link, 250 m gap between footprints; `clusterLeaves` in `src/render/blockModel.ts`), so
   fit zoom draws 71 (12:00) to 120 (20:30) division-cluster blocks, against the 141–164 brigade blocks
   measured below. The "far" rows are therefore a pessimistic bound for the block count. Clustering adds
   ~0.1 ms per frame to the aggregation of both tiers (Node, M2: 0.37 → 0.50 ms at 19:45).

5. "Before" is commit 3f94c60 plus only the stress flag (so the stress test could run). It was built in a
   temporary worktree and served side by side on another port, using the same procedure.
6. Profiles came from DevTools performance traces of an unminified build (`vite build --minify false`).
   They were taken at 4× throttling for Waterloo and 1× for the stress test.

## Results

The fps cells show **fps / work mean (p95) in ms**.

### Waterloo at 1× (M2)

| Time | Zoom | Before | After |
|---|---|---|---|
| 16:30 | near | 60 / 2.6 (3.8) | 60 / 3.2 (3.7) |
| 16:30 | nearWide | 60 / 5.1 (7.5) | 60 / 4.4 (4.9) |
| 16:30 | fade | 60 / 8.4 (10.3) | 60 / 6.5 (7.0) |
| 16:30 | far | 60 / 2.7 (3.6) | 60 / 2.2 (2.6) |
| 19:45 | near | 60 / 5.5 (7.4) | 60 / 4.2 (5.5) |
| 19:45 | nearWide | 60 / 6.7 (7.9) | 60 / 6.0 (6.8) |
| 19:45 | fade | 58 / 11.5 (16.2) | 60 / 9.8 (11.7) |
| 19:45 | far | 60 / 3.1 (4.5) | 60 / 2.5 (2.9) |

**Target met on the M2:** 60 fps at near and far zoom, at both times.

### Waterloo at 2× CPU throttling (mid-range stand-in, after the fixes)

| Time | near | nearWide | fade | far |
|---|---|---|---|---|
| 16:30 | 60 / 6.7 (8.9) | 60 / 9.2 (11.6) | 59.3 / 13.8 (16.7) | 60 / 4.4 (5.8) |
| 19:45 | 60 / 7.9 (9.9) | 60 / 11.8 (14.0) | **45.1 / 20.2 (25.0)** | 60 / 4.5 (5.6) |

Near and far zoom hold 60 fps. **At 19:45 the cross-fade band (3.6–4.4 m/px), where figures and brigade blocks
are both drawn, misses the 60 fps target at 45 fps.** The 16:30 cross-fade run is borderline at 59.3 fps.

### Waterloo at 4× CPU throttling (pessimistic bound)

| Time | Zoom | Before | After |
|---|---|---|---|
| 16:30 | near | 56.7 / 14.3 (16.6) | 60 / 10.9 (12.7) |
| 16:30 | nearWide | 42.3 / 20.1 (23.2) | 50.7 / 16.2 (18.8) |
| 16:30 | fade | 28.0 / 32.3 (35.6) | 33.7 / 26.1 (29.2) |
| 16:30 | far | 59 / 9.1 (11.1) | 60 / 7.4 (9.0) |
| 19:45 | near | 43.5 / 19.3 (24.3) | 53.0 / 15.5 (20.2) |
| 19:45 | nearWide | 30.3 / 29.4 (34.3) | 34.7 / 24.8 (31.8) |
| 19:45 | fade | 19.2 / 48.1 (55.5) | 23.1 / 39.6 (45.7) |
| 19:45 | far | 58 / 12.1 (16.8) | 60 / 8.8 (10.1) |

Under 4× throttling, both far-zoom runs and the near-zoom run at 16:30 hold 60 fps. Near zoom at 19:45
reaches 53 fps. The wide near views and the cross-fade band do not.

### Synthetic `?battle=test&stress=20000`

The loader clones the fixture 109 times. That gives about 20,150 figures in the OOB, and 18,094 alive and
placed at 12:00.

The test map is 750 × 500 m. Its fit scale (0.75 m/px here) is already finer than the camera's maximum zoom
(1.25 m/px), so the camera cannot zoom: **"zoomed in" and "zoomed out" are the same view, with every figure on
screen**. That view is the worst case for both.

| Scenario | Before | After |
|---|---|---|
| 1×, 12:00 | 30.1 / 32.2 (34.6) | **37.1 / 25.8 (27.5)** |
| 1×, 11:25 (charge) | — | 44.8 / 21.0 (23.7) |
| 2×, 12:00 | — | **17.9 / 53.3 (57.6)** |
| 2×, 11:25 (charge) | — | **21.8 / 43.1 (49.3)** |
| 4×, 12:00 (pessimistic bound) | 6.6 / 147 (342; the spikes are new bodies, see fix 1) | 9.1 / 104 (110) |

**Met on the M2 at 1× only.** On the 2× mid-range stand-in, 20,000 on-screen figures run at 18–22 fps.
**The global floor of 30 fps at about 20,000 figures on a mid-range laptop is at risk: it is unverified, and on
these numbers it would be missed.**

This measures the worst case, every figure on screen. In a real large battle such as Leipzig, culling would
cut that number at near zoom, but that path is untested at this scale: see "Carry into the Leipzig plan".

The copies are spread along the front, shifted east by 4 m each. They overlap their own side heavily but
create no new enemy contact. An earlier layout put the copies on a 25 × 20 m grid. That made both armies
interpenetrate, which put 80 % of all figures inside an enemy box. With that layout, the baseline ran at
24.6 fps. It is pathological, not representative, and it was dropped.

### One-off costs (node micro-benchmarks, Waterloo data)

| What | Before | After |
|---|---|---|
| Seek or jump: `Casualties.bodiesAt` on a cold cache (1,178 bodies at 19:45) | 169 ms | 19 ms |
| Editor: rebuilding tracks and casualties plus `bodiesAt`, per drag frame | 121 ms | 1.2 ms |
| `resolveOverlap` with 18 k stress figures (12:00 / 12:30) | 13.9 / 7.7 ms | 9.4 / 4.9 ms |

## Fixes

1. **Body positions sampled one unit, not the whole army** (`sim/track.ts` `unitAt`, `sim/casualties.ts`).
   - Each body's death position used to call `track.at(t)` for every unit, and `placeFigures` for the whole
     unit. That cost 169 ms on every seek, and about 0.15 ms for each new body during playback.
   - Now `TrackSource.unitAt(id, t)` samples one unit (its own track, or one derived from an ancestor), plus
     its melee opponent. `placeFigures(..., onlyIdx)` places only the dying figure.
2. **`resolveOverlap`** (`sim/overlap.ts`). Output is identical; a pinned fingerprint test guards this.
   - The static obstacle grid is built once per `Obstacles` object, instead of once per frame (Task 8 minor).
   - Boxes are bucketed per (side, yield rank). A figure walks only the boxes that can push it, in the
     original box order.
   - Output figures are an explicit object literal instead of `{...f, x, y}`. Spread copying of about 20 k
     objects per frame showed up as GC time.
3. **`Scene.smooth`** (`render/scene.ts`). It used a `${unitId}:${idx}` string key per figure per frame. Now it
   uses a nested `Map<unitId, Map<idx, …>>`.
4. **`FigureLayer.draw`** (`render/figureLayer.ts`).
   - Textures are cached per unit, pose, frame and quadrant. Before, `atlas.frame` built a string key for
     every figure and every body, every frame.
   - The node, snapshot and quadrant lookups now happen once per unit run, in the unsorted pass. The y-sorted
     pass no longer does any map lookups.
5. **`Fx`** (`render/fx.ts`, `render/scene.ts`), Task 12 minor.
   - A dirty flag means the Graphics is rebuilt only when particles changed or the culled view moved. Paused,
     still or hidden (far-zoom) frames cost nothing.
   - Particles are dropped while hidden, so no stale smoke reappears after a far-zoom round trip.
6. **`BlockLayer`** (`render/blockLayer.ts`). Colour strings are resolved to numbers once. Pixi re-parsed
   every string colour on each fill and stroke call, and `Color._normalize` showed up in the profile.
7. **Editor rebuilds** (`sim/track.ts`, `sim/casualties.ts`, `view/battleView.ts`), Task 14 minor.
   - Built tracks are cached by keyframe-array identity, and the editor replaces only the edited unit's array.
   - `new Casualties(d, track, prev)` reuses every unit whose source keyframes are unchanged, together with
     its cached body positions. Positions that depended on a melee opponent are recomputed.
8. **Stress flag** (`data/stress.ts`). `?battle=test&stress=N` works for the fixture only; every other battle
   ignores it.

## Not done, and why

- **Fx particles drawn as sprites instead of Graphics circles.** Rebuilding the Graphics geometry still costs
  about 9–13 % of a playing frame at 19:45 and in the stress test. Moving to sprites is the next lever, but it
  changes how smoke looks, so it was left alone.
- **`gunPositions` allocating every frame.** It allocates a few small arrays per battery on screen and never
  appeared in a profile.
- **Trail sampling with `track.at` per sample, and Overlays allocating every frame** (Task 13 minor).
  - The trail costs about 30 × 0.27 ms once, when a unit is selected or the view jumps, and is cached after
    that.
  - Overlays never showed up in a profile.
  - A unit-only sample would need to widen `SnapshotSource`, which the renderer reads.
- **The cross-fade band (3.6–4.4 m/px).** This band draws figures and blocks together. Under 4× throttling at
  19:45 it is the slowest case. It is transitional, and the remaining cost is spread across Pixi's per-frame
  Graphics rebuild of the block layer.

## Carry into the Leipzig plan

- **The brief's untried fallbacks.**
  - Cull off-screen units before `placeFigures`. `Scene.place` already skips units more than 200 m outside
    the view; tighten this, and cull before casualties too.
  - Skip `resolveOverlap` for units far from any enemy box (a unit-level test).
- **Smoke as sprites.** Draw the Fx particles as pooled sprites in a ParticleContainer instead of rebuilding
  Graphics circles every playing frame. That rebuild is about 9–13 % of a frame. This changes how smoke looks,
  so it needs a visual review.
- **Near-LOD culling at 20k is untested.** The stress fixture cannot zoom: the test map's fit scale is finer
  than the camera's maximum zoom. Every stress run therefore had all ~20k figures on screen. Leipzig needs a
  large-map stress case, or a zoomable fixture, to measure near zoom with most units off screen.
- **The near/mid cross-fade band.** It misses 60 fps on the 2× stand-in at 19:45. Options:
  - redraw the block-layer Graphics only when something changes;
  - narrow the fade band.

## Gun crews (ui/artillery-crew)

Every gun is drawn with a visual crew of up to four (`src/sim/crew.ts`), y-sorted with the figures in the same
pooled ParticleContainer (no per-frame allocation: struct-of-arrays extras in `FigureLayer`, per-unit texture
caches). Borodino 08:30 (m = 180), near zoom at 3.86 m/px: 2,656 gun + crew sprites; `Scene.update` 4.3–4.6 ms
against 3.4–3.6 ms with guns and crews switched off (dev build, headless Chrome on a busy M2). Not re-measured
with the full Task 18 protocol. If this bites, the cheap fix is to draw crews only with the detailed atlas
(<= 1 m/px), where they are actually legible.

## Battle effects and commanders (2026-12-15)

Death animations, roundshot/shell/canister effects (`render/deathFx.ts`, `render/fx.ts`) and commanders on
the map (`sim/hq.ts`, `render/hqLayer.ts`, general labels in `render/overlays.ts`) against the baseline
**03fc758** (the branch head before that plan).

**Verdict.**
- **Within 5 % in fps:** near zoom at both Waterloo points, at 1× and on the 2× stand-in, and the 20k stress
  test.
- **Main-thread work is up** against the baseline:
  - at 1×: near zoom −6 % at 16:30 and +20 % at 19:45 (5.97 → 7.18 ms); the cross-fade band +13 % at both
    times; far zoom +7 to +38 %, which is small in absolute terms (1.7 → 2.3 ms);
  - at 2×: +6 to +14 % in every view except far at 19:45.
  - At 1× the 60 fps headroom absorbs all of it: every view still runs at the display rate.
- **The 5 % bar is not demonstrated** for two cells on the 2× stand-in at 19:45: the wide near view (−5 %)
  and the near/mid cross-fade band (−7 %). This is unresolved. The runs are noisy and the baseline and HEAD
  ranges overlap. Both views were already under 60 fps before this plan.
- The brief's Waterloo points are near zoom only.

### Method and conditions

- As in "Method" above: production build and `vite preview` (HEAD on 4173, the baseline built in a temporary
  worktree on 4174), `tools/perf/sampler.js` as the init script, `tools/perf/run.js` with playback running,
  so deaths, projectiles and riding aides are live. Each run starts at the given time, reloaded per run.
- **Runs alternate** baseline and HEAD, so slow drift in machine load hits both. Cells give the mean of the
  runs (n), with the range of the fps or work values where it matters.
- **The canvas is larger than in the Task 18 runs:** 1346 × 668 CSS px at DPR 2 (2692 × 1336) against
  1106 × 663. Absolute numbers are therefore not comparable with the tables above. Only the baseline-vs-HEAD
  columns here are.
- The M2 was shared with other sessions running test suites and dev-server tabs: load average 4–8 on 8 cores.
  Run-to-run spread is ±0.5 ms of work at 1× and ±1–2 ms at 2×. One HEAD run at 19:45 on the 2× stand-in
  overlapped a test suite; it is kept in the means and marked in the ranges.
- The cells show **fps / work mean** in ms. "HEAD" is after the HqSource fix below (c79ed92).

### Waterloo at 1× (M2)

| Time | Zoom | Baseline (n=4) | HEAD (n=2) |
|---|---|---|---|
| 16:30 | near | 60 / 4.90 | 60 / 4.63 |
| 16:30 | nearWide | 60 / 5.83 | 60 / 5.99 |
| 16:30 | fade | 59.8 / 8.04 | 58.7 / 9.08 |
| 16:30 | far | 60 / 1.85 | 59.7 / 1.98 |
| 19:45 | near | 60 / 5.97 | 60 / 7.18 |
| 19:45 | nearWide | 59.5 / 7.98 | 59.7 / 8.90 |
| 19:45 | fade | 59.8 / 10.23 | 59.7 / 11.61 |
| 19:45 | far | 60 / 1.70 | 59.7 / 2.34 |

At 1× every view holds 60 fps (the display rate), so fps cannot show a regression here; work is the signal.
The three HEAD runs before the HqSource fix gave similar numbers: near 16:30 4.49–5.42 ms, near 19:45
6.14–7.16 ms.

### Waterloo at 2× CPU throttling (mid-range stand-in)

| Time | Zoom | Baseline | HEAD | fps change |
|---|---|---|---|---|
| 16:30 | near | 60 / 9.42 (n=2) | 58.0 / 10.36 (n=2; 56.3–59.7) | −3 % |
| 16:30 | nearWide | 59.9 / 11.16 (n=2; 59.7–60) | 59.7 / 12.70 (n=2; 59.3–60) | 0 % |
| 16:30 | fade | 51.2 / 17.49 (n=2; 49.7–52.6) | 49.0 / 18.47 (n=2; 46.7–51.3) | −4 % |
| 16:30 | far | 60 / 2.99 (n=2) | 60 / 3.35 (n=2) | 0 % |
| 19:45 | near | 59.3 / 12.24 (n=5) | 59.3 / 13.28 (n=5; 56.7–60, 56.7 under load) | 0 % |
| 19:45 | nearWide | 54.3 / 16.47 (n=5; 50.7–57.0) | **51.6** / 17.54 (n=5; 45.7–57.0) | **−5 %, not demonstrated** |
| 19:45 | fade | 41.1 / 22.62 (n=5; 36.8–46.4) | **38.4** / 24.08 (n=5; 35.5–41.0) | **−7 %, not demonstrated** |
| 19:45 | far | 60 / 3.86 (n=5) | 60 / 3.72 (n=5) | 0 % |

The 56.3 fps HEAD run at 16:30 near had one 62 ms frame in its window; the second run held 59.7.

### Synthetic `?battle=test&stress=20000`, 12:00 (`t=60`)

| Throttle | Baseline | HEAD | fps change |
|---|---|---|---|
| 1× (n=3) | 32.1 / 29.89 (31.0–33.1) | 31.4 / 30.46 (30.0–32.5) | −2 % |
| 2× (n=2) | 15.1 / 63.22 | 15.0 / 63.93 | −1 % |

Every figure is on screen here (see the stress notes above). As before, 30 fps at 20k figures is met at 1× on
this M2 and missed on the 2× stand-in, and the baseline misses it there too.

### Where the cost is

- **The new per-frame code is small.** Timed in the dev build at 19:45, cross-fade zoom, 1×, per frame:
  - `DeathFx` spawn + step + draw: 0.09 ms, with about 1 live animation, 2 projectiles and 80 effect
    particles on screen;
  - `HqSource.at`: 0.07 ms before the fix below;
  - `HqLayer.draw`: 0.03 ms for 73 riders.
- **The new features show no measurable cost in the same page.** An in-page A/B on the dev server, 2×,
  cross-fade zoom, 19:45 cycled four times through: everything on, commanders off, death effects off
  (spawn/step/draw stubbed), and both off. Mean work was 21.3, 23.4, 22.6 and 21.7 ms. The differences are
  smaller than the spread within each mode.
- **Figure placement is unchanged.** A Node benchmark of `placeFigures` for every Waterloo leaf plus
  `bodiesAt` (5,925 / 7,417 figures) gives the same time in both trees: 1.17–1.27 ms at 16:30 and
  1.51–1.59 ms at 19:45. The rearing-horse check and the extra `Body.t` field do not show.
- **The cross-build gap is spread thin.** Performance traces of unminified builds at 19:45 near (1×,
  ~810 frames each) show HEAD at +0.48 ms of sampled CPU per frame. It is spread across GC (+0.13), Pixi's
  render pass (+0.08, the extra containers), label placement (+0.06) and a few ±0.05 ms items. Some of those
  items, such as `placeFigures`, the Node benchmark shows to be unchanged, so they are sampling noise. No
  single new function stands out.

### Fix

- **`HqSource.at`** (`sim/hq.ts`, c79ed92). It runs every near-zoom frame and used to rebuild everything each
  call: per-rider key strings, art names, a facing `Map`, closures and a pass over all snapshots per side.
  - Per-HQ constants (keys, art, the shared `general` object, the aide phase and aide keys) are now built once.
  - The side facings come from one `forEach` pass over the snapshots.
  - Output is identical: compared with the old implementation on all five battles every 3.7 battle-minutes.
  - Waterloo 19:45, Node, M2: **28 → 16–19 µs and 68 → 17 KB allocated per call**, from those two changes.
    There is no result memo: `Scene` passes a fresh snapshot `Map` every frame (`TrackSource.at`), so a memo
    keyed on it would never hit.
  - Later (bcb7ad4) the HQs keep 50 m clear of standing enemy units, which needs every unit's footprint each
    frame (one pass, cached extents and facings, bucketed by x-column) and a clearance query per group and
    per riding aide: Waterloo 19:45, Node, M2, **16 → 22–23 µs per call** (16:30: 14 → 19 µs; Borodino
    09:00: 23 → 28 µs). Still under 0.03 ms a frame.

### Not done, and why

- **The −5 % and −7 % in the 19:45 wide-near and cross-fade views on the 2× stand-in** (the 5 % bar is not
  demonstrated there). No new code path accounts for it: the in-page A/B and the Node benchmark both show none. It is close to the run-to-run spread on a
  loaded machine. If a quiet-machine rerun confirms it, the two items above already cover these views:
  "Smoke as sprites" and the cross-fade options under "Carry into the Leipzig plan". Effect particles in
  `DeathFx` are drawn with the same Graphics rebuild as smoke, so they would move with it.
- **`DeathFx` sprites in a plain `Container`**, not a `ParticleContainer`. The cap is 400 live animations, and
  at Waterloo there are typically 0–2 on screen, so it never showed. At a 400-animation burst (stress battle),
  pooled particles would be the lever.

## Leipzig (after Task 10)

`?battle=leipzig&t=3300` (18 Oct 14:00), production build (`vite preview`), Chrome headless on the M2's GPU
(ANGLE Metal), canvas 1266 × 880 CSS px at devicePixelRatio 2. Same sampler and `run.js`, with zooms
overridden via `window.__ZOOMS`: Leipzig's fit is 20.45 m/px, so the default 7 notches (7.7 m/px) would still be in
the block tiers. Each run drifts 11 battle-minutes (14:00 → 14:11).

| Zoom | m/px | 1× fps | 1× work mean / p95 (ms) | 2× throttle fps | 2× work mean / p95 (ms) |
|---|---|---|---|---|---|
| near (14 notches, figures) | 2.89 | 60 | 3.23 / 4.0 | 59.7 | 6.16 / 7.2 |
| fade (12 notches, figures + blocks) | 3.82 | 60 | 5.37 / 6.1 | 59.7 | 10.42 / 12.0 |
| far (fit, division-cluster blocks) | 20.45 | 60 | 3.09 / 3.8 | 60 | 5.08 / 6.9 |

**Verdict:** the ≥ 30 fps target is met with a wide margin, including at 2× CPU throttle.
Multi-day scrubbing is covered by `tests/sim/time.test.ts` ("Leipzig: four segments…"). The final checker also
confirmed in the app that the clock date changes at each night gap.

**Re-measured after merging `master`** (gun crews, detailed figures, death animations), same protocol, built
bundle served by a plain static server. `vite preview` answers the missing optional `hq.json` with index.html,
so battles do not load there; GitHub Pages returns a real 404.

| Zoom | m/px | 1× fps | 1× work mean / p95 (ms) | 2× throttle fps | 2× work mean / p95 (ms) |
|---|---|---|---|---|---|
| near | 2.90 | 60 | 3.54 / 4.5 | 60 | 6.77 / 7.9 |
| fade | 3.83 | 60 | 5.86 / 6.6 | 59.7 | 12.77 / 14.6 |
| far | 20.5 | 60 | 2.51 / 3.3 | 60 | 4.91 / 6.8 |

Still met. The fade band at 2× is the tightest: 14.6 ms p95 against a 16.7 ms frame.
