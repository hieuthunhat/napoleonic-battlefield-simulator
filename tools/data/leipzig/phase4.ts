/**
 * Phase 4, 18 October 07:00-12:00: the concentric assault, to noon. At 2 A.M. Napoleon's army left its bivouacs for
 * a smaller circle round Leipzig (Connewitz - Dölitz - Probstheida - Zuckelhausen - Holzhausen - Zweinaundorf -
 * Paunsdorf, then by Schönefeld along the Parthe to Pfaffendorf and Gohlis, with Mortier at Lindenau). The Allies
 * advanced at 7 A.M. in six columns: Hessen-Homburg on the left by Markkleeberg against Dölitz, Dösen and Lössnig
 * (Dölitz taken and retaken, Hessen-Homburg wounded and succeeded by Colloredo), Lederer between the rivers before
 * Connewitz; Barclay in the centre up to cannon-shot of Probstheida, before the Monarchenhügel, waiting for the
 * columns on his flanks; Bennigsen from Fuchshain, with Klenau and Ziethen before Holzhausen and Zuckelhausen by
 * 10 A.M., Doctorow and Stroganov east of Baalsdorf, Bubna between Engelsdorf and Sommerfeld bombarding Paunsdorf
 * for two hours before his assault at noon, Platov by Althen among Macdonald's trains; in the north Sacken failing
 * before the Rosenthal and the Halle suburb, Langeron covering Bülow's march; in the west Bertrand, sent off to
 * Weissenfels at 9 A.M., throwing Gyulai back from the Lützen road.
 *
 * Narrative and times: Petre (1912), pp. 354-363 (the positions of the 18th, p. 354; Schwarzenberg's six columns,
 * pp. 357-358; "the battle up to 2 P.M.", pp. 358-363). Petre gives the French positions by village and only a few
 * times for the morning (7 A.M., 8 A.M., 9 A.M., 10 A.M., noon). The overnight positions are 'reconstructed' where
 * he names the place and 'estimated' otherwise; moves between his times are 'estimated'. He records contact (melee)
 * in the morning only at Dölitz, Dösen, Lössnig and Meusdorf "taken and re-taken"; only Dölitz is drawn as melee
 * here (the order of its three assaults is estimated). Probstheida is not stormed before 2 P.M.: Barclay's column
 * stands before it under an artillery duel. Holzhausen and Paunsdorf are assaulted after noon (phase 5).
 *
 * Not on the map in this phase (events say where they are): the Army of the North (Bülow marching on Taucha at
 * 9 A.M., Winzingerode and the Swedes behind), the Russian Guard light cavalry and the Allied army artillery
 * reserves. Yorck, called up only at 1 P.M., stands where the 17th left him; so do the units not named here.
 *
 * Dölitz is drawn at battalion level (Grabowski's Poles against Bianchi's regiments), as are the garrisons of
 * Probstheida (Estko's brigade) and Paunsdorf (four Saxon battalions); the rest is by brigade or division.
 */
import { ESTIMATED } from '../lib/builder';
import { bearing, type Vec } from '../lib/geo';
import type { Confidence, Formation, UnitState } from '../../../src/data/schema';
import { src, type Leipzig, type Pose } from './common';
import { melee, outOfVillage } from './phase2';

const P = (x: number, y: number, facing: number, formation: Pose['formation'], extra: Partial<Pose> = {}): Pose => ({ at: [x, y], facing, formation, ...extra });
/** A clock time on the 18th. */
export const T = (hm: string): string => `+2d ${hm}`;
const S = () => src('petre');
const START = T('07:00');
export const END = T('12:00');

type Lay = Map<string, { pos: Vec; formation: Formation }>;

/** A group's leaf places in `pose`, each nudged (within 60 m) clear of the houses where it would stand in them. */
export function lay(w: Leipzig, group: string, pose: Pose, except: string[] = []): Lay {
  const l = w.layout(group, pose, except);
  for (const [id, v] of l) {
    if (w.obstacleHits(id, v.pos, pose.facing, v.formation) > 0) v.pos = w.spot(id, v.pos, pose.facing, v.formation, 60);
  }
  return l;
}

interface Kf { state?: UnitState; conf?: Confidence; note?: string; except?: string[] }

/** The poses the groups stand in (set by `place` and `move`). */
let poses = new Map<string, Pose>();

/** Every leaf of a group takes its place in `pose` at 07:00 (overnight position): estimated unless given. */
function place(w: Leipzig, group: string, pose: Pose, k: Kf = {}): void {
  let first = true;
  // (leaves not on the map yet are left out)
  const off = w.leaves(group).filter((id) => !w.b.last(id));
  for (const [id, { pos, formation }] of lay(w, group, pose, [...(k.except ?? []), ...off])) {
    const prev = w.b.last(id);
    w.b.kf(id, START, {
      pos, facing: pose.facing, formation, state: k.state ?? 'holding',
      morale: prev ? Math.min(80, Math.max(55, prev.morale + 10)) : 80,
      confidence: k.conf ?? ESTIMATED, src: S(), note: first ? k.note : undefined,
    });
    first = false;
  }
  poses.set(group, pose);
}

/** One leaf at 07:00 at `at` (in a village: the nearest place among the houses with the fewest figures in them). */
function dep(w: Leipzig, id: string, at: Vec, facing: number, formation: Formation, k: Kf = {}): Vec {
  const pos = formation === 'garrison' || w.obstacleHits(id, at, facing, formation) ? w.spot(id, at, facing, formation, 50) : at;
  const prev = w.b.last(id);
  w.b.kf(id, START, {
    pos, facing, formation, state: k.state ?? 'holding',
    morale: prev ? Math.min(80, Math.max(55, prev.morale + 10)) : 80,
    confidence: k.conf ?? ESTIMATED, src: S(), note: k.note,
  });
  return pos;
}

/**
 * A group moves as a body from where its leaves stand at `t0` to `pose`, arriving at `t1` (each leaf straight to its
 * place, by `via` offset to it): it wheels to the way it goes in the first quarter-minute, marches in column
 * (batteries limbered, guns along the way), and takes up its formation and front in the last half-minute.
 */
export function move(w: Leipzig, group: string, t0: string, t1: string, pose: Pose, k: Kf & { via?: Vec[] } = {}): void {
  const m0 = w.b.minutes(t0);
  const m1 = w.b.minutes(t1);
  let first = true;
  // (leaves not on the map, e.g. still beyond its edge, are left out and keep their places empty)
  const off = w.leaves(group).filter((id) => !w.b.last(id, t0));
  for (const [id, { pos, formation }] of lay(w, group, pose, [...(k.except ?? []), ...off])) {
    const l = w.b.last(id, t0);
    if (!l) throw new Error(`move ${group}: ${id} not on the map at ${t0}`);
    const from = l.pos as Vec;
    const off: Vec = [pos[0] - pose.at[0], pos[1] - pose.at[1]];
    const via = (k.via ?? []).map((v) => [v[0] + off[0], v[1] + off[1]] as Vec);
    const arty = w.b.node(id).arm === 'artillery';
    const go = bearing(from, via[0] ?? pos);
    const end = bearing(via[via.length - 1] ?? from, pos);
    w.holdUntil(id, m0, 0);
    w.b.kfAt(id, m0 + 0.25, { facing: arty ? (go + 90) % 360 : go, formation: arty ? 'battery' : 'column', state: 'marching', confidence: ESTIMATED, src: S() });
    w.b.kfAt(id, m1 - 0.5, { pos, waypoints: via, facing: arty ? (end + 90) % 360 : end, formation: arty ? 'battery' : 'column', state: 'marching', confidence: ESTIMATED, src: S() });
    w.b.kfAt(id, m1, { facing: pose.facing, formation, state: k.state ?? 'holding', confidence: k.conf ?? ESTIMATED, src: S(), note: first ? k.note : undefined });
    first = false;
  }
  poses.set(group, pose);
}

/** A group not yet on the map comes on at via[0] (a map edge) and marches in column of route to `pose`. */
function enter(w: Leipzig, group: string, t: string, via: Vec[], pose: Pose, speed: number, k: Kf = {}): void {
  w.convoy(group, w.b.minutes(t), via, pose, speed, { state: k.state ?? 'holding', confidence: k.conf ?? ESTIMATED, src: S(), note: k.note });
  poses.set(group, pose);
}

/** Leaves (or every leaf of the groups) take `state` at `t` where they stand. */
export function state(w: Leipzig, groups: string[], t: string, st: UnitState, note?: string): void {
  let first = true;
  for (const g of groups) {
    for (const id of w.leaves(g)) {
      if (!w.b.last(id, t)) continue;
      if (w.b.keyframes(id).some((kf) => w.b.minutes(kf.t) >= w.b.minutes(t))) continue;
      w.b.hold(id, t, { state: st, confidence: ESTIMATED, src: S(), note: first ? note : undefined });
      first = false;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// The French on the smaller circle at 07:00 (Petre p. 354)
// ---------------------------------------------------------------------------------------------------------

/** The Polish battalions of Grabowski's brigade in and behind Dölitz. */
const DOL_12 = ['fr-viii-26div-grabowski-1-12', 'fr-viii-26div-grabowski-2-12'];
const DOL_14 = ['fr-viii-26div-grabowski-1-14', 'fr-viii-26div-grabowski-2-14'];
/** Places in Dölitz (east bank of the Pleisse) for a garrison battalion. */
const DOL_SPOT: Vec[] = [[6470, 12190], [6470, 12000]];
/** Estko's brigade of Victor's corps holds Probstheida (battalions among the houses). */
const PROB = ['fr-ii-5div-estko-1-26l', 'fr-ii-5div-estko-2-26l', 'fr-ii-5div-estko-4-26l', 'fr-ii-5div-estko-1-93', 'fr-ii-5div-estko-2-93', 'fr-ii-5div-estko-4-93'];
const PROB_SPOT: Vec[] = [[8990, 10120], [9140, 10060], [9230, 10220], [9060, 10330], [8960, 10270], [9130, 10190]];
/** The Saxon battalions in Paunsdorf, and the rest of the division behind it. */
const PAUN = ['fr-vii-24div-brause-lecoq', 'fr-vii-24div-brause-steindel', 'fr-vii-24div-ryssel-jager', 'fr-vii-24div-ryssel-niesem'];
const PAUN_SPOT: Vec[] = [[10760, 5640], [10880, 5760], [10800, 5530], [10700, 5800]];

function frenchSouth(w: Leipzig): void {
  const R: Kf = { conf: 'reconstructed' };
  // right wing under Murat: Lefol on the Pleisse at Connewitz, Poniatowski on the line Connewitz-Lössnig with
  // Dölitz as his advanced post, Augereau in support, the 4th (Polish) cavalry corps behind Poniatowski
  dep(w, 'fr-lefol', [5960, 10380], 200, 'column', { ...R, note: 'Lefol on the Pleisse at Connewitz' });
  place(w, 'fr-viii-26div', P(6350, 11100, 175, 'column', { gap: 25 }), { ...R, except: [...DOL_12, ...DOL_14], note: 'Poniatowski on the line Connewitz-Lössnig' });
  DOL_12.forEach((id, i) => dep(w, id, DOL_SPOT[i]!, 180, 'garrison', { ...R, note: i ? undefined : 'Two Polish battalions hold Dölitz, the advanced post of the right wing' }));
  dep(w, DOL_14[0]!, [6500, 11620], 180, 'column');
  dep(w, DOL_14[1]!, [6700, 11600], 180, 'column');
  dep(w, 'fr-viii-art', [6800, 11330], 180, 'battery');
  place(w, 'fr-viii-27lcb', P(5950, 9850, 180, 'column', { gap: 30 }));
  place(w, 'fr-ix-51div', P(6650, 10450, 180, 'column', { gap: 30 }), { ...R, note: 'Augereau in support of Poniatowski' });
  place(w, 'fr-ix-52div', P(7300, 10650, 180, 'column', { gap: 30 }), R);
  place(w, 'fr-ivcav', P(6850, 9850, 180, 'column', { gap: 30 }), { ...R, note: 'The 4th (Polish) cavalry corps behind Poniatowski' });

  // Victor on the right of Probstheida, Estko's brigade in the village, the 5th cavalry corps behind him
  place(w, 'fr-ii-4div', P(7900, 10500, 180, 'column', { gap: 25 }), { ...R, note: 'Victor on the right of Probstheida' });
  place(w, 'fr-ii-5div', P(8620, 10620, 180, 'column', { gap: 30, artAhead: -80 }), { ...R, except: PROB });
  PROB.forEach((id, i) => dep(w, id, PROB_SPOT[i]!, 180, 'garrison', { ...R, note: i ? undefined : "Estko's brigade of Victor's corps holds Probstheida, the key of the French position" }));
  place(w, 'fr-ii-6div', P(8150, 9950, 180, 'column', { gap: 25 }), R);
  dep(w, 'fr-ii-res', [8650, 10850], 180, 'battery');
  place(w, 'fr-vcav', P(7650, 9300, 180, 'column', { gap: 25 }), { ...R, note: 'The 5th cavalry corps behind Victor' });

  // the Guard between Stötteritz and Probstheida, the 1st cavalry corps behind it (Mortier's two Young Guard
  // divisions at Lindenau: see west); the Guard artillery east of Probstheida
  place(w, 'fr-guard-og1', P(9580, 9650, 175, 'column', { gap: 30 }), { ...R, note: 'The Guard between Stötteritz and Probstheida' });
  place(w, 'fr-guard-og2', P(9020, 9350, 175, 'column', { gap: 30 }), R);
  place(w, 'fr-guard-yg1', P(9700, 8980, 175, 'column', { gap: 30 }), R);
  dep(w, 'fr-guard-art', [9900, 10450], 180, 'battery');
  place(w, 'fr-icav', P(8800, 7900, 180, 'column', { gap: 25 }), { ...R, note: 'The 1st cavalry corps behind the Guard' });
}

function frenchCentre(w: Leipzig): void {
  const R: Kf = { conf: 'reconstructed' };
  // Macdonald at Zuckelhausen (Marchand), Holzhausen (Charpentier) and behind (Gérard); Ledru's division at
  // Baalsdorf (estimated: Petre has the French driven from Baalsdorf by 2 P.M.)
  place(w, 'fr-xi-39div', P(11000, 10220, 170, 'column', { gap: 30 }), { ...R, note: 'Marchand at Zuckelhausen' });
  place(w, 'fr-xi-36div', P(11520, 9760, 135, 'column', { gap: 30 }), { ...R, note: 'Charpentier at Holzhausen' });
  place(w, 'fr-xi-35div', P(11950, 9280, 135, 'column', { gap: 30 }), { ...R, note: 'Gérard behind Holzhausen' });
  place(w, 'fr-xi-31div', P(12900, 8500, 90, 'column', { gap: 25 }), { note: 'Ledru at Baalsdorf' });
  place(w, 'fr-xi-28lcb', P(12450, 8950, 90, 'column', { gap: 30 }));
  dep(w, 'fr-xi-res', [12200, 9650], 120, 'battery');
  // Sebastiani's 2nd cavalry corps and Walther's Guard cavalry (Nansouty) behind Macdonald
  place(w, 'fr-iicav', P(11300, 9050, 150, 'column', { gap: 25 }), { note: "Sebastiani's cavalry behind Macdonald" });
  place(w, 'fr-guard-cav', P(10450, 8550, 175, 'column', { gap: 20 }), { ...R, note: "Walther's Guard cavalry, Nansouty with it, in the centre" });
  // Lauriston in reserve behind Macdonald, with part of his corps in Zweinaundorf and Mölkau
  place(w, 'fr-v-19div', P(10600, 9550, 170, 'column', { gap: 25 }), { ...R, note: 'Lauriston in reserve behind Macdonald' });
  place(w, 'fr-v-10div', P(11350, 7900, 90, 'column', { gap: 25 }), { ...R, note: 'Part of Lauriston\'s corps in Zweinaundorf' });
  place(w, 'fr-v-16div', P(10780, 7300, 90, 'column', { gap: 25 }), { ...R, note: '... and in Mölkau' });
  dep(w, 'fr-v-res', [11650, 8550], 110, 'battery');
  place(w, 'fr-v-6lcb', P(11950, 7350, 90, 'column', { gap: 30 }));
}

function frenchNorth(w: Leipzig): void {
  const R: Kf = { conf: 'reconstructed' };
  // Reynier: the Saxon division in Paunsdorf, Durutte left of it (where the 17th left him), the Saxon cavalry at
  // the Heiterer Blick farm (also where the 17th left it)
  PAUN.forEach((id, i) => dep(w, id, PAUN_SPOT[i]!, 80, 'garrison', { ...R, note: i ? undefined : 'The Saxon division in Paunsdorf' }));
  place(w, 'fr-vii-24div-brause', P(10420, 5520, 80, 'column', { gap: 30 }), { ...R, except: PAUN });
  place(w, 'fr-vii-24div-ryssel', P(10450, 5980, 80, 'column', { gap: 30 }), { ...R, except: PAUN });
  dep(w, 'fr-vii-24div-art', [11120, 5880], 80, 'battery');
  dep(w, 'fr-vii-res', [10950, 5250], 60, 'battery');
  // De France's cavalry (less Quinette's brigade) behind Paunsdorf; Souham in reserve between Schönefeld and
  // Volkmarsdorf (Delmas from the Halle suburb, Ricard from the south)
  place(w, 'fr-iii-axamitowsky', P(10000, 5900, 80, 'column', { gap: 30 }), { ...R, note: "De France's cavalry behind Paunsdorf" });
  place(w, 'fr-iii-9div', P(7250, 5650, 30, 'column', { gap: 30 }), { ...R, note: 'Souham in reserve between Schönefeld and Volkmarsdorf' });
  place(w, 'fr-iii-11div', P(8550, 6450, 40, 'column', { gap: 30 }), R);
}

function frenchWest(w: Leipzig): void {
  const R: Kf = { conf: 'reconstructed' };
  // Mortier with two Young Guard divisions at Lindenau; Guilleminot's division sent there in the evening of the 17th
  place(w, 'fr-guard-yg2', P(2600, 6200, 250, 'column', { gap: 30 }), { ...R, note: 'Mortier with two Young Guard divisions at Lindenau' });
  place(w, 'fr-vii-13div', P(1850, 6950, 255, 'column', { gap: 30 }), { ...R, note: "Guilleminot's division, sent to Lindenau in the evening of the 17th" });
  place(w, 'fr-iv-12div', P(2500, 7180, 250, 'column', { gap: 30 }), R);
  place(w, 'fr-iv-15div', P(2200, 5800, 270, 'column', { gap: 30 }), R);
  place(w, 'fr-iv-quinette', P(2000, 6500, 260, 'column', { gap: 25 }), R);
  dep(w, 'fr-iv-res', [2650, 6880], 250, 'battery');
}

// ---------------------------------------------------------------------------------------------------------
// The Allies at 07:00, where the night found them (re-formed clear of the villages they held), and their advance
// ---------------------------------------------------------------------------------------------------------

function alliedOvernight(w: Leipzig): void {
  // the Allied columns south of Leipzig re-formed in their bivouacs of the 16th-17th (estimated)
  place(w, 'pr-ii-12bde', P(6950, 13650, 0, 'column', { gap: 30 }));
  place(w, 'pr-ii-9bde', P(8900, 15000, 0, 'column', { gap: 30 }));
  place(w, 'pr-ii-10bde', P(10700, 15600, 0, 'column', { gap: 30 }));
  place(w, 'pr-ii-11bde', P(14550, 14300, 320, 'column', { gap: 30 }));
  place(w, 'pr-guard', P(10900, 16650, 0, 'column', { gap: 25 }));
  place(w, 'ru-res-iii', P(9150, 16100, 0, 'column', { gap: 25 }));
  place(w, 'ru-res-v', P(9900, 17250, 0, 'column', { gap: 25 }));
  place(w, 'ru-witt-ii', P(10330, 15350, 0, 'column', { gap: 25 }));
  place(w, 'ru-witt-i', P(12700, 15900, 340, 'column', { gap: 25 }));
  place(w, 'ru-witt-pahlen', P(12350, 15100, 330, 'column', { gap: 25 }));
  place(w, 'au-res-bianchi', P(7100, 14200, 340, 'column', { gap: 30, artAhead: -80 }));
  place(w, 'au-iv-hohenlohe', P(15000, 13050, 300, 'column', { gap: 30 }));
  place(w, 'au-iv-mayer', P(15600, 12650, 300, 'column', { gap: 30 }));
  dep(w, 'au-iv-res', [13700, 12750], 300, 'battery');
  place(w, 'au-cuir', P(8100, 15800, 345, 'column', { gap: 25 }));
  place(w, 'au-res-weissenwolf', P(7100, 15350, 340, 'column', { gap: 25 }));
  place(w, 'au-iv-mohr', P(14250, 15700, 300, 'column', { gap: 30 }));
  place(w, 'ru-res-gdcav', P(9300, 17300, 0, 'column', { gap: 25 }));
  place(w, 'fr-margaron', P(3050, 6050, 280, 'column', { gap: 30 }));
  // Gyulai's III Army Abteilung, come up again from Markranstädt to attack Lindenau from Klein Zschocher
  place(w, 'au-iii-crenneville-hecht', P(1430, 6610, 20, 'column', { gap: 30 }));
  place(w, 'au-iii-murray-lamezan', P(1400, 7340, 20, 'column', { gap: 30 }));
  place(w, 'au-iii-murray-weigl', P(540, 8040, 20, 'column', { gap: 30 }));
  place(w, 'au-iii-phhomburg-grimmer', P(600, 8740, 20, 'column', { gap: 30 }));
}

function barclay(w: Leipzig): void {
  // Barclay: Kleist and Wittgenstein through Wachau and Liebertwolkwitz (found empty) to within cannon-shot of
  // Probstheida, before the Monarchenhügel, where they wait for the columns on either side (Petre p. 359)
  const note = 'Barclay\'s column within cannon-shot of Probstheida, before the Monarchenhügel, waiting for the columns on its flanks';
  move(w, 'pr-ii-12bde', T('07:00'), T('08:20'), P(8650, 11550, 0, 'column', { gap: 30 }), { conf: 'reconstructed', note: "Kleist's corps before Probstheida", via: [[8300, 13000]] });
  move(w, 'pr-ii-9bde', T('07:15'), T('09:00'), P(9300, 11600, 0, 'column', { gap: 30 }), { conf: 'reconstructed', via: [[8850, 13650]] });
  move(w, 'pr-ii-10bde', T('07:30'), T('09:30'), P(8950, 12250, 0, 'column', { gap: 30 }), { via: [[9900, 13800]] });
  move(w, 'pr-ii-resart', T('07:30'), T('09:30'), P(8950, 11250, 0, 'battery'), { conf: 'reconstructed' });
  move(w, 'ru-witt-ii', T('07:15'), T('09:15'), P(10330, 11550, 340, 'column', { gap: 25 }), { conf: 'reconstructed', note });
  move(w, 'ru-witt-i', T('07:30'), T('09:30'), P(10950, 11350, 330, 'column', { gap: 25 }), { conf: 'reconstructed', via: [[11000, 13800]] });
  move(w, 'ru-witt-pahlen', T('07:00'), T('08:30'), P(11800, 12150, 330, 'column', { gap: 25 }), { via: [[12400, 13000]] });
  move(w, 'pr-ii-rescav', T('08:30'), T('09:30'), P(11800, 13350, 0, 'column', { gap: 25 }));
  // the reserves follow: the Russian grenadiers and Guard, the Prussian Guard, the cuirassiers
  move(w, 'ru-res-iii', T('08:30'), T('10:30'), P(9650, 12750, 0, 'column', { gap: 25 }), { via: [[10000, 14100]] });
  move(w, 'pr-guard', T('08:30'), T('10:30'), P(10800, 12750, 0, 'column', { gap: 25 }));
  move(w, 'ru-res-v', T('09:00'), T('11:00'), P(10350, 13300, 0, 'column', { gap: 25 }), { via: [[9700, 15700]] });
  move(w, 'ru-res-gdcav', T('09:30'), T('10:45'), P(9900, 14450, 0, 'column', { gap: 25 }));
  // the artillery duel before Probstheida (Petre p. 359): Kleist's and Eugen's guns against Victor's and the Guard's
  state(w, ['pr-ii-resart', 'pr-ii-12bde', 'pr-ii-9bde', 'ru-witt-ii', 'ru-witt-i'], T('10:30'), 'engaged', 'The allied artillery prepares the way for an attack on Probstheida');
  state(w, ['fr-ii-5div', 'fr-ii-4div', 'fr-ii-res', 'fr-guard-art', 'fr-xi-39div'], T('10:30'), 'engaged');
}

/** Hessen-Homburg's column: Bianchi against Dölitz, Colloredo coming up on Dösen, Lederer before Connewitz. */
function leftColumn(w: Leipzig): void {
  const row = P(6850, 12750, 330, 'column', { gap: 30, artAhead: -80 });
  move(w, 'au-res-bianchi', T('07:40'), T('08:30'), row, { conf: 'reconstructed', note: 'Bianchi comes up by Markkleeberg against Dölitz' });
  const home = lay(w, 'au-res-bianchi', row);
  move(w, 'au-res-weissenwolf', T('08:00'), T('09:15'), P(7000, 13750, 340, 'column', { gap: 25 }));
  move(w, 'au-cuir', T('09:15'), T('10:15'), P(7950, 14250, 345, 'column', { gap: 25 }));
  // first assault: Bianchi's regiments storm Dölitz one after the other and drive the Poles out (times estimated)
  const H = ['au-res-bianchi-phhomburg-hiller', 'au-res-bianchi-phhomburg-hcolloredo'];
  const HB = ['au-res-bianchi-haugwitz-hhomburg', 'au-res-bianchi-haugwitz-simbschen'];
  const [SOUTH, NORTH] = DOL_SPOT as [Vec, Vec];
  const men = (id: string, lost: number) => [w.b.node(id).men, w.b.node(id).men - lost];
  melee(w, H[0]!, DOL_12[0]!, T('08:50'), T('09:03'), SOUTH, 185, { bOut: true, aInto: SOUTH, conf: 'reconstructed', note: 'Bianchi storms Dölitz: the first of the assaults in which it is taken and retaken', menA: men(H[0]!, 150), menB: [357, 290] });
  outOfVillage(w, DOL_12[0]!, w.b.minutes(T('09:03')) + 0.5, [6950, 11850], 180, 'column', { state: 'rallying', morale: 45, via: [[6720, 12150]] });
  melee(w, H[1]!, DOL_12[1]!, T('09:12'), T('09:24'), NORTH, 100, { bOut: true, aInto: NORTH, conf: 'reconstructed', menA: men(H[1]!, 120), menB: [357, 300] });
  outOfVillage(w, DOL_12[1]!, w.b.minutes(T('09:24')) + 0.5, [7050, 11650], 180, 'column', { state: 'rallying', morale: 45, via: [[6600, 11850]] });
  // the Poles' counter-attack with their second line throws the Austrians out
  melee(w, DOL_14[0]!, H[1]!, T('09:45'), T('09:58'), NORTH, 0, { bOut: true, aInto: NORTH, conf: ESTIMATED, note: 'The Poles retake Dölitz', menA: [357, 300] });
  outOfVillage(w, H[1]!, w.b.minutes(T('09:58')) + 0.5, home.get(H[1]!)!.pos, 330, 'column', { state: 'rallying', morale: 50, via: [[6800, 12150], [6700, 12450]] });
  melee(w, DOL_14[1]!, H[0]!, T('10:02'), T('10:14'), SOUTH, 60, { bOut: true, aInto: SOUTH, conf: ESTIMATED, menA: [357, 300] });
  outOfVillage(w, H[0]!, w.b.minutes(T('10:14')) + 0.5, home.get(H[0]!)!.pos, 330, 'column', { state: 'rallying', morale: 50 });
  // second assault: Haugwitz's regiments take Dölitz for good; Hessen-Homburg is wounded and Colloredo takes over
  melee(w, HB[0]!, DOL_14[1]!, T('10:45'), T('10:58'), SOUTH, 185, { bOut: true, aInto: SOUTH, conf: ESTIMATED, note: 'Dölitz is taken again and stays in Austrian hands', menA: men(HB[0]!, 120), menB: [300, 240] });
  outOfVillage(w, DOL_14[1]!, w.b.minutes(T('10:58')) + 0.5, [6700, 11520], 180, 'column', { state: 'rallying', morale: 45, via: [[6720, 12150]] });
  melee(w, HB[1]!, DOL_14[0]!, T('11:06'), T('11:18'), NORTH, 100, { bOut: true, aInto: NORTH, conf: ESTIMATED, menA: men(HB[1]!, 100), menB: [300, 250] });
  outOfVillage(w, DOL_14[0]!, w.b.minutes(T('11:18')) + 0.5, [6500, 11520], 180, 'column', { state: 'rallying', morale: 45 });
  // Colloredo's I Army Abteilung comes up from Magdeborn by the Borna road, against Dösen
  const road: Vec[] = [[7600, 17990], [7500, 16600], [7600, 15600]];
  enter(w, 'au-i-hardegg', T('07:00'), road, P(7850, 12750, 350, 'column', { gap: 30 }), 75, { conf: 'reconstructed', note: "Colloredo's I Army Abteilung comes up from Magdeborn" });
  enter(w, 'au-i-wimpffen', T('07:20'), road, P(7400, 13250, 345, 'column', { gap: 30 }), 75);
  enter(w, 'au-i-greth', T('07:50'), road, P(8250, 13350, 350, 'column', { gap: 30 }), 75);
  enter(w, 'au-i-res', T('08:20'), road, P(7750, 13750, 350, 'battery'), 75);
  // Dösen taken (Petre p. 359): the French posts there fall back on the main position; Hardegg's light division occupies it
  move(w, 'au-i-hardegg', T('10:20'), T('10:50'), P(7650, 11900, 345, 'column', { gap: 30 }), { note: 'Dösen is taken' });
  // Lederer, between the rivers, before Connewitz: an artillery duel from noon
  state(w, ['au-ii'], T('11:30'), 'engaged', "Lederer's detachment, between the rivers, before Connewitz");
  state(w, ['fr-lefol', 'fr-viii-26div-sierawski', 'fr-viii-art', 'fr-ix-51div'], T('11:30'), 'engaged');
}

/** Bennigsen's column: Klenau, Ziethen, the Army of Poland, Bubna and Platov (Petre pp. 359-361). */
function bennigsen(w: Leipzig): void {
  move(w, 'pr-ii-11bde', T('07:30'), T('09:40'), P(11550, 11100, 340, 'column', { gap: 30 }), { conf: 'reconstructed', note: 'Ziethen, through the Niederholz, before Zuckelhausen at 10 A.M.' });
  move(w, 'au-iv-hohenlohe', T('08:00'), T('09:55'), P(12650, 10550, 300, 'column', { gap: 30 }), { conf: 'reconstructed', note: 'Hohenlohe before Holzhausen at 10 A.M.' });
  move(w, 'au-iv-mayer', T('08:00'), T('10:00'), P(13600, 11200, 300, 'column', { gap: 30 }));
  move(w, 'au-iv-mohr', T('08:30'), T('10:30'), P(12650, 11450, 300, 'column', { gap: 30 }));
  move(w, 'au-iv-res', T('10:00'), T('10:45'), P(12950, 10300, 300, 'battery'));
  state(w, ['pr-ii-11bde', 'au-iv-hohenlohe', 'au-iv-res', 'fr-xi-39div', 'fr-xi-36div', 'fr-xi-res'], T('10:50'), 'engaged', 'Klenau and Ziethen engage Charpentier at Holzhausen and Marchand at Zuckelhausen');

  // the Army of Poland from Fuchshain, east of the map, by Klein Pösna (Bennigsen's columns: estimated routes)
  const east = (y: number): Vec => [16995, y];
  enter(w, 'ru-stroganov', T('08:10'), [east(9000), [15300, 8800]], P(14350, 8450, 270, 'column', { gap: 30 }), 80, { conf: 'reconstructed', note: "Bennigsen's advanced guard (Stroganov) east of Baalsdorf" });
  enter(w, 'ru-dokhturov-12div', T('08:10'), [east(9700), [15400, 9350]], P(14450, 9350, 270, 'column', { gap: 30 }), 80, { conf: 'reconstructed', note: 'Doctorow east of Baalsdorf' });
  enter(w, 'ru-dokhturov-26div', T('08:10'), [east(10500), [15500, 10350]], P(14650, 10150, 270, 'column', { gap: 30 }), 80);
  enter(w, 'ru-dokhturov-13div', T('08:50'), [east(9700), [15500, 9400]], P(15400, 9100, 270, 'column', { gap: 30 }), 80);
  enter(w, 'ru-chaplits', T('09:00'), [east(9000), [15800, 8500]], P(15350, 8200, 270, 'column', { gap: 25 }), 120);
  enter(w, 'ru-polart', T('09:20'), [east(10800), [15400, 10800]], P(14200, 10700, 290, 'battery'), 70);

  // Bubna, over the Parthe at Beucha only at 8 A.M., between Engelsdorf and Sommerfeld by 10, then bombards Paunsdorf
  enter(w, 'au-poland', T('08:30'), [east(7700), [15400, 7400]], P(14350, 6900, 270, 'column', { gap: 30 }), 90, { conf: 'reconstructed', note: 'Bubna between Engelsdorf and Sommerfeld' });
  move(w, 'au-poland', T('10:05'), T('10:45'), P(12150, 5800, 265, 'column', { gap: 30 }), { state: 'engaged', note: 'Bubna bombards Paunsdorf for two hours before his assault at noon' });
  state(w, ['fr-vii-24div', 'fr-vii-res'], T('10:45'), 'engaged');

  // Platov by Hirschfeld and Althen, among Macdonald's trains at Sommerfeld and Engelsdorf, then towards the
  // Heiterer Blick to link with Bernadotte (who is not there)
  enter(w, 'ru-platov', T('07:20'), [east(7350), [15600, 7100]], P(14900, 5300, 260, 'column', { gap: 30 }), 150, { conf: 'reconstructed', note: "Platov, by Althen, throws Macdonald's trains at Sommerfeld into confusion" });
  move(w, 'ru-platov', T('10:15'), T('10:55'), P(13400, 4300, 270, 'column', { gap: 30 }));

  // the French at Baalsdorf fall back before Stroganov late in the morning (Petre: driven from Baalsdorf by 2 P.M.;
  // the time is estimated)
  state(w, ['fr-xi-31div', 'fr-xi-28lcb'], T('11:00'), 'engaged');
  move(w, 'fr-xi-31div', T('11:20'), T('11:50'), P(12150, 8250, 90, 'column', { gap: 25 }), { state: 'holding', note: 'Ledru gives up Baalsdorf' });
  move(w, 'fr-xi-28lcb', T('11:15'), T('11:35'), P(11950, 8900, 90, 'column', { gap: 30 }));
  move(w, 'ru-stroganov', T('11:30'), T('11:58'), P(13650, 8450, 270, 'column', { gap: 30 }), { state: 'engaged', note: 'Baalsdorf taken' });
}

/** North of the city: Sacken fails against the Poles; Langeron covers Bülow's march at Mockau. */
function north(w: Leipzig): void {
  move(w, 'ru-sacken-10div', T('08:00'), T('08:40'), P(4500, 4330, 190, 'column', { gap: 30 }), { state: 'engaged', conf: 'reconstructed', note: 'Sacken attacks from Gohlis towards the Rosenthal' });
  move(w, 'ru-sacken-27div', T('08:10'), T('08:50'), P(5650, 4550, 200, 'column', { gap: 30 }), { state: 'engaged', note: '... and towards the Halle suburb' });
  state(w, ['fr-27div', 'fr-iv-38div'], T('08:40'), 'engaged', 'The Poles hold the Rosenthal and the Halle suburb');
  move(w, 'ru-sacken-10div', T('11:10'), T('11:40'), P(4600, 4050, 180, 'column', { gap: 30 }), { state: 'rallying', note: 'Sacken repulsed by the Poles' });
  move(w, 'ru-sacken-27div', T('11:15'), T('11:45'), P(5650, 4200, 190, 'column', { gap: 30 }), { state: 'rallying' });
  state(w, ['fr-27div', 'fr-iv-38div'], T('11:50'), 'holding');
  move(w, 'ru-langeron-viii', T('09:00'), T('09:45'), P(8700, 2050, 120, 'column', { gap: 30 }), { note: "St Priest towards Mockau, to cover Bülow's march" });
}

/** West: Bertrand, ordered off to Weissenfels at 9 A.M., throws Gyulai back and takes the Lützen road (Petre p. 362). */
function west(w: Leipzig): void {
  // Gyulai, come up to attack Lindenau from Klein Zschocher, is thrown back to the south-west (times estimated)
  state(w, ['au-iii'], T('09:40'), 'engaged');
  move(w, 'au-iii-murray-lamezan', T('10:05'), T('10:45'), P(700, 10300, 20, 'column', { gap: 70 }), { state: 'rallying', note: 'Bertrand, bursting out of Lindenau, throws Gyulai back' });
  move(w, 'au-iii-crenneville-hecht', T('10:05'), T('10:45'), P(1350, 9700, 20, 'column', { gap: 70 }), { state: 'rallying' });
  move(w, 'au-iii-murray-weigl', T('10:05'), T('10:45'), P(350, 9550, 20, 'column', { gap: 70 }), { state: 'rallying' });
  move(w, 'au-iii-phhomburg-grimmer', T('10:05'), T('10:45'), P(900, 11000, 20, 'column', { gap: 70 }), { state: 'rallying' });
  const cs = P(1800, 10450, 50, 'column', { gap: 30 });
  const KOTT = 'au-iii-phhomburg-csollich-kottulinsky';
  move(w, 'au-iii-phhomburg-csollich', T('10:15'), T('10:55'), cs, { state: 'rallying', except: [KOTT] });
  outOfVillage(w, KOTT, T('10:15'), lay(w, 'au-iii-phhomburg-csollich', cs).get(KOTT)!.pos, 50, 'column', { state: 'rallying', note: 'Prisoners lost at Klein and Gross Zschocher' });
  w.b.lose(KOTT, T('10:40'), 400, { src: S(), note: 'Prisoners lost at Klein and Gross Zschocher (number estimated)' });
  move(w, 'au-iii-res', T('10:00'), T('10:40'), P(400, 10750, 75, 'battery'));
  move(w, 'fr-iv-quinette', T('10:10'), T('10:40'), P(1100, 6550, 250, 'column', { gap: 25 }), { state: 'engaged' });
  move(w, 'fr-iv-12div', T('10:10'), T('10:45'), P(1750, 7600, 250, 'column', { gap: 30 }), { state: 'engaged', note: 'Bertrand bursts out of Lindenau against Gyulai' });
  move(w, 'fr-vii-13div', T('10:15'), T('10:50'), P(1550, 6980, 250, 'column', { gap: 30 }), { state: 'engaged' });
  move(w, 'fr-iv-15div', T('10:20'), T('10:55'), P(2050, 6350, 250, 'column', { gap: 30 }), { state: 'engaged' });
  // then on to the Lützen road and Weissenfels (the head of the column at the west edge of the map at noon)
  move(w, 'fr-iv-quinette', T('11:00'), T('11:25'), P(300, 7350, 265, 'column', { gap: 25 }), { state: 'marching', note: 'Bertrand marches on Weissenfels' });
  move(w, 'fr-iv-12div', T('11:05'), T('11:45'), P(650, 7780, 270, 'column', { gap: 30 }), { state: 'marching' });
  move(w, 'fr-vii-13div', T('11:10'), T('11:45'), P(1250, 7300, 260, 'column', { gap: 30 }), { state: 'marching' });
  move(w, 'fr-iv-15div', T('11:15'), T('11:55'), P(1700, 6900, 255, 'column', { gap: 30 }), { state: 'marching' });
  move(w, 'fr-iv-res', T('11:15'), T('11:55'), P(2050, 7450, 250, 'battery'), { state: 'marching' });
}

function events(w: Leipzig): void {
  const { b } = w;
  const s = S();
  b.event(T('07:00'), "18 October. At 2 A.M., in pouring rain, Napoleon's army left its bivouacs for a smaller circle round Leipzig: Poniatowski and Lefol from Connewitz to Lössnig with Augereau behind them, Victor on the right of Probstheida, the Guard between Stötteritz and Probstheida, Macdonald at Zuckelhausen and Holzhausen with Lauriston behind him, Reynier at Paunsdorf, Marmont from Durutte's left to Schönefeld, Souham in reserve, Dombrowski in the Halle suburb, Mortier at Lindenau. About 160,000 French against 295,000 Allies with 1,466 guns.", ['fr-army'], 'documented', s);
  b.event(T('07:00'), 'The Allies advance at 7 A.M. in six columns: Hessen-Homburg on the left by Markkleeberg against Lössnig; Barclay (Kleist, Wittgenstein, the Guards and reserves) by Wachau and Liebertwolkwitz on Probstheida; Bennigsen (the Army of Poland, Bubna, Klenau, Ziethen, Platov) from Fuchshain on Zuckelhausen and Holzhausen; Bernadotte with Langeron across the Parthe; Blücher against the north side of the city; Gyulai against Lindenau. They find Napoleon gone from his position of the 16th.', ['au-res', 'au-i', 'pr-ii', 'ru-witt', 'au-iv', 'ru-sacken', 'au-iii'], 'documented', s);
  b.event(T('07:20'), "Platov, sent at 3 A.M. by Hirschfeld and Althen to make contact with Bernadotte's army, appears among Macdonald's trains at Sommerfeld, Engelsdorf and Mölkau and throws them into confusion.", ['ru-platov'], 'documented', s);
  b.event(T('08:00'), 'The day broke dull and cloudy after a wet night; by 8 A.M. it has cleared and the sun shines brilliantly. Napoleon, back at Stötteritz from Leipzig and Lindenau, where he gave Bertrand his instructions for the march to the Saale.', ['fr-army'], 'documented', s);
  b.event(T('08:30'), "Bubna, delayed by the broken bridge at Beucha, crosses the Parthe only at 8 A.M.; Bennigsen, assembled at Fuchshain since 6, advances on Klein Pösna as soon as he hears Bubna is marching on it.", ['au-poland', 'ru-stroganov', 'ru-dokhturov'], 'documented', s);
  b.event(T('08:50'), "Hessen-Homburg's column has severe fighting at Dölitz, Dösen and Lössnig, all of which, as well as Meusdorf, are taken and retaken. Bianchi's regiments storm Dölitz, held by Poniatowski's Poles.", ['au-res-bianchi', 'fr-viii-26div-grabowski'], 'documented', s);
  b.event(T('09:00'), 'From the tobacco mill near Probstheida, to which he has now moved, Napoleon orders Bertrand to start for Weissenfels to reopen the line of retreat.', ['fr-iv'], 'documented', s);
  b.event(T('09:45'), 'The Poles counter-attack and retake Dölitz (the order of the assaults is estimated).', ['fr-viii-26div-grabowski', 'au-res-bianchi-phhomburg'], 'estimated', s);
  b.event(T('10:00'), "By 10 A.M., meeting no opposition as the French had retired, Bennigsen's columns are up: Ziethen before Zuckelhausen, Hohenlohe before Holzhausen, Doctorow and the advanced guard east of Baalsdorf, Bubna between Engelsdorf and Sommerfeld. There is no sign of Bernadotte: the roar of the guns is heard all round Leipzig except in the gap between Bennigsen's right and Langeron's left.", ['pr-ii-11bde', 'au-iv-hohenlohe', 'ru-dokhturov', 'ru-stroganov', 'au-poland'], 'documented', s);
  b.event(T('10:00'), "Barclay's column is within cannon-shot of Probstheida, before the Monarchenhügel, to which the Tsar and the King of Prussia move from the Galgenberg as their troops advance. It waits for the columns on its left and right; the allied artillery prepares the way for the attack.", ['pr-ii', 'ru-witt'], 'documented', s);
  b.event(T('10:10'), 'Bertrand bursts out of Lindenau and completely defeats Gyulai, driving most of his forces across the upper Elster and part across the Luppe and taking many prisoners at Klein and Gross Zschocher; the line of retreat on Weissenfels is reopened (time estimated).', ['fr-iv', 'au-iii'], 'reconstructed', s);
  b.event(T('10:45'), "Bubna bombards Paunsdorf, held by the Saxon division, for two hours before he ventures an assault at noon. Dölitz is taken again and remains in Austrian hands; the Prince of Hessen-Homburg is wounded and Colloredo takes command of the left column (time estimated). Dösen falls to Colloredo's men.", ['au-poland', 'fr-vii-24div', 'au-res-bianchi-haugwitz', 'au-i'], 'reconstructed', s);
  b.event(T('11:00'), "Blücher will not let Langeron go far towards Taucha: he is to cover Bülow's march at Mockau and Plaussig and force the Parthe only when the Army of the North is engaged. Bülow, marching at 9 A.M. on Taucha, is still far off; the rest of the Army of the North follows slowly.", ['ru-langeron'], 'documented', s);
  b.event(T('11:40'), 'Sacken, attacking with Blücher\'s right at Gohlis, fails to get into the Halle suburb or the Rosenthal in the face of a strenuous resistance by the Poles.', ['ru-sacken', 'fr-27div'], 'documented', s);
  b.event(T('12:00'), 'By noon the left column is in front of the French main position, with Lederer between the rivers before Connewitz; the fight there becomes an artillery duel. The French have so far merely been driven on to their main position: Napoleon still holds Lössnig, Probstheida, Zuckelhausen, Holzhausen, Mölkau, Zweinaundorf, Paunsdorf and Schönefeld.', ['au-ii', 'au-i', 'fr-army'], 'documented', s);
}

/** Every leaf on the map not placed at 07:00 stands where the 17th left it, rested (estimated). */
function restInPlace(w: Leipzig): void {
  const m = w.b.minutes(START);
  for (const id of w.b.trackedIds()) {
    if (w.b.node(id).children?.length) continue;
    const l = w.b.last(id)!;
    if (w.b.minutes(l.t) >= m) continue;
    // (a leaf with keyframes later in the morning but none at 07:00 gets one where it stands then)
    const formation: Formation | undefined = l.formation === 'square' ? 'column' : undefined;
    w.b.kf(id, START, { state: 'holding', formation, morale: Math.min(80, Math.max(55, l.morale + 10)), confidence: ESTIMATED, src: S() });
  }
}

/** Every leaf on the map on the 17th has a keyframe at 07:00 on the 18th (else it would drift across the night into the morning). */
function check07(w: Leipzig): void {
  const m = w.b.minutes(START);
  for (const id of w.b.trackedIds()) {
    if (w.b.node(id).children?.length) continue;
    const ks = w.b.keyframes(id);
    const before = ks.some((k) => w.b.minutes(k.t) < m);
    const at = ks.some((k) => w.b.minutes(k.t) === m);
    if (before && !at) throw new Error(`phase4: ${id} has no keyframe at 07:00 on the 18th`);
  }
}

export function phase4(w: Leipzig): void {
  poses = new Map();
  frenchSouth(w);
  frenchCentre(w);
  frenchNorth(w);
  frenchWest(w);
  alliedOvernight(w);
  // every other leaf on the map stands where the 17th left it
  restInPlace(w);
  check07(w);
  barclay(w);
  leftColumn(w);
  bennigsen(w);
  north(w);
  west(w);
  events(w);
  w.b.holdAll(END);
}
