/**
 * Phase 6, 19 October 07:00-14:00: the storming of Leipzig. In the night the army streamed through the city and over
 * the Lindenau causeway: Bertrand, Mortier, the Guard, Oudinot, the cavalry corps, Augereau and Victor, and towards
 * morning the II, IX and V Corps. The rearguard (Macdonald, with Marmont and Poniatowski) held the suburbs, about
 * 30,000 men on a perimeter of 6,500 paces, while the rest got away. The Allies advanced concentrically at 7 A.M.;
 * by 10 A.M. they stood outside the suburbs all round the city; after a pause for negotiations that came to nothing
 * the attack recommenced soon after 10.30; by 11.30 the French had been driven from the suburbs into the inner
 * city. The fighting was fiercest at the Grimma Gate, which the Baden troops had shut against their own side, and
 * at the bridge over the Parthe; the Hessians at the Grimma Gate surrendered about 12.30. Shortly before 1 P.M. a
 * corporal of sappers, seeing Sacken's skirmishers in the meadows north of the causeway, blew the Elster bridge:
 * the troops still on the Leipzig side surrendered; Macdonald swam the Elster on his horse, Poniatowski was
 * drowned. At 1 P.M. the fighting was practically over and the sovereigns rode in by the Grimma Gate.
 *
 * Narrative and times: Petre (1912), chapter XXI, pp. 372-384 (after Friederich). His times: 2 A.M. (the rearguard
 * draws in to the suburbs), 7 A.M. (the Allies advance; Bertrand's report from Weissenfels), about 8 A.M. (Bülow
 * drives the French from Reudnitz), 9 A.M. (Napoleon at the King of Saxony's), 10 A.M. (the Allies before the
 * suburbs; the pause), 10.30 (the attack resumed), 11 A.M. (Napoleon at the Lindenau mill; Blücher's cavalry over
 * the Elster at Schkeuditz), 11.30 (the suburbs lost), about 12.30 (the Hessians surrender), shortly before 1 P.M.
 * (the bridge blown) and 1 P.M. (the fighting over). Moves between them are 'estimated'.
 *
 * Division-level detail (spec §5.4): the rearguard is laid out sector by sector as Petre gives it (Durutte in the
 * Halle suburb with two of Souham's divisions behind him; Ricard and the 22nd Division to the Hintertor; the other
 * two divisions of Marmont from the Blindentor to the outer Grimma Gate; Macdonald's XI Corps from there to the
 * Windmill Gate, Marchand's Baden brigade on its right and the Hessians before the inner Grimma Gate; Rottembourg and
 * Poniatowski from the Windmill Gate to the Pleisse; Dombrowski in the north-west corner). Battalions are drawn at
 * the four flashpoints Petre names: the south (the Poles), the Grimma Gate, the Parthe bridge (Durutte) and the
 * north-west corner (Dombrowski). Which battalions fought there is not recorded: the ones drawn are estimated.
 *
 * What is not drawn, and why:
 * - The stream over the causeway. From the Ranstädt Gate to the far end of the Elster bridge the causeway runs for
 *   some 600 m between two rows of houses and over the mill-races, too narrow for a battalion drawn as a block to
 *   pass. The units that went over in the night are drawn west of Lindenau, on the road to Lützen and Weissenfels
 *   (beyond the west edge of the map in fact), where they stand for the rest of the replay; the stragglers and
 *   wagons that crowded the causeway by day are told by events.
 * - The fall back into the inner city at 11.30. The inner city has no room to draw 30,000 men among its houses: the
 *   battalions at the flashpoints are driven back towards the wall; the rest fall back from their suburb lines to
 *   the open promenade and glacis outside the wall (toTheWall, places and times estimated) and stand there, engaged,
 *   until they surrender at 1 P.M. What part of each got over the causeway before the bridge went up is not
 *   recorded; they are drawn surrendering whole.
 * - Yorck's corps, which marched for Halle at 8 P.M. on the 18th, is drawn by the north-west edge of the map.
 *
 * Winzingerode and the Swedes (northBivouac, swedes). Petre does not name Winzingerode's corps in the storming: it is
 * drawn in its bivouac north of the Wurzen road all day. He has the Swedes at Reudnitz after 1 P.M.; they are drawn
 * marching there behind Bülow in the morning (route and times estimated). The English Wikipedia article (after
 * Chandler p. 934, Vegesack and Mankell) has Charles John send his light infantry into the final assault, the
 * Swedish jäger losing 35 dead and 173 wounded and taking 647 prisoners: they are drawn as Reuterskiöld's brigade
 * (which had the Värmland Jäger) going in behind Hessen-Homburg on the Grimma road, engaged but in no melee (where
 * and against whom they fought is not recorded).
 */
import { ESTIMATED } from '../lib/builder';
import { bearing, dist, local, type Vec } from '../lib/geo';
import { footprint } from '../lib/layout';
import type { Formation, UnitState } from '../../../src/data/schema';
import { src, type Leipzig, type Pose } from './common';
import { melee, mv, outOfVillage, xgroup } from './phase2';
import { lay, move, state } from './phase4';

const P = (x: number, y: number, facing: number, formation: Pose['formation'], extra: Partial<Pose> = {}): Pose => ({ at: [x, y], facing, formation, ...extra });
/** A clock time on the 19th. */
export const T = (hm: string): string => `+3d ${hm}`;
const S = () => src('petre');
const START = T('07:00');
export const END = T('14:00');
/** The key moments of the day (events): every leaf on the field has a keyframe at each. */
const KEY = ['08:00', '10:00', '10:30', '11:30', '12:30', '12:55', '13:00'].map(T);

/** The French leaves of the rearguard (placed in the suburbs at 07:00), filled by `rearguard`. */
const REAR = new Set<string>();

// ---------------------------------------------------------------------------------------------------------
// The night: the army over the causeway; the rearguard in the suburbs
// ---------------------------------------------------------------------------------------------------------

/** One leaf at 07:00 (in a village or suburb: the nearest place among the houses with fewest figures in them). */
function put(w: Leipzig, id: string, at: Vec, facing: number, formation: Formation, k: { state?: UnitState; note?: string; conf?: 'reconstructed' | 'estimated' } = {}): Vec {
  const pos = formation === 'garrison' ? w.spot(id, at, facing, formation, 60) : w.obstacleHits(id, at, facing, formation) ? w.spot(id, at, facing, formation, 60) : at;
  const prev = w.b.last(id);
  w.b.kf(id, START, {
    pos, facing, formation, state: k.state ?? 'holding',
    morale: prev ? Math.min(70, Math.max(45, prev.morale + 10)) : 70,
    confidence: k.conf ?? ESTIMATED, src: S(), note: k.note,
  });
  if (w.b.node(id).side === 'fr') REAR.add(id);
  return pos;
}

/** Every leaf of a group at 07:00 in `pose` (nudged clear of the houses). */
function place(w: Leipzig, group: string, pose: Pose, k: { note?: string; conf?: 'reconstructed' | 'estimated'; except?: string[] } = {}): void {
  let first = true;
  for (const [id, { pos, formation }] of lay(w, group, pose, k.except ?? [])) {
    put(w, id, pos, pose.facing, formation, { note: first ? k.note : undefined, conf: k.conf });
    first = false;
  }
}

/**
 * The rearguard at 07:00 (Petre pp. 375-376). At 2 A.M. the corps told off for the defence drew back from their
 * advanced positions to the suburbs; gates closed, hedges and fences banked up, batteries at the ends of streets.
 */
function rearguard(w: Leipzig): void {
  const R = { conf: 'reconstructed' as const };
  // (1) the Halle suburb: Durutte's division, beyond the Parthe; two divisions of Souham's III Corps behind him, on
  // the open ground between the Parthe and the Ranstädt Gate
  put(w, 'fr-vii-32div-devaux', [5545, 5250], 30, 'garrison', { ...R, note: "Durutte's division, all that is left of the VII Corps, holds the Halle suburb beyond the Parthe" });
  put(w, 'fr-vii-32div-jarry-fr', [5570, 5080], 20, 'garrison', R);
  put(w, 'fr-vii-32div-jarry-wurzb', [5730, 5200], 30, 'column', R);
  put(w, 'fr-vii-32div-art', [5870, 5300], 30, 'battery', R);
  place(w, 'fr-iii-8div-bony', P(5655, 5650, 0, 'column', { gap: 12 }), { ...R, note: "Brayer's division (Souham's III Corps) behind Durutte", except: ['fr-iii-8div-art'] });
  place(w, 'fr-iii-8div-fournier', P(5655, 5760, 0, 'column', { gap: 12 }), R);
  place(w, 'fr-iii-9div', P(5655, 5850, 0, 'column', { gap: 20 }), { ...R, except: ['fr-iii-9div-art'], note: "Delmas' division behind Durutte" });
  put(w, 'fr-iii-8div-art', [6150, 5450], 350, 'battery');
  put(w, 'fr-iii-9div-art', [6440, 5270], 20, 'battery');
  // (2) on Durutte's right, to the Hintertor: Ricard's division, the 22nd behind it
  place(w, 'fr-iii-11div', P(6300, 5370, 20, 'column', { gap: 20 }), { ...R, note: "Ricard's division on Durutte's right, as far as the Hintertor" });
  place(w, 'fr-vi-22div-coehorn', P(6330, 5600, 20, 'column', { gap: 12 }), { ...R, note: 'The 22nd Division (VI Corps) behind Ricard' });
  place(w, 'fr-vi-22div-choisy', P(6150, 5800, 20, 'column', { gap: 12 }), { ...R, except: ['fr-vi-22div-art'] });
  put(w, 'fr-vi-22div-art', [6750, 5250], 30, 'battery');
  // (3) from the Blindentor to the outer Grimma Gate: the other two divisions of Marmont's VI Corps
  place(w, 'fr-vi-20div-pelleport', P(6820, 6060, 90, 'column', { gap: 8 }), { ...R, note: "Marmont's 20th and 21st Divisions from the Blindentor to the outer Grimma Gate" });
  place(w, 'fr-vi-20div-joubert', P(6620, 6060, 90, 'column', { gap: 8 }), R);
  place(w, 'fr-vi-21div-jamin', P(6430, 6050, 90, 'column', { gap: 8 }), R);
  place(w, 'fr-vi-21div-buquet', P(6820, 5520, 20, 'column', { gap: 10 }), R);
  put(w, 'fr-vi-20div-art', [7150, 6040], 90, 'battery');
  put(w, 'fr-vi-21div-art', [7300, 5650], 70, 'battery');
  // (4) from the Grimma Gate to the Windmill Gate: Ledru's and Gérard's divisions of Macdonald's XI Corps, with
  // Charpentier's and Marchand's in reserve; Marchand's Baden brigade on the right, the Hessians before the inner
  // Grimma Gate
  place(w, 'fr-xi-31div', P(6380, 6920, 160, 'column', { gap: 12 }), { ...R, except: ['fr-xi-31div-art'], note: "Ledru's and Gérard's divisions of Macdonald's XI Corps from the Grimma Gate to the Windmill Gate" });
  put(w, 'fr-xi-31div-art', [6480, 7120], 160, 'battery');
  place(w, 'fr-xi-35div', P(6800, 7000, 150, 'column', { gap: 12 }), { ...R, except: ['fr-xi-35div-art'] });
  put(w, 'fr-xi-35div-art', [6950, 7180], 150, 'battery');
  place(w, 'fr-xi-36div', P(6300, 6740, 160, 'column', { gap: 12 }), { ...R, except: ['fr-xi-36div-art'], note: "Charpentier's division in reserve" });
  place(w, 'fr-xi-39div-stockhorn', P(6560, 6790, 160, 'column', { gap: 12 }), { ...R, note: "Marchand's Baden brigade on the right of the reserve" });
  place(w, 'fr-xi-39div-emil', P(6270, 6320, 90, 'column', { gap: 30 }), { ...R, note: 'The Hessian brigade before the inner Grimma Gate' });
  // (5) from the Windmill Gate to the Pleisse: Rottembourg's two Old Guard battalions and Poniatowski's corps
  place(w, 'fr-guard-og2-rottembourg', P(5950, 6900, 170, 'column', { gap: 20 }), { ...R, note: "Rottembourg's foreign division of the Old Guard (two battalions) at the Windmill Gate" });
  const sier = ['fr-viii-26div-sierawski-1-vist', 'fr-viii-26div-sierawski-2-vist', 'fr-viii-26div-sierawski-1-1', 'fr-viii-26div-sierawski-2-1'];
  put(w, sier[0]!, [5575, 7090], 180, 'garrison', { ...R, note: "Poniatowski's Poles hold the south, from the Windmill Gate to the Pleisse" });
  put(w, sier[1]!, [5575, 7210], 180, 'garrison', R);
  put(w, sier[2]!, [5800, 7130], 200, 'garrison', R);
  put(w, sier[3]!, [5940, 7270], 200, 'garrison', R);
  place(w, 'fr-viii-26div-sierawski', P(5720, 6900, 180, 'column', { gap: 15 }), { except: sier });
  place(w, 'fr-viii-26div-malachowski', P(6180, 7330, 170, 'column', { gap: 12 }), R);
  place(w, 'fr-viii-26div-grabowski', P(5500, 7420, 190, 'column', { gap: 12 }), R);
  // Dombrowski's division in the north-west corner, before the Rosenthal and the Pfaffendorf farm
  put(w, 'fr-27div-zoltowski', w.b.last('fr-27div-zoltowski')!.pos as Vec, 340, 'column', { ...R, note: "Dombrowski's Poles in the north-west corner of the suburbs, before the Rosenthal" });
  put(w, 'fr-27div-art', w.b.last('fr-27div-art')!.pos as Vec, w.b.last('fr-27div-art')!.facing, 'battery');
  // the inner city: Hochberg, governor in Arrighi's place, with two Baden battalions
  put(w, 'fr-margaron-hochberg-lingg', [5560, 5950], 0, 'garrison', { ...R, note: 'Count von Hochberg, governor of the inner city, with two Baden battalions' });
  put(w, 'fr-margaron-hochberg-2baden', [5900, 6100], 0, 'garrison', R);
}

/**
 * Leaves in a park: rows running east to west between x0 and x1 from y0 southwards to y1, each leaf in column
 * facing `facing` (artillery in battery facing south, its guns in a line along the row), clear of the houses.
 */
function park(w: Leipzig, ids: string[], box: [number, number, number, number], facing: number, note: (id: string) => string | undefined): void {
  const [x0, y0, x1, y1] = box;
  const GAP = 18;
  let y = y0;
  let x = x1;
  let rowH = 0;
  for (const id of ids) {
    const node = w.b.node(id);
    const arty = node.arm === 'artillery';
    const f = arty ? 180 : facing;
    const fp = footprint(node, arty ? 'battery' : 'column');
    // extent along the row (x) and across it (y)
    const ex = arty ? fp.front : Math.abs(Math.sin((facing * Math.PI) / 180)) * fp.depth + Math.abs(Math.cos((facing * Math.PI) / 180)) * fp.front;
    const ey = arty ? fp.depth : Math.abs(Math.sin((facing * Math.PI) / 180)) * fp.front + Math.abs(Math.cos((facing * Math.PI) / 180)) * fp.depth;
    let pos: Vec | undefined;
    for (let tries = 0; tries < 400 && !pos; tries++) {
      if (x - ex < x0) {
        x = x1;
        y += rowH + GAP;
        rowH = 0;
      }
      if (y + ey > y1) throw new Error(`park: no room for ${id}`);
      const q: Vec = [x - ex / 2, y + ey / 2];
      if (w.obstacleHits(id, q, f, arty ? 'battery' : 'column', undefined, 12) === 0) pos = q;
      else x -= 20;
    }
    if (!pos) throw new Error(`park: no clear place for ${id}`);
    w.b.kf(id, START, { pos, facing: f, formation: arty ? 'battery' : 'column', state: 'holding', morale: 50, confidence: ESTIMATED, src: S(), note: note(id) });
    x = pos[0] - ex / 2 - GAP;
    rowH = Math.max(rowH, ey);
  }
}

/** The groups that crossed in the night, in the order of march Petre gives (p. 374) after those already gone. */
const GONE_ORDER = [
  'fr-iv', 'fr-vii-13div', 'fr-margaron', 'fr-guard-yg2', 'fr-guard-cav', 'fr-guard-og1', 'fr-guard-og2', 'fr-guard-yg1',
  'fr-guard', 'fr-ivcav', 'fr-ix', 'fr-ii', 'fr-iicav', 'fr-icav', 'fr-vcav', 'fr-v', 'fr-xi', 'fr-iii', 'fr-vi', 'fr-vii',
  'fr-viii', 'fr-27div', 'fr-army',
];

/** The defectors of the 18th stay by the east edge (side never changes: see phase 5). */
const WENT_OVER = ['fr-vi-25lcb', 'fr-vii-26lcb', 'fr-vii-24div'];

function night(w: Leipzig): void {
  rearguard(w);
  // the French leaves not in the rearguard: over the causeway in the night, on the road to Lützen beyond Lindenau
  const leaves = [...w.b.nodes.entries()].filter(([id, e]) => !e.node.children?.length && e.node.side === 'fr' && w.b.last(id) && !REAR.has(id)).map(([id]) => id);
  const went = (id: string) => WENT_OVER.some((g) => id === g || id.startsWith(`${g}-`));
  const rank = (id: string) => {
    const i = GONE_ORDER.findIndex((g) => id === g || id.startsWith(`${g}-`));
    return i < 0 ? GONE_ORDER.length : i;
  };
  const gone = leaves.filter((id) => !went(id)).sort((a, b) => rank(a) - rank(b));
  const firstOf = new Set<string>();
  const seen = new Set<string>();
  for (const id of gone) {
    const g = GONE_ORDER[rank(id)] ?? id;
    if (!seen.has(g)) firstOf.add(id);
    seen.add(g);
  }
  park(w, gone, [150, 6350, 2600, 8700], 250, (id) => (firstOf.has(id) ? 'Over the Lindenau causeway in the night: on the road to Lützen and Weissenfels, beyond the west edge of the map' : undefined));
  // Yorck marched for Halle at 8 P.M. on the 18th: by 7 A.M. his reserve cavalry and Horn's brigade were at Halle
  const yorck = [...w.b.nodes.entries()].filter(([id, e]) => !e.node.children?.length && (id === 'pr-i' || id.startsWith('pr-i-')) && w.b.last(id)).map(([id]) => id);
  park(w, yorck, [150, 350, 2300, 2000], 290, (id) => (id === yorck[0] ? 'Yorck marched for Halle at 8 P.M. on the 18th (beyond the north-west edge of the map)' : undefined));
  // Liechtenstein's 1st Light Division, pushed off the Lindenau road with Gyulai by Bertrand on the 18th, is drawn
  // with Gyulai's corps on the south-west, clear of the road the army takes to Lützen (Petre: "only on the west is
  // there nothing"); where it stood in the night is not recorded
  const lt = { note: "Liechtenstein's 1st Light Division drawn off south-west towards Gyulai's corps, clear of the road to Lützen (position estimated)" };
  place(w, 'au-1lt-scheither', P(2450, 9650, 350, 'column', { gap: 20 }), lt);
  place(w, 'au-1lt-hhomburg', P(2450, 9950, 350, 'column', { gap: 20 }));
  // every other leaf on the map stands where the 18th left it, re-formed
  const m = w.b.minutes(START);
  for (const id of w.b.trackedIds()) {
    if (w.b.node(id).children?.length) continue;
    const l = w.b.last(id)!;
    if (w.b.minutes(l.t) >= m) continue;
    const formation: Formation | undefined = l.formation === 'square' ? 'column' : undefined;
    w.b.kf(id, START, { state: 'holding', formation, morale: Math.min(80, Math.max(50, l.morale + 15)), confidence: ESTIMATED, src: S() });
  }
}

// ---------------------------------------------------------------------------------------------------------
// The Allies close in (07:00-10:00)
// ---------------------------------------------------------------------------------------------------------

/**
 * A group moves as a body (every leaf by the same offset, so none crosses another) from where it stands at `t0`, its
 * centre arriving at `to` at `t1`: each leaf by a way clear of the houses (Leipzig.route), in column (batteries
 * limbered, guns along the way), turning to `facing` on arrival.
 */
function toward(w: Leipzig, group: string, t0: string, t1: string, to: Vec, facing: number, k: { state?: UnitState; note?: string; conf?: 'reconstructed' | 'estimated' } = {}): void {
  const ids = w.leaves(group).filter((id) => w.b.last(id, t0));
  const men = ids.reduce((a, id) => a + w.b.last(id, t0)!.men, 0);
  const c: Vec = [0, 0];
  for (const id of ids) {
    const l = w.b.last(id, t0)!;
    c[0] += (l.pos[0] * l.men) / men;
    c[1] += (l.pos[1] * l.men) / men;
  }
  const d: Vec = [to[0] - c[0], to[1] - c[1]];
  const m0 = w.b.minutes(t0);
  const m1 = w.b.minutes(t1);
  let first = true;
  for (const id of ids) {
    const l = w.b.last(id, t0)!;
    const arty = w.b.node(id).arm === 'artillery';
    const from = l.pos as Vec;
    const dest: Vec = [from[0] + d[0], from[1] + d[1]];
    const go = bearing(from, dest);
    const way = arty ? [from, dest] : w.route(id, from, dest, go, 'column');
    const last = bearing(way[way.length - 2]!, dest);
    w.holdUntil(id, m0, 0);
    w.b.kfAt(id, m0 + 0.25, { facing: arty ? (go + 90) % 360 : go, formation: arty ? 'battery' : 'column', state: 'marching', confidence: ESTIMATED, src: S() });
    w.b.kfAt(id, m1 - 0.5, { pos: dest, waypoints: way.slice(1, -1), facing: arty ? (last + 90) % 360 : last, formation: arty ? 'battery' : 'column', state: 'marching', confidence: ESTIMATED, src: S() });
    w.b.kfAt(id, m1, { facing, formation: arty ? 'battery' : 'column', state: k.state ?? 'holding', confidence: k.conf ?? ESTIMATED, src: S(), note: first ? k.note : undefined });
    first = false;
  }
}

function closeIn(w: Leipzig): void {
  // Bülow drives the French from Reudnitz about 8 A.M.; by 10 A.M. he stands outside the eastern suburbs, Borstell on
  // his right and Hessen-Homburg on his left
  toward(w, 'pr-iii-5bde', T('08:00'), T('09:50'), [7650, 5500], 250, { conf: 'reconstructed', note: "Borstell's brigade on Bülow's right, outside the eastern suburbs" });
  toward(w, 'pr-iii-6bde', T('08:05'), T('09:55'), [7750, 5900], 265, { conf: 'reconstructed' });
  toward(w, 'pr-iii-3bde', T('08:00'), T('10:00'), [7800, 6350], 270, { conf: 'reconstructed', note: "Hessen-Homburg's brigade on Bülow's left, before the Grimma Gate" });
  toward(w, 'ru-attbulow-pb', T('08:15'), T('09:45'), [7500, 6700], 290, { state: 'engaged' });
  toward(w, 'sw-rockets', T('08:20'), T('09:40'), [7650, 7000], 290);
  // Langeron, Blücher's principal attack, across the Parthe on the Halle suburb (from Schönefeld, north of the river)
  toward(w, 'ru-langeron-x-art', T('07:20'), T('08:00'), [6800, 3720], 210, { state: 'engaged' });
  xgroup(w, 'ru-langeron-x-22div-2bde', T('07:40'), [[8750, 3350], [8250, 3350], [7700, 3350], [7300, 4100]], P(5800, 4750, 210, 'column', { gap: 25 }), 60, { state: 'holding', note: "Langeron's attack columns before the Halle suburb, beyond the Parthe" });
  xgroup(w, 'ru-langeron-x-8div-1bde', T('07:56'), [[8750, 3350], [8250, 3350], [7700, 3350], [7300, 4100]], P(6150, 4700, 210, 'column', { gap: 25 }), 60, { state: 'holding' });
  xgroup(w, 'ru-langeron-x-8div-2bde', T('07:48'), [[8750, 3350], [8250, 3350], [7700, 3350], [7300, 4100]], P(6450, 4650, 210, 'column'), 60, { state: 'holding' });
  // Sacken, the secondary attack on the right, against the Rosenthal and the north-west corner
  state(w, ['ru-sacken-10div'], T('09:00'), 'engaged', "Sacken's secondary attack, against Dombrowski in the north-west corner");
  // the south: Colloredo nearest the Pleisse, Barclay (Kleist) beside him; Bennigsen (Doctorow) on the south-east
  const E = { state: 'holding' as const, confidence: ESTIMATED, src: S() };
  w.gmarch('au-i-wimpffen-giffing', T('07:10'), T('09:50'), [[7150, 11000], [6700, 9600], [6000, 8600]], P(5900, 7800, 355, 'column', { gap: 30 }), { ...E, note: "Colloredo's column, nearest the Pleisse, against the south side of the city" });
  toward(w, 'pr-ii-resart', T('07:05'), T('07:30'), [9350, 11000], 345);
  w.gmarch('pr-ii-12bde', T('07:20'), T('09:50'), [[8200, 10900], [7300, 9300], [6900, 8600]], P(6700, 8100, 350, 'column', { gap: 30 }), { ...E, note: "Kleist's Prussians of Barclay's column against the south side" });
  w.gmarch('ru-dokhturov-26div', T('07:10'), T('09:55'), [[12900, 9600], [11000, 8800], [9000, 8000]], P(8050, 7700, 300, 'column', { gap: 25 }), { ...E, note: "Bennigsen's Russians (Doctorow) on the south-east" });
}

// ---------------------------------------------------------------------------------------------------------
// Winzingerode and the Swedes on the 19th
// ---------------------------------------------------------------------------------------------------------

/** Swedish light infantry in the final assault: drawn with Reuterskiöld's brigade, which had the Värmland Jäger. */
const SW_JAGER = 'sw-2div-reuterskiold';

/**
 * Winzingerode's corps in its bivouac of the night, north of the Wurzen road between Paunsdorf and the Parthe (its
 * guns drawn back from the line before Schönefeld): it is not recorded in the storming. The Swedes' reserve
 * artillery rejoins them. Places estimated (the nights are never drawn).
 */
function northBivouac(w: Leipzig): void {
  const F = 205;
  const inf = w.leaves('ru-wintz').filter((id) => w.b.node(id).arm === 'infantry');
  const row = w.row([10400, 3050], F, inf.map((id) => ({ id, formation: 'column' as Formation })), 30);
  inf.forEach((id, i) => put(w, id, row.get(id)!, F, 'column', { note: i === 0 ? "Winzingerode's corps in its bivouac between Paunsdorf and the Parthe; it is not recorded in the storming of the city (place estimated)" : undefined }));
  const guns = ['ru-wintz-21div-art', 'ru-wintz-harpe-art', 'ru-wintz-24div-art'];
  const gr = w.row(local([10400, 3050], F, 0, -250), F, guns.map((id) => ({ id, formation: 'battery' as Formation })), 40);
  for (const id of guns) put(w, id, gr.get(id)!, F, 'battery');
  put(w, 'sw-resart', [12100, 2650], F, 'battery');
}

/**
 * Petre p. 381: after 1 P.M. the Tsar and the King of Prussia, at Bernadotte's request, inspect the Swedes at
 * Reudnitz. The Swedes are drawn marching there behind Bülow in the morning (route and times estimated). Their light
 * infantry goes into the final assault on the city (the Wikipedia article, after Chandler p. 934, Vegesack and
 * Mankell): drawn beside Bülow's left on the Grimma road, behind Hessen-Homburg's brigade (place and times estimated).
 */
function swedes(w: Leipzig): void {
  const via: Vec[] = [[12250, 3250], [10400, 4800], [10000, 5900], [9450, 6300]];
  const k = { state: 'holding' as const, confidence: ESTIMATED, src: S() };
  let m = w.b.minutes(T('08:30'));
  const order: [string, Pose, string?][] = [
    ['sw-resart', P(8300, 6700, 270, 'battery'), 'The Swedes follow Bülow towards Reudnitz (route and times estimated)'],
    ['sw-2div', P(8700, 6450, 270, 'column', { gap: 30, artAhead: -70 })],
    ['sw-1div', P(8700, 6980, 270, 'column', { gap: 30, artAhead: -70 })],
    ['sw-cavbde', P(9250, 6950, 270, 'column')],
    ['ru-attswe', P(9250, 6550, 270, 'column', { gap: 25 })],
  ];
  for (const [g, pose, note] of order) m = w.convoy(g, m, via, pose, 75, { ...k, note });
  // Charles John sends his light infantry into the final assault: in behind Hessen-Homburg on the Grimma road
  const sj = [...S(), ...src('wiki')];
  const go = (t0: string, t1: string, to: Vec, note?: string) => {
    const from = w.b.last(SW_JAGER, t0)!.pos as Vec;
    w.holdUntil(SW_JAGER, w.b.minutes(t0), 0);
    w.b.kfAt(SW_JAGER, w.b.minutes(t0) + 0.25, { facing: bearing(from, to), formation: 'column', state: 'marching', confidence: ESTIMATED, src: sj });
    w.b.kfAt(SW_JAGER, w.b.minutes(t1) - 0.5, { pos: to, facing: bearing(from, to), formation: 'column', state: 'marching', confidence: ESTIMATED, src: sj });
    w.b.kfAt(SW_JAGER, w.b.minutes(t1), { facing: 270, formation: 'column', state: 'engaged', confidence: ESTIMATED, src: sj, note });
  };
  go(T('11:30'), T('11:55'), [7150, 6330], "Charles John sends his light infantry into the final assault on the city: the Swedish jäger go in beside Bülow's left on the Grimma road (drawn with Reuterskiöld's brigade, which had the Värmland Jäger; place and times estimated)");
  go(T('12:35'), T('12:50'), [6850, 6330]);
}

// ---------------------------------------------------------------------------------------------------------
// The storming of the suburbs (10:30-13:00): the four flashpoints
// ---------------------------------------------------------------------------------------------------------

function storm(w: Leipzig): void {
  const pos = (id: string): Vec => w.b.last(id)!.pos as Vec;
  // a melee's strengths: from what the leaf has now, losing the share of its men the estimate [before, after] gives
  const men = (id: string, est: [number, number]): number[] => {
    const now = w.b.last(id)!.men;
    return [now, Math.min(now, Math.round((now * est[1]) / est[0]))];
  };
  // --- the south: the Austrians against Poniatowski's Poles, who fight fiercely, but in vain
  // (the two outer posts of the south-east road suburb, the first the Austrians come on from Probstheida)
  const [V1, V2] = ['fr-viii-26div-sierawski-1-1', 'fr-viii-26div-sierawski-2-1'];
  const [A1, A2] = ['au-i-wimpffen-giffing-froon', 'au-i-wimpffen-giffing-devaux'];
  const pv1 = pos(V1);
  const pv2 = pos(V2);
  // the guns draw off to the right to give the columns room
  mv(w, 'au-i-wimpffen-giffing-bty', T('10:33'), T('10:40'), [6120, 7700], 330, 'battery');
  melee(w, A1, V1, T('10:45'), T('10:57'), pv1, 180, { bOut: true, aInto: w.spot(A1, pv1, 0, 'garrison', 50), conf: 'reconstructed', menA: men(A1, [2457, 2250]), menB: men(V1, [357, 290]), note: "The attack resumed: the Austrians storm the southern suburb; Poniatowski's Poles fight fiercely, but in vain, against overwhelming numbers" });
  outOfVillage(w, V1, T('10:57'), w.spot(V1, [5830, 6980], 180, 'column', 60), 180, 'column', { morale: 35 });
  melee(w, A2, V2, T('10:50'), T('11:02'), pv2, 180, { bOut: true, aInto: w.spot(A2, pv2, 0, 'garrison', 50), conf: 'reconstructed', menA: men(A2, [2469, 2280]), menB: men(V2, [357, 300]) });
  outOfVillage(w, V2, T('11:02'), [5900, 7060], 180, 'column', { morale: 35 });
  // --- the Grimma Gate: the French, driven by Bülow against it, find it shut by the Baden troops
  const H = 'pr-iii-3bde';
  // the southernmost battalion of Jamin's line, by the Wurzen road, is driven back on the gate
  const J = 'fr-vi-21div-jamin-1-jn';
  const pj = pos(J);
  melee(w, H, J, T('11:25'), T('11:45'), [pj[0] + 40, pj[1] + 70], 90, { aBack: [6650, 6330], bBack: [6390, 6230], menA: men(H, [7168, 6900]), menB: [w.b.last(J)!.men, Math.min(w.b.last(J)!.men, 200)], note: 'At the Grimma Gate the French, driven by Bülow against it, find it shut by the Baden troops: the massacre is horrible' });
  mv(w, J, T('11:50'), T('11:58'), [6350, 6150], 270, 'column', { state: 'rallying', morale: 15, note: 'Driven against the gate, shut by the Badeners, till at last it gives way' });
  // the Hessians before the inner gate surrender about 12.30, turned on both sides
  const E = 'fr-xi-39div-emil-leibgd';
  melee(w, H, E, T('12:10'), T('12:28'), [pos(E)[0] + 45, pos(E)[1]], 90, { aBack: [6440, 6390], menA: men(H, [6900, 6650]), menB: [w.b.last(E)!.men, Math.min(w.b.last(E)!.men, 700)], note: 'The awful struggle at the Grimma Gate goes on with unabated fury; turned at last, the Hessians who hold the gate surrender' });
  // --- the Parthe bridge: Langeron storms it with fearful loss on both sides; some of Durutte's men surrender
  const D = 'fr-vii-32div-devaux';
  const WZ = 'fr-vii-32div-jarry-wurzb';
  const R1 = 'ru-langeron-x-22div-2bde-29j';
  const R2 = 'ru-langeron-x-22div-2bde-45j';
  melee(w, R1, D, T('11:50'), T('12:05'), pos(D), 30, { menA: men(R1, [558, 420]), menB: men(D, [1525, 1250]), note: "Durutte, his retreat threatened by Bülow's right, has to give way: Langeron storms the Halle suburb and the bridge over the Parthe with fearful loss on both sides" });
  melee(w, R2, WZ, T('11:53'), T('12:05'), pos(WZ), 20, { menA: men(R2, [418, 330]), menB: men(WZ, [475, 380]) });
  // some of Durutte's men surrender; the rest make for the Elster bridge (cut off: they get no further than the Parthe)
  give(w, D, T('12:07'), "Some of Durutte's men surrender");
  mv(w, WZ, T('12:06'), T('12:16'), [5660, 5370], 230, 'column', { state: 'rallying', morale: 20, note: 'The rest make for the Elster bridge' });
  // --- the north-west corner: Dombrowski's Poles between Blücher's troops on the north and Bülow's on the east
  const Z = 'fr-27div-zoltowski';
  const J8 = 'ru-sacken-10div-achlestyshev-8j';
  // the jäger come over the Parthe from Gohlis to the edge of the Rosenthal
  const pz = pos(Z);
  w.xmarch(J8, w.b.minutes(T('11:20')), [[4550, 4400], [pz[0] - 250, pz[1] - 120]], 60, { facing: 120, formation: 'column', state: 'engaged', src: S() });
  melee(w, J8, Z, T('12:15'), T('12:35'), pos(Z), 300, { menA: men(J8, [620, 480]), menB: men(Z, [1300, 1050]), note: "In the north-west corner Dombrowski's Poles find themselves between Blücher's troops and Bülow's: the slaughter is awful" });
}

// ---------------------------------------------------------------------------------------------------------
// Driven from the suburbs (10:40-11:30)
// ---------------------------------------------------------------------------------------------------------

/** The inner-city wall (features.geojson, kind 'wall'), simplified, battle metres. */
const WALL: Vec[] = [
  [5341, 6082], [5393, 6135], [5505, 6210], [5483, 6400], [5470, 6520], [5450, 6573], [5463, 6693], [5436, 6790],
  [5476, 6805], [5558, 6803], [5599, 6745], [5662, 6706], [5692, 6712], [5716, 6759], [5880, 6766], [5970, 6746],
  [6020, 6720], [6063, 6659], [6173, 6374], [6198, 6249], [6213, 6094], [6232, 6035], [6225, 6017], [5842, 5891],
  [5518, 5890], [5444, 5909], [5366, 6006],
];
/** About the middle of the inner city. */
const CITY: Vec = [5800, 6330];

/** The nearest point of the wall to `p`, and how far off it `p` stands (negative inside the wall). */
function wallFoot(p: Vec): { foot: Vec; d: number } {
  let best = { foot: WALL[0]!, d: Infinity };
  let inside = false;
  for (let i = 0, j = WALL.length - 1; i < WALL.length; j = i++) {
    const a = WALL[j]!;
    const b = WALL[i]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    const L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L));
    const f: Vec = [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])];
    const d = dist(p, f);
    if (d < best.d) best = { foot: f, d };
  }
  return { foot: best.foot, d: inside ? -best.d : best.d };
}

/** Boxes by 100 m cell, for finding those that meet a box quickly. */
class Boxes {
  private cells = new Map<number, Box[]>();
  private keys(b: Box): number[] {
    const r = Math.hypot(b.hf, b.hd);
    const out: number[] = [];
    for (let x = Math.floor((b.c[0] - r) / 100); x <= Math.floor((b.c[0] + r) / 100); x++) {
      for (let y = Math.floor((b.c[1] - r) / 100); y <= Math.floor((b.c[1] + r) / 100); y++) out.push(x * 100000 + y);
    }
    return out;
  }
  push(...bs: Box[]): void {
    for (const b of bs) {
      for (const k of this.keys(b)) {
        const l = this.cells.get(k) ?? [];
        l.push(b);
        this.cells.set(k, l);
      }
    }
  }
  some(b: Box): boolean {
    for (const k of this.keys(b)) if (this.cells.get(k)?.some((o) => boxesMeet(o, b))) return true;
    return false;
  }
}

/** A leaf's footprint at a place: centre, facing (degrees) and half its front and depth (plus a margin). */
interface Box { c: Vec; f: number; hf: number; hd: number }

const boxOf = (w: Leipzig, id: string, c: Vec, f: number, formation: Formation, margin: number): Box => {
  const fp = footprint(w.b.node(id), formation);
  return { c, f, hf: fp.front / 2 + margin, hd: fp.depth / 2 + margin };
};

/** True when two boxes overlap (separating axes). */
function boxesMeet(a: Box, b: Box): boolean {
  const ax = (f: number): [Vec, Vec] => {
    const r = (f * Math.PI) / 180;
    return [[Math.cos(r), Math.sin(r)], [Math.sin(r), -Math.cos(r)]];
  };
  const [af, ad] = ax(a.f);
  const [bf, bd] = ax(b.f);
  const d: Vec = [b.c[0] - a.c[0], b.c[1] - a.c[1]];
  if (Math.hypot(d[0], d[1]) > Math.hypot(a.hf, a.hd) + Math.hypot(b.hf, b.hd)) return false;
  const dot = (u: Vec, v: Vec) => Math.abs(u[0] * v[0] + u[1] * v[1]);
  for (const n of [af, ad, bf, bd]) {
    const ra = a.hf * dot(af, n) + a.hd * dot(ad, n);
    const rb = b.hf * dot(bf, n) + b.hd * dot(bd, n);
    if (dot(d, n) > ra + rb) return false;
  }
  return true;
}

/** The boxes a leaf stands in between `t0` and `t1`: at its keyframes and every 20 m along its way between them. */
function trail(w: Leipzig, id: string, t0: number, t1: number, margin: number): Box[] {
  const out: Box[] = [];
  let prev: Vec | undefined;
  for (const k of w.b.keyframes(id)) {
    const m = w.b.minutes(k.t);
    if (m < t0) {
      prev = k.pos as Vec;
      continue;
    }
    if (m > t1) break;
    for (const q of [...(k.waypoints ?? []), k.pos] as Vec[]) {
      if (prev) {
        const n = Math.ceil(dist(prev, q) / 20);
        const f = n ? bearing(prev, q) : k.facing;
        for (let i = 1; i < n; i++) out.push(boxOf(w, id, [prev[0] + ((q[0] - prev[0]) * i) / n, prev[1] + ((q[1] - prev[1]) * i) / n], f, k.formation, margin));
      }
      out.push(boxOf(w, id, q, k.facing, k.formation, margin));
      prev = q;
    }
  }
  if (!out.length && prev) {
    const l = w.b.last(id, w.isoAtMin(t0))!;
    out.push(boxOf(w, id, prev, l.facing, l.formation, margin));
  }
  return out;
}

/** A heading along a way, or its reverse, whichever is nearer `facing` (a column turns the least). */
const axis = (facing: number) => (h: number): number => Math.round(Math.abs(((h - facing + 540) % 360) - 180) > 90 ? (h + 180) % 360 : h);

/** The point a fraction `s` of the way along `pts`, and the heading there. */
function along(pts: Vec[], s: number): [Vec, number] {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1]!, pts[i]!);
  let go = s * len;
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1]!, pts[i]!);
    if (go <= l || i === pts.length - 1) {
      const u = l ? Math.min(1, go / l) : 0;
      const a = pts[i - 1]!;
      const b = pts[i]!;
      return [[a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])], l ? bearing(a, b) : 0];
    }
    go -= l;
  }
  return [pts[0]!, 0];
}

/** The leaves that do not fall back to the wall (see toTheWall). */
const STAY = new Set([
  'fr-viii-26div-sierawski-1-1', 'fr-viii-26div-sierawski-2-1', 'fr-viii-26div-sierawski-1-vist', 'fr-viii-26div-sierawski-2-vist', 'fr-vi-21div-jamin-1-jn', 'fr-vi-21div-jamin-2-4m', 'fr-vi-21div-jamin-3-4m', 'fr-xi-39div-emil-gdfus', 'fr-xi-39div-emil-leibgd',
  'fr-xi-39div-emil-leib', 'fr-vii-32div-devaux', 'fr-vii-32div-jarry-fr', 'fr-vii-32div-jarry-wurzb', 'fr-vii-32div-art', 'fr-27div-zoltowski',
  'fr-27div-art', 'fr-margaron-hochberg-lingg', 'fr-margaron-hochberg-2baden',
]);

/**
 * By 11.30 the French have everywhere been driven from the suburbs to the inner city (Petre p. 379). The inner city
 * has no room among its houses for the rearguard, so the leaves on their suburb lines fall back towards the open
 * promenade and glacis outside its wall (the north, east and south: the west is the way to the Ranstädt Gate and
 * the causeway) and stand there facing outwards, engaged, until they surrender at 1 P.M. Each leaf goes straight
 * back towards the nearest point of the wall, to `K` of its distance from it (so the lines close up without
 * crossing one another), the nearest the wall first, pushed out again where that place is taken (by a neighbour,
 * the houses or an Allied column's way): places and times are estimated. The flashpoint battalions, Durutte beyond
 * the Parthe, Dombrowski and the governor's Badeners are left out (STAY), as are the two battalions beside Jamin's
 * by the Wurzen road, already on the glacis before the Grimma Gate, and the two Vistula battalions in the houses of
 * the south suburb, which come out of them by the lanes (outOfVillage) before the rest fall back.
 */
function toTheWall(w: Leipzig, stay: Set<string>): void {
  // the Vistula battalions in the south suburb, on the Austrians' right as they storm it
  outOfVillage(w, 'fr-viii-26div-sierawski-1-vist', T('10:41'), [5420, 6900], 180, 'column', { state: 'engaged', morale: 40 });
  outOfVillage(w, 'fr-viii-26div-sierawski-2-vist', T('10:40'), [5400, 7000], 180, 'column', { state: 'engaged', morale: 40 });
  // (a leaf that finds no way back stands where it is: the others are placed again knowing it)
  const still = new Set<string>();
  for (let i = 0; ; i++) {
    const failed = backToTheWall(w, new Set([...stay, ...still]));
    if (!failed.length) break;
    if (i === 5) throw new Error(`toTheWall: no place for ${failed.join(' ')}`);
    for (const id of failed) still.add(id);
  }
  // one left in the ground the Allies take is cut off there and lays down its arms; the rest stand engaged
  for (const id of [...still].sort()) {
    const p = w.b.last(id)!.pos as Vec;
    if (CUT_OFF.some((b) => Math.abs(p[0] - b.c[0]) <= b.hf && Math.abs(p[1] - b.c[1]) <= b.hd)) give(w, id, T('11:25'), 'Cut off in the suburb as the Allies storm it, the battalion lays down its arms (estimated)');
    else w.b.kfAt(id, w.b.minutes(T('11:20')), { state: 'engaged', confidence: ESTIMATED, src: S() });
  }
}

/**
 * The ground the Allies take: east of the Grimma Gate, either side of the road by which Bülow's left comes on at
 * 11.25, and the south suburb the Austrians storm. No French are placed there (toTheWall).
 */
const CUT_OFF: Box[] = [
  { c: [6910, 6300], f: 0, hf: 490, hd: 400 },
  { c: [6795, 6445], f: 0, hf: 465, hd: 255 },
  { c: [6755, 6570], f: 0, hf: 505, hd: 130 },
  { c: [5700, 7350], f: 0, hf: 400, hd: 250 },
];

/** One try of toTheWall: the leaves that found no place (nothing written then), or none (everything written). */
function backToTheWall(w: Leipzig, stay: Set<string>): string[] {
  const writes: (() => void)[] = [];
  const failed: string[] = [];
  const K = 0.35;
  const GAP = 10;
  const m0 = w.b.minutes(T('10:30'));
  const m1 = w.b.minutes(T('13:00'));
  const cur = (id: string) => w.b.last(id, T('10:30'))!;
  const away = (id: string) => wallFoot(cur(id).pos as Vec).d;
  // (Marmont's two divisions east of the city first, their battery before them: they must be clear of the Grimma road)
  const east = (id: string) => (id === 'fr-vi-20div-art' ? -1 : id.startsWith('fr-vi-20div') || id.startsWith('fr-vi-21div') ? 0 : 1);
  const movers = [...REAR].filter((id) => !stay.has(id)).sort((a, b) => east(a) - east(b) || away(a) - away(b));
  const moving = new Set(movers);
  // places already taken: the French that stay, with all their moves to 1 P.M. (`taken`); the Allies, each where
  // it is at a given minute on the way there (`ally`) and anywhere on it (`allyWay`, for the places to stand)
  const taken = new Boxes();
  const allyWay = new Boxes();
  const allies: string[] = [];
  for (const id of w.b.trackedIds()) {
    if (w.b.node(id).children?.length || moving.has(id) || !w.b.last(id, T('10:30'))) continue;
    if (dist(cur(id).pos as Vec, CITY) > 3000) continue;
    const fr = w.b.node(id).side === 'fr';
    (fr ? taken : allyWay).push(...trail(w, id, m0, m1, fr ? GAP : 25));
    if (!fr) allies.push(id);
  }
  const allyAt = new Map<number, Boxes>();
  const ally = (m: number): Boxes => {
    const key = Math.round(m * 100);
    if (!allyAt.has(key)) {
      const bx = new Boxes();
      bx.push(...allyBoxes(m));
      allyAt.set(key, bx);
    }
    return allyAt.get(key)!;
  };
  const allyBoxes = (m: number): Box[] => allies.map((id) => {
    const ks = w.b.keyframes(id);
    let i = ks.findIndex((k) => w.b.minutes(k.t) > m);
    if (i < 0) i = ks.length;
    const k0 = ks[Math.max(0, i - 1)]!;
    const k1 = ks[i];
    if (!k1) return boxOf(w, id, k0.pos as Vec, k0.facing, k0.formation, 25);
    const pts = [k0.pos, ...(k1.waypoints ?? []), k1.pos] as Vec[];
    let len = 0;
    for (let j = 1; j < pts.length; j++) len += dist(pts[j - 1]!, pts[j]!);
    let go = (len * (m - w.b.minutes(k0.t))) / (w.b.minutes(k1.t) - w.b.minutes(k0.t));
    for (let j = 1; j < pts.length; j++) {
      const sl = dist(pts[j - 1]!, pts[j]!);
      if (go <= sl || j === pts.length - 1) {
        const s = sl ? Math.min(1, go / sl) : 0;
        return boxOf(w, id, [pts[j - 1]![0] + s * (pts[j]![0] - pts[j - 1]![0]), pts[j - 1]![1] + s * (pts[j]![1] - pts[j - 1]![1])], sl ? bearing(pts[j - 1]!, pts[j]!) : k1.facing, k1.formation, 25);
      }
      go -= sl;
    }
    return boxOf(w, id, k1.pos as Vec, k1.facing, k1.formation, 25);
  });
  // and the ground the Allies take
  allyWay.push(...CUT_OFF);
  // the leaves placed so far, each going straight from `from` to `to` between minutes `a` and `z`
  const plans: { id: string; to: Vec; f: Formation; facing: number; box: (m: number) => Box[] }[] = [];
  const units: string[][] = movers.map((id) => [id]);
  // soon after the attack recommences, and before Bülow's left comes on against the Grimma Gate at 11.25 (a
  // battalion with no way back among the others' goes when they have got there)
  const late = new Set<string>();
  const A0 = w.b.minutes(T('10:40'));
  const Z0 = w.b.minutes(T('11:22'));
  let first = true;
  for (let u = 0; u < units.length; u++) {
    const ids = units[u]!;
    const a = w.b.minutes(T(late.has(ids[0]!) ? '11:02' : '10:40'));
    const z = w.b.minutes(T(late.has(ids[0]!) ? '11:22' : '11:20'));
    const leaves = ids.map((id) => {
      const l = cur(id);
      const arty = w.b.node(id).arm === 'artillery';
      const f: Formation = arty ? 'battery' : 'column';
      return { id, l, from: l.pos as Vec, arty, garrison: l.formation === 'garrison', f, facing: l.facing, fp: footprint(w.b.node(id), f), d: wallFoot(l.pos as Vec).d };
    });
    const men = leaves.reduce((x, v) => x + v.l.men, 0);
    const c: Vec = [leaves.reduce((x, v) => x + (v.from[0] * v.l.men) / men, 0), leaves.reduce((x, v) => x + (v.from[1] * v.l.men) / men, 0)];
    const { foot, d } = wallFoot(c);
    const near = Math.min(...leaves.map((v) => v.d));
    // back towards the wall, the nearest of the line to `K` of its distance from it
    const back = Math.max(0, near - Math.max(...leaves.map((v) => 40 + v.fp.depth / 2), near * K));
    const aim: Vec = [((foot[0] - c[0]) / d) * back, ((foot[1] - c[1]) / d) * back];
    // (finding a way round the houses is dear: a few tries)
    let routes = 0;
    const box = (v: (typeof leaves)[number], q: Vec) => boxOf(w, v.id, q, v.facing, v.f, 0);
    let found: Map<string, Vec[]> | undefined;
    const free = (off: Vec): boolean => {
      for (const v of leaves) {
        const q: Vec = [v.from[0] + off[0], v.from[1] + off[1]];
        const wd = wallFoot(q).d;
        // (none crosses the Grimma road east of the gate, by which the Prussians come)
        if (q[0] > 6200 && v.from[0] > 6200 && v.from[1] < 6340 !== q[1] < 6340) return false;
        if (wd < 40 + v.fp.depth / 2 || wd > Math.max(40 + v.fp.depth / 2, v.d * K, v.d * (east(v.id) <= 0 ? 1.3 : 1))) return false;
        if (taken.some(box(v, q))) return false;
        if (allyWay.some(box(v, q))) return false;
        if (w.obstacleHits(v.id, q, v.facing, v.f, undefined, 6) > 0) return false;
        if (plans.some((p) => boxesMeet(boxOf(w, p.id, p.to, p.facing, p.f, GAP), box(v, q)))) return false;
      }
      // the way there: clear of the houses (a garrison may stand a little in them as it leaves), of those standing,
      // and of the others on the move (a battery limbers up and goes back facing the enemy, by a way clear of the houses)
      const ways = new Map<string, Vec[]>();
      for (const v of leaves) {
        const q: Vec = [v.from[0] + off[0], v.from[1] + off[1]];
        // (a battery limbered picks its way round the houses: it must be able to turn where it turns)
        const straight = !v.arty;
        if (!straight && routes++ > 40) return false;
        const way = straight ? [v.from, q] : w.route(v.id, v.from, q, bearing(v.from, q), 'column', undefined, 12);
        if (!straight) {
          const ax = axis(v.facing);
          for (let i = 0; i < way.length - 1; i++) {
            const h = ax(bearing(way[i]!, way[i + 1]!));
            if (w.obstacleHits(v.id, way[i]!, h, 'column', undefined, 4) > 0 || w.obstacleHits(v.id, way[i + 1]!, h, 'column', undefined, 4) > 0) return false;
          }
        }
        const clash = new Set(plans.filter((p) => p.box(a).some((pb) => boxesMeet(pb, box(v, v.from)))).map((p) => p.id));
        // (every half-minute while any is on the move)
        for (let m = A0 + 0.5; m < Z0; m += 0.5) {
          const s = Math.max(0, Math.min(1, (m - a) / (z - a)));
          const [q2, h] = along(way, s);
          const fm: Formation = v.arty ? 'column' : v.garrison && s < 0.5 ? 'garrison' : v.f;
          // (one picking its way round the houses goes in column, facing the way it goes)
          const b2 = straight ? box(v, q2) : boxOf(w, v.id, q2, h, 'column', 0);
          // (where it stands before it goes is its own; where it stands after it has come, checked above)
          if (s > 0 && s < 1 && straight && w.obstacleHits(v.id, q2, v.facing, fm, undefined, 4) > (fm === 'garrison' ? 1 : 0)) return false;
          if (s > 0 && s < 1 && taken.some(b2)) return false;
          if (ally(m).some(b2)) return false;
          if (plans.some((p) => !(s < 0.3 && clash.has(p.id)) && p.box(m).some((pb) => boxesMeet(pb, b2)))) return false;
        }
        ways.set(v.id, straight ? way : [...way, [NaN, NaN] as Vec]);
      }
      found = ways;
      return true;
    };
    // straight back towards the wall; failing that, the nearest free place about that point
    let off: Vec | undefined;
    search: for (let rr = 0; rr <= (ids.length > 1 ? 300 : 600); rr += 12) {
      const n = rr ? Math.ceil((2 * Math.PI * rr) / 24) : 1;
      for (let i = 0; i < n; i++) {
        const o: Vec = [aim[0] + rr * Math.sin((2 * Math.PI * i) / n), aim[1] - rr * Math.cos((2 * Math.PI * i) / n)];
        if (free(o)) {
          off = o;
          break search;
        }
      }
    }
    if ((!off || !found) && !late.has(ids[0]!)) {
      late.add(ids[0]!);
      u--;
      continue;
    }
    if (!off || !found) {
      for (const v of leaves) taken.push(boxOf(w, v.id, v.from, v.facing, v.l.formation, GAP));
      failed.push(...ids);
      continue;
    }
    for (const v of leaves) {
      const marked = found.get(v.id)!;
      const routed = Number.isNaN(marked[marked.length - 1]![0]);
      const way = routed ? marked.slice(0, -1) : marked;
      const to = way[way.length - 1]!;
      plans.push({
        id: v.id, to, f: v.f, facing: v.facing,
        box: (m) => {
          const s = Math.max(0, Math.min(1, (m - a) / (z - a)));
          const [p, h] = along(way, s);
          return [routed && s > 0 && s < 1 ? boxOf(w, v.id, p, h, 'column', 6) : boxOf(w, v.id, p, v.facing, v.f, 6)];
        },
      });
      const isFirst = first;
      writes.push(() => {
        w.holdUntil(v.id, a, 0);
        if (routed) {
          // in column of route (a battery limbered up), by the way it has found, turning to its front on arrival
          let len = 0;
          for (let i = 1; i < way.length; i++) len += dist(way[i - 1]!, way[i]!);
          // (facing along the way, whichever end of it is nearer its front: the least turning)
        const ax = axis(v.facing);
        w.b.kfAt(v.id, a + 0.5, { facing: ax(bearing(way[0]!, way[1]!)), formation: 'column', state: 'marching', confidence: ESTIMATED, src: S() });
          let run = 0;
          for (let i = 1; i < way.length; i++) {
            run += dist(way[i - 1]!, way[i]!);
            const last = i === way.length - 1;
            const m = last ? z - 0.5 : a + 0.5 + ((z - 1 - a) * run) / len;
            w.b.kfAt(v.id, m, { pos: way[i], facing: ax(bearing(way[last ? i - 1 : i]!, way[last ? i : i + 1]!)), formation: 'column', state: 'marching', confidence: ESTIMATED, src: S() });
          }
        } else w.b.kfAt(v.id, a + 0.5, { formation: v.garrison ? 'garrison' : undefined, state: 'engaged', confidence: ESTIMATED, src: S() });
        w.b.kfAt(v.id, z, { pos: to, facing: v.facing, formation: v.f, state: 'engaged', morale: Math.min(v.l.morale, 40), confidence: ESTIMATED, src: S(), note: isFirst ? 'Driven from the suburbs back on the wall of the inner city (places and times estimated)' : undefined });
      });
      first = false;
    }
  }
  if (failed.length) return failed;
  for (const f of writes) f();
  return [];
}

// ---------------------------------------------------------------------------------------------------------
// The bridge blown; the surrender (12:55-14:00)
// ---------------------------------------------------------------------------------------------------------

/** A clear place for a surrendered leaf near `p`: its men stand in a ring of 15 m about it, clear of the houses. */
function ring(w: Leipzig, p: Vec): Vec {
  const clear = (q: Vec) => {
    for (let dx = -20; dx <= 20; dx += 5) for (let dy = -20; dy <= 20; dy += 5) if (dx * dx + dy * dy <= 400 && w.blocked([q[0] + dx, q[1] + dy])) return false;
    return true;
  };
  for (let r = 0; r <= 120; r += 5) {
    for (let a = 0; a < 360; a += r ? Math.max(5, 600 / r) : 360) {
      const q: Vec = [p[0] + r * Math.sin((a * Math.PI) / 180), p[1] - r * Math.cos((a * Math.PI) / 180)];
      if (clear(q)) return q;
    }
  }
  return p;
}

/** A leaf lays down its arms at `t` (or a minute after its last keyframe), gathering on the nearest clear ground. */
function give(w: Leipzig, id: string, t: string, note?: string): void {
  const l = w.b.last(id)!;
  const lm = w.b.minutes(l.t);
  const m = Math.max(w.b.minutes(t), lm + 1);
  const p = l.pos as Vec;
  const q = ring(w, p);
  if (dist(p, q) > 1) w.holdUntil(id, m, Math.min(3, Math.max(1, dist(p, q) / 60)));
  w.b.kfAt(id, m, { pos: q, state: 'surrendered', morale: 0, confidence: 'reconstructed', src: S(), note });
}

function surrender(w: Leipzig): void {
  // the Hessians at the Grimma Gate first, about 12.30
  for (const id of w.leaves('fr-xi-39div-emil')) {
    give(w, id, T('12:30'), id === 'fr-xi-39div-emil-leibgd' ? 'The Hessians who hold the Grimma Gate surrender' : undefined);
  }
  // at 1 P.M. the French troops still on the Leipzig side have yielded themselves prisoners
  const notes = new Map<string, string>([
    ['fr-viii-26div-sierawski-1-1', "Poniatowski is drowned trying to cross the Elster; his Poles lay down their arms"],
    ['fr-vii-32div-jarry-fr', "Some of Durutte's men surrender; the rest make for the Elster bridge, too late"],
    ['fr-xi-31div-fressinet-5', 'Macdonald swims the Elster on his horse; his corps, cut off, surrenders'],
    ['fr-vi-20div-pelleport-2-32l', "Marmont's divisions, cut off from the bridge, surrender"],
    ['fr-27div-zoltowski', "Dombrowski's Poles, surrounded in the gardens, surrender"],
  ]);
  for (const id of [...REAR].sort()) {
    if (id.startsWith('fr-xi-39div-emil') || w.b.last(id)!.state === 'surrendered') continue;
    if (id === 'fr-vii-32div-devaux') continue;
    give(w, id, T('13:00'), notes.get(id) ?? (id === 'fr-vi-21div-jamin-1-jn' ? 'Thousands surrender on the Leipzig side of the Elster' : undefined));
  }
}

function events(w: Leipzig): void {
  const { b } = w;
  const s = S();
  b.event(T('07:00'), "19 October. In the night the army has streamed through Leipzig to the Lindenau causeway in confusion, columns crossing columns, cavalry and artillery pushing through the infantry: Bertrand, Mortier with two Young Guard divisions and the Guard light cavalry were already gone; then the Old Guard, Oudinot's Young Guard, the 4th cavalry corps, Augereau and Victor, Sebastiani, the 1st, 3rd and 5th cavalry corps, and towards morning the II, IX and V Corps. (They are drawn west of Lindenau, on the road to Lützen and Weissenfels, which leaves the map at its west edge; they stand there for the rest of the replay.) Yorck marched for Halle at 8 P.M. on the 18th (drawn by the north-west edge).", ['fr-guard', 'fr-ii', 'fr-v', 'fr-ix', 'fr-iv', 'pr-i'], 'documented', s);
  b.event(T('07:00'), 'Macdonald commands the rearguard, about 30,000 men on a perimeter of some 6,500 paces, with orders to hold Leipzig as long as possible; the bridge over the Elster to the Lindenau causeway is mined, to be blown as soon as he is over. Durutte holds the Halle suburb with two of Souham\'s divisions behind him, Ricard and the 22nd Division the line to the Hintertor, Marmont\'s other two divisions the line to the outer Grimma Gate, Macdonald\'s XI Corps the line to the Windmill Gate (the Hessians before the inner Grimma Gate), Rottembourg and Poniatowski the line to the Pleisse, Dombrowski the north-west corner; Hochberg governs the inner city with Baden troops.', ['fr-vii-32div', 'fr-iii', 'fr-vi', 'fr-xi', 'fr-viii', 'fr-27div'], 'documented', s);
  b.event(T('07:00'), 'Day breaks into a beautiful sunny autumn morning. At 7 A.M. the Allies advance concentrically on the city: Colloredo, nearest the Pleisse, and Barclay against the south side, Bennigsen on the south-east, the Army of the North on the east, Blücher on the north, with Langeron\'s principal attack across the Parthe on the Halle suburb and Sacken\'s secondary attack on the right. Only on the west is there nothing. Napoleon hears from Bertrand that the Saale bridge at Weissenfels is restored.', ['au-i', 'pr-ii', 'ru-dokhturov', 'pr-iii', 'ru-langeron-x', 'ru-sacken'], 'documented', s);
  b.event(T('08:00'), 'Bülow begins the advance of the Army of the North about 8 A.M., driving the French from Reudnitz and the other villages they still hold (the outposts there are not drawn).', ['pr-iii'], 'documented', s);
  b.event(T('09:00'), "About 9 A.M. Napoleon rides off with Murat to bid adieu to the King of Saxony, assuring him that he will be back in a few days. After half an hour he leaves for the Ranstädt Gate; the narrow gate and the causeway are so crowded that he and his staff have to drift with the human stream.", ['fr-army'], 'documented', s);
  b.event(T('10:00'), 'By 10 A.M. the French have abandoned everything they held outside the suburbs all round Leipzig; Bülow stands outside the eastern suburbs, Borstell on his right and Hessen-Homburg on his left. The Tsar orders a pause, to negotiate the surrender of the city with a deputation of the magistracy (urged to it by Napoleon, to gain time) and an emissary of the King of Saxony. The negotiation comes to nothing.', ['pr-iii-5bde', 'pr-iii-3bde', 'fr-army'], 'documented', s);
  b.event(T('10:30'), 'Soon after 10.30, the negotiations having broken down, the attack recommences all round the city.', ['pr-iii', 'ru-langeron-x', 'au-i', 'ru-sacken'], 'documented', s);
  b.event(T('10:45'), "On the south, Poniatowski and his companions fight fiercely, but in vain, against overwhelming numbers: the Austrians storm the suburb houses the Poles hold (time and battalions estimated).", ['fr-viii', 'au-i-wimpffen-giffing'], 'reconstructed', s);
  b.event(T('11:00'), "At 11 A.M. Napoleon dismounts at the Lindenau mill, posts officers to direct stragglers to their corps, dictates orders and sleeps. Blücher, who would have sent Langeron after Yorck, sends instead the cavalry of both his corps over the Elster at Schkeuditz at 11 A.M. (not drawn).", ['fr-army', 'ru-langeron', 'ru-sacken'], 'documented', s);
  b.event(T('11:25'), 'At the Grimma Gate the fighting is more desperate than anywhere: the French, driven by Bülow against it, find it shut against them by the Baden troops, who have orders to let no one pass. The massacre is horrible, till at last the gate gives way; the French pour through and the Badeners close and barricade it again.', ['pr-iii-3bde', 'fr-vi-21div', 'fr-xi-39div-stockhorn'], 'documented', s);
  b.event(T('11:30'), 'By 11.30 the French have everywhere been driven from the suburbs towards the inner city. The thought uppermost in all minds is now escape: the VII and XI Corps, farthest from the bridge, are in danger of being cut off from it as the Allies get forward from north and south. (The rearguard is drawn falling back from its suburb lines to the open promenade and glacis outside the wall of the inner city, which has no room among its houses for it, and standing there, engaged, until 1 P.M.; places and times estimated.)', ['fr-vii-32div', 'fr-xi'], 'documented', s);
  b.event(T('11:30'), "Charles John, at the urging of his officers, who are embarrassed at having taken no part in the battle, sends his light infantry into the final assault on the city. The Swedish jäger do well, losing 35 dead and 173 wounded and taking 647 prisoners. (Drawn as Reuterskiöld's brigade, which had the Värmland Jäger, going in beside Bülow's left on the Grimma road; time and place estimated.)", ['sw-2div-reuterskiold', 'sw-north'], 'reconstructed', src('wiki'));
  b.event(T('11:50'), "Durutte has held out beyond the Parthe till the advance of Bülow's right, threatening his retreat, compels him to retire. The bridge over the Parthe is stormed by Langeron with fearful loss on both sides. Some of Durutte's men surrender; the rest make for the Elster bridge (time estimated).", ['fr-vii-32div', 'ru-langeron-x-22div-2bde'], 'documented', s);
  b.event(T('12:15'), "Towards the north-west corner of the city another fearful struggle: the French and Dombrowski's Poles find themselves between Blücher's troops on the north and Bülow's on the east. The Pleisse is choked in places by a dam of dead men and horses, across which their comrades escape to the gardens beyond, only to be surrounded there and forced to surrender (time estimated).", ['fr-27div', 'ru-sacken-10div'], 'documented', s);
  b.event(T('12:30'), "About 12.30 P.M. the defenders of the Grimma Gate are turned, and the Hessians who hold it surrender. Bülow's troops push westwards through the city; Blücher struggles forward from the north. The causeway is covered by a struggling crowd of desperate fugitives.", ['fr-xi-39div-emil', 'pr-iii'], 'documented', s);
  b.event(T('12:55'), "Shortly before 1 P.M. the Elster bridge is blown. Colonel Montfort, in charge of the mine, could learn from no one which corps was to be the last over; he went off to Lindenau to ask Berthier, was carried along by the stream and could not get back, leaving a corporal of sappers, Lafontaine, with orders to fire the mine only if the enemy was on the point of mastering the bridge. Seeing some of Sacken's skirmishers in the meadows north of the causeway firing at the fugitives, and no French troops to drive them off, the corporal lights the train. The air is filled with fragments of the bridge, of waggons, and the limbs of horses and men. Napoleon, asleep in the Lindenau mill, is woken by the explosion.", ['fr-army', 'ru-sacken'], 'documented', s);
  b.event(T('13:00'), 'The troops on the Leipzig side of the Elster are left with no choice but surrender or swimming. Thousands surrender; others try to swim; some succeed, many are drowned. Macdonald, plunging into the Elster on his horse, gets over; Poniatowski and Dumoustier are drowned. At 1 P.M. the fighting in the city is practically over.', ['fr-xi', 'fr-viii', 'fr-vi', 'fr-vii-32div', 'fr-iii', 'fr-27div'], 'documented', s);
  b.event(T('13:00'), "About 1 P.M. the Tsar and the King of Prussia, with Schwarzenberg, ride into Leipzig by the Grimma Gate to the market-place, troops lining the streets and bands playing; even the French prisoners, not yet disarmed, present arms. In the market-place they meet Bernadotte and Bennigsen; Blücher and Gneisenau come in a little later from the Ranstädt Gate. The King of Saxony is a prisoner of war.", ['pr-iii', 'ru-langeron'], 'documented', s);
  b.event(T('13:15'), "The monarchs cannot get through to the Ranstädt Gate for the blocked streets and the shells Marmont throws from beyond the river to stop the Allies coming out. Blücher alone thinks of pursuit: seeing there are already ample troops in Leipzig, he stops Sacken and Langeron and sends both on Schkeuditz (they march later in the afternoon; not drawn).", ['ru-sacken', 'ru-langeron'], 'documented', s);
  b.event(T('13:30'), "The Tsar and the King of Prussia, at Bernadotte's request, go to inspect the Swedes at Reudnitz (time estimated).", ['sw-north'], 'documented', s);
  b.event(T('14:00'), 'The end of the battle of Leipzig. Of the four days, Friederich puts the Allied losses at about 54,000 killed and wounded, and the French at 38,000 killed and wounded, 15,000 prisoners, 15,000 sick and wounded left in the hospitals and 5,000 Germans gone over: 73,000 in all. The Allies take 28 flags and eagles, 325 guns and 900 ammunition waggons; 36 French generals are prisoners, among them Lauriston, Reynier, Charpentier and Hochberg; Poniatowski, Dumoustier, Vial, Rochambeau, Friederichs and Delmas are dead.', ['fr-army'], 'documented', s);
}

export function phase6(w: Leipzig): void {
  REAR.clear();
  northBivouac(w);
  night(w);
  closeIn(w);
  swedes(w);
  // the pause for the negotiations; the attack resumed soon after 10.30
  state(w, ['pr-iii', 'ru-langeron-x', 'au-i-wimpffen-giffing', 'pr-ii-12bde', 'ru-dokhturov-26div'], T('10:30'), 'engaged', 'The attack recommences');
  for (const id of REAR) if (w.b.minutes(w.b.last(id)!.t) < w.b.minutes(T('10:30'))) w.b.hold(id, T('10:30'), { state: 'engaged', src: S() });
  storm(w);
  toTheWall(w, STAY);
  surrender(w);
  events(w);
  w.b.holdAll(END);
  // a keyframe for every leaf on the field at each key moment of the day (where track.ts plays it then)
  for (const t of KEY) {
    const m = w.b.minutes(t);
    for (const id of w.b.trackedIds()) {
      if (w.b.node(id).children?.length) continue;
      const ks = w.b.keyframes(id);
      if (!ks.some((k) => w.b.minutes(k.t) < m) || ks.some((k) => w.b.minutes(k.t) === m)) continue;
      w.b.lose(id, t, 0, { src: S() });
    }
  }
  void dist;
  void bearing;
  void mv;
}
