/**
 * Phase 2, 16 October 12:00-18:00: Napoleon's counter-stroke at Wachau (Macdonald storms the Kolmberg, Lauriston
 * retakes Liebertwolkwitz, the general advance of 2 p.m. with Drouot's great battery, Bordesoulle's cuirassier charge
 * to the ponds before the Wachtberg and the Allied counter-charge, Victor at Auenhain, Maison at Güldengossa,
 * Bianchi from Cröbern, Meerveldt at Dölitz and his capture), Bertrand at Lindenau and Klein Zschocher, and in the
 * north Yorck's storming of Möckern, Langeron at Wiederitzsch and Delmas, to nightfall.
 *
 * Narrative and times: Petre (1912), pp. 334-347, unless a keyframe says otherwise. Petre's times are few and
 * round: "2 P.M.", "about 2.30 P.M.", "3.30 P.M.", "4 P.M.", "5 P.M.", "5.30". Moves between them are
 * 'reconstructed' when Petre gives the place and 'estimated' when he does not.
 *
 * Not on the map in this phase (events say where they are): Sacken (called up only at 5 P.M.), St Priest, the
 * Russian artillery reserve, the Russian Guard light cavalry (Shevich) other than as noted, and the armies of the
 * North and of Poland.
 */
import { ESTIMATED } from '../lib/builder';
import { bearing, dist, local, type Vec } from '../lib/geo';
import type { Confidence, Formation, UnitState } from '../../../src/data/schema';
import { src, type Leipzig, type Pose } from './common';
import { column, melee as melee1 } from './phase1';

const P = (x: number, y: number, facing: number, formation: Pose['formation'], extra: Partial<Pose> = {}): Pose => ({ at: [x, y], facing, formation, ...extra });
const E = { confidence: ESTIMATED };

/** Battle-minute of an "HH:MM[:SS]" on the 16th. */
const M = (w: Leipzig, t: string): number => w.b.minutes(t);

/**
 * A leaf crosses a river by `xmarch` (see Leipzig.xmarch) to its place in a group pose. Leaves of one group go in
 * the order given, `gap` minutes apart.
 */
export function xgroup(w: Leipzig, group: string, depart: string, via: Vec[], pose: Pose, speed: number, k: { state?: UnitState; morale?: number; confidence?: Confidence; note?: string; except?: string[]; order?: string[]; gap?: number; menFrac?: number; burst?: number; farFirst?: boolean; artLast?: boolean } = {}): number {
  const lay = w.layout(group, pose, k.except, k.menFrac ?? 1);
  const endV = via[via.length - 1]!;
  const ids = k.order ?? (k.farFirst
    ? [...lay.keys()].sort((a, b) => dist(lay.get(b)!.pos, endV) - dist(lay.get(a)!.pos, endV))
    : [...lay.keys()].sort((a, b) => dist(w.b.last(a)!.pos as Vec, via[0]!) - dist(w.b.last(b)!.pos as Vec, via[0]!)));
  // guns standing behind the infantry come up last, so no battalion goes through them to its place
  if (k.artLast) ids.sort((a, b) => Number(w.b.node(a).arm === 'artillery') - Number(w.b.node(b).arm === 'artillery'));
  let m = M(w, depart);
  let end = m;
  ids.forEach((id, i) => {
    const { pos, formation } = lay.get(id)!;
    const node = w.b.node(id);
    if (i && node.arm === 'artillery') m += 4;
    const back = local(pos, pose.facing, 0, 60);
    end = Math.max(end, w.xmarch(id, m, [...via, back, pos], speed, {
      facing: pose.facing, formation, state: k.state ?? 'holding', morale: k.morale,
      men: k.menFrac !== undefined ? node.men * k.menFrac : undefined,
      confidence: k.confidence, src: src('petre'), note: i === 0 ? k.note : undefined,
    }, k.burst));
    m += (k.gap ?? 3) + (node.arm === 'artillery' ? 3 : 0);
  });
  return end;
}

/**
 * A leaf goes into a village: it comes up in its present formation to a point `edge` metres outside its place
 * (a minute before `t`) and takes up its place among the houses in garrison order in the last minute.
 */
export function intoVillage(w: Leipzig, id: string, t: string | number, spot: Vec, facing: number, k: { state?: UnitState; morale?: number; men?: number; note?: string; confidence?: Confidence; edge?: number; from?: Vec } = {}): void {
  const m = typeof t === 'number' ? t : M(w, t);
  const prev = w.b.last(id, w.isoAtMin(m - 1.01))!;
  const from = k.from ?? (prev.pos as Vec);
  const d = dist(from, spot);
  // the nearest point to the place, on the line from where it stands, that is clear of the houses
  let out: Vec = from;
  for (let e = k.edge ?? 50; e < d; e += 10) {
    const q: Vec = [spot[0] + ((from[0] - spot[0]) * e) / d, spot[1] + ((from[1] - spot[1]) * e) / d];
    if (w.obstacleHits(id, q, bearing(q, spot), 'garrison', k.men) <= 1 && w.obstacleHits(id, q, prev.facing, prev.formation, k.men) === 0) {
      out = q;
      break;
    }
  }
  // it comes up to the edge at a walk (two minutes at least), and goes in in the last minute
  w.holdUntil(id, m - 1 - Math.max(2, dist(from, out) / PACE.infantry), 0);
  w.b.kfAt(id, m - 1, { pos: out, facing: bearing(out, spot), formation: 'garrison', state: 'marching', confidence: ESTIMATED, src: src('petre') });
  w.b.kfAt(id, m, { pos: spot, facing, formation: 'garrison', state: k.state ?? 'holding', morale: k.morale, men: k.men, confidence: k.confidence ?? 'reconstructed', src: src('petre'), note: k.note });
}

/** Marching rates (m/min) after a melee or out of a village: a battalion walking back, routed men, horse. */
const PACE = { infantry: 130, routed: 170, cavalry: 350, artillery: 60 } as const;
const paceOf = (w: Leipzig, id: string, state?: UnitState): number => {
  const arm = w.b.node(id).arm;
  return arm === 'infantry' && state === 'routed' ? PACE.routed : PACE[arm];
};
const along = (p: Vec, q: Vec, e: number): Vec => {
  const d = dist(p, q);
  return d ? [p[0] + ((q[0] - p[0]) * e) / d, p[1] + ((q[1] - p[1]) * e) / d] : p;
};

/** `q`, or (with figures in the houses: two in loose order) the nearest point within 20 m where the leaf in `formation` has fewest. */
const clear = (w: Leipzig, id: string, q: Vec, facing: number, formation: Formation, men?: number, radius = 20): Vec =>
  w.obstacleHits(id, q, facing, formation, men) >= (formation === 'garrison' ? 2 : 1) ? w.spot(id, q, facing, formation, radius, men, true) : q;

/**
 * A leaf walks from where it stands at minute `m0` to `to` at `v` m/min, in `formation`, by a way clear of the
 * houses (Leipzig.route: a battalion picking its way through a village), keyframed at each turn, facing the way
 * it goes (a garrison in loose order, or with `face`, facing `k.facing` all the way). It takes `k.form` (else
 * `formation`) on arriving. Fields in `k` are taken at the end (it turns to `k.facing` in a quarter-minute). Returns that minute.
 */
export function walk(w: Leipzig, id: string, m0: number, to: Vec, v: number, formation: Formation, k: { facing?: number; face?: boolean; form?: Formation; by?: number; margin?: number; state?: UnitState; morale?: number; men?: number; note?: string; confidence?: Confidence } = {}): number {
  let l = w.b.last(id, w.isoAtMin(m0))!;
  // from a garrison into column: it goes out among the houses in loose order, keeping its front, to the first open
  // ground on its way where a column stands clear of them, and forms column there in a quarter-minute
  if (l.formation === 'garrison' && formation !== 'garrison' && !k.face) {
    const p0 = l.pos as Vec;
    const dd = dist(p0, to);
    let exit: Vec | undefined;
    for (let e = 10; e < dd - 10 && !exit; e += 10) {
      const q = along(p0, to, e);
      if (!w.obstacleHits(id, q, bearing(q, to), formation, k.men ?? l.men, k.margin ?? 6)) exit = q;
    }
    if (exit) {
      m0 = walk(w, id, m0, exit, v, 'garrison', { facing: l.facing, margin: k.margin });
      m0 += 0.25;
      w.b.kfAt(id, m0, { facing: bearing(exit, to), formation, confidence: ESTIMATED, src: src('petre') });
      l = w.b.last(id, w.isoAtMin(m0))!;
    }
  }
  const from = l.pos as Vec;
  const d = dist(from, to);
  // a column faces the way it goes; a garrison in loose order (or a unit closing on a melee, `face`) keeps the
  // front it will take up, turning to it where it starts
  const keep = k.facing !== undefined && (k.face || formation === 'garrison');
  const head = keep ? k.facing! : d > 1 ? bearing(from, to) : l.facing;
  const men = k.men ?? l.men;
  if (w.b.minutes(l.t) < m0 - 1 / 60) w.b.kfAt(id, m0, { facing: keep ? head : undefined, formation, confidence: ESTIMATED });
  // a column wheels to the way it goes where it stands, in a quarter-minute, before it sets off
  if (!keep && Math.abs(((head - l.facing + 540) % 360) - 180) > 20 && w.b.minutes(w.b.last(id, w.isoAtMin(m0))!.t) <= m0 + 1e-6) {
    m0 += 0.25;
    w.b.kfAt(id, m0, { facing: head, formation, confidence: ESTIMATED, src: src('petre') });
  }
  const path = w.route(id, from, to, head, formation, men, k.margin);
  // the times of the corners, each to the whole second and never faster than the pace; with `by`, quicker if need
  // be so as to be there by then
  const timesAt = (pace: number) => {
    const ts: number[] = [];
    let t = m0;
    for (let i = 1; i < path.length; i++) {
      t = Math.ceil((t + Math.max(1 / 60, dist(path[i - 1]!, path[i]!) / pace)) * 60 - 1e-6) / 60;
      ts.push(t);
    }
    return ts;
  };
  let pace = v;
  let ts = timesAt(pace);
  for (let n = 0; k.by !== undefined && ts[ts.length - 1]! > k.by + 1e-6 && n < 20; n++) ts = timesAt((pace *= 1.05));
  let m = m0;
  for (let i = 1; i < path.length; i++) {
    m = ts[i - 1]!;
    const last = i === path.length - 1;
    if (last) w.b.kfAt(id, m, { pos: to, facing: k.form === 'garrison' && k.facing !== undefined ? k.facing : head, formation: k.form ?? formation, state: k.state, morale: k.morale, men: k.men, note: k.note, confidence: k.confidence ?? ESTIMATED, src: src('petre') });
    else w.b.kfAt(id, m, { pos: path[i], facing: head, formation, confidence: ESTIMATED, src: src('petre') });
  }
  // it turns to its front where it halts
  if (k.facing !== undefined && k.form !== 'garrison' && Math.abs(((k.facing - head + 540) % 360) - 180) > 1) {
    m += 0.25;
    w.b.kfAt(id, m, { facing: k.facing, confidence: ESTIMATED, src: src('petre') });
  }
  return m;
}

/**
 * A leaf leaves a village it holds (or a melee in one) at `t` (or from its last keyframe, if later): it forms a
 * column in the first half-minute, goes out through the lanes and on to `to` at a walk (routed men at a run,
 * horse at a trot), and forms `formation` there. Returns the minute it has formed.
 */
export function outOfVillage(w: Leipzig, id: string, t: string | number, to: Vec, facing: number, formation: Formation, k: { state?: UnitState; morale?: number; men?: number; note?: string; confidence?: Confidence; via?: Vec[] } = {}): number {
  const m = typeof t === 'number' ? t : M(w, t);
  const l = w.b.last(id)!;
  const lm = w.b.minutes(l.t);
  if (lm > m + 3) throw new Error(`outOfVillage ${id}: already has a keyframe at ${l.t}`);
  const m0 = Math.max(m, lm);
  if (lm < m0 - 1 / 60) w.b.kfAt(id, m0, { confidence: ESTIMATED });
  const from = l.pos as Vec;
  const v = paceOf(w, id, k.state);
  const state = k.state ?? 'rallying';
  // (a battalion going out to rally goes out in order, and rallies where it halts)
  const going: UnitState = state === 'rallying' ? 'marching' : state;
  // it goes out among the houses in loose order, keeping its front, to the first open ground on its way where a
  // column will stand clear of them; forms column there in half a minute, goes on and takes up `formation` where
  // it halts
  const men = k.men ?? l.men;
  // (routed men scatter: they keep the further from the houses)
  const margin = state === 'routed' ? 25 : 6;
  const first = (k.via ?? [])[0] ?? to;
  const d1 = dist(from, first);
  let exit: Vec | undefined;
  for (let e = 40; e < d1 - 20 && !exit; e += 10) {
    const q = along(from, first, e);
    if (!w.obstacleHits(id, q, bearing(q, first), 'column', men, margin) && !w.obstacleHits(id, along(from, first, e + 15), bearing(q, first), 'column', men, margin)) exit = q;
  }
  w.b.kfAt(id, m0 + 0.5, { pos: clear(w, id, from, l.facing, 'garrison', men, 40), formation: 'garrison', state: going, morale: k.morale, men: k.men, confidence: k.confidence ?? ESTIMATED, src: src('petre'), note: k.note });
  let mm = m0 + 0.5;
  if (exit) {
    mm = walk(w, id, mm, exit, v, 'garrison', { facing: l.facing, margin });
    w.b.kfAt(id, mm + 0.5, { facing: bearing(exit, first), formation: 'column', confidence: ESTIMATED, src: src('petre') });
    mm += 0.5;
  }
  for (const p of [...(k.via ?? []), to]) mm = walk(w, id, mm, p, v, exit ? 'column' : 'garrison', { facing: exit ? undefined : l.facing, margin });
  w.b.kfAt(id, mm + 0.5, { facing, formation, state, confidence: ESTIMATED, src: src('petre') });
  return mm + 0.5;
}

/** A leaf stands until `t0` and is at `p` by `t1` (one straight move). */
export function mv(w: Leipzig, id: string, t0: string, t1: string, p: Vec, facing: number, formation: Formation, k: { state?: UnitState; morale?: number; men?: number; note?: string; confidence?: Confidence; via?: Vec[] } = {}): void {
  w.holdUntil(id, t0, 0);
  w.b.kf(id, t1, { pos: p, facing, formation, state: k.state ?? 'marching', morale: k.morale, men: k.men, confidence: k.confidence ?? ESTIMATED, src: src('petre'), note: k.note, waypoints: k.via });
}

/** Leaves move together by the same offset (keeping their places relative to one another). */
export function shift(w: Leipzig, ids: string[], t0: string, t1: string, d: Vec, k: { state?: UnitState; morale?: number; note?: string; confidence?: Confidence; facing?: number; formation?: Formation; via?: Vec[] } = {}): void {
  ids.forEach((id, i) => {
    const p = pos(w, id);
    const last = w.b.last(id)!;
    const arty = w.b.node(id).arm === 'artillery';
    w.holdUntil(id, t0, 0);
    w.b.kf(id, t1, { pos: [p[0] + d[0], p[1] + d[1]], facing: k.facing ?? last.facing, formation: arty ? 'battery' : (k.formation ?? (last.formation === 'garrison' ? 'column' : last.formation)), state: k.state ?? 'marching', morale: k.morale, confidence: k.confidence ?? ESTIMATED, src: src('petre'), note: i === 0 ? k.note : undefined, waypoints: k.via?.map((v) => [p[0] + v[0], p[1] + v[1]] as Vec) });
  });
}

/**
 * A cavalry charge that does not get home: the target forms square two minutes before `t`; the cavalry rides
 * from where it stands to `stop` metres short of the square's centre (on the bearing `from` the target), checks
 * there for two minutes under its fire, and goes back to `back` (by `via`) by `t2`. The square re-forms in column at `t2`.
 * (Large squares split into sub-squares about 45 m a side: `stop` leaves room for them.)
 */
export function charge(w: Leipzig, cav: string, target: string, t: string, t2: string, from: number, back: Vec, k: { stop?: number; note?: string; noteT?: string; menCav?: number; morale?: number; confidence?: Confidence; reform?: boolean; via?: Vec[] } = {}): void {
  const m = M(w, t);
  const tp = w.b.last(target, w.isoAtMin(m))!.pos as Vec;
  const conf = k.confidence ?? ESTIMATED;
  w.holdUntil(target, m - 3, 0);
  w.b.kfAt(target, m - 2, { formation: 'square', state: 'engaged', confidence: conf, src: src('petre'), note: k.noteT });
  const stop = k.stop ?? 170;
  const at: Vec = [tp[0] + Math.sin((from * Math.PI) / 180) * stop, tp[1] - Math.cos((from * Math.PI) / 180) * stop];
  w.b.kfAt(cav, m, { pos: at, facing: (from + 180) % 360, formation: 'column', state: 'engaged', confidence: conf, src: src('petre'), note: k.note });
  w.b.kfAt(cav, m + 2, { state: 'engaged', confidence: conf, src: src('petre') });
  w.b.kf(cav, t2, { pos: back, waypoints: k.via, facing: (from + 180) % 360, formation: 'column', state: 'rallying', men: k.menCav, morale: k.morale, confidence: conf, src: src('petre') });
  if (k.reform !== false) w.b.kf(target, t2, { formation: 'column', state: 'holding', confidence: conf, src: src('petre') });
}

/** Rates (m/min) at which a leaf closes the last distance to a melee: the pace of the approach, and the most it
 * may cover in the last 50 s (a rush with the bayonet, a charge). */
const CLOSE = { infantry: [100, 180], cavalry: [300, 400], artillery: [60, 60] } as const;

/**
 * A leaf closes on its place `target` in a melee at minute `m` at a believable rate. Within a rush of it,
 * phase1.melee keeps it where it is until 50 s before and it rushes in; from farther off it walks up (rides up)
 * so as to be a rush away 50 s before.
 */
function closeOn(w: Leipzig, id: string, target: Vec, m: number, facing: number): void {
  const l = w.b.last(id, w.isoAtMin(m - 0.01));
  if (!l) return;
  const lm = w.b.minutes(l.t);
  const [v, rush] = CLOSE[w.b.node(id).arm];
  const lead = 50 / 60;
  const d = dist(l.pos as Vec, target);
  // the rush goes in loose order where it goes in among houses (storming the edge of a village)
  const dirty = (p: Vec) => {
    if (l.formation === 'garrison' || w.b.node(id).arm !== 'infantry') return false;
    const n = Math.ceil(dist(p, target) / 5);
    for (let j = 0; j <= n; j++) if (w.obstacleHits(id, along(p, target, j * 5), facing, l.formation, l.men)) return true;
    return false;
  };
  if (d <= rush * lead || d <= 10) {
    const e = m - lead - 2 / 60;
    if (dirty(l.pos as Vec) && lm < e - 1 / 60) w.b.kfAt(id, e, { facing, formation: 'garrison', confidence: ESTIMATED, src: src('petre') });
    return;
  }
  // it goes up by a way clear of the houses, at the pace of the approach (faster if it has not the time), to a
  // rush away from its place 50 s before the contact (a garrison: to its place among the houses)
  const stop = l.formation === 'garrison' ? along(target, l.pos as Vec, Math.min(10, d)) : along(target, l.pos as Vec, Math.min(d, v * lead));
  // where the edge of the houses comes before that, it goes in in loose order from the last open ground short of it
  let edge: Vec | undefined;
  if (dirty(stop) && w.obstacleHits(id, stop, facing, l.formation, l.men)) {
    for (let e = dist(target, stop) + 10; e < d - 10 && !edge; e += 10) {
      const q = along(target, l.pos as Vec, e);
      if (!w.obstacleHits(id, q, facing, l.formation, l.men)) edge = q;
    }
  }
  const inLoose = edge ? dist(edge, stop) / PACE.infantry : 0;
  const goal = edge ?? stop;
  const way = w.route(id, l.pos as Vec, goal, facing, l.formation, l.men);
  let len = 0;
  for (let i = 1; i < way.length; i++) len += dist(way[i - 1]!, way[i]!);
  // (a couple of seconds early: the walk keeps to whole seconds, and phase1.melee holds it from 50 s before)
  const end = m - lead - 2 / 60 - inLoose;
  const st = end - len / v;
  if (lm < st - 1 / 60) w.b.kfAt(id, st, { confidence: ESTIMATED });
  let from = Math.max(st, lm);
  if (from >= end - 1 / 60) return;
  // (a battalion rallying when it is sent in again goes in in order)
  if (l.state === 'rallying') {
    if (from <= lm + 1e-9) from = lm + 1 / 60;
    w.b.kfAt(id, from, { state: 'engaged', confidence: ESTIMATED, src: src('petre') });
  }
  const mm = walk(w, id, from, goal, len / (end - from), l.formation, { men: l.men, facing, face: true, by: end, form: edge || dirty(stop) ? 'garrison' : undefined });
  if (edge) walk(w, id, mm, stop, PACE.infantry, 'garrison', { men: l.men, facing, by: m - lead - 1 / 60 });
}

/**
 * Two units in melee (phase1.melee). Each closes on the contact zone at a believable rate (closeOn). Half a
 * minute after the melee each has drawn off a few paces; one with a place to go to (`aBack`/`bBack`, a village
 * it goes into or back into) then goes there at a walk (horse at a trot). `bOut`: b, driven from its village,
 * does not go back into it (outOfVillage takes it away from the contact zone), and a goes into it by way of `aVia`
 * (clear of a friend there). Whatever each does next starts from there.
 */
export function melee(w: Leipzig, a: string, b: string, t: string, t2: string, near: Vec, fromA: number, k: Parameters<typeof melee1>[7] & { aBack?: Vec; bBack?: Vec; aInto?: Vec; bInto?: Vec; aEnter?: boolean; bOut?: boolean; aVia?: Vec[] } = {}): Vec {
  const m = M(w, t);
  // a unit holding a village goes back to its place in it after the melee; one that takes it goes in
  const back = new Map<string, { pos: Vec; garrison: boolean; facing: number }>();
  for (const [id, into, bk] of [[a, k.aInto, k.aBack], [b, k.bInto, k.bBack]] as [string, Vec | undefined, Vec | undefined][]) {
    const l = w.b.last(id, w.isoAtMin(m - 0.01));
    if (into) back.set(id, { pos: into, garrison: true, facing: l?.facing ?? 0 });
    else if (bk) back.set(id, { pos: bk, garrison: false, facing: l?.facing ?? 0 });
    else if (l && l.formation === 'garrison' && !(id === b && k.bOut)) back.set(id, { pos: l.pos as Vec, garrison: true, facing: l.facing });
  }
  // the places phase1.melee gives the two, 45 m either side of the contact zone
  const mid = w.meleeSpot(near);
  const off = (bear: number): Vec => [mid[0] + Math.sin((bear * Math.PI) / 180) * 45, mid[1] - Math.cos((bear * Math.PI) / 180) * 45];
  // strengths given from the sources are scaled down to the OOB strength where they exceed it
  const fit = (id: string, men?: number[]) => {
    const oob = w.b.node(id).men;
    if (!men?.length || men[0]! <= oob) return men?.map((v) => Math.min(v, oob));
    return men.map((v) => Math.round((v * oob) / men[0]!));
  };
  const menA = fit(a, k.menA);
  const menB = fit(b, k.menB);
  const posA = off(fromA);
  const posB = off(fromA + 180);
  closeOn(w, a, posA, m, (fromA + 180) % 360);
  closeOn(w, b, posB, m, fromA);
  melee1(w, a, b, t, t2, near, fromA, { ...k, menA, menB });
  const m2 = M(w, t2);
  const conf = k.conf ?? 'reconstructed';
  for (const id of [a, b]) {
    const bk = back.get(id);
    if (!bk) {
      const lk0 = w.b.last(id, w.isoAtMin(m2))!;
      const g = id === a && k.aEnter ? 'garrison' : lk0.formation === 'garrison' ? 'garrison' : undefined;
      // (one still among the houses is moved off only if it would stand in them as much as the sanity check flags)
      const p0 = lk0.pos as Vec;
      w.b.kfAt(id, m2 + 0.5, { pos: g && w.obstacleHits(id, p0, lk0.facing, 'garrison', lk0.men) >= 4 ? clear(w, id, p0, lk0.facing, 'garrison', lk0.men, 40) : undefined, formation: g, state: 'engaged', confidence: conf, src: src('petre') });
      continue;
    }
    const lk = w.b.last(id, w.isoAtMin(m2))!;
    const here = lk.pos as Vec;
    const form: Formation = bk.garrison ? 'garrison' : 'column';
    const d = dist(here, bk.pos);
    if (d <= 30) {
      w.b.kfAt(id, m2 + 0.5, { pos: bk.pos, formation: form, state: 'engaged', confidence: conf, src: src('petre') });
      continue;
    }
    // a few paces off in the first half-minute, then on at a walk (a short way back into a village: facing the enemy);
    // a unit taking a village waits two minutes for the one driven out of it to clear the way
    const far = d > 150;
    if (id === a && bk.garrison && k.bOut) {
      w.b.kfAt(id, m2 + 0.5, { pos: clear(w, id, here, lk.facing, 'garrison', lk.men, 40), formation: 'garrison', state: 'engaged', confidence: conf, src: src('petre') });
      let mw = m2 + 2.5;
      for (const p of k.aVia ?? []) mw = walk(w, id, mw, p, PACE.infantry, 'garrison', { facing: lk.facing });
      walk(w, id, mw, bk.pos, PACE.infantry, 'garrison', { facing: lk.facing, state: 'engaged' });
      continue;
    }
    // (back into a village in loose order, facing the way it will hold it)
    // (one that stormed in loose order draws off so, and forms column once clear of the houses: walk)
    const f1: Formation = lk.formation === 'garrison' ? 'garrison' : form;
    const f0 = bk.garrison || f1 === 'garrison' ? (bk.garrison ? bk.facing : lk.facing) : bearing(here, bk.pos);
    w.b.kfAt(id, m2 + 0.5, { pos: clear(w, id, along(here, bk.pos, 30), f0, f1, lk.men), facing: f0, formation: f1, state: 'engaged', confidence: conf, src: src('petre') });
    walk(w, id, m2 + 0.5, bk.pos, paceOf(w, id), form, { facing: far || bk.garrison ? bk.facing : lk.facing, state: 'engaged' });
  }
  return mid;
}

/**
 * A leaf, at the end of whatever it was last given (a walk into a village...), takes up `k` where it stands: at
 * `t`, or half a minute after its last keyframe if that is later.
 */
export function settle(w: Leipzig, id: string, t: string, k: { facing?: number; formation?: Formation; state?: UnitState; morale?: number; note?: string }): number {
  const m = Math.max(M(w, t), w.b.minutes(w.b.last(id)!.t) + 0.5);
  w.b.kfAt(id, m, { ...k, confidence: ESTIMATED, src: src('petre') });
  return m;
}

/** The present position of a leaf (its last keyframe). */
const pos = (w: Leipzig, id: string): Vec => w.b.last(id)!.pos as Vec;

// ---------------------------------------------------------------------------------------------------------
// Möckern: Yorck against Marmont (Petre pp. 343-347)
// ---------------------------------------------------------------------------------------------------------

const MOCK_37 = ['fr-vi-21div-jamin-1-37l', 'fr-vi-21div-jamin-2-37l', 'fr-vi-21div-jamin-4-37l'];
/** Three places in Möckern: the west end, the middle and the east end. */
const VSPOT: Vec[] = [[3005, 2915], [3075, 2985], [3150, 3050]];
const MOCK_4M = ['fr-vi-21div-jamin-1-4m', 'fr-vi-21div-jamin-2-4m', 'fr-vi-21div-jamin-3-4m'];

function moeckern(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');

  // Coehorn's rearguard, driven from Radefeld by Langeron, comes in on Marmont's right (enters by the north edge)
  column(w, [{ g: 'fr-vi-22div-coehorn', to: P(5850, 2470, 340, 'column'), note: "Coehorn's brigade, Marmont's rearguard, driven from Radefeld by Langeron, rejoins the corps on its right" }], [[5000, 30], [5150, 900], [5500, 1700]], '12:10', 60, { enter: true, confidence: 'reconstructed' });

  // Normann's Württemberg cavalry is driven from Lindenthal by Yorck and goes back behind the centre
  w.ghold('fr-vi-25lcb', '12:20', { state: 'engaged', src: s });
  w.gmarch('fr-vi-25lcb', '12:25', '12:55', [], P(4020, 3620, 340, 'column'), { state: 'holding', src: s, confidence: 'reconstructed', note: 'Driven from Lindenthal by Yorck; back behind the centre of the VI Corps', waypoints: [[3350, 1500], [3975, 2000], [3975, 3200]] }, false);

  // the long village of Möckern: three battalions of the 37e Léger in it, the Spanish battalion and the 4e Marine
  // close behind (Petre: Lagrange's division forms the left, in and about the village)
  MOCK_37.forEach((id, i) => {
    intoVillage(w, id, 12 * 60 + 40 + i * 2 - 7 * 60, w.spot(id, VSPOT[i]!, 300, 'garrison', 40), 300, { state: 'holding', note: i === 0 ? 'In Möckern: which battalions held the village is not recorded (the 37e Léger assumed)' : undefined });
  });
  // Yorck's march: Horn drives Normann from Lindenthal; Hünerbein on his left keeps touch with Langeron; the
  // advanced guard comes down the Halle road by Stahmeln and Wahren; the 1st and 2nd Brigades, the reserve cavalry
  // and artillery follow by Lützschena
  w.ghold('pr-i-7bde', '12:05', { src: s });
  w.gmarch('pr-i-7bde', '12:10', '12:40', [], P(2800, 980, 120, 'column', { cavBack: 140 }), { state: 'engaged', src: s, confidence: 'reconstructed', note: "Horn's brigade drives Normann's cavalry and 16 guns from Lindenthal" }, false);
  w.ghold('pr-i-8bde', '12:15', { src: s });
  w.gmarch('pr-i-8bde', '12:20', '13:05', [[1800, 700], [3000, 250]], P(3900, 750, 150, 'column', { cavBack: 140 }), { state: 'holding', src: s, note: "Hünerbein's brigade on Horn's left, keeping touch with Langeron towards Breitenfeld" }, false);
  column(w, [
    { g: 'pr-i-2bde', to: P(1950, 1300, 130, 'column', { cavBack: 140 }), note: "Prince Karl of Mecklenburg's 2nd Brigade" },
    { g: 'pr-i-1bde', to: P(1500, 1150, 130, 'column', { cavBack: 140 }), note: "Steinmetz's 1st Brigade" },
  ], [[60, 900], [500, 880], [1000, 950], [1350, 960]], '12:20', 65, { enter: true, confidence: ESTIMATED });
  column(w, [
    { g: 'pr-i-rescav', to: P(1350, 2050, 120, 'column'), note: "Jürgass' reserve cavalry" },
    { g: 'pr-i-resart', to: P(1250, 1700, 120, 'battery') },
  ], [w.g.at('halle-road-west'), [600, 1750]], '13:05', 70, { enter: true, confidence: ESTIMATED });
  w.ghold('pr-i-advgd', '12:30', { src: s });
  w.gmarch('pr-i-advgd', '12:35', '13:30', [[1500, 2000]], P(2280, 2280, 125, 'column', { cavBack: 150 }), { state: 'forming-up', src: s, confidence: 'reconstructed', note: 'The advanced guard comes down the main road by Stahmeln and Wahren on Möckern' }, false);

  // 2 P.M. Yorck wheels to his right on Horn at Lindenthal; gaps open between Horn and Hünerbein and between Horn
  // and the advanced guard. The advanced guard goes for Möckern, Mecklenburg's brigade on its left
  w.ghold('pr-i-7bde', '13:50', { src: s });
  w.gmarch('pr-i-7bde', '13:55', '14:30', [], P(3050, 1500, 150, 'column', { cavBack: 140 }), { state: 'holding', src: s, confidence: 'reconstructed', note: 'Yorck wheels to his right on Horn at Lindenthal' }, false);
  w.ghold('pr-i-8bde', '13:50', { src: s });
  w.gmarch('pr-i-8bde', '13:55', '14:35', [], P(4150, 1250, 155, 'column', { cavBack: 140 }), { state: 'holding', src: s }, false);
  w.ghold('pr-i-2bde', '13:40', { src: s });
  w.gmarch('pr-i-2bde', '13:45', '14:15', [], P(2780, 1850, 135, 'column', { cavBack: 140 }), { state: 'forming-up', src: s, confidence: 'reconstructed', note: "Mecklenburg's brigade supports the advanced guard on its left" }, false);
  w.ghold('pr-i-1bde', '13:45', { src: s });
  w.gmarch('pr-i-1bde', '13:50', '14:25', [], P(2150, 1650, 135, 'column', { cavBack: 140 }), { state: 'holding', src: s }, false);
  w.ghold('pr-i-rescav', '13:45', { src: s });
  w.gmarch('pr-i-rescav', '13:50', '14:20', [], P(1700, 1950, 125, 'column'), { state: 'holding', src: s }, false);
  w.ghold('pr-i-resart', '14:25', { src: s });
  w.gmarch('pr-i-resart', '14:30', '15:05', [[1750, 1300]], P(2600, 1350, 140, 'battery'), { state: 'engaged', src: s }, false);

  // the storm of Möckern. Two first attacks are repulsed; then the village is taken and retaken again and again,
  // reinforcements going in on both sides (which battalions went in, and when, is estimated: Petre gives the
  // sequence, not the order of battle of each attack)
  const [V1, V2, V4] = MOCK_37 as [string, string, string];
  const vs = (id: string, i: number, f: number) => w.spot(id, VSPOT[i]!, f, 'garrison', 40);
  const agSlot = (id: string) => w.layout('pr-i-advgd', w.pose('pr-i-advgd')).get(id)!.pos;
  const back = (id: string, i: number, t: string, k: { men?: number; morale?: number } = {}) => {
    b.kf(id, t, { pos: vs(id, i, 300), facing: 300, formation: 'garrison', state: 'engaged', morale: k.morale, men: k.men, confidence: ESTIMATED, src: s });
  };
  const staged = new Map<string, Vec>();
  /** an attacking battalion comes up from the advanced guard round the bend of the Elster to its start line */
  const vias = new Map<string, Vec[]>();
  const stage = (id: string, t0: string, t1: string, p: Vec, via?: Vec[]) => {
    w.holdUntil(id, t0, 0);
    const from = pos(w, id);
    const v: Vec[] = via ?? (p[1] < 2900 ? [[2640, 2560]] : [[2420, 2560], [2620, 2700]]);
    if (from[1] < 2330 && from[0] < 2400) v.unshift([2420, 2330]);
    if (from[1] < 2150) v.unshift([2600, 2170]);
    b.kf(id, t1, { pos: p, facing: bearing(p, [3080, 2980]), formation: 'column', state: 'marching', confidence: ESTIMATED, src: s, waypoints: from[0] < 2600 ? v : [] });
    staged.set(id, p);
    vias.set(id, v);
  };
  /** an attacking battalion goes back from the village (at `t2`, the end of its melee) to its place in the advanced guard */
  const fallBack = (id: string, t2: string, t: string, morale: number) => {
    walk(w, id, M(w, t2) + 0.5, staged.get(id)!, PACE.infantry, 'column', { facing: 300, state: 'rallying', morale });
    b.kf(id, t, { pos: agSlot(id), facing: 125, formation: 'column', state: 'rallying', confidence: ESTIMATED, src: s, waypoints: [...(vias.get(id) ?? [])].reverse() });
    b.hold(id, w.isoAtMin(M(w, t) + 6), { state: 'holding', morale: morale + 10, src: s });
  };
  for (const id of MOCK_37) b.hold(id, '14:00', { state: 'engaged', src: s });
  // first attack, 2 P.M.
  stage('pr-i-advgd-2-12res', '13:53', '14:03', [2820, 2830]);
  stage('pr-i-advgd-3-13lw', '13:50', '14:04', [2870, 2960]);
  melee(w, 'pr-i-advgd-2-12res', V1, '14:05', '14:14', [2985, 2895], 295, { menA: [530, 440], menB: [384, 350], note: 'First attack on Möckern, 2 P.M.: repulsed' });
  melee(w, 'pr-i-advgd-3-13lw', V2, '14:06', '14:15', [3030, 2990], 280, { menA: [403, 330], menB: [400, 365] });
  fallBack('pr-i-advgd-2-12res', '14:14', '14:26', 45);
  fallBack('pr-i-advgd-3-13lw', '14:15', '14:27', 45);
  back(V1, 0, '14:16');
  back(V2, 1, '14:17');
  // second attack
  stage('pr-i-advgd-leibgren', '14:18', '14:33', [2850, 2850]);
  stage('pr-i-advgd-wprgren', '14:18', '14:34', [2870, 2965]);
  melee(w, 'pr-i-advgd-leibgren', V1, '14:35', '14:44', [2985, 2900], 300, { menA: [682, 590], menB: [350, 310], note: 'Second attack: repulsed' });
  melee(w, 'pr-i-advgd-wprgren', V2, '14:36', '14:45', [3030, 2995], 285, { menA: [582, 500], menB: [365, 330] });
  fallBack('pr-i-advgd-leibgren', '14:44', '14:58', 50);
  fallBack('pr-i-advgd-wprgren', '14:45', '14:59', 50);
  back(V1, 0, '14:46');
  back(V2, 1, '14:47');
  // third attack: the village taken; the 37e Léger goes out by the east end
  stage('pr-i-advgd-1-brand', '14:59', '15:13', [2850, 2855]);
  stage('pr-i-advgd-2-14lw', '14:58', '15:14', [2870, 2965]);
  stage('pr-i-advgd-4-15lw', '14:49', '15:13', [3150, 2770], [[2600, 2560], [2950, 2700]]);
  melee(w, 'pr-i-advgd-1-brand', V1, '15:15', '15:25', [2990, 2905], 300, { bOut: true, menA: [530, 440], menB: [310, 260], note: 'The village is partially taken and retaken again and again', aEnter: true });
  melee(w, 'pr-i-advgd-2-14lw', V2, '15:16', '15:26', [3045, 2990], 285, { bOut: true, menA: [299, 240], menB: [330, 290], aEnter: true });
  melee(w, 'pr-i-advgd-4-15lw', V4, '15:17', '15:27', [3140, 3040], 345, { bOut: true, menA: [408, 340], menB: [338, 300], aEnter: true });
  const OUT37: Vec[] = [[3520, 2900], [3500, 2985], [3560, 3060]];
  // (the middle battalion goes out by the north side, clear of the Prussians coming in at the east end)
  MOCK_37.forEach((id, i) => outOfVillage(w, id, `15:2${5 + i}`, OUT37[i]!, 290, 'column', { morale: 40, via: i === 1 ? [[3150, 2870]] : undefined }));
  ['pr-i-advgd-1-brand', 'pr-i-advgd-2-14lw', 'pr-i-advgd-4-15lw'].forEach((id, i) => {
    // into the houses once the French are out of them
    const m0 = Math.max(M(w, `15:${27 + i}`), b.minutes(b.last(id)!.t) + 0.5);
    walk(w, id, m0, w.spot(id, ([[2990, 2905], [3045, 2990], [3140, 3040]] as Vec[])[i]!, 120, 'garrison', 40), PACE.infantry, 'garrison', { facing: 120, state: 'engaged', morale: 55, note: i === 0 ? 'The Prussians in Möckern' : undefined });
  });
  // the French counter-attack with the 4e Marine: the Prussians are thrown out again
  for (const id of MOCK_4M) b.hold(id, '15:29', { src: s });
  stage(MOCK_4M[0]!, '15:30', '15:43', [3200, 2790]);
  stage(MOCK_4M[1]!, '15:30', '15:44', [3300, 2930]);
  stage(MOCK_4M[2]!, '15:31', '15:45', [3330, 2960]);
  melee(w, MOCK_4M[0]!, 'pr-i-advgd-1-brand', '15:46', '15:55', [3020, 2920], 70, { bOut: true, menA: [467, 400], menB: [440, 360], note: 'The 4e Marine retakes the village', aInto: vs(MOCK_4M[0]!, 0, 300) });
  melee(w, MOCK_4M[1]!, 'pr-i-advgd-2-14lw', '15:47', '15:56', [3080, 2995], 100, { bOut: true, menA: [468, 410], menB: [240, 190], aInto: vs(MOCK_4M[1]!, 1, 300) });
  melee(w, MOCK_4M[2]!, 'pr-i-advgd-4-15lw', '15:48', '15:57', [3145, 3060], 75, { bOut: true, menA: [448, 390], menB: [340, 280], aInto: vs(MOCK_4M[2]!, 2, 300) });
  // these three rally in the open ground west of the village, by the bend of the Elster
  const RALLY: Vec[] = [[2640, 2600], [2560, 2700], [2800, 2560]];
  ['pr-i-advgd-1-brand', 'pr-i-advgd-2-14lw', 'pr-i-advgd-4-15lw'].forEach((id, i) => {
    const out: Vec = i === 2 ? [2950, 2700] : staged.get(id)!;
    // (the first goes out by the north side of the village, clear of the fight of the second; the third by the
    // open ground north-east of it, clear of the 4e Marine in the houses)
    const exit: Vec | undefined = i === 0 ? [3000, 2860] : i === 2 ? [3170, 2830] : undefined;
    const m1 = exit ? walk(w, id, M(w, `15:5${5 + i}`) + 0.5, exit, PACE.infantry, 'column') : M(w, `15:5${5 + i}`) + 0.5;
    walk(w, id, m1, out, PACE.infantry, 'column', { facing: 300, state: 'rallying', morale: 40 });
    b.kf(id, `16:0${5 + i}`, { pos: RALLY[i]!, facing: 120, formation: 'column', state: 'rallying', confidence: ESTIMATED, src: s });
    b.hold(id, `16:3${i}`, { state: 'holding', morale: 50, src: s });
  });
  MOCK_4M.forEach((id, i) => {
    settle(w, id, `15:5${6 + i}`, { facing: 300, formation: 'garrison', state: 'engaged', morale: 60, note: i === 0 ? 'Möckern held again by the French' : undefined });
  });
  MOCK_37.forEach((id) => b.hold(id, '15:50', { state: 'holding', morale: 50, src: s }));

  // about 4.10 P.M. Mecklenburg's brigade goes with the bayonet for the French batteries before the centre; it is
  // driven off, but when ammunition wagons blow up among the guns the Prussians rush them, until Compans'
  // infantry falls on their left and drives them back
  mv(w, 'pr-i-2bde-mecklhus', '15:58', '16:08', [3150, 1800], 135, 'column', { state: 'holding', via: [[2730, 1640]] });
  mv(w, 'pr-i-2bde-1epr', '16:08', '16:26', [3530, 2090], 125, 'column');
  mv(w, 'pr-i-2bde-2epr', '16:12', '16:28', [3420, 2180], 125, 'column', { via: [[2950, 1850]] });
  mv(w, 'pr-i-2bde-2-6lw', '16:08', '16:27', [3320, 2280], 125, 'column');
  b.hold('pr-i-2bde-1epr', '16:30', { state: 'engaged', src: s, note: 'First rush on the guns driven off' });
  b.hold('pr-i-2bde-2epr', '16:30', { state: 'engaged', src: s });
  b.hold('pr-i-2bde-2-6lw', '16:30', { state: 'engaged', src: s });
  melee(w, 'pr-i-2bde-1epr', 'fr-vi-21div-art', '16:34', '16:41', [3640, 2330], 300, { menA: [1130, 1000], menB: [520, 420], note: 'Ammunition wagons blow up among the French guns; the Prussians rush the batteries' });
  for (const id of ['pr-i-2bde-2epr', 'pr-i-2bde-2-6lw']) b.hold(id, '16:33', { src: s });
  melee(w, 'fr-vi-20div-pelleport-2-32l', 'pr-i-2bde-2epr', '16:37', '16:46', [3720, 2170], 70, { menA: [500, 440], menB: [1100, 900], note: "Compans' infantry falls on the left of Mecklenburg's brigade" });
  b.kf('pr-i-2bde-2-6lw', '16:40', { pos: [3150, 2100], facing: 125, formation: 'column', state: 'rallying', morale: 45, confidence: ESTIMATED, src: s });
  for (const [id, p] of [['pr-i-2bde-1epr', [2900, 1700]], ['pr-i-2bde-2epr', [2840, 1760]], ['pr-i-2bde-2-6lw', [2780, 1820]]] as [string, Vec][]) {
    b.kf(id, '16:58', { pos: p, facing: 135, formation: 'column', state: 'rallying', morale: 40, confidence: ESTIMATED, src: s, waypoints: id.endsWith('2-6lw') ? [[3000, 1850]] : undefined, note: id.endsWith('1epr') ? "Mecklenburg's brigade driven back with heavy loss; the prince wounded" : undefined });
  }
  b.kf('fr-vi-21div-art', '16:42', { pos: [3700, 2380], facing: 300, formation: 'battery', state: 'engaged', morale: 50, confidence: ESTIMATED, src: s });
  mv(w, 'fr-vi-20div-pelleport-2-32l', '16:47', '16:58', [4110, 2537], 300, 'column', { state: 'holding' });

  // 5 P.M. Steinmetz (1st Brigade) goes forward with his right on Möckern; his first line, within 100 yards of the
  // enemy, breaks; the second holds. The advanced guard, rallied, drives the French out of Möckern for good
  const STEIN: [string, Vec][] = [['pr-i-1bde-13lw', [3450, 2400]], ['pr-i-1bde-silgren', [3250, 2250]], ['pr-i-1bde-1epgren', [3170, 2370]], ['pr-i-1bde-5lw', [3090, 2490]]];
  STEIN.forEach(([id, p], i) => mv(w, id, id.endsWith('silgren') ? '16:59' : `16:5${4 + i}`, `17:${15 + i}`, p, 120, 'column', { state: 'engaged', confidence: 'reconstructed', via: id.endsWith('5lw') ? [[2150, 1850], [2640, 1930]] : id.endsWith('silgren') ? [[2360, 1590], [2760, 1880]] : [[2640, 1930]], note: i === 0 ? "Steinmetz's brigade goes forward with its right on Möckern (the Silesian grenadiers once the East Prussian grenadiers have passed)" : undefined }));
  b.kf('pr-i-1bde-13lw', '17:22', { pos: [3300, 2600], facing: 300, formation: 'column', state: 'routed', morale: 20, confidence: ESTIMATED, src: s, note: 'The first line flees within 100 yards of the enemy; the second holds' });
  b.kf('pr-i-1bde-13lw', '17:36', { pos: [2800, 2650], facing: 120, formation: 'column', state: 'rallying', morale: 30, confidence: ESTIMATED, src: s });
  const ret: [string, string, Vec][] = [
    ['pr-i-advgd-1-brand', MOCK_4M[0]!, [2990, 2910]],
    ['pr-i-advgd-2-14lw', MOCK_4M[1]!, [3060, 2990]],
    ['pr-i-advgd-4-15lw', MOCK_4M[2]!, [3130, 3060]],
  ];
  ret.forEach(([a, f, near], i) => {
    mv(w, a, `16:5${i * 2}`, `17:0${2 + i}`, ([[2820, 2830], [2870, 2965], [3170, 2850]] as Vec[])[i]!, 120, 'column', { note: i === 0 ? 'The advanced guard, rallied, goes for Möckern once more' : undefined });
    melee(w, a, f, `17:0${5 + i}`, `17:1${5 + i}`, near, i === 2 ? 355 : 290, { bOut: true, menA: i === 0 ? [430, 360] : i === 1 ? [580, 500] : [490, 420], menB: i === 0 ? [390, 300] : i === 1 ? [400, 320] : [380, 300], aVia: i === 1 ? [[3004, 2980]] : undefined, note: i === 0 ? 'Möckern carried at last: the French driven out of the village' : undefined, aInto: vs(a, i, 120) });
    outOfVillage(w, f, `17:1${5 + i}`, ([[3420, 2900], [3460, 2985], [3480, 3080]] as Vec[])[i]!, 120, 'column', { morale: 30 });
    settle(w, a, `17:1${6 + i}`, { facing: 120, formation: 'garrison', state: 'holding', morale: 50 });
  });

  // Marmont himself leads infantry forward; Yorck launches his whole cavalry. Two battalions are ridden over,
  // Normann's and Lorge's cavalry swept away, the first echelon gets among the guns; the French yield 35 guns
  mv(w, 'fr-vi-20div-joubert-3-47', '17:12', '17:24', [3900, 2560], 300, 'column', { state: 'engaged', note: 'Marmont leads his infantry forward' });
  mv(w, 'fr-vi-20div-joubert-3-86', '17:12', '17:24', [3990, 2500], 300, 'column', { state: 'engaged' });
  // the reserve cavalry comes through the gap between Möckern and Steinmetz
  mv(w, 'pr-i-rescav-lithdr', '17:06', '17:22', [3600, 2120], 150, 'column', { state: 'forming-up', via: [[2300, 1850], [2600, 1900], [2900, 2080]] });
  mv(w, 'pr-i-rescav-1wprdr', '17:08', '17:24', [3720, 2050], 150, 'column', { state: 'forming-up', via: [[2300, 1850], [2600, 1900], [2900, 2080]] });
  // (the Lithuanian dragoons go round the north end of the 21st Division's guns, not through them)
  b.kf('pr-i-rescav-lithdr', '17:25:20', { pos: [3850, 2220], facing: 175, formation: 'column', state: 'forming-up', confidence: ESTIMATED, src: s });
  melee(w, 'pr-i-rescav-lithdr', 'fr-vi-20div-joubert-3-47', '17:27', '17:34', [3880, 2580], 330, { menA: [430, 390], menB: [420, 200], note: "Yorck's whole cavalry charges: two battalions are ridden over" });
  melee(w, 'pr-i-rescav-1wprdr', 'fr-vi-20div-joubert-3-86', '17:28', '17:35', [3970, 2520], 330, { menA: [290, 260], menB: [410, 190] });
  b.kf('pr-i-rescav-lithdr', '17:41', { pos: [3800, 2200], facing: 150, formation: 'column', state: 'rallying', morale: 55, confidence: ESTIMATED, src: s });
  b.kf('pr-i-rescav-1wprdr', '17:42', { pos: [3920, 2150], facing: 150, formation: 'column', state: 'rallying', morale: 55, confidence: ESTIMATED, src: s });
  // Normann's Württembergers, ordered to charge, refuse; they and Lorge's cavalry are swept away in the rout
  // (which Prussian squadrons met them is not recorded: they are shown giving way, not in contact)
  for (const id of [...w.leaves('fr-vi-5lcd'), ...w.leaves('fr-vi-25lcb')]) {
    const p0 = pos(w, id);
    mv(w, id, '17:34', '17:52', [p0[0] + 700, p0[1] + 600], 120, id.endsWith('art') ? 'battery' : 'column', { state: 'marching', morale: 30, note: id === 'fr-vi-25lcb-2chl' ? "Normann's cavalry, ordered to charge, refuses, and is swept away with Lorge's" : undefined });
  }
  // the first echelon among the guns
  mv(w, 'pr-i-2bde-mecklhus', '17:10', '17:26', [3400, 2110], 150, 'column', { state: 'forming-up' });
  melee(w, 'pr-i-2bde-mecklhus', 'fr-vi-21div-art', '17:33', '17:40', [3700, 2400], 330, { menA: [550, 480], menB: [420, 150], note: 'The first echelon of the Prussian cavalry gets among the guns' });
  b.kf('fr-vi-21div-art', '17:42', { state: 'routed', morale: 5, men: 120, confidence: ESTIMATED, src: s, note: 'The guns lost (the French yield 35 guns at Möckern)' });

  // nightfall: the French left falls back over the brook towards Gohlis, the right in good order on Eutritzsch,
  // followed by Horn and Hünerbein. The Prussians bivouac on the field, their right just south of Möckern
  shift(w, w.leaves('fr-vi-21div'), '17:44', '18:00', [1000, 900], { state: 'marching', morale: 30, facing: 300, note: 'The left of the VI Corps falls back across the brook towards Gohlis' });
  const RIDDEN = ['fr-vi-20div-joubert-3-47', 'fr-vi-20div-joubert-3-86'];
  shift(w, RIDDEN, '17:40', '17:58', [500, 700], { state: 'routed', morale: 15, facing: 120 });
  shift(w, [...w.leaves('fr-vi-20div').filter((id) => !RIDDEN.includes(id)), 'fr-vi-res'], '17:42', '18:00', [700, 500], { state: 'marching', morale: 45, facing: 300, note: 'The right of the VI Corps retreats in good order on Eutritzsch' });
  shift(w, w.leaves('fr-vi-22div'), '17:40', '18:00', [400, 300], { state: 'holding', morale: 55, facing: 310 });
  w.ghold('pr-i-advgd', '17:45', { src: s });
  w.ghold('pr-i-rescav', '17:40', { src: s });
  w.gmarch('pr-i-7bde', '17:30', '18:00', [], P(4200, 2050, 120, 'column', { cavBack: 140 }), { state: 'holding', src: s, note: 'Horn follows the retreating French right towards Eutritzsch' }, false);
  w.gmarch('pr-i-8bde', '17:30', '18:00', [], P(4900, 1800, 130, 'column', { cavBack: 140 }), { state: 'holding', src: s, note: 'Hünerbein follows; the Prussian left bivouacs before Eutritzsch' }, false);
  void dist;
}

// ---------------------------------------------------------------------------------------------------------
// Wiederitzsch: Langeron against Dombrowski; Delmas comes in with the trains (Petre p. 345)
// ---------------------------------------------------------------------------------------------------------

function wiederitzsch(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  const WD: Vec = [5755, 510];
  // Dombrowski's Poles hold Gross and Klein Wiederitzsch
  intoVillage(w, 'fr-27div-zoltowski', '12:40', w.spot('fr-27div-zoltowski', WD, 330, 'garrison', 60), 330, { state: 'holding', note: "Zoltowski's brigade in Gross Wiederitzsch (Petre: Gross and Klein Wiederitzsch held by Dombrowski's Poles)" });

  // Langeron's advanced guard (Rudzevich) and Kapzewitch's X Corps come down from Radefeld (enter by the north edge)
  column(w, [
    { g: 'ru-langeron-advgd', to: P(5150, 420, 110, 'column', { gap: 25, cavBack: 130 }), note: "Langeron's advanced guard (Rudzevich), ordered by Blücher to clear Wiederitzsch" },
    { g: 'ru-langeron-x', to: P(4800, 750, 100, 'column', { gap: 30, artAhead: -200 }), note: "Kapzewitch's X Corps" },
  ], [[4500, 30], [4700, 150]], '13:15', 70, { enter: true, confidence: 'reconstructed' });

  // 2 P.M., with the first attack on Möckern: the advanced guard goes for the Poles in Wiederitzsch
  const z = 'fr-27div-zoltowski';
  mv(w, 'ru-langeron-advgd-inf-7j', '13:52', '14:02', [5560, 380], 120, 'column', { state: 'engaged' });
  mv(w, 'ru-langeron-advgd-inf-12j', '14:08', '14:20', [5520, 470], 110, 'column', { state: 'engaged' });
  mv(w, 'ru-langeron-advgd-inf-48j', '14:28', '14:38', [5520, 330], 120, 'column', { state: 'engaged' });
  melee(w, 'ru-langeron-advgd-inf-7j', z, '14:05', '14:18', [5660, 440], 300, { menA: [489, 380], menB: [1300, 1170], note: 'The fighting between the Poles and their hereditary enemies is of the most desperate character' });
  b.kf('ru-langeron-advgd-inf-7j', '14:26', { pos: [5450, 300], facing: 120, formation: 'column', state: 'rallying', morale: 45, confidence: ESTIMATED, src: s });
  melee(w, 'ru-langeron-advgd-inf-12j', z, '14:24', '14:40', [5700, 500], 280, { menA: [505, 400], menB: [1170, 1050] });
  melee(w, 'ru-langeron-advgd-inf-48j', z, '14:48', '15:00', [5720, 480], 330, { bOut: true, menA: [913, 800], menB: [1050, 900], note: 'About 3 P.M. Dombrowski is driven back on Eutritzsch', aInto: w.spot('ru-langeron-advgd-inf-48j', WD, 150, 'garrison', 60) });
  b.kf('ru-langeron-advgd-inf-12j', '14:47', { pos: [5400, 540], facing: 120, formation: 'column', state: 'rallying', morale: 50, confidence: ESTIMATED, src: s });
  outOfVillage(w, z, '15:00', [5900, 690], 150, 'column', { state: 'marching', morale: 35 });
  b.kf(z, '15:14', { pos: [5800, 1550], facing: 330, formation: 'column', state: 'rallying', confidence: ESTIMATED, src: s });
  settle(w, 'ru-langeron-advgd-inf-48j', '15:01', { facing: 150, formation: 'garrison', state: 'holding' });

  // Fournier's cavalry and half of Defrance's division charge: Kapzewitch's battalions in the open form square
  const X1 = 'ru-langeron-x-22div-1bde-vyatka';
  const X2 = 'ru-langeron-x-22div-1bde-staroskol';
  w.ghold('ru-langeron-x', '14:30', { src: s });
  mv(w, X1, '14:35', '14:55', [5300, 800], 110, 'column', { state: 'engaged', note: "Kapzewitch's division comes up beside the advanced guard" });
  mv(w, X2, '14:35', '14:57', [5330, 960], 110, 'column', { state: 'engaged' });
  const F = w.leaves('fr-iii-6lcd').filter((id) => !id.endsWith('art'));
  const A = ['fr-iii-axamitowsky-5dr', 'fr-iii-axamitowsky-14dr', 'fr-iii-axamitowsky-12dr'];
  shift(w, w.leaves('fr-iii-6lcd'), '14:45', '15:00', [-350, -300], { state: 'forming-up', facing: 300 });
  shift(w, A, '14:35', '15:00', [-2300, -150], { state: 'forming-up', facing: 300, note: "Half of Defrance's division joins Fournier", via: [[-500, -350], [-1900, -350]] });
  // the westernmost squadrons of each go in
  const west = (ids: string[]) => [...ids].sort((p, q) => pos(w, p)[0] - pos(w, q)[0]);
  const [f0, f1] = west(F) as [string, string];
  const a0 = west(A)[0]!;
  charge(w, f0, X1, '15:06', '15:15', 120, pos(w, f0), { note: "Fournier's cavalry charges; Kapzewitch's battalions form square", noteT: 'Square against Fournier' });
  // (the second comes back round the south of the first, already back in its place)
  charge(w, f1, X2, '15:07', '15:20', 100, pos(w, f1), { via: [[5960, 1080], [6085, 1070]] });
  charge(w, a0, X2, '15:09', '15:19', 140, pos(w, a0));
  // the rallied Poles retake Wiederitzsch
  melee(w, z, 'ru-langeron-advgd-inf-48j', '15:22', '15:32', [5650, 580], 150, { menA: [900, 820], menB: [800, 690], note: 'The rallied Poles eject Kapzewitch from Wiederitzsch', aInto: w.spot(z, WD, 330, 'garrison', 60), bBack: [5560, 470] });
  b.kf('ru-langeron-advgd-inf-48j', '15:40', { pos: [5330, 320], facing: 120, formation: 'column', state: 'rallying', morale: 40, confidence: ESTIMATED, src: s });
  settle(w, z, '15:33', { facing: 330, formation: 'garrison', state: 'engaged', morale: 50 });
  // again Kapzewitch takes it and drives the Poles in disorder on Eutritzsch
  mv(w, X1, '15:20', '15:38', [5480, 520], 110, 'column', { state: 'engaged' });
  melee(w, X1, z, '15:42', '15:54', [5720, 500], 290, { bOut: true, menA: [800, 700], menB: [820, 700], note: 'Kapzewitch takes Wiederitzsch again', aInto: w.spot(X1, WD, 150, 'garrison', 60) });
  outOfVillage(w, z, '15:54', [5950, 780], 150, 'column', { state: 'routed', morale: 20, via: [[5797, 649]] });
  b.kf(z, '16:20', { pos: [6400, 2450], facing: 330, waypoints: [[5850, 1100]], formation: 'column', state: 'rallying', morale: 30, confidence: ESTIMATED, src: s, note: 'The Poles driven in disorder on Eutritzsch' });
  settle(w, X1, '15:55', { facing: 150, formation: 'garrison', state: 'holding' });
  w.ghold('fr-27div', '16:15', { src: s, except: [z] });
  w.gmarch('fr-27div', '16:20', '16:40', [], P(6600, 2250, 330, 'column', { gap: 40, artAhead: -80 }), { state: 'rallying', src: s, except: [z] }, false);
  for (const id of [...F, ...A]) b.hold(id, '15:50', { src: s });
  shift(w, A, '15:55', '16:15', [2300, 150], { state: 'holding', facing: 300, via: [[400, -200], [1800, -200]] });
  shift(w, w.leaves('fr-iii-6lcd'), '16:06', '16:26', [900, 700], { state: 'holding', facing: 300 });

  // Delmas' division comes in by the road from Eilenburg, escorting the parks and baggage; Kapzewitch takes it for
  // a whole corps and retires to the birch wood north-east of Wiederitzsch; Olsufiev (IX Corps) deploys against it
  column(w, [{ g: 'fr-iii-9div', to: P(8600, 1050, 290, 'column', { gap: 35, artAhead: -90 }), note: "Delmas' division (4,700 men) escorting the parks and baggage by the road from Eilenburg" }], [[11300, 30], [10900, 600], [9700, 900]], '15:05', 75, { enter: true, confidence: 'reconstructed' });
  const WOOD: Vec = [6650, 260];
  w.ghold('ru-langeron-x', '16:00', { src: s, except: [X1, X2] });
  w.gmarch('ru-langeron-x', '16:02', '16:30', [[4880, 280], [5250, 150], [6000, 150]], P(6500, 330, 110, 'column', { gap: 25 }), { state: 'holding', src: s, except: [X1, X2, 'ru-langeron-x-art'], note: 'Kapzewitch, taking Delmas for a whole corps, retires to the birch wood north-east of Wiederitzsch' }, false);
  column(w, [{ g: 'ru-langeron-ix', to: P(7300, 950, 95, 'column', { gap: 30, artAhead: 100 }), note: "Olsufiev's IX Corps deploys against Delmas" }], [[6900, 30], [7000, 500]], '15:50', 70, { enter: true, confidence: 'reconstructed' });
  // a detachment sent by Delmas to cover his right takes the wood, and is driven out with the loss of a standard
  const D = 'fr-iii-9div-esteve-2prov';
  b.hold(D, '16:25', { src: s });
  mv(w, D, '16:20', '16:42', [7100, 260], 270, 'column', { state: 'engaged', note: "Delmas' detachment sent to cover his right", via: [[8100, 250]] });
  const XW = 'ru-langeron-x-8div-2bde-37j';
  melee(w, D, XW, '16:46', '16:56', WOOD, 90, { menA: [624, 560], menB: [514, 430], note: 'The detachment takes the wood' });
  b.kf(XW, '17:02', { pos: [6250, 250], facing: 110, formation: 'column', state: 'rallying', morale: 40, confidence: ESTIMATED, src: s });
  const IX1 = 'ru-langeron-ix-9div-1bde-nasheburg';
  b.hold(IX1, '16:50', { src: s });
  melee(w, IX1, D, '17:02', '17:12', WOOD, 120, { menA: [638, 580], menB: [560, 380], note: 'Driven out again with the loss of a standard' });
  b.kf(D, '17:28', { pos: [8100, 600], facing: 290, waypoints: [[7500, 250]], formation: 'column', state: 'marching', morale: 25, confidence: ESTIMATED, src: s });
  b.kf(IX1, '17:25', { pos: [7100, 450], facing: 110, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s });
  // Delmas, his line split in two, retires over the Partha, losing many wagons to the pursuing cavalry
  w.ghold('fr-iii-9div', '17:08', { src: s, except: [D] });
  const DELMAS_POSE = P(9850, 2550, 300, 'column', { gap: 35, artAhead: -90 });
  xgroup(w, 'fr-iii-9div', '17:10', [[9500, 1400], [9560, 1900]], DELMAS_POSE, 90, { state: 'marching', morale: 35, note: 'Delmas retires over the Partha', gap: 2, burst: 300, except: [D] });
  w.xmarch(D, M(w, '17:29'), [[9500, 1400], [9560, 1900], [9680, 2400], [9690, 2660]], 110, { facing: 300, formation: 'column', state: 'marching', morale: 25, confidence: ESTIMATED, src: s }, 300);
}

// ---------------------------------------------------------------------------------------------------------
// Lindenau: Gyulai against Arrighi, then Bertrand (Petre pp. 340-341)
// ---------------------------------------------------------------------------------------------------------

/** Bertrand's road from the north of the city to Lindenau: west over the Partha, through the Rosental meadows
 * to the causeway west of the Elster mills, and along it over the Elster and the Luppe branches. */
const LINDENAU_ROAD: Vec[] = [[5300, 4930], [4900, 5400], [4850, 5900], [4822, 6010], [4300, 6150], [3800, 6250], [3400, 6200], [2800, 6150]];

function lindenau(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  // the second Austrian attack gets into Lindenau, takes two guns, spikes them and is forced out again
  const j1 = 'au-1lt-hhomburg-j1';
  const pv = 'fr-margaron-bertrand-1prov';
  mv(w, j1, '12:01', '12:12', [2700, 6200], 160, 'column', { state: 'engaged', confidence: 'reconstructed', via: [[2650, 5920]], note: 'Hessen-Homburg attacks Lindenau again, through the ditches and branches of the Luppe' });
  b.hold(pv, '12:08', { src: s });
  b.kf(pv, '12:10', { formation: 'column', confidence: ESTIMATED, src: s });
  melee(w, j1, pv, '12:16', '12:28', [2720, 6520], 330, { menA: [850, 700], menB: [1942, 1800], note: 'The Austrians capture two guns, but must abandon them, after spiking them, as they are once more forced from the village', aBack: [2720, 5950], bBack: [2560, 6560] });
  b.kf(j1, '12:45', { pos: [2450, 5700], facing: 160, formation: 'column', state: 'marching', morale: 35, confidence: ESTIMATED, src: s });
  b.kf(pv, '12:40', { pos: [2307, 6667], facing: 270, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s });
  b.kf(pv, '12:42', { formation: 'line', confidence: ESTIMATED, src: s });
  // Hessen-Homburg retires to the heights west of Leutzsch, skirmishers in the Luppe meadows
  w.ghold('au-1lt-hhomburg', '12:50', { src: s });
  w.gmarch('au-1lt-hhomburg', '12:55', '13:30', [], P(1250, 4850, 120, 'column', { gap: 40, artAhead: 60, cavBack: 100 }), { state: 'holding', morale: 50, src: s, confidence: 'reconstructed', note: 'The Hessen-Homburg division retires to the heights west of Leutzsch', waypoints: [[1950, 5100]] }, false);

  // Bertrand, called to Lindenau by Arrighi, brings Morand's and Fontanelli's divisions and the corps guns
  xgroup(w, 'fr-iv-15div', '12:01', LINDENAU_ROAD, P(2550, 5950, 300, 'column', { gap: 30, artAhead: -110 }), 65, { note: "Bertrand turns towards Lindenau with Fontanelli's division", gap: 4, farFirst: true });
  xgroup(w, 'fr-iv-12div', '12:30', [...LINDENAU_ROAD, [2590, 6300], [2570, 6850], [2850, 6930]], P(2980, 7120, 200, 'column', { gap: 40, artAhead: -120 }), 65, { note: "Morand's division; Bertrand joins Arrighi as the Austrians are finally ejected from Lindenau", gap: 4, order: ['fr-iv-12div-hulot', 'fr-iv-12div-toussaint', 'fr-iv-12div-belair'] });
  xgroup(w, 'fr-iv-12div', '12:52', [...LINDENAU_ROAD, [2590, 6300], [2570, 6850], [2850, 6930]], P(2980, 7120, 200, 'column', { gap: 40, artAhead: -120 }), 65, { order: ['fr-iv-12div-art'] });
  xgroup(w, 'fr-iv-res', '13:08', [...LINDENAU_ROAD, [2660, 6300]], P(2440, 6600, 270, 'battery'), 65, {});

  // after the bells of Leipzig, Bertrand advances on Klein Zschocher under a furious artillery fire from beyond the
  // river; twice he attacks the village, twice Czollich's brigade, reinforced by a battalion, repulses him
  const KZ = 'au-iii-phhomburg-csollich-kottulinsky';
  const KA = 'au-iii-phhomburg-csollich-kaiser';
  const T = 'fr-iv-12div-toussaint';
  const H = 'fr-iv-12div-hulot';
  mv(w, T, '15:00', '15:25', [2800, 8250], 220, 'column', { state: 'engaged', confidence: 'reconstructed', via: [[2950, 7500]], note: 'After the bells of Leipzig announce the victory in the south, Bertrand advances on Klein Zschocher' });
  melee(w, T, KZ, '15:34', '15:46', [2430, 8900], 40, { menA: [1544, 1350], menB: [2214, 2050], note: 'First attack on Klein Zschocher repulsed by Czollich' });
  b.kf(T, '16:00', { pos: [2850, 8100], facing: 220, formation: 'column', state: 'rallying', morale: 40, confidence: ESTIMATED, src: s });
  b.kf(KZ, '15:48', { pos: pos(w, KZ), formation: 'garrison', state: 'holding', confidence: ESTIMATED, src: s });
  mv(w, H, '15:30', '16:00', [2700, 8150], 220, 'column', { state: 'engaged', via: [[2800, 7500]] });
  b.hold(KA, '16:05', { src: s });
  melee(w, H, KA, '16:14', '16:28', [2400, 8560], 60, { menA: [2317, 2050], menB: [1588, 1380], note: 'Second attack: Czollich, reinforced by a battalion and some Cossacks, repulses it' });
  b.kf(H, '16:45', { pos: [2750, 7950], facing: 220, formation: 'column', state: 'rallying', morale: 40, confidence: ESTIMATED, src: s });
  b.kf(KA, '16:40', { pos: [2283, 8577], facing: 40, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s });
  mv(w, T, '16:30', '16:55', [2950, 7300], 220, 'column', { state: 'holding' });
  mv(w, H, '16:50', '17:15', [2780, 7600], 220, 'column', { state: 'holding', note: 'After this the action is confined to artillery fire till evening' });

  // evening: Gyulai withdraws his main body towards Markranstädt, keeping posts in Klein Zschocher, Schönau and Leutzsch
  const main = ['au-iii-crenneville', 'au-iii-murray-lamezan', 'au-iii-phhomburg-grimmer'];
  for (const g of main) w.ghold(g, '17:10', { src: s });
  shift(w, [...main.flatMap((g) => w.leaves(g)), 'au-iii-res'], '17:15', '18:00', [-800, 0], { state: 'marching', note: 'Gyulai withdraws his main body towards Markranstädt, keeping advanced posts in Klein Zschocher, Schönau and Leutzsch' });
  shift(w, w.leaves('au-iii-murray-weigl'), '17:20', '18:00', [-550, 0], { state: 'marching' });
}

// ---------------------------------------------------------------------------------------------------------
// The east: Macdonald storms the Kolmberg, Lauriston retakes Liebertwolkwitz, Seifertshain and the Nieder Holz
// (Petre pp. 335-338)
// ---------------------------------------------------------------------------------------------------------

function east(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  // Charpentier's division goes for the Kolmberg; a moment's hesitation before the artillery, then a rush
  const C22 = 'fr-xi-36div-charras-22l';
  const C10 = 'fr-xi-36div-charras-10';
  const M3 = 'fr-xi-36div-meunier-3l';
  const M14 = 'fr-xi-36div-meunier-14l';
  mv(w, C22, '12:04', '12:15', [13120, 11830], 135, 'column', { state: 'engaged', confidence: 'reconstructed', via: [[12700, 11750]], note: "Macdonald himself goes with Charpentier's division against the Kolmberg" });
  mv(w, C10, '12:00', '12:13', [13010, 11930], 135, 'column', { state: 'engaged' });
  mv(w, M3, '12:00', '12:14', [13400, 11780], 160, 'column', { state: 'engaged' });
  mv(w, M14, '12:00', '12:14', [13290, 11700], 160, 'column', { state: 'engaged' });
  melee(w, C22, 'au-iv-hohenlohe-splenyi-wurttemberg', '12:18', '12:28', [13320, 12000], 315, { menA: [1060, 960], menB: [1100, 900], note: 'After a moment\'s hesitation before the artillery fire, the Kolmberg is carried with a rush; Klenau narrowly escapes capture, his horse killed' });
  melee(w, M3, 'au-iv-hohenlohe-splenyi-bty', '12:19', '12:26', [13470, 12090], 345, { menA: [1050, 1000], note: 'Four guns taken in the Swedish redoubt' });
  b.kf('au-iv-hohenlohe-splenyi-wurttemberg', '12:36', { pos: [14350, 12150], facing: 300, formation: 'column', state: 'routed', morale: 20, confidence: ESTIMATED, src: s, waypoints: [[13500, 11960]] });
  b.kf('au-iv-hohenlohe-splenyi-bty', '12:45', { pos: [14250, 11900], facing: 300, formation: 'battery', state: 'marching', morale: 30, men: 120, confidence: ESTIMATED, src: s });
  b.kf(C22, '12:40', { pos: [13330, 12060], facing: 135, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s, note: 'Charpentier on the Kolmberg' });
  b.kf(M3, '12:31', { pos: [13750, 11950], facing: 135, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s });
  mv(w, C10, '12:30', '12:42', [13230, 12150], 135, 'column', { state: 'holding' });
  // Schäfer's reserve brigade, led forward by Toll, breaks and flees for Fuchshain when only one battalion is engaged
  melee(w, M14, 'au-iv-hohenlohe-schaffer-zach', '12:36', '12:43', [13800, 12450], 300, { menA: [1080, 1000], menB: [1600, 1450], note: "Schäfer's reserve brigade, led forward by Toll, breaks and flees when only one battalion has come into action" });
  shift(w, ['au-iv-hohenlohe-schaffer-zach', 'au-iv-hohenlohe-schaffer-jcolloredo'], '12:44', '13:25', [1900, 900], { state: 'routed', morale: 15, facing: 120, note: "Schäfer's brigade makes for Fuchshain", via: [[100, 450]] });
  // the French take guns at the southern foot of the knoll; four squadrons of Ziethen's cavalry recapture three
  melee(w, M3, 'au-iv-hohenlohe-schaffer-bty', '12:50', '12:56', [14040, 12640], 300, { menB: [150, 110] });
  const NM = 'pr-ii-11bde-neumark';
  // (from the north-east, clear of the lost guns at the foot of the knoll)
  mv(w, NM, '12:28', '12:52', [14650, 12850], 300, 'column', { state: 'forming-up', note: "Four squadrons of Ziethen's cavalry", via: [[15350, 15780], [14700, 15720]] });
  melee(w, NM, M3, '12:59', '13:05', [14060, 12700], 40, { menA: [600, 520], menB: [1000, 900], note: "A gallant charge by four squadrons of Ziethen's cavalry recaptures three guns taken at the southern foot of the knoll" });
  b.kf('au-iv-hohenlohe-schaffer-bty', '13:20', { pos: [14700, 13500], facing: 300, formation: 'battery', state: 'marching', morale: 35, men: 100, confidence: ESTIMATED, src: s });
  b.kf(NM, '13:22', { pos: [14550, 13750], facing: 330, formation: 'column', state: 'rallying', confidence: ESTIMATED, src: s });
  b.kf(M3, '13:15', { pos: [13560, 12200], facing: 135, formation: 'column', state: 'holding', morale: 55, confidence: ESTIMATED, src: s, waypoints: [[13600, 12450]] });
  b.kf(M14, '13:00', { pos: [13700, 12300], facing: 135, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s });
  mv(w, 'fr-xi-36div-art', '12:20', '12:45', [13150, 12250], 135, 'battery', { state: 'engaged' });

  // Klenau's troops take post in Seifertshain; Mayer's reserve comes up behind
  const SF: Vec = [15563, 11973];
  w.ghold('au-iv-mayer-best', '13:30', { src: s });
  mv(w, 'au-iv-mayer-best-kerpen', '13:35', '14:35', [15500, 12250], 0, 'column', { state: 'marching' });
  intoVillage(w, 'au-iv-mayer-best-kerpen', '14:40', w.spot('au-iv-mayer-best-kerpen', SF, 300, 'garrison', 60), 300, { state: 'holding', note: 'Seifertshain held by Klenau (which battalions is not recorded)' });
  mv(w, 'au-iv-mayer-best-ehkarl', '13:38', '14:40', [15800, 12350], 330, 'column', { state: 'holding' });
  mv(w, 'au-iv-mayer-best-bty', '13:40', '14:45', [15400, 12450], 330, 'battery', { state: 'engaged' });
  shift(w, w.leaves('au-iv-mayer-abele'), '14:00', '15:30', [-100, -2450], { state: 'holding', facing: 330 });

  // Macdonald's turning movement: Ledru on Seifertshain, Gérard with Sebastiani on Klein Pösna
  shift(w, w.leaves('fr-xi-31div'), '14:20', '15:20', [1250, 1050], { state: 'forming-up', facing: 135, note: "Ledru's division moves on Seifertshain" });
  shift(w, w.leaves('fr-xi-35div'), '15:00', '15:50', [1900, -800], { state: 'holding', facing: 90, note: "Gérard's division occupies Klein Pösna with Sebastiani" });
  // 4 P.M. Ledru attacks Seifertshain; at 5 P.M. it has been stormed and retaken several times
  const F11 = 'fr-xi-31div-fressinet-11';
  const H8 = 'fr-xi-31div-henin-8westph';
  const KO = 'au-iv-mayer-abele-koburg';
  melee(w, F11, 'au-iv-mayer-best-kerpen', '16:05', '16:17', [15480, 11900], 300, { bOut: true, menA: [700, 600], menB: [600, 480], note: 'Ledru attacks Seifertshain (4 P.M.)', aInto: w.spot(F11, SF, 135, 'garrison', 60) });
  outOfVillage(w, 'au-iv-mayer-best-kerpen', '16:17', [15700, 12250], 300, 'column', { morale: 35 });
  melee(w, KO, F11, '16:32', '16:44', [15620, 12050], 150, { bOut: true, menA: [900, 780], menB: [600, 500], note: 'Seifertshain retaken', aInto: w.spot(KO, SF, 330, 'garrison', 60) });
  outOfVillage(w, F11, '16:44', [14900, 11960], 135, 'column', { morale: 35 });
  melee(w, H8, KO, '16:56', '17:08', [15500, 11880], 330, { bOut: true, menA: [800, 680], menB: [780, 650], note: 'At 5 P.M. Seifertshain has been stormed and retaken several times' });
  outOfVillage(w, KO, '17:08', [15850, 12200], 330, 'column', { morale: 35 });
  // as darkness falls Ledru retires towards Marchand on the Kolmberg
  shift(w, w.leaves('fr-xi-31div').filter((id) => !id.endsWith('art')), '17:35', '18:00', [-900, -400], { state: 'marching', facing: 300, note: 'As darkness falls Ledru retires towards Marchand on the Kolmberg' });
  shift(w, ['fr-xi-31div-art'], '17:35', '18:00', [-900, -400], { state: 'marching' });
  intoVillage(w, KO, '17:50', w.spot(KO, SF, 330, 'garrison', 60), 330, { state: 'holding', morale: 45 });
  shift(w, w.leaves('fr-xi-39div'), '15:35', '16:15', [500, 900], { state: 'holding', note: 'Marchand in reserve on the Kolmberg' });
}

// ---------------------------------------------------------------------------------------------------------
// The centre-left: Lauriston retakes Liebertwolkwitz; Ziethen in Gross Pösna; Maison at Güldengossa; Charpentier
// and Mortier against the Nieder and Ober Holz (Petre pp. 336-338)
// ---------------------------------------------------------------------------------------------------------

function lauriston(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  const LW: Vec = [11518, 12903];
  // Lauriston drives the Austrians in Liebertwolkwitz back on Gross Pösna
  const S3 = 'fr-v-16div-simmer-3-154';
  const M153 = 'fr-v-16div-simmer-2-154';
  const WI = 'au-iv-mohr-paumgarten-wallachill';
  const W1 = 'au-iv-mohr-paumgarten-wallach1';
  mv(w, M153, '12:24', '12:34', [12000, 12950], 280, 'column', { state: 'engaged' });
  melee(w, S3, WI, '12:36', '12:46', [11760, 12880], 60, { bOut: true, menA: [400, 340], menB: [900, 780], note: 'Lauriston retakes Liebertwolkwitz', aInto: w.spot(S3, [11760, 12880], 60, 'garrison', 40, 340) });
  melee(w, M153, W1, '12:38', '12:48', [11700, 13060], 100, { bOut: true, menA: [400, 340], menB: [900, 760], aInto: w.spot(M153, [11620, 13060], 280, 'garrison', 80, 340) });
  outOfVillage(w, WI, '12:46', [11950, 13250], 120, 'column', { state: 'marching', morale: 35 });
  outOfVillage(w, W1, '12:48', [11800, 13400], 120, 'column', { state: 'marching', morale: 35 });
  // Mohr goes back on Gross Pösna and into the Nieder Holz
  const MOHR = w.leaves('au-iv-mohr-paumgarten');
  shift(w, MOHR.filter((id) => id !== WI && id !== W1), '12:52', '13:40', [600, 1900], { state: 'holding', facing: 330, note: 'The Austrians driven from Liebertwolkwitz fall back on Gross Pösna and the Nieder Holz' });
  b.kf(WI, '13:45', { pos: [13300, 15000], facing: 330, formation: 'column', state: 'holding', morale: 45, confidence: ESTIMATED, src: s });
  b.kf(W1, '13:48', { pos: [13150, 15150], facing: 330, formation: 'column', state: 'holding', morale: 45, confidence: ESTIMATED, src: s });
  // Gortchakow retires to the line Güldengossa - University Wood; Ziethen holds Gross Pösna
  shift(w, w.leaves('ru-witt-i-5div'), '13:00', '13:40', [800, 1000], { state: 'holding', facing: 330, note: 'Gortchakow retires to the line Güldengossa - University Wood' });
  shift(w, w.leaves('ru-witt-pahlen-rudinger'), '13:40', '14:20', [-350, 3350], { state: 'holding', facing: 0, note: 'Pahlen follows suit' });
  const GP: Vec = [14333, 14491];
  const Z = w.leaves('pr-ii-11bde').filter((id) => id !== 'pr-ii-11bde-neumark');
  mv(w, 'pr-ii-11bde-10res', '13:15', '13:50', [14500, 14700], 300, 'column', { state: 'marching' });
  mv(w, 'pr-ii-11bde-1sil', '13:15', '13:53', [14420, 14820], 300, 'column', { state: 'marching' });
  intoVillage(w, 'pr-ii-11bde-10res', '13:55', w.spot('pr-ii-11bde-10res', GP, 300, 'garrison', 80), 300, { note: 'Ziethen holds Gross Pösna' });
  intoVillage(w, 'pr-ii-11bde-1sil', '13:58', w.spot('pr-ii-11bde-1sil', [14250, 14600], 300, 'garrison', 80), 300, {});
  shift(w, Z.filter((id) => !id.endsWith('10res') && !id.endsWith('1sil')), '13:30', '14:05', [-500, -650], { state: 'holding', facing: 330 });
  shift(w, ['pr-ii-11bde-neumark', 'au-iv-hohenlohe-schaffer-bty'], '13:40', '14:10', [400, 400], { state: 'holding', facing: 330 });

  // the general advance just after 2 P.M.: Maison (16th Division) leads Lauriston's advance on Güldengossa round
  // the east end of Drouot's battery; the 10th Division follows on his left; the 19th stays behind the guns
  const GG: Vec = [10315, 15778];
  const MAISON = w.leaves('fr-v-16div').filter((id) => ![S3, M153, 'fr-v-16div-mandeville-3-152', 'fr-v-16div-art'].includes(id));
  shift(w, MAISON, '14:05', '14:50', [-400, 2350], { state: 'marching', via: [[800, 200], [1000, 1500]], note: "Maison leads Lauriston's advance on Güldengossa" });
  shift(w, [...w.leaves('fr-v-10div').filter((id) => !id.endsWith('art')), 'fr-v-16div-art'], '14:50', '15:30', [900, 1250], { state: 'holding', via: [[500, 400], [1450, 700]] });
  // Pirch's brigade has gone back into Güldengossa
  mv(w, 'pr-ii-10bde-2wpr', '13:15', '13:45', [10300, 15350], 200, 'column', { state: 'marching' });
  mv(w, 'pr-ii-10bde-7res', '13:15', '13:48', [10550, 15400], 200, 'column', { state: 'marching' });
  intoVillage(w, 'pr-ii-10bde-2wpr', '13:50', w.spot('pr-ii-10bde-2wpr', GG, 0, 'garrison', 80), 0, { note: 'Pirch\'s brigade holds Güldengossa' });
  intoVillage(w, 'pr-ii-10bde-7res', '13:55', w.spot('pr-ii-10bde-7res', [10450, 15650], 0, 'garrison', 80), 0, {});
  for (const [id, p] of [['pr-ii-10bde-9lw', [10600, 16050]], ['pr-ii-10bde-fb', [10650, 15800]], ['pr-ii-10bde-lwcav', [10750, 16200]]] as [string, Vec][]) mv(w, id, '13:30', '14:00', p, 0, id.endsWith('fb') ? 'battery' : 'column', { state: 'holding' });
  // the Prussian Guard marches on Güldengossa
  column(w, [
    { g: 'pr-guard-inf', to: P(10950, 16700, 0, 'column', { gap: 30, artAhead: -80 }), note: 'The Prussian Guards march on Güldengossa' },
    { g: 'pr-guard-cav', to: P(11300, 17350, 0, 'column', { gap: 30 }) },
  ], [[10900, 17960], [10900, 17500]], '15:05', 75, { enter: true, confidence: 'reconstructed' });
  // 4 P.M. Maison gets into Güldengossa, but is driven out by the reinforcements in such disorder that nothing more
  // can be done; he is badly wounded
  const MA = 'fr-v-16div-mandeville-1-152';
  const MB = 'fr-v-16div-mandeville-2-152';
  melee(w, MA, 'pr-ii-10bde-2wpr', '16:02', '16:12', [10300, 15600], 20, { bOut: true, menA: [500, 420], menB: [1800, 1500], note: 'Maison gets into Güldengossa', aInto: w.spot(MA, GG, 200, 'garrison', 80, 420) });
  melee(w, MB, 'pr-ii-10bde-7res', '16:04', '16:14', [10500, 15560], 30, { bOut: true, menA: [480, 400], menB: [1200, 1000], aInto: w.spot(MB, [10450, 15650], 200, 'garrison', 80, 400) });
  outOfVillage(w, 'pr-ii-10bde-2wpr', '16:12', [10000, 16050], 0, 'column', { morale: 35 });
  outOfVillage(w, 'pr-ii-10bde-7res', '16:14', [10150, 16250], 0, 'column', { morale: 35 });
  melee(w, 'pr-guard-inf-1-1gzf', MA, '16:22', '16:34', [10300, 15900], 190, { bOut: true, menA: [727, 650], menB: [420, 300], note: 'Maison driven out by the Prussian Guard; he is badly wounded', aInto: w.spot('pr-guard-inf-1-1gzf', GG, 0, 'garrison', 80) });
  melee(w, 'pr-guard-inf-2-1gzf', MB, '16:24', '16:36', [10480, 15800], 170, { bOut: true, menA: [685, 610], menB: [400, 290] });
  outOfVillage(w, MA, '16:34', [10350, 15150], 20, 'column', { state: 'routed', morale: 15 });
  outOfVillage(w, MB, '16:36', [10800, 15250], 20, 'column', { state: 'routed', morale: 15 });
  b.kf(MA, '17:05', { pos: [11250, 14600], facing: 200, formation: 'column', state: 'rallying', morale: 25, confidence: ESTIMATED, src: s, note: 'Maison retires in disorder to the heights', waypoints: [[11150, 14950]] });
  b.kf(MB, '17:08', { pos: [11500, 14650], facing: 200, formation: 'column', state: 'rallying', morale: 25, confidence: ESTIMATED, src: s, waypoints: [[11350, 15000]] });

  // Mortier with two divisions of the Young Guard on the Nieder Holz; Charpentier from the Kolmberg
  shift(w, ['fr-guard-yg2-2div-dulong', 'fr-guard-yg2-2div-poret', 'fr-guard-yg2-2div-art'], '14:45', '15:50', [1700, 2600], { state: 'holding', via: [[1500, 300]], note: 'Mortier with two divisions of the Young Guard moves on the Nieder Holz' });
  shift(w, ['fr-guard-yg2-4div-flamand', 'fr-guard-yg2-4div-marguet', 'fr-guard-yg2-4div-art'], '14:20', '15:30', [1700, 2600], { state: 'holding', via: [[1350, 700]] });
  const C22 = 'fr-xi-36div-charras-22l';
  const C10 = 'fr-xi-36div-charras-10';
  shift(w, [C22, C10, 'fr-xi-36div-meunier-14l', 'fr-xi-36div-meunier-3l', 'fr-xi-36div-art'], '14:40', '15:45', [150, 2300], { state: 'forming-up', facing: 170, note: "Charpentier marches from the Kolmberg against the Nieder Holz" });
  melee(w, C22, WI, '16:05', '16:20', [13300, 14950], 10, { menA: [900, 780], menB: [900, 700], note: 'Charpentier drives the Austrians from the Nieder Holz' });
  shift(w, w.leaves('au-iv-mohr-paumgarten'), '16:22', '16:50', [900, 500], { state: 'marching', morale: 35, facing: 330 });
  const M14 = 'fr-xi-36div-meunier-14l';
  melee(w, M14, 'pr-ii-11bde-10res', '16:40', '16:55', [14150, 14480], 270, { menA: [1000, 860], menB: [1400, 1250], note: 'Charpentier fails to take Gross Pösna from Ziethen' });
  b.kf(M14, '17:15', { pos: [13850, 14600], facing: 110, formation: 'column', state: 'rallying', morale: 40, confidence: ESTIMATED, src: s });
  b.kf(C22, '16:50', { pos: [13350, 15100], facing: 170, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s, note: 'Charpentier still holds the Nieder Holz when darkness stops the fighting' });
  // Mortier, after assisting Charpentier, fails to make his way into the Ober Holz
  const PO = 'fr-guard-yg2-2div-poret';
  mv(w, PO, '16:18', '16:38', [13300, 15700], 160, 'column', { state: 'engaged', via: [[12700, 14870], [12750, 15150]] });
  melee(w, PO, 'ru-witt-i-5div-2bde', '16:45', '17:00', [13450, 16050], 340, { menA: [1500, 1300], menB: [1100, 950], note: 'Mortier fails to make his way into the Ober Holz' });
  b.kf(PO, '17:20', { pos: [12700, 15350], facing: 160, formation: 'column', state: 'rallying', morale: 45, confidence: ESTIMATED, src: s });
}


// ---------------------------------------------------------------------------------------------------------
// The centre: Drouot's great battery, Bordesoulle's charge towards the Wachtberg ponds, Victor at Auenhain
// (Petre pp. 336-339)
// ---------------------------------------------------------------------------------------------------------

function centre(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  // Raevsky's grenadiers come up from the south behind Kleist and Eugen
  column(w, [
    { g: 'ru-res-iii-1gren', to: P(8650, 15750, 350, 'column', { gap: 30, artAhead: -80 }), note: "Raevsky's grenadiers come up behind Kleist" },
    { g: 'ru-res-iii-2gren', to: P(9300, 16100, 0, 'column', { gap: 30 }) },
  ], [[8900, 17960], [8900, 16800]], '12:05', 75, { enter: true, confidence: 'reconstructed' });
  w.routeMarch('ru-res-iii-art', M(w, '13:05'), [8900, 17960], [[8900, 16800], [8750, 15980]], 75, { facing: 350, formation: 'battery', state: 'holding', confidence: ESTIMATED, src: s }, true);
  // the Russian cuirassiers (13 squadrons of the 2nd Cuirassier Division) and the Russian Guard in reserve
  column(w, [
    { g: 'ru-res-gdcav-2cuir', to: P(11000, 16300, 0, 'column', { gap: 40 }), note: 'The Russian 2nd Cuirassier Division comes up south of Güldengossa' },
  ], [[11300, 17960], [11300, 17000]], '13:20', 110, { enter: true, confidence: 'reconstructed' });
  column(w, [
    { g: 'ru-res-v', to: P(9900, 17350, 0, 'column', { gap: 30, artAhead: -80 }), note: 'The Russian Guard arrives in reserve south of Güldengossa' },
    { g: 'ru-res-gdcav-1cuir', to: P(9300, 17350, 0, 'column', { gap: 40 }) },
    { g: 'ru-res-gdcav-3cuir', to: P(8750, 17350, 0, 'column', { gap: 40 }) },
  ], [[9600, 17990], [9500, 17850]], '15:10', 75, { enter: true, confidence: ESTIMATED });

  // Drouot brings up the Guard artillery round the east of Liebertwolkwitz to the plateau in front of the
  // Galgenberg: with the corps batteries on either side it makes the battery of 84 guns
  w.routeMarch('fr-guard-art', M(w, '12:45'), pos(w, 'fr-guard-art'), [[11800, 10600], [12250, 11000], [12250, 12900], [12400, 13700], [12450, 14060], [11380, 14060]], 80, { facing: 180, formation: 'battery', state: 'engaged', confidence: 'reconstructed', src: s, note: 'Drouot forms the great battery of 84 guns on the plateau in front of the Galgenberg' });
  shift(w, w.leaves('fr-v-6lcb'), '12:35', '12:45', [450, 0], { state: 'holding' });
  // Victor's and Lauriston's divisions open a lane behind the guns for the cavalry
  shift(w, w.leaves('fr-ii-6div').filter((id) => !id.endsWith('art')), '13:15', '13:25', [-60, 0], { state: 'holding' });
  shift(w, w.leaves('fr-v-19div').filter((id) => !id.endsWith('art')), '13:15', '13:25', [60, 0], { state: 'holding' });

  // Bordesoulle's cuirassiers from behind Meusdorf to the gap in the line of guns, on the right of Drouot
  const LS = 'fr-icav-1hcd-lessing';
  const SO = 'fr-icav-1hcd-sopransi';
  const BE = 'fr-icav-1hcd-bessieres';
  const slots: [string, Vec[]][] = [[SO, [[10130, 13990]]], [BE, [[10130, 13700], [10250, 13820], [10310, 13960]]], [LS, [[10130, 13850], [9960, 13960]]]];
  slots.forEach(([id, p], i) => {
    const p0 = pos(w, id);
    w.routeMarch(id, M(w, '13:20') + i * 3, p0, [[p0[0], 11150], [10130, 11150], [10130, 13600], ...p], 140, { facing: 180, formation: 'column', state: 'forming-up', confidence: ESTIMATED, src: s, note: i === 0 ? 'Bordesoulle forms his cuirassiers on the right of the great battery' : undefined });
  });
  // about 2.30 P.M.: the Saxons against the battery on his right; the rest straight ahead
  melee(w, LS, 'ru-witt-ii-art', '14:31', '14:38', [10300, 14200], 0, { menA: [450, 380], menB: [500, 330], note: 'Bordesoulle sends four squadrons of Saxons against the battery on his right; 26 guns are taken', noteB: "Eugen's guns are ridden over" });
  b.kf(LS, '14:50', { pos: [9960, 13960], facing: 180, formation: 'column', state: 'rallying', morale: 55, confidence: ESTIMATED, src: s, waypoints: [[10130, 13990]] });
  const DOWN: Vec = [10760, 14120];
  b.kf(SO, '14:29', { pos: DOWN, facing: 135, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s });
  melee(w, SO, 'ru-witt-ii-3div-3bde-21j', '14:33', '14:38', [10400, 14430], 110, { menA: [450, 420], menB: [600, 250], note: 'One of Eugen\'s battalions, still holding on in its old position, is carried away', aBack: [10450, 14650] });
  w.holdUntil(BE, '14:28', 0);
  // (by the front of Lauriston's reserve guns to the lane between them and Drouot's)
  b.kfAt(BE, M(w, '14:30') + 0.5, { pos: [10800, 14040], facing: 135, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s, waypoints: [[10560, 14050]] });
  // (it waits at the end of the guns until Sopransi has ridden off, so as not to go through him)
  b.hold(BE, '14:31:30', { src: s });
  charge(w, BE, 'ru-witt-ii-4div-feodorov-34j', '14:34', '14:39', 90, [10500, 14800], { stop: 175, note: 'Another battalion has time to form square', confidence: 'reconstructed', reform: false });
  // the cuirassiers ride on, hewing right and left, to the ponds in front of the Wachtberg
  mv(w, SO, '14:39', '14:48', [9850, 15230], 200, 'column', { state: 'engaged', via: [[10420, 14850]] });
  mv(w, BE, '14:40', '14:49', [10150, 15200], 210, 'column', { state: 'engaged', via: [[10460, 14950]] });
  b.kf('ru-witt-ii-4div-feodorov-34j', '14:50', { formation: 'line', state: 'engaged', confidence: ESTIMATED, src: s });
  // the Cossack escort in front, 13 squadrons of Russian cuirassiers on their left flank
  mv(w, 'ru-hq-cossacks', '14:30', '14:46', [9800, 16300], 0, 'column', { state: 'engaged', via: [[10450, 16950], [10050, 16950]] });
  // (the escort, a column 250 m deep, comes up to a full rush away and goes in at the charge)
  b.kf('ru-hq-cossacks', '14:50:20', { pos: [9845, 15672], facing: 0, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s });
  b.hold('ru-hq-cossacks', '14:51:08', { src: s });
  melee(w, 'ru-hq-cossacks', SO, '14:52', '15:00', [9850, 15300], 180, { menA: [2950, 2850], menB: [420, 330], note: 'The Tsar\'s Cossack escort charges the cuirassiers struggling between the ponds', aBack: [9800, 15800], bBack: [10350, 15050] });
  mv(w, 'ru-res-gdcav-2cuir-karatiev', '14:36', '14:48', [10800, 15300], 270, 'column', { state: 'engaged', via: [[11050, 15900]] });
  melee(w, 'ru-res-gdcav-2cuir-karatiev', BE, '14:53', '15:01', [10200, 15250], 90, { menA: [716, 640], menB: [430, 330], note: 'Thirteen squadrons of Russian cuirassiers take them in the left flank', aBack: [10650, 15350], bBack: [10450, 15000] });
  // driven back in confusion behind Drouot, whose grape ends the pursuit (the last are gone at 3.30)
  b.kf(SO, '15:20', { pos: [10130, 13350], facing: 180, formation: 'column', state: 'rallying', morale: 25, confidence: 'reconstructed', src: s, note: 'The whole division is driven back in confusion behind Drouot', waypoints: [[10420, 14800], [10700, 14150], [10130, 13850]] });
  b.kf(BE, '15:30', { pos: [10130, 13500], facing: 180, formation: 'column', state: 'rallying', morale: 25, confidence: 'reconstructed', src: s, waypoints: [[10560, 14700], [10720, 14200], [10130, 13930]] });
  w.holdUntil(LS, '15:32', 0);
  b.kf(LS, '15:38', { pos: [10130, 13650], facing: 180, formation: 'column', state: 'rallying', morale: 45, confidence: ESTIMATED, src: s, waypoints: [[10130, 13850]] });
  b.kf('ru-hq-cossacks', '15:30', { pos: [10400, 16740], facing: 0, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s, waypoints: [[10050, 16950], [10450, 16950]] });
  b.kf('ru-res-gdcav-2cuir-karatiev', '15:35', { pos: [10950, 16300], facing: 0, formation: 'column', state: 'rallying', confidence: ESTIMATED, src: s, waypoints: [[11050, 15900]] });

  // Klüx falls back on Auenhain; Eugen, two-thirds of his men gone, to the line Auenhain - Güldengossa
  const AU: Vec = [9080, 15134];
  shift(w, ['pr-ii-9bde-7lw', 'pr-ii-9bde-schutzen', 'pr-ii-9bde-fb', 'pr-ii-9bde-lwcav'], '14:40', '15:10', [-450, 950], { state: 'marching', morale: 40, facing: 350 });
  mv(w, 'pr-ii-9bde-1wpr', '14:38', '15:02', [9000, 14950], 350, 'column', { state: 'marching', morale: 40 });
  mv(w, 'pr-ii-9bde-6res', '14:40', '15:05', [9200, 14980], 350, 'column', { state: 'marching', morale: 40 });
  intoVillage(w, 'pr-ii-9bde-1wpr', '15:05', [9000, 15100], 350, { note: 'Klüx falls back on Auenhain' });
  intoVillage(w, 'pr-ii-9bde-6res', '15:08', [9160, 15130], 350, {});
  const EUGEN3 = w.leaves('ru-witt-ii-3div');
  const EUGEN4 = w.leaves('ru-witt-ii-4div');
  shift(w, EUGEN3, '15:10', '15:45', [-120, 950], { state: 'marching', morale: 35, facing: 350, formation: 'column', note: 'Eugen of Württemberg forced back to the line Auenhain - Güldengossa' });
  shift(w, EUGEN4, '15:15', '15:50', [-150, 900], { state: 'marching', morale: 35, facing: 350 });
  b.kf('ru-witt-ii-art', '15:15', { state: 'marching', confidence: ESTIMATED, src: s });
  b.kf('ru-witt-ii-art', '15:50', { pos: [10300, 15150], facing: 350, formation: 'battery', state: 'engaged', confidence: ESTIMATED, src: s });
  // the Manor House of Auenhain: Russian grenadiers
  const DA = 'ru-res-iii-2gren-damas';
  mv(w, DA, '15:05', '15:22', [9300, 15350], 330, 'column', { state: 'marching' });
  intoVillage(w, DA, '15:25', [9140, 15240], 330, { note: 'Russian grenadiers hold the Manor House of Auenhain' });

  // Victor's attack on Auenhain, Oudinot following
  const F1 = 'fr-ii-4div-ferriere-1-24l';
  const F2 = 'fr-ii-4div-ferriere-2-24l';
  shift(w, ['fr-ii-4div-art'], '14:50', '15:05', [-150, 900], { state: 'engaged', facing: 180 });
  shift(w, w.leaves('fr-ii-4div').filter((id) => !id.endsWith('art')), '15:05', '15:40', [60, 900], { state: 'engaged', facing: 180, note: 'Victor advances on Auenhain farm' });
  shift(w, w.leaves('fr-guard-yg1-1div'), '15:20', '16:00', [-150, 950], { state: 'holding', facing: 180, note: 'Oudinot\'s Young Guard follows Victor' });
  melee(w, F1, 'pr-ii-9bde-1wpr', '15:56', '16:06', [9000, 14990], 0, { bOut: true, menA: [600, 500], menB: [700, 520], note: 'At 4 P.M. Victor has possession of Auenhain, except the Manor House', aInto: [9000, 15100] });
  melee(w, F2, 'pr-ii-9bde-6res', '15:58', '16:08', [9180, 15010], 0, { bOut: true, menA: [600, 500], menB: [650, 480], aInto: [9180, 15130] });
  outOfVillage(w, 'pr-ii-9bde-1wpr', '16:06', [8620, 15420], 350, 'column', { state: 'marching', morale: 30 });
  outOfVillage(w, 'pr-ii-9bde-6res', '16:08', [9330, 15560], 350, 'column', { state: 'marching', morale: 30 });
  // Augereau's retreat before Bianchi compels Victor to retire from Auenhain
  outOfVillage(w, F1, '16:45', [8950, 14650], 180, 'column', { state: 'marching', morale: 45, note: 'Victor retires from Auenhain' });
  outOfVillage(w, F2, '16:47', [9120, 14650], 180, 'column', { state: 'marching', morale: 45 });
  shift(w, w.leaves('fr-ii-4div').filter((id) => !id.endsWith('art') && id !== F1 && id !== F2), '16:50', '17:20', [0, -350], { state: 'holding', facing: 180 });
  b.kf(F1, '17:20', { pos: [8948, 14110], facing: 180, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s });
  b.kf(F2, '17:22', { pos: [9033, 14110], facing: 180, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s });
  intoVillage(w, 'pr-ii-9bde-1wpr', '17:10', [9000, 15100], 350, { morale: 35 });
}


// ---------------------------------------------------------------------------------------------------------
// The right: Kleist, Poniatowski and Augereau; Nostitz's cuirassiers and the Austrian reserve from beyond the
// Pleisse; Meerveldt at Dölitz; Curial and Ricard (Petre pp. 336-339)
// ---------------------------------------------------------------------------------------------------------

function west(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  // Kleist, given a fresh impulse by Raevsky's grenadiers, pushes forward again to the heights between Wachau
  // and Markkleeberg; then meeting Poniatowski and Augereau he is slowly forced back towards Cröbern
  const K14 = w.leaves('ru-witt-i-14div');
  shift(w, K14, '13:15', '13:45', [-150, -650], { state: 'engaged', facing: 0, note: "Kleist, given a fresh impulse by the advance of Raevsky's grenadiers, pushes forward again to the heights between Wachau and Markkleeberg" });
  shift(w, w.leaves('fr-viii-26div-malachowski'), '14:15', '14:45', [-100, 800], { state: 'engaged', facing: 180, note: 'Poniatowski presses on Kleist' });
  shift(w, ['fr-ix-51div-aymard'], '13:50', '14:40', [-150, 1250], { state: 'engaged', facing: 180, note: "Augereau's IX Corps advances on Poniatowski's left" });
  w.routeMarch('fr-ix-51div-art', M(w, '14:20'), pos(w, 'fr-ix-51div-art'), [[8420, 12800], [8320, 13500], [8280, 13760]], 60, { facing: 180, formation: 'battery', state: 'engaged', confidence: ESTIMATED, src: s });
  mv(w, 'pr-ii-resart', '13:45', '14:25', [8400, 16380], 0, 'battery', { state: 'holding', via: [[8300, 15450]] });
  shift(w, K14, '14:05', '15:40', [400, 1450], { state: 'marching', morale: 40, facing: 0, note: 'Kleist is slowly forced back towards Cröbern; his detachment still clings to the southern part of Markkleeberg' });

  // Letort's Guard dragoons and Berckheim's light horse reach the plain north of Cröbern
  const LG = 'fr-guard-cav-3div-letort-gdh';
  const LD = 'fr-guard-cav-3div-letort-drag';
  const BP = 'fr-icav-1lcd-piquet';
  const BM = 'fr-icav-1lcd-montmarie';
  w.routeMarch(LD, M(w, '14:02'), pos(w, LD), [[7290, 12450], [7290, 12750], [7180, 12950], [7180, 13400], [7050, 14350]], 120, { facing: 200, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s, note: "Letort's Guard cavalry reaches the plain north of Cröbern" });
  w.routeMarch(LG, M(w, '14:04'), pos(w, LG), [[7290, 12450], [7290, 12750], [7180, 12950], [7180, 13400], [6910, 14350]], 120, { facing: 200, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s });
  w.routeMarch(BP, M(w, '13:35'), pos(w, BP), [[8570, 11150], [7290, 11150], [7290, 12750], [7180, 12950], [7180, 13700], [7330, 14350]], 140, { facing: 200, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s, note: 'Berckheim with ten more squadrons' });
  w.routeMarch(BM, M(w, '13:38'), pos(w, BM), [[8670, 11150], [7290, 11150], [7290, 12750], [7180, 12950], [7180, 13700], [7470, 14350]], 140, { facing: 200, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s });

  // Nostitz crosses the Pleisse by Gaschwitz and sends two regiments against Letort, two against Berckheim
  const NO: [string, Vec][] = [
    ['au-cuir-klebelsberg-rothkirch-ehfranz', [6910, 14950]], ['au-cuir-klebelsberg-rothkirch-kpferd', [7050, 14950]],
    ['au-cuir-klebelsberg-auersperg-hohenz', [7330, 14950]], ['au-cuir-klebelsberg-auersperg-sommariva', [7470, 14950]],
    ['au-cuir-civalart-kuttalek-albert', [7190, 14950]], ['au-cuir-civalart-kuttalek-lothringen', [7610, 14950]],
  ];
  // the two regiments for Letort first (up a quarter of an hour before their charge), then the rest from the east
  // end of the line inwards, so none rides across the front of one already up
  const NO_ORDER = [1, 0, 5, 3, 2, 4].map((i) => NO[i]!);
  // each regiment reaches the Gaschwitz road five minutes behind the one before it, wherever it starts from
  let atRoad = -Infinity;
  NO_ORDER.forEach(([id, p], i) => {
    const lead = dist(pos(w, id), [5450, 16150]) / 110;
    atRoad = Math.max(atRoad + 5, M(w, '13:35') + lead);
    w.xmarch(id, atRoad - lead, [[5450, 16150], [5850, 16150], [6150, 16150], [6250, 15900], [6540, 15330], [p[0], p[1] + 80], p], 110, { facing: 20, formation: 'column', state: 'forming-up', confidence: ESTIMATED, src: s, note: i === 0 ? "Nostitz's cuirassiers arrive from beyond the Pleisse" : undefined });
  });
  const pairs: [string, string, number][] = [[NO[0]![0], LG, 6910], [NO[1]![0], LD, 7050], [NO[2]![0], BP, 7330], [NO[3]![0], BM, 7470]];
  pairs.forEach(([a, f, x], i) => melee(w, a, f, i < 2 ? '14:32' : '14:34', i < 2 ? '14:40' : '14:42', [x, 14650], 180, { aBack: [x, 14745], bBack: [x, 14555], menA: [600, 520], menB: [500, 400], note: i === 0 ? 'Nostitz sends two regiments against Letort and two against Berckheim: in each case the French are driven back' : undefined }));
  for (const [, f, x] of pairs) b.kf(f, '14:55', { pos: [x, 14150], facing: 200, formation: 'column', state: 'rallying', morale: 45, confidence: ESTIMATED, src: s });
  // the Austrians, suffering from the fire of the infantry squares, are driven back to Cröbern
  mv(w, 'fr-ix-51div-lagarde', '13:50', '14:41', [8240, 13990], 190, 'column', { state: 'engaged' });
  for (const id of ['fr-ix-51div-aymard', 'fr-ix-51div-lagarde']) {
    b.kf(id, '14:42', { formation: 'square', state: 'engaged', confidence: ESTIMATED, src: s, note: id.endsWith('aymard') ? "Augereau's squares fire into the Austrian cuirassiers" : undefined });
    b.kf(id, '15:00', { formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s });
  }
  const RALLY: Vec[] = [[7550, 15420], [7680, 15420], [7810, 15420], [7940, 15420], [7550, 15560], [7810, 15560]];
  NO.forEach(([id], i) => b.kf(id, i < 4 ? '15:00' : '14:50', { pos: RALLY[i], facing: 0, formation: 'column', state: 'rallying', morale: 45, confidence: 'reconstructed', src: s, note: i === 0 ? 'Nostitz is driven back to Cröbern' : undefined }));
  // Letort and Berckheim draw back behind the infantry
  for (const [, f, x] of pairs) b.kf(f, '15:30', { pos: [x + 300, 13700], facing: 180, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s });

  // Augereau presses on before Cröbern
  shift(w, w.leaves('fr-ix-51div'), '15:05', '15:50', [-350, 850], { state: 'engaged', facing: 190, note: 'Victor and Augereau drive Kleist back on Cröbern' });

  // Bianchi with the Austrian reserve crosses at Gaschwitz and debouches from Cröbern at 4 P.M.
  const BI = 'au-res-bianchi';
  const BI_ART = ['au-res-bianchi-quallenberg-bty', 'au-res-bianchi-haugwitz-bty', 'au-res-bianchi-phhomburg-bty'];
  const BI_VIA: Vec[] = [[4920, 15250], [5450, 16150], [5850, 16150], [6150, 16150], [6250, 15900], [6540, 15330]];
  const BI_POSE = P(7050, 15080, 20, 'column', { gap: 30, artAhead: -90 });
  xgroup(w, BI, '15:12', BI_VIA, BI_POSE, 100, { state: 'forming-up', gap: 4, order: BI_ART, except: w.leaves(BI).filter((id) => !BI_ART.includes(id)) });
  xgroup(w, BI, '14:40', BI_VIA, BI_POSE, 100, { state: 'forming-up', gap: 3, except: BI_ART, order: ['au-res-bianchi-quallenberg-davidovich', 'au-res-bianchi-quallenberg-esterhazy', 'au-res-bianchi-haugwitz-simbschen', 'au-res-bianchi-haugwitz-hhomburg', 'au-res-bianchi-phhomburg-hcolloredo', 'au-res-bianchi-phhomburg-hiller'], note: 'Bianchi, at the head of the Austrian reserves, comes up from beyond the Pleisse' });
  const HI = 'au-res-bianchi-phhomburg-hiller';
  const QE = 'au-res-bianchi-quallenberg-esterhazy';
  const QD = 'au-res-bianchi-quallenberg-davidovich';
  const qe0 = pos(w, QE);
  const qd0 = pos(w, QD);
  melee(w, QE, 'fr-ix-51div-aymard', '16:06', '16:16', [7500, 14880], 200, { menA: [1596, 1450], menB: [1400, 1150], note: 'Bianchi forces Augereau back from before Cröbern', aBack: qe0 });
  melee(w, QD, 'fr-ix-51div-lagarde', '16:08', '16:18', [7850, 15000], 200, { menA: [2078, 1900], menB: [1300, 1100], aBack: qd0 });
  shift(w, w.leaves('fr-ix-51div'), '16:20', '16:55', [250, -900], { state: 'marching', morale: 40, facing: 190, note: 'Augereau is forced back' });
  // Weissenwolf comes up, and Bianchi gets forward again to Markkleeberg and towards Dölitz
  const WW = 'au-res-weissenwolf';
  const WW_ART = ['au-res-weissenwolf-koller-bty', 'au-res-weissenwolf-furstenwarther-bty'];
  const WW_VIA: Vec[] = [[4350, 15000], [5450, 16150], [5850, 16150], [6150, 16150], [6250, 15900], [6540, 15330]];
  const WW_POSE = P(7100, 15350, 20, 'column', { gap: 25, artAhead: -80 });
  xgroup(w, WW, '15:40', WW_VIA, WW_POSE, 90, { state: 'forming-up', gap: 3, except: WW_ART, order: ['ruber', 'fischer', 'portner', 'habinay', 'oklopsia', 'berger', 'obermeyer', 'czarnotzky'].map((x) => w.leaves(WW).find((id) => id.endsWith(x))!), note: 'Weissenwolf comes up' });
  xgroup(w, WW, '16:20', WW_VIA, WW_POSE, 90, { state: 'forming-up', gap: 4, order: WW_ART, except: w.leaves(WW).filter((id) => !WW_ART.includes(id)) });
  shift(w, w.leaves(BI), '16:25', '17:15', [100, -1000], { state: 'engaged', facing: 0, note: 'Bianchi gets forward again to Markkleeberg' });
  shift(w, w.leaves('fr-viii-26div-malachowski'), '16:55', '17:20', [100, -350], { state: 'engaged', morale: 45, facing: 180 });
  const hi0 = pos(w, HI);
  melee(w, HI, 'fr-viii-26div-malachowski-2-15', '17:25', '17:35', [6830, 13230], 160, { menA: [1904, 1750], menB: [700, 560], note: 'Bianchi presses on towards Dölitz', aBack: hi0 });
  b.kf(HI, '18:00', { pos: hi0, facing: 340, formation: 'column', state: 'holding', morale: 50, confidence: ESTIMATED, src: s, note: 'Curial and Ricard stop Bianchi between Dölitz and Markkleeberg' });

  // Meerveldt at last gets across the Pleisse and into Dölitz (5.30)
  const ST = 'au-ii-lederer-longueville-strauch';
  const BG = 'au-ii-lederer-longueville-bellegarde';
  w.xmarch(BG, M(w, '17:03'), [[5550, 12150], [5950, 12250], [6250, 12310], [6380, 12300]], 70, { facing: 80, formation: 'column', state: 'engaged', confidence: 'reconstructed', src: s, note: 'Meerveldt at last gets across the Pleisse' });
  w.xmarch(ST, M(w, '17:09'), [[5550, 12150], [5950, 12250], w.spot(ST, [6080, 12260], 80, 'column', 80)], 70, { facing: 80, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: s });
  melee(w, BG, 'fr-viii-26div-grabowski-2-12', '17:28', '17:36', [6470, 12180], 250, { menA: [1592, 1400], menB: [400, 330], note: 'At 5.30 Meerveldt gets into Dölitz', bBack: pos(w, 'fr-viii-26div-grabowski-2-12') });

  // Curial's Old Guard division and Ricard's division (at last up) strengthen the right
  xgroup(w, 'fr-guard-og2', '16:10', [[11500, 11300], [9300, 11040], [7150, 11040], [7150, 12450]], P(6950, 12450, 250, 'column', { gap: 40, artAhead: -80 }), 85, { state: 'engaged', confidence: 'reconstructed', farFirst: true, gap: 4, note: "Napoleon sends Curial's Old Guard division to his right" });
  const RO = 'fr-guard-og2-rousseau';
  // Rousseau comes out past the left of Rottembourg's brigade
  mv(w, RO, '17:38', '17:40', [6800, 12620], 280, 'column', { state: 'engaged' });
  melee(w, RO, BG, '17:43', '17:50', [6500, 12300], 90, { menA: [3275, 3150], menB: [1400, 1000], bBack: [6380, 12300], note: 'Curial drives Meerveldt\'s troops back over the Pleisse' });
  w.xmarch(ST, M(w, '17:42'), [[5950, 12250], [5550, 12150], [5400, 12200]], 80, { facing: 80, formation: 'column', state: 'marching', morale: 40, confidence: ESTIMATED, src: s });
  w.xmarch(BG, M(w, '17:52:30'), [[6250, 12310], [5950, 12250], [5550, 12150]], 180, { facing: 80, formation: 'column', state: 'routed', morale: 20, confidence: 'reconstructed', src: s, note: "Meerveldt's troops are driven back over the Pleisse" });
  xgroup(w, 'fr-iii-11div', '15:00', [[7450, 4400], [7750, 4800], [7800, 5500], [7700, 6300], [7440, 7800], [7900, 8800], [7900, 9800], [7300, 10400]], P(6780, 11320, 200, 'column', { gap: 30, artAhead: 90 }), 80, { state: 'engaged', confidence: ESTIMATED, gap: 3, note: "Ricard's division of Souham's corps, at last up, comes to the right" });
}

// ---------------------------------------------------------------------------------------------------------

function events(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  b.event('12:00', "Napoleon passes from the defensive to the offensive. Macdonald storms the Kolmberg: there is a moment's hesitation before its guns, then it is carried with a rush and four guns are taken in the Swedish redoubt; Klenau narrowly escapes capture, his horse being killed.", ['fr-xi-36div', 'au-iv'], 'documented', s);
  b.event('12:16', 'At Lindenau the Hessen-Homburg division gets into the village, only to be thrown out at once by the artillery on the causeway behind it.', ['au-1lt-hhomburg', 'fr-iv'], 'reconstructed', s);
  b.event('12:30', "Schäfer's reserve brigade, led forward by Toll, breaks and flees towards Fuchshain when only one battalion has come into action. Four squadrons of Ziethen's cavalry recapture three guns taken at the southern foot of the Kolmberg.", ['au-iv-hohenlohe-schaffer', 'pr-ii-11bde-neumark'], 'documented', s);
  b.event('12:45', 'Lauriston retakes Liebertwolkwitz and drives the Austrians back on Gross Pösna; Klenau\'s repulse compels Gortchakow to retire to the line Güldengossa - University Wood, and Pahlen follows suit.', ['fr-v', 'au-iv', 'ru-witt-i-5div', 'ru-witt-pahlen'], 'documented', s);
  b.event('13:00', 'Napoleon writes to the King of Saxony that "all is going well, and we have occupied the heights and villages", and orders all the bells of Leipzig to be rung to announce his victory. Kleist, given a fresh impulse by Raevsky\'s grenadiers, pushes forward again to the heights between Wachau and Markkleeberg.', ['fr-army', 'ru-witt-i-14div', 'ru-res-iii'], 'documented', s);
  b.event('14:00', "At 2 P.M. all the attacking columns of the Allies have been driven back to their starting points. The 1st Cavalry Corps and the Guard cavalry are massed about Meusdorf; Victor and Oudinot form columns of attack, Lauriston likewise with Mortier's two Young Guard divisions behind him; Drouot collects a battery of 84 guns on the plateau in front of the Galgenberg. Napoleon still awaits Marmont.", ['fr-army', 'fr-guard-art', 'fr-ii', 'fr-v', 'fr-guard-yg2'], 'documented', s);
  b.event('14:05', 'North of Leipzig, at 2 P.M., Yorck\'s advanced guard goes forward against Möckern, supported on its left by Prince Charles of Mecklenburg\'s brigade; the first two attacks are repulsed. Almost at the same time Langeron sends his advanced guard and Kaptzewitch\'s division against the Poles in Wiederitzsch.', ['pr-i-advgd', 'pr-i-2bde', 'ru-langeron', 'fr-27div'], 'documented', s);
  b.event('14:10', 'The general advance begins just after 2 P.M.: Victor and Oudinot on Auenhain farm, Lauriston on Güldengossa, Mortier on the University Wood, Macdonald on Seifertshain. Kleist, in desperate straits, falls back before Poniatowski and Augereau on Cröbern.', ['fr-army', 'pr-ii', 'ru-witt-i-14div'], 'documented', s);
  b.event('14:30', "Nostitz's cuirassiers arrive from beyond the Pleisse as Letort's Guard cavalry and Berckheim reach the plain north of Cröbern. Two regiments go against Letort, two against Berckheim, and in each case the French are driven back; but the Austrians, suffering severely from the fire of the infantry squares and meeting more cavalry, are driven back to Cröbern.", ['au-cuir', 'fr-guard-cav-3div-letort', 'fr-icav-1lcd', 'fr-ix-51div'], 'documented', s);
  b.event('14:31', "About 2.30 P.M. Doumerc (Latour-Maubourg has lost a leg to a round shot) sends forward Bordesoulle's cuirassiers, 2500 men at most, from the right of Drouot's battery. Four Saxon squadrons go against the battery on his right; one of Eugen's battalions is carried away, another has time to form square, and 26 guns are taken. The cuirassiers ride on to the ponds in front of the Wachtberg, where the Tsar and the King of Prussia stand.", ['fr-icav-1hcd', 'ru-witt-ii', 'ru-hq'], 'documented', s);
  b.event('14:52', 'The French charge is nearly spent. Struggling forward between the ponds, the cuirassiers are charged in front by the Cossack escort and on their left flank by 13 squadrons of Russian cuirassiers; their horses blown, the whole division is driven back in confusion behind Drouot, whose grape ends the pursuit.', ['fr-icav-1hcd', 'ru-hq-cossacks', 'ru-res-gdcav-2cuir'], 'documented', s);
  b.event('15:00', 'About 3 P.M. Dombrowski is driven back from Wiederitzsch on Eutritzsch; then Fournier\'s cavalry, with half of Defrance\'s division, charges and the rallied Poles eject Kaptzewitch from the village.', ['fr-27div', 'fr-iii-6lcd', 'ru-langeron'], 'documented', s);
  b.event('15:30', 'The last of Bordesoulle\'s horsemen disappear behind the guns, and the artillery fire, partly suspended during the charge, breaks out with renewed violence. Eugen of Württemberg, two-thirds of his force killed or wounded, has been forced back to the line Auenhain - Güldengossa, with Raevsky\'s grenadiers behind him; the Prussian Guards are marching on Güldengossa.', ['fr-icav-1hcd', 'fr-guard-art', 'ru-witt-ii', 'pr-guard'], 'documented', s);
  b.event('15:40', "Kaptzewitch retakes Wiederitzsch and drives the Poles in disorder on Eutritzsch, when Delmas' division appears by the Eilenburg road escorting the parks and baggage; taking it for a whole corps, Kaptzewitch retires to the birch wood north-east of the village.", ['ru-langeron', 'fr-iii-9div', 'fr-27div'], 'documented', s);
  b.event('16:00', 'At 4 P.M. Victor has possession of Auenhain, except the Manor House, which the Russians hold. Maison, leading Lauriston\'s advance, gets into Güldengossa. Bianchi, at the head of the Austrian reserves, begins to debouch from Cröbern. Macdonald advances with Ledru\'s division to the attack of Seifertshain, Charpentier\'s against the University Wood.', ['fr-ii-4div', 'fr-v-16div', 'au-res-bianchi', 'fr-xi'], 'documented', s);
  b.event('16:20', "Maison is driven out of Güldengossa by the reinforcements and retires in such disorder to the heights that nothing more can be done there; he is himself badly wounded. Augereau is forced back from before Cröbern by Bianchi, with Kleist on his right, which compels Victor to retire from Auenhain.", ['fr-v-16div', 'pr-guard-inf', 'fr-ix', 'fr-ii'], 'documented', s);
  b.event('16:35', "At Möckern Mecklenburg's bayonet attack on the French batteries is driven off with great slaughter; then several ammunition wagons explode, the gunners abandon their pieces and the Prussians rush forward to take them, until Compans' infantry falls on their left and drives them back in disorder.", ['pr-i-2bde', 'fr-vi-21div-art', 'fr-vi-20div'], 'documented', s);
  b.event('16:50', "Delmas' detachment sent to cover his right takes the birch wood but is driven out again with the loss of a standard; Delmas, his line split in two, retires over the Parthe, losing many wagons to the pursuing cavalry.", ['fr-iii-9div', 'ru-langeron'], 'documented', s);
  b.event('17:00', "At 5 P.M. Steinmetz goes forward with his right on Möckern. His first line, within 100 yards of the enemy, is overwhelmed by artillery and musketry and flees; Normann refuses Marmont's order to charge. In Möckern the Prussians at last drive the defenders out. Seifertshain has been stormed and retaken several times. Weissenwolf comes up and Bianchi gets forward again to Markkleeberg and towards Dölitz. Blücher at last calls up Sacken, too late.", ['pr-i-1bde', 'fr-vi', 'fr-vi-25lcb', 'fr-xi-31div', 'au-res'], 'documented', s);
  b.event('17:27', "The crisis at Möckern: as Marmont leads his infantry forward, Yorck sends in the whole of his cavalry through the intervals of the infantry. Two battalions are ridden over, Normann's and Lorge's cavalry are swept away, and in an indescribable fight of all arms the French give way, leaving 35 guns, 8 ammunition wagons, 2 standards and 400 prisoners.", ['pr-i-rescav', 'fr-vi', 'fr-vi-25lcb', 'fr-vi-5lcd'], 'documented', s);
  b.event('17:30', 'Meerveldt, relieved by Bianchi\'s advance, at last gets across the Pleisse and into Dölitz. Napoleon sends Curial\'s Old Guard division and Ricard\'s division of the III Corps, at last up, to strengthen his right.', ['au-ii', 'fr-guard-og2', 'fr-iii-11div'], 'documented', s);
  b.event('17:45', "Bianchi's advance is stopped and Meerveldt's troops are driven back over the Pleisse. Meerveldt himself, being short-sighted, rides into the midst of some Saxons and Poles whom he takes for Hungarians, and is taken prisoner.", ['au-ii', 'au-res-bianchi', 'fr-guard-og2'], 'documented', s);
  b.event('17:50', "Marmont's left, Möckern lost, can hold no longer; his still unbroken right, attacked now by Horn's and Hünerbein's brigades, retreats in good order. He leaves 300 Württembergers at the Gohlis crossing of the brook while he re-forms behind it; his right falls back on Eutritzsch. Yorck's corps has lost 7969 of its 21,779 men.", ['fr-vi', 'pr-i'], 'documented', s);
  b.event('18:00', 'Darkness stops the fighting, though the artillery fire goes on into the night. The battle south of Leipzig is a drawn one: at nightfall Bianchi stands between Dölitz and Markkleeberg, Dölitz and its manor being retaken by the French; the gains of the Allies towards Markkleeberg are counteracted by the French advance to Klein Pösna, in front of Gross Pösna and into the Nieder Holz. Gérard retires on Fuchshain, Ledru towards Marchand on the Kolmberg. At Lindenau Gyulai withdraws his main body towards Markranstädt, keeping posts in Klein Zschocher, Schönau and Leutzsch.', ['fr-army', 'au-res-bianchi', 'fr-xi', 'au-iii'], 'documented', s);
}

export function phase2(w: Leipzig): void {
  moeckern(w);
  wiederitzsch(w);
  lindenau(w);
  east(w);
  lauriston(w);
  centre(w);
  west(w);
  events(w);
  w.b.holdAll('18:00');
}
