/**
 * Borodino tracks and events generator (ruling R29: authored in code, not in the editor).
 *
 *   npm run gen:borodino            write public/battles/borodino/{tracks,events}.json
 *   npm run gen:borodino -- --check write nothing; exit 1 if the committed files differ or a sanity issue exists
 *
 * Generation fails (exit 1, nothing written) on any overlap / obstacle issue, or on formed troops standing in a wood
 * (centre inside a features.geojson wood polygon; open order and garrisons excepted) other than where a phase
 * allows it, sampled every minute.
 *
 * Losses: after the phases, losses.ts brings the day's totals to the sourced figures. At 19:00 the French have
 * lost about 30,000 killed, wounded and taken (Denniée's return 28,086; Mikaberidze 2007: 75,000-80,000 for both
 * armies) and the Russians about 45,000 (Mikaberidze 2007, from the Russian returns).
 *
 * Reads battle.json, oob.json and the baked terrain places/obstacles only. Deterministic: every run regenerates
 * all phases written so far from scratch, so the output depends only on this code and those inputs.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BattleEvent, Tracks } from '../../../src/data/schema';
import { flattenOob } from '../../../src/data/validate';
import { TrackSource } from '../../../src/sim/track';
import { sanityCheck, type SanityIssue } from '../lib/check';
import { loadWoods, woodCheck, type WoodAllowance, type WoodIssue } from '../lib/woods';
import { BATTLE_DIR, loadInputs, Borodino, type Inputs } from './common';
import { losses } from './losses';
import { phase1, PHASE1_ROLLUPS, PHASE1_WOODS } from './phase1';
import { phase2, PHASE2_ROLLUPS, phase2Woods } from './phase2';
import { phase3, PHASE3_ROLLUPS, phase3Woods } from './phase3';
import { phase4, PHASE4_ROLLUPS, phase4Woods } from './phase4';
import { phase5, PHASE5_ROLLUPS, phase5Woods } from './phase5';

/** Phase scripts in order, with the end of the time span each covers and the units each allows in a wood. */
export const PHASES: { name: string; end: string; run: (w: Borodino) => void; rollUps: string[]; woods: () => WoodAllowance[] }[] = [
  { name: 'phase 1', end: '08:00', run: phase1, rollUps: PHASE1_ROLLUPS, woods: () => PHASE1_WOODS },
  { name: 'phase 2', end: '11:00', run: phase2, rollUps: PHASE2_ROLLUPS, woods: phase2Woods },
  { name: 'phase 3', end: '14:00', run: phase3, rollUps: PHASE3_ROLLUPS, woods: phase3Woods },
  { name: 'phase 4', end: '16:00', run: phase4, rollUps: PHASE4_ROLLUPS, woods: phase4Woods },
  { name: 'phase 5', end: '19:00', run: phase5, rollUps: PHASE5_ROLLUPS, woods: phase5Woods },
];

export function generate(inp: Inputs = loadInputs()): { tracks: Tracks; events: BattleEvent[]; w: Borodino } {
  const w = new Borodino(inp);
  for (const p of PHASES) p.run(w);
  losses(w);
  w.b.fillGaps();
  for (const p of PHASES) for (const id of p.rollUps) w.b.rollUp(id);
  return { ...w.b.build(), w };
}

const toJsonText = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

/** Sanity-check sampling step (battle-minutes): every minute, so short pass-throughs are caught. */
export const CHECK_STEP_MIN = 1;

/** Overlap / obstacle issues over the phases written so far (empty when clean). */
export function checkGenerated(inp: Inputs, out: ReturnType<typeof generate>): SanityIssue[] {
  const end = out.w.b.minutes(PHASES[PHASES.length - 1]!.end);
  return sanityCheck({ meta: inp.meta, oob: inp.oob, tracks: out.tracks, events: out.events }, inp.obstacles, 0, end, CHECK_STEP_MIN);
}

/** Formed troops in a wood over the phases written so far, other than where a phase allows it (empty when clean). */
export function checkWoods(inp: Inputs, out: ReturnType<typeof generate>): WoodIssue[] {
  const { b } = out.w;
  const end = b.minutes(PHASES[PHASES.length - 1]!.end);
  const allow = PHASES.flatMap((p) => p.woods()).map((a) => ({ ...a, m: b.minutes(a.until) }));
  const allowed = (id: string, m: number) => allow.some((a) => m <= a.m && (typeof a.match === 'string' ? a.match === id : a.match.test(id)));
  const woods = loadWoods(inp.meta, join(BATTLE_DIR, 'features.geojson'));
  return woodCheck({ meta: inp.meta, oob: inp.oob, tracks: out.tracks, events: out.events }, woods, 0, end, CHECK_STEP_MIN, allowed);
}

function main(): void {
  const checkOnly = process.argv.includes('--check');
  const inp = loadInputs();
  const out = generate(inp);
  const { tracks, events, w } = out;
  const kfs = Object.values(tracks).reduce((a, l) => a + l.length, 0);
  console.log(`borodino: ${Object.keys(tracks).length} tracks, ${kfs} keyframes, ${events.length} events (${PHASES.map((p) => p.name).join(', ')})`);

  // leaves never on the map in the phases written so far (expected: units not yet arrived)
  const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks, events });
  const end = w.b.minutes(PHASES[PHASES.length - 1]!.end);
  const seen = new Set<string>();
  for (let m = 0; m <= end; m += 30) for (const id of src.at(m).keys()) seen.add(id);
  const off = [...flattenOob(inp.oob)].filter(([id, e]) => !e.node.children?.length && !seen.has(id)).map(([id]) => id);
  console.log(`not on the map yet: ${off.length} leaves${off.length ? ` (${off.join(', ')})` : ''}`);

  let failed = false;
  const issues = checkGenerated(inp, out);
  for (const i of issues.sort((a, b) => a.kind.localeCompare(b.kind) || a.a.localeCompare(b.a))) {
    console.log(`${i.kind}: ${i.a}${i.b ? ` / ${i.b}` : ''} from ${i.first}, ${i.samples} samples, up to ${i.worst} figures`);
  }
  console.log(`sanity (every ${CHECK_STEP_MIN} min): ${issues.length} issues`);
  if (issues.length) failed = true;
  const inWood = checkWoods(inp, out);
  for (const i of inWood.sort((a, b) => a.a.localeCompare(b.a))) console.log(`in-wood: ${i.a} (${i.wood}) from ${i.first}, ${i.samples} samples`);
  console.log(`woods (every ${CHECK_STEP_MIN} min): ${inWood.length} units in a wood`);
  if (inWood.length) failed = true;

  const files: [string, string][] = [['tracks.json', toJsonText(tracks)], ['events.json', toJsonText(events)]];
  if (checkOnly) {
    // compare with the committed files; never write
    for (const [name, text] of files) {
      const path = join(BATTLE_DIR, name);
      const disk = existsSync(path) ? readFileSync(path, 'utf8') : '';
      if (disk !== text) {
        console.error(`${name}: differs from the generator output (run npm run gen:borodino)`);
        failed = true;
      } else console.log(`${name}: up to date`);
    }
  } else if (!failed) {
    for (const [name, text] of files) writeFileSync(join(BATTLE_DIR, name), text);
    console.log('wrote tracks.json, events.json');
  } else console.error('not written: fix the sanity issues above');
  if (failed) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
