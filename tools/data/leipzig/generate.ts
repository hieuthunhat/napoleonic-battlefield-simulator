/**
 * Leipzig tracks and events generator (ruling R29: authored in code, not in the editor).
 *
 *   npm run gen:leipzig            write public/battles/leipzig/{tracks,events}.json
 *   npm run gen:leipzig -- --check write nothing; exit 1 if the committed files differ or a sanity issue exists
 *
 * Generation fails (exit 1, nothing written) on any overlap / obstacle / clearance issue, sampled every minute (every
 * 15 s for active cavalry), and from phase 2 on on any keyframe segment too fast
 * for its arm (MAX_RATE) or any melee partner that does not answer (meleePartnerIssues).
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
import { BATTLE_DIR, loadInputs, Leipzig, type Inputs } from './common';
import { phase1 } from './phase1';
import { phase2 } from './phase2';
import { phase3 } from './phase3';
import { phase4 } from './phase4';
import { phase5 } from './phase5';
import { phase6 } from './phase6';

/** Phase scripts in order, with the end of the time span each covers. */
export const PHASES = [
  { name: 'phase 1', end: '12:00', run: phase1 },
  { name: 'phase 2', end: '18:00', run: phase2 },
  { name: 'phase 3', end: '+1d 17:00', run: phase3 },
  { name: 'phase 4', end: '+2d 12:00', run: phase4 },
  { name: 'phase 5', end: '+2d 18:00', run: phase5 },
  { name: 'phase 6', end: '+3d 14:00', run: phase6 },
];

export function generate(inp: Inputs = loadInputs()): { tracks: Tracks; events: BattleEvent[]; w: Leipzig } {
  const w = new Leipzig(inp);
  for (const p of PHASES) p.run(w);
  w.b.fillGaps();
  // brigade-level parents get their tracks from their (all tracked) battalions, batteries and regiments
  for (const id of w.brigadeRollUps()) w.b.rollUp(id);
  return { ...w.b.build(), w };
}

const toJsonText = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

/** Sanity-check sampling step (battle-minutes): every minute, so short pass-throughs are caught. */
export const CHECK_STEP_MIN = 1;

/** Start (battle-minutes) of the span the motion checks below cover: phase 2 on (phase 1 predates them). */
const motionFrom = (out: ReturnType<typeof generate>): number => out.w.b.minutes(PHASES[0]!.end);

/**
 * Overlap / obstacle / clearance / out-of-bounds issues over the phases written so far (empty when clean): every
 * minute for every leaf, and every quarter-minute (sanityCheck's cavalry sub-step) for the cavalry leaves on the
 * move or fighting.
 */
export function checkGenerated(inp: Inputs, out: ReturnType<typeof generate>, fromM = 0, toM?: number): SanityIssue[] {
  const data = { meta: inp.meta, oob: inp.oob, tracks: out.tracks, events: out.events };
  const end = toM ?? out.w.b.minutes(PHASES[PHASES.length - 1]!.end);
  // only the segments are played: the nights between them (where units shift to the next day's positions) are
  // never drawn, so they are not sampled; an issue found in several segments is merged into one
  const merged = new Map<string, SanityIssue>();
  for (const [a, z] of segmentSpans(out)) {
    const lo = Math.max(fromM, a);
    const hi = Math.min(end, z);
    if (lo > hi) continue;
    for (const i of sanityCheck(data, inp.obstacles, lo, hi, CHECK_STEP_MIN)) {
      const key = `${i.kind}|${i.a}|${i.b ?? ''}`;
      const m = merged.get(key);
      if (m) {
        m.samples += i.samples;
        m.worst = Math.max(m.worst, i.worst);
      } else merged.set(key, { ...i });
    }
  }
  return [...merged.values()];
}

/** The battle's segments as [start, end] battle-minutes. */
export const segmentSpans = (out: ReturnType<typeof generate>): [number, number][] =>
  out.w.inp.meta.segments.map((s) => [out.w.b.minutes(s.start), out.w.b.minutes(s.end)]);

/** Fastest believable keyframe-to-keyframe rate (m/min) by arm; xmarch's bridge bursts are exempt. */
export const MAX_RATE = { infantry: 200, artillery: 200, cavalry: 450 } as const;

/** Keyframe segments (phase 2 on) faster than MAX_RATE for the leaf's arm, as readable lines. */
export function speedIssues(out: ReturnType<typeof generate>): string[] {
  const { b } = out.w;
  const from = motionFrom(out);
  const issues: string[] = [];
  for (const [id, list] of Object.entries(out.tracks)) {
    const node = b.node(id);
    if (node.children?.length) continue;
    const bursts = out.w.bursts.get(id) ?? [];
    for (let i = 1; i < list.length; i++) {
      const p = list[i - 1]!;
      const k = list[i]!;
      const m0 = b.minutes(p.t);
      const m1 = b.minutes(k.t);
      if (m0 < from) continue;
      if (bursts.some(([x, y]) => m0 >= x - 1 / 60 && m1 <= y + 1 / 60)) continue;
      const pts = [p.pos, ...(k.waypoints ?? []), k.pos];
      let d = 0;
      for (let j = 1; j < pts.length; j++) d += Math.hypot(pts[j]![0] - pts[j - 1]![0], pts[j]![1] - pts[j - 1]![1]);
      const v = d / (m1 - m0);
      if (v > MAX_RATE[node.arm]) issues.push(`${id} (${node.arm}): ${Math.round(d)} m from ${p.t.slice(11)} to ${k.t.slice(11)}, ${Math.round(v)} m/min`);
    }
  }
  return issues;
}

/**
 * Melee partners that do not match, sampled every quarter-minute from phase 2 on: a unit in melee whose partner is
 * not in melee with it, or stands more than 150 m off.
 */
export function meleePartnerIssues(inp: Inputs, out: ReturnType<typeof generate>, step = 0.25): string[] {
  const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: out.tracks, events: out.events });
  const end = out.w.b.minutes(PHASES[PHASES.length - 1]!.end);
  const seen = new Map<string, string>();
  const spans = segmentSpans(out);
  for (let m = motionFrom(out); m <= end + 1e-9; m += step) {
    // (nights are never played)
    if (!spans.some(([a, z]) => m >= a - 1e-9 && m <= z + 1e-9)) continue;
    const snaps = src.at(m);
    for (const s of snaps.values()) {
      if (s.state !== 'melee') continue;
      for (const o of s.meleeWith) {
        const os = snaps.get(o);
        const bad = !os ? 'not on the map' : os.state !== 'melee' || !os.meleeWith.includes(s.id) ? 'not in melee with it' : Math.hypot(os.pos[0] - s.pos[0], os.pos[1] - s.pos[1]) > 150 ? `${Math.round(Math.hypot(os.pos[0] - s.pos[0], os.pos[1] - s.pos[1]))} m off` : '';
        const key = `${s.id}|${o}`;
        if (bad && !seen.has(key)) seen.set(key, `${s.id} in melee with ${o} at ${out.w.isoAtMin(m)}: ${o} ${bad}`);
      }
    }
  }
  return [...seen.values()];
}

function main(): void {
  const checkOnly = process.argv.includes('--check');
  const inp = loadInputs();
  const out = generate(inp);
  const { tracks, events, w } = out;
  const kfs = Object.values(tracks).reduce((a, l) => a + l.length, 0);
  console.log(`leipzig: ${Object.keys(tracks).length} tracks, ${kfs} keyframes, ${events.length} events (${PHASES.map((p) => p.name).join(', ')})`);

  // leaves never on the map in the phases written so far (expected: units not yet arrived)
  const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks, events });
  const end = w.b.minutes(PHASES[PHASES.length - 1]!.end);
  const seen = new Set<string>();
  for (let m = 0; m <= end; m += 30) for (const id of src.at(m).keys()) seen.add(id);
  const off = [...flattenOob(inp.oob)].filter(([id, e]) => !e.node.children?.length && !seen.has(id)).map(([id]) => id);
  console.log(`not on the map yet: ${off.length} leaves`);

  let failed = false;
  const issues = checkGenerated(inp, out);
  for (const i of issues.sort((a, b) => a.kind.localeCompare(b.kind) || a.a.localeCompare(b.a))) {
    console.log(`${i.kind}: ${i.a}${i.b ? ` / ${i.b}` : ''} from ${i.first}, ${i.samples} samples, up to ${i.worst} figures`);
  }
  console.log(`sanity (every ${CHECK_STEP_MIN} min, every 15 s for active cavalry): ${issues.length} issues`);
  if (issues.length) failed = true;
  const fast = speedIssues(out);
  for (const f of fast) console.log(`too fast: ${f}`);
  console.log(`speed (phase 2 on, by arm): ${fast.length} issues`);
  const partners = meleePartnerIssues(inp, out);
  for (const p of partners) console.log(`melee: ${p}`);
  console.log(`melee partners (every 15 s, phase 2 on): ${partners.length} issues`);
  if (fast.length || partners.length) failed = true;

  const files: [string, string][] = [['tracks.json', toJsonText(tracks)], ['events.json', toJsonText(events)]];
  if (checkOnly) {
    // compare with the committed files; never write
    for (const [name, text] of files) {
      const path = join(BATTLE_DIR, name);
      const disk = existsSync(path) ? readFileSync(path, 'utf8') : '';
      if (disk !== text) {
        console.error(`${name}: differs from the generator output (run npm run gen:leipzig)`);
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
