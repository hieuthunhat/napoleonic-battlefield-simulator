/**
 * Phase 3, 17 October 13:00-17:00: the lull. Napoleon holds the field another day; the Allies, who had ordered an
 * attack for 2 P.M., put it off to the 18th at a council of war on the heights of Güldengossa. North of the city
 * the morning's fighting (Sacken against Gohlis, Langeron against Eutritzsch, the Russian cavalry driving Fournier
 * and Lorge back into Leipzig) has left no French north of the Parthe; it dies down by 2 P.M. and Blücher too puts
 * off his attack. Reynier's VII Corps, come in from Eilenburg by Taucha, stands at the Heiterer Blick and then
 * sends the Saxons to Paunsdorf and Durutte between it and Schönefeld. Gyulai demonstrates towards Lindenau.
 * Colloredo, Bennigsen and Bernadotte come up beyond the edges of the map (events).
 *
 * Narrative: Petre (1912), pp. 352-358. Petre gives the positions of the 18th (p. 354) and only a few of the
 * 17th; he gives no times for the afternoon beyond "2 P.M." and nightfall. The overnight positions are
 * 'reconstructed' where Petre places a corps (Marmont behind the Parthe, Delmas in the Halle suburb, the Poles in
 * the Rosenthal, Sacken and St Priest in Blücher's first line, Langeron at Eutritzsch, Reynier at the Heiterer
 * Blick) and 'estimated' otherwise: south of the city both armies stand where the night of the 16th found them
 * (Schwarzenberg's orders were to hold on where they were). This phase is at division level (spec §5.4),
 * with battalions only where the jäger skirmish over the Parthe before Gohlis.
 *
 * Not on the map in this phase (events say where they are): Colloredo's I Army Abteilung (behind Magdeborn,
 * south of the map), Bennigsen's Army of Poland with Bubna and Platov (coming up by Naunhof to Fuchshain, east of
 * the map), the Army of the North (north of the map), the Russian Guard light cavalry and the Austrian army
 * reserve artillery.
 */
import { ESTIMATED } from '../lib/builder';
import { bearing, type Vec } from '../lib/geo';
import type { Formation, UnitState } from '../../../src/data/schema';
import { src, type GroupKf, type Leipzig, type Pose } from './common';

const P = (x: number, y: number, facing: number, formation: Pose['formation'], extra: Partial<Pose> = {}): Pose => ({ at: [x, y], facing, formation, ...extra });
/** A clock time on the 17th. */
const T = (hm: string): string => `+1d ${hm}`;
const S = () => src('petre');
const START = T('13:00');

/** Overnight positions (keyframes at 13:00 on the 17th) of the groups Petre moves in the night or the morning. */
function overnight(w: Leipzig): void {
  const s = S();
  const R: GroupKf = { state: 'holding', confidence: 'reconstructed', src: s };
  const E: GroupKf = { state: 'holding', confidence: ESTIMATED, src: s };
  const g = (group: string, pose: Pose, k: GroupKf, extra: GroupKf = {}) => w.gkf(group, START, pose, { ...k, ...extra });

  // --- the French north of the city: Marmont behind the Parthe between Schönefeld and Sellerhausen, Souham's
  // Brayer in reserve towards Volkmarsdorf, Delmas in the Halle suburb, the cavalry driven back into the
  // suburbs, the Poles in the Rosenthal (Petre pp. 354, 356)
  g('fr-vi-22div', P(8350, 4600, 330, 'column', { gap: 30 }), R, { note: 'Marmont has retired across the Parthe in the night' });
  g('fr-vi-20div', P(9150, 5000, 330, 'column', { gap: 30 }), E);
  g('fr-vi-21div', P(8750, 5500, 330, 'column', { gap: 30 }), E);
  g('fr-vi-res', P(9250, 5950, 330, 'battery'), E);
  g('fr-iii-8div', P(7700, 5250, 320, 'column', { gap: 30 }), E, { note: "Brayer's division of Souham's corps in reserve towards Volkmarsdorf" });
  g('fr-iii-res', P(7950, 5650, 320, 'battery'), E);
  g('fr-iii-9div', P(6250, 5650, 330, 'column', { gap: 30 }), R, { note: 'Delmas, charged by the Russian cavalry in the morning, has gone back to the Halle suburb' });
  g('fr-iv-38div', P(6700, 5300, 330, 'column', { gap: 30 }), E, { note: 'The Württembergers relieved at Gohlis by Dombrowski in the morning' });
  g('fr-vi-5lcd', P(6850, 5950, 330, 'column', { gap: 30 }), R, { note: 'Lorge, driven back into Leipzig by the Russian cavalry in the morning' });
  g('fr-iii-6lcd', P(7250, 6300, 330, 'column', { gap: 30 }), R, { note: 'Fournier, driven back into Leipzig by the Russian cavalry in the morning' });
  g('fr-iii-23lcb', P(6600, 6300, 330, 'column', { gap: 30 }), E);
  g('fr-iii-axamitowsky', P(7700, 6550, 330, 'column', { gap: 30 }), E);
  g('fr-vi-25lcb', P(7500, 5900, 330, 'column', { gap: 30 }), E);
  g('fr-iv-29lcb', P(8150, 6400, 330, 'column', { gap: 30 }), E);
  g('fr-27div', P(4600, 4950, 20, 'column', { gap: 30 }), R, { state: 'engaged', note: 'Dombrowski has evacuated Gohlis for the Rosenthal and the Pfaffendorf farm' });
  // Quinette's brigade goes over to Bertrand at Lindenau (Petre p. 354): on the open ground south-west of the
  // village by the Lützen road, clear of the Auwald and the Elster-Luppe floodplain
  g('fr-iv-quinette', P(2150, 6420, 262, 'column', { gap: 30 }), R, { note: "Quinette's dragoons with Bertrand at Lindenau" });

  // --- Reynier's VII Corps, come in from Eilenburg by Taucha in the morning, at the Heiterer Blick facing
  // Schönefeld (Petre p. 356)
  g('fr-vii-13div', P(11300, 3250, 250, 'column', { gap: 40 }), R, { note: "Reynier's VII Corps, come in from Eilenburg by Taucha, at the Heiterer Blick facing Schönefeld" });
  g('fr-vii-24div', P(11450, 3900, 250, 'column', { gap: 40 }), R);
  g('fr-vii-32div', P(11600, 4550, 250, 'column', { gap: 40 }), R);
  g('fr-vii-26lcb', P(12150, 3500, 250, 'column', { gap: 30 }), R, { note: 'The Saxon cavalry at the Heiterer Blick' });
  g('fr-vii-res', P(12100, 4150, 250, 'battery'), E);

  // --- Blücher's first line: Sacken on the right before Gohlis, Langeron at Eutritzsch, St Priest on the left
  // towards Mockau (Petre p. 356); Yorck's corps stays where the night found it, about Möckern
  g('ru-sacken-10div', P(4750, 3950, 165, 'column', { gap: 30 }), R, { except: SACKEN_JAGER, note: 'Sacken, brought into the first line in the night, stands before Gohlis' });
  g('ru-sacken-27div', P(5650, 3950, 165, 'column', { gap: 30 }), R);
  g('ru-sacken-16div', P(5200, 3500, 165, 'column', { gap: 30 }), E);
  g('ru-sacken-art', P(5900, 2500, 165, 'battery'), E);
  g('ru-sacken-cav-vasilchikov', P(4300, 2950, 165, 'column', { gap: 30 }), R, { note: "Vasilchikov's hussars, who drove Fournier and Lorge into Leipzig in the morning" });
  g('ru-sacken-cav-yurkovsky', P(4900, 3000, 165, 'column', { gap: 30 }), E);
  g('ru-sacken-cav-ushakov', P(5450, 3000, 165, 'column', { gap: 30 }), E);
  g('ru-sacken-cav-karpov', P(3950, 3450, 165, 'column', { gap: 25 }), E);
  // the jäger of Achlestyshev's brigade skirmish over the Parthe with the Poles in the Rosenthal
  w.deploy(START, [
    { id: SACKEN_JAGER[0]!, pos: [4950, 4380], facing: 200, formation: 'line', state: 'engaged', confidence: ESTIMATED, note: 'The jäger before Gohlis skirmish over the Parthe with the Poles in the Rosenthal' },
    { id: SACKEN_JAGER[1]!, pos: [5500, 4520], facing: 200, formation: 'line', state: 'engaged', confidence: ESTIMATED },
  ]);
  g('ru-langeron-advgd', P(6300, 3750, 150, 'column', { gap: 30 }), R, { note: 'Langeron, sent against Eutritzsch in the morning' });
  g('ru-langeron-x', P(7000, 3400, 150, 'column', { gap: 30 }), R);
  g('ru-langeron-ix', P(7300, 2700, 150, 'column', { gap: 30 }), E);
  g('ru-langeron-viii', P(8150, 2350, 150, 'column', { gap: 30 }), R, { note: "St Priest's VIII Corps, brought into the first line in the night" });
  g('ru-langeron-cav-dragoons', P(6300, 1700, 150, 'column', { gap: 30 }), E);
  g('ru-langeron-cav-chasseurs', P(6900, 1500, 150, 'column', { gap: 30 }), E);
  g('ru-langeron-cav-cossacks', P(7600, 1300, 150, 'column', { gap: 25 }), E);
  g('ru-langeron-art', P(6400, 900, 150, 'battery'), E);

  // --- Gyulai's main body, withdrawn towards Markranstädt in the night, on the Lützen road at the west edge
  g('au-iii-crenneville-hecht', P(700, 6650, 75, 'column', { gap: 30 }), E);
  g('au-iii-murray-lamezan', P(650, 7350, 75, 'column', { gap: 30 }), E);
  g('au-iii-murray-weigl', P(500, 8050, 75, 'column', { gap: 30 }), E);
  g('au-iii-res', P(250, 7700, 75, 'battery'), E);
  g('au-iii-phhomburg-grimmer', P(550, 8750, 75, 'column', { gap: 30 }), E);
}

const SACKEN_JAGER = ['ru-sacken-10div-achlestyshev-8j', 'ru-sacken-10div-achlestyshev-39j'];

/**
 * Every leaf on the map not placed by `overnight` stands where the night of the 16th found it, rested and
 * re-formed: holding (a garrison stays in the houses), morale partly restored (estimated).
 */
function restInPlace(w: Leipzig): void {
  const m = w.b.minutes(START);
  for (const id of w.b.trackedIds()) {
    if (w.b.node(id).children?.length) continue;
    const l = w.b.last(id)!;
    if (w.b.minutes(l.t) >= m) continue;
    const formation: Formation | undefined = l.formation === 'square' ? 'column' : undefined;
    w.b.kf(id, START, { state: 'holding', formation, morale: Math.min(80, Math.max(50, l.morale + 15)), confidence: ESTIMATED, src: S() });
  }
}

/**
 * A group moves as a body to `pose` between `t0` and `t1` (each leaf straight to its place): it wheels to the way
 * it goes in the first quarter-minute, marches, and turns to its front in the last half-minute.
 */
function tmove(w: Leipzig, group: string, t0: string, t1: string, pose: Pose, k: { state?: UnitState; note?: string; confidence?: 'reconstructed' | 'estimated'; via?: Vec[] } = {}): void {
  const m0 = w.b.minutes(t0);
  const m1 = w.b.minutes(t1);
  const lay = w.layout(group, pose);
  let first = true;
  for (const [id, { pos, formation }] of lay) {
    const l = w.b.last(id, t0)!;
    const from = l.pos as Vec;
    const off: Vec = [pos[0] - pose.at[0], pos[1] - pose.at[1]];
    const via = (k.via ?? []).map((v) => [v[0] + off[0], v[1] + off[1]] as Vec);
    const arty = w.b.node(id).arm === 'artillery';
    const go = bearing(from, via[0] ?? pos);
    const end = bearing(via[via.length - 1] ?? from, pos);
    w.holdUntil(id, m0, 0);
    w.b.kfAt(id, m0 + 0.25, { facing: arty ? (go + 90) % 360 : go, formation: arty ? 'battery' : 'column', state: 'marching', confidence: ESTIMATED, src: S() });
    w.b.kfAt(id, m1 - 0.5, { pos, waypoints: via, facing: arty ? (end + 90) % 360 : end, formation: arty ? 'battery' : 'column', state: 'marching', confidence: ESTIMATED, src: S() });
    w.b.kfAt(id, m1, { facing: pose.facing, formation, state: k.state ?? 'holding', confidence: k.confidence ?? ESTIMATED, src: S(), note: first ? k.note : undefined });
    first = false;
  }
}

/**
 * A group that stands in `pose` (laid out by `tmove` or `gkf`) wheels about `pose.at` to face `facing` between `t0`
 * and `t1` (first stepping forward as a body to `at`, if given, and wheeling there): every leaf swings round the
 * pivot on an arc (a waypoint every 35 degrees or less), so the group keeps its order and spacing as it turns and
 * no leaf crosses another.
 */
function wheel(w: Leipzig, group: string, t0: string, t1: string, pose: Pose, facing: number, note?: string, at: Vec = pose.at): void {
  const m0 = w.b.minutes(t0);
  const m1 = w.b.minutes(t1);
  const turn = ((facing - pose.facing + 540) % 360) - 180;
  const steps = Math.max(1, Math.ceil(Math.abs(turn) / 35));
  const shift = at[0] !== pose.at[0] || at[1] !== pose.at[1] ? w.layout(group, { ...pose, at }) : undefined;
  // the step forward takes a quarter of the time, the wheel the rest
  const mw = shift ? m0 + (m1 - m0) / 4 : m0;
  const mids = Array.from({ length: steps - 1 }, (_, i) => w.layout(group, { ...pose, at, facing: (pose.facing + (turn * (i + 1)) / steps + 360) % 360 }));
  const end = w.layout(group, { ...pose, at, facing });
  let first = true;
  for (const [id, { pos, formation }] of end) {
    w.holdUntil(id, m0, 0);
    w.b.kfAt(id, m0 + 0.25, { formation: w.b.node(id).arm === 'artillery' ? 'battery' : 'column', state: 'forming-up', confidence: ESTIMATED, src: S() });
    if (shift) w.b.kfAt(id, mw, { pos: shift.get(id)!.pos, state: 'forming-up', confidence: ESTIMATED, src: S() });
    w.b.kfAt(id, m1, { pos, waypoints: mids.map((l) => l.get(id)!.pos), facing, formation, state: 'holding', confidence: ESTIMATED, src: S(), note: first ? note : undefined });
    first = false;
  }
}

/** North of the city: the skirmish over the Parthe dies down by 2 P.M.; Langeron forms up, then stands down. */
function north(w: Leipzig): void {
  const s = S();
  // firing in the north has ceased by 2 P.M. (Petre p. 355): the jäger go back to their brigade
  const lay = w.layout('ru-sacken-10div', w.pose('ru-sacken-10div'));
  for (const id of SACKEN_JAGER) {
    w.b.hold(id, T('13:50'), { state: 'engaged', src: s });
    // (round the houses of Gohlis)
    const way = w.route(id, w.b.last(id)!.pos as Vec, lay.get(id)!.pos, 345, 'column');
    w.b.kf(id, T('14:05'), { pos: lay.get(id)!.pos, waypoints: way.slice(1, -1), facing: 165, formation: 'column', state: 'holding', confidence: ESTIMATED, src: s });
  }
  w.ghold('fr-27div', T('14:00'), { state: 'holding', src: s });
  // Blücher thinks of sending Langeron round by the left, then, hearing the main army is not engaged, postpones
  // his attack to the next day (Petre p. 356; times estimated)
  for (const gr of ['ru-langeron-advgd', 'ru-langeron-x', 'ru-langeron-ix', 'ru-langeron-viii']) {
    w.ghold(gr, T('14:15'), { state: 'forming-up', src: s });
    w.ghold(gr, T('15:15'), { state: 'holding', src: s });
  }
}

/**
 * Reynier, not attacked, sends Durutte between Paunsdorf and Schönefeld and the Saxons to Paunsdorf. Petre gives
 * no facing for these posts ('facing Schönefeld' is the earlier post at the Heiterer Blick): they front the Allied
 * threat, Langeron and St Priest about Mockau and Winzingerode at Taucha to the north-east, Bennigsen and Bubna
 * coming up by Fuchshain to the east, as on the 18th (estimated).
 */
function reynier(w: Leipzig): void {
  tmove(w, 'fr-vii-32div', T('15:00'), T('15:45'), P(9950, 4950, 300, 'column', { gap: 40 }), { confidence: 'reconstructed', note: 'Reynier, not attacked, sends Durutte between Paunsdorf and Schönefeld' });
  tmove(w, 'fr-vii-24div', T('15:30'), T('16:10'), P(10950, 5300, 280, 'column', { gap: 40 }), { confidence: 'reconstructed', note: 'The Saxon division to Paunsdorf' });
  // come up from the east, both wheel to front the Allies to the north-east and east (no facing in Petre: estimated)
  wheel(w, 'fr-vii-32div', T('15:50'), T('16:05'), P(9950, 4950, 300, 'column', { gap: 40 }), 40, 'Durutte wheels to front Langeron and Winzingerode to the north-east');
  wheel(w, 'fr-vii-24div', T('16:15'), T('16:35'), P(10950, 5300, 280, 'column', { gap: 40 }), 60, 'The Saxons wheel to front Bennigsen and Bubna, coming up by Fuchshain to the east', [10950, 5150]);
  tmove(w, 'fr-vii-res', T('16:00'), T('16:30'), P(11500, 4500, 50, 'battery'));
}

/** Gyulai, waiting to be relieved by St Priest, demonstrates towards Lindenau until dark (Petre pp. 355-356). */
function gyulai(w: Leipzig): void {
  const s = S();
  tmove(w, 'au-iii-crenneville-hecht', T('15:20'), T('15:45'), P(1450, 6600, 75, 'column', { gap: 30 }), { state: 'engaged', note: 'Gyulai demonstrates towards Lindenau' });
  tmove(w, 'au-iii-murray-lamezan', T('15:25'), T('15:50'), P(1350, 7350, 75, 'column', { gap: 30 }), { state: 'engaged' });
  for (const gr of ['fr-margaron', 'fr-iv-15div', 'fr-iv-12div', 'fr-iv-res']) w.ghold(gr, T('15:45'), { state: 'engaged', src: s });
  for (const gr of ['au-iii-crenneville-hecht', 'au-iii-murray-lamezan', 'fr-margaron', 'fr-iv-15div', 'fr-iv-12div', 'fr-iv-res']) w.ghold(gr, T('16:55'), { state: 'holding', src: s });
}

/** South of the city: the columns form up for the attack ordered for 2 P.M., which is then put off. */
function south(w: Leipzig): void {
  const s = S();
  const groups = ['au-iv', 'ru-witt-i', 'ru-witt-ii', 'ru-witt-pahlen', 'pr-ii', 'au-res', 'au-cuir', 'au-ii'];
  for (const gr of groups) {
    w.ghold(gr, T('13:30'), { state: 'forming-up', src: s });
    w.ghold(gr, T('14:30'), { state: 'holding', src: s });
  }
}

function events(w: Leipzig): void {
  const { b } = w;
  const s = S();
  b.event(T('13:00'), "17 October. Napoleon, though convinced that retreat is inevitable, holds the field another day. In the night Marmont has gone back across the Parthe; Blücher has brought Sacken and St Priest into his first line. In the morning Sacken went against Gohlis and Langeron against Eutritzsch; the Russian cavalry drove Fournier and Lorge back into Leipzig, taking 5 guns and 500 prisoners, and charged Delmas' infantry, which repulsed it and went back to the Halle suburb; the Poles evacuated Gohlis for the Rosenthal and the Pfaffendorf farm. By 10 A.M. there were no French north of the Parthe.", ['fr-vi', 'fr-iii-9div', 'fr-27div', 'ru-sacken', 'ru-langeron'], 'documented', s);
  b.event(T('13:00'), "Reynier's VII Corps, come in from Eilenburg, has beaten off a small attack of Winzingerode's cavalry at Taucha and, after some hours' rest, marched to the Heiterer Blick, where the flight of Arrighi's cavalry made it take post facing Schönefeld.", ['fr-vii'], 'documented', s);
  b.event(T('13:00'), "Colloredo's I Army Abteilung arrived at 10 A.M. behind Magdeborn, by the Leipzig road south of the map, its men dead beat. Yorck's four brigades, reduced by the losses of the 16th, are amalgamated by Blücher into two.", ['pr-i'], 'documented', s);
  b.event(T('13:30'), 'The guns heard north of Leipzig at 10 A.M. were taken for an attack on Blücher, and Schwarzenberg ordered an attack in three columns for 2 P.M.: the right on Liebertwolkwitz and Holzhausen, the centre also on Liebertwolkwitz, the left along the right bank of the Pleisse; Gyulai and Lederer (Meerveldt\'s corps) to attack too. The columns form up.', ['au-iv', 'ru-witt-i', 'ru-witt-ii', 'pr-ii', 'au-res', 'au-ii'], 'reconstructed', s);
  b.event(T('14:00'), 'At 2 P.M. a council of war is held on the heights of Güldengossa. The firing in the north has ceased; Colloredo\'s men are dead beat; Bennigsen is there in person, but his army is still behind. The attack is put off to the next day.', ['au-iv', 'ru-witt-i', 'pr-ii', 'au-res'], 'documented', s);
  b.event(T('14:30'), 'North of the Parthe, whose marshy banks rule out a crossing in the face of the French, Blücher thinks of sending Langeron round by the left while St Priest and Sacken hold the French in front; hearing that the main army is not engaged, he puts off his attack to the next day.', ['ru-langeron', 'ru-sacken'], 'estimated', s);
  b.event(T('15:00'), 'Reynier, not attacked, sends Durutte\'s division between Paunsdorf and Schönefeld and the Saxon division to Paunsdorf, the Saxon cavalry staying at the Heiterer Blick.', ['fr-vii-32div', 'fr-vii-24div', 'fr-vii-26lcb'], 'reconstructed', s);
  b.event(T('15:20'), 'Gyulai, first ordered over to Cröbern and then told to wait until St Priest relieved him, demonstrates towards Lindenau, unable to tell in the wind and rain whether the main army is engaged.', ['au-iii', 'fr-iv'], 'reconstructed', s);
  b.event(T('16:30'), 'Bernadotte, playing for his own hand, still hangs back north of Leipzig, beyond the map: he has promised Blücher only 10,000 cavalry for the 17th, and will join in the battle of the 18th only if Blücher puts the larger part of his army under him. Blücher agrees, but goes himself with Langeron and St Priest.', ['ru-langeron'], 'documented', s);
  b.event(T('17:00'), "Darkness stops all but a little skirmishing. Bennigsen's Army of Poland, with Bubna's light division and Platov's Cossacks, is coming up by Naunhof towards Fuchshain and Seifertshain, east of the map, to attack from there on the 18th. At 7 P.M. Napoleon orders Bertrand to secure the passages of the Saale and the Unstrut, Mortier to replace him at Lindenau; in the evening Guilleminot's division goes to Lindenau. At 2 A.M. on the 18th, in pouring rain, the French leave their bivouacs for a new position on a smaller circle round the city.", ['fr-army', 'fr-iv', 'fr-vii-13div'], 'documented', s);
}

export function phase3(w: Leipzig): void {
  overnight(w);
  restInPlace(w);
  north(w);
  reynier(w);
  gyulai(w);
  south(w);
  events(w);
  w.b.holdAll(T('17:00'));
}
