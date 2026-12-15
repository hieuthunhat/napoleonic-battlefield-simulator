# Napoleonic Battle Replay

Watch real Napoleonic battles unfold minute by minute, on their real terrain, in pixel art.

**[Open the live replay →](https://hieuthunhat.github.io/napoleonic-battlefield-simulator/)**

![Waterloo, 16:12: allied squares and French cavalry around La Haye Sainte](docs/images/waterloo.jpg)

Pick a battle and watch the armies deploy, march, fight, waver, rout and surrender, as historians have reconstructed it. You can pause, scrub the timeline, zoom from the whole field down to individual soldiers, and click any unit to see who it is and what it is doing.

## Features

- **Real terrain.** Relief comes from the Copernicus GLO-30 elevation model. Period farms, villages, woods, roads, streams and fields are traced from historical maps, and modern features are left out.
- **True ground scale.** One figure stands for 25 men. A 500-man battalion in line is about 150 m wide on the map, as it was on the ground.
- **Formations and states.** Units form line, column, square and skirmish order, garrison buildings and unlimber batteries. Their state shows as marching, engaged, melee, wavering, routed, rallying or surrendered. Fallen soldiers stay on the field.
- **Sourced history.** Every keyframe and event cites a source and carries a confidence level: `documented`, `reconstructed` or `estimated`. Estimates are labelled as estimates.
- **Zoom levels.** At the far and mid zooms you see division blocks with labels. Zoom in and they become individual animated figures.
- **March music.** An optional chiptune player in the top bar plays period marches of the armies in the battle, synthesised live in the browser.
- **Keyframe editor.** A dev-only page on the same renderer lets you place and drag units at a given time, set formation, state and strength, and attach sources. It writes the battle JSON.

## Battles

| Battle | Date | Strengths | Outcome |
|---|---|---|---|
| Waterloo | 18 June 1815 | French 71,105 · Anglo-Allied 70,865 · Prussian 48,105 | Decisive Coalition victory |
| Austerlitz | 2 December 1805 | French 76,287 · Russian 68,810 · Austrian 17,545 | Decisive French victory |
| Borodino | 7 September 1812 | French 130,360 · Russian 156,570 | French tactical victory; Russian army withdraws intact |

**Leipzig** (16–19 October 1813) is in progress. Its terrain and order of battle exist, but the movements are not finished, so it is hidden in production builds.

| Austerlitz, 10:30: the Pratzen heights | Borodino, 08:00: the Bagration flèches |
|---|---|
| ![Austerlitz at mid zoom](docs/images/austerlitz.jpg) | ![Borodino at near zoom](docs/images/borodino.jpg) |

![Battle selection screen](docs/images/battle-select.png)

## Quick start

```sh
npm install
npm run dev
```

Then open <http://localhost:5173/?battle=waterloo>. Swap in `austerlitz` or `borodino` for the other battles. Add `&t=<minutes>` to start a given number of minutes into the battle. The keyframe editor is at <http://localhost:5173/editor.html>.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server, including the editor's save endpoint |
| `npm run build` | Build the static site into `dist/` |
| `npm test` | Run the Vitest suite |
| `npm run validate` | Check every battle's data against the schema: unit and source references, keyframe and event times, melee pairs |
| `npm run gen:waterloo` | Regenerate a battle's tracks and events from `tools/data/<battle>/`, with sanity checks for overlaps and off-map units. Also available as `gen:austerlitz` and `gen:borodino` |
| `npm run bake -- <battle>` | Bake terrain tiles from `data-src/<battle>/dem.tif` and `features.geojson`. The DEM is not in the repo |
| `npm run fixture` | Rebuild the synthetic test battle |

## Project layout

```
src/
  data/      battle schema (zod), loading and validation
  sim/       replay engine: interpolation, formations, overlap rules
  render/    PixiJS renderer, terrain tiles, figures, effects
  audio/     march melodies and the Web Audio chiptune player
  ui/ view/  timeline, unit panel, order of battle, event log
  editor/    keyframe editor
tools/
  terrain/   DEM + GeoJSON → pixel-art tile pyramid
  data/      per-battle generators for tracks, events and losses
  validate.ts, checkBattle.ts   data validation
public/battles/<id>/
  battle.json, oob.json, tracks.json, events.json, features.geojson, terrain/
```

## Accuracy and sources

The orders of battle, movements and events are compiled by hand from published histories, and each battle's `battle.json` lists its sources. Where sources disagree or are silent, positions are reconstructed or estimated, and the app labels them that way. Some loss figures are estimates and have not all been checked against the primary sources. Corrections with a citation are welcome.

## Music

The ♪ button in the top bar (off by default) plays period marches of the nations present in the battle: Russia (Preobrazhensky March, Russian Quick Step), France (La Victoire est à nous, La Chanson de l'Oignon), Britain and its allies (The British Grenadiers), Prussia (Hohenfriedberger Marsch, Yorckscher Marsch, Preußischer Präsentiermarsch) and Austria (Gott erhalte Franz den Kaiser). Tunes composed after the battle are left out. The melodies are public domain and were taken from the MIDI files on [flutetunes.com](https://www.flutetunes.com/) and, for the Haydn, the [Mutopia Project](https://www.mutopiaproject.org/). Chords, bass and drums are generated, and everything is synthesised with Web Audio, so no recordings are used. `src/audio/tunes.ts` credits the source of each tune.

## Performance

Waterloo holds 60 fps on an Apple M2. The 20,000-figure scale target needed for Leipzig is not yet met on mid-range hardware. See [tools/perf.md](tools/perf.md) for the measurements.

## License

The code is licensed under the [MIT License](LICENSE). The battle data under `public/battles/` and the images under `docs/images/` are licensed under [CC BY 4.0](LICENSE-DATA.md). The terrain relief is derived from the Copernicus DEM GLO-30; see [LICENSE-DATA.md](LICENSE-DATA.md) for the required attribution.
