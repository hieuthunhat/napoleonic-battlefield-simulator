# Battle effects and commanders — design

Status: implemented on `ui/polish`. Performance was checked on 2026-12-15 (`tools/perf.md`, "Battle effects
and commanders"). Near zoom at Waterloo and the 20k stress test are within 5 % of the baseline in fps. On the
2× CPU stand-in at 19:45 the 5 % bar is **not demonstrated** for the wide near view (−5 %) or the near/mid
cross-fade band (−7 %). That is unresolved: the runs are noisy and the ranges overlap. Approved by
the user on 2026-12-15 via the dev preview `deaths-preview.html` (all 9 scenes kept,
★ marker and name labels kept, commanders to be added to every battle).

## Goal

Make the replay show *how* men fell and *who* commanded: death animations by cause (musketry, roundshot,
shell, canister, sabre), visible projectiles, cavalry that pulls up short of squares, riderless horses,
and the commanders on the map with their staff, escort and galloping aides.

## What exists

- `src/sim/casualties.ts`: deterministic deaths. A figure (25 men) dies at battle-minute `iv.t`; from then
  on `bodiesAt(m)` returns a `fallen` body at its position. No animation.
- `src/render/fx.ts`: smoke/dust/flash pool stepped in battle-minutes, non-deterministic (`Math.random`),
  cleared on scrub.
- `src/sim/figures.ts`: pure `placeFigures`; cavalry `engaged` figures run waves (`cavalryWaveOffset`:
  advance 60 m, hold at phase 0.35–0.5, retire). The user approved this wave behaviour earlier: cavalry
  never rides over standing troops.
- Detailed atlas (0.5 m/texel, `detailAtlas.ts`) at camera m/px ≤ 1.0; coarse atlas (2.5 m/texel) above.
- Playback speeds 0.5–4 battle-minutes per real second (`ui/timeline.ts`).
- The OOB carries commander names only; nothing commands on the map.
- The dev preview `src/preview/deaths.ts` holds the approved look: timings, motions and the general sprites.

## Design

### 1. Death animations (render only; the sim stays pure)

- Animations play in **real seconds** (Scene's `animTime`), not battle-minutes, so they look the same at
  every playback speed.
- They are spawned only during normal playback (`playing && !scrubbed`) for bodies whose death time is
  in `(mPrev, m]`, within the view + 50 m, while figures are visible (near zoom). Scrub, seek, pause and
  far zoom show plain bodies, exactly as today.
- While a figure's animation runs, its static body is hidden; when it ends the body shows. At most
  **400** live animations; extra deaths show the plain body at once.
- **Cause** (pure function of the snapshots at `m`, seeded by unit id + figure idx):
  - victim in melee with cavalry → `sabre`; in melee with infantry only → `bayonet`;
  - otherwise weighted pick among enemy units in state `engaged`/`melee`/`wavering`: infantry within
    **250 m** weight 3 → `musket`; artillery within **1500 m** weight 1 → `canister` if within **350 m**,
    else `shell` with probability **0.2**, else `roundshot`;
  - nothing in range → `musket`.
- **Motions** (from the preview; 1 texel = 0.5 m):
  - `musket`/`bayonet`: flinch back 0.5 m (0–0.10 s) → knees go, height 100 %→70 % (0.10–0.30 s) →
    topple ±90° about the feet with ease-in p² (0.30–0.62 s) → body. Forward or backward by hash (50/50).
    Musket drops beside him; dust puff on landing.
  - `roundshot`/`shell`/`canister`/`sabre`: knocked — thrown along the push direction (roundshot: the
    ball's direction, 0.2 × ball speed; shell: radially from the burst; sabre/canister: away from the
    enemy, 8 m/s) with vertical speed 7–12 m/s, gravity 60 m/s², spinning 6–12 rad/s, until it lands →
    body, dust.
  - cavalry victim, 50/50 by hash: **horse falls** (rears 0.35 s nose-up 0.55 rad about the hind feet →
    pitches down 0.25 s → lies, squashed to 40 % height, rider thrown forward as a knocked foot figure) or
    **rider falls** (rider knocked backward off; the riderless horse turns away from the enemy after
    0.45 s, gallops 1.5 s at 8 m/s, fades out over 0.5 s).
- No blood. Tasteful.

### 2. Projectiles and impacts (real seconds)

- An artillery death needs a battery: the nearest enemy artillery leaf unit in range. Deaths of one unit
  from the same cause in the same frame within 15 m share one projectile.
- **Roundshot**: muzzle flash + smoke at the gun; a dark 1 m ball with a ground shadow flies flat
  (0.35 s to the first graze 30 m short of the target), grazes (dirt spray), bounces (vz × −0.42,
  vx × 0.82), passes through the victims (their animations start as it passes), rolls to a stop.
- **Shell**: high arc 0.8 s, lands among the victims, fuse sparks 0.6 s, bursts (flash r = 2.5 m, ring of
  16 smoke puffs, 34 clods, scorch mark that fades over 20 s). Victims start at the burst; living figures
  within 15 m duck (not modelled: placement is pure) — omitted.
- **Canister**: flash at the gun; ~36 dirt puffs over the victim unit's front, arriving by range/420 s.
- **Sabre**: 3-pixel white glints near cavalry figures in melee (in the existing Fx pool, per battle-minute).
- Musketry keeps today's smoke and flash; each musket death adds a small pale puff at the victim.

### 3. Cavalry pulling up

- In `placeFigures`, cavalry figures in a wave at phase 0.35–0.42 (the hold at the end of the advance)
  take a new pose `rear` when `hash2(idx, 77) < 0.5`. Detailed atlas: the side horseman rotated −0.5 rad
  about the hind feet, pre-rendered; coarse atlas: same as `stand`. Pure, so it seeks and scrubs.

### 4. Commanders

- **Data**: optional `public/battles/<id>/hq.json`, an array of commanders:
  `{ id, name, art, side, rank: 'army' | 'wing', commands?: oobId, keyframes: [{ t, pos, note?, confidence,
  sourceRefs }], until?: t }`. Missing file = `[]`. `art` is a key of `GENERALS`. Validated like tracks:
  refs exist, times in order, positions inside the extent.
- **Corps commanders**: every OOB node one level below an army root that has a `commander` and no
  `hq.json` entry gets an automatic HQ 300 m behind the centroid of its on-field leaves, along their mean
  facing reversed; absent when none of its leaves are on the field. Art: the nation's generic general.
- **Groups** (offsets in metres in the HQ's frame, facing = the side's mean facing):
  - army: general, 3 staff officers, 4 escort troopers (the side's guard/heavy cavalry uniform);
  - wing/corps: general and 2 staff officers.
- **Aides-de-camp**: every 20 battle-minutes (phase staggered by hash of the corps id) the army HQ sends an
  ADC to each corps HQ of its side at 600 m/min; he waits 2 minutes and rides back. Pure function of `m`.
- **Rendering**: detailed atlas frames per art key (stand, walk0, walk1; E and W), staff/ADC art per
  nation; coarse zoom shows the escort's coarse cavalry frame. A gold ★ above the general and his
  name label. Map toggle **"commanders"** (default on) shows/hides ★ and names; the groups always show.
  Labels go through the existing culling in `labels.ts` with a new kind `general`, ranked just after
  `selected`.
- **Art**: the `GENERALS` table and `generalSprite` move from the preview into `src/render/generalArt.ts`
  and gain generic generals and ADCs for fr, br, pr, ru, au. Details the user still has to confirm
  (Blücher's hat and horse; Ney's, Alexander's and Schwarzenberg's horses) stay as in the preview.
- **Sourced positions** (research per battle, `confidence: 'reconstructed'` unless a source places them):
  Waterloo — Napoléon, Ney, Wellington, Blücher; Austerlitz — Napoléon, Kutuzov, Alexander I;
  Borodino — Napoléon, Kutuzov, Bagration (until wounded), Barclay de Tolly; Leipzig — Napoléon,
  Schwarzenberg, Blücher, Bernadotte.

### 5. Performance

- The detailed and coarse atlases grow by the new frames only. Animations are ordinary Pixi Sprites in
  one container (≤ 400) plus one Graphics for projectiles, redrawn only while something is live.
- Re-run the Waterloo checks in `tools/perf.md` (16:30 and 19:45, near zoom) after integration: no frame
  rate regression beyond 5 %.

## Out of scope

- Living figures reacting to blasts (ducking), the "rear rank steps up" motion (ranks already close up
  through slot reassignment + smoothing), blood, sounds.
