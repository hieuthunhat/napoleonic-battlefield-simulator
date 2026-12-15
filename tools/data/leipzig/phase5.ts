/**
 * Phase 5, 18 October 12:00-18:00: the afternoon of the 18th. Bubna's two assaults on Paunsdorf and Reynier's
 * counter-stroke; Charpentier and Marchand driven from Holzhausen and Zuckelhausen; Normann's Württemberg cavalry and
 * the Saxon cavalry go over to the Allies near the Heiterer Blick; Bülow comes up by Taucha and storms Paunsdorf with
 * Bogue's rocket troop; the two Saxon infantry brigades and their 12-pounder battery march over to the Allies before
 * Sellerhausen; Barclay's three attacks on Probstheida; Langeron's attacks on Schönefeld, Marmont's withdrawal to
 * Reudnitz and Ricard's and Brayer's counter-attack; Sacken's second failure before the Rosenthal; nightfall.
 * Nansouty's charge and Bennigsen's evening advance on Zweinaundorf and Mölkau are told by events, not drawn.
 *
 * Narrative and times: Petre (1912), pp. 360-369. His times for the afternoon are few: "about 1 P.M." (Holzhausen),
 * "between 1 and 2 P.M." (Langeron's guns open on Schönefeld), "2 P.M." and "2.30 P.M." (Bülow up), "4 P.M." (the
 * Swedes over the Parthe; the cavalry corps ordered to Lindenau), "about 4.30 P.M." (Marmont back to Reudnitz), "a
 * little before 5 P.M." (the Saxons go over) and "after 5 P.M." (Eugen's last attack on Probstheida). Moves between
 * them are 'estimated'; keyframes at places he names are 'reconstructed'.
 *
 * Contact (melee) is drawn where Petre records it: Paunsdorf stormed by Bubna and again by the Prussians; Probstheida
 * entered from the south and to the centre and the attackers driven out by infantry; Eugen driven off by Lauriston's
 * troops; Schönefeld entered to the centre, retaken by the French counter-attack, entered again and retaken by Ricard
 * and Brayer. Which battalions fought in each is not recorded: the ones drawn are estimated.
 *
 * The defections. Side is static in this replay (a unit's side never changes during a battle), so the Saxon and
 * Württemberg units that went over keep side 'fr'. Their tracks march them through the Allied rear to the east edge
 * of the map, where they stand for the rest of the battle; their keyframe notes say "went over to the Allies".
 *
 * The rest of the Army of the North (armyOfTheNorth): Winzingerode's corps follows Bülow over the Parthe by Taucha
 * from about 2.30 P.M. and takes post between Paunsdorf and Langeron, its cavalry in reserve behind Bülow's left (the
 * Cossacks he sent towards Eilenburg and Wurzen are off the map); the Swedes cross the Parthe at Plaussig from
 * 4 P.M. and stand in reserve behind him; about 5.30 P.M. 60 of his guns go into line before Schönefeld in place of
 * Langeron's, the 20 Swedish reserve guns, coming from Plaussig, a quarter of an hour later. Petre gives no times for the march by Taucha and no places: those
 * are estimated (the gun line is 'reconstructed').
 *
 * Not on the map in this phase (events say where they are): the Russian Guard light cavalry, the Allied
 * army artillery reserves and Bülow's reserve artillery (its battery, drawn as one line of guns, is too wide for the
 * march by Taucha; the guns before Paunsdorf are his brigade batteries). Yorck, called up at 1 P.M., and Bertrand, on the road to Weissenfels, stand where the
 * morning left them.
 *
 * Schönefeld, Paunsdorf and Probstheida are drawn at battalion level; the rest by brigade or division.
 */
import { ESTIMATED } from '../lib/builder';
import { bearing, dist, local, type Vec } from '../lib/geo';
import { footprint } from '../lib/layout';
import type { Formation, UnitState } from '../../../src/data/schema';
import { src, type Leipzig, type Pose } from './common';
import { melee, mv, outOfVillage, intoVillage, xgroup } from './phase2';
import { lay, move, state } from './phase4';

const P = (x: number, y: number, facing: number, formation: Pose['formation'], extra: Partial<Pose> = {}): Pose => ({ at: [x, y], facing, formation, ...extra });
/** A clock time on the 18th. */
const T = (hm: string): string => `+2d ${hm}`;
const S = () => src('petre');
export const END = T('18:00');
const WENT_OVER = 'went over to the Allies';

// ---------------------------------------------------------------------------------------------------------
// Schönefeld: Lagrange's division in the village, Friederichs' on its right; Langeron's attacks
// ---------------------------------------------------------------------------------------------------------

/** Places in Schönefeld (west, centre, east) for a battalion among the houses. */
const SCH: Vec[] = [[7975, 4275], [8075, 4240], [8170, 4295]];
const GARR = ['fr-vi-21div-buquet-1-2m', 'fr-vi-21div-buquet-2-2m', 'fr-vi-21div-buquet-3-2m'];
const X = (r: string) => `ru-langeron-x-${r}`;
const VYATKA = X('22div-1bde-vyatka');
const STAROSKOL = X('22div-1bde-staroskol');
const OLDINGERM = X('8div-1bde-oldingerm');
const YELETS = 'ru-langeron-viii-11div-1bde-yelets';
/** The two battalions of Lagrange's that counter-attack (the two at the east end of its line behind the village). */
const M4: string[] = [];

function schoenefeld(w: Leipzig): void {
  const at = (id: string, i: number, f: number) => w.spot(id, SCH[i]!, f, 'garrison', 40);
  const here = (id: string): Vec => [...(w.b.last(id)!.pos as Vec)] as Vec;
  const men = (id: string): [number, number] => {
    const n = w.b.last(id)!.men ?? 500;
    return [n, Math.round(n * 0.87)];
  };
  // Ney draws Marmont back between Schönefeld and Paunsdorf: Lagrange's division comes up from the third line, round
  // the left of Friederichs' (which stays on its right, between the village and Compans), into and behind the village
  mv(w, 'fr-vi-21div-art', T('12:45'), T('12:55'), [8350, 5150], 30, 'battery', { state: 'holding' });
  const lane: Vec[] = [[8480, 5370], [8150, 5250], [8050, 5010], [7720, 4985], [7660, 4720]];
  const j0 = w.convoy('fr-vi-21div-buquet', w.b.minutes(T('13:05')), lane, P(7880, 4480, 350, 'column', { gap: 16 }), 70, { state: 'holding', confidence: ESTIMATED, src: S(), note: "Lagrange's division comes up to Schönefeld (its guns stay in the second line)" });
  w.convoy('fr-vi-21div-jamin', j0, lane, P(7800, 4650, 350, 'column', { gap: 6 }), 70, { state: 'holding', confidence: ESTIMATED, src: S() });
  const line21 = new Map(w.leaves('fr-vi-21div-buquet').map((id) => [id, here(id)]));
  M4.length = 0;
  M4.push(...[...line21.keys()].filter((id) => !GARR.includes(id)).sort((a, b) => line21.get(b)![0] - line21.get(a)![0]).slice(0, 2));
  const slot = new Map<string, Vec>();
  const gx = GARR.map((id) => line21.get(id)!).sort((a, b) => a[0] - b[0]);
  GARR.forEach((id, i) => slot.set(id, gx[i]!));
  GARR.forEach((id, i) => intoVillage(w, id, w.b.minutes(T('13:50')) + i * 2, at(id, i, 340), 340, { state: 'holding', note: i === 0 ? "Lagrange's division holds Schönefeld (which battalions were in the village is not recorded)" : undefined }));

  // Langeron's artillery opens on Schönefeld between 1 and 2 P.M. from the north bank of the Parthe
  move(w, 'ru-langeron-x-art', T('13:00'), T('13:30'), P(7650, 3820, 150, 'battery'), { state: 'engaged', conf: 'reconstructed', note: "Langeron's artillery opens on Schönefeld" });
  move(w, 'ru-langeron-ix-art', T('13:05'), T('13:35'), P(7950, 3560, 165, 'battery'), { state: 'engaged' });
  // Kaptsevich's X Corps crosses the Parthe by Abtnaundorf and forms up north-east of the village
  xgroup(w, 'ru-langeron-x', T('13:25'), [[8250, 3350], [8750, 3350]], P(8800, 3680, 215, 'column', { gap: 30 }), 70, { except: ['ru-langeron-x-art'], note: "Kaptsevich's corps over the Parthe by Abtnaundorf, to attack Schönefeld" });
  const homeR = new Map([VYATKA, STAROSKOL, OLDINGERM].map((id) => [id, here(id)]));

  // first attack, about 2.30 P.M.: the Russians force their way into the village up to its centre
  const [, C0, E0] = SCH as [Vec, Vec, Vec];
  melee(w, VYATKA, GARR[2]!, T('14:30'), T('14:40'), E0, 40, { bOut: true, aInto: at(VYATKA, 2, 220), conf: 'reconstructed', menA: [850, 740], menB: [411, 330], note: "Langeron's Russians force their way into Schönefeld, up to the centre of the village" });
  outOfVillage(w, GARR[2]!, T('14:40'), slot.get(GARR[2]!)!, 350, 'column', { morale: 40 });
  melee(w, STAROSKOL, GARR[1]!, T('14:33'), T('14:43'), C0, 10, { bOut: true, aInto: at(STAROSKOL, 1, 200), conf: 'reconstructed', menA: [751, 650], menB: [436, 350] });
  outOfVillage(w, GARR[1]!, T('14:46'), slot.get(GARR[1]!)!, 350, 'column', { morale: 40 });
  // the French counter-attack drives them back to the outskirts
  melee(w, M4[0]!, VYATKA, T('15:00'), T('15:10'), E0, 200, { bOut: true, aInto: at(M4[0]!, 2, 20), conf: 'reconstructed', menA: men(M4[0]!), menB: [740, 620], note: 'The French counter-attack drives the Russians back to the outskirts' });
  outOfVillage(w, VYATKA, T('15:10'), homeR.get(VYATKA)!, 215, 'column', { morale: 45 });
  melee(w, M4[1]!, STAROSKOL, T('15:02'), T('15:12'), C0, 190, { bOut: true, aInto: at(M4[1]!, 1, 10), conf: 'reconstructed', menA: men(M4[1]!), menB: [650, 540] });
  outOfVillage(w, STAROSKOL, T('15:12'), homeR.get(STAROSKOL)!, 215, 'column', { morale: 45 });

  // St Priest's VIII Corps crosses by Mockau and comes down on the right flank of the village
  xgroup(w, 'ru-langeron-viii', T('14:40'), [[8990, 2480], [9180, 2600], [9300, 2900]], P(9150, 3650, 235, 'column', { gap: 30 }), 70, { note: "St Priest's corps over the Parthe by Mockau, against the right flank of Schönefeld" });
  const homeY = here(YELETS);
  // second attack, about 4 P.M.: St Priest on the flank, Kaptsevich in front; Marmont's guns are silenced
  melee(w, YELETS, M4[0]!, T('16:00'), T('16:10'), E0, 75, { bOut: true, aInto: at(YELETS, 2, 250), conf: 'reconstructed', menA: [526, 450], menB: [410, 340], note: 'St Priest attacks the right flank of the village, Kaptsevich its front; the Russians are in Schönefeld' });
  melee(w, OLDINGERM, M4[1]!, T('16:03'), T('16:12'), C0, 345, { bOut: true, aInto: at(OLDINGERM, 1, 200), conf: 'reconstructed', menA: [723, 620], menB: [410, 330] });
  // Marmont withdraws Lagrange to Reudnitz about 4.30 P.M. (back round the left of Friederichs)
  for (const id of M4) outOfVillage(w, id, T(id === M4[0] ? '16:10' : '16:12'), line21.get(id)!, 350, 'column', { morale: 35 });
  outOfVillage(w, GARR[0]!, T('16:08'), slot.get(GARR[0]!)!, 350, 'column', { morale: 50 });
  mv(w, 'fr-vi-21div-art', T('15:55'), T('16:12'), [8750, 6050], 20, 'battery', { state: 'holding' });
  const back: Vec[] = [...lane].reverse();
  const j1 = w.convoy('fr-vi-21div-jamin', w.b.minutes(T('16:17')), back, P(8250, 6150, 20, 'column', { gap: 20 }), 100, { state: 'holding', confidence: 'reconstructed', src: S(), note: 'Marmont withdraws Lagrange to Reudnitz' });
  w.convoy('fr-vi-21div-buquet', j1, back, P(8300, 5950, 20, 'column', { gap: 20 }), 100, { state: 'holding', confidence: 'reconstructed', src: S() });
  

  // Ney sends Ricard and Brayer to retake the village; Ney and Souham are wounded reconnoitring it. Langeron's
  // artillery ammunition runs out; the French burst into Schönefeld and are masters of it once more
  mv(w, 'fr-iii-8div-art', T('16:36'), T('16:44'), [7350, 5200], 30, 'battery', { state: 'engaged' });
  w.convoy('fr-iii-8div-bony', w.b.minutes(T('16:46')), [[7720, 4985], [7660, 4720]], P(7880, 4480, 350, 'column', { gap: 30 }), 90, { state: 'engaged', confidence: ESTIMATED, src: S(), note: "Brayer's division sent to retake Schönefeld" });
  w.convoy('fr-iii-8div-fournier', w.b.minutes(T('16:50')), [[7720, 4985], [7660, 4720]], P(7800, 4650, 350, 'column', { gap: 20 }), 90, { state: 'engaged', confidence: ESTIMATED, src: S() });
  const line8 = new Map(w.leaves('fr-iii-8div-bony').map((id) => [id, here(id)]));
  const [BE, BC] = [...line8.keys()].sort((a, b) => line8.get(b)![0] - line8.get(a)![0]) as [string, string];
  melee(w, BC, OLDINGERM, T('17:05'), T('17:15'), C0, 185, { bOut: true, aInto: at(BC, 1, 10), conf: 'reconstructed', menA: men(BC), menB: [620, 520], note: 'Brayer and Ricard burst into Schönefeld and are masters of it once more' });
  outOfVillage(w, OLDINGERM, T('17:15'), homeR.get(OLDINGERM)!, 215, 'column', { morale: 40 });
  melee(w, BE, YELETS, T('17:07'), T('17:17'), E0, 160, { bOut: true, aInto: at(BE, 2, 20), conf: 'reconstructed', menA: men(BE), menB: [450, 380] });
  outOfVillage(w, YELETS, T('17:17'), homeY, 235, 'column', { morale: 40 });
  // then Bernadotte puts 60 of Winzingerode's guns and 20 Swedish in place of Langeron's: Brayer is wounded and his
  // men fall back in disorder towards Reudnitz, to a position between Reudnitz and Schönefeld
  outOfVillage(w, BE, T('17:35'), line8.get(BE)!, 350, 'column', { state: 'rallying', morale: 25, note: 'Brayer wounded: his men fall back in disorder, between Reudnitz and Schönefeld' });
  outOfVillage(w, BC, T('17:40'), line8.get(BC)!, 350, 'column', { state: 'rallying', morale: 35 });
  // Langeron in Schönefeld for the night
  intoVillage(w, STAROSKOL, T('17:48'), at(STAROSKOL, 2, 200), 200, { state: 'holding', note: 'Langeron in Schönefeld for the night' });
  intoVillage(w, VYATKA, T('17:56'), at(VYATKA, 1, 200), 200, { state: 'holding' });
}

// ---------------------------------------------------------------------------------------------------------
// Paunsdorf, the Heiterer Blick and the defections; Bülow
// ---------------------------------------------------------------------------------------------------------

const PAUN = ['fr-vii-24div-brause-lecoq', 'fr-vii-24div-brause-steindel', 'fr-vii-24div-ryssel-jager', 'fr-vii-24div-ryssel-niesem'];
const DUR = ['fr-vii-32div-devaux', 'fr-vii-32div-jarry-fr'];
/** The east edge of the map where the river leaves a way off it (between the two arms of the Parthe). */
const EDGE_X = 16880;

function paunsdorf(w: Leipzig): void {
  const pos = (id: string): Vec => w.b.last(id)!.pos as Vec;
  // Bubna's first assault, at noon, fails; his second sends Reynier back on Sellerhausen
  const J5 = 'au-bubna-neipperg-j5';
  const RA = 'au-bubna-weiland-rainer';
  const home = new Map([J5, RA].map((id) => [id, pos(id)]));
  mv(w, J5, T('12:00'), T('12:12'), [11380, 5600], 265, 'column', { state: 'engaged', note: "Bubna's first assault on Paunsdorf fails" });
  mv(w, RA, T('12:00'), T('12:12'), [11400, 5820], 265, 'column', { state: 'engaged' });
  mv(w, J5, T('12:18'), T('12:26'), [11750, 5600], 265, 'column', { state: 'holding', morale: 55 });
  mv(w, RA, T('12:18'), T('12:26'), [11770, 5830], 265, 'column', { state: 'holding', morale: 55 });
  const [L, St] = [PAUN[0]!, PAUN[1]!];
  melee(w, J5, L, T('12:45'), T('12:55'), pos(L), 80, { bOut: true, aInto: w.spot(J5, pos(L), 260, 'garrison', 40), conf: 'reconstructed', menA: [846, 760], menB: [477, 400], note: "Bubna's second assault takes Paunsdorf" });
  melee(w, RA, St, T('12:47'), T('12:57'), pos(St), 100, { bOut: true, aInto: w.spot(RA, pos(St), 280, 'garrison', 40), conf: 'reconstructed', menA: [857, 760], menB: [346, 290] });
  // the Saxons in front of Sellerhausen, to support Paunsdorf
  const brause = P(10050, 5450, 80, 'column', { gap: 25 });
  const ryssel = P(10100, 5950, 80, 'column', { gap: 25 });
  const lb = lay(w, 'fr-vii-24div-brause', brause);
  const lr = lay(w, 'fr-vii-24div-ryssel', ryssel);
  outOfVillage(w, L, T('12:55'), lb.get(L)!.pos, 80, 'column', { morale: 45 });
  outOfVillage(w, St, T('12:57'), lb.get(St)!.pos, 80, 'column', { morale: 45, via: [[10750, 5950], [10450, 5900]] });
  outOfVillage(w, PAUN[2]!, T('12:53'), lr.get(PAUN[2]!)!.pos, 80, 'column', { morale: 50 });
  outOfVillage(w, PAUN[3]!, T('12:54'), lr.get(PAUN[3]!)!.pos, 80, 'column', { morale: 50 });
  move(w, 'fr-iii-axamitowsky', T('12:30'), T('12:50'), P(9700, 5250, 80, 'column', { gap: 25 }));
  move(w, 'fr-vii-24div-brause', T('12:55'), T('13:10'), brause, { except: [L, St], note: 'Reynier\'s Saxons in front of Sellerhausen' });
  move(w, 'fr-vii-24div-ryssel', T('12:55'), T('13:10'), ryssel, { except: [PAUN[2]!, PAUN[3]!] });
  move(w, 'fr-vii-24div-art', T('12:58'), T('13:15'), P(10380, 5720, 80, 'battery'), { state: 'engaged' });
  // Reynier, coming down on Bubna's left, makes him give up Paunsdorf again: Durutte's French in the village
  outOfVillage(w, J5, T('13:15'), home.get(J5)!, 265, 'column', { via: [[11900, 5530]], morale: 50, note: 'Reynier, coming down on Bubna\'s left, makes him give up Paunsdorf again' });
  outOfVillage(w, RA, T('13:16'), home.get(RA)!, 265, 'column', { morale: 50 });
  intoVillage(w, DUR[1]!, T('13:32'), w.spot(DUR[1]!, [10900, 5650], 80, 'garrison', 50), 80, { state: 'holding', note: "Durutte's French hold Paunsdorf" });
  intoVillage(w, DUR[0]!, T('13:48'), w.spot(DUR[0]!, [10700, 5800], 80, 'garrison', 50), 80, { state: 'holding', edge: 20 });
  move(w, 'fr-vii-32div-jarry-wurzb', T('13:15'), T('13:35'), P(10500, 5150, 80, 'column'));
  move(w, 'fr-vii-32div-art', T('13:15'), T('13:40'), P(10450, 4950, 60, 'battery'), { state: 'engaged' });

  // Normann's Württemberg cavalry is sent to Reynier's left, towards the Heiterer Blick (route and time estimated)
  const nor = 'fr-vi-25lcb';
  w.convoy(nor, w.b.minutes(T('12:28')), [[7750, 5500], [8150, 5250], [8050, 5010], [7720, 4985], [7650, 4700], [7800, 4450], [8150, 4400], [8450, 4250], [9000, 4050], [10600, 4150]], P(11550, 4050, 220, 'column', { gap: 45 }), 160, { state: 'holding', confidence: ESTIMATED, src: S(), note: "Normann's Württemberg cavalry on Reynier's left, towards the Heiterer Blick" });
  // Platov, near the Heiterer Blick, gets between it and the French
  move(w, 'ru-platov', T('12:50'), T('13:15'), P(11550, 4850, 250, 'column', { gap: 30 }), { note: "Platov gets between Normann's cavalry and the French" });
  // Normann goes over, then the Saxon cavalry: through the Allied rear to the east edge of the map
  for (const [g, t, y] of [[nor, '13:25', 3480], ['fr-vii-26lcb', '13:45', 3820]] as [string, string, number][]) {
    w.convoy(g, w.b.minutes(T(t)), [[12600, 3650], [14500, 3600], [16300, y]], P(EDGE_X, y, 90, 'column', { gap: 20 }), 160, { state: 'holding', morale: 60, confidence: 'reconstructed', src: S(), note: WENT_OVER });
  }
  move(w, 'ru-platov', T('14:00'), T('14:25'), P(14700, 5200, 260, 'column', { gap: 30 }));

  // Bülow comes up by Taucha (forcing the Parthe there) and forms facing west, from Paunsdorf towards the Parthe
  bulow(w);

  // the Prussians storm Paunsdorf, supported by a tremendous artillery fire and Bogue's rockets
  state(w, ['sw-rockets', 'ru-attbulow-pb'], T('14:50'), 'engaged', 'The Prussian guns and the rockets on Paunsdorf');
  mv(w, 'pr-iii-3bde', T('14:30'), T('14:50'), [11250, 5250], 245, 'column', { state: 'engaged' });
  melee(w, 'pr-iii-3bde', DUR[1]!, T('15:05'), T('15:15'), [11000, 5630], 70, { bOut: true, aBack: [11120, 5560], conf: 'reconstructed', menA: [7168, 6700], menB: [w.b.last(DUR[1]!)!.men ?? 1000, 800], note: "Hessen-Homburg's brigade storms Paunsdorf; Bogue, charging at the head of his escort, is killed" });
  outOfVillage(w, DUR[0]!, T('15:21'), [10250, 4800], 60, 'column', { morale: 40 });
  mv(w, 'fr-vii-32div-jarry-wurzb', T('15:58'), T('16:08'), [10300, 4800], 60, 'column', { state: 'holding' });
  outOfVillage(w, DUR[1]!, T('15:15'), [10300, 5050], 60, 'column', { morale: 45 });
  move(w, 'sw-rockets', T('15:18'), T('15:35'), P(11350, 5150, 250, 'battery'), { state: 'engaged' });
  // from there they are forced, largely by the rockets, to retire on Sellerhausen
  mv(w, DUR[0]!, T('15:40'), T('15:55'), [9650, 5650], 60, 'column', { state: 'holding', morale: 40, note: 'Driven, largely by the rockets, back on Sellerhausen' });
  mv(w, DUR[1]!, T('15:42'), T('15:57'), [10050, 4950], 60, 'column', { state: 'holding', morale: 40 });

  // a little before 5 P.M. the Saxon 12-pounder battery, ordered back, marches off to the enemy; the two Saxon
  // brigades follow it; De France's cavalry cheers them as they pass
  const route: Vec[] = [[10450, 5150], [11050, 4700], [11800, 4350], [12330, 4170], [13300, 3750], [15500, 3650]];
  w.convoy('fr-vii-24div-art', w.b.minutes(T('16:10')), route, P(16450, 3550, 90, 'battery'), 110, { state: 'holding', morale: 60, confidence: 'reconstructed', src: S(), note: `The Saxon 12-pounder battery, ordered back, marches off to the enemy: ${WENT_OVER}` });
  const end = w.convoy('fr-vii-24div-brause', w.b.minutes(T('16:14')), route, P(16550, 3850, 90, 'column', { gap: 20 }), 110, { state: 'holding', morale: 60, confidence: 'reconstructed', src: S(), note: `The Saxon brigades go over: ${WENT_OVER}` });
  w.convoy('fr-vii-24div-ryssel', end, route, P(16250, 3700, 90, 'column', { gap: 20 }), 110, { state: 'holding', morale: 60, confidence: 'reconstructed', src: S(), note: WENT_OVER });
  // Durutte's flight; Sellerhausen stormed (time estimated); Ney sends Durutte to retake it
  move(w, 'pr-iii-5bde', T('16:50'), T('17:15'), P(10050, 5750, 250, 'column'), { state: 'engaged', note: 'Sellerhausen stormed after the Saxons have gone: the captors cannot get beyond it' });
}

/** Bülow's III Corps: over the Parthe at Taucha, up to the line Plaussig - Heiterer Blick by 2.30 P.M. */
function bulow(w: Leipzig): void {
  const entry: Vec = [14800, 5];
  const via: Vec[] = [[14800, 1150], [14500, 2300], [13900, 3000]];
  const order: [string, Pose, string?][] = [
    ['pr-iii-3bde', P(12350, 4950, 245, 'column'), "Bülow's leading troops come up by Taucha: Hessen-Homburg's brigade against Paunsdorf"],
    ['ru-attbulow-pb', P(12700, 5150, 245, 'battery')],
    ['pr-iii-rescav-hb', P(12950, 5450, 245, 'battery')],
    ['sw-rockets', P(12100, 4700, 245, 'battery'), "Bogue's rocket troop, from Bernadotte's bodyguard"],
    ['pr-iii-5bde', P(12200, 3800, 250, 'column'), 'Bülow forms facing west, from Paunsdorf towards the Parthe'],
    ['pr-iii-6bde', P(12050, 3300, 255, 'column')],
    ['pr-iii-rescav-treskow', P(13300, 4950, 250, 'column')],
    ['pr-iii-rescav-sydow', P(13600, 4450, 250, 'column')],
    ['ru-attbulow-cossacks', P(13800, 5350, 250, 'column')],
  ];
  const speed = 80;
  let m = w.b.minutes(T('13:15'));
  let prevHalf = 0;
  const done = new Set<string>();
  for (const [id, pose, note] of order) {
    if (done.has(id)) continue;
    done.add(id);
    const node = w.b.node(id);
    const half = node.arm === 'artillery' ? ((node.guns ?? 6) * 20) / 2 : footprint(node, 'column').depth / 2;
    m += (prevHalf + half + 200) / speed;
    prevHalf = half;
    const p = pose.at;
    w.b.kfAt(id, m - 1, { pos: entry, facing: 180, formation: node.arm === 'artillery' ? 'battery' : 'column', state: 'marching', morale: 80, confidence: ESTIMATED, src: S(), note });
    const back: Vec = [p[0] + Math.sin(((pose.facing + 180) * Math.PI) / 180) * 80, p[1] - Math.cos(((pose.facing + 180) * Math.PI) / 180) * 80];
    w.xmarch(id, m, [...via, back, p], speed, { facing: pose.facing, formation: pose.formation, state: 'holding', confidence: ESTIMATED, src: S() });
  }
}

// ---------------------------------------------------------------------------------------------------------
// The rest of the Army of the North: Winzingerode by Taucha, the Swedes over the Parthe at Plaussig
// ---------------------------------------------------------------------------------------------------------

/** Winzingerode's corps and the Swedes face the French line Schönefeld - Sellerhausen. */
const NORTH_FACING = 205;
/** The lane south of the Parthe by which Winzingerode's column comes west from the Taucha road to its places. */
const LANE_Y = 2850;

interface Entry { id: string; pos: Vec; facing: number; formation: Formation; approach: Vec[]; note?: string; /** extra minutes behind the leaf in front */ delay?: number }

/**
 * Leaves come on at `entry` (the map edge) one behind another from minute `m0`, each by `xmarch` (over the Parthe)
 * along `via` and its own `approach` to its place: as Bülow's corps comes up by Taucha (`bulow`). Returns the minute
 * the last leaves the edge.
 */
function enterOver(w: Leipzig, items: Entry[], entry: Vec, via: Vec[], m0: number, speed: number, gap: number): number {
  let m = m0;
  let prevHalf = 0;
  for (const it of items) {
    const node = w.b.node(it.id);
    const arty = node.arm === 'artillery';
    const half = arty ? ((node.guns ?? 6) * 20) / 2 : footprint(node, 'column').depth / 2;
    m += (prevHalf + half + gap) / speed + (it.delay ?? 0);
    prevHalf = half;
    const go = bearing(entry, via[0]!);
    w.b.kfAt(it.id, m - 1, { pos: entry, facing: arty ? (go + 90) % 360 : go, formation: arty ? 'battery' : 'column', state: 'marching', morale: 80, confidence: ESTIMATED, src: S(), note: it.note });
    w.xmarch(it.id, m, [...via, ...it.approach, it.pos], speed, { facing: it.facing, formation: it.formation, state: 'holding', confidence: ESTIMATED, src: S() });
  }
  return m;
}

/** The point `d` metres behind `p` for a leaf facing `facing`. */
const behind = (p: Vec, facing: number, d: number): Vec => local(p, facing, 0, d);

/** The gun line before Schönefeld at 5.30 P.M. (Petre: 60 of Winzingerode's guns and 20 Swedish), east to west. */
const GUNS = ['sw-resart', 'ru-wintz-24div-art', 'ru-wintz-harpe-art', 'ru-wintz-21div-art'];
const WGUNS = GUNS.slice(1);

/**
 * Petre pp. 361-367: Bernadotte orders Winzingerode to follow Bülow's movement on Taucha (sending cavalry towards
 * Eilenburg and Wurzen, off the map), the Swedes to cross between Langeron and Winzingerode; the rest of the North
 * army approaches slowly by Taucha; not till 4 P.M. do the Swedes cross the Parthe at Plaussig; as the rest of the
 * North army comes up it takes post with its left on Paunsdorf and its right touching Langeron; Bernadotte replaces
 * Langeron's guns before Schönefeld by 60 of Winzingerode's and 20 Swedish. The times of the march by Taucha, the
 * order of march and the places are estimated; the 60 + 20 guns are drawn as the three foot batteries of
 * Winzingerode's divisions (24 + 24 + 12 guns) and the Swedish reserve artillery (20 guns).
 */
function armyOfTheNorth(w: Leipzig): void {
  const F = NORTH_FACING;
  const node = (id: string) => w.b.node(id);
  const leaves = (g: string) => w.leaves(g);
  const wintz = leaves('ru-wintz');
  const inf = wintz.filter((id) => node(id).arm === 'infantry');
  const cav = wintz.filter((id) => node(id).arm !== 'infantry' && !GUNS.includes(id));
  // the infantry in one line, its right towards Langeron, its left towards Paunsdorf
  const infRow = w.row([10550, 3700], F, inf.map((id) => ({ id, formation: 'column' as Formation })), 30);
  // the gun line 670 m in front, and the guns' place 420 m behind it until they go into action
  const gunRow = w.row([10380, 4345], F, GUNS.map((id) => ({ id, formation: 'battery' as Formation })), 40);
  const park = (id: string) => behind(gunRow.get(id)!, F, 420);
  // the cavalry and the horse batteries in reserve, in three lines facing south, behind Bülow's left (Paunsdorf)
  const items = (ids: string[]) => ids.map((id) => ({ id, formation: (node(id).arm === 'artillery' ? 'battery' : 'column') as Formation }));
  const third = Math.ceil(cav.length / 3);
  const cavRows: [Map<string, Vec>, string[]][] = [3510, 3330, 3150].map((y, i) => {
    const ids = cav.slice(i * third, (i + 1) * third);
    return [w.row([13040, y], 180, items(ids), 25), ids];
  });
  // come along the lane to the point behind the place, then forward into it
  const fromLane = (p: Vec, f: number): Vec[] => {
    const b = behind(p, f, 80);
    const dir = behind([0, 0], f, 1);
    const k = (LANE_Y - b[1]) / dir[1];
    return [[b[0] + dir[0] * k, LANE_Y], b];
  };
  const plan: Entry[] = [];
  for (const id of WGUNS) plan.push({ id, pos: park(id), facing: F, formation: 'battery', approach: fromLane(park(id), F), note: id === WGUNS[0] ? "Winzingerode follows Bülow's movement on Taucha, over the Parthe" : undefined });
  for (const id of inf) plan.push({ id, pos: infRow.get(id)!, facing: F, formation: 'column', approach: fromLane(infRow.get(id)!, F), note: id === inf[0] ? 'Winzingerode takes post between Paunsdorf and Langeron' : undefined });
  cavRows.forEach(([r, ids], i) => {
    for (const id of ids) {
      const p = r.get(id)!;
      plan.push({ id, pos: p, facing: 180, formation: node(id).arm === 'artillery' ? 'battery' : 'column', approach: [[p[0], 2950], behind(p, 180, 80)], note: id === ids[0] && i === 0 ? "Winzingerode's cavalry in reserve behind Bülow's left (his Cossacks sent towards Eilenburg and Wurzen are off the map)" : undefined });
    }
  });
  enterOver(w, plan, [14800, 5], [[14800, 1150], [14500, 2300], [13900, 3000]], w.b.minutes(T('14:25')), 90, 200);

  // the Swedes cross the Parthe at Plaussig from 4 P.M.: the infantry in front, the cavalry and guns behind it
  const swInf = ['sw-2div-brandstrom', 'sw-2div-reuterskiold', 'sw-2div-boije', 'sw-1div-schultzenheim', 'sw-1div-lagerbring'];
  const swRear = ['sw-1div-art', 'sw-2div-art', 'sw-1div-cav', 'sw-cavbde', 'ru-attswe-kut6', 'ru-attswe-rebr'];
  const swInfRow = w.row([12750, 2500], F, swInf.map((id) => ({ id, formation: 'column' as Formation })), 40);
  const swRearRow = w.row([12980, 2120], F, items(swRear), 30);
  // (each row filled from its far end, so none passes through a place already taken)
  const fromEntry = (ids: string[], r: Map<string, Vec>) => [...ids].sort((x, y) => dist(r.get(y)!, [12100, 2000]) - dist(r.get(x)!, [12100, 2000]));
  const rgun = gunRow.get('sw-resart')!;
  const swPlan: Entry[] = [
    ...fromEntry(swInf, swInfRow).map((id, i) => ({ id, pos: swInfRow.get(id)!, facing: F, formation: 'column' as Formation, approach: [behind(swInfRow.get(id)!, F, 120)], note: i === 0 ? 'The Swedes cross the Parthe at Plaussig' : undefined })),
    ...fromEntry(swRear, swRearRow).map((id) => ({ id, pos: swRearRow.get(id)!, facing: F, formation: (node(id).arm === 'artillery' ? 'battery' : 'column') as Formation, approach: [behind(swRearRow.get(id)!, F, 100)] })),
    // the reserve artillery last, by the east of Winzingerode's line to the gun line
    { id: 'sw-resart', pos: rgun, facing: F, formation: 'battery', approach: [[11700, 3500], [11600, 4400], behind(rgun, F, 60)], delay: 4 },
  ];
  enterOver(w, swPlan, [11800, 5], [[11800, 1300], [12100, 2000]], w.b.minutes(T('15:50')), 80, 200);

  // about 5.30 P.M. Bernadotte puts 60 of Winzingerode's guns and 20 Swedish in the place of Langeron's
  WGUNS.forEach((id, i) => {
    const p = gunRow.get(id)!;
    move(w, id, T('17:15'), T('17:32'), P(p[0], p[1], F, 'battery'), { state: 'engaged', conf: 'reconstructed', note: i === 0 ? "Bernadotte replaces Langeron's guns by 60 of Winzingerode's and 20 Swedish: the French between Reudnitz and Schönefeld fall back" : undefined });
  });
  w.b.kfAt('sw-resart', Math.max(w.b.minutes(T('17:32')), w.b.minutes(w.b.last('sw-resart')!.t) + 1), { state: 'engaged', confidence: 'reconstructed', src: S(), note: 'The 20 Swedish guns in the line before Schönefeld' });
}

// ---------------------------------------------------------------------------------------------------------
// Probstheida: Barclay's attacks
// ---------------------------------------------------------------------------------------------------------

function probstheida(w: Leipzig): void {
  const pos = (id: string): Vec => w.b.last(id)!.pos as Vec;
  const south = 'fr-ii-5div-estko-1-93';
  const SIL = 'pr-ii-12bde-2sil';
  const RES = 'pr-ii-12bde-11res';
  // the first attack: two Prussian brigades, the 2nd Russian corps in support, get partly into the south of the place
  move(w, 'fr-guard-art', T('13:00'), T('13:30'), P(10450, 10250, 200, 'battery'), { state: 'engaged' });
  const sp = pos(south);
  mv(w, SIL, T('13:36'), T('13:50'), [8300, 11050], 30, 'column', { state: 'engaged', via: [[8300, 11430]] });
  mv(w, SIL, T('13:51'), T('13:59'), [8850, 11000], 20, 'column', { state: 'engaged' });
  melee(w, SIL, south, T('14:10'), T('14:20'), sp, 190, { bOut: true, aInto: w.spot(SIL, sp, 10, 'garrison', 40), conf: 'reconstructed', menA: [1762, 1500], menB: [415, 330], note: 'The first attack on Probstheida: the Prussians get partly into the south of the place' });
  outOfVillage(w, south, T('14:20'), [9150, 9850], 180, 'column', { morale: 40 });
  // ... and are driven out again with awful loss by Victor's reserves
  const V = 'fr-ii-6div-valory-1-11l';
  const homeV = pos(V);
  melee(w, V, SIL, T('14:35'), T('14:45'), sp, 350, { bOut: true, aInto: w.spot(V, sp, 180, 'garrison', 40), conf: 'reconstructed', menA: [551, 470], menB: [1500, 1150], note: "Victor's reserves drive them out with awful loss" });
  outOfVillage(w, SIL, T('14:45'), [9200, 11000], 0, 'column', { state: 'rallying', morale: 30 });
  // on the east, where there is a gap in the wall, the 9th Brigade makes more progress at first, until the fire of a
  // 15-gun battery and the threat of cavalry turn it back (the cavalry is not drawn)
  const WPR = 'pr-ii-9bde-1wpr';
  mv(w, WPR, T('14:05'), T('14:22'), [9520, 10500], 330, 'column', { state: 'engaged', note: 'The 9th Brigade attacks the east side of Probstheida' });
  w.b.kf(WPR, T('14:30'), { formation: 'square', state: 'engaged', confidence: ESTIMATED, src: S(), note: 'Under the fire of a 15-gun battery and threatened by cavalry, it falls back' });
  mv(w, WPR, T('14:38'), T('14:55'), [9300, 11550], 0, 'column', { state: 'rallying', morale: 40 });
  // the second attack reaches the centre of the village; it is driven out in disorder by infantry
  mv(w, RES, T('14:22'), T('14:36'), [8300, 11050], 30, 'column', { state: 'engaged', via: [[8300, 11430]] });
  mv(w, RES, T('14:37'), T('14:45'), [8850, 11000], 20, 'column', { state: 'engaged' });
  melee(w, RES, V, T('15:15'), T('15:25'), sp, 175, { bOut: true, aInto: w.spot(RES, sp, 10, 'garrison', 40), conf: 'reconstructed', menA: [1762, 1550], menB: [432, 340], note: 'The second attack gets into the village again (Petre: to its centre; drawn at its southern houses)' });
  outOfVillage(w, V, T('15:25'), homeV, 180, 'column', { morale: 40 });
  const BR = 'fr-ii-5div-estko-2-93';
  melee(w, BR, RES, T('15:40'), T('15:50'), sp, 300, { bOut: true, aInto: w.spot(BR, sp, 180, 'garrison', 40), conf: 'reconstructed', menA: [w.b.last(BR)!.men ?? 400, 330], menB: [1550, 1250], note: 'Driven from the village again, this time in disorder, by the infantry of the garrison' });
  outOfVillage(w, RES, T('15:50'), [8450, 11600], 0, 'column', { state: 'routed', morale: 20 });
  // Ziethen sends reinforcements from Zuckelhausen
  // after 5 P.M. Lauriston's troops have replaced Victor's; Eugen's last 1,400 men are driven off in disorder
  const E1 = 'ru-witt-ii-3div-1bde-revel';
  const E2 = 'ru-witt-ii-3div-1bde-murom';
  const L1 = 'fr-v-19div-harlet-1-155';
  const L2 = 'fr-v-19div-harlet-3-150';
  mv(w, L1, T('16:20'), T('16:45'), [9230, 9870], 180, 'column', { state: 'holding', note: "Napoleon replaces Victor's exhausted troops by Lauriston's", via: [[9850, 9900]] });
  mv(w, L2, T('16:26'), T('16:51'), [9380, 9900], 180, 'column', { state: 'holding', via: [[9900, 9950]] });
  const sp2: Vec = [sp[0] - 60, sp[1] + 90];
  mv(w, E2, T('16:33'), T('16:50'), [9550, 11300], 340, 'column', { state: 'engaged', via: [[9800, 11800], [9620, 11800]] });
  melee(w, E1, L1, T('17:10'), T('17:18'), sp2, 180, { conf: 'reconstructed', menA: [433, 330], menB: [417, 360], note: 'Eugen of Württemberg, with the 1,400 men he has left, attacks Probstheida from the south; Lauriston\'s troops drive him off in disorder' });
  melee(w, E2, L2, T('17:11'), T('17:19'), [sp2[0] + 150, sp2[1] + 20], 175, { conf: 'reconstructed', menA: [433, 340], menB: [453, 390] });
  for (const id of [E1, E2]) mv(w, id, T('17:20'), T('17:36'), id === E1 ? [9150, 10800] : [9550, 11300], 340, 'column', { state: 'rallying', morale: 20, note: id === E1 ? 'Driven off in disorder' : undefined });
  for (const id of [L1, L2]) w.b.kf(id, T('17:21'), { state: 'holding', morale: 55, confidence: ESTIMATED, src: S(), note: id === L1 ? "Lauriston's battalions hold the south of Probstheida" : undefined });
  void dist;
  void bearing;
}

// ---------------------------------------------------------------------------------------------------------
// Bennigsen against Macdonald and Lauriston; Nansouty's charge
// ---------------------------------------------------------------------------------------------------------

function bennigsen(w: Leipzig): void {
  // about 1 P.M. Charpentier, attacked from the south and east, retreats from Holzhausen in some disorder; Marchand
  // has to give up Zuckelhausen, in good order; Gérard retires; Macdonald falls back towards Zweinaundorf
  move(w, 'au-iv-hohenlohe', T('12:40'), T('13:05'), P(12400, 10300, 300, 'column', { gap: 30 }), { state: 'engaged', note: 'Klenau attacks Holzhausen from the south and east' });
  move(w, 'au-iv-mayer', T('12:40'), T('13:10'), P(13300, 10500, 290, 'column', { gap: 30 }), { state: 'engaged' });
  state(w, ['fr-xi-36div'], T('13:00'), 'rallying', 'Charpentier retreats from Holzhausen in some disorder');
  move(w, 'fr-xi-39div', T('13:10'), T('13:35'), P(10900, 9650, 150, 'column', { gap: 30 }), { note: 'Marchand gives up Zuckelhausen, in good order' });
  state(w, ['fr-xi-35div'], T('13:20'), 'engaged', 'Gérard, behind Holzhausen, has to retire');
  move(w, 'au-iv-hohenlohe', T('13:30'), T('13:55'), P(12350, 10000, 300, 'column', { gap: 30 }), { state: 'holding', note: 'Klenau at Holzhausen, which is on fire' });
  move(w, 'pr-ii-11bde', T('13:20'), T('13:50'), P(11350, 10700, 320, 'column', { gap: 30 }), { note: 'Ziethen at Zuckelhausen' });
  move(w, 'au-iv-res', T('13:50'), T('14:15'), P(11350, 10150, 320, 'battery'), { state: 'engaged', note: 'Austrian guns on the Steinberg, west of Holzhausen, fire on Macdonald' });
  move(w, 'ru-dokhturov-12div', T('13:00'), T('13:40'), P(13000, 9050, 270, 'column', { gap: 30 }), { note: 'Doctorow opposite the line Zweinaundorf - Mölkau' });
  move(w, 'ru-dokhturov-26div', T('13:00'), T('13:45'), P(13450, 9750, 280, 'column', { gap: 30 }));

  // a little before 5 P.M. Nansouty, with the Guard cavalry, issuing from between Stünz and Stötteritz, attacks the gap
  // between Bubna and the rest of Bennigsen's army; the attack never gets beyond the line Paunsdorf - Zweinaundorf
  state(w, ['fr-guard-cav-1div', 'fr-guard-cav-2div'], T('16:45'), 'engaged', "Nansouty's Guard cavalry attacks the gap between Bubna and Bennigsen (the charge, which gets no further than the line Paunsdorf - Zweinaundorf, is not drawn)");
  state(w, ['fr-guard-cav-1div', 'fr-guard-cav-2div'], T('17:30'), 'holding');
}

// ---------------------------------------------------------------------------------------------------------
// The south and the north
// ---------------------------------------------------------------------------------------------------------

function southNorth(w: Leipzig): void {
  // after 2 P.M. the French take the offensive again towards Dölitz and Dösen; Bianchi and Colloredo hold with the
  // utmost difficulty; Lössnig is taken only after repeated failures; Augereau and Poniatowski hold Connewitz
  state(w, ['fr-viii-26div', 'fr-ix-51div', 'fr-ix-52div', 'au-res-bianchi', 'au-i-wimpffen'], T('14:15'), 'engaged', 'After 2 P.M. the French take the offensive again towards Dölitz and Dösen');
  move(w, 'au-i-wimpffen', T('16:00'), T('16:40'), P(7300, 11600, 340, 'column', { gap: 30 }), { state: 'engaged', note: 'Lössnig taken at last, after repeated failures (time estimated)' });
  state(w, ['fr-viii-26div-sierawski'], T('16:10'), 'holding', 'The Poles hold on between Lössnig and Connewitz');
  // Sacken renews his attacks on the Rosenthal and the Pfaffendorf farm, and fails again (times estimated)
  move(w, 'ru-sacken-10div', T('14:30'), T('15:00'), P(4550, 4350, 185, 'column', { gap: 30 }), { state: 'engaged', note: 'Sacken renews his attacks on the Rosenthal and the Pfaffendorf farm' });
  move(w, 'ru-sacken-27div', T('14:35'), T('15:05'), P(5650, 4550, 195, 'column', { gap: 30 }), { state: 'engaged' });
  move(w, 'ru-sacken-10div', T('16:00'), T('16:30'), P(4600, 4050, 180, 'column', { gap: 30 }), { state: 'rallying', note: 'Sacken fails again' });
  move(w, 'ru-sacken-27div', T('16:05'), T('16:35'), P(5650, 4200, 190, 'column', { gap: 30 }), { state: 'rallying' });
  state(w, ['fr-27div', 'fr-iv-38div'], T('14:30'), 'engaged');
  state(w, ['fr-27div', 'fr-iv-38div'], T('16:40'), 'holding');
}

function events(w: Leipzig): void {
  const { b } = w;
  const s = S();
  b.event(T('12:00'), 'Bubna, after bombarding Paunsdorf for two hours, ventures an assault at noon. His first attack fails.', ['au-poland', 'fr-vii-24div'], 'documented', s);
  b.event(T('12:45'), "Bubna's second attack sends Reynier back on Sellerhausen (time estimated).", ['au-bubna-zechmeister', 'fr-vii-24div'], 'reconstructed', s);
  b.event(T('13:00'), "About 1 P.M. Charpentier, attacked from the south and east by very superior forces, retreats from Holzhausen in some disorder; Marchand has to give up Zuckelhausen, in good order. As the Austrians and Russians advance on either side of burning Holzhausen, Sebastiani and Walther's Guard cavalry charge them and are driven off by the allied cavalry. Gérard retires; Macdonald falls back towards Zweinaundorf, under the fire of Austrian guns on the Steinberg. Yorck is called up in support of Sacken.", ['fr-xi', 'au-iv', 'pr-ii-11bde', 'fr-iicav'], 'documented', s);
  b.event(T('13:15'), 'Reynier, coming down on Bubna\'s left, compels him to evacuate Paunsdorf again (time estimated).', ['fr-vii-32div', 'au-bubna-zechmeister'], 'reconstructed', s);
  b.event(T('13:25'), "Platov, near the Heiterer Blick farm, gets between Normann's Württemberg cavalry and the French. Normann goes over to the Allies, saying he cannot fight the French without orders from his king; Von Fabrice's Saxon cavalry soon follows. (In this replay a unit's side never changes: the units that went over keep their French colours and march through the Allied rear to the east edge of the map, where they stand; their notes say they went over to the Allies.)", ['fr-vi-25lcb', 'fr-vii-26lcb', 'ru-platov'], 'reconstructed', s);
  b.event(T('13:30'), "Between 1 and 2 P.M. Langeron's artillery opens on Schönefeld, which Marmont, drawn back by Ney between Schönefeld and Paunsdorf, defends with Lagrange's division and Friederichs' on its right. The village is very strong: the marshes of the Parthe cover it, its few entrances are barricaded, and there are ditches and walls. Part of Langeron's corps is already over the Parthe.", ['fr-vi', 'ru-langeron'], 'documented', s);
  b.event(T('14:00'), "At 2 P.M. the Allies have gained no substantial success: they have driven the French from Dölitz, Dösen, Zuckelhausen, Holzhausen and Baalsdorf, but Napoleon still holds Lössnig, Probstheida, Mölkau, Zweinaundorf, Paunsdorf and Schönefeld. Bennigsen dares not advance further until Bernadotte is up; Bülow, marching since 9 A.M., is nearly up to the line Plaussig - Heiterer Blick, facing west.", ['fr-army', 'pr-iii', 'ru-poland'], 'documented', s);
  b.event(T('14:10'), 'The Tsar insists on an immediate attack on Probstheida, the key of the French position. Two Prussian brigades, supported by the 2nd Russian corps, face an overwhelming rain of projectiles and get partly into the south of the village, whence they are driven again with awful loss by Victor\'s reserves. On the east, where there is a gap in the wall, the Prussians make more progress at first; then, under the fire of a 15-gun battery and charged by cavalry, they fall back (time estimated).', ['pr-ii-12bde', 'pr-ii-9bde', 'ru-witt-ii', 'fr-ii'], 'documented', s);
  b.event(T('14:30'), "Bülow's leading troops are really up at 2.30 P.M. With Bernadotte it is agreed that Bennigsen's right shall not reach beyond Paunsdorf, the Army of the North taking post from there to the Parthe. Langeron's Russians force their way into Schönefeld and up to the centre of the village (time estimated).", ['pr-iii', 'ru-langeron-x'], 'documented', s);
  b.event(T('15:00'), 'The French counter-attack drives the Russians back from the centre of Schönefeld to its outskirts (time estimated).', ['fr-vi-21div', 'ru-langeron-x'], 'reconstructed', s);
  b.event(T('15:05'), "The Prussians advance on Paunsdorf under a tremendous artillery fire and the rockets of Bogue's brigade, which have a demoralising effect on the defenders, and storm the village. Bogue, charging at the head of the squadron of dragoons escorting his rockets, is killed. Driven back, the French are forced again, largely by rocket fire, to retire on Sellerhausen (time estimated).", ['pr-iii-3bde', 'sw-rockets', 'fr-vii-32div'], 'documented', s);
  b.event(T('15:15'), 'Again the Prussians advance on Probstheida, this time right up to the centre of the village; again they are driven out by infantry, this time in disorder, though Ziethen sends reinforcements from Zuckelhausen (time estimated; the reinforcements are not drawn moving, and the fight is drawn at the southern houses).', ['pr-ii-12bde', 'pr-ii-11bde', 'fr-ii'], 'documented', s);
  b.event(T('16:00'), "At 4 P.M. the Swedes cross the Parthe at Plaussig; the rest of the North army, Winzingerode's corps behind Bülow, has been approaching slowly by Taucha, and as it comes up it takes post with its left on Paunsdorf and its right touching Langeron (the order of march and the places are estimated). Napoleon orders the 1st, 3rd and 5th cavalry corps to the heights beyond Lindenau and the artillery park to follow (they go in the evening; on the map they stand till nightfall). At Schönefeld, Durutte's retreat having opened its right flank, St Priest attacks it there while Kaptsevich renews the frontal attack; Marmont's guns are silenced by an overwhelming force.", ['ru-langeron-viii', 'ru-langeron-x', 'fr-icav', 'fr-vcav'], 'documented', s);
  b.event(T('16:15'), 'About 4.30 P.M. Marmont withdraws Lagrange and Friederichs to Reudnitz (Lagrange is drawn falling back towards Reudnitz; Friederichs, already on the line towards Reudnitz, is drawn where he stands).', ['fr-vi-21div', 'fr-vi-22div'], 'documented', s);
  b.event(T('16:20'), "A little before 5 P.M. the two Saxon brigades abandon their French allies. The Saxon officers had decided on it in the morning; the king's answer, brought back at 2 P.M., they held to be ambiguous. When Reynier orders the Saxon 12-pounder battery back, it marches off to the enemy, followed by the two infantry brigades; De France's cavalry, thinking they are going to attack the Prussians, cheers them as they pass. Von Zeschau's authority recalls only 24 officers and 593 men (not drawn separately). With Normann's cavalry the defection probably does not exceed 4,000 men and 20 guns. The Saxons keep their French colours in this replay; they march through the Allied rear to the east edge of the map.", ['fr-vii-24div'], 'documented', s);
  b.event(T('16:45'), "Nansouty, with the French Guard cavalry, issuing from between Stünz and Stötteritz on Napoleon's personal order, attacks the gap between Bubna and the rest of Bennigsen's army. The attack never gets beyond the line Paunsdorf - Zweinaundorf. (Not drawn as a charge: its course and the squadrons in it are not recorded; the Guard cavalry divisions are marked engaged where they stand.)", ['fr-guard-cav'], 'documented', s);
  b.event(T('16:50'), 'After Durutte\'s flight from Paunsdorf Sellerhausen is stormed, but the captors cannot get beyond it; Durutte and Delmas fall back to the fork of the roads to Wurzen and Taucha (time estimated).', ['pr-iii-5bde', 'fr-vii-32div', 'fr-iii-9div'], 'reconstructed', s);
  b.event(T('17:00'), 'Ney sends Ricard and Brayer, his last reserve of about 7,000 men and 40 guns, to retake Schönefeld; Ney and Souham are both wounded reconnoitring it. Langeron\'s artillery ammunition gives out and he has to retire again; the French burst into Schönefeld and are masters of it once more.', ['fr-iii-8div', 'fr-iii-11div', 'ru-langeron'], 'documented', s);
  b.event(T('17:05'), 'Bennigsen, seeing the Army of the North at last up, moves forward: Klenau, after getting into Zweinaundorf and being expelled again, finally takes it; Bubna storms Mölkau; the Russian cavalry fights Sebastiani and Walther north of Zweinaundorf. Klenau then fails before Stötteritz, strongly defended and flanked by guns from Probstheida; a French counter-attack on Zweinaundorf is repulsed before dark. (These evening moves are not drawn: Klenau and Bubna stand where the afternoon left them.)', ['au-iv', 'au-bubna-neipperg', 'fr-v'], 'documented', s);
  b.event(T('17:10'), "After 5 P.M. Eugen of Württemberg, with 1,400 men, all he has left, attacks Probstheida once more from the south; Napoleon has replaced Victor's exhausted troops by Lauriston's, and Eugen's feeble force is driven off in disorder. The monarchs forbid any further attack on Probstheida. Vial has fallen at the head of his brigade; Rochambeau is killed.", ['ru-witt-ii', 'fr-v-19div'], 'documented', s);
  b.event(T('17:35'), "Then the tide turns as Bernadotte replaces Langeron's guns with 60 of Winzingerode's and 20 Swedish guns (drawn as the three foot batteries of Winzingerode's divisions and the Swedish reserve artillery, in line east of Schönefeld; the place is estimated). Brayer is wounded and his men fall back in disorder on Reudnitz with Ricard's, to a position between Reudnitz and Schönefeld. Lössnig has been taken at last; from Connewitz the Allies are repulsed by Augereau and Poniatowski. Sacken, renewing his attacks on the Rosenthal and the Pfaffendorf farm, has failed again.", ['fr-iii-8div', 'fr-iii-11div', 'au-i', 'ru-sacken'], 'documented', s);
  b.event(T('18:00'), 'Night falls on the 18th. The Allies bivouac with Colloredo behind Lössnig, Dölitz and Dösen, Barclay before Probstheida, Bennigsen on the line Zuckelhausen - Zweinaundorf - Mölkau, Bernadotte about Stünz, Sellerhausen and Paunsdorf, Langeron at Schönefeld, Sacken between Gohlis and the Parthe. The French line runs from Connewitz by Probstheida, Stötteritz, Crottendorf and Reudnitz to the Halle suburb. Napoleon, waking at the tobacco mill, dictates the orders for the retreat.', ['fr-army'], 'documented', s);
}

export function phase5(w: Leipzig): void {
  schoenefeld(w);
  paunsdorf(w);
  armyOfTheNorth(w);
  probstheida(w);
  bennigsen(w);
  southNorth(w);
  events(w);
  w.b.holdAll(END);
}

// (types used only in signatures above)
export type { Formation, UnitState };
