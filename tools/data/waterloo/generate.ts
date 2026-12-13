/**
 * Waterloo tracks and events generator (ruling R29: authored in code, not in the editor).
 *
 *   npm run gen:waterloo            write public/battles/waterloo/{tracks,events}.json
 *   npm run gen:waterloo -- --check also print the data-level overlap / obstacle report
 *
 * Reads battle.json, oob.json and the baked terrain places/obstacles only. Deterministic: every run regenerates
 * all phases written so far from scratch, so the output depends only on this code and those inputs.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BattleEvent, Tracks } from '../../../src/data/schema';
import { flattenOob } from '../../../src/data/validate';
import { TrackSource } from '../../../src/sim/track';
import { sanityCheck } from '../lib/check';
import { BATTLE_DIR, loadInputs, Waterloo, type Inputs } from './common';
import { phase1, PHASE1_ROLLUPS } from './phase1';

/** Phase scripts in order, with the end of the time span each covers. */
export const PHASES = [{ name: 'phase 1', end: '13:30', run: phase1, rollUps: PHASE1_ROLLUPS }];

export function generate(inp: Inputs = loadInputs()): { tracks: Tracks; events: BattleEvent[]; w: Waterloo } {
  const w = new Waterloo(inp);
  for (const p of PHASES) p.run(w);
  w.b.fillGaps();
  for (const p of PHASES) for (const id of p.rollUps) w.b.rollUp(id);
  return { ...w.b.build(), w };
}

const toJsonText = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

function main(): void {
  const inp = loadInputs();
  const { tracks, events, w } = generate(inp);
  writeFileSync(join(BATTLE_DIR, 'tracks.json'), toJsonText(tracks));
  writeFileSync(join(BATTLE_DIR, 'events.json'), toJsonText(events));
  const kfs = Object.values(tracks).reduce((a, l) => a + l.length, 0);
  console.log(`waterloo: ${Object.keys(tracks).length} tracks, ${kfs} keyframes, ${events.length} events (${PHASES.map((p) => p.name).join(', ')})`);

  // leaves never on the map in the phases written so far (expected: units not yet arrived)
  const data = { meta: inp.meta, oob: inp.oob, tracks, events };
  const src = new TrackSource(data);
  const end = w.b.minutes(PHASES[PHASES.length - 1]!.end);
  const seen = new Set<string>();
  for (let m = 0; m <= end; m += 30) for (const id of src.at(m).keys()) seen.add(id);
  const off = [...flattenOob(inp.oob)].filter(([id, e]) => !e.node.children?.length && !seen.has(id)).map(([id]) => id);
  console.log(`not on the map yet: ${off.length} leaves${off.length ? ` (${off.join(', ')})` : ''}`);

  if (process.argv.includes('--check')) {
    const issues = sanityCheck(data, inp.obstacles, 0, end, 5);
    for (const i of issues.sort((a, b) => a.kind.localeCompare(b.kind) || a.a.localeCompare(b.a))) {
      console.log(`${i.kind}: ${i.a}${i.b ? ` / ${i.b}` : ''} from ${i.first}, ${i.samples} samples, up to ${i.worst} figures`);
    }
    console.log(`sanity: ${issues.length} issues`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
