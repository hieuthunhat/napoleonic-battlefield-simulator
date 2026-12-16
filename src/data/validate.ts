import type { BattleData, Keyframe, OobNode } from './schema';
import { parseLocalIso } from './isoTime';
import { UNIFORMS } from '../render/palette';
import { GENERALS } from '../render/generalArt';

export interface ValidationIssue {
  level: 'error' | 'warn';
  path: string;
  message: string;
}

export interface FlatOobEntry {
  node: OobNode;
  parentId: string | null;
  depth: number;
}

const MIN = 60_000;
const MELEE_TOLERANCE_MIN = 5;
const MAX_GAP_MIN = 30;
const CHILD_SUM_TOLERANCE = 1.1;

export function flattenOob(oob: OobNode[]): Map<string, FlatOobEntry> {
  const out = new Map<string, FlatOobEntry>();
  const walk = (nodes: OobNode[], parentId: string | null, depth: number) => {
    for (const node of nodes) {
      out.set(node.id, { node, parentId, depth });
      if (node.children) walk(node.children, node.id, depth + 1);
    }
  };
  walk(oob, null, 0);
  return out;
}

/** Brigade level: no children, or every child is a leaf (battalion). */
function isBrigadeLevel(node: OobNode): boolean {
  return !node.children?.length || node.children.every((c) => !c.children?.length);
}

type Issues = ValidationIssue[];
const err = (issues: Issues, path: string, message: string) => issues.push({ level: 'error', path, message });
const warn = (issues: Issues, path: string, message: string) => issues.push({ level: 'warn', path, message });

function segmentIndex(d: BattleData, ms: number): number {
  return d.meta.segments.findIndex((s) => ms >= parseLocalIso(s.start) && ms <= parseLocalIso(s.end));
}

function checkDuplicateIds(oob: OobNode[], issues: Issues): void {
  const seen = new Set<string>();
  const walk = (nodes: OobNode[]) => {
    for (const n of nodes) {
      if (seen.has(n.id)) err(issues, `oob.${n.id}`, `duplicate OOB id '${n.id}'`);
      seen.add(n.id);
      if (n.children) walk(n.children);
    }
  };
  walk(oob);
}

function checkOob(d: BattleData, issues: Issues): void {
  checkDuplicateIds(d.oob, issues);
  for (const [id, { node }] of flattenOob(d.oob)) {
    const sum = (node.children ?? []).reduce((a, c) => a + c.men, 0);
    if (node.children?.length && sum > node.men * CHILD_SUM_TOLERANCE) {
      warn(issues, `oob.${id}.men`, `children's men (${sum}) exceed parent men (${node.men}) by more than 10%`);
    }
    node.sourceRefs.forEach((r, i) => checkRef(d, issues, `oob.${id}.sourceRefs[${i}]`, r));
    if (!Object.hasOwn(UNIFORMS, node.uniform)) {
      err(issues, `oob.${id}.uniform`, `'${id}' has unknown uniform '${node.uniform}' (not a UNIFORMS key; it would render grey)`);
    }
  }
}

function checkRef(d: BattleData, issues: Issues, path: string, ref: string): void {
  if (!d.meta.sources.some((s) => s.id === ref)) err(issues, path, `sourceRef '${ref}' not in meta.sources`);
}

function checkMelee(d: BattleData, issues: Issues, unit: string, kf: Keyframe, path: string, oob: Map<string, FlatOobEntry>) {
  for (const other of kf.meleeWith ?? []) {
    if (!oob.has(other)) {
      err(issues, `${path}.meleeWith`, `meleeWith id '${other}' not in OOB`);
      continue;
    }
    const t = parseLocalIso(kf.t);
    const reciprocal = (d.tracks[other] ?? []).some(
      (o) =>
        o.state === 'melee' &&
        o.meleeWith?.includes(unit) &&
        Math.abs(parseLocalIso(o.t) - t) <= MELEE_TOLERANCE_MIN * MIN,
    );
    if (!reciprocal) {
      err(issues, `${path}.meleeWith`, `'${other}' is not in melee with '${unit}' within ±${MELEE_TOLERANCE_MIN} min`);
    }
  }
}

function checkGaps(d: BattleData, issues: Issues, unit: string, kfs: Keyframe[]) {
  for (let i = 1; i < kfs.length; i++) {
    const a = parseLocalIso(kfs[i - 1].t);
    const b = parseLocalIso(kfs[i].t);
    const seg = segmentIndex(d, a);
    if (seg < 0 || seg !== segmentIndex(d, b)) continue;
    const gap = (b - a) / MIN;
    if (gap > MAX_GAP_MIN) warn(issues, `tracks.${unit}[${i}].t`, `gap of ${gap} min since previous keyframe exceeds ${MAX_GAP_MIN}`);
  }
}

function checkTrack(d: BattleData, issues: Issues, unit: string, kfs: Keyframe[], oob: Map<string, FlatOobEntry>) {
  const entry = oob.get(unit);
  if (!entry) {
    err(issues, `tracks.${unit}`, `tracks key '${unit}' not in OOB`);
    return;
  }
  let sorted = true;
  kfs.forEach((kf, i) => {
    const path = `tracks.${unit}[${i}]`;
    const ms = parseLocalIso(kf.t);
    if (i > 0 && ms < parseLocalIso(kfs[i - 1].t)) sorted = false;
    if (segmentIndex(d, ms) < 0) err(issues, `${path}.t`, `keyframe t ${kf.t} is outside every segment`);
    const [x, y] = kf.pos;
    if (x < 0 || y < 0 || x > d.meta.extent.widthM || y > d.meta.extent.heightM) {
      warn(issues, `${path}.pos`, `pos [${x}, ${y}] is outside the map (${d.meta.extent.widthM} x ${d.meta.extent.heightM} m)`);
    }
    if (kf.men > entry.node.men) warn(issues, `${path}.men`, `keyframe men ${kf.men} > OOB men ${entry.node.men}`);
    kf.sourceRefs.forEach((r, j) => checkRef(d, issues, `${path}.sourceRefs[${j}]`, r));
    checkMelee(d, issues, unit, kf, path, oob);
  });
  if (!sorted) err(issues, `tracks.${unit}`, 'keyframes not sorted by t');
  else if (isBrigadeLevel(entry.node)) checkGaps(d, issues, unit, kfs);
}

/** Spec §7: event times lie inside the battle span, event unit ids resolve, sources exist. */
function checkEvents(d: BattleData, issues: Issues, oob: Map<string, FlatOobEntry>): void {
  const start = parseLocalIso(d.meta.start);
  const end = parseLocalIso(d.meta.end);
  d.events.forEach((e, i) => {
    const path = `events[${i}]`;
    const ms = parseLocalIso(e.t);
    if (!(ms >= start && ms <= end)) err(issues, `${path}.t`, `event t ${e.t} is outside the battle span ${d.meta.start}–${d.meta.end}`);
    e.units.forEach((u, j) => {
      if (!oob.has(u)) err(issues, `${path}.units[${j}]`, `event unit '${u}' not in OOB`);
    });
    e.sourceRefs.forEach((r, j) => checkRef(d, issues, `${path}.sourceRefs[${j}]`, r));
  });
}

function checkHq(d: BattleData, issues: Issues, oob: Map<string, FlatOobEntry>): void {
  const sides = new Set<string>(d.meta.belligerents.map((b) => b.id));
  for (const { node } of oob.values()) sides.add(node.side);
  const seen = new Set<string>();
  (d.hq ?? []).forEach((c, i) => {
    const path = `hq[${i}]`;
    if (seen.has(c.id)) err(issues, `${path}.id`, `duplicate commander id '${c.id}'`);
    seen.add(c.id);
    if (!Object.hasOwn(GENERALS, c.art)) err(issues, `${path}.art`, `commander '${c.id}' has unknown art '${c.art}' (not a GENERALS key)`);
    if (!sides.has(c.side)) err(issues, `${path}.side`, `commander '${c.id}' has unknown side '${c.side}'`);
    if (c.commands !== undefined && !oob.has(c.commands)) err(issues, `${path}.commands`, `commands id '${c.commands}' not in OOB`);
    if (c.fromCorps && c.commands === undefined) err(issues, `${path}.fromCorps`, `commander '${c.id}' has fromCorps but no commands`);
    c.keyframes.forEach((kf, j) => {
      const kp = `${path}.keyframes[${j}]`;
      if (j > 0 && parseLocalIso(kf.t) <= parseLocalIso(c.keyframes[j - 1].t)) {
        err(issues, `${kp}.t`, `keyframe times must be strictly increasing (${kf.t})`);
      }
      const [x, y] = kf.pos;
      if (x < 0 || y < 0 || x > d.meta.extent.widthM || y > d.meta.extent.heightM) {
        err(issues, `${kp}.pos`, `pos [${x}, ${y}] is outside the map (${d.meta.extent.widthM} x ${d.meta.extent.heightM} m)`);
      }
      kf.sourceRefs.forEach((r, k) => checkRef(d, issues, `${kp}.sourceRefs[${k}]`, r));
    });
  });
}

export function validateBattle(d: BattleData): ValidationIssue[] {
  const issues: Issues = [];
  const oob = flattenOob(d.oob);
  checkOob(d, issues);
  for (const [unit, kfs] of Object.entries(d.tracks)) checkTrack(d, issues, unit, kfs, oob);
  checkEvents(d, issues, oob);
  checkHq(d, issues, oob);
  return issues;
}
