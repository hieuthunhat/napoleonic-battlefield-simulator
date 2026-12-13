import { parseLocalIso } from '../../../src/data/isoTime';
import {
  CONFIDENCES, type BattleData, type BattleEvent, type BattleMeta, type Confidence, type Formation, type Keyframe,
  type OobNode, type Tracks, type UnitState,
} from '../../../src/data/schema';
import { flattenOob, type FlatOobEntry } from '../../../src/data/validate';
import { TrackSource } from '../../../src/sim/track';
import { toMinutes } from '../../../src/sim/time';
import { bearing, type Vec } from './geo';

/** The lowest confidence: used for every inferred (gap-filled, held, backfilled-from-hold) keyframe. */
export const ESTIMATED: Confidence = CONFIDENCES[CONFIDENCES.length - 1]!;

const RAD = Math.PI / 180;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const DAY_RE = /^(?:\+(\d+)d\s+)?(\d{2}:\d{2}(?::\d{2})?)$/;

/**
 * A battle time accepted by every TrackBuilder method: `"HH:MM"` on the first day, `"+Nd HH:MM"` N days later,
 * or a full ISO local time `"YYYY-MM-DDTHH:MM"`.
 */
export type Time = string;
const MAX_GAP_MIN = 30;

/**
 * Authoring input. Omitted fields carry over from the unit's previous keyframe, except `waypoints`, `meleeWith`,
 * `note` and `confidence`: confidence never carries over; it defaults to 'reconstructed' in `kf` and to
 * ESTIMATED in `hold`/`holdAll`/`fillGaps` and the en-route legs of `march`.
 */
export interface KfIn {
  pos?: Vec;
  facing?: number;
  formation?: Formation;
  state?: UnitState;
  men?: number;
  morale?: number;
  waypoints?: Vec[];
  meleeWith?: string[];
  note?: string;
  confidence?: Confidence;
  src?: string[];
}

interface Entry {
  m: number;
  kf: Keyframe;
}

const round1 = (v: number): number => Math.round(v * 10) / 10;
const normDeg = (d: number): number => round1(((d % 360) + 360) % 360);

function lerpDeg(a: number, b: number, f: number): number {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return normDeg(a + d * f);
}

/** Canonical key order (schema order) so output is stable and diff-friendly. */
function canonical(kf: Keyframe): Keyframe {
  const o: Keyframe = {
    t: kf.t,
    pos: [round1(kf.pos[0]), round1(kf.pos[1])],
    facing: normDeg(kf.facing),
    formation: kf.formation,
    state: kf.state,
    men: Math.round(kf.men),
    morale: Math.round(kf.morale),
    confidence: kf.confidence,
    sourceRefs: [...kf.sourceRefs],
  };
  const out: Record<string, unknown> = {};
  for (const k of ['t', 'pos', 'facing', 'formation', 'state', 'men', 'morale'] as const) out[k] = o[k];
  if (kf.waypoints?.length) out.waypoints = kf.waypoints.map((p) => [round1(p[0]), round1(p[1])]);
  if (kf.meleeWith?.length) out.meleeWith = [...kf.meleeWith];
  if (kf.note) out.note = kf.note;
  out.confidence = o.confidence;
  out.sourceRefs = o.sourceRefs;
  return out as Keyframe;
}

/**
 * Split the path a -> (b.waypoints) -> b at fraction f of its arc length.
 * Returns the point and the waypoints before/after it (the same rule track.ts uses to interpolate).
 */
export function splitPath(a: Vec, b: Vec, waypoints: Vec[] | undefined, f: number): { p: Vec; before: Vec[]; after: Vec[] } {
  const pts: Vec[] = [a, ...(waypoints ?? []), b];
  const cum = [0];
  for (let j = 1; j < pts.length; j++) cum.push(cum[j - 1]! + Math.hypot(pts[j]![0] - pts[j - 1]![0], pts[j]![1] - pts[j - 1]![1]));
  const total = cum[cum.length - 1]!;
  if (total === 0) return { p: [a[0], a[1]], before: [], after: [...(waypoints ?? [])] };
  const target = total * f;
  let j = 1;
  while (j < cum.length - 1 && cum[j]! < target) j++;
  const seg = cum[j]! - cum[j - 1]!;
  const u = seg > 0 ? (target - cum[j - 1]!) / seg : 0;
  const p0 = pts[j - 1]!;
  const p1 = pts[j]!;
  const p: Vec = [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u];
  // interior waypoints are pts[1..len-2]; those with index < j lie before p
  const wps = waypoints ?? [];
  return { p, before: wps.slice(0, j - 1), after: wps.slice(j - 1) };
}

/** Keyframe tracks and events for one battle, authored in code. Deterministic: same calls, same output. */
export class TrackBuilder {
  readonly nodes: Map<string, FlatOobEntry>;
  private tracks = new Map<string, Entry[]>();
  private evs: { m: number; i: number; ev: BattleEvent }[] = [];
  private readonly day: string;

  constructor(
    readonly meta: BattleMeta,
    readonly oob: OobNode[],
  ) {
    this.nodes = flattenOob(oob);
    this.day = meta.start.slice(0, 10);
  }

  /**
   * A battle time (`Time`) as an ISO local time. Accepted forms:
   * - `"13:05"` (or `"13:05:30"`): on the battle's first day (the date of `meta.start`);
   * - `"+1d 06:00"`: that clock time N days after the first day (multi-day battles);
   * - `"1813-10-18T06:00"`: a full ISO local time, used as is.
   */
  iso(time: Time): string {
    if (ISO_RE.test(time)) return time;
    const m = DAY_RE.exec(time);
    if (!m) throw new Error(`bad time '${time}': use HH:MM, +Nd HH:MM or YYYY-MM-DDTHH:MM`);
    const days = m[1] ? Number(m[1]) : 0;
    if (!days) return `${this.day}T${m[2]}`;
    const d = new Date(`${this.day}T00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return `${d.toISOString().slice(0, 10)}T${m[2]}`;
  }

  /** Battle-minutes (from `meta.start`) of a `Time`. */
  minutes(time: Time): number {
    return toMinutes(this.meta, this.iso(time));
  }

  node(id: string): OobNode {
    const e = this.nodes.get(id);
    if (!e) throw new Error(`unknown OOB id '${id}'`);
    return e.node;
  }

  has(id: string): boolean {
    return (this.tracks.get(id)?.length ?? 0) > 0;
  }

  trackedIds(): string[] {
    return [...this.tracks.keys()].filter((id) => this.has(id));
  }

  keyframes(id: string): readonly Keyframe[] {
    return (this.tracks.get(id) ?? []).map((e) => e.kf);
  }

  /** Latest keyframe at or before `hhmm` (or the latest overall). */
  last(id: string, hhmm?: Time): Keyframe | undefined {
    const list = this.tracks.get(id) ?? [];
    const m = hhmm === undefined ? Infinity : this.minutes(hhmm);
    let found: Keyframe | undefined;
    for (const e of list) if (e.m <= m) found = e.kf;
    return found;
  }

  /** Add a keyframe. Fields left out carry over from the previous keyframe of the unit (see KfIn). */
  kf(id: string, hhmm: Time, k: KfIn): this {
    const node = this.node(id);
    const t = this.iso(hhmm);
    const m = toMinutes(this.meta, t);
    const list = this.tracks.get(id) ?? [];
    if (list.some((e) => e.m === m)) throw new Error(`${id}: duplicate keyframe at ${hhmm}`);
    const prev = [...list].reverse().find((e) => e.m < m)?.kf;
    const need = <T>(v: T | undefined, name: string): T => {
      if (v === undefined) throw new Error(`${id} @${hhmm}: '${name}' required on the first keyframe`);
      return v;
    };
    const state: UnitState = k.state ?? (k.meleeWith?.length ? 'melee' : need(prev?.state, 'state'));
    const kf: Keyframe = {
      t,
      pos: k.pos ? [k.pos[0], k.pos[1]] : need(prev?.pos, 'pos'),
      facing: k.facing ?? need(prev?.facing, 'facing'),
      formation: k.formation ?? need(prev?.formation, 'formation'),
      state,
      men: Math.round(k.men ?? prev?.men ?? node.men),
      morale: k.morale ?? prev?.morale ?? 80,
      confidence: k.confidence ?? 'reconstructed',
      sourceRefs: [...need(k.src ?? prev?.sourceRefs, 'src')],
    };
    if (k.waypoints?.length) kf.waypoints = k.waypoints.map((p) => [p[0], p[1]] as Vec);
    if (k.meleeWith?.length) {
      if (state !== 'melee') throw new Error(`${id} @${hhmm}: meleeWith needs state 'melee'`);
      for (const o of k.meleeWith) this.node(o);
      kf.meleeWith = [...k.meleeWith];
    }
    if (k.note) kf.note = k.note;
    list.push({ m, kf });
    list.sort((a, b) => a.m - b.m);
    this.tracks.set(id, list);
    return this;
  }

  /** Stay put (position from the previous keyframe); other fields may change. */
  hold(id: string, hhmm: Time, k: KfIn = {}): this {
    return this.kf(id, hhmm, { confidence: ESTIMATED, ...k });
  }

  /** Every tracked unit whose last keyframe is before `hhmm` holds until then (estimated). */
  holdAll(hhmm: Time, filter: (id: string) => boolean = () => true): this {
    const m = this.minutes(hhmm);
    for (const id of this.trackedIds()) {
      const list = this.tracks.get(id)!;
      if (!filter(id) || list[list.length - 1]!.m >= m) continue;
      this.hold(id, hhmm, { confidence: ESTIMATED });
    }
    return this;
  }

  /**
   * Move from the unit's current position along `path` (the last point is the destination), leaving at `start`
   * and arriving at `end`. One keyframe per path vertex at times proportional to distance (rounded to the minute;
   * a vertex that would share a minute becomes a waypoint). The en-route keyframes are ESTIMATED; the arrival
   * defaults to 'reconstructed'. At `end` the unit takes `arrive` (facing, formation, state...).
   *
   * Facing on the march: infantry and cavalry face the way they go. Artillery is a workaround: the renderer has
   * no limbered/column-of-route formation, so a marching battery keeps formation 'battery' and is given
   * facing = direction of travel + 90 deg, which lays its gun line along the road (guns spaced along the route,
   * crews beside it) instead of sweeping a 20 m-per-gun front across the fields. It turns to travel facing one
   * minute after `start` and to the arrival facing at `end` (the en-route legs end one minute before `end`).
   */
  march(id: string, start: Time, end: Time, path: Vec[], arrive: KfIn & { facing: number; state: UnitState }, move: KfIn = {}): this {
    const prev = this.last(id, start);
    if (!prev) throw new Error(`march: '${id}' has no keyframe before ${start}`);
    const arty = this.node(id).arm === 'artillery';
    const m0 = this.minutes(start);
    const m1 = this.minutes(end);
    const pts: Vec[] = [prev.pos as Vec, ...path];
    const legDir = (i: number) => bearing(pts[i]!, pts[i + 1]!);
    const travel = (i: number) => (arty ? (legDir(i) + 90) % 360 : legDir(i));
    const common: KfIn = { state: 'marching', confidence: ESTIMATED, ...move };
    if (toMinutes(this.meta, prev.t) < m0) this.kf(id, start, { ...common, facing: prev.facing });
    const t0 = m0 + 1;
    const t1 = m1 - 1;
    this.kfAt(id, t0, { ...common, facing: travel(0) });
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
    const total = cum[cum.length - 1]!;
    let lastM = t0;
    let pending: Vec[] = [];
    for (let i = 1; i < pts.length; i++) {
      const isLast = i === pts.length - 1;
      const tm = isLast ? t1 : Math.round(t0 + ((t1 - t0) * cum[i]!) / (total || 1));
      if (!isLast && (tm <= lastM || tm >= t1)) {
        pending.push(pts[i]!);
        continue;
      }
      this.kfAt(id, tm, { ...common, pos: pts[i], facing: isLast ? travel(i - 1) : travel(Math.min(i, pts.length - 2)), waypoints: pending });
      pending = [];
      lastM = tm;
    }
    this.kfAt(id, m1, { ...move, confidence: move.confidence ?? 'reconstructed', ...arrive });
    return this;
  }

  /** `kf` at a battle-minute instead of a clock string. */
  kfAt(id: string, m: number, k: KfIn): this {
    return this.kf(id, this.isoAt(m), k);
  }

  event(hhmm: Time, text: string, units: string[], confidence: Confidence, src: string[]): this {
    for (const u of units) this.node(u);
    if (!src.length) throw new Error(`event @${hhmm}: sourceRefs required`);
    const t = this.iso(hhmm);
    this.evs.push({ m: toMinutes(this.meta, t), i: this.evs.length, ev: { t, text, units: [...units], confidence, sourceRefs: [...src] } });
    return this;
  }

  /** BattleData snapshot of what has been authored so far. */
  data(): BattleData {
    const tracks: Tracks = {};
    for (const [id, list] of this.tracks) if (list.length) tracks[id] = list.map((e) => e.kf);
    return { meta: this.meta, oob: this.oob, tracks, events: this.evs.map((e) => e.ev) };
  }

  /**
   * Give an untracked child its own track up to `hhmm` by copying what it inherits from its nearest tracked
   * ancestor (at each of the ancestor's keyframe times and at `hhmm`). Call before authoring the child, so it
   * never vanishes: track.ts hides a tracked unit before its first keyframe.
   */
  detach(child: string, hhmm: Time): this {
    if (this.has(child)) throw new Error(`detach: '${child}' already has a track`);
    let anc = this.nodes.get(child)?.parentId ?? null;
    while (anc && !this.has(anc)) anc = this.nodes.get(anc)!.parentId;
    if (!anc) throw new Error(`detach: '${child}' has no tracked ancestor`);
    const end = this.minutes(hhmm);
    const times = [...new Set([...this.tracks.get(anc)!.map((e) => e.m).filter((m) => m < end), end])];
    const src = new TrackSource(this.data());
    const list: Entry[] = [];
    for (const m of times) {
      const s = src.at(m).get(child);
      if (!s) continue;
      const kf: Keyframe = {
        t: this.isoAt(m),
        pos: [s.pos[0], s.pos[1]],
        facing: s.facing / RAD,
        formation: s.formation,
        state: s.state,
        men: Math.round(s.men),
        morale: s.morale,
        confidence: s.confidence,
        sourceRefs: [...s.sourceRefs],
      };
      if (s.meleeWith.length && s.state === 'melee') kf.meleeWith = [...s.meleeWith];
      list.push({ m, kf });
    }
    if (!list.length) throw new Error(`detach: '${child}' has no inherited snapshot before ${hhmm}`);
    this.tracks.set(child, list);
    return this;
  }

  /** A battle-minute as an ISO local time (any TrackBuilder method accepts it as a `Time`). */
  isoAt(m: number): string {
    const ms = parseLocalIso(this.meta.start) + Math.round(m * 60) * 1000;
    const d = new Date(ms);
    const p = (n: number) => String(n).padStart(2, '0');
    const sec = d.getUTCSeconds();
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}${sec ? `:${p(sec)}` : ''}`;
  }

  private segmentOf(m: number): number {
    return this.meta.segments.findIndex((s) => m >= toMinutes(this.meta, s.start) && m <= toMinutes(this.meta, s.end));
  }

  /**
   * The keyframe track.ts would play at minute g between entries a and b (b's remaining waypoints `wps`): the path
   * split at the same arc length, facing/men/morale interpolated, a's state and formation, estimated. `after` is
   * the waypoints still ahead of it, for b.
   */
  private between(a: Entry, b: Entry, wps: Vec[] | undefined, g: number): { kf: Keyframe; after: Vec[] } {
    const f = (g - a.m) / (b.m - a.m);
    const sp = splitPath(a.kf.pos as Vec, b.kf.pos as Vec, wps, f);
    const fk = a.kf;
    const kf: Keyframe = {
      t: this.isoAt(g),
      pos: sp.p,
      facing: lerpDeg(fk.facing, b.kf.facing, f),
      formation: fk.formation,
      state: fk.state,
      men: Math.round(fk.men + (b.kf.men - fk.men) * f),
      morale: fk.morale + (b.kf.morale - fk.morale) * f,
      confidence: ESTIMATED,
      sourceRefs: [...fk.sourceRefs],
    };
    if (sp.before.length) kf.waypoints = sp.before;
    if (fk.state === 'melee' && fk.meleeWith?.length) kf.meleeWith = [...fk.meleeWith];
    return { kf, after: sp.after };
  }

  /**
   * Casualties: `lost` more men gone at `hhmm`. Inserts a keyframe there exactly where track.ts plays the unit (as
   * fillGaps does), with the men it has then less `lost`, and takes `lost` off every later keyframe too, so the
   * losses authored after it are kept and men never rises. `k` gives the note, confidence (default ESTIMATED)
   * and sources of the inserted keyframe. Throws if a keyframe already stands at `hhmm`, if the unit has none
   * before it, or if men would fall to zero.
   */
  lose(id: string, hhmm: Time, lost: number, k: { note?: string; confidence?: Confidence; src: string[] }): this {
    const m = this.minutes(hhmm);
    const list = this.tracks.get(id) ?? [];
    if (list.some((e) => e.m === m)) throw new Error(`${id}: lose at ${hhmm} falls on a keyframe`);
    const i = list.findIndex((e) => e.m > m);
    const a = list[(i < 0 ? list.length : i) - 1];
    if (!a) throw new Error(`${id}: lose at ${hhmm} before the first keyframe`);
    let kf: Keyframe;
    if (i < 0) kf = { ...a.kf, t: this.isoAt(m), pos: [...a.kf.pos] as Vec, waypoints: undefined, meleeWith: a.kf.state === 'melee' ? a.kf.meleeWith : undefined };
    else {
      const b = list[i]!;
      const r = this.between(a, b, b.kf.waypoints, m);
      kf = r.kf;
      const nb: Keyframe = { ...b.kf };
      if (r.after.length) nb.waypoints = r.after;
      else delete nb.waypoints;
      list[i] = { m: b.m, kf: nb };
    }
    if (!kf.waypoints) delete kf.waypoints;
    if (!kf.meleeWith) delete kf.meleeWith;
    delete kf.note;
    kf.men -= lost;
    kf.confidence = k.confidence ?? ESTIMATED;
    kf.sourceRefs = [...k.src];
    if (k.note) kf.note = k.note;
    for (const e of list) if (e.m > m) e.kf = { ...e.kf, men: e.kf.men - lost };
    if (kf.men <= 0 || list.some((e) => e.m > m && e.kf.men <= 0)) throw new Error(`${id}: lose ${lost} at ${hhmm} leaves no men`);
    list.push({ m, kf });
    list.sort((p, q) => p.m - q.m);
    return this;
  }

  /**
   * Insert estimated keyframes on the half-hour grid wherever two consecutive keyframes of a unit are more than
   * `maxGap` minutes apart (within one segment). The inserted keyframe lies exactly where track.ts would put
   * the unit at that time (path split at the same arc length), with the earlier keyframe's state and formation,
   * so playback is unchanged.
   */
  fillGaps(maxGap = MAX_GAP_MIN): this {
    for (const [id, list] of this.tracks) {
      const out: Entry[] = [];
      for (let i = 0; i < list.length; i++) {
        const b = list[i]!;
        const a = out[out.length - 1];
        if (a && b.m - a.m > maxGap && this.segmentOf(a.m) >= 0 && this.segmentOf(a.m) === this.segmentOf(b.m)) {
          const grid: number[] = [];
          for (let g = Math.floor(a.m / maxGap) * maxGap + maxGap; g < b.m; g += maxGap) if (g > a.m) grid.push(g);
          let from = a;
          let remaining = b.kf.waypoints ? [...b.kf.waypoints] : undefined;
          for (const g of grid) {
            const { kf, after } = this.between(from, b, remaining, g);
            const e = { m: g, kf };
            out.push(e);
            from = e;
            remaining = after;
          }
          const nb: Keyframe = { ...b.kf };
          if (remaining?.length) nb.waypoints = remaining;
          else delete nb.waypoints;
          out.push({ m: b.m, kf: nb });
        } else out.push(b);
      }
      this.tracks.set(id, out);
    }
    return this;
  }

  /**
   * Derive a parent's track from its children, all of which must be tracked: men-weighted centre, summed men,
   * the largest child's formation/state. Keyframes at every child keyframe time.
   *
   * The rolled-up position is a bookkeeping centroid for the unit card, the OOB tree and framing; it is not a
   * place where troops stand (only leaves are drawn). With detached children (e.g. a Nassau battalion in
   * Hougoumont and its brigade at Papelotte) it can lie in empty ground between them. Never use it as an anchor
   * for other units.
   */
  rollUp(parent: string): this {
    const kids = this.node(parent).children ?? [];
    if (!kids.length) throw new Error(`rollUp: '${parent}' has no children`);
    for (const k of kids) if (!this.has(k.id)) throw new Error(`rollUp: child '${k.id}' of '${parent}' is not tracked`);
    if (this.has(parent)) throw new Error(`rollUp: '${parent}' already has a track`);
    const start = Math.max(...kids.map((k) => this.tracks.get(k.id)![0]!.m));
    const times = [...new Set(kids.flatMap((k) => this.tracks.get(k.id)!.map((e) => e.m)))].filter((m) => m >= start).sort((a, b) => a - b);
    const src = new TrackSource(this.data());
    const list: Entry[] = [];
    for (const m of times) {
      const snaps = src.at(m);
      const ss = kids.map((k) => snaps.get(k.id)).filter((s) => s !== undefined);
      const men = ss.reduce((a, s) => a + s.men, 0);
      const w = (s: (typeof ss)[number]) => (men > 0 ? s.men / men : 1 / ss.length);
      const big = ss.reduce((a, s) => (s.men > a.men ? s : a));
      let fx = 0;
      let fy = 0;
      for (const s of ss) {
        fx += Math.sin(s.facing) * w(s);
        fy += Math.cos(s.facing) * w(s);
      }
      const conf = new Map<Confidence, number>();
      for (const s of ss) conf.set(s.confidence, (conf.get(s.confidence) ?? 0) + s.men);
      const confidence = [...conf].sort((a, b) => b[1] - a[1] || CONFIDENCES.indexOf(b[0]) - CONFIDENCES.indexOf(a[0]))[0]![0];
      list.push({
        m,
        kf: {
          t: this.isoAt(m),
          pos: [ss.reduce((a, s) => a + s.pos[0] * w(s), 0), ss.reduce((a, s) => a + s.pos[1] * w(s), 0)],
          facing: Math.atan2(fx, fy) / RAD,
          formation: big.formation,
          state: big.state === 'melee' ? 'engaged' : big.state,
          men: Math.round(men),
          morale: ss.reduce((a, s) => a + s.morale * w(s), 0),
          confidence,
          sourceRefs: [...new Set(ss.flatMap((s) => s.sourceRefs))].sort(),
        },
      });
    }
    this.tracks.set(parent, list);
    return this;
  }

  /** Final tracks (OOB pre-order, canonical key order) and time-sorted events. */
  build(): { tracks: Tracks; events: BattleEvent[] } {
    const tracks: Tracks = {};
    for (const id of this.nodes.keys()) {
      const list = this.tracks.get(id);
      if (list?.length) tracks[id] = list.map((e) => canonical(e.kf));
    }
    const events = [...this.evs].sort((a, b) => a.m - b.m || a.i - b.i).map((e) => e.ev);
    return { tracks, events };
  }
}
