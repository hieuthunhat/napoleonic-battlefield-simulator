/**
 * Phase 5, 16:00-19:00: the artillery duel, the Utitsa kurgan, the Russians hold the Gorki line, the Guard stays out.
 *
 * - With the Kurgan battery lost, the Russian 1st Army stands on the heights between Gorki and the Ognik, the 2nd
 *   Army behind Semyonovskoye, bent back but unbroken. Neither side attacks again in the centre: the massed guns of both sides
 *   keep up the cannonade until dark, and the troops on both sides stand in the open under it
 *   (the Preobrazhensky and Semenovsky Guard, Ostermann-Tolstoy's squares, the French cuirassiers behind the battery).
 *   By about 16:20 the infantry on both sides is fought out (Foord: 'the struggle was maintained only by the
 *   artillery'): Friant's and Konovnitsyn's battalions stop firing, and the Westphalian and Polish cuirassiers left
 *   in front of Friant since 13:00 go back to the ruins of Semyonovskoye, out of musket range.
 * - Murat, Ney and Davout ask for the Guard to finish the Russian army. Napoleon, far from France and with no other
 *   reserve, refuses: the Old and Young Guard stay where they have stood all day by Shevardino (only the Guard
 *   artillery has gone into the line).
 * - At Utitsa Poniatowski makes a last attack on the kurgan, here with Kniaziewicz's 18th Division (Biegański's
 *   brigade by battalion). Baggovut, his right uncovered by the fall of the Kurgan battery and the 2nd Army's
 *   withdrawal behind Semyonovskoye, takes the left back from the kurgan along the Old Smolensk road to the head of
 *   the Semyonovka, in line with the rest of the army, the jäger and Karpov's Cossacks covering the withdrawal. The
 *   Poles occupy the kurgan and bring up their guns, but go no further. No contact is recorded: there is no melee.
 * - At dusk (about 18:30) the firing dies away and both armies stand on the ground they hold.
 *
 * Narrative: Mikaberidze (2007), Foord (1914) for the Russians falling back on the Psarevo heights, Ségur (1825)
 * for the Guard. The times are 'reconstructed'; which Polish brigade led the last attack, the Russian line after the
 * withdrawal, the losses under the cannonade and the positions of units the sources place only by sector are
 * 'estimated'.
 */
import type { Formation, OobNode } from '../../../src/data/schema';
import { flattenOob } from '../../../src/data/validate';
import { GUN_SPACING } from '../../../src/sim/formation';
import { TrackSource } from '../../../src/sim/track';
import { ESTIMATED, type KfIn } from '../lib/builder';
import { bearing, dist, forward, local, right, type Vec } from '../lib/geo';
import { footprint } from '../lib/layout';
import type { WoodAllowance } from '../lib/woods';
import { src, type Borodino } from './common';

const E = ESTIMATED;
const RAD = Math.PI / 180;
const MIK = src('mik');
const MF = src('mikFoord');
const MS = ['mikaberidze', 'segur'];

type Arrive = KfIn & { state: NonNullable<KfIn['state']> };

/** battle-minute to clock time (the day starts at 05:30) */
const hm = (m: number): string => `${String(Math.floor((m + 330) / 60)).padStart(2, '0')}:${String((m + 330) % 60).padStart(2, '0')}`;
const plen = (pts: Vec[]): number => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);

function leavesOf(n: OobNode): OobNode[] {
  return n.children?.length ? n.children.flatMap(leavesOf) : [n];
}

// ---------------------------------------------------------------------------------------------- ids
/** split for this phase (oob.ts): Biegański's brigade of the 18th Division and the Pavlovsk brigade */
const SPLITS = ['fr-v-18div-1bde', 'ru-iii-1grdiv-2bde'];
const PL = (r: 2 | 8, n: number) => `fr-pl${r}-${n}`;
const PL_ART = 'fr-v-18div-1bde-art';
const PAV = ['ru-pavlovsk-1', 'ru-pavlovsk-3', 'ru-yekaterinoslav-1', 'ru-yekaterinoslav-3'];
const D17J = 'ru-ii-17div-3bde';
const SHAKH = 'ru-iii-3div-3bde';
const GREN1 = 'ru-iii-1grdiv-1bde';
const RU_GUNS = 'ru-iii-3div-art';
const KARPOV = 'ru-karpov';

// ---------------------------------------------------------------------------------------------- split units
const FILE_GAP = 6;
const RANK_GAP = 6;
/** a battalion's regiment, from its id (`fr-pl2-1` -> `fr-pl2`); the brigade guns are their own file */
const regimentOf = (id: string): string => id.replace(/-\d+$/, '');

/**
 * Up to 16:00 each new battalion leaf is given its own track copying where the old one-leaf brigade stood: its
 * battalions close up one behind the other in one file per regiment, the files side by side, the brigade guns
 * behind them (on the march: strung out along the way). A melee of the old leaf (the Pavlovsk Grenadiers on the
 * kurgan at 11:45) is shown as 'engaged' on the battalions: the Polish side names the brigade, whose leaves the
 * overlap check exempts.
 */
function shadowSplits(w: Borodino, until: string): void {
  const { b } = w;
  const data = b.data();
  const collapse = (nodes: OobNode[]): OobNode[] =>
    nodes.map((n) => (SPLITS.includes(n.id) ? { ...n, children: undefined } : n.children ? { ...n, children: collapse(n.children) } : n));
  const old = new TrackSource({ ...data, oob: collapse(b.oob) });
  const end = b.minutes(until);
  for (const sid of SPLITS) {
    const kfs = data.tracks[sid]!;
    const times = [...new Set([...kfs.map((k) => b.minutes(k.t)).filter((m) => m < end), end])];
    const sNode = b.node(sid);
    const all = leavesOf(sNode);
    const guns = all.filter((l) => l.arm === 'artillery');
    const files = new Map<string, OobNode[]>();
    for (const l of all.filter((x) => x.arm !== 'artillery')) files.set(regimentOf(l.id), [...(files.get(regimentOf(l.id)) ?? []), l]);
    let prevState = '';
    for (const m of times) {
      const s = old.at(m).get(sid)!;
      const onRoad = s.state === 'marching' && prevState === 'marching';
      prevState = s.state;
      const f = s.facing / RAD;
      const ak = kfs.find((k) => b.minutes(k.t) === m);
      const state = s.state === 'melee' ? 'engaged' : s.state;
      const base = { state, morale: s.morale, confidence: s.confidence, src: [...s.sourceRefs] };
      const men = (l: OobNode) => (l.men * s.men) / sNode.men;
      const put = (id: string, pos: Vec, facing: number, formation: Formation, n: number) => {
        const wp = ak?.waypoints?.map((q) => [q[0] + pos[0] - s.pos[0], q[1] + pos[1] - s.pos[1]] as Vec);
        b.kfAt(id, m, { ...base, pos, facing, formation, men: n, ...(wp?.length ? { waypoints: wp } : {}) });
      };
      const fl = [...files.values()];
      const fp = (l: OobNode) => footprint(l, s.formation, men(l));
      const widths = fl.map((ls) => Math.max(...ls.map((l) => fp(l).front)));
      const depths = fl.map((ls) => ls.reduce((a, l) => a + fp(l).depth, 0) + RANK_GAP * (ls.length - 1));
      const D = Math.max(...depths);
      const totalW = widths.reduce((a, x) => a + x, 0) + FILE_GAP * (fl.length - 1);
      let r = -totalW / 2;
      fl.forEach((ls, i) => {
        let back = -D / 2;
        for (const l of ls) {
          const d = fp(l).depth;
          put(l.id, local(s.pos as Vec, f, r + widths[i]! / 2, back + d / 2), f, s.formation, men(l));
          back += d + RANK_GAP;
        }
        r += widths[i]! + FILE_GAP;
      });
      let back = D / 2 + RANK_GAP;
      for (const g of guns) {
        const d = onRoad ? Math.max(1, g.guns ?? 1) * GUN_SPACING : footprint(g, 'battery').depth;
        put(g.id, local(s.pos as Vec, f, 0, back + d / 2), onRoad ? (f + 90) % 360 : f, 'battery', men(g));
        back += d + RANK_GAP;
      }
    }
  }
}


// ---------------------------------------------------------------------------------------------- helpers
interface Ctx {
  w: Borodino;
  go: (id: string, t: string, pos: Vec | null, facing: number | null, k?: KfIn) => void;
}

function ctx(w: Borodino): Ctx {
  const go: Ctx['go'] = (id, t, pos, facing, k = {}) => w.b.kf(id, t, { ...(pos ? { pos } : {}), ...(facing !== null ? { facing } : {}), ...k });
  return { w, go };
}

/** a move along `path` at `speed` m/min, leaving at `t0`; returns the arrival time */
function go2(c: Ctx, id: string, t0: string, path: Vec[], speed: number, facing: number, arrive: Arrive, move: KfIn = {}): string {
  const { b } = c.w;
  const m1 = b.minutes(t0) + Math.ceil(plen([b.last(id, t0)!.pos as Vec, ...path]) / speed) + 2;
  b.march(id, t0, hm(m1), path, { facing, ...arrive }, move);
  return hm(m1);
}

/**
 * Move several units as one rigid block: each keeps its offset (to the right of and behind the block's centre)
 * measured at `t0` in the frame of `f0`; the centre goes along `route` (the last point is the destination) at
 * `speed` m/min, the block turning to face each leg, and to `facing` on arrival. All units share the keyframe
 * times, so the block never closes up or shears. Returns the arrival time.
 */
function moveRigid(c: Ctx, ids: string[], t0: string, f0: number, route: Vec[], speed: number, facing: number, arrive: Arrive, move: KfIn = {}, note?: string): string {
  const { b } = c.w;
  const m0 = b.minutes(t0);
  const p0 = ids.map((id) => b.last(id, t0)!.pos as Vec);
  const c0: Vec = [p0.reduce((a, p) => a + p[0], 0) / ids.length, p0.reduce((a, p) => a + p[1], 0) / ids.length];
  const R = right(f0);
  const F = forward(f0);
  const off = p0.map((p) => [(p[0] - c0[0]) * R[0] + (p[1] - c0[1]) * R[1], -((p[0] - c0[0]) * F[0] + (p[1] - c0[1]) * F[1])] as const);
  const pts: Vec[] = [c0, ...route];
  const legF = (k: number) => bearing(pts[k]!, pts[k + 1]!);
  const common: KfIn = { state: 'marching', confidence: E, ...move };
  ids.forEach((id) => {
    if (b.minutes(b.last(id, t0)!.t) < m0) b.kf(id, t0, { ...common, facing: b.last(id, t0)!.facing });
  });
  let m = m0 + 1;
  let acc = 0;
  // the frame the offsets turn with: it follows the facing, but a block that turns about (more than 90 degrees)
  // faces about in place, its rear becoming its front, instead of wheeling through itself
  let frame = f0;
  const near = (f: number) => {
    const d = (x: number) => Math.abs(((x - frame + 540) % 360) - 180);
    return d(f) <= 90 ? f : (f + 180) % 360;
  };
  for (let k = 0; k < pts.length; k++) {
    if (k > 0) acc += Math.hypot(pts[k]![0] - pts[k - 1]![0], pts[k]![1] - pts[k - 1]![1]);
    const last = k === pts.length - 1;
    let mk = k === 0 ? m : Math.max(m + 1, m0 + 1 + Math.round(acc / speed));
    if (last) {
      // arrive still facing the way the block marched, then turn to `facing` in the next minute
      const fl = legF(k - 1);
      frame = near(fl);
      ids.forEach((id, i) => b.kfAt(id, mk, { ...common, pos: local(pts[k]!, frame, off[i]![0], off[i]![1]), facing: fl }));
      mk += 1;
    }
    const f = last ? facing : legF(k);
    frame = near(f);
    ids.forEach((id, i) => {
      const pos = local(pts[k]!, frame, off[i]![0], off[i]![1]);
      if (last) b.kfAt(id, mk, { ...move, confidence: move.confidence ?? 'reconstructed', ...arrive, pos, facing: f });
      else b.kfAt(id, mk, { ...common, pos, facing: f, note: k === 0 && i === 0 ? note : undefined });
    });
    m = mk;
  }
  return hm(m);
}

/** A brigade whose leaves all have their own tracks keeps its card at their men-weighted centre (every 10 minutes). */
function follow(w: Borodino, parent: string, from: string, to: string): void {
  const { b } = w;
  const kids = leavesOf(b.node(parent)).map((l) => l.id);
  const src0 = new TrackSource(b.data());
  for (let m = b.minutes(from) + 10; m <= b.minutes(to); m += 10) {
    const ss = kids.map((k) => src0.at(m).get(k)).filter((s): s is NonNullable<typeof s> => s !== undefined && s.men > 0);
    if (!ss.length) continue;
    const men = ss.reduce((a, s) => a + s.men, 0);
    const big = ss.reduce((a, s) => (s.men > a.men ? s : a));
    b.kfAt(parent, m, {
      pos: [ss.reduce((a, s) => a + s.pos[0] * s.men, 0) / men, ss.reduce((a, s) => a + s.pos[1] * s.men, 0) / men],
      facing: big.facing / RAD,
      formation: big.formation === 'garrison' ? 'column' : big.formation,
      state: big.state === 'melee' ? 'engaged' : big.state,
      men,
      morale: big.morale,
      confidence: E,
      src: [...new Set(ss.flatMap((s) => s.sourceRefs))].sort(),
    });
  }
}

/** a unit with no keyframe after `t` (untouched by the authored moves of this phase) */
const idleAfter = (w: Borodino, id: string, t: string): boolean => {
  const l = w.b.last(id);
  return l !== undefined && w.b.minutes(l.t) < w.b.minutes(t);
};

// ---------------------------------------------------------------------------------------------- Utitsa
/** Biegański's battalions: the 2nd Line on the left, the 8th on the right, 1st battalions in front */
const PL_ROWS = [[PL(2, 1), PL(8, 1)], [PL(2, 2), PL(8, 2)], [PL(2, 3), PL(8, 3)]];
const PL_FORM: Vec = [6030, 7990];
const PL_KURGAN: Vec = [6400, 7860];
/** the Russian left after the withdrawal, facing the kurgan (south-south-west) */
const RU_F = 205;
const RU_GUNS_POS: Vec = [6800, 7360];
const PAV_POS: Vec = [7090, 7480];
const GREN1_POS: Vec = [6560, 7180];
const D17J_POS: Vec = [6700, 7450];
const SHAKH_POS: Vec = [6680, 7010];
const KARPOV_POS: Vec = [6900, 7700];

function utitsa(c: Ctx): void {
  const { go, w } = c;
  const { b } = w;
  // ---- 16:05 the Polish and Russian guns at Utitsa duel across the kurgan
  for (const id of ['fr-v-16div-art', 'fr-v-18div-art', 'fr-v-art', RU_GUNS]) go(id, '16:05', null, null, { state: 'engaged', src: MIK, confidence: E });

  // ---- 16:12-16:42 Biegański's brigade comes up from the Old Smolensk road and forms up south of the guns
  const POLES = [...PL_ROWS.flat(), PL_ART];
  const tForm = moveRigid(c, POLES, '16:12', 70, [[5560, 8200], [5800, 8120], PL_FORM], 32, 60, { state: 'holding', formation: 'column', src: MIK, confidence: E }, { src: MIK });
  for (const id of POLES) {
    b.kfAt(id, b.minutes(tForm) + 1, { state: 'engaged', src: MIK, confidence: E, note: id === PL(2, 1) ? "Poniatowski brings up Biegański's brigade of the 18th Division for a last attack on the kurgan" : undefined });
  }
  // the 30th and 48th Jäger skirmish with them from the slope below the kurgan
  go(D17J, '16:30', null, null, { state: 'engaged', src: MIK, confidence: E });

  // ---- 16:40-17:20 Baggovut takes the left back from the kurgan towards the head of the Semyonovka; the second
  // line goes first, then the guns and the grenadiers beside the kurgan, the jäger and the Cossacks last
  go2(c, SHAKH, '16:40', [[6880, 7700], [6800, 7250], SHAKH_POS], 50, RU_F, { state: 'holding', formation: 'column', src: MIK, confidence: E }, { formation: 'column', src: MIK });
  go2(c, GREN1, '16:55', [GREN1_POS], 50, RU_F, { state: 'holding', src: MIK, confidence: E, note: 'Baggovut takes the left back from the kurgan to the head of the Semyonovka, in line with the rest of the army' }, { src: MIK });
  // the guns go back by prolonge, firing as they go, their front to the enemy
  go(RU_GUNS, '17:00', null, null, { state: 'engaged', src: MIK, confidence: E });
  go(RU_GUNS, '17:01', null, RU_F, { state: 'marching', src: MIK, confidence: E });
  go(RU_GUNS, '17:10', RU_GUNS_POS, RU_F, { state: 'marching', src: MIK, confidence: E });
  go(RU_GUNS, '17:11', null, RU_F, { state: 'engaged', src: MIK, confidence: E, note: 'The guns go back by prolonge and open again from the new line' });
  moveRigid(c, PAV, '17:02', 245, [[6800, 7700], PAV_POS], 50, RU_F, { state: 'holding', formation: 'column', src: MIK, confidence: E }, { src: MIK }, 'The Pavlovsk Grenadiers go back from the kurgan they retook at noon');
  go2(c, D17J, '17:08', [D17J_POS], 45, RU_F, { state: 'engaged', formation: 'open-order', src: MIK, confidence: E, note: 'The jäger cover the withdrawal and take post in front of the new line' }, { formation: 'open-order', state: 'engaged', src: MIK });
  go2(c, KARPOV, '17:14', [[6650, 8000], KARPOV_POS], 90, 230, { state: 'holding', src: MIK, confidence: E }, { src: MIK });

  // ---- 17:08-17:21 the Poles follow and occupy the kurgan
  const tKur = moveRigid(c, POLES, '17:08', 60, [[6200, 7880], PL_KURGAN], 35, 25, { state: 'engaged', formation: 'column', src: MIK }, { src: MIK });
  if (b.minutes(tKur) > b.minutes('17:24')) throw new Error(`the Poles reach the kurgan at ${tKur}`);
  b.kf(PL(2, 1), '17:25', { state: 'engaged', src: MIK, note: 'The Poles occupy the Utitsa kurgan' });
  go2(c, 'fr-v-16div-1bde', '17:12', [[6250, 8060]], 40, 30, { state: 'holding', src: MIK, confidence: E }, { src: MIK });
  // the Polish divisional guns go up onto the kurgan and open on the new Russian line
  go2(c, 'fr-v-16div-art', '17:22', [[5780, 8040], [6050, 7980], [6250, 7760], [6450, 7740]], 70, 25, { state: 'engaged', src: MIK, confidence: E, note: 'The Polish guns go up onto the kurgan and open on the new Russian line' }, { src: MIK });
}

// ---------------------------------------------------------------------------------------------- the centre
/** units standing in the open under the cannonade, with what it costs them by dusk (estimated) */
const UNDER_FIRE: [string, number, string?][] = [
  ['ru-v-gddiv-1bde', 0.08, 'The Preobrazhensky and Semenovsky Guard stand in the open under the French guns, losing men without firing a shot'],
  ['ru-iv-11div-1bde', 0.1, "Ostermann-Tolstoy's squares stand under the guns of the battery"],
  ['ru-iv-23div-1bde', 0.1],
  ['ru-4cav-1bde', 0.06],
  ['ru-4cav-2bde', 0.06],
  ['ru-4cav-3bde', 0.05],
  ['fr-iicav-2cuir-1bde', 0.08, 'The cuirassiers behind the battery stand under the Russian guns'],
  ['fr-iicav-2cuir-2bde', 0.08],
  ['fr-iicav-2cuir-3bde', 0.08],
  ['fr-saxon-gdc', 0.08],
  ['fr-saxon-zastrow', 0.08],
  ['fr-ivcav-7cuir-2bde', 0.06, "Lepel's Westphalians stand by the ruins of Semyonovskoye under the Russian guns"],
  ['fr-pl-14cuir', 0.06],
];

/**
 * Lepel's Westphalian cuirassiers and the 14th Polish Cuirassiers, left at 13:00 in front of Friant's battalions
 * off the flank of Konovnitsyn's 3rd Division, go back about 400 m to the ground just east of the Semyonovskoye
 * ruins, among Friant's battalions and in front of his guns, facing the Russian line (estimated).
 */
const SEM_CAV: [string, Vec][] = [
  ['fr-ivcav-7cuir-2bde', [5210, 5885]],
  ['fr-pl-14cuir', [5090, 5860]],
];
const SEM_CAV_F = 70;

/** the Semyonovskoye sector, where the infantry fighting stops about 16:00-16:20 (Foord) */
const SEM_BOX = { x0: 4300, x1: 5900, y0: 5450, y1: 6600 };

function centre(c: Ctx): void {
  const { go, w } = c;
  const { b } = w;
  // ---- 16:02-16:20 the cuirassiers in front of Friant go back to the ruins of Semyonovskoye
  for (const [id, pos] of SEM_CAV) {
    go2(c, id, '16:02', [pos], 28, SEM_CAV_F, {
      state: 'engaged', formation: 'column', src: MIK, confidence: E,
      note: id === SEM_CAV[0]![0] ? 'The Westphalian cuirassiers go back from the Russian line to the ruins of Semyonovskoye and stand there under the guns' : undefined,
    }, { formation: 'column', src: MIK });
  }
  // ---- 16:20 Foord: 'the infantry and cavalry on both sides were fairly fought out, and the struggle was
  // maintained only by the artillery'. The infantry still firing in the Semyonovskoye sector stands down, with the
  // last of its losses (estimated); the units under the cannonade are in UNDER_FIRE.
  const flat = flattenOob(b.oob);
  const snap = new TrackSource(b.data()).at(b.minutes('16:00'));
  for (const s of snap.values()) {
    const n = flat.get(s.id)!.node;
    if (n.children?.length || n.arm !== 'infantry' || s.state !== 'engaged' || s.men <= 0 || !idleAfter(w, s.id, '16:01')) continue;
    const [x, y] = s.pos;
    if (x < SEM_BOX.x0 || x > SEM_BOX.x1 || y < SEM_BOX.y0 || y > SEM_BOX.y1) continue;
    go(s.id, '16:05', null, null, { state: 'engaged', src: MF, confidence: E });
    go(s.id, '16:20', null, null, {
      state: 'holding', men: Math.round(s.men * 0.98), src: MF, confidence: E,
      note: s.id === 'ru-iii-3div-1bde' ? 'The infantry on both sides is fought out; from now on only the guns keep up the fight' : undefined,
    });
  }
  for (const [id, loss, note] of UNDER_FIRE) {
    const k = b.last(id, '16:00')!;
    go(id, '17:30', null, null, { state: 'engaged', men: k.men * (1 - loss / 2), src: MIK, confidence: E, note });
    go(id, '18:30', null, null, { state: 'holding', men: k.men * (1 - loss), src: MIK, confidence: E });
  }
  // the remnants of the 24th Division and the jäger re-form behind the Ognik
  go('ru-vi-24div-3bde', '16:30', null, 270, { state: 'holding', morale: 45, src: MIK, confidence: E });
}

// ---------------------------------------------------------------------------------------------- the whole line
/**
 * The cannonade along the whole front: every battery within 2 km of an enemy unit at 16:00 and not moved in this
 * phase fires until dusk; the guns fall silent and the troops still 'engaged' stand down at 18:40. Units still
 * rallying or wavering at 16:00 have re-formed by 16:40.
 */
function wholeLine(c: Ctx): void {
  const { w } = c;
  const { b } = w;
  const flat = flattenOob(b.oob);
  const snap = new TrackSource(b.data()).at(b.minutes('16:00'));
  const leaves = [...snap.values()].filter((s) => !flat.get(s.id)!.node.children?.length && s.men > 0);
  for (const s of leaves) {
    const n = flat.get(s.id)!.node;
    if (n.arm !== 'artillery' || !idleAfter(w, s.id, '16:05')) continue;
    const near = Math.min(...leaves.filter((o) => flat.get(o.id)!.node.side !== n.side).map((o) => dist(s.pos as Vec, o.pos as Vec)));
    if (near < 2000 && s.state !== 'engaged') b.kf(s.id, '16:05', { state: 'engaged', src: MIK, confidence: E });
  }
  for (const id of b.trackedIds()) {
    const k = b.last(id)!;
    if (SPLITS.includes(id) || !idleAfter(w, id, '16:40') || !['rallying', 'wavering'].includes(k.state) || k.men <= 0) continue;
    b.kf(id, '16:40', { state: 'holding', morale: Math.min(70, k.morale + 10), src: k.sourceRefs, confidence: E });
  }
  for (const id of b.trackedIds()) {
    const k = b.last(id)!;
    if (SPLITS.includes(id) || !idleAfter(w, id, '18:40') || k.state !== 'engaged') continue;
    b.kf(id, '18:40', { state: 'holding', src: k.sourceRefs, confidence: E });
  }
}

// ---------------------------------------------------------------------------------------------- events
function events(c: Ctx): void {
  const { b } = c.w;
  b.event('16:00', "With the Kurgan battery lost, Barclay holds the 1st Army on the heights between Gorki and the Ognik; the 2nd Army stands behind Semyonovskoye towards the Psarevo heights. The Russian line is bent back but unbroken, and neither side attacks again in the centre.", ['ru-vii-26div-1bde', 'ru-iv-11div-1bde', 'ru-v-gddiv-1bde', 'ru-vi-7div-1bde'], 'reconstructed', MF);
  b.event('16:00', "Murat, Ney and Davout ask for the Guard to finish the Russian army. Napoleon, far from France and with no other reserve, refuses: the Old and Young Guard stay where they have stood all day by Shevardino. Only the Guard artillery has gone into the line.", ['fr-guard-3div-2bde', 'fr-guard-3div-1bde', 'fr-guard-2div-1bde', 'fr-guard-art-foot'], 'reconstructed', MS);
  b.event('16:05', 'The artillery duel goes on along the whole front until dark. The troops of both sides stand in the open under it: the Preobrazhensky and Semenovsky Guard and Ostermann-Tolstoy\'s squares lose men without firing a shot, and so do the French cuirassiers behind the battery.', ['fr-iv-art', 'fr-guard-art-foot', 'ru-viii-art', 'ru-v-gddiv-1bde', 'fr-iicav-2cuir-2bde'], 'reconstructed', MIK);
  b.event('16:12', "Poniatowski prepares a last attack on the Utitsa kurgan, here with Biegański's brigade of Kniaziewicz's 18th Division, under the fire of the Polish batteries.", [PL(2, 1), PL(8, 1), 'fr-v-16div-art', RU_GUNS], 'estimated', MIK);
  b.event('17:00', "Baggovut, his right uncovered since the Kurgan battery fell and the 2nd Army went back behind Semyonovskoye, takes the left back from the kurgan along the Old Smolensk road to the head of the Semyonovka, in line with the rest of the army. The jäger and Karpov's Cossacks cover the withdrawal.", [GREN1, PAV[0]!, RU_GUNS, D17J, KARPOV], 'reconstructed', MIK);
  b.event('17:25', 'The Poles occupy the Utitsa kurgan and bring up their guns, but go no further.', [PL(2, 1), 'fr-v-16div-art', 'fr-v-16div-1bde'], 'reconstructed', MIK);
  b.event('18:30', 'Dusk. The cannonade slackens and dies away; both armies stand on the ground they hold. Kutuzov at first means to fight on the next day.', ['ru-v-gddiv-1bde', 'fr-iv-art', 'ru-iv-11div-1bde'], 'reconstructed', MIK);
}

/** a keyframe for each unit of each event of this phase at the event's time (where track.ts would put it) */
function pinEvents(w: Borodino, from: string): void {
  const { b } = w;
  const src0 = new TrackSource(b.data());
  for (const ev of b.data().events.filter((e) => b.minutes(e.t) >= b.minutes(from))) {
    const m = b.minutes(ev.t);
    for (const id of ev.units) {
      const kfs = b.keyframes(id);
      if (kfs.some((k) => b.minutes(k.t) === m)) continue;
      const next = kfs.find((k) => b.minutes(k.t) > m);
      if (next?.waypoints?.length) throw new Error(`pin ${id} @${ev.t}: inside a multi-leg move`);
      const s = src0.at(m).get(id)!;
      b.kfAt(id, m, { pos: [s.pos[0], s.pos[1]], facing: s.facing / RAD, formation: s.formation, state: s.state === 'melee' ? 'engaged' : s.state, men: s.men, morale: s.morale, confidence: E, src: [...s.sourceRefs] });
    }
  }
}

export function phase5(w: Borodino): void {
  shadowSplits(w, '16:00');
  const c = ctx(w);
  utitsa(c);
  centre(c);
  events(c);
  wholeLine(c);
  pinEvents(w, '16:00');
  for (const id of SPLITS) follow(w, id, '16:00', '19:00');
  w.b.holdAll('19:00');
}

/** Regiments split for this phase: none (the battalions hang directly under their brigades). */
export const PHASE5_ROLLUPS: string[] = [];

export function phase5Woods(): WoodAllowance[] {
  return [{ match: /^fr-(pl[28]-\d|v-18div-1bde-art)$/, until: '08:30', why: 'V Corps on the Old Smolensk road through the forest (the battalions drawn for phase 5)' }];
}
