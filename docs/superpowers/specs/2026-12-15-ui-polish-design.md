# UI polish: labels, figures & flags, march music — design

Date: 2026-12-15. Requested by the user (Vietnamese): unit labels too big and cover the map; better
horse / soldier / gun figures; period army flags (double-headed eagles for Russia and Austria, unit
banners); confirm whether cavalry charged in wedge; add period marches.

## Intent

The replay should be readable at every zoom and feel like the period. Today, at fit zoom, unit names
pile on top of each other and hide the map; figures are 2×3 px blobs; flags are three stripes.

## Non-goals / anti-goals

- No change to any battle data (oob/tracks/events) and no change to `formation.ts` slot geometry:
  every battle validates today and must keep validating with zero errors.
- No anachronisms presented as fact (flags and music follow the year of the battle).
- No copyrighted recordings; no network fetch at runtime for audio.
- Performance floors from `tools/perf.md` still hold (60 fps M2 on Waterloo near zoom).

## Ruling on cavalry wedge (no build work)

Napoleonic cavalry did not charge in wedge (that is ancient/medieval, popularised by games). They
charged in line (two ranks) or in column of squadrons / echelon, in successive waves. The data
already does this: cavalry combat keyframes are `column` (6 files ≈ one squadron per rank pair) or
`line`. Possible follow-up, not in scope: draw an interval between squadrons inside a cavalry column.

## Stream A — labels (files: `src/render/overlays.ts`, `src/render/blockLayer.ts`, maybe a new `src/render/labels.ts`)

1. Short display name: strip any trailing parenthesised part ("1st Brigade (1er, 2e Chevau-légers
   lanciers)" → "1st Brigade"); the full name stays in the unit card / tooltip.
2. Collision culling: each frame (or when the camera/time changes), place labels greedily in priority
   order (selected unit first, then by tier — corps > division > brigade > leaf — then by men), skip any
   label whose screen rect overlaps an already placed one (2 px padding). Place names take part too,
   with priority just below the selection.
3. Size follows the screen: font size = clamp(10, round(viewport short side / 70), 13) px, at device
   resolution; recompute on resize.
4. Tests: pure placement function unit-tested (overlap rejected, priority respected, selected always shown).

## Stream B — figures & flags (files: `src/render/atlas.ts`, `src/render/palette.ts`, `src/render/figureLayer.ts`, `src/render/camera.ts`)

Builder's call made by Claude (the user did not answer the scale question): **keep the ground
footprint honest, add detail.** A figure stands for 25 men and owns a slot (7.5 m infantry, 12.5 m
cavalry, 20 m per gun); the new sprite must stay inside its slot, so the formation still reads at true
scale, but it is drawn with more texels.

1. New detailed atlas at 0.5 m/texel (5× today's 2.5 m). Rough sizes: foot soldier ~6×14 texels
   (shako/bicorne/helmet per nation, coat + facing colour, crossbelts, white trousers or gaiters,
   musket); horse + rider ~20×16 texels with legs, head, tail, saddle-cloth, rider with sabre or lance
   (pennon), cuirass where `cuirass` is set; gun ~16×8 texels (barrel, carriage, two wheels) with crew.
   Two-frame walk/gallop, fire pose with smoke puff, fallen, hands-up kept.
2. Zoom: lower `MIN_MPP` from 1.25 to about 0.3 m/px so the detail is visible. Use the detailed atlas
   when metres-per-pixel ≤ ~1.0, the current atlas above that (no shimmering minification).
3. Flags (drawn on the bearer as today, may be drawn up to 1.5× true size for legibility):
   - France: battles ≤ 1812 → 1804 pattern (white lozenge, blue/red corner triangles); ≥ 1813 →
     1812/1815 vertical tricolour; gilt eagle finial.
   - Britain: King's colour (Union flag with St Patrick's saltire) + regimental colour (facing-colour
     field, Union canton); cavalry guidon.
   - Russia: 1797–1800 pattern — coloured field with a cross, central orange medallion with black
     double-headed eagle; Cossacks a plain banner.
   - Austria: Ordinärfahne — yellow field, black double-headed eagle, red/white/yellow/black flame
     border.
   - Prussia: 1808 pattern — field with central medallion and black eagle, corner flames.
   - Others (Saxon, Polish with white eagle, Swedish blue-yellow cross, Netherlands tricolour,
     Brunswick, Nassau, KGL, Italian, Westphalian, Württemberg): simplest recognisable period form.
   Flag pattern is chosen from the uniform and the battle year; put the year in via the atlas build
   options.
4. Tests: atlas tests updated (frame rects, anchors, every uniform × pose present); visual check with
   screenshots at near zoom for each battle.

## Stream C — march music (new `src/audio/`, `src/ui/toggles.ts` or a small player control)

Approved by the user after hearing the spike (`docs/superpowers/specs/2026-12-15-marches-spike.html`,
nine tunes): chiptune played live with Web Audio (pulse lead, triangle bass, noise drums, auto chords).

1. Port the spike's synth into `src/audio/chiptune.ts` (scheduler with look-ahead instead of scheduling
   the whole tune at once; gain node per voice; stop/fade cleanly).
2. Tunes as data in `src/audio/tunes.ts` (or JSON in `public/`): name, nation, tonic, tempo, loops,
   sigs, notes — copied from the spike, with source credit per tune.
   - Russia: Preobrazhensky March; Russian Quick Step.
   - France: La Victoire est à nous; La Chanson de l'Oignon.
   - Britain (also KGL, Hanover, Brunswick, Netherlands, Nassau): The British Grenadiers.
   - Prussia: Hohenfriedberger; Yorckscher Marsch; Preußischer Präsentiermarsch.
   - Austria: Gott erhalte Franz den Kaiser.
3. Playlist = tunes of the nations present in the loaded battle, shuffled, continuous.
   Waterloo FR/GB/PR; Austerlitz FR/RU/AU; Borodino FR/RU; Leipzig FR/RU/PR/AU.
4. UI: a music button in the top bar (♪ off by default — browsers block autoplay), next-track, volume
   slider, current title shown; choice remembered in localStorage. Audio pauses when the tab is hidden.
5. Credits for the melodies (flutetunes.com, Mutopia Project) in the About panel and README.
6. Tests: scheduler timing math and playlist selection are pure and unit-tested.

## Integration

Three branches off `ui/polish`, merged back one by one, then `npx vitest run`, `npm run validate`,
`npm run build`, and a browser check of all battles. Streams A and B both touch the renderer but
different files; `figureLayer.ts`/`camera.ts` belong to B only.
