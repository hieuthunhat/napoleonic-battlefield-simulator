/**
 * Waterloo tracks and events generator (ruling R29: authored in code, not in the editor).
 *
 *   npm run gen:waterloo            write public/battles/waterloo/{tracks,events}.json
 *   npm run gen:waterloo -- --check write nothing; exit 1 if the committed files differ or a sanity issue exists
 *
 * Generation fails (exit 1, nothing written) on any overlap / obstacle issue, sampled every minute.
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
import { CAVALRY_STEP_MIN, sanityCheck, type SanityIssue, type SharedMeleeExemption } from '../lib/check';
import { BATTLE_DIR, loadInputs, Waterloo, type Inputs } from './common';
import { phase1, PHASE1_ROLLUPS } from './phase1';
import { phase2 } from './phase2';
import { phase3 } from './phase3';
import { phase4 } from './phase4';
import { phase5 } from './phase5';
import { allLosses } from './losses';

/** Phase scripts in order, with the end of the time span each covers. */
export const PHASES = [
  { name: 'phase 1', end: '13:30', run: phase1, rollUps: PHASE1_ROLLUPS },
  { name: 'phase 2', end: '15:00', run: phase2, rollUps: [] as string[] },
  { name: 'phase 3', end: '18:00', run: phase3, rollUps: [] as string[] },
  { name: 'phase 4', end: '19:30', run: phase4, rollUps: [] as string[] },
  { name: 'phase 5', end: '21:30', run: phase5, rollUps: [] as string[] },
];

export function generate(inp: Inputs = loadInputs()): { tracks: Tracks; events: BattleEvent[]; w: Waterloo } {
  const w = new Waterloo(inp);
  for (const p of PHASES) p.run(w);
  allLosses(w);
  w.b.fillGaps();
  for (const p of PHASES) for (const id of p.rollUps) w.b.rollUp(id);
  return { ...w.b.build(), w };
}

const toJsonText = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

/**
 * Sanity-check sampling step (battle-minutes): every minute, so short pass-throughs are caught, and every
 * CAVALRY_STEP_MIN over any minute in which cavalry is moving or fighting (sub-minute surges into a box).
 */
export const CHECK_STEP_MIN = 1;

/** Overlap / obstacle issues over the phases written so far (empty when clean). */
export function checkGenerated(inp: Inputs, out: ReturnType<typeof generate>, exempted?: SharedMeleeExemption[], routedExempt?: Set<string>): SanityIssue[] {
  const end = out.w.b.minutes(PHASES[PHASES.length - 1]!.end);
  return sanityCheck({ meta: inp.meta, oob: inp.oob, tracks: out.tracks, events: out.events }, inp.obstacles, 0, end, CHECK_STEP_MIN, { exempted, routedExempt });
}

function main(): void {
  const checkOnly = process.argv.includes('--check');
  const verbose = process.argv.includes('--verbose');
  const inp = loadInputs();
  const out = generate(inp);
  const { tracks, events, w } = out;
  const kfs = Object.values(tracks).reduce((a, l) => a + l.length, 0);
  console.log(`waterloo: ${Object.keys(tracks).length} tracks, ${kfs} keyframes, ${events.length} events (${PHASES.map((p) => p.name).join(', ')})`);

  // leaves never on the map in the phases written so far (expected: units not yet arrived)
  const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks, events });
  const end = w.b.minutes(PHASES[PHASES.length - 1]!.end);
  const seen = new Set<string>();
  for (let m = 0; m <= end; m += 30) for (const id of src.at(m).keys()) seen.add(id);
  const off = [...flattenOob(inp.oob)].filter(([id, e]) => !e.node.children?.length && !seen.has(id)).map(([id]) => id);
  console.log(`not on the map yet: ${off.length} leaves${off.length ? ` (${off.join(', ')})` : ''}`);

  let failed = false;
  const exempted: SharedMeleeExemption[] = [];
  const routedExempt = new Set<string>();
  const issues = checkGenerated(inp, out, exempted, routedExempt);
  if (verbose) {
    for (const e of exempted) console.log(`shared-melee exempt: ${e.a} / ${e.b} (both on ${e.enemy}) from ${e.first}, ${e.samples} samples`);
    for (const k of [...routedExempt].sort()) console.log(`routed-flight exempt: ${k.replace('|', ' / ')}`);
  }
  for (const i of issues.sort((a, b) => a.kind.localeCompare(b.kind) || a.a.localeCompare(b.a))) {
    console.log(`${i.kind}: ${i.a}${i.b ? ` / ${i.b}` : ''} from ${i.first}, ${i.samples} samples, up to ${i.worst} figures`);
  }
  console.log(`sanity (every ${CHECK_STEP_MIN} min, ${CAVALRY_STEP_MIN} min with cavalry active): ${issues.length} issues, ${exempted.length} shared-melee exemptions, ${routedExempt.size} routed-flight pairs${verbose ? '' : ' (--verbose lists them)'}`);
  if (issues.length) failed = true;

  const files: [string, string][] = [['tracks.json', toJsonText(tracks)], ['events.json', toJsonText(events)]];
  if (checkOnly) {
    // compare with the committed files; never write
    for (const [name, text] of files) {
      const path = join(BATTLE_DIR, name);
      const disk = existsSync(path) ? readFileSync(path, 'utf8') : '';
      if (disk !== text) {
        console.error(`${name}: differs from the generator output (run npm run gen:waterloo)`);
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
