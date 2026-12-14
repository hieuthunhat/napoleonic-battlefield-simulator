/**
 * Austerlitz tracks and events generator (ruling R29: authored in code, not in the editor).
 *
 *   npm run gen:austerlitz            write public/battles/austerlitz/{tracks,events}.json
 *   npm run gen:austerlitz -- --check write nothing; exit 1 if the committed files differ or a sanity issue exists
 *
 * Generation fails (exit 1, nothing written) on any sanity issue (overlap, obstacle, cavalry clearance, a position
 * beyond the map's edge), sampled every minute.
 *
 * Losses: after the phases, losses.ts brings the day's totals to the sourced figures. At 17:00 the French have
 * lost about 8,840 killed and wounded (Duffy, Goetz: 8,800-9,000), the Austrians about 5,900 (Duffy, Goetz), and
 * about 9,850 Russians have surrendered (Stutterheim: 6,000 at Sokolnitz, 4,000 at Augezd).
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
import { BATTLE_DIR, loadInputs, Austerlitz, type Inputs } from './common';
import { losses } from './losses';
import { phase1, PHASE1_ROLLUPS } from './phase1';
import { followBrigades, phase2 } from './phase2';
import { phase3 } from './phase3';
import { phase4 } from './phase4';

/** Phase scripts in order, with the end of the time span each covers. */
export const PHASES = [
  { name: 'phase 1', end: '09:00', run: phase1, rollUps: PHASE1_ROLLUPS },
  { name: 'phase 2', end: '11:00', run: phase2, rollUps: [] as string[] },
  { name: 'phase 3', end: '13:30', run: phase3, rollUps: [] as string[] },
  { name: 'phase 4', end: '17:00', run: phase4, rollUps: [] as string[] },
];

export function generate(inp: Inputs = loadInputs()): { tracks: Tracks; events: BattleEvent[]; w: Austerlitz } {
  const w = new Austerlitz(inp);
  for (const p of PHASES) p.run(w);
  losses(w);
  followBrigades(w);
  w.b.fillGaps();
  for (const p of PHASES) for (const id of p.rollUps) w.b.rollUp(id);
  const out = w.b.build();
  markDocumented(out.tracks, out.events);
  return { ...out, w };
}

/**
 * A 'documented' event and an authored keyframe of a unit it names at the same moment describe one thing: the
 * keyframe is marked 'documented' too, so the unit card agrees with the event (e.g. the I/4e Ligne losing its
 * eagle at 13:02, the surrender at Sokolnitz at 15:15). Only 'reconstructed' keyframes are raised: an estimated
 * one (a pin at the event time, a hold) has an inferred position and stays estimated.
 */
export function markDocumented(tracks: Tracks, events: BattleEvent[]): void {
  for (const e of events) {
    if (e.confidence !== 'documented') continue;
    for (const u of e.units) {
      for (const k of tracks[u] ?? []) if (k.t === e.t && k.confidence === 'reconstructed') k.confidence = 'documented';
    }
  }
}

const toJsonText = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

/** Sanity-check sampling step (battle-minutes): every minute, so short pass-throughs are caught. */
export const CHECK_STEP_MIN = 1;

/** Overlap / obstacle issues over the phases written so far (empty when clean). */
export function checkGenerated(inp: Inputs, out: ReturnType<typeof generate>): SanityIssue[] {
  const end = out.w.b.minutes(PHASES[PHASES.length - 1]!.end);
  return sanityCheck({ meta: inp.meta, oob: inp.oob, tracks: out.tracks, events: out.events }, inp.obstacles, 0, end, CHECK_STEP_MIN);
}

function main(): void {
  const checkOnly = process.argv.includes('--check');
  const inp = loadInputs();
  const out = generate(inp);
  const { tracks, events, w } = out;
  const kfs = Object.values(tracks).reduce((a, l) => a + l.length, 0);
  console.log(`austerlitz: ${Object.keys(tracks).length} tracks, ${kfs} keyframes, ${events.length} events (${PHASES.map((p) => p.name).join(', ')})`);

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

  const files: [string, string][] = [['tracks.json', toJsonText(tracks)], ['events.json', toJsonText(events)]];
  if (checkOnly) {
    // compare with the committed files; never write
    for (const [name, text] of files) {
      const path = join(BATTLE_DIR, name);
      const disk = existsSync(path) ? readFileSync(path, 'utf8') : '';
      if (disk !== text) {
        console.error(`${name}: differs from the generator output (run npm run gen:austerlitz)`);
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
