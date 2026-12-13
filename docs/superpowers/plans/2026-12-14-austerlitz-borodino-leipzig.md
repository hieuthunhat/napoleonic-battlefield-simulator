# Austerlitz, Borodino and Leipzig Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the three remaining battles viewable as historical replays at `?battle=austerlitz`, `?battle=borodino` and `?battle=leipzig`, each to the spec's done bar (§5.7).

**Architecture:** This plan repeats Waterloo plan Tasks 15–17 (terrain, order of battle, tracks and events) for each battle. Engine work is limited to Task 1: two new terrain feature kinds, the extra uniform palettes these armies need, and a validator check on uniform keys. Tracks and events are produced by committed generator scripts (ruling R29 of the Waterloo ledger). They reuse the Waterloo track-generator library once that is committed on `hieuthunhat/napoleonic-battlefield-simulator`.

**Tech Stack:** TypeScript, PixiJS 8, zod, vitest, tsx, geotiff and proj4 (terrain bake).

**Spec:** `docs/superpowers/specs/2026-12-13-napoleonic-battle-replay-design.md`. Waterloo plan, for the pattern being repeated: `docs/superpowers/plans/2026-12-13-replay-engine-and-waterloo.md` (Tasks 15–17).

**Worktree / branch:** `/Users/MAC/orca/workspaces/napoleonic-simulation/other-battlefields`, branch `hieuthunhat/other-battlefields`, branched from `71a3a24`. The Waterloo session works in parallel in the `thresher` worktree. **Never write there.** The track tasks start by rebasing this branch onto that session's Task 17 commit (its session announces the sha).

## Global Constraints

Everything in the Waterloo plan's Global Constraints applies unchanged. In particular:

- 1 figure = 25 men.
- Finest zoom is 2.5 m/px, at true ground scale.
- Coordinates are metres from the map's north-west corner, x east and y south. Times are local solar time.
- States and formations are the fixed enums.
- Every keyframe and event carries at least one `sourceRef` and a `confidence`.
- No modern features in the terrain.
- The renderer reads only `SnapshotSource`.
- Done bar per battle (spec §5.7):
  - every brigade (or equivalent) has a track;
  - keyframes are at most 30 battle-minutes apart, plus one at every key moment in the events list;
  - battalion-level tracks at the flashpoints named in each battle's task;
  - estimated content is flagged `estimated`.
- Cavalry never rides through infantry, artillery or buildings. Charges come in waves that pull up short of squares. `melee` is used only where the sources document contact (user feedback memory).
- `battle.json` `belligerents[].id` is the OOB `side` value (Waterloo ruling R28). A unit's side never changes during a battle (see Leipzig defections, Task 10).
- Free sources are preferred: the Nafziger collection, public-domain histories and period maps. Modern histories are cited for facts only.
- Commit the baked terrain tiles. DEMs stay in the git-ignored `data-src/<id>/`.

## Review Focus

1. **Multi-day scrubbing (Leipzig):** dragging the scrubber across a night gap lands on the next day's segment start, and the clock shows the right date. → Task 10 Step 4 (an app check plus a `time.test.ts` case with 4 segments).
2. **Units on the map edge or leaving it** (Leipzig defectors, Austerlitz fugitives off the south edge, the Borodino Uvarov raid): positions outside the extent must render clipped and not throw, and the validator flags them only as warnings. → Task 1 test `offMapPosition`.
3. **Unknown `uniform` key:** an OOB typo silently renders grey figures. The validator must report it. → Task 1 test.
4. **Ponds and wide rivers as polygons** (Satschan/Mönitz ponds, the Pleisse/Elster at Leipzig): figures must not stand in water. The bake must emit them as obstacle polygons. → Task 1 bake test.
5. **Redoubt garrisons** (Raevsky, the flèches, Shevardino): earthworks paint as a bank and must *not* block the garrison or the storming melee. → Task 1 test (earthwork is not an obstacle).

---

## File Structure

```
src/render/palette.ts            + new UNIFORMS keys (append only)
src/data/validate.ts             + unknown-uniform error, off-map position warning
tools/terrain/bake.ts            + feature kinds `water`, `earthwork` (paint + obstacles)
tools/terrain/raster.ts          + paintEarthwork
tools/terrain/README.md          + the two kinds in the feature table
public/battles/<id>/             battle.json oob.json tracks.json events.json features.geojson terrain/
public/battles/index.json        + one entry per battle (Waterloo ruling R21 shape)
tools/data/<id>/*.ts             track/event generators (after the rebase, following tools/data/waterloo/)
data-src/<id>/dem.tif            git-ignored DEM
```

---

### Task 1: Engine additions for the three battles

**Files:**
- Modify: `src/render/palette.ts`, `src/data/validate.ts`, `tools/terrain/bake.ts`, `tools/terrain/raster.ts`, `tools/terrain/README.md`
- Test: `tests/render/atlas.test.ts`, `tests/data/validate.test.ts`, `tests/tools/bake.test.ts`, `tests/sim/time.test.ts`

**Interfaces:**
- Produces:
  - the uniform keys below, used by Tasks 3, 6 and 9;
  - feature kinds `water` (polygon) and `earthwork` (line, optional `widthM`, default 6), used by Tasks 2, 5 and 8.

**Uniform keys** (append to `UNIFORMS`; `side` is a display string only):

| Key | Coat / facing / pants / hat (horse) | For |
|---|---|---|
| `ru-guard` | dark green / red / white / black | Russian Imperial Guard foot |
| `ru-jager` | dark green / green / dark green / black | jäger regiments |
| `ru-opolchenie` | grey kaftan / grey / grey / grey cap | Moscow militia, Borodino |
| `ru-cuirassier` | white / red / white / black helmet, black-maned horse, cuirass black | Russian cuirassiers & Chevaliers Gardes |
| `ru-dragoon` | dark green / red / white / black | |
| `ru-hussar` | varied: use dark blue / red / red / black | |
| `ru-uhlan` | dark blue / red / dark blue / dark blue, pennon | |
| `cossack` | dark blue / red / dark blue / black, small dark horse, pennon | Cossack polks |
| `ru-artillery` | dark green / black / white / black | |
| `au-grenadier` | white / red / white / bearskin black | |
| `au-grenz` | brown / red / light blue / black | Grenzer |
| `au-cuirassier` | white / red / white / black, cuirass black | |
| `au-chevauleger` | dark green / red / white / black | Austrian chevaulegers 1805, 1813 |
| `au-hussar` | light blue / yellow / red / black | |
| `au-uhlan` | dark green / red / red / yellow czapka, pennon | |
| `au-artillery` | brown / red / light blue / black | |
| `pr-landwehr` | dark blue / red / grey / dark blue cap | 1813 Landwehr |
| `pr-cav` | dark blue / red / grey / black | Prussian dragoons, uhlans, hussars 1813 |
| `pr-artillery` | dark blue / black / grey / black | |
| `swe` | dark blue / yellow / white / black | Swedish army, Leipzig |
| `saxon` | white / red / white / black | Saxon infantry 1813 |
| `saxon-cav` | white / red / white / black helmet, cuirass | Saxon Garde du Corps and Zastrow cuirassiers, Borodino |
| `pl` | dark blue / crimson / dark blue / black czapka | Duchy of Warsaw infantry |
| `pl-cav` | dark blue / crimson / dark blue / crimson czapka, pennon | Polish uhlans |
| `it` | dark green / red / white / black | Kingdom of Italy (Eugène), Borodino |
| `westph` | white / dark blue / white / black | Westphalian VIII Corps, Borodino |
| `wurt` | dark blue / black / dark blue / black | Württemberg |
| `fr-carabinier` | white / light blue / white / brass helmet, cuirass brass | Carabiniers à cheval 1812 |

- [ ] **Step 1: Write failing tests.**
  - `atlas.test.ts`: each new key builds atlas frames. Every cavalry key has `horse`.
  - `validate.test.ts`:
    - `unknownUniform`: an OOB node with `uniform: 'ru-gaurd'` gives an **error** naming the node id.
    - `offMapPosition`: a keyframe at `pos: [-500, 100]` gives a **warning**, not an error.
  - `bake.test.ts`:
    - `water`: a `water` polygon appears in `obstacles.json` `polys` and paints pixels in the water colour.
    - `earthwork`: an `earthwork` line paints non-grass pixels and appears in neither `rects` nor `polys`.
  - `time.test.ts`: four segments 16/17/18/19 Oct with a 6-hour night between them. A battle-minute in the 17→18 night clamps to 18 Oct segment start, and the clock text for it reads "18 Oct".
- [ ] **Step 2: Run** `npx vitest run`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - **Palette:** add the keys to `UNIFORMS`.
  - **Validate:** both checks are in `validate.ts`. The uniform check is against `Object.keys(UNIFORMS)`.
  - **Bake:**
    - `water` paints with `paintWater` over the polygon interior and is an obstacle poly.
    - `paintEarthwork(r, line, widthPx)` draws a raised bank: a light earth tone on the side facing the enemy (the line's left) and a dark ditch line on the other side.
    - Paint order: `water` with streams and rivers; `earthwork` after roads.
  - **README:** add both rows to the feature table.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit && npm run validate`. Expected: all pass, with Waterloo and the test fixture still clean.
- [ ] **Step 5: Commit** `feat: water/earthwork features, uniforms for Austerlitz, Borodino and Leipzig`.

### Tasks 2/5/8: `<battle>` terrain (one task per battle)

**Files:**
- Create: `public/battles/<id>/battle.json`, `features.geojson`, `terrain/**`, `data-src/<id>/dem.tif` (ignored)
- Modify: `public/battles/index.json`
- Create, empty but valid: `oob.json`, `tracks.json`, `events.json` (Waterloo ruling R26)

**Steps, identical for each battle:**

- [ ] **Step 1:** Download the Copernicus tile named below into `data-src/<id>/` and copy it to `dem.tif` (`tools/terrain/README.md` §1–2).
- [ ] **Step 2:** Write `battle.json` (Waterloo shape): belligerents, span/segments, extent, outcome and full source citations. Add the `index.json` entry with strengths filled in Task 3/6/9.
- [ ] **Step 3:** Trace `features.geojson` from landmark coordinates (Waterloo ruling R5: known coordinates, OSM for surviving villages, roads and streams, period maps for the rest). Every feature gets `id`, `source` and `confidence`; landmarks get `name`. Add a `dem-fix` polygon for every modern earthwork, quarry, motorway or reservoir listed.
- [ ] **Step 4:** Run `npm run bake -- <id>`. Expected: no errors.
- [ ] **Step 5:** Run `npm run validate`, then open `/?battle=<id>`. Take a screenshot and check:
  - the landmarks sit where the period map puts them;
  - the relief reads like the prototype;
  - no modern features appear.
- [ ] **Step 6: Commit** `data: <Battle> terrain`.

**Task 2: Austerlitz**
- **id:** `austerlitz`
- **Date and span:** 1805-12-02, 07:00–17:00, one segment.
- **Belligerents:**
  - `fr` French, `#2b4fa8`
  - `ru` Russian, `#24402c`
  - `au` Austrian, `#ecebe4`
- **Extent:** NW origin ≈ [49.215, 16.685], 14,000 × 14,500 m, UTM 33, Copernicus tile N49 E016.
- **Must include:**
  - **Villages:** Telnitz (Telnice), Sokolnitz (Sokolnice) with the castle, its walled park and the pheasantry, Kobelnitz, Puntowitz, Schlapanitz, Girschikowitz, Blasowitz, Krug, Holubitz, Bosenitz, Pratzen (Prace), Krenowitz, Augezd (Újezd), Zbeischow (Žbeševice). Austerlitz town if inside the extent.
  - **High ground:** the Pratzen plateau with the Staré Vinohrady height, the Santon hill, and the Žuráň hill (Napoleon's command post).
  - **Water:** the Goldbach stream and the marshy Goldbach meadows; the Satschan and Mönitz ponds as `water`.
  - **Roads:** the Brünn–Olmütz highway and the Brünn–Austerlitz road.
  - Vineyards as `orchard`.
- **dem-fix:** the D1 motorway cuttings and embankments, and the Prace memorial (Mohyla míru) mound.
- **Sources:** the Franziszeischer Kataster (1820s), Duffy, *Austerlitz 1805*, Goetz, *1805: Austerlitz*.

**Task 5: Borodino**
- **id:** `borodino`
- **Date and span:** 1812-09-07, 05:30–19:00, one segment.
- **Belligerents:**
  - `fr` French (Grande Armée), `#2b4fa8`
  - `ru` Russian, `#24402c`
- **Extent:** NW origin ≈ [55.562, 35.755], 8,500 × 10,800 m, UTM 36 (30–36°E), Copernicus tile N55 E035.
- **Must include:**
  - **Villages:** Borodino, Semyonovskoye (burnt and razed on 6 Sep: draw it as a `place` with few buildings), Utitsa, Shevardino, Gorki, Tatarinovo, Bezzubovo, Fomkino and Aleksinki.
  - **Streams:** the Kolocha, the Kamenka and the Semyonovka ravine, as streams.
  - **Earthworks:** the Raevsky (Great) Redoubt, the three Bagration flèches, the Shevardino redoubt and the Utitsa kurgan, as `earthwork` lines.
  - **Woods:** the Utitsa wood (large, dense).
  - **Roads:** the New Smolensk road and the Old Smolensk road.
- **dem-fix:** the 1912 monument area on the Raevsky battery, and the railway embankment (Moscow–Minsk line, not 1812).
- **Sources:** the 1812 survey plans reproduced in Mikaberidze, *The Battle of Borodino*; the Russian General Staff 1839–40 battlefield plan.

**Task 8: Leipzig**
- **id:** `leipzig`
- **Dates and segments:** 1813-10-16 to 1813-10-19, four segments, nights collapsed (spec §5.4):
  - 16 Oct 07:00–18:00;
  - 17 Oct 13:00–17:00 (lull: Schönefeld/Gohlis skirmishing, Bernadotte and Bennigsen arriving);
  - 18 Oct 07:00–18:00;
  - 19 Oct 07:00–14:00.
- **Belligerents:**
  - `fr` French and allies, `#2b4fa8`
  - `ru` Russian, `#24402c`
  - `pr` Prussian, `#2c3448`
  - `au` Austrian, `#ecebe4`
  - `sw` Swedish, `#e3c34a`
- **Extent:** NW origin ≈ [51.395, 12.29], 17,000 × 15,500 m, UTM 33, Copernicus tile N51 E012.
- **Must include:**
  - **City:** the walled Leipzig old town (wall line as `wall`, gates including the Grimma, Halle, Peters and Ranstädt gates) and the suburbs as building blocks.
  - **Rivers and floodplain:** the Elster, Pleisse and Parthe; the Elster/Luppe floodplain west of the city as `marsh`; wide reaches as `water`.
  - **The Lindenau causeway:** the single road west over the Elster bridges. Name the Elster bridge (blown 19 Oct).
  - **Villages:**
    - north: Möckern, Gohlis, Eutritzsch, Schönefeld;
    - east: Paunsdorf, Stötteritz;
    - south-east: Probstheida, Zuckelhausen, Holzhausen, Liebertwolkwitz, Wachau, Güldengossa, Seifertshain (if inside the extent);
    - south: Markkleeberg, Dölitz, Lössnig, Connewitz;
    - west: Lindenau.
  - **Woods:** the Universitätsholz and the Rosental.
  - **Landmarks:** the Thonberg windmill / Quandt's tobacco mill (Napoleon's command post on the 18th), the Galgenberg and the Kolmberg.
- **dem-fix:** the Völkerschlachtdenkmal mound; the Markkleeberg and Cospuden lignite pits (lakes today, the pre-1813 surface was fields: flatten them to the surrounding level); the Hauptbahnhof railway embankments.
- **Sources:** the Sächsische Meilenblätter (1780–1806), the 1813 plans of Leipzig, Aster, *Die Gefechte und Schlachten bei Leipzig* (1852–53).

### Tasks 3/6/9: `<battle>` order of battle

**Files:** Create `public/battles/<id>/oob.json`. Modify the `index.json` strengths. Test: `npm run validate`.

**Steps, identical for each battle:**

- [ ] **Step 1:** Compile the tree down to brigade everywhere (or equivalent: Russian *divisions* of two brigades, Austrian *brigades*, Prussian *brigades* of 1813, which were division-sized). Go down to battalion/regiment/battery at the flashpoints listed. Strengths are at the start of the battle. Check army totals against the targets below and record the source and any disagreement.
- [ ] **Step 2:** Run `npm run validate`. Expected: 0 errors; warnings only for deliberate parent/child mismatches.
- [ ] **Step 3: Commit** `data: <Battle> order of battle`.

**Task 3: Austerlitz**
- **Targets:** French ≈ 73,000 and 139 guns; Allied ≈ 85,000 (≈ 60,000 Russian, ≈ 16,000–25,000 Austrian) and 278 guns.
- **French:** Soult IV, Lannes V, Bernadotte I, Davout's III (Friant and Bourcier), Murat's Reserve Cavalry, the Imperial Guard, Oudinot's grenadiers.
- **Allied:**
  - Bagration's advance guard;
  - columns 1–5: Dokhturov, Langeron, Przhebishevsky, Kollowrat/Miloradovich, Liechtenstein;
  - Kienmayer's advance guard;
  - Grand Duke Constantine's Russian Guard.
- **Battalion level (flashpoints):**
  - Sokolnitz and Telnitz: the 3e Ligne, the 26e Léger, the Tirailleurs du Pô and the Tirailleurs corses against the Russian regiments of columns 1–3;
  - the Pratzen: the 4e Ligne (eagle lost), the 10e Léger and the 36e;
  - the Guard cavalry clash: the Chevaliers Gardes and Life Guard Horse against Rapp's Chasseurs à cheval and Mamelukes.
- **Sources:** Nafziger 805L* files; Goetz; Duffy.

**Task 6: Borodino**
- **Targets:** French ≈ 130,000 and 587 guns; Russian ≈ 155,000 incl. ≈ 10,000 opolchenie and Cossacks, and 624 guns.
- **French:** I (Davout), III (Ney), V (Poniatowski), VIII (Junot), IV (Eugène), the Guard (uncommitted), I–IV Reserve Cavalry Corps.
- **Russian:**
  - 1st Western Army (Barclay): II, III, IV, V Guard and VI Corps, I–III Cavalry Corps;
  - 2nd Western Army (Bagration): VII and VIII Corps, IV Cavalry Corps;
  - Platov's Cossacks; the Moscow opolchenie.
- **Battalion level (flashpoints):**
  - the flèches: Compans' and Desaix's regiments, Vorontsov's combined grenadiers and Neverovsky;
  - the Raevsky Redoubt: Bonamy's 30e Ligne at 10:00, and Caulaincourt's 5e Cuirassiers and Saxon cuirassiers at 15:00;
  - Borodino village: the Guard Jäger and the 106e Ligne.
- **Sources:** Nafziger 812I* files; Mikaberidze.

**Task 9: Leipzig**
- **Targets:** French and allies ≈ 177,000 on 16 Oct rising to ≈ 195,000, 700 guns; Coalition ≈ 257,000 on 16 Oct rising to ≈ 365,000 by 18 Oct, ≈ 1,400 guns.
- **French** (Napoleon): II, III, IV, V, VI, VII, VIII and XI Corps, the Guard, I, II, IV and V Cavalry Corps.
- **Coalition:**
  - Army of Bohemia (Schwarzenberg): Kleist's Prussian II, Wittgenstein, Klenau, Merveldt, Gyulai, Russian and Prussian Guards and Reserve;
  - Army of Silesia (Blücher): Yorck I, Langeron, Sacken, St Priest;
  - Army of the North (Bernadotte): the Swedes, Bülow III, Wintzingerode;
  - Army of Poland (Bennigsen), arriving 18 Oct.
- **Arrivals:** each formation's first keyframe is its arrival. Units absent on 16 Oct are simply untracked until then.
- **Battalion level (flashpoints):**
  - Möckern: Yorck's brigades against Marmont's VI Corps, including the 2e Marine;
  - Markkleeberg;
  - Probstheida on 18 Oct;
  - Schönefeld on 18 Oct;
  - the Elster bridge rearguard on 19 Oct: Poniatowski's VIII Corps and the units cut off.
- **Saxons and Württembergers who defected on 18 Oct** keep `side: fr` (see Task 10).
- **Scale:** expect about 500k men, about 20,000 figures at the peak, and 400–600 brigade nodes. Use the generator pattern for the OOB too if hand JSON gets unwieldy (`tools/data/leipzig/oob.ts` writing `oob.json`).
- **Sources:** Nafziger 813J*/813K* files; Leggiere, *Napoleon and the Struggle for Germany*; Smith, *1813: Leipzig*; Aster.

### Tasks 4/7/10: `<battle>` tracks and events

**Precondition:** the Waterloo session has committed its Task 17 generator. Rebase this branch onto that commit and resolve any palette/validate conflicts (keep both sides' keys). Read `tools/data/waterloo/` and its lib, and follow the same structure.

**Files:**
- Create `tools/data/<id>/*.ts` (phase scripts) and the generated `public/battles/<id>/tracks.json` and `events.json`.
- Test: `npm run validate` gives 0 errors and 0 "gap > 30 min" warnings. Every event listed below exists.

**Per phase:**
1. Generate.
2. Validate.
3. Watch the phase in the app (screenshot at 2–3 times).
4. Review.
5. Commit `data: <Battle> tracks <phase span>`.

**Task 4: Austerlitz.** Phases:
1. **07:00–09:00:**
   - the Allied columns descend on Telnitz and Sokolnitz in the fog;
   - Legrand holds;
   - Davout's Friant arrives;
   - Telnitz is lost and retaken.
2. **09:00–11:00:**
   - "the sun of Austerlitz";
   - Soult's Saint-Hilaire and Vandamme storm the Pratzen;
   - Kollowrat and Miloradovich are thrown back;
   - Lannes and Murat engage Bagration and Liechtenstein on the north flank, by the Santon.
3. **11:00–13:30:**
   - the Russian Guard counter-attacks on the Pratzen;
   - the 4e Ligne is ridden down (`melee`; eagle lost);
   - Rapp's Guard cavalry charge (`melee`);
   - Bernadotte's Drouet division.
4. **13:30–17:00:**
   - Soult wheels south;
   - the Allied left is trapped between Sokolnitz, Telnitz and the ponds;
   - the retreat over the Satschan dam and ice. The guns breaking through the ice is a documented but exaggerated story: mark it `reconstructed` and keep the casualty figure from Duffy.
   - Bagration withdraws on the Olmütz road.

**Task 7: Borodino.** Phases:
1. **05:30–08:00:**
   - the Grand Battery opens;
   - Delzons storms Borodino village (Guard Jäger, `melee` at the bridge);
   - the first assaults on the flèches;
   - Poniatowski at Utitsa.
2. **08:00–11:00:**
   - the flèches change hands repeatedly (`melee`);
   - Bagration is mortally wounded;
   - Bonamy takes the Raevsky Redoubt (`melee`) and is thrown out by Yermolov's counter-attack.
3. **11:00–14:00:**
   - Semyonovskoye falls;
   - the Uvarov and Platov raid on the French left delays the next assault;
   - the Russian line reforms behind the Semyonovka.
4. **14:00–16:00:**
   - the Raevsky Redoubt is stormed by cuirassiers through the embrasures (`melee`; Auguste de Caulaincourt killed) and by Eugène's infantry;
   - the cavalry battle behind it.
5. **16:00–19:00:**
   - artillery duel;
   - Utitsa kurgan;
   - the Russians hold the Gorki line;
   - the Guard is not committed (event).

**Task 10: Leipzig.** Phases are per day. The 17th and 19th may use division-level tracks (lighter detail, spec §5.4), still with keyframes ≤ 30 min apart.
1. **16 Oct:**
   - Wachau and Liebertwolkwitz: the Allied attack, Murat's great cavalry charge at Güldengossa, and the Austrians at Markkleeberg and Dölitz;
   - Möckern: Yorck against Marmont (`melee` in the village);
   - Lindenau: Gyulai against Bertrand.
2. **17 Oct:** the lull; Bernadotte and Bennigsen arrive; minor fighting north of the city.
3. **18 Oct morning:** the concentric assault; Probstheida; Paunsdorf.
4. **18 Oct afternoon:**
   - Schönefeld (`melee`);
   - **the Saxon and Württemberg defections near Paunsdorf.** Defecting units keep `side: fr` (side is static). Their track marches them into the Allied rear and then off the east edge of the map, where they hold. An event explains it, and the unit card note says "went over to the Allies".
5. **19 Oct:**
   - the storming of the suburbs and gates;
   - the retreat over the Lindenau causeway;
   - the Elster bridge is blown at about 13:00 (event);
   - the rearguard is cut off and surrenders (`surrendered`);
   - Poniatowski drowns in the Elster (event).

**After Task 10:**
- [ ] **Step 1: performance.** Repeat Waterloo plan Task 18 Step 1 on `?battle=leipzig` at 18 Oct 14:00, at near and far zoom. Expected: at least 30 fps. Record the results in `tools/perf.md`.
- [ ] **Step 2: multi-day check.** Scrub across all three night gaps. Each lands on the next segment's start and the date label changes.
- [ ] **Step 3:** Run `npm test && npm run validate && npm run build`. Expected: all pass.

**After each battle's last track task:** stop and tell the user the battle is viewable at `?battle=<id>`. The spec has the user review battle by battle.
