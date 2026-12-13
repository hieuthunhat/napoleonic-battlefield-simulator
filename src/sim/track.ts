import type { BattleData, Keyframe } from '../data/schema';
import { flattenOob } from '../data/validate';
import { frontage } from './formation';
import type { SnapshotSource, UnitSnapshot } from './snapshot';
import { toMinutes } from './time';

const RAD = Math.PI / 180;
const SLOT_GAP = 1.2;

interface TimedKf {
  m: number;
  kf: Keyframe;
}

interface Track {
  /** the raw keyframe array this track was built from (its identity keys the build cache) */
  raw: Keyframe[];
  kfs: TimedKf[];
  /** path[i] = polyline from kfs[i-1].pos through waypoints to kfs[i].pos (index 0 unused) */
  path: [number, number][][];
  /** cum[i][j] = arc length up to path[i][j] */
  cum: number[][];
  stateSince: number[];
  note: (string | null)[];
}

function buildTrack(data: BattleData, raw: Keyframe[]): Track {
  const sorted = raw
    .map((kf, i) => ({ m: toMinutes(data.meta, kf.t), kf, i }))
    .sort((a, b) => a.m - b.m || a.i - b.i);
  // Equal t: the later one in the array wins.
  const kfs: TimedKf[] = [];
  for (const e of sorted) {
    const last = kfs[kfs.length - 1];
    if (last && last.m === e.m) kfs[kfs.length - 1] = { m: e.m, kf: e.kf };
    else kfs.push({ m: e.m, kf: e.kf });
  }
  const path: [number, number][][] = [[]];
  const cum: number[][] = [[]];
  const stateSince: number[] = [];
  const note: (string | null)[] = [];
  kfs.forEach((e, i) => {
    stateSince.push(i > 0 && kfs[i - 1]!.kf.state === e.kf.state ? stateSince[i - 1]! : e.m);
    note.push(e.kf.note ? e.kf.note : i > 0 ? note[i - 1]! : null);
    if (i === 0) return;
    const pts: [number, number][] = [kfs[i - 1]!.kf.pos, ...(e.kf.waypoints ?? []), e.kf.pos];
    const c = [0];
    for (let j = 1; j < pts.length; j++) {
      c.push(c[j - 1]! + Math.hypot(pts[j]![0] - pts[j - 1]![0], pts[j]![1] - pts[j - 1]![1]));
    }
    path.push(pts);
    cum.push(c);
  });
  return { raw, kfs, path, cum, stateSince, note };
}

/**
 * Built tracks by keyframe-array identity. The editor replaces only the edited unit's array on each change
 * (upsertKeyframe), so a rebuilt TrackSource reuses every other unit's track instead of rebuilding all.
 */
const built = new WeakMap<Keyframe[], { meta: BattleData['meta']; track: Track }>();

function cachedTrack(data: BattleData, raw: Keyframe[]): Track {
  const c = built.get(raw);
  if (c && c.meta === data.meta) return c.track;
  const track = buildTrack(data, raw);
  built.set(raw, { meta: data.meta, track });
  return track;
}

function shortestLerpDeg(a: number, b: number, f: number): number {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return a + d * f;
}

/**
 * Snapshots from keyframe tracks.
 *
 * Child inheritance: a unit without its own track whose parent has a snapshot derives one from it.
 * ALL children of a parent take a slot in OOB order (so tracked siblings keep their space reserved),
 * spread along the parent's front, 1.2 x the largest child frontage apart, centred on the parent.
 * No upward aggregation: a parent with no track stays absent.
 */
export class TrackSource implements SnapshotSource {
  private tracks = new Map<string, Track>();
  /** OOB ids in pre-order (parents before children), then track-only ids. */
  private order: string[] = [];
  private parent = new Map<string, string | null>();
  private nodes: ReturnType<typeof flattenOob>;
  private slot = new Map<string, { index: number; count: number }>();

  constructor(private data: BattleData) {
    this.nodes = flattenOob(data.oob);
    for (const [id, e] of this.nodes) {
      this.order.push(id);
      this.parent.set(id, e.parentId);
      const kids = e.node.children ?? [];
      kids.forEach((c, index) => this.slot.set(c.id, { index, count: kids.length }));
    }
    for (const [id, kfs] of Object.entries(data.tracks)) {
      if (kfs.length === 0) continue;
      this.tracks.set(id, cachedTrack(data, kfs));
      if (!this.nodes.has(id)) this.order.push(id);
    }
  }

  keyframes(unitId: string): readonly { m: number; kf: Keyframe }[] | undefined {
    return this.tracks.get(unitId)?.kfs;
  }

  /**
   * Minutes at which the unit's men curve (piecewise linear, constant after the last) changes slope:
   * the keyframes of the unit itself or, for inherited children, of the nearest tracked ancestor.
   * Undefined if the unit never has a snapshot. The unit is present from the first breakpoint on.
   */
  menBreakpoints(unitId: string): number[] | undefined {
    let id: string | null | undefined = unitId;
    while (id) {
      const tr = this.tracks.get(id);
      if (tr) return tr.kfs.map((e) => e.m);
      id = this.parent.get(id);
    }
    return undefined;
  }

  /** Interpolated men for a unit, including inherited children; 0 if absent. */
  menAt(unitId: string, m: number): number {
    const tr = this.tracks.get(unitId);
    if (tr) {
      const s = this.sample(unitId, tr, m);
      return s ? s.men : 0;
    }
    const entry = this.nodes.get(unitId);
    if (!entry || entry.parentId === null) return 0;
    const parentMen = this.menAt(entry.parentId, m);
    return this.share(unitId, entry.parentId) * parentMen;
  }

  at(m: number): Map<string, UnitSnapshot> {
    const out = new Map<string, UnitSnapshot>();
    for (const id of this.order) {
      const tr = this.tracks.get(id);
      if (tr) {
        const s = this.sample(id, tr, m);
        if (s) out.set(id, s);
        continue;
      }
      const pid = this.parent.get(id);
      const ps = pid ? out.get(pid) : undefined;
      if (ps && pid) out.set(id, this.derive(id, pid, ps));
    }
    return out;
  }

  /**
   * The keyframe array a unit's snapshots come from: its own track, else its nearest tracked ancestor's
   * (children derive from the parent snapshot and the static OOB only). Undefined if never present.
   */
  sourceKeyframes(unitId: string): readonly Keyframe[] | undefined {
    let id: string | null | undefined = unitId;
    while (id) {
      const tr = this.tracks.get(id);
      if (tr) return tr.raw;
      id = this.parent.get(id);
    }
    return undefined;
  }

  /**
   * The snapshot of one unit, identical to `at(m).get(unitId)` but without sampling every other unit:
   * a tracked unit samples its own track, an untracked one derives from its nearest tracked ancestor.
   */
  unitAt(unitId: string, m: number): UnitSnapshot | undefined {
    const tr = this.tracks.get(unitId);
    if (tr) return this.sample(unitId, tr, m);
    const pid = this.parent.get(unitId);
    if (!pid) return undefined;
    const ps = this.unitAt(pid, m);
    return ps ? this.derive(unitId, pid, ps) : undefined;
  }

  private share(id: string, pid: string): number {
    const pm = this.nodes.get(pid)!.node.men;
    return pm > 0 ? this.nodes.get(id)!.node.men / pm : 0;
  }

  private derive(id: string, pid: string, ps: UnitSnapshot): UnitSnapshot {
    const parentNode = this.nodes.get(pid)!.node;
    const kids = parentNode.children ?? [];
    const { index, count } = this.slot.get(id)!;
    const parentMen = parentNode.men;
    let maxFront = 0;
    for (const k of kids) {
      const n = Math.round((parentMen > 0 ? (ps.men * k.men) / parentMen : 0) / 25);
      maxFront = Math.max(maxFront, frontage(k.arm, ps.formation, n));
    }
    const off = (index - (count - 1) / 2) * SLOT_GAP * maxFront;
    return {
      ...ps,
      id,
      pos: [ps.pos[0] + Math.cos(ps.facing) * off, ps.pos[1] + Math.sin(ps.facing) * off],
      men: ps.men * this.share(id, pid),
      meleeWith: [...ps.meleeWith],
      sourceRefs: [...ps.sourceRefs],
    };
  }

  private sample(id: string, tr: Track, m: number): UnitSnapshot | undefined {
    const { kfs } = tr;
    if (m < kfs[0]!.m) return undefined;
    // last index with kfs[i].m <= m
    let lo = 0;
    let hi = kfs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (kfs[mid]!.m <= m) lo = mid;
      else hi = mid - 1;
    }
    const a = kfs[lo]!;
    const next = kfs[lo + 1];
    const k = a.kf;
    const facing = k.facing * RAD;
    const snap: UnitSnapshot = {
      id,
      pos: [k.pos[0], k.pos[1]],
      facing,
      formation: k.formation,
      state: k.state,
      stateSince: tr.stateSince[lo]!,
      men: k.men,
      morale: k.morale,
      meleeWith: k.meleeWith ? [...k.meleeWith] : [],
      note: tr.note[lo]!,
      confidence: k.confidence,
      sourceRefs: [...k.sourceRefs],
      moving: false,
      heading: facing,
    };
    if (!next || m === a.m) return snap;

    const f = (m - a.m) / (next.m - a.m);
    const nk = next.kf;
    snap.men = k.men + (nk.men - k.men) * f;
    snap.morale = k.morale + (nk.morale - k.morale) * f;
    snap.facing = shortestLerpDeg(k.facing, nk.facing, f) * RAD;
    snap.heading = snap.facing;

    const pts = tr.path[lo + 1]!;
    const cum = tr.cum[lo + 1]!;
    const total = cum[cum.length - 1]!;
    if (total > 0) {
      const target = total * f;
      let j = 1;
      while (j < cum.length - 1 && cum[j]! < target) j++;
      // target > 0 here, so the chosen segment has non-zero length
      const segLen = cum[j]! - cum[j - 1]!;
      const p0 = pts[j - 1]!;
      const p1 = pts[j]!;
      const u = segLen > 0 ? (target - cum[j - 1]!) / segLen : 0;
      snap.pos = [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u];
      snap.heading = Math.atan2(p1[0] - p0[0], -(p1[1] - p0[1]));
      snap.moving = true;
    } else {
      snap.pos = [k.pos[0], k.pos[1]];
    }
    return snap;
  }
}
