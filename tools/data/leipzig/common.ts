import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BattleMetaSchema, OobNodeSchema, type BattleMeta, type Confidence, type Formation, type OobNode, type UnitState } from '../../../src/data/schema';
import { GUN_SPACING, slotLayout } from '../../../src/sim/formation';
import type { Obstacles } from '../../../src/sim/overlap';
import { ESTIMATED, TrackBuilder, type KfIn } from '../lib/builder';
import { bearing, dist, Geo, local, polyLength as plen, type Vec } from '../lib/geo';
import { footprint, MEN_PER_FIGURE, row, type RowItem } from '../lib/layout';

export const BATTLE_DIR = join(import.meta.dirname, '..', '..', '..', 'public', 'battles', 'leipzig');

const readJson = (f: string): unknown => JSON.parse(readFileSync(join(BATTLE_DIR, f), 'utf8'));

export interface Inputs {
  meta: BattleMeta;
  oob: OobNode[];
  places: { name: string; x: number; y: number }[];
  obstacles: Obstacles;
}

/** battle.json, oob.json and the baked places/obstacles. Never reads tracks.json or events.json. */
export function loadInputs(): Inputs {
  return {
    meta: BattleMetaSchema.parse(readJson('battle.json')),
    oob: OobNodeSchema.array().parse(readJson('oob.json')),
    places: readJson('terrain/places.json') as Inputs['places'],
    obstacles: readJson('terrain/obstacles.json') as Obstacles,
  };
}

/** Source-id sets used on keyframes and events (all resolve to battle.json sources). */
export const SRC = {
  petre: ['petre-1912'],
  wiki: ['wikipedia-leipzig'],
} as const satisfies Record<string, readonly string[]>;
export const src = (k: keyof typeof SRC): string[] => [...SRC[k]];

/**
 * Landmarks in battle metres. Villages, gates and the Kolmberg come from the baked places (features.geojson
 * via the shared projection, Task 8); the rest are defined here from the features (roads, woods, rivers).
 */
export function leipzigGeo(inp: Inputs): Geo {
  const g = new Geo(inp.meta.extent, inp.places);
  // the Lützen road where it leaves the west edge of the map (features.geojson road-luetzen)
  g.define('luetzen-road-west', [60, 7790]);
  // the Halle road where it leaves the west edge, north of the Elster (road-halle, extended to the edge)
  g.define('halle-road-west', [60, 1600]);
  return g;
}

export interface Dep {
  id: string;
  pos: Vec;
  facing: number;
  formation: Formation;
  state?: UnitState;
  morale?: number;
  men?: number;
  confidence?: Confidence;
  src?: string[];
  note?: string;
}

function inPoly(pts: [number, number][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * A brigade-level group's pose: where its leaves stand. Infantry in one row on the anchor, its battery in a row
 * `artAhead` metres in front (negative: behind), its cavalry in a row `cavBack` metres behind; each row is
 * centred on the anchor, items `gap` metres apart edge to edge, in OOB order.
 */
export interface Pose {
  at: Vec;
  facing: number;
  formation: Formation;
  cavFormation?: Formation;
  gap?: number;
  artAhead?: number;
  cavBack?: number;
}

export interface GroupKf {
  state?: UnitState;
  morale?: number;
  /** fraction of each leaf's OOB men present */
  menFrac?: number;
  confidence?: Confidence;
  src?: string[];
  note?: string;
  /** leaves authored separately (detached): left out of the row and not keyframed */
  except?: string[];
  waypoints?: Vec[];
}

export class Leipzig {
  readonly b: TrackBuilder;
  readonly g: Geo;
  private polys: { p: [number, number][]; bb: [number, number, number, number] }[];

  constructor(readonly inp: Inputs) {
    this.b = new TrackBuilder(inp.meta, inp.oob);
    this.g = leipzigGeo(inp);
    const all = [...inp.obstacles.polys, ...inp.obstacles.rects.map(([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as [number, number][])];
    this.polys = all.map((p) => {
      const xs = p.map((q) => q[0]);
      const ys = p.map((q) => q[1]);
      return { p, bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    });
    // the polygons by 100 m cell of their boxes, for point look-ups
    this.polys.forEach((o, i) => {
      for (let cx = Math.floor(o.bb[0] / 100); cx <= Math.floor(o.bb[2] / 100); cx++) {
        for (let cy = Math.floor(o.bb[1] / 100); cy <= Math.floor(o.bb[3] / 100); cy++) {
          const k = cx * 100000 + cy;
          const list = this.cells.get(k) ?? [];
          list.push(i);
          this.cells.set(k, list);
        }
      }
    });
  }

  private cells = new Map<number, number[]>();

  /** True when `q` lies inside a building, wall or river polygon (by the cell index). */
  private inside(q: Vec): boolean {
    const list = this.cells.get(Math.floor(q[0] / 100) * 100000 + Math.floor(q[1] / 100));
    if (!list) return false;
    for (const i of list) {
      const o = this.polys[i]!;
      if (q[0] < o.bb[0] || q[0] > o.bb[2] || q[1] < o.bb[1] || q[1] > o.bb[3]) continue;
      if (inPoly(o.p, q[0], q[1])) return true;
    }
    return false;
  }

  /** Keyframe at `hhmm` for each deployment entry (defaults: holding, reconstructed, Petre). */
  deploy(hhmm: string, deps: Dep[]): void {
    for (const d of deps) {
      this.b.kf(d.id, hhmm, {
        pos: d.pos,
        facing: d.facing,
        formation: d.formation,
        state: d.state ?? 'holding',
        morale: d.morale ?? 80,
        men: d.men,
        confidence: d.confidence ?? 'reconstructed',
        src: d.src ?? src('petre'),
        note: d.note,
      });
    }
  }

  row(anchor: Vec, facing: number, items: RowItem[], gap: number): Map<string, Vec> {
    return row((id) => this.b.node(id), anchor, facing, items, gap);
  }

  private poses = new Map<string, Pose>();

  /**
   * Brigade-level parents to roll up: every OOB node whose children are all leaves, all of them tracked (their
   * tracks are derived from the children; see TrackBuilder.rollUp). Parents with a child not yet on the map
   * stay untracked until it is.
   */
  brigadeRollUps(): string[] {
    const out: string[] = [];
    const walk = (n: OobNode) => {
      const kids = n.children ?? [];
      if (!kids.length) return;
      kids.forEach(walk);
      if (kids.every((k) => !k.children?.length && this.b.has(k.id)) && !this.b.has(n.id)) out.push(n.id);
    };
    for (const n of this.inp.oob) walk(n);
    return out;
  }

  /** The drawn units of a brigade-level group: its leaves (a leaf is its own group). */
  leaves(group: string): string[] {
    const out: string[] = [];
    const walk = (n: OobNode) => {
      if (n.children?.length) for (const c of n.children) walk(c);
      else out.push(n.id);
    };
    walk(this.b.node(group));
    return out;
  }

  /** Leaf positions and formations for a group pose (see Pose). */
  layout(group: string, pose: Pose, except: string[] = [], menFrac = 1): Map<string, { pos: Vec; formation: Formation }> {
    // leaves left out keep their places empty (the rest do not close up)
    const ids = this.leaves(group);
    const arm = (id: string) => this.b.node(id).arm;
    const cavF = pose.cavFormation ?? (pose.formation === 'line' || pose.formation === 'column' ? pose.formation : 'column');
    const fOf = (id: string): Formation => (arm(id) === 'artillery' ? 'battery' : arm(id) === 'cavalry' ? cavF : pose.formation);
    const out = new Map<string, { pos: Vec; formation: Formation }>();
    const gap = pose.gap ?? 25;
    const rows: [string[], number][] = [
      [ids.filter((id) => arm(id) === 'infantry'), 0],
      [ids.filter((id) => arm(id) === 'artillery'), -(pose.artAhead ?? 70)],
      [ids.filter((id) => arm(id) === 'cavalry'), pose.cavBack ?? 110],
    ];
    // keep the rows clear of each other however deep the infantry and cavalry stand (columns, squares)
    const half = (list: string[]) => Math.max(0, ...list.map((id) => footprint(this.b.node(id), fOf(id), this.b.node(id).men * menFrac).depth / 2));
    const infH = half(rows[0]![0]);
    const cavH = half(rows[2]![0]);
    // room for a battery to wheel into column of route without sweeping the next row (half its front, at most 120 m)
    const wheel = Math.min(120, Math.max(0, ...rows[1]![0].map((id) => (Math.max(1, this.b.node(id).guns ?? 1) * GUN_SPACING) / 2)));
    if (pose.artAhead === undefined || pose.artAhead > 0) rows[1]![1] = -Math.max(pose.artAhead ?? 70, infH + 50, infH + wheel + 15);
    else rows[1]![1] = Math.max(-pose.artAhead, infH + 50, infH + wheel + 15);
    if (pose.cavBack === undefined || pose.cavBack > 0) rows[2]![1] = Math.max(pose.cavBack ?? 110, infH + cavH + 50, rows[1]![1] > 0 && rows[1]![0].length ? rows[1]![1] + Math.max(45, wheel + 15) + cavH : 0);
    else rows[2]![1] = Math.min(pose.cavBack, -(infH + cavH + 50));
    // a group without infantry stands on its anchor
    if (!rows[0]![0].length) for (const r of rows) r[1] = 0;
    if (!rows[0]![0].length && rows[1]![0].length && rows[2]![0].length) rows[1]![1] = -Math.max(pose.artAhead ?? 70, cavH + 70, cavH + wheel + 15);
    for (const [list, back] of rows) {
      if (!list.length) continue;
      const items = list.map((id) => ({ id, formation: fOf(id), men: this.b.node(id).men * menFrac }));
      for (const [id, p] of this.row(local(pose.at, pose.facing, 0, back), pose.facing, items, gap)) out.set(id, { pos: p, formation: fOf(id) });
    }
    for (const id of except) out.delete(id);
    return out;
  }

  /** Keyframe every leaf of a group at `t` in `pose`. */
  gkf(group: string, t: string, pose: Pose, k: GroupKf = {}): void {
    const lay = this.layout(group, pose, k.except, k.menFrac ?? 1);
    for (const [id, { pos, formation }] of lay) {
      this.b.kf(id, t, {
        pos, facing: pose.facing, formation,
        state: k.state ?? (this.b.last(id) ? undefined : 'holding'),
        morale: k.morale ?? (this.b.last(id) ? undefined : 80),
        men: k.menFrac !== undefined ? this.b.node(id).men * k.menFrac : undefined,
        confidence: k.confidence, src: k.src ?? (this.b.last(id) ? undefined : src('petre')), note: k.note,
        waypoints: k.waypoints?.map((w) => [w[0] + pos[0] - pose.at[0], w[1] + pos[1] - pose.at[1]] as Vec),
      });
    }
    this.poses.set(group, pose);
  }

  /** Every leaf of a group holds at `t` (position unchanged; estimated unless given). */
  ghold(group: string, t: string, k: GroupKf = {}): void {
    for (const id of this.leaves(group)) {
      // skip leaves not yet on the map, or still moving (a keyframe at or after t)
      if (k.except?.includes(id) || !this.b.last(id, t)) continue;
      if (this.b.keyframes(id).some((kf) => this.b.minutes(kf.t) >= this.b.minutes(t))) continue;
      this.b.hold(id, t, {
        state: k.state, morale: k.morale, confidence: k.confidence ?? ESTIMATED, src: k.src, note: k.note,
        men: k.menFrac !== undefined ? this.b.node(id).men * k.menFrac : undefined,
      });
    }
  }

  pose(group: string): Pose {
    const p = this.poses.get(group);
    if (!p) throw new Error(`no pose for '${group}'`);
    return p;
  }

  /**
   * Move a group from its current pose to `pose`, leaving at `start` and arriving at `end`.
   *
   * Without `via` the move is a tactical one: every leaf goes straight to its new place (the group shifts and
   * wheels as a body; batteries keep their front). With `via` it is a route march: the leaves file onto the
   * route one behind the other (see `convoy`), the tail arriving at `end`.
   */
  gmarch(group: string, start: string, end: string, via: Vec[], pose: Pose, k: GroupKf = {}, onRoad = true): void {
    if (via.length) {
      const m0 = this.b.minutes(start);
      const m1 = this.b.minutes(end);
      const lay = this.layout(group, pose, k.except, k.menFrac ?? 1);
      const C = this.convoyLength(group, k.except);
      const head = this.b.last(this.leaves(group).find((id) => lay.has(id))!, start)!.pos as Vec;
      const L = plen([head, ...via, pose.at]);
      this.convoy(group, m0, via, pose, (L + C) / Math.max(1, m1 - m0), k);
      return;
    }
    const lay = this.layout(group, pose, k.except, k.menFrac ?? 1);
    for (const [id, { pos, formation }] of lay) {
      const prev = this.b.last(id, start);
      if (!prev) throw new Error(`gmarch: ${id} has no keyframe before ${start}`);
      const arty = this.b.node(id).arm === 'artillery';
      const moveF: Formation = arty ? 'battery' : onRoad ? 'column' : formation;
      if (this.b.minutes(prev.t) < this.b.minutes(start)) this.b.kf(id, start, { state: 'marching', formation: moveF, confidence: ESTIMATED, src: k.src });
      else this.b.kf(id, this.isoPlus(start, 1), { state: 'marching', formation: moveF, confidence: ESTIMATED, src: k.src });
      this.b.kf(id, end, {
        waypoints: k.waypoints?.map((w) => [w[0] + pos[0] - pose.at[0], w[1] + pos[1] - pose.at[1]] as Vec),
        pos, facing: pose.facing, formation, state: k.state ?? 'holding', morale: k.morale,
        men: k.menFrac !== undefined ? this.b.node(id).men * k.menFrac : undefined,
        confidence: k.confidence, src: k.src, note: k.note,
      });
    }
    this.poses.set(group, pose);
  }

  private isoPlus(t: string, dm: number): string {
    const m = this.b.minutes(t) + dm;
    const iso = this.b.iso(t);
    const day = iso.slice(0, 10);
    const base = this.b.minutes(`${day}T00:00`);
    const mm = m - base;
    return `${day}T${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
  }

  /** Space a leaf takes on the route (metres along it), with a 25 m gap to the next. */
  private convoySlot(id: string): number {
    const node = this.b.node(id);
    if (node.arm === 'artillery') return Math.max(1, node.guns ?? 1) * GUN_SPACING + 90;
    return footprint(node, 'column').depth + 60;
  }

  /** Metres of route a group takes in column of route. */
  convoyLength(group: string, except: string[] = []): number {
    return this.leaves(group).filter((id) => !except.includes(id)).reduce((a, id) => a + this.convoySlot(id), 0);
  }

  /**
   * Column of route: the group's leaves (infantry, then artillery, then cavalry) file along `via` at `speed`
   * m/min, each leaving when the one in front is a slot ahead, from minute `m0` (battle-minutes); each re-forms
   * in its place in `pose`. A leaf with no keyframe yet appears at via[0] when its turn comes (entering the
   * map). Returns the minute the tail arrives.
   */
  convoy(group: string, m0: number, via: Vec[], pose: Pose, speed: number, k: GroupKf = {}, notBefore = -Infinity): number {
    const lay = this.layout(group, pose, k.except, k.menFrac ?? 1);
    // Leaves already on the map go in the order they reach the route (none overtakes another on the way);
    // leaves entering the map come front row first, each row from its far end inwards. Every leaf comes up
    // behind its place and steps forward into it. (A pose whose front row would arrive after a row behind it
    // is the author's to avoid, e.g. by putting the guns behind: Pose.artAhead < 0.)
    const endP = via[via.length - 1]!;
    const rank = (id: string) => ({ artillery: 0, infantry: 1, cavalry: 2 })[this.b.node(id).arm];
    const far = (id: string) => dist(endP, lay.get(id)!.pos);
    const onMap = [...lay.keys()].every((id) => this.b.last(id, this.isoAtMin(m0)));
    const d0 = (id: string) => dist(this.b.last(id, this.isoAtMin(m0))!.pos as Vec, via[0]!);
    // depth of a leaf's place in the pose (front row first)
    const rowY = (id: string) => {
      const d: Vec = [lay.get(id)!.pos[0] - pose.at[0], lay.get(id)!.pos[1] - pose.at[1]];
      const Bv = local([0, 0], pose.facing, 0, 1);
      return Math.round((d[0] * Bv[0] + d[1] * Bv[1]) / 20);
    };
    // the side the column comes up from: from the rear (usual) or from the front (falling back on a position)
    const Bv0 = local([0, 0], pose.facing, 0, 1);
    const fromRear = (endP[0] - pose.at[0]) * Bv0[0] + (endP[1] - pose.at[1]) * Bv0[1] >= 0;
    const sgn = fromRear ? 1 : -1;
    const order = onMap ? [...lay.keys()].sort((a, b) => sgn * (rowY(a) - rowY(b)) || d0(a) - d0(b)) : [...lay.keys()].sort((a, b) => sgn * (rowY(a) - rowY(b)) || rank(a) - rank(b) || far(b) - far(a));
    // each leaf reaches via[0] one slot behind the one in front: departures allow for where each starts
    // centre to centre: half of each plus 40 m (a battery limbered up is as long as its front in battery)
    const slots: number[] = [];
    let acc = 0;
    order.forEach((id, i) => {
      if (i) acc += (this.convoySlot(order[i - 1]!) + this.convoySlot(id)) / 2;
      slots.push(acc);
    });
    acc += this.convoySlot(order[order.length - 1]!) / 2;
    const startOf = (id: string): Vec | undefined => this.b.last(id, this.isoAtMin(m0))?.pos as Vec | undefined;
    const d = order.map((id) => {
      const p = startOf(id);
      return p ? dist(p, via[0]!) : 0;
    });
    const shift = Math.max(0, notBefore + this.convoySlot(order[0]!) / 2 / speed - (m0 + d[0]! / speed), ...order.map((_, i) => (d[i]! - d[0]! - slots[i]!) / speed));
    let tail = m0;
    order.forEach((id, i) => {
      const { pos, formation } = lay.get(id)!;
      const depart = m0 + shift + (d[0]! + slots[i]! - d[i]!) / speed;
      const prev = this.b.last(id, this.isoAtMin(depart));
      const half = footprint(this.b.node(id), formation).depth / 2;
      const approach: Vec[] = [local(pos, pose.facing, 0, sgn * (half + 30))];
      let path: Vec[];
      if (!prev) {
        this.b.kfAt(id, depart, { pos: via[0], facing: bearing(via[0]!, via[1] ?? pos), formation: this.b.node(id).arm === 'artillery' ? 'battery' : 'column', state: 'marching', morale: k.morale ?? 80, confidence: ESTIMATED, src: k.src ?? src('petre') });
        path = [...via.slice(1), ...approach, pos];
      } else path = [...via, ...approach, pos];
      const from = (prev?.pos as Vec | undefined) ?? via[0]!;
      const arrive = this.routeMarch(id, depart, from, path, speed, {
        facing: pose.facing, formation, state: k.state ?? 'holding', morale: k.morale,
        men: k.menFrac !== undefined ? this.b.node(id).men * k.menFrac : undefined,
        confidence: k.confidence, src: k.src, note: k.note,
      }, !prev);
      tail = Math.max(tail, arrive);
    });
    this.poses.set(group, pose);
    void tail;
    // the minute the tail has cleared via[0]
    return m0 + shift + (d[0]! + acc) / speed;
  }

  /**
   * One leaf on the march at a steady `speed` from `from` (where it stands at `depart`) along `path`: a keyframe
   * at every vertex at its exact time (to the second), so leaves a few seconds apart stay apart; it takes up
   * `arrive` (formation, facing...) a minute after reaching the end. Infantry and cavalry face the way they go
   * in column; a battery's facing is travel + 90 deg (its guns along the road, as in TrackBuilder.march).
   * En-route keyframes are estimated. Returns the arrival minute.
   */
  routeMarch(id: string, depart: number, from: Vec, path: Vec[], speed: number, arrive: KfIn & { facing: number; state: UnitState }, entering = false): number {
    const arty = this.b.node(id).arm === 'artillery';
    const pts: Vec[] = [from, ...path];
    const travel = (i: number) => {
      const f = bearing(pts[i]!, pts[i + 1]!);
      return arty ? (f + 90) % 360 : f;
    };
    const moveF: Formation = arty ? 'battery' : 'column';
    if (!entering) this.holdUntil(id, depart, 0.5);
    // a battery wheels into its road column on the first leg (turning on the spot would sweep its neighbours)
    if (!entering) this.b.kfAt(id, depart, { state: 'marching', formation: moveF, facing: arty ? undefined : travel(0), confidence: ESTIMATED, src: arrive.src });
    let m = depart;
    for (let i = 1; i < pts.length; i++) {
      const legM = dist(pts[i - 1]!, pts[i]!) / speed;
      if (legM < 1e-6) continue;
      m += legM;
      const last = i === pts.length - 1;
      // a battery turns to its front at the last bend (its stage behind its place) and comes up in line
      const f = arty && i >= pts.length - 2 ? arrive.facing : last ? travel(i - 1) : travel(i);
      this.b.kfAt(id, m, { pos: pts[i], facing: f, formation: moveF, state: 'marching', confidence: ESTIMATED, src: arrive.src });
    }
    m += 1;
    this.b.kfAt(id, m, { ...arrive, confidence: arrive.confidence ?? 'reconstructed' });
    return m;
  }

  /**
   * Keep a leaf where it is until `lead` minutes before `t` (default 50 s), so that the change it makes at `t`
   * (stepping into a melee, into a garrison, starting a march) happens in that last moment and not over the
   * whole time since its previous keyframe.
   */
  holdUntil(id: string, t: string | number, lead = 50 / 60): void {
    const m = typeof t === 'number' ? t : this.b.minutes(t);
    const prev = this.b.last(id, this.isoAtMin(m - lead));
    if (!prev) return;
    if (this.b.minutes(prev.t) < m - lead - 1e-6) this.b.kfAt(id, m - lead, { confidence: ESTIMATED });
  }

  /** Battle time ("HH:MM[:SS]", "+Nd ..." on later days) of a battle-minute, to the second. */
  isoAtMin(m: number): string {
    const startMin = this.b.minutes(this.inp.meta.start.slice(0, 10) + 'T00:00');
    const secs = Math.round((m - startMin) * 60);
    const day = Math.floor(secs / 86400);
    const r = secs - day * 86400;
    const p = (n: number) => String(n).padStart(2, '0');
    const hm = `${p(Math.floor(r / 3600))}:${p(Math.floor((r % 3600) / 60))}${r % 60 ? `:${p(r % 60)}` : ''}`;
    return day ? `+${day}d ${hm}` : hm;
  }

  /** True when `p` lies inside a building, wall or river polygon. */
  blocked(p: Vec): boolean {
    for (const o of this.polys) {
      if (p[0] < o.bb[0] || p[0] > o.bb[2] || p[1] < o.bb[1] || p[1] > o.bb[3]) continue;
      if (inPoly(o.p, p[0], p[1])) return true;
    }
    return false;
  }

  /**
   * Route march over a river: like `routeMarch` (one leaf, steady `speed` m/min along `path` from where it stands
   * at minute `depart`, taking up `arrive` a minute after the end), for a path that crosses obstacle strips.
   *
   * The baked rivers have no gaps at their bridges, so a column on a bridge stands "in" the river polygon. Where the
   * path crosses a strip (a bridge, or a documented ford), the leaf is timed to pass the strip and its own depth on
   * either side within one battle-minute (from :02 to :58 of it, at up to `burst` m/min: a short quickening over
   * the bridge), waiting at the near end for that minute when it comes up early. So at every whole minute the leaf
   * is clear of the water, which is what the sanity check samples. Use only at bridges and fords the sources name.
   * Returns the arrival minute.
   */
  xmarch(id: string, depart: number, path: Vec[], speed: number, arrive: KfIn & { facing: number; state: UnitState }, burst = 260): number {
    const node = this.b.node(id);
    const arty = node.arm === 'artillery';
    const prev = this.b.last(id, this.isoAtMin(depart));
    if (!prev) throw new Error(`xmarch: ${id} has no keyframe before minute ${depart}`);
    const pts: Vec[] = [prev.pos as Vec, ...path];
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + dist(pts[i - 1]!, pts[i]!));
    const total = cum[cum.length - 1]!;
    const segOf = (s: number) => {
      let i = 1;
      while (i < pts.length - 1 && cum[i]! < s) i++;
      return i;
    };
    const at = (s: number): Vec => {
      const i = segOf(s);
      const l = cum[i]! - cum[i - 1]!;
      const f = l > 0 ? (s - cum[i - 1]!) / l : 0;
      return [pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * f, pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * f];
    };
    const travel = (i: number) => {
      const f = bearing(pts[i - 1]!, pts[i]!);
      return arty ? (f + 90) % 360 : f;
    };
    // the strips on the path, widened by the leaf's half-depth along the march (a battery marches guns along the road)
    const half = (arty ? (Math.max(1, node.guns ?? 1) * GUN_SPACING) / 2 : footprint(node, 'column').depth / 2) + 8;
    const wins: [number, number][] = [];
    let inside = -1;
    for (let s = 0; s <= total + 1e-6; s += 2) {
      const bl = this.blocked(at(s));
      if (bl && inside < 0) inside = s;
      if (!bl && inside >= 0) {
        wins.push([inside - 2 - half, s + half]);
        inside = -1;
      }
    }
    if (inside >= 0) throw new Error(`xmarch: ${id} ends inside an obstacle`);
    const merged: [number, number][] = [];
    for (const wv of wins) {
      const l = merged[merged.length - 1];
      if (l && wv[0] <= l[1] + 1) l[1] = Math.max(l[1], wv[1]);
      else merged.push([Math.max(0, wv[0]), Math.min(total, wv[1])]);
    }
    // the keyframes: (s, minute) at every vertex and window bound
    const marks: { s: number; m: number }[] = [];
    let s = 0;
    let m = depart;
    const goTo = (s1: number, v: number) => {
      for (let i = 1; i < pts.length; i++) if (cum[i]! > s + 1e-6 && cum[i]! < s1 - 1e-6) marks.push({ s: cum[i]!, m: m + (cum[i]! - s) / v });
      m += (s1 - s) / v;
      s = s1;
      marks.push({ s, m });
    };
    for (const [a, z] of merged) {
      goTo(a, speed);
      // cavalry is sampled every quarter-minute while it moves (lib/check CAVALRY_STEP_MIN): it trots over between
      // two quarter-minutes (from 1 s past one to 1 s short of the next); foot and guns between two whole minutes
      const g = node.arm === 'cavalry' ? 0.25 : 1;
      const lag = node.arm === 'cavalry' ? 1 / 60 : 0.03;
      const k = Math.ceil((m - lag) / g - 1e-9) * g;
      const start = k + lag;
      if (start > m + 1e-6) {
        m = start;
        marks.push({ s, m });
      }
      const need = (z - a) / (node.arm === 'cavalry' ? g - 2 * lag : 0.94);
      if (need > burst) console.warn(`xmarch ${id}: crossing of ${Math.round(z - a)} m needs ${Math.round(need)} m/min`);
      const b0 = m;
      goTo(z, need);
      // the quickening over the bridge is exempt from the per-arm speed limit (see generate.speedIssues)
      this.bursts.set(id, [...(this.bursts.get(id) ?? []), [b0, m]]);
    }
    goTo(total, speed);
    const moveF = arty ? 'battery' : 'column';
    this.holdUntil(id, depart, 0.5);
    this.b.kfAt(id, depart, { state: 'marching', formation: moveF, facing: travel(1), confidence: ESTIMATED, src: arrive.src });
    let lastM = depart;
    let pend: Vec[] = [];
    for (const mk of marks) {
      if (mk.m - lastM < 2 / 60) {
        if (mk.s < total - 1e-6) pend.push(at(mk.s));
        continue;
      }
      // facing: the way it goes from here (at a bend, the next leg; at the end, the last leg)
      const i = Math.min(segOf(mk.s + 0.5), pts.length - 1);
      this.b.kfAt(id, mk.m, { pos: at(mk.s), facing: travel(i), formation: moveF, state: 'marching', confidence: ESTIMATED, src: arrive.src, waypoints: pend });
      pend = [];
      lastM = mk.m;
    }
    m = lastM + 1;
    this.b.kfAt(id, m, { ...arrive, confidence: arrive.confidence ?? 'reconstructed' });
    return m;
  }

  /**
   * A way for a leaf in `formation` (facing `facing`) from `from` to `to` that keeps its figures out of the houses:
   * the cheapest path over a 10 m grid (within 120 m of the straight line's box), each step costing its length
   * plus the figures that would stand in buildings there (steeply past one short of what the sanity check flags). Returns
   * the corners of the path, `from` and `to` included (the straight line when that is clear).
   */
  route(id: string, from: Vec, to: Vec, facing: number, formation: Formation, men?: number, margin = 6): Vec[] {
    // short of what the sanity check flags (garrison order 4, otherwise 2), for a margin
    const lim = formation === 'garrison' ? 2 : 1;
    const flag = formation === 'garrison' ? 4 : 2;
    // and with room to spare: the most figures in the houses with the leaf where it is or `margin` m to any side
    // (between the corners of the grid below; and the figures of a shaken or routed battalion stray from their places)
    const fat = (q: Vec) => this.obstacleHits(id, q, facing, formation, men, margin);
    const d = dist(from, to);
    let straight = true;
    for (let e = 0; e <= d && straight; e += 5) {
      const q: Vec = [from[0] + ((to[0] - from[0]) * e) / (d || 1), from[1] + ((to[1] - from[1]) * e) / (d || 1)];
      if (fat(q) >= lim) straight = false;
    }
    if (straight) return [from, to];
    const C = 10;
    const x0 = Math.min(from[0], to[0]) - 120;
    const y0 = Math.min(from[1], to[1]) - 120;
    const nx = Math.ceil((Math.max(from[0], to[0]) + 120 - x0) / C) + 1;
    const ny = Math.ceil((Math.max(from[1], to[1]) + 120 - y0) / C) + 1;
    const cell = (p: Vec) => Math.round((p[1] - y0) / C) * nx + Math.round((p[0] - x0) / C);
    const ptOf = (i: number): Vec => [x0 + (i % nx) * C, y0 + Math.floor(i / nx) * C];
    const hits = new Map<number, number>();
    const pen = (i: number) => {
      let h = hits.get(i);
      if (h === undefined) {
        const q = ptOf(i);
        h = fat(q);
        // (where it would stand with as many figures in the houses as the sanity check flags: dearer still, so that
        // it goes round by the open ground if there is a way within reach)
        if (h >= flag) h += 60;
        hits.set(i, h);
      }
      // houses cost the more the more figures stand in them; past the limit steeply, but never so much that a
      // battalion goes the long way round a village rather than through a lane of it
      return h >= lim ? 20 + h * 8 : h * 3;
    };
    const s0 = cell(from);
    const goal = cell(to);
    const cost = new Map<number, number>([[s0, 0]]);
    const prev = new Map<number, number>();
    const heap: [number, number][] = [[0, s0]];
    const push = (e: [number, number]) => {
      heap.push(e);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p]![0] <= heap[i]![0]) break;
        [heap[p], heap[i]] = [heap[i]!, heap[p]!];
        i = p;
      }
    };
    const pop = (): [number, number] => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          const r = l + 1;
          let m = i;
          if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
          if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i]!, heap[m]!];
          i = m;
        }
      }
      return top;
    };
    while (heap.length) {
      const [c, i] = pop();
      if (c > (cost.get(i) ?? Infinity)) continue;
      if (i === goal) break;
      const ix = i % nx;
      const iy = Math.floor(i / nx);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const jx = ix + dx;
          const jy = iy + dy;
          if (jx < 0 || jy < 0 || jx >= nx || jy >= ny) continue;
          const j = jy * nx + jx;
          const nc = c + C * Math.hypot(dx, dy) + (j === goal ? 0 : pen(j));
          if (nc < (cost.get(j) ?? Infinity)) {
            cost.set(j, nc);
            prev.set(j, i);
            push([nc, j]);
          }
        }
      }
    }
    const cells: number[] = [goal];
    while (cells[cells.length - 1] !== s0) {
      const p = prev.get(cells[cells.length - 1]!);
      if (p === undefined) return [from, to];
      cells.push(p);
    }
    cells.reverse();
    // the fewest corners: from each point straight on to the farthest point of the path still in clear sight
    const ok = (p: Vec, q: Vec) => {
      const n = Math.ceil(dist(p, q) / 5);
      for (let j = 1; j < n; j++) {
        const r: Vec = [p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n];
        if (fat(r) >= lim) return false;
      }
      return true;
    };
    const all: Vec[] = [from, ...cells.slice(1, -1).map(ptOf), to];
    const pts: Vec[] = [from];
    let i = 0;
    while (i < all.length - 1) {
      let j = all.length - 1;
      while (j > i + 1 && !ok(all[i]!, all[j]!)) j--;
      pts.push(all[j]!);
      i = j;
    }
    return pts;
  }

  /** Figures of a leaf (in `formation`, at `p`, facing `facing`) that would stand inside a building or river. */
  obstacleHits(id: string, p: Vec, facing: number, formation: Formation, men?: number, margin = 0): number {
    const node = this.b.node(id);
    const n = Math.round((men ?? node.men) / MEN_PER_FIGURE);
    const slots = slotLayout(node.arm, formation, n, node.guns);
    // with a margin: the most, the leaf where it is or `margin` m off it to any side
    const shifts: Vec[] = margin ? [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]] : [[0, 0]];
    let most = 0;
    for (const [ox, oy] of shifts) {
      let hits = 0;
      for (const [lx, ly] of slots) {
        if (this.inside(local([p[0] + ox, p[1] + oy], facing, lx, ly))) hits++;
      }
      most = Math.max(most, hits);
    }
    return most;
  }

  /** Points of a 34 x 24 m ellipse round `c` (a melee contact zone plus margin) inside buildings or rivers. */
  private zoneHits(c: Vec, polys = this.polys): number {
    let hits = 0;
    for (let dx = -36; dx <= 36; dx += 4) {
      for (let dy = -36; dy <= 36; dy += 4) {
        if (dx * dx + dy * dy > 36 * 36) continue;
        const q: Vec = [c[0] + dx, c[1] + dy];
        for (const o of polys) {
          if (q[0] < o.bb[0] || q[0] > o.bb[2] || q[1] < o.bb[1] || q[1] > o.bb[3]) continue;
          if (inPoly(o.p, q[0], q[1])) { hits++; break; }
        }
      }
    }
    return hits;
  }

  /** Battle-minute windows in which a leaf crosses a bridge or ford at a burst (Leipzig.xmarch), per leaf. */
  readonly bursts = new Map<string, [number, number][]>();

  private spots = new Map<string, Vec>();

  /** A clear point within `radius` of `near` for a melee contact zone (fewest building points, nearest first). */
  meleeSpot(near: Vec, radius = 80): Vec {
    const key = `${near[0]},${near[1]},${radius}`;
    const hit = this.spots.get(key);
    if (hit) return hit;
    const v = this.meleeSpotOf(near, radius);
    this.spots.set(key, v);
    return v;
  }

  private meleeSpotOf(near: Vec, radius: number): Vec {
    const R = radius + 40;
    const polys = this.polys.filter((o) => o.bb[2] >= near[0] - R && o.bb[0] <= near[0] + R && o.bb[3] >= near[1] - R && o.bb[1] <= near[1] + R);
    let best: Vec = near;
    let bestHits = this.zoneHits(near, polys);
    let bestD = 0;
    for (let dx = -radius; dx <= radius; dx += 5) {
      for (let dy = -radius; dy <= radius; dy += 5) {
        const d = Math.hypot(dx, dy);
        if (d > radius) continue;
        const p: Vec = [near[0] + dx, near[1] + dy];
        const h = this.zoneHits(p, polys);
        if (h < bestHits || (h === bestHits && d < bestD)) {
          best = p;
          bestHits = h;
          bestD = d;
        }
      }
    }
    if (bestHits) console.warn(`meleeSpot near ${near.map(Math.round)}: ${bestHits} zone points in buildings`);
    return best;
  }

  /**
   * The point within `radius` of `near` (5 m grid) where a leaf in `formation` has the fewest figures inside
   * buildings, nearest first: used to set a village garrison among the houses rather than on them.
   */
  spot(id: string, near: Vec, facing: number, formation: Formation, radius = 40, men?: number, quiet = false): Vec {
    let best: Vec = near;
    let bestHits = this.obstacleHits(id, near, facing, formation, men);
    let bestD = 0;
    for (let dx = -radius; dx <= radius; dx += 5) {
      for (let dy = -radius; dy <= radius; dy += 5) {
        const d = Math.hypot(dx, dy);
        if (d > radius) continue;
        const p: Vec = [near[0] + dx, near[1] + dy];
        const h = this.obstacleHits(id, p, facing, formation, men);
        if (h < bestHits || (h === bestHits && d < bestD)) {
          best = p;
          bestHits = h;
          bestD = d;
        }
      }
    }
    if (!quiet && bestHits >= (formation === 'garrison' ? 3 : 1)) console.warn(`spot ${id} near ${near.map(Math.round)}: ${bestHits} figures in buildings`);
    return best;
  }
}
