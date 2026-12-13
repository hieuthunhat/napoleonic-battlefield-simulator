# Napoleonic Battle Replay — Design

Date: 2026-12-13 · Status: draft for review

## 1. Intent

A browser app that replays real Napoleonic battles on their real terrain, in a detailed pixel-art style. You pick a battle and watch the armies deploy, march, fight, waver, rout and surrender, minute by minute, as historians have reconstructed it. You can pause, scrub, zoom from the whole field down to individual soldiers, and click any unit to see who it is and what it's doing.

The user wants to *see the real battle on screen*. Historical fidelity and a living, readable battlefield matter more than game mechanics. A playable "command mode" comes later (see §9) and is out of scope here. The data model must not block it.

## 2. Goals, non-goals, anti-goals

**Goals (v1)**
- Four battles, each replayed across its full fighting day:
  - **Austerlitz**: 2 Dec 1805
  - **Borodino**: 7 Sep 1812
  - **Leipzig**: 16–19 Oct 1813 (multi-day; see §5.4)
  - **Waterloo**: 18 Jun 1815, including Ligny/Wavre only as off-map context in the event log
- Real terrain:
  - relief from real elevation data
  - period features (farms, villages, woods, roads, streams, fields) as they were then, not today
- Units with real names, nationalities, commanders and strengths from published orders of battle.
- Visible unit states:
  - forming up, marching, holding, engaged, **melee**, wavering, routed, rallying, surrendered
- Visible formations:
  - line, column, square, open order (skirmish), garrisoning buildings, artillery battery
- Casualties shown: fallen soldiers stay on the ground, and ranks thin out.
- Every position and event traceable to a cited source.

**Non-goals (v1)**
- Player control of troops, combat rules, AI (command mode, §9).
- Multiplayer, 3D, sound (sound is a nice-to-have later).
- Mobile-first layout. Desktop browser is the target, but it should not break on a tablet.

**Anti-goals: failures even if it "works"**
- Invented history presented as fact. Every keyframe carries a confidence level, and anything estimated is shown as such.
- A static board of coloured blocks. The approved prototype's liveliness (moving legs, smoke, waves of cavalry, bodies) is the bar.
- Units passing through each other, through buildings, or cavalry riding over infantry, *except* in documented melee (§5.6). This was user feedback on the prototype.
- Stuttering at Leipzig scale.

## 3. Constraints

- Runs in a desktop browser with nothing to install. Shareable as a link (static hosting).
- Visual style must match the approved prototype: `docs/prototype/waterloo-replay-prototype.html`. Open it in a browser; it is the reference for look, unit sprites, state visuals and controls.
- Scale: Leipzig has about 500,000 men on about 20 × 15 km. At 1 figure per 25 men, that is about 20,000 animated figures. Rendering must stay smooth (target 60 fps, floor 30 fps on a mid-range laptop).
- Historical data is compiled by hand from published sources. This is the main cost of each battle.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **Chosen** | **Browser app, TypeScript + PixiJS (WebGL)**, battles as data files | No install, shareable link, extends the approved prototype directly. WebGL sprite batching handles 20k+ figures. Needs our own tooling for data. |
| Rejected | Godot desktop app | Engine handles performance and tooling and would ease the later game mode. But it needs installing, isn't shareable as a link, and means rebuilding the prototype from scratch. |
| Rejected | Keep the prototype's Canvas 2D renderer | Simplest, but per-pixel `fillRect` drawing won't reach Leipzig scale. |

The user chose to finish the replay first, on the recommended approach.

## 5. Design

### 5.1 Screens

1. **Battle select**: four battle cards with date, the belligerents, total strengths, and outcome. Each card has a thumbnail of the terrain.
2. **Replay view** (the prototype layout, expanded):
   - **Map** (main area): pixel terrain, units, smoke. Zoom with the wheel, pan by dragging, double-click to zoom to a unit.
   - **Timeline bar**: play/pause, scrubber spanning the battle (all days for Leipzig), speed control, current time and date. Event markers on the scrubber.
   - **Unit card**: name, parent formation chain (Army › Corps › Division › Brigade), commander, nationality, formation, state, men now / at start, morale, current action note, and the source for the current keyframe with its confidence.
   - **Events panel**: time-ordered narrative, clickable to jump, with sources.
   - **Order of battle panel**: a collapsible tree of both armies. Clicking a unit selects and frames it on the map.
   - **Forces summary**: strength per army at the current time.
   - **Toggles**: unit names, place names, movement trails (a unit's past path), "show estimated positions" styling.

### 5.2 Level of detail

| Zoom | What is drawn |
|---|---|
| Far (whole field) | One labelled block per **division/corps** in national colours, with state icon and arrows for current movement. |
| Mid | **Brigade** blocks shaped like their formation, with flags. |
| Near | **Individual figures**, 1 per 25 men, exactly as in the prototype: formations, walking animation, smoke, flashes, bodies. |

Cross-fade between levels. The figures in each brigade are laid out according to its battalions' formation (§5.3), so near-zoom is always derived from the same data as far-zoom.

### 5.3 Data model (per battle, one directory)

```
battles/waterloo/
  battle.json        — metadata, map extent & projection, time span, outcome, sources list
  oob.json           — order of battle tree
  tracks.json        — keyframes per unit
  events.json        — narrative events
  terrain/           — built terrain assets (see §5.5)
  features.geojson   — traced period features (input to terrain build)
```

**Order of battle (`oob.json`)**: a tree: army › corps › division › brigade › (optionally) battalion/regiment/battery. Each node has:
- `id`, `name`, `commander`, `nation`
- `arm`: infantry / cavalry / artillery
- `uniform`: a sprite palette key, e.g. `fr-line`, `fr-guard`, `fr-cuirassier`, `br-line`, `kgl`, `brunswick`, `nl`, `pr`, `ru`, `au`
- `strength`: men and guns at start
- `sourceRefs`

**Tracks (`tracks.json`)**: keyframes are given at the **lowest level the sources support**. Normally that is brigade; battalion where well documented (e.g. Hougoumont, La Haye Sainte, the Guard's final attack). Children without their own track inherit the parent's track, with a default layout offset. Keyframe fields:
- `t`: ISO date-time, local solar time
- `pos`: map coordinates
- `facing`: degrees
- `formation`, `state`, `men`, `morale`: morale is 0–100, a reconstructed indicator
- `meleeWith`: unit ids, only when `state` is `melee`
- `note`
- `confidence`: `documented` | `reconstructed` | `estimated`
- `sourceRefs`

Between keyframes, position is interpolated **along a path**, not in a straight line. Paths may carry waypoints so units follow roads and avoid obstacles. Formation and state switch at the keyframe; strength and morale interpolate.

**Events (`events.json`)**: `t`, `text`, involved unit ids, `sourceRefs`.

**Command-mode readiness**: units, strengths, formations and states are all plain data, separate from the renderer. A later simulation can produce the same per-frame unit state that the track interpolator produces today. The renderer must consume a *unit state snapshot* interface, never read keyframes directly.

### 5.4 Time

- Each battle has a span, e.g. Waterloo 11:00–21:30.
- **Leipzig** spans four days:
  - The scrubber shows day segments. Night gaps are collapsed into a marker, not played.
  - The **18 October** main day and the **16 October** fighting (Wachau, Möckern, Lindenau) get full detail. 17 Oct (lull) and 19 Oct (the retreat and the bridge explosion) get lighter detail.
- Default playback ≈ 1 battle-minute per real second, adjustable. "Jump to next event" control.

### 5.5 Terrain pipeline (build-time, offline)

1. **Elevation**: Copernicus GLO-30 DEM (free, 30 m), clipped to the battle extent and resampled to the map grid. Hillshade and elevation bands are produced in the pixel palette.
2. **Period features**: traced by hand as GeoJSON from period maps and georeferenced onto the DEM. Covers:
   - buildings and walled farms
   - villages
   - woods and orchards
   - roads and lanes (incl. sunken), streams and rivers
   - marsh
   - field parcels with crop type where known (e.g. the tall rye at Waterloo)
   - Candidate sources per battle:
     - **Waterloo**: Ferraris map, 1770s; Craan's survey, 1816
     - **Leipzig**: Saxon Meilenblätter; period plans of Leipzig
     - **Borodino**: Russian 1812 survey and the 1830s–40s maps of the battlefield
     - **Austerlitz**: Franziszeischer Kataster, 1820s–30s; period plans
3. **Bake**: a script renders DEM and features into pixel-art tiles in the prototype's style. The finest zoom level is about **1 px = 2.5 m**, so figures sit at **true ground scale**: a 500-man battalion in line (≈150 m) spans about 60 px, and historical positions never need nudging apart on screen (decided during review). Coarser levels of the tile pyramid serve the far and mid zooms. It uses the prototype's palette, tree/roof/field sprites and dithering. Output is a tile pyramid for zooming.
4. Features that matter for movement are also exported as **obstacle data**: buildings, walls, woods, rivers. The renderer uses it for path following and anti-overlap.

Modern features (motorways, the Lion's Mound at Waterloo, modern towns) are excluded. The DEM is corrected where modern earthworks distort it: the Lion's Mound and the ridge removed to build it.

### 5.6 Rendering & behaviour

- PixiJS sprite batching. The terrain is tiles. Figures come from a shared texture atlas, with sprites per uniform × arm × frame (2–3 walk frames, firing, hands-up). Smoke and dust use a particle container.
- Formation layouts and state behaviours port the prototype's logic:
  - **Line / column / square / open order / garrison / battery**: slot layouts.
  - **Marching**: walk frames and dust.
  - **Engaged infantry**: muzzle flashes and drifting smoke.
  - **Engaged cavalry**: squadron waves that advance, recoil short of the target, fall back and re-form. Never through infantry or buildings.
  - **Wavering**: ragged, jittering, men drifting back, yellow "!".
  - **Routed**: scattering away from the enemy, red "!".
  - **Rallying**: re-gathering on the flag.
  - **Surrendered**: hands up, white flag.
  - **Casualties**: figures removed as strength drops, leaving bodies. Ranks close up.
- **Anti-overlap**: figures of opposing units, and any figure with buildings/walls, must not overlap, except opposing units in a documented melee with each other. Friendly overlap is allowed only when the data says units are intermixed, e.g. gunners sheltering in squares.
- **Melee** (user's choice): only where the sources document actual contact, e.g. the Union Brigade through d'Erlon's columns, Ompteda's battalion ridden down, the storming of Hougoumont's north gate, the fall of La Haye Sainte. Opposing figures from the involved units mix in a short scrum with sabre/bayonet flashes and casualties, then one side breaks. Melee is a `state` value on keyframes that names its opponent unit(s) (`meleeWith`). Anti-overlap is lifted only between those units for that span.
- **Scrubbing** must be deterministic. Any time can be shown directly, without replaying from the start: a figure's position is a function of (unit state, time, figure index). Smoothing applies only during playback.

### 5.7 Data accuracy & sources

- Orders of battle and strengths come from published sources, for example:
  - the Nafziger order-of-battle collection
  - Smith, *Napoleonic Wars Data Book*
  - battle-specific histories: Adkin, *The Waterloo Companion*; Hofschröer; Mikaberidze, *The Battle of Borodino*; Leggiere and Smith on Leipzig; Goetz, *1805: Austerlitz*
- Where sources disagree, one value is chosen and the alternative is noted in the keyframe/event `note`.
- `confidence` is visible:
  - **Estimated**: units and track segments are drawn with a subtle dotted outline or marker when the "show estimated" toggle is on.
  - **All**: the unit card always shows confidence and source.
- About page per battle lists all sources.
- **Who compiles it**: the builder (Claude). Prefer freely available sources: the Nafziger order-of-battle collection (free online), public-domain period histories and maps from public archives. Use copyrighted modern histories only for facts, with citation.
- **Done bar for one battle**:
  - every brigade (or equivalent) has a track
  - keyframes at most 30 battle-minutes apart, plus one at every key moment in the events list
  - battalion-level tracks at the famous flashpoints (Waterloo: Hougoumont, La Haye Sainte, Papelotte, the Guard's attack; equivalents chosen per battle)
  - estimated content is allowed but must be flagged `estimated`

## 6. Delivery order

1. Engine and tools:
   - PixiJS renderer, LOD, formations/states ported from the prototype
   - timeline, panels
   - data loading and validation
   - terrain pipeline
   - **keyframe editor** (required, since the builder compiles the data): a dev-only page on the same renderer. Place and drag units on the map at a given time, set formation/state/strength, attach sources; it reads and writes the battle JSON.
2. **Waterloo**, complete. It's the best-documented battle and is used to tune visuals and the data workflow. The user reviews it.
3. Austerlitz, Borodino, Leipzig. Leipzig is last because it's the largest and multi-day.

The user reviews after each battle.

## 7. Testing

- Schema validation of all battle data (strengths are non-negative and parents sum sensibly, times are in span, ids resolve, every keyframe has a source).
- Unit tests:
  - track interpolation and path following
  - deterministic figure placement
  - anti-overlap
  - LOD selection
- Performance check: Leipzig 18 Oct at peak unit count, zoomed in and zoomed out. Must meet the fps target in §3.
- Visual review by the user, battle by battle.

## 8. Left to the builder

- Project structure, build tooling, and test framework. Static hosting target, e.g. GitHub Pages.
- Exact tile resolution, palette tuning, sprite atlas design (within the prototype's look).
- How the data-editing tool works (see §6). The tool itself is required.
- Interpolation/path details, particle budgets, LOD thresholds.

## 9. Later: command mode (parked by the user)

Recorded so it isn't lost. Not part of this build.

- **Modes**:
  - **Historical**: the replay above.
  - **Command**: play one side of a real battle.
- **Pacing**: real-time with pause (user's choice).
- **Opponents** (user wants both):
  - a **historical enemy** that follows the real tracks
  - a **reactive AI** starting from the historical plan
- **Proposed, not yet confirmed by the user**:
  - deployment within historical zones
  - orders at brigade/division level, with battalions reacting on their own (e.g. auto-square)
  - optional courier delay
  - victory points on historical objectives, scored against the real outcome
  - combat/morale rules tuned so historical orders give roughly historical results
