/** Pure keyframe-editing helpers for the editor (no DOM). Tracks are never mutated in place. */
import { parseLocalIso } from '../data/isoTime';
import { BattleDataSchema, type BattleData, type BattleMeta, type Keyframe, type OobNode, type Tracks } from '../data/schema';
import { validateBattle, type ValidationIssue } from '../data/validate';
import type { UnitSnapshot } from '../sim/snapshot';

const MIN = 60_000;
/** An upsert within this many minutes of an existing keyframe replaces it. */
export const REPLACE_WINDOW_MIN = 0.5;

type Vec = [number, number];

/** Index of the keyframe within ±REPLACE_WINDOW_MIN of `t`, or -1. */
export function keyframeIndexAt(kfs: readonly Keyframe[] | undefined, t: string): number {
  if (!kfs) return -1;
  const ms = parseLocalIso(t);
  let best = -1, bestD = Infinity;
  kfs.forEach((k, i) => {
    const d = Math.abs(parseLocalIso(k.t) - ms);
    if (d <= REPLACE_WINDOW_MIN * MIN && d < bestD) { best = i; bestD = d; }
  });
  return best;
}

/** Insert `kf` keeping the track sorted by t; replaces a keyframe within ±0.5 min. */
export function upsertKeyframe(tracks: Tracks, unitId: string, kf: Keyframe): Tracks {
  const kfs = [...(tracks[unitId] ?? [])];
  const at = keyframeIndexAt(kfs, kf.t);
  if (at >= 0) kfs.splice(at, 1);
  const ms = parseLocalIso(kf.t);
  let i = kfs.length;
  while (i > 0 && parseLocalIso(kfs[i - 1]!.t) > ms) i--;
  kfs.splice(i, 0, kf);
  return { ...tracks, [unitId]: kfs };
}

/** Remove the keyframe at exactly `t`; a unit left with no keyframes loses its key. */
export function deleteKeyframe(tracks: Tracks, unitId: string, t: string): Tracks {
  const kfs = tracks[unitId];
  if (!kfs) return tracks;
  const ms = parseLocalIso(t);
  const i = kfs.findIndex((k) => parseLocalIso(k.t) === ms);
  if (i < 0) return tracks;
  const rest = kfs.filter((_, j) => j !== i);
  const out = { ...tracks };
  if (rest.length) out[unitId] = rest;
  else delete out[unitId];
  return out;
}

/**
 * Copy the last keyframe before `t` (outside the replace window) to `t`, without its path (waypoints)
 * or note. A keyframe already at `t` keeps its own time, waypoints (the path leading to it) and note;
 * everything else is copied over it. Unchanged if there is no previous keyframe.
 */
export function copyForward(tracks: Tracks, unitId: string, t: string): Tracks {
  const kfs = tracks[unitId];
  if (!kfs) return tracks;
  const ms = parseLocalIso(t);
  const prev = [...kfs].reverse().find((k) => parseLocalIso(k.t) < ms - REPLACE_WINDOW_MIN * MIN);
  if (!prev) return tracks;
  const here = kfs[keyframeIndexAt(kfs, t)];
  const { waypoints: _w, note: _n, ...rest } = prev;
  const kf: Keyframe = { ...rest, t: here?.t ?? t, pos: [prev.pos[0], prev.pos[1]] };
  if (here?.waypoints) kf.waypoints = here.waypoints;
  if (here?.note) kf.note = here.note;
  return upsertKeyframe(tracks, unitId, kf);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Battle-minutes since meta.start → ISO local time ("1815-06-18T12:15", seconds only when non-zero). */
export function isoAtMinutes(meta: BattleMeta, m: number): string {
  const d = new Date(parseLocalIso(meta.start) + Math.round(m * 60) * 1000);
  const base = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  return d.getUTCSeconds() ? `${base}:${pad(d.getUTCSeconds())}` : base;
}

/** Degrees in [0, 360). */
export const normDeg = (d: number): number => ((Math.round(d) % 360) + 360) % 360;
const r1 = (v: number): number => Math.round(v * 10) / 10;

/** A keyframe at `t` with the values the unit shows at that moment (own or inherited track). */
export function keyframeFromSnapshot(s: UnitSnapshot, t: string): Keyframe {
  const kf: Keyframe = {
    t,
    pos: [r1(s.pos[0]), r1(s.pos[1])],
    facing: normDeg((s.facing * 180) / Math.PI),
    formation: s.formation,
    state: s.state,
    men: Math.round(s.men),
    morale: Math.round(s.morale),
    confidence: s.confidence,
    sourceRefs: [...s.sourceRefs],
  };
  if (s.state === 'melee' && s.meleeWith.length) kf.meleeWith = [...s.meleeWith];
  return kf;
}

/** First keyframe for a unit not yet on the map: OOB strength, flagged estimated until sourced. */
export function defaultKeyframe(node: OobNode, meta: BattleMeta, t: string, pos: Vec): Keyframe {
  const src = node.sourceRefs[0] ?? meta.sources[0]?.id;
  return {
    t,
    pos: [r1(pos[0]), r1(pos[1])],
    facing: 0,
    formation: node.arm === 'artillery' ? 'battery' : 'column',
    state: 'holding',
    men: node.men,
    morale: 80,
    confidence: 'estimated',
    sourceRefs: src ? [src] : [],
  };
}

const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Index in `wps` at which inserting `p` lengthens the path from → waypoints → to the least. */
export function waypointInsertIndex(from: Vec, wps: readonly Vec[], to: Vec, p: Vec): number {
  const pts = [from, ...wps, to];
  let best = 0, bestCost = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const cost = dist(pts[i]!, p) + dist(p, pts[i + 1]!) - dist(pts[i]!, pts[i + 1]!);
    if (cost < bestCost) { bestCost = cost; best = i; }
  }
  return best;
}

/** Insert `p` into the path from → waypoints → to where it adds the least length. */
export function insertWaypoint(from: Vec, wps: readonly Vec[], to: Vec, p: Vec): Vec[] {
  const out = wps.map((w): Vec => [w[0], w[1]]);
  out.splice(waypointInsertIndex(from, wps, to, p), 0, p);
  return out;
}

export interface IssueTarget {
  unit?: string;
  /** keyframe index in the unit's track */
  index?: number;
  event?: number;
}

/** Where a validation issue path points: `tracks.<unit>[i]…`, `oob.<unit>…` or `events[i]…`. */
export function issueTarget(path: string): IssueTarget {
  const tr = /^tracks\.(.+?)(?:\[(\d+)\](?:\..*)?)?$/.exec(path);
  if (tr) return tr[2] !== undefined ? { unit: tr[1]!, index: Number(tr[2]) } : { unit: tr[1]! };
  const oob = /^oob\.([^.]+)/.exec(path);
  if (oob) return { unit: oob[1]! };
  const ev = /^events\[(\d+)\]/.exec(path);
  if (ev) return { event: Number(ev[1]) };
  return {};
}

/** Schema (zod) problems as validation issues; validateBattle assumes schema-valid data. */
export function schemaIssues(d: unknown): ValidationIssue[] {
  const r = BattleDataSchema.safeParse(d);
  if (r.success) return [];
  return r.error.issues.map((i) => ({
    level: 'error' as const,
    path: i.path.reduce<string>((acc, p) => (typeof p === 'number' ? `${acc}[${p}]` : acc ? `${acc}.${p}` : p), ''),
    message: i.message,
  }));
}

/**
 * All issues for the editor's list: schema issues first; the semantic checks (which assume schema-valid
 * data) only when there are none, and a crash in them becomes an issue so saving can always proceed.
 */
export function collectIssues(d: BattleData, semantic: (d: BattleData) => ValidationIssue[] = validateBattle): ValidationIssue[] {
  const schema = schemaIssues(d);
  if (schema.length) return schema;
  try {
    return semantic(d);
  } catch (e) {
    return [{ level: 'error', path: '', message: `validation failed: ${e instanceof Error ? e.message : String(e)}` }];
  }
}

/** The on-disk format: 2-space indent and a trailing newline. */
export const toJsonText = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

/**
 * Dirty flag that survives edits made while a save is in flight: `beginSave()` snapshots the edit
 * counter and `saved(token)` clears the flag only if no edit happened since.
 */
export class DirtyTracker {
  private edits = 0;
  private clean = 0;

  get dirty(): boolean {
    return this.edits !== this.clean;
  }

  mark(): void {
    this.edits++;
  }

  beginSave(): number {
    return this.edits;
  }

  saved(token: number): void {
    this.clean = token;
  }
}
