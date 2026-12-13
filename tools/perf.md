# Performance check (Task 18)

## Targets (plan, Task 18)

- Waterloo, `?battle=waterloo`, at 16:30 and 19:45, near zoom (centre) and far zoom: **≥ 60 fps**.
- Synthetic scale test, `?battle=test&stress=20000`, zoomed in and zoomed out: **≥ 30 fps**.

## Hardware: please read this first

- Apple M2 (8 CPU cores, 10-core GPU), 16 GB RAM, macOS (Darwin 27.2). Chrome 158.
- Canvas 1106 × 663 CSS px at devicePixelRatio 2, so the backing store is 2212 × 1326. The display runs at 60 Hz.

**Caveat:** this machine is not a "mid-range laptop". It is faster than the plan's reference machine. As a
rough proxy, every scenario was also run with Chrome DevTools **4× CPU throttling**. Throttling slows the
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
   | far | 0 | 7.54 | fit; brigade blocks only. The whole Waterloo map never reaches the division tier at this canvas size. |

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

**Target met:** 60 fps at near and far zoom, at both times.

### Waterloo at 4× CPU throttling (mid-range proxy)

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
| 4×, 12:00 | 6.6 / 147 (342; the spikes are new bodies, see fix 1) | 9.1 / 104 (110) |

**Target met at 1×:** at least 30 fps. At 4× throttling, 20,000 on-screen figures are well short of 30 fps.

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
