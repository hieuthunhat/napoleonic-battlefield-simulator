# Battle effects and commanders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Death animations by cause, visible projectiles, cavalry pulling up, riderless horses, and commanders (with staff, escort, ADCs, ★ and labels) on every battle map.

**Architecture:** The sim stays pure: a new pure `deathCause` reads snapshots; `placeFigures` gains a `rear` pose. Everything transient lives in a new real-seconds render layer `DeathFx` (Pixi Sprites + one Graphics) fed by Scene during playback, which hides the static bodies it is animating. Commanders come from an optional `hq.json` per battle plus automatic corps HQs, placed by a pure `sim/hq.ts` and drawn by `render/hqLayer.ts`.

**Tech Stack:** TypeScript, PixiJS 8, Vitest, zod, Vite.

**Spec:** `docs/superpowers/specs/2026-12-15-battle-fx-and-commanders-design.md` (read it first; the dev preview `src/preview/deaths.ts` + `deaths-preview.html` shows the approved look).

## Global Constraints

- Work on branch `ui/polish` in `/Users/MAC/orca/workspaces/napoleonic-simulation/thresher`. Never commit `HANDOFF.md`, `decisions.md`, `docs/images/review/`.
- Every commit must pass: `npx vitest run`, `npx tsc --noEmit`, `npm run validate` (5 battles, 0 errors).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Sim code (`src/sim/**`) stays pure and deterministic: no `Math.random`, no wall clock.
- Animations run in real seconds (Scene `animTime` / `dtSeconds`); never spawned on scrub, seek, pause or far zoom.
- Cavalry never overlaps standing enemy troops (user rule); riderless horses fade out rather than cross units.
- No blood or gore.
- 1 detailed texel = 0.5 m. Preview numbers in texels convert ×0.5 to metres.
- `deaths-preview.html` stays dev-only (never in `vite.config.ts` build inputs).

## Review Focus

- Seeking/scrubbing mid-battle then pressing play: no burst of hundreds of animations for deaths that happened before the seek (only `(mPrev, m]` of a playing frame). Test in Task 5.
- A battle with no `hq.json` (e.g. `test`) loads and renders with only automatic corps HQs, and a battle whose OOB has no `commander` fields shows none. Test in Tasks 7–8.
- Huge simultaneous casualties (stress battle, 20k figures): cap of 400 live animations holds; overflow bodies appear plain. Test in Task 5.
- Artillery death with no enemy battery on the field (battery removed/absent) falls back to `musket`, never throws. Test in Task 3.
- Zooming out mid-animation (near→far) drops all live animations and shows plain bodies; zooming back does not replay them. Test in Task 5.

---

### Task 1: General art module

**Files:**
- Create: `src/render/generalArt.ts`
- Modify: `src/preview/deaths.ts` (import from the new module, delete its local copies)
- Test: `tests/render/generalArt.test.ts`

**Interfaces:**
- Produces:
  - `export interface Gen { name: string; who: string; coat: string; collar: string; gold?: string; sash?: string; breeches: string; hair: string; hat: 'bataille' | 'colonne' | 'cap'; plume?: string; capCol?: string; band?: string; horse: string; cloth: string; edge?: string; note?: string }`
  - `export const GENERALS: Record<string, Gen>` — keys from the preview (`napoleon, ney, soult, wellington, blucher, kutuzov, alexander, schwarzenberg, fr-adc, br-adc`) plus `fr-general, br-general, pr-general, ru-general, au-general, pr-adc, ru-adc, au-adc, barclay, bagration, bernadotte`.
  - `export function generalSprite(g: Gen, pose: HorsePose): Sprite` (faces east; mirror for west) — the preview's algorithm verbatim.
  - `export function riderlessHorse(horse: string, pose: HorsePose): Sprite` and `export function lyingHorse(horse: string): Sprite` (riderless stand squashed to 40 % height, outlined).
  - `export function rearingHorseman(s: Sprite, hindX: number, angle: number): Sprite` — nearest-neighbour rotation of a sprite about (hindX, bottom), for pre-rendered `rear` frames.
  - `export function genericGeneralKey(uniform: string): string` — `'fr-…'→'fr-general'`, `'br-'|'kgl-'|'nl-'|'brunswick'|'nassau'→'br-general'`, `'pr-'→'pr-general'`, `'ru-'→'ru-general'`, `'au-'→'au-general'`, else `'fr-general'`.

- [ ] **Step 1: Write the failing tests** — `generalSprite(GENERALS.napoleon,'stand')` contains `#8e8c84` (grey coat) and `#d8d6d0` (grey horse) and no `#b4bac2` (no sabre); every `GENERALS` entry renders for `stand`, `walk0`, `walk1` with width ≥ 18 and height ≥ 18; `riderlessHorse('#5a3a1e','stand')` contains no skin `#e9bf98`; `lyingHorse(...)`.h ≤ 0.5 × `riderlessHorse(...,'stand')`.h + 2; `genericGeneralKey('kgl-light') === 'br-general'`; `rearingHorseman(s, 4, -0.5)` has the same non-null pixel count as `s` within ±15 %.
- [ ] **Step 2: Run** `npx vitest run tests/render/generalArt.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `src/render/generalArt.ts` by moving `Gen`, `GENERALS`, `generalSprite`, `horseOnly` from `src/preview/deaths.ts`; add the generic generals (fr-general = Ney's colours without red hair; br-general red coat, blue collar, white-over-red plume `#f2f2f2`; pr-general dark blue `#1e2a4a`, red collar; ru-general dark green `#1d3624`, red collar; au-general white `#ecebe4`, red collar, green plume `#2f8a3a`), ADCs per nation in the nation's general coat without sash, Barclay (Russian general, plain), Bagration (Russian general, `hair: '#1a1410'`), Bernadotte (Swedish: dark blue `#1e3a6e`, yellow collar `#e3c34a`, plume `#f2f2f2`). Then point the preview at the module.
- [ ] **Step 4: Run** `npx vitest run tests/render/generalArt.test.ts && npx tsc --noEmit` — Expected: PASS; `http://localhost:5173/deaths-preview.html` still renders panel 9.
- [ ] **Step 5: Commit** `feat(render): general and horse art module`

### Task 2: Atlas frames — generals, riderless/lying horses, rearing, star

**Files:**
- Modify: `src/sim/figures.ts` (Pose union + rear rule), `src/render/atlas.ts`, `src/render/detailAtlas.ts`, `src/render/figureLayer.ts` (`POSE_INDEX`)
- Test: `tests/sim/figures.test.ts`, `tests/render/detailAtlas.test.ts`, `tests/render/atlas.test.ts`

**Interfaces:**
- Consumes: Task 1 exports.
- Produces:
  - `Pose` gains `'rear'`; `POSE_INDEX.rear = 5`.
  - `placeFigures`: cavalry figures in a wave (`cavWave`) whose phase is in `[0.35, 0.42)` and `hash2(idx, 77) < 0.5` get `pose: 'rear', frame: 0`. Phase = the value used by `cavalryWaveOffsetFor` (factor it out as `cavalryWavePhase(c, k, n): number`).
  - `MarkerKind` gains `'star'`.
  - `Atlas` gains `general(key: string, pose: 'stand' | 'walk0' | 'walk1', facingQuadrant: Quadrant): Rectangle` (coarse atlas: returns its cavalry stand/walk frame of `'fr-guard-cav'`), `riderless(uniform: string, pose: 'stand' | 'walk0' | 'walk1', facingQuadrant: Quadrant): Rectangle`, `lyingHorse(uniform: string): Rectangle`.
  - Detailed atlas: `rear` frames for every cavalry uniform (E and W, via `rearingHorseman(side stand, 4, -0.5)`); general frames for every `GENERALS` key × 3 poses × E/W (N/S use E/W by `q === 0 ? 1 : q === 2 ? 3 : q`); riderless per cavalry uniform; lying horse per cavalry uniform; star marker (7×7, gold `#ffd84a`, dark outline). Coarse atlas: `rear` → stand frame; riderless/lying → its `fallen` cavalry frame; star → a 3×3 gold cell.
- [ ] **Step 1: Write failing tests** — figures: a cavalry unit `engaged` at an `m` whose wave phase lands in 0.35–0.42 has ≥ 1 figure with pose `rear` and none outside that window (sweep `m` in 0.05 steps over one 6-minute cycle; count `rear` only where phase ∈ [0.35,0.42)); infantry never `rear`. detailAtlas: `frame('fr-cuirassier','cavalry','rear',0,1)` differs from the `stand` frame rect; `general('napoleon','stand',1)` and `('napoleon','stand',3)` are different rects of equal size; `marker('star')` exists; `riderless('br-heavy-cav','walk0',1)`; atlas width stays 1024 and height ≤ 4096. atlas (coarse): `general('napoleon','stand',1)` returns a non-empty rect.
- [ ] **Step 2: Run** `npx vitest run tests/sim/figures.test.ts tests/render` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(render): rearing horses, general and riderless frames, star marker`

### Task 3: Death cause inference

**Files:**
- Create: `src/sim/deathCause.ts`
- Modify: `src/sim/casualties.ts` (Body gains `t`)
- Test: `tests/sim/deathCause.test.ts`, `tests/sim/casualties.test.ts`

**Interfaces:**
- Produces:
  - `Body` gains `t: number` (death battle-minute, `iv.t`).
  - `export type DeathCause = 'musket' | 'bayonet' | 'sabre' | 'roundshot' | 'shell' | 'canister'`
  - `export interface Shooter { id: string; pos: [number, number] }`
  - `export function deathCause(victim: UnitSnapshot, idx: number, snaps: ReadonlyMap<string, UnitSnapshot>, nodes: ReadonlyMap<string, OobNode>, leafOf: ReadonlyMap<string, readonly string[]>): { cause: DeathCause; from?: Shooter }` — `from` = the shooter unit (for artillery: the nearest enemy artillery leaf's snapshot id and pos; for musket: the chosen infantry unit; for melee: the `meleeEnemy`).
  - Constants exported: `MUSKET_RANGE = 250`, `GUN_RANGE = 1500`, `CANISTER_RANGE = 350`, `SHELL_P = 0.2`.
- [ ] **Step 1: Write failing tests** — melee with a cavalry unit → `sabre`; melee with infantry → `bayonet`; only an enemy infantry `engaged` at 200 m → `musket` with `from.id` that unit; only an enemy battery `engaged` at 300 m → `canister`; at 1000 m → `roundshot` or `shell`, and over idx 0..999 the `shell` share is 0.2 ± 0.05; same-side units are ignored; enemy battery `holding` (not engaged) ignored; nothing in range → `musket` with no `from`; result identical on repeated calls (pure); casualties: every `bodiesAt(m)` body has `t < m` and `t` equals the figure's death time (dies between the two keyframes bracketing it).
- [ ] **Step 2: Run** `npx vitest run tests/sim/deathCause.test.ts tests/sim/casualties.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Weighted pick: infantry candidates weight 3 each, artillery 1 each, chosen with `hash2(idx, hashString(victim.id) + 991)`; ties/order by unit id for determinism. Sides from `nodes.get(id).side`.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): infer the cause of each death`

### Task 4: Death animation timelines (pure)

**Files:**
- Create: `src/render/deathAnim.ts`
- Test: `tests/render/deathAnim.test.ts`

**Interfaces:**
- Consumes: `DeathCause` (Task 3).
- Produces:
  - `export type AnimKind = 'topple' | 'knock' | 'horse-falls' | 'rider-falls'`
  - `export function animKind(cause: DeathCause, arm: Arm, idx: number, unitId: string): AnimKind` — cavalry: `hash2(idx, hashString(unitId)+313) < 0.5 ? 'horse-falls' : 'rider-falls'`; else `musket|bayonet → topple`, others → `knock`.
  - `export interface AnimFrame { dx: number; dy: number; dz: number; rot: number; scaleY: number; sprite: 'stand' | 'fallen' | 'riderless' | 'lying' | 'rider-foot'; alpha: number; done: boolean }` — offsets in metres in world (dx east, dy south), dz up (screen −y), `rot` radians screen-space.
  - `export function toppleAt(t: number, dirX: 1 | -1, forward: boolean): AnimFrame`
  - `export function knockAt(t: number, v: [number, number], vz: number, spin: number): AnimFrame` (gravity 60 m/s²; `done` once landed; landed frame = `fallen`)
  - `export function horseFallsAt(t: number, dirX: 1 | -1): AnimFrame` and `riderlessAt(t: number, away: [number, number]): AnimFrame`
  - `export const ANIM_MAX_SECONDS = 2.5`
- [ ] **Step 1: Write failing tests** with the spec's numbers: `toppleAt(0.05,1,true).dx` = −0.5 × … (flinch back 0.5 m opposite to `dirX` when forward); `toppleAt(0.2,…).scaleY` = 0.85 ± 0.01; `toppleAt(0.46,1,true).rot` = (0.5)²·π/2 ± 0.01; `toppleAt(0.7,…)` is `{sprite:'fallen', done:true}`; `knockAt` reaches dz ≤ 0 and `done` before 1.2 s for vz = 12; `horseFallsAt(0.175,1).rot` = −0.55·sin(π/4) ± 0.01; `riderlessAt(2.0, [1,0]).alpha` = 0 ± 0.01 and `riderlessAt(0.2,…).alpha` = 1; `animKind('musket','cavalry',…)` ∈ horse/rider kinds; all frames finite for t ∈ [0, ANIM_MAX_SECONDS].
- [ ] **Step 2: Run** `npx vitest run tests/render/deathAnim.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** from the preview's `drawMan`/`drawRider`/`stepMen` motions (texels × 0.5 = m).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(render): death animation timelines`

### Task 5: DeathFx layer and Scene integration

**Files:**
- Create: `src/render/deathFx.ts`
- Modify: `src/render/scene.ts`, `src/render/figureLayer.ts` (bodies filter), `src/render/app.ts` (no new layer: DeathFx adds its containers to `layers.figures` (sprites) and `layers.fx` (graphics))
- Test: `tests/render/deathFx.test.ts`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `export class DeathFx { constructor(figures: Container, fx: Container, nodes: ReadonlyMap<string, OobNode>, leafOf: ReadonlyMap<string, readonly string[]>); spawn(bodies: readonly Body[], snaps: ReadonlyMap<string, UnitSnapshot>, cam: Camera): void; step(dtSeconds: number): void; draw(atlas: Atlas, cam: Camera): void; clear(): void; hides(b: Body): boolean; get live(): number }`
  - `export const ANIM_CAP = 400`
  - `FigureLayer.draw(figs, bodies, snapshots, camera, animTime, hideBody?: (b: Body) => boolean)`.
  - `Scene.update`: keeps `mPrev`; when `playing && !scrubbed && alphas.near > 0` calls `deathFx.spawn(bodies with mPrev < b.t <= m, snaps, cam)` then `step(dtSeconds)`; on `scrubbed` or `alphas.near === 0` calls `clear()`; passes `(b) => deathFx.hides(b)` to the figure layer.
- [ ] **Step 1: Write failing tests** (DeathFx with Pixi containers, no renderer, like `fx.test.ts`): spawning 3 bodies → `live === 3` and `hides()` true for them; after `step(3)` → `live === 0` and `hides()` false; spawning 1000 → `live === 400`; `clear()` → 0; bodies outside the view + 50 m are not spawned. Scene-level (or a pure helper `newDeaths(bodies, mPrev, m)` exported from `deathFx.ts`): a seek from 100 to 300 then a playing frame 300→300.5 yields only bodies with `t` in (300, 300.5].
- [ ] **Step 2: Run** `npx vitest run tests/render/deathFx.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Pooled Pixi `Sprite`s (anchor at the frame's defaultAnchor; rotation about the feet: set `pivot` to the frame bottom-centre); textures from the active atlas (`figureLayer.usesDetail(cam.metresPerPixel)` decides; pass the atlas into `draw`). Direction `dirX` from the screen x of `from` relative to the body. Musket drop + dust as small Graphics items.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit`; then open `http://localhost:5173/?battle=waterloo`, seek to 13:30, zoom to the closest level over d'Erlon's attack, play at 1× — Expected: figures topple instead of popping into bodies; screenshot to `docs/images/review/deathfx-waterloo.png`.
- [ ] **Step 5: Commit** `feat(render): death animations during playback`

### Task 6: Projectiles and impacts

**Files:**
- Modify: `src/render/deathFx.ts`, `src/render/fx.ts` (sabre glints)
- Test: `tests/render/deathFx.test.ts`, `tests/render/fx.test.ts`

**Interfaces:**
- Consumes: `deathCause(...).from` (Task 3), formation `gunPositions`.
- Produces: `DeathFx` internal projectile kinds `roundshot | shell | canister`; deaths of one unit, same cause, same frame, within 15 m share one projectile; their animations start when the ball passes (roundshot), at the burst (shell) or at puff arrival (canister). `Fx` spawns a white 1-px glint (`0xf4f6f8`, life 0.02 min) at rate 0.25 per cavalry figure per battle-minute in `melee`.
- [ ] **Step 1: Write failing tests** — a roundshot cluster of 3 bodies: none animating before the ball reaches them (`hides()` true, anim not started: expose `startedCount`), all started by 0.6 s; a shell cluster starts all victims at 0.8 + 0.6 s ± 0.05; canister starts by range/420 + 0.1 s; an artillery cause whose `from` is missing degrades to topple (no throw); Fx: a cavalry unit in `melee` produces glints, `engaged` infantry does not.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** with the preview's physics converted to metres (ball 1 m, gravity 60 m/s², bounce vz × −0.42, vx × 0.82, graze threshold vz < −7 m/s, roll friction e^(−1.6t), stop under 1.5 m/s; shell fuse sparks 0.6 s; burst ring 16 puffs, 34 clods; scorch fades over 20 s).
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit`; in the app at Waterloo 15:30 near Hougoumont / the ridge: see balls graze and bounce; screenshot `docs/images/review/projectiles-waterloo.png`.
- [ ] **Step 5: Commit** `feat(render): roundshot, shell and canister effects`

### Task 7: Commander data — schema, loader, validation

**Files:**
- Modify: `src/data/schema.ts`, `src/data/load.ts`, `src/data/validate.ts`, `tools/checkBattle.ts`
- Test: `tests/data/schema.test.ts`, `tests/data/validate.test.ts`, `tests/data/load.test.ts`

**Interfaces:**
- Produces:
  - `export const HqKeyframeSchema = z.object({ t: IsoLocalSchema, pos: Vec2, note: z.string().optional(), confidence: ConfidenceSchema, sourceRefs: z.array(z.string()).min(1) })`
  - `export const CommanderSchema = z.object({ id: z.string().min(1), name: z.string().min(1), art: z.string().min(1), side: z.string().min(1), rank: z.enum(['army', 'wing']), commands: z.string().optional(), until: IsoLocalSchema.optional(), keyframes: z.array(HqKeyframeSchema).min(1) })`; `export type Commander`.
  - `BattleDataSchema` gains `hq: z.array(CommanderSchema).default([])`.
  - `loadBattle` fetches `hq.json`; a 404 means `[]`.
  - `validateBattle` errors: unknown `art` (not a `GENERALS` key), unknown `side` (not in `meta.belligerents` ids or OOB sides — use whatever the OOB `side` field holds), unknown `commands` OOB id, keyframe times not strictly increasing, `sourceRefs` not in `meta.sources`, `pos` outside the extent, duplicate commander ids.
  - `checkBattleDir` reads `hq.json` when present.
- [ ] **Step 1: Write failing tests** for each validation error above, for the 404 → `[]` path, and that the existing 5 battles still validate.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit && npm run validate` — Expected: PASS, 0 errors.
- [ ] **Step 5: Commit** `feat(data): optional hq.json for commanders`

### Task 8: Commander positions, groups and ADCs (pure)

**Files:**
- Create: `src/sim/hq.ts`
- Test: `tests/sim/hq.test.ts`

**Interfaces:**
- Consumes: Task 7 `Commander`, `UnitSnapshot`, `leafDescendants`.
- Produces:
  - `export interface HqRider { key: string; art: string; x: number; y: number; facing: number; moving: boolean; general?: { name: string; id: string } }` (`art` is a `GENERALS` key or a cavalry uniform for escorts)
  - `export class HqSource { constructor(data: BattleData, meta: BattleMeta); at(m: number, snaps: ReadonlyMap<string, UnitSnapshot>): HqRider[] }`
  - Constants: `CORPS_HQ_BEHIND = 300`, `ADC_PERIOD = 20`, `ADC_SPEED = 600`, `ADC_WAIT = 2`.
  - Rules exactly as spec §4: sourced keyframes interpolated linearly (absent before the first and after `until`); automatic corps HQ for depth-1 OOB nodes with `commander` and no `commands` match; groups (army: general + 3 staff + 4 escort; wing/corps: general + 2 staff; escort uniform by side: French `fr-guard-cav`, British `br-heavy-cav`, Prussian `pr-cav`, Russian `ru-cuirassier`, Austrian `au-cuirassier`, else the side's first cavalry uniform in the OOB); HQ facing = mean facing of the side's on-field leaves; ADCs out-and-back on the straight line.
- [ ] **Step 1: Write failing tests** — sourced HQ interpolates between two keyframes and is absent before the first/after `until`; corps HQ sits 300 ± 1 m behind its leaves' centroid opposite their mean facing; no leaves on field → no corps HQ; no `commander` → none; army group has 8 riders incl. exactly one with `general`; an ADC is at the army HQ at the cycle start, at the corps HQ after distance/600 minutes, and back by 2·distance/600 + 2; pure (same output twice); a battle with empty `hq` and the test battle's OOB works.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): commander HQs, staff groups and ADCs`

### Task 9: Commander rendering, ★, labels, toggle

**Files:**
- Create: `src/render/hqLayer.ts`
- Modify: `src/render/scene.ts`, `src/render/labels.ts` (`LABEL_KINDS` gains `'general'` after `'selected'`), `src/render/overlays.ts` (label candidates for generals), `src/ui/toggles.ts` (`commanders`, label "commanders", default true), `src/view/battleView.ts` (construct `HqSource`, pass through)
- Test: `tests/render/labels.test.ts`, `tests/ui/toggles.test.ts` (or the existing UI test file), `tests/render/hqLayer.test.ts`

**Interfaces:**
- Consumes: Tasks 2, 8.
- Produces: `export class HqLayer { constructor(figures: Container); draw(riders: readonly HqRider[], atlas: Atlas, cam: Camera, animTime: number, showStar: boolean): void }` — riders y-sorted into the figure layer's container (separate ParticleContainer from the active atlas); gallop frames alternate at 7 Hz of `animTime` while `moving`; ★ marker above each `general` rider when `showStar`.
- [ ] **Step 1: Write failing tests** — label ranking places `general` above `division` in a collision; `ToggleState.commanders` defaults to true and hides general labels when false; HqLayer draws 8 particles + 1 star for an army group, 8 without star when `showStar` false.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit`; app check at Waterloo 14:00 (automatic corps HQs only until Task 10 lands): ★ + names behind each corps; screenshot `docs/images/review/hq-auto.png`.
- [ ] **Step 5: Commit** `feat(render): commanders on the map with star and names`

### Task 10: Sourced HQ data — Waterloo and Austerlitz

**Files:**
- Create: `public/battles/waterloo/hq.json`, `public/battles/austerlitz/hq.json`
- Modify: the battles' `battle.json` `sources` when new sources are cited

**Interfaces:**
- Consumes: Task 7 schema (`art` keys from Task 1).
- [ ] **Step 1: Research** positions over time with citations: Waterloo — Napoléon (Rossomme farm, then near La Belle Alliance; to the Guard's advance ~19:00), Ney (`rank: 'wing'`, no `commands`: he led the front line for Napoléon), Wellington (behind the centre near the elm-tree crossroads, moving along the ridge), Blücher (with IV Corps from ~16:30 towards Plancenoit). Austerlitz — Napoléon (Žuráň hill, then the Pratzen heights after ~11:00), Kutuzov and Alexander I (with the 4th column, Pratzen, until its collapse), Francis I optional. Coordinates in the battle's metre frame (derive from features.geojson / existing tracks: e.g. Rossomme and La Belle Alliance are named features or near known unit keyframes). `confidence: 'documented'` only where a source states the spot and time; otherwise `'reconstructed'`.
- [ ] **Step 2: Run** `npm run validate` — Expected: 0 errors.
- [ ] **Step 3: App check** at three times per battle: groups at the cited places; screenshots `docs/images/review/hq-<battle>-<hhmm>.png`.
- [ ] **Step 4: Commit** `data(waterloo,austerlitz): army commanders' positions`

### Task 11: Sourced HQ data — Borodino and Leipzig

Same steps as Task 10 for: Borodino — Napoléon (Shevardino redoubt), Kutuzov (Gorki), Bagration (`until` his wounding, ~09:00–10:00 at the flèches; cite), Barclay de Tolly (centre, Raevsky redoubt area). Leipzig (all days present in the data) — Napoléon (16 Oct: Galgenberg near Liebertwolkwitz; 18 Oct: Thonberg windmill), Schwarzenberg (Wachberg / Monarchenhügel area), Blücher (north, Möckern front), Bernadotte (from 18 Oct). Commit `data(borodino,leipzig): army commanders' positions`.

### Task 12: Performance check and docs

**Files:**
- Modify: `tools/perf.md` (append a dated section), `docs/superpowers/specs/2026-12-15-battle-fx-and-commanders-design.md` (status line)

- [ ] **Step 1:** Follow `tools/perf.md` Method: Waterloo 16:30 and 19:45 near zoom while playing at 1×, and `?battle=test&stress=20000` zoomed in, before (`git stash`-free: check out `783cdb6` in a temporary worktree) and after.
- [ ] **Step 2:** Expected: no fps drop beyond 5 % at the Waterloo points; stress ≥ the earlier figures within 5 %. If missed, profile and fix before committing (likely suspects: per-frame `deathCause` calls → cache per unit per frame; Sprite pool churn).
- [ ] **Step 3: Commit** `docs(perf): battle effects and commanders`
