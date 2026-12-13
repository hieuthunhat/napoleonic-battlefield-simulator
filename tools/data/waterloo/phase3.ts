/**
 * Phase 3, 15:00-18:00: Ney's great cavalry attacks on the Allied right centre, the struggle at Hougoumont and
 * La Haye Sainte, and the arrival of Bülow's IV Corps against the French right.
 *
 * - Hougoumont burns (shortly before 15:00, Siborne); Hepburn's 2/3rd Guards hold the great orchard.
 * - Bachelu's column, moving on Hougoumont, is twice broken by Cleeves' battery and takes post right of Foy.
 * - The Allied infantry between the chaussées forms chequered squares on the interior slope (Siborne).
 * - Three great cavalry attacks: Milhaud's cuirassiers with Lefebvre-Desnouettes' Guard light cavalry
 *   (~16:05 and ~16:40), then Kellermann's corps and Guyot's Guard heavy cavalry with them (~17:10). The
 *   horsemen ride through the gun line, flow round and between the squares and recoil; no square is broken,
 *   so there is no melee with a square. The gunners shelter by the squares and return between attacks.
 *   Allied cavalry counter-charges: melee only for the encounters Siborne describes.
 * - La Haye Sainte: Donzelot's columns attack twice; Baring short of ammunition; the barn set alight.
 * - Mercer's troop repels the Horse Grenadiers twice; Grant's return; Du Plat's squares; the 8th Line KGL cut
 *   up by cuirassiers; the 3rd Hussars KGL; Trip's carabiniers and the Cumberland Hussars leave the fight.
 * - Bülow: the 15th and 16th Brigades debouch from the Wood of Paris at 16:30 (Siborne), Domon's chasseurs
 *   and the Prussian cavalry clash, Lobau's VI Corps forms en potence, the 13th and 14th Brigades arrive and
 *   Bülow's left bears down on Plancenoit.
 *
 * Narrative and times: Siborne (1844), ch. XII-XIII, unless a keyframe says otherwise; Siborne seldom gives
 * clock times inside the cavalry period, so the wave times are reconstructed from his sequence. Every leaf is a
 * brigade or battalion: a brigade leaf in square is drawn by the renderer as a chequer of battalion squares
 * (formation.ts, ruling R30), so the cavalry can be shown flowing between brigades but not between battalions.
 */
import { ESTIMATED, type KfIn } from '../lib/builder';
import type { Vec } from '../lib/geo';
import type { Formation, UnitState } from '../../../src/data/schema';
import { src, type Waterloo } from './common';

// ---------------------------------------------------------------- unit ids
const MAITLAND_2 = 'br-1div-1bde-1gds-2';
const MAITLAND_3 = 'br-1div-1bde-1gds-3';
const SALTOUN = 'br-1div-1bde-ltcoys';
const HEPBURN = 'br-1div-2bde-3gds-2';
const BW_LT = 'bw-1bde';
const BW_LINE = 'bw-2bde';
const HALKETT = 'br-3div-5bde';
const KIELM_MAIN = 'br-3div-1hanbde-main';
const L5 = 'br-3div-2kglbde-5line';
const L5_LTCOY = 'br-3div-2kglbde-5line-ltcoy';
const L8 = 'br-3div-2kglbde-8line';
const BARING = 'br-3div-2kglbde-2lt';
const NASSAU = 'na-bde';
const DUPLAT = 'br-2div-1kglbde';
const HOUSEHOLD = 'br-cav-1bde';
const DORNBERG = 'br-cav-3bde';
const GRANT = 'br-cav-5bde';
const ARENTSCHILDT = 'br-cav-7bde';
const CUMBERLAND = 'br-cav-1hanbde';
const TRIP = 'nl-cavdiv-hvbde';
const BW_CAV = 'bw-cav';
const MERCER = 'al-cav-art-mercer';
const BULL = 'al-cav-art-bull';
const FRONT_GUNS = ['br-1div-art-kuhlmann', 'br-3div-art-lloyd', 'br-3div-art-cleeves', 'br-1div-art-sandham', 'al-cav-art-webbersmith'];

const BACH1 = 'fr-ii-5div-1bde';
const BACH2 = 'fr-ii-5div-2bde';
const DONZ1 = 'fr-i-2div-1bde';
const DONZ2 = 'fr-i-2div-2bde';
const DUBOIS = 'fr-ivcav-13div-1bde';
const TRAVERS = 'fr-ivcav-13div-2bde';
const FARINE = 'fr-ivcav-14div-1bde';
const VIAL = 'fr-ivcav-14div-2bde';
const G_CHASS = 'fr-guard-lcav-chass';
const G_LANC = 'fr-guard-lcav-lanc';
const LHER_DRAG = 'fr-iiicav-11div-1bde';
const LHER_CUIR = 'fr-iiicav-11div-2bde';
const ROUSSEL_CARAB = 'fr-iiicav-12div-1bde';
const ROUSSEL_CUIR = 'fr-iiicav-12div-2bde';
const GUYOT_GREN = 'fr-guard-hcav-gren';
const GUYOT_DRAG = 'fr-guard-hcav-drag';
const DOMON1 = 'fr-3cavdiv-1bde';
const DOMON2 = 'fr-3cavdiv-2bde';
const SUBERVIE1 = 'fr-5cavdiv-1bde';
const SUBERVIE2 = 'fr-5cavdiv-2bde';
const LOBAU = ['fr-vi-19div-1bde', 'fr-vi-19div-2bde', 'fr-vi-20div-1bde', 'fr-vi-20div-2bde'];
const DURUTTE_R = 'fr-i-4div-2bde';

const P15 = 'pr-iv-15bde';
const P16 = 'pr-iv-16bde';
const P13 = 'pr-iv-13bde';
const P14 = 'pr-iv-14bde';
const P_CAV1 = 'pr-iv-cav-sydow';
const P_CAV2 = 'pr-iv-cav-schwerin';
const P_CAV3 = 'pr-iv-cav-watzdorff';
const P_HORSE = 'pr-iv-art-horse';
const P_6PDR = 'pr-iv-art-6pdr';
const P_12PDR = 'pr-iv-art-12pdr';

// ---------------------------------------------------------------- the squares and the lanes between them
/**
 * Chequered squares on the interior slope behind the gun line (Kuhlmann, Lloyd, Cleeves). West to east: the
 * Brunswick light and line brigades in the front row with Mercer's troop between them (from ~17:10), Maitland's
 * two battalions behind them, then Halkett, Kielmansegge and Ompteda's 5th and 8th Line by the chaussée. Two
 * lanes stay open through the line: W, past the west flank of the Brunswickers towards the Nivelles road, and
 * C2, entered east of Kuhlmann's guns and running up between the Brunswick line brigade and Lloyd's guns into
 * the interval between Maitland and Halkett. A third approach (C3) leads through the interval between Lloyd's
 * and Cleeves' guns onto the front faces of Halkett's and Kielmansegge's squares. Allied cavalry waits behind
 * the squares and counter-charges down W and C2; the C2 melees are fought out on the crest, clear of the squares.
 */
const SQ: Record<string, Vec> = {
  [MAITLAND_2]: [1560, 1830],
  [MAITLAND_3]: [1690, 1840],
  [BW_LINE]: [1755, 2010],
  [BW_LT]: [1465, 2000],
  [HALKETT]: [1990, 1760],
  [KIELM_MAIN]: [2235, 1680],
  [L5]: [2385, 1690],
  [L8]: [2390, 1770],
};
/** Lane waypoints, south (exterior slope) to north (deepest point a horseman reaches). */
const LANE = {
  W: [[1640, 2440], [1320, 2420], [1320, 2200], [1330, 2120], [1330, 2080]] as Vec[],
  C2: [[1877, 2300], [1877, 2080], [1865, 1990], [1860, 1880]] as Vec[],
  C3: [[2117, 2300], [2117, 2040], [2117, 1990], [2117, 1950]] as Vec[],
};
/** Where each lane's riders form up before an attack (south of the lane's entry). */
const HOME = { W: [1700, 2480] as Vec, C2: [1877, 2420] as Vec, C3: [2117, 2420] as Vec };
/** C2 melees: the French are caught at the lane's top and driven back onto the crest, where the fight is. */
const C2_MELEE: Vec = [1865, 2000];
const C2_ALLY: Vec = [1865, 1940];
/** where the Allied counter-chargers come down C2 from (between Maitland and Halkett) */
const C2_APPROACH: Vec = [1860, 1760];
/** second-line homes (south of the lane homes) and the points on the outer slope where a supporting line halts */
const CHASS_HOME: Vec = [1877, 2525];
const LHER_DRAG_HOME: Vec = [1975, 2620];
const GUYOT_DRAG_HOME: Vec = [2117, 2530];
const SUPPORT_STOP = { C2: [1877, 2340] as Vec, C2E: [1970, 2330] as Vec, C3: [2117, 2340] as Vec };
/** the Allied light horse west of the squares */
const BW_CAV_HOME: Vec = [1340, 1680];
/** Grant's post behind the Brunswick light brigade after his return from the right */
const GRANT_POST: Vec = [1290, 1840];

export function phase3(w: Waterloo): void {
  const { b } = w;
  const sib = src('siborne');
  const sa = src('sibAdkin');
  const sh = src('sibHof');
  const REC = 'reconstructed' as const;
  const DOC = 'documented' as const;

  /** a keyframe with position and facing (reconstructed, Siborne unless given) */
  const go = (id: string, t: string, pos: Vec, facing: number, k: KfIn = {}) =>
    b.kf(id, t, { pos, facing, confidence: REC, src: sib, ...k });
  /** change state/formation in place */
  const set = (id: string, t: string, state: UnitState, k: KfIn = {}) => b.kf(id, t, { state, confidence: REC, src: sib, ...k });
  const melee = (id: string, t: string, pos: Vec, foes: string[], k: KfIn = {}) =>
    b.kf(id, t, { pos, meleeWith: foes, confidence: REC, src: sib, ...k });
  /** hold until `t` unless a keyframe already stands at `t` (phase 2 ends with holdAll('15:00')) */
  const hold = (id: string, t: string, k: KfIn = {}) => {
    const l = b.last(id, t);
    if (l && b.minutes(l.t) === b.minutes(t)) return;
    b.hold(id, t, k);
  };
  const form = (id: string, t: string, formation: Formation, k: KfIn = {}) => b.kf(id, t, { formation, confidence: REC, src: sib, ...k });

  hougoumont();
  bachelu();
  squares();
  laHayeSainte();
  cavalryAttacks();
  prussians();
  events();
  b.holdAll('18:00');

  // ================================================================ Hougoumont
  function hougoumont(): void {
    // Hepburn's 2/3rd Guards relieve Saltoun in the great orchard (Siborne: ~14:00 to the hollow way, ~14:30
    // into the orchard; carried here from 15:00 because phase 2 left the battalion on the ridge)
    hold(HEPBURN, '15:00', { src: sib });
    hold(HEPBURN, '15:02', { src: sib });
    go(HEPBURN, '15:09', w.g.at('hg-hollow-way'), 165, { state: 'marching', formation: 'column', waypoints: [[1360, 2230], [1360, 2350]], note: 'Byng sends Hepburn down with the rest of the 3rd Guards to the hollow way behind the great orchard' });
    go(HEPBURN, '15:14', [1590, 2690], 165, { formation: 'line', state: 'engaged', men: 940, note: 'A sudden rush from the hollow way: the French skirmishers are driven out and the Guards line the front hedge of the orchard' });
    hold(SALTOUN, '15:10', { src: sib });
    go(SALTOUN, '15:12', [1640, 2650], 20, { state: 'marching', formation: 'column', confidence: ESTIMATED, note: 'Saltoun, with scarcely a man of his own left, hands over the orchard to Hepburn and rejoins Maitland' });
    go(SALTOUN, '15:30', [1560, 1900], 190, { state: 'holding', men: 120, waypoints: [[1690, 2380], [1600, 2150]] });
    // the skirmishers turn the orchard during the first cavalry attack; Hepburn falls back and retakes it
    hold(HEPBURN, '16:06', { src: sib });
    go(HEPBURN, '16:10', w.g.at('hg-hollow-way'), 165, { state: 'engaged', men: 880, note: 'Outflanked along the east hedge by French skirmishers while the cavalry attacks: back into the hollow way' });
    go(HEPBURN, '16:26', [1590, 2690], 165, { men: 860, note: 'As the cavalry withdraws, Hepburn drives the skirmishers out and lines the front hedge again' });
    hold(HEPBURN, '17:40', { src: sib });
    go(HEPBURN, '17:44', w.g.at('hg-hollow-way'), 165, { men: 780, note: 'Awfully reduced, driven back into the hollow way behind the orchards' });
    set(HEPBURN, '18:00', 'engaged', { men: 720, confidence: ESTIMATED });
    // the French skirmishers in and about the great orchard
    const F = (n: string) => `fr-ii-9div-1bde-${n}`;
    hold(F('92-1'), '16:05', { src: sib });
    go(F('92-1'), '16:10', [1690, 2640], 300, { men: 370, note: "Foy's skirmishers creep along the east hedge of the great orchard" });
    go(F('92-1'), '16:26', [1790, 2720], 300, { men: 355 });
    hold(F('92-1'), '17:24', { src: sib });
    go(F('92-1'), '17:30', [1690, 2640], 300, { men: 340, note: 'A strong body of skirmishers pushes through the great orchard and along its eastern boundary' });
    set(F('92-1'), '18:00', 'engaged', { men: 330, confidence: ESTIMATED });
    // the garrison and the attackers: steady losses (estimated)
    const steady: [string, number][] = [
      ['br-1div-2bde-coldstream-2', 860], ['br-1div-2bde-ltcoys', 165], ['nl-2div-2bde-nassau2-1', 730], ['br-3div-1hanbde-hougoumont', 220],
      ['fr-ii-6div-1bde-1leg-2', 220], ['fr-ii-6div-1bde-1leg-3', 230], ['fr-ii-6div-1bde-3lig-1', 450], ['fr-ii-6div-2bde-1lig-1', 500], ['fr-ii-6div-2bde-1lig-2', 500], ['fr-ii-6div-2bde-1lig-3', 500],
      [F('92-2'), 360],
    ];
    for (const [id, men] of steady) b.kf(id, '17:30', { men, confidence: ESTIMATED, src: sib });
  }

  // ================================================================ Bachelu's flank march (Siborne: soon after d'Erlon's repulse)
  function bachelu(): void {
    hold(BACH1, '15:02', { src: sib });
    go(BACH1, '15:04', [2420, 2420], 260, { state: 'marching', note: "Bachelu's column, fallen back after d'Erlon's failure, advances again and wheels towards Hougoumont (Siborne places this soon after 14:30; shown from 15:00)" });
    go(BACH1, '15:12', [1960, 2560], 255, { state: 'engaged', waypoints: [[2160, 2390]] });
    go(BACH1, '15:13', [1960, 2560], 255, { state: 'wavering', men: 2280, morale: 30, confidence: DOC, note: "Three rounds from each of Cleeves' guns, laid in advance on this point: the column is dispersed" });
    go(BACH1, '15:15', [2080, 2640], 80, { state: 'routed', men: 2250 });
    go(BACH1, '15:19', [2140, 2660], 280, { state: 'rallying' });
    go(BACH1, '15:23', [2120, 2650], 260, { state: 'marching', formation: 'column', morale: 40 });
    go(BACH1, '15:27', [1980, 2600], 255, { state: 'engaged' });
    go(BACH1, '15:28', [1980, 2600], 255, { state: 'wavering', men: 2150, morale: 25, note: 'A second attempt meets the same fire: the flank march is given up' });
    go(BACH1, '15:31', [2080, 2700], 160, { state: 'rallying', men: 2130 });
    go(BACH1, '15:45', [2010, 3150], 345, { state: 'holding', morale: 45, waypoints: [[2060, 2900]], note: 'Bachelu takes post on the right of Foy, leaving a wide interval to the chaussée' });
    hold(BACH2, '15:20', { src: sib });
    go(BACH2, '15:22', [2420, 2560], 200, { state: 'marching' });
    go(BACH2, '15:45', [2010, 3260], 345, { state: 'holding', waypoints: [[2420, 2800]] });
  }

  // ================================================================ the Allied right centre forms squares
  function squares(): void {
    // the Kielmansegge brigade's main body is given its own track from here (the Hougoumont detachment has one)
    b.detach(KIELM_MAIN, '15:00');
    // Kruse's Nassauers go back to the second line behind the Guards (estimated), clearing the ground for Halkett
    hold(NASSAU, '15:02', { src: sib });
    go(NASSAU, '15:18', [1330, 1490], 185, { state: 'holding', confidence: ESTIMATED, waypoints: [[1800, 1640]], note: "Kruse's Nassauers in the second line (position estimated)" });
    // Bull's howitzers go back to refit (Siborne)
    hold(BULL, '15:08', { src: sib });
    go(BULL, '15:24', [1100, 1550], 15, { state: 'marching', waypoints: [[1440, 2180], [1380, 2120], [1400, 1880], [1450, 1600]], note: 'Withdrawn to repair casualties and complete ammunition' });
    go(BULL, '15:26', [1100, 1550], 190, { state: 'holding', confidence: ESTIMATED });
    // the cavalry clears the ground for the infantry and takes post behind it (estimated)
    hold(BW_CAV, '15:02', { src: sib });
    go(BW_CAV, '15:12', BW_CAV_HOME, 185, { state: 'holding', confidence: ESTIMATED });
    // Maitland's battalions draw back behind the crest out of the cannonade, making room for the Brunswickers
    for (const id of [MAITLAND_2, MAITLAND_3]) {
      hold(id, '15:12', { src: sib });
      go(id, '15:22', SQ[id]!, 190, { confidence: ESTIMATED, note: id === MAITLAND_2 ? "Maitland's battalions withdraw a little behind the crest (estimated); the Brunswickers are brought up on their right front" : undefined });
    }
    // Kuhlmann's guns stand forward of the Brunswick line brigade (estimated)
    hold('br-1div-art-kuhlmann', '15:30', { src: sib });
    go('br-1div-art-kuhlmann', '15:36', [1755, 2125], 195, { confidence: ESTIMATED });
    hold(CUMBERLAND, '15:20', { src: sib });
    go(CUMBERLAND, '15:30', [1600, 1300], 185, { state: 'holding', confidence: ESTIMATED });
    hold(DORNBERG, '15:09', { src: sib });
    go(DORNBERG, '15:18', [1845, 1430], 185, { state: 'holding', confidence: ESTIMATED, waypoints: [[1790, 1780], [1800, 1560]] });
    hold(ARENTSCHILDT, '15:20', { src: sib });
    go(ARENTSCHILDT, '15:35', [2080, 1400], 185, { state: 'holding', confidence: ESTIMATED });
    // Grant goes to watch Piré's lancers on the extreme right (~15:50) and returns at the crisis (~17:10)
    hold(GRANT, '15:02', { src: sib });
    go(GRANT, '15:12', [1262, 1790], 180, { confidence: ESTIMATED });
    hold(GRANT, '15:48', { src: sib });
    go(GRANT, '15:52', [1262, 1700], 180, { state: 'marching' });
    go(GRANT, '16:08', [700, 2050], 230, { state: 'holding', waypoints: [[1000, 1700]], note: 'Grant takes the 13th LD and 15th Hussars to watch the lancers threatening the extreme right (the 7th Hussars, in the same OOB leaf, go with them here)' });
    go(GRANT, '17:02', [700, 2050], 50, { state: 'marching', confidence: ESTIMATED });
    go(GRANT, '17:13', GRANT_POST, 165, { state: 'holding', waypoints: [[1000, 1700], [1270, 1720]], note: 'Grant returns from the extreme right at the critical moment' });
    // the Brunswickers come up into the front line by the ground west of the Brunswick guns
    hold(BW_LT, '15:18', { src: sib });
    go(BW_LT, '15:45', SQ[BW_LT]!, 185, { state: 'holding', waypoints: [[1510, 1150], [1510, 1300]], confidence: ESTIMATED, note: "The Brunswickers are brought up into the front line on the right of Maitland's Guards" });
    hold(BW_LINE, '15:24', { src: sib });
    go(BW_LINE, '15:52', SQ[BW_LINE]!, 185, { state: 'holding', waypoints: [[1640, 1080], [1510, 1150], [1510, 1400], [1780, 1720]], confidence: ESTIMATED });
    for (const id of [HALKETT, KIELM_MAIN]) {
      hold(id, '15:38', { src: sib });
      go(id, '15:50', SQ[id]!, 190, { state: 'holding', confidence: ESTIMATED });
    }
    // Ompteda's battalions close up by the chaussée (estimated)
    hold(L5_LTCOY, '15:10', { src: sib });
    go(L5_LTCOY, '15:18', [2440, 1810], 185, { confidence: ESTIMATED, waypoints: [[2380, 1660]] });
    hold('br-3div-2kglbde-1lt', '15:16', { src: sib });
    go('br-3div-2kglbde-1lt', '15:24', [2440, 1600], 185, { confidence: ESTIMATED });
    hold(L8, '15:24', { src: sib });
    go(L8, '15:34', SQ[L8]!, 185, { confidence: ESTIMATED, waypoints: [[2400, 1690]] });
    hold(L5, '15:34', { src: sib });
    go(L5, '15:40', SQ[L5]!, 185, { confidence: ESTIMATED });
    // formed in squares as the cavalry gathers; they stay in square until the attacks are spent
    for (const id of Object.keys(SQ)) {
      hold(id, '15:57', { src: sib });
      form(id, '15:58', 'square', { state: 'holding', note: id === HALKETT ? 'Squares en échiquier along the interior slope, at the "prepare": front ranks kneeling' : undefined });
    }
    // cannonade losses in the squares (estimated)
    const loss: [string, number, number][] = [
      [MAITLAND_2, 650, 600], [MAITLAND_3, 720, 660], [BW_LINE, 1600, 1450], [BW_LT, 2300, 2150], [HALKETT, 2100, 1900],
      [KIELM_MAIN, 2520, 2380], [L5, 380, 370], [L8, 500, 0],
    ];
    for (const [id, m1, m2] of loss) {
      b.kf(id, '16:30', { men: m1, confidence: ESTIMATED, src: sib });
      if (m2) b.kf(id, '17:30', { men: m2, confidence: ESTIMATED, src: sib });
    }
  }

  // ================================================================ La Haye Sainte
  function laHayeSainte(): void {
    // first attack (Siborne: two columns of Donzelot's division, while the first cavalry attack goes in)
    hold(DONZ2, '15:45', { src: sib });
    go(DONZ2, '15:47', [3067, 2449], 330, { state: 'marching', note: "Two columns of Donzelot's division descend on La Haye Sainte" });
    go(DONZ2, '16:02', [2445, 2010], 15, { state: 'engaged', men: 1560, waypoints: [[3040, 2300], [2560, 2240], [2470, 2120]], note: 'Up to the walls: they seize the rifles through the loopholes; the fight is at the open western door of the barn' });
    b.kf(DONZ2, '16:30', { men: 1450, confidence: ESTIMATED, src: sib });
    go(DONZ2, '16:34', [2445, 2010], 190, { state: 'marching', confidence: ESTIMATED });
    go(DONZ2, '16:48', [3180, 2470], 350, { state: 'holding', waypoints: [[2470, 2120], [2560, 2240], [3040, 2300], [3040, 2420]], note: 'Wearied by the defence, the attackers draw off' });
    hold(BARING, '15:58', { src: sib });
    set(BARING, '16:02', 'engaged', { men: 355, note: 'Two companies of the 1st Light hold the garden; the rest in the buildings (orchard abandoned)' });
    b.kf(BARING, '16:45', { men: 340, confidence: REC, src: sib, note: 'Ammunition down to less than half: Baring asks for a supply, which is promised' });
    // second attack, with the barn set alight
    hold(DONZ1, '17:05', { src: sib });
    go(DONZ1, '17:07', [3088, 2569], 340, { state: 'marching' });
    go(DONZ1, '17:22', [2445, 2010], 15, { state: 'engaged', men: 1650, waypoints: [[3040, 2450], [3040, 2300], [2560, 2240], [2470, 2120]], note: 'Renewed assault at the barn; part of the force goes higher up the slope, as if to cut the farm off' });
    set(DONZ1, '17:50', 'wavering', { men: 1550, morale: 35, note: 'Checked by the charge of the 8th Line KGL above the farm' });
    go(DONZ1, '17:54', [2445, 2010], 190, { state: 'rallying' });
    go(DONZ1, '18:00', [2480, 2140], 190, { state: 'holding', men: 1530, confidence: ESTIMATED, waypoints: [[2470, 2120]] });
    set(BARING, '17:22', 'engaged', { men: 320, note: "A second officer sent for ammunition; none comes. The French fire the barn: Baring and his officers put it out with the Nassauers' camp kettles" });
    b.kf(BARING, '18:00', { men: 300, confidence: ESTIMATED, src: sib });
    // the light company of the 5th Line goes in (Siborne); held by the garden
    hold(L5_LTCOY, '17:16', { src: sib });
    go(L5_LTCOY, '17:20', [2505, 1893], 180, { state: 'engaged', formation: 'garrison', note: 'The light company of the 5th Line KGL sent to Baring; posted in the garden' });
  }

  // ================================================================ the cavalry attacks
  function cavalryAttacks(): void {
    const gunners = (t: string, state: UnitState, note?: string) => {
      for (const id of FRONT_GUNS) {
        hold(id, offset(t, -1), { src: sib });
        set(id, t, state, { note: id === FRONT_GUNS[0] ? note : undefined });
      }
    };
    /** rear spots in the hollow where spent squadrons re-form (estimated) */
    const R3: Vec = [2200, 2720];
    const R4: Vec = [2330, 2720];
    /** the Brunswick and KGL light horse meet the lancers at the top of W, and rally above it */
    const W_ALLY: Vec = [1330, 2000];
    const W_RALLY: Vec = [1330, 1900];
    // --- Milhaud and Lefebvre-Desnouettes form in the hollow west of La Haye Sainte (Dubois and Travers, mauled
    // at 14:00, are already there)
    const gather: [string, string, Vec, Vec[]][] = [
      [FARINE, '15:35', HOME.C2, [[3500, 2680], [2400, 2680], [2150, 2650], [1990, 2440]]],
      [VIAL, '15:38', HOME.C3, [[3500, 2680], [2400, 2680], [2150, 2650], [2117, 2560]]],
      [G_LANC, '15:38', HOME.W, [[3400, 3040], [2900, 2950], [2400, 2920], [2200, 2800], [1910, 2665], [1800, 2600], [1760, 2560]]],
    ];
    for (const [id, t, pos, via] of gather) {
      hold(id, offset(t, -1), { src: sib });
      b.kf(id, t, { formation: 'column', state: 'marching', confidence: ESTIMATED, src: sib });
      go(id, '15:57', pos, 0, { state: 'holding', confidence: ESTIMATED, waypoints: via, note: id === FARINE ? "Ney forms Milhaud's corps of cuirassiers in the hollow west of La Haye Sainte, Lefebvre-Desnouettes' Guard light cavalry following" : undefined });
    }
    // the Guard chasseurs follow the lancers' road and form behind Farine, as the second line on C2
    hold(G_CHASS, '15:29', { src: sib });
    b.kf(G_CHASS, '15:30', { formation: 'column', state: 'marching', confidence: ESTIMATED, src: sib });
    go(G_CHASS, '15:52', CHASS_HOME, 0, { state: 'holding', confidence: ESTIMATED, waypoints: [[3400, 2840], [2900, 2880], [2400, 2900], [2150, 2760], [1950, 2640]] });

    // --- first attack (~16:05): Farine up C2, Vial to the guns in C3, the lancers up W
    gunners('16:07', 'holding', 'The gunners fire a last round at close range and run to the squares');
    lane(FARINE, 'C2', '16:04', '16:12', 830);
    lane(VIAL, 'C3', '16:04', '16:11', 860);
    lane(G_LANC, 'W', '16:03', '16:13', 860);
    // the Guard chasseurs follow Farine up C2 as a second line, halt on the outer slope and go about with him
    support(G_CHASS, SUPPORT_STOP.C2, '16:06', '16:10', '16:11', '16:13', '16:17', 1180, "The Guard chasseurs follow as a second line, halt below the crest under the fire of the guns and go about");
    // the Allied counter-charge (Siborne): the 23rd LD on a column of cuirassiers; the Brunswick and KGL light horse
    go(DORNBERG, '16:08', [1845, 1430], 180, { state: 'marching', formation: 'column' });
    go(FARINE, '16:13', C2_MELEE, 0, { state: 'wavering', note: 'Fired into from the squares, the cuirassiers fall back on the crest in disorder' });
    go(DORNBERG, '16:13', [1860, 1760], 180);
    melee(DORNBERG, '16:14', C2_ALLY, [FARINE], { confidence: DOC, note: "The 23rd Light Dragoons charge a column of cuirassiers among the squares and drive it back over the crest (Trip's carabiniers, also named by Siborne, are not shown: no lane for them in this layout)" });
    melee(FARINE, '16:14', C2_MELEE, [DORNBERG], { note: "Siborne does not name the cuirassier brigade the 23rd LD charged: Farine's here is a reconstruction" });
    go(BW_CAV, '16:09', BW_CAV_HOME, 180, { state: 'marching' });
    melee(BW_CAV, '16:14', W_ALLY, [G_LANC], { note: 'Lancers charged by the Brunswick Hussars and Uhlans and the KGL light dragoons (pairing reconstructed)' });
    melee(G_LANC, '16:14', LANE.W[4]!, [BW_CAV]);
    go(VIAL, '16:13', LANE.C3[3]!, 0, { state: 'wavering', men: 840, note: 'Fire from the faces of the squares: the squadrons open out and go about' });
    melee(FARINE, '16:17', C2_MELEE, [DORNBERG], { men: 760 });
    melee(DORNBERG, '16:17', C2_ALLY, [FARINE], { men: 1320 });
    melee(G_LANC, '16:17', LANE.W[4]!, [BW_CAV], { men: 820 });
    melee(BW_CAV, '16:17', W_ALLY, [G_LANC], { men: 760 });
    recoilCrest(FARINE, '16:18', '16:30', R3, 750, [HOME.C2, [2000, 2440]]);
    recoil(VIAL, 'C3', '16:16', '16:28', R4, 820, [HOME.C3, [2117, 2560], [2200, 2620]]);
    recoil(G_LANC, 'W', '16:18', '16:30', HOME.W, 810);
    go(DORNBERG, '16:19', C2_APPROACH, 0, { state: 'rallying', men: 1280, note: 'The 23rd LD pursue to the crest and come back under the fire of the French guns' });
    go(DORNBERG, '16:28', [1845, 1430], 185, { state: 'holding' });
    go(BW_CAV, '16:19', W_RALLY, 0, { state: 'rallying' });
    go(BW_CAV, '16:28', BW_CAV_HOME, 185, { state: 'holding' });
    gunners('16:22', 'engaged', 'The gunners run back to their pieces and fire into the retiring masses');

    // --- second attack (~16:40): Dubois up C2, Travers to the guns in C3, the lancers again up W
    hold(DUBOIS, '16:29', { src: sib });
    go(DUBOIS, '16:36', HOME.C2, 0, { state: 'holding', formation: 'column', confidence: ESTIMATED });
    hold(TRAVERS, '16:29', { src: sib });
    go(TRAVERS, '16:36', HOME.C3, 0, { state: 'holding', formation: 'column', confidence: ESTIMATED });
    gunners('16:43', 'holding');
    lane(DUBOIS, 'C2', '16:39', '16:47', 540);
    lane(TRAVERS, 'C3', '16:39', '16:46', 310);
    lane(G_LANC, 'W', '16:37', '16:47', 790);
    support(G_CHASS, SUPPORT_STOP.C2, '16:41', '16:45', '16:46', '16:48', '16:52', 1150);
    go(TRAVERS, '16:48', LANE.C3[3]!, 0, { state: 'wavering', men: 300 });
    // the Allied second line meets them (Siborne: Somerset, the 23rd LD, Trip, the Brunswick hussars, the 1st LD KGL)
    go(HOUSEHOLD, '16:42', [2250, 1500], 180, { state: 'marching', formation: 'column' });
    go(HOUSEHOLD, '16:47', C2_APPROACH, 180, { waypoints: [[2050, 1500], [1845, 1600]] });
    melee(HOUSEHOLD, '16:49', C2_ALLY, [DUBOIS], { confidence: DOC, men: 850, note: "Somerset's brigade meets the cuirassiers among the squares: a desperate and bloody struggle" });
    melee(DUBOIS, '16:49', C2_MELEE, [HOUSEHOLD], { note: "Siborne does not name the cuirassiers Somerset met: Dubois' brigade here is a reconstruction" });
    go(BW_CAV, '16:44', BW_CAV_HOME, 180, { state: 'marching' });
    melee(BW_CAV, '16:49', W_ALLY, [G_LANC], { men: 720 });
    melee(G_LANC, '16:49', LANE.W[4]!, [BW_CAV]);
    melee(HOUSEHOLD, '16:53', C2_ALLY, [DUBOIS], { men: 800 });
    melee(DUBOIS, '16:53', C2_MELEE, [HOUSEHOLD], { men: 470 });
    melee(BW_CAV, '16:53', W_ALLY, [G_LANC], { men: 690 });
    melee(G_LANC, '16:53', LANE.W[4]!, [BW_CAV], { men: 740 });
    recoil(TRAVERS, 'C3', '16:49', '17:00', [2300, 2600], 250, [HOME.C3]);
    recoilCrest(DUBOIS, '16:54', '17:04', [2200, 2480], 440, [HOME.C2]);
    recoil(G_LANC, 'W', '16:54', '17:06', HOME.W, 700);
    go(HOUSEHOLD, '16:55', C2_APPROACH, 0, { state: 'rallying', men: 790 });
    go(HOUSEHOLD, '17:04', [2250, 1500], 180, { state: 'holding', formation: 'line', waypoints: [[1845, 1600], [2050, 1500]] });
    go(BW_CAV, '16:55', W_RALLY, 0, { state: 'rallying' });
    go(BW_CAV, '17:04', BW_CAV_HOME, 185, { state: 'holding', men: 680 });
    gunners('17:00', 'engaged');
    for (const id of [DUBOIS, TRAVERS, G_LANC, FARINE, VIAL, G_CHASS]) b.kf(id, '17:20', { state: 'holding', confidence: ESTIMATED, src: sib, note: id === FARINE ? "Milhaud's and Lefebvre-Desnouettes' squadrons, exhausted, re-form below the ridge" : undefined });

    // --- third attack (~17:20): Kellermann and Guyot join, coming up between Foy and La Belle Alliance
    const W_PATH: Vec[] = [[2100, 3500], [2100, 2650], [1900, 2610], [1600, 2600]];
    const gather3: [string, string, string, Vec, Vec[]][] = [
      [LHER_CUIR, '16:52', '17:10', [1500, 2450], W_PATH],
      [GUYOT_GREN, '16:50', '17:14', [1610, 2410], [[2150, 3760], ...W_PATH]],
      [ROUSSEL_CUIR, '16:56', '17:14', HOME.C2, [[2100, 3500], [2100, 2650], [1990, 2440]]],
      [ROUSSEL_CARAB, '16:58', '17:16', HOME.C3, [[2100, 3720], [2100, 2650]]],
      // the supporting lines: L'Héritier's dragoons behind Roussel's cuirassiers (C2), Guyot's dragoons behind
      // the carabiniers (C3)
      [LHER_DRAG, '17:04', '17:21', LHER_DRAG_HOME, [[2100, 3640], [2100, 2700]]],
      [GUYOT_DRAG, '17:08', '17:24', GUYOT_DRAG_HOME, [[1900, 3700], [2100, 3640], [2100, 2650]]],
    ];
    for (const [id, t0, t1, pos, via] of gather3) {
      hold(id, offset(t0, -1), { src: sib });
      b.kf(id, t0, { formation: 'column', state: 'marching', confidence: ESTIMATED, src: sib });
      go(id, t1, pos, 0, { state: 'holding', confidence: ESTIMATED, waypoints: via, note: id === LHER_CUIR ? "Kellermann's corps sent forward by Napoleon; Ney adds Guyot's Guard heavy cavalry" : undefined });
    }
    // Mercer brought up into the front line, in front of Maitland's right
    // (the guns travel with their row along the road of march, and turn to the front on arrival)
    hold(MERCER, '16:59', { src: sib });
    go(MERCER, '17:00', b.last(MERCER)!.pos as Vec, 0, { state: 'marching' });
    go(MERCER, '17:05', [1625, 1580], 0);
    go(MERCER, '17:06', [1625, 1580], 90);
    go(MERCER, '17:10', [1625, 2070], 90, { note: 'Down between Maitland\'s squares to the front' });
    go(MERCER, '17:11', [1625, 2070], 195, { state: 'holding' });
    set(MERCER, '17:13', 'engaged', { note: "Mercer's troop ordered up into the front line between two squares of Brunswickers; its guns run up to a low bank" });
    gunners('17:18', 'holding');
    // the Horse Grenadiers' column twice recoils from Mercer's case shot (no contact)
    const MERCER_FRONT: Vec = [1620, 2200];
    go(GUYOT_GREN, '17:18', [1610, 2410], 355, { state: 'marching' });
    go(GUYOT_GREN, '17:20', MERCER_FRONT, 355, { state: 'engaged', note: "A column of Horse Grenadiers and cuirassiers comes straight at Mercer's guns" });
    set(GUYOT_GREN, '17:22', 'wavering', { men: 720, morale: 35, confidence: DOC, note: 'Case shot at a few yards: the leading squadrons face about; the column breaks into a crowd and falls back under the slope' });
    go(GUYOT_GREN, '17:26', [1610, 2410], 180, { state: 'rallying' });
    go(GUYOT_GREN, '17:33', [1610, 2410], 355, { state: 'marching', formation: 'column', morale: 45, note: 'Re-formed; a cloud of skirmishers first, then the column at a walk' });
    go(GUYOT_GREN, '17:36', MERCER_FRONT, 355, { state: 'engaged' });
    set(GUYOT_GREN, '17:37', 'wavering', { men: 620, morale: 25, confidence: DOC, note: "Repulsed again by Mercer's case shot" });
    go(GUYOT_GREN, '17:42', [1610, 2410], 180, { state: 'rallying' });
    go(GUYOT_GREN, '17:50', [1610, 2410], 0, { state: 'holding' });
    // L'Héritier's cuirassiers come up the slope by the Hougoumont inclosures: Grant meets them
    go(LHER_CUIR, '17:18', [1500, 2450], 330, { state: 'marching' });
    go(GRANT, '17:16', GRANT_POST, 165, { state: 'marching' });
    go(LHER_CUIR, '17:20', [1470, 2430], 330, { state: 'engaged', note: 'Heavy cavalry advances up the ridge with the Hougoumont inclosures on its left' });
    go(GRANT, '17:20', [1320, 2350], 160, { waypoints: [[1330, 1960], ...LANE.W.slice(1, 4).reverse()] });
    melee(GRANT, '17:22', [1390, 2390], [LHER_CUIR], { confidence: DOC, note: "The 13th LD charge over the crest and rout a body of French dragoons; the 15th Hussars charge a mass of cuirassiers (one leaf each side here: L'Héritier's cuirassiers stand for both)" });
    melee(LHER_CUIR, '17:22', [1460, 2440], [GRANT], { note: "Siborne's dragoons and cuirassiers at this point are not identified: L'Héritier's cuirassiers here are a reconstruction" });
    melee(GRANT, '17:25', [1420, 2420], [LHER_CUIR], { men: 1150 });
    melee(LHER_CUIR, '17:25', [1490, 2470], [GRANT], { men: 500 });
    go(LHER_CUIR, '17:27', [1560, 2530], 160, { state: 'routed', men: 480, morale: 20, note: 'Driven some 300 yards down towards the north-east angle of the great orchard' });
    go(GRANT, '17:27', [1440, 2440], 160, { state: 'engaged' });
    go(GRANT, '17:29', [1320, 2350], 0, { state: 'rallying', men: 1100, note: 'Threatened in front and flank by large bodies of cavalry, both regiments retire in good order behind the squares' });
    go(GRANT, '17:35', GRANT_POST, 165, { state: 'holding', men: 1090, waypoints: [...LANE.W.slice(1, 4), [1330, 1960]] });
    go(LHER_CUIR, '17:31', [1560, 2530], 0, { state: 'rallying', men: 470 });
    go(LHER_CUIR, '17:40', [1500, 2450], 0, { state: 'holding', note: 'The cuirassiers rally below the crest' });
    // Du Plat's KGL brigade comes into the front line by the great orchard with Sympher's troop
    hold(DUPLAT, '17:33', { src: sib });
    go(DUPLAT, '17:34', [1250, 2000], 165, { state: 'marching', formation: 'column', note: "Lord Hill brings Du Plat's KGL brigade across the Nivelles road into the front line" });
    go(DUPLAT, '17:46', [1320, 2460], 165, { state: 'holding', waypoints: [[1300, 2150], [1320, 2340]] });
    form(DUPLAT, '17:47', 'square', { state: 'engaged', note: 'Squares near the hedge of the great orchard, under a dropping fire from the French skirmishers' });
    // the rallied cuirassiers charge Du Plat's squares three times (no contact)
    for (const [t, t2, men] of [['17:48', '17:49', 460], ['17:52', '17:53', 440], ['17:56', '17:57', 420]] as [string, string, number][]) {
      go(LHER_CUIR, t, [1510, 2415], 270, { state: 'engaged', note: t === '17:48' ? "The cuirassiers renew their charge on the KGL squares: flank fire from the faces of the 4th and 3rd Line Battalions" : undefined });
      go(LHER_CUIR, t2, [1505, 2425], 90, { state: 'wavering', men });
      if (t !== '17:56') go(LHER_CUIR, offset(t2, 2), [1505, 2425], 270, { state: 'holding', morale: 40 });
    }
    go(LHER_CUIR, '18:00', [1505, 2425], 0, { state: 'rallying', men: 410 });
    b.kf(DUPLAT, '17:58', { men: 1900, confidence: REC, src: sib, note: "Du Plat mortally wounded; the skirmishers' fire from the inclosures brings down nearly every mounted officer" });
    // Trip's carabiniers refuse to follow Uxbridge (Siborne)
    hold(TRIP, '17:20', { src: sib });
    go(TRIP, '17:24', [2040, 960], 180, { state: 'marching', note: "Uxbridge tries to lead Trip's carabiniers to the charge; not a man follows (position estimated)" });
    go(TRIP, '17:26', [2040, 960], 0, { state: 'wavering', morale: 15, note: 'As the French cavalry comes on, the Dutch-Belgians go about in haste and disorder' });
    go(TRIP, '17:30', [2040, 960], 0, { state: 'rallying' });
    go(TRIP, '17:40', [2040, 960], 180, { state: 'holding', men: 1180, confidence: ESTIMATED });
    // Roussel's carabiniers at the guns in C3; his cuirassiers up C2 meet the 3rd Hussars KGL
    lane(ROUSSEL_CARAB, 'C3', '17:20', '17:26', 820);
    go(ROUSSEL_CARAB, '17:28', LANE.C3[3]!, 0, { state: 'wavering', men: 800 });
    recoil(ROUSSEL_CARAB, 'C3', '17:30', '17:40', HOME.C3, 780);
    support(GUYOT_DRAG, SUPPORT_STOP.C3, '17:25', '17:27', '17:28', '17:29', '17:33', 800, "The Guard dragoons follow the carabiniers as a supporting line and go about with them");
    lane(ROUSSEL_CUIR, 'C2', '17:22', '17:28', 740);
    support(LHER_DRAG, SUPPORT_STOP.C2E, '17:24', '17:27', '17:28', '17:30', '17:34', 1060, "L'Héritier's dragoons follow Roussel's cuirassiers as a supporting line");
    go(ARENTSCHILDT, '17:24', [2080, 1400], 180, { state: 'marching' });
    go(ARENTSCHILDT, '17:28', C2_APPROACH, 180, { waypoints: [[1990, 1560], [1845, 1600]] });
    melee(ARENTSCHILDT, '17:29', C2_ALLY, [ROUSSEL_CUIR], { confidence: DOC, note: 'Ordered by Uxbridge in person to charge a line of cuirassiers and heavy dragoons: they break through, but are hemmed in on flanks and rear' });
    melee(ROUSSEL_CUIR, '17:29', C2_MELEE, [ARENTSCHILDT], { note: "Siborne's line of cuirassiers and heavy dragoons is not identified: Roussel's cuirassiers here are a reconstruction" });
    melee(ARENTSCHILDT, '17:32', C2_ALLY, [ROUSSEL_CUIR], { men: 420 });
    melee(ROUSSEL_CUIR, '17:32', C2_MELEE, [ARENTSCHILDT], { men: 700 });
    go(ARENTSCHILDT, '17:34', C2_APPROACH, 0, { state: 'routed', men: 330, morale: 15 });
    go(ARENTSCHILDT, '17:38', [1845, 1600], 0, { state: 'rallying' });
    go(ARENTSCHILDT, '17:44', [2080, 1400], 185, { state: 'holding', men: 300, waypoints: [[1990, 1560]], note: 'Reduced to between sixty and seventy files (Siborne), formed in two squadrons' });
    recoilCrest(ROUSSEL_CUIR, '17:34', '17:44', HOME.C2, 660);
    // Bachelu's column with cavalry against the centre of the right wing; Somerset checks it
    hold(BACH2, '17:27', { src: sib });
    go(BACH2, '17:28', [2010, 3260], 0, { state: 'marching', note: "Ney advances a heavy column of Bachelu's infantry, supported by cavalry, against the centre of the right wing" });
    go(BACH2, '17:42', [1995, 2260], 355, { state: 'engaged', men: 1560, waypoints: [[2110, 3260], [2100, 2900], [2060, 2650]] });
    go(HOUSEHOLD, '17:45', [2250, 1500], 180, { state: 'marching', formation: 'column' });
    go(HOUSEHOLD, '17:51', [1870, 2130], 150, { state: 'engaged', men: 760, waypoints: [[2050, 1500], [1845, 1600], C2_APPROACH, ...LANE.C2.slice(1).reverse()], note: 'Somerset charges the column: too weak to penetrate it, the brigade is checked by its fire' });
    go(HOUSEHOLD, '17:53', LANE.C2[3]!, 0, { state: 'rallying', men: 720, waypoints: [LANE.C2[1]!] });
    go(HOUSEHOLD, '18:00', [2250, 1500], 180, { state: 'holding', formation: 'line', waypoints: [[1845, 1600], [2050, 1500]] });
    go(BACH2, '17:54', [1995, 2260], 175, { state: 'marching', men: 1500 });
    go(BACH2, '18:00', [1995, 2500], 175, { confidence: ESTIMATED });
    // Vial's cuirassiers catch the 8th Line KGL in the act of charging (Siborne)
    hold(VIAL, '17:34', { src: sib });
    b.kf(VIAL, '17:35', { formation: 'column', state: 'marching', confidence: ESTIMATED, src: sib });
    go(VIAL, '17:45', [2330, 1960], 0, { waypoints: [[2400, 2600], [2380, 2400], [2330, 2050]], note: "Cuirassiers that had charged the left squares of Kielmansegge's brigade without success (regiment not identified)" });
    hold(L8, '17:42', { src: sib });
    go(L8, '17:44', [2390, 1800], 200, { formation: 'line', state: 'engaged', note: 'The Prince of Orange orders the 8th Line KGL to deploy and charge the French column above the farm' });
    melee(VIAL, '17:47', [2340, 1900], [L8], { note: "Siborne does not identify the cuirassiers that cut up the 8th Line: Vial's brigade here is a reconstruction" });
    melee(L8, '17:47', [2390, 1830], [VIAL], { confidence: DOC, note: "The 8th Line KGL, caught in the act of charging, is surprised: its right wing cut down, Colonel Schröder mortally wounded, the King's Colour taken" });
    melee(L8, '17:50', [2390, 1830], [VIAL], { men: 330 });
    melee(VIAL, '17:50', [2340, 1900], [L8], { men: 720 });
    go(L8, '17:52', [2390, 1790], 20, { state: 'routed', men: 300, morale: 10 });
    go(L8, '17:58', [2390, 1770], 180, { state: 'rallying', formation: 'column', note: 'Major Petersdorf collects the remnant' });
    go(VIAL, '17:52', [2330, 1960], 180, { state: 'wavering', men: 700, note: "Somerset's brigade comes up and covers the 5th Line (not shown: the Household Brigade's track stays with the column attack)" });
    go(VIAL, '18:00', [2330, 2200], 180, { state: 'rallying', men: 690, waypoints: [[2330, 2050]] });
    // the Cumberland Hussars leave the field (Siborne)
    hold(CUMBERLAND, '17:33', { src: sib });
    go(CUMBERLAND, '17:36', [1600, 1300], 0, { state: 'marching', note: 'Colonel Hake takes the Cumberland Hussars out of the field, spreading alarm all the way to Brussels' });
    go(CUMBERLAND, '18:00', [1500, 60], 0, { waypoints: [[1510, 1230], [1510, 1100], [1450, 500]], confidence: ESTIMATED });
    gunners('17:54', 'engaged', 'The French cavalry attacks spent; the guns along the right reopen');
    for (const id of [ROUSSEL_CARAB, ROUSSEL_CUIR, GUYOT_GREN, LHER_DRAG, GUYOT_DRAG]) b.kf(id, '17:58', { state: 'holding', confidence: ESTIMATED, src: sib });
  }

  /** Up a lane from its home: marching (no surge) to the lane's last point, arriving at `t1`. */
  function lane(id: string, name: keyof typeof LANE, t0: string, t1: string, men: number): void {
    const pts = LANE[name];
    hold(id, offset(t0, -1), { src: sib });
    go(id, t0, b.last(id)!.pos as Vec, 0, { state: 'marching', formation: 'column' });
    go(id, offset(t1, -3), pts[1]!, 0, { waypoints: [pts[0]!] });
    go(id, t1, pts[pts.length - 1]!, 0, { men, waypoints: pts.slice(2, -1), note: 'Over the crest and through the abandoned guns, among the squares: the squadrons open out and pass by their flanks under fire' });
  }

  /** Back from a C2 melee on the crest: wavering there, rallying at the lane's foot, then to `home` (via `via`). */
  function recoilCrest(id: string, t0: string, t1: string, home: Vec, men: number, via: Vec[] = []): void {
    go(id, t0, C2_MELEE, 180, { state: 'wavering' });
    go(id, offset(t0, 3), LANE.C2[0]!, 180, { state: 'rallying', waypoints: [LANE.C2[1]!] });
    go(id, t1, home, 0, { men, waypoints: via });
  }

  /**
   * A supporting line behind a lane's leading brigade: from its home (south of the lane's) up to a halt on the
   * outer slope after the leaders have passed (`tAt`), charging (`tEng`: the squadrons surge, no contact), going
   * about (`tWav`) and back home by `tHome`, before the leaders come back down the lane.
   */
  function support(id: string, stop: Vec, t0: string, tAt: string, tEng: string, tWav: string, tHome: string, men: number, note?: string): void {
    hold(id, offset(t0, -1), { src: sib });
    const home = b.last(id)!.pos as Vec;
    go(id, t0, home, 0, { state: 'marching', formation: 'column', confidence: ESTIMATED, note });
    go(id, tAt, stop, 0, { confidence: ESTIMATED });
    set(id, tEng, 'engaged', { confidence: ESTIMATED });
    go(id, tWav, stop, 180, { state: 'wavering', men, confidence: ESTIMATED });
    go(id, offset(tWav, 1), stop, 180, { state: 'rallying', confidence: ESTIMATED });
    go(id, tHome, home, 0, { state: 'holding', confidence: ESTIMATED });
  }

  /** Back down a lane after contact: wavering at the lane's top, rallying back to `home` (via `via`). */
  function recoil(id: string, name: keyof typeof LANE, t0: string, t1: string, home: Vec, men: number, via: Vec[] = []): void {
    const pts = [...LANE[name]].reverse();
    go(id, t0, pts[0]!, 180, { state: 'wavering' });
    go(id, offset(t0, 4), pts[pts.length - 1]!, 180, { state: 'rallying', waypoints: pts.slice(1, -1) });
    go(id, t1, home, 0, { men, waypoints: via });
  }

  // ================================================================ Bülow, Lobau and Domon
  function prussians(): void {
    // Domon's and Subervie's cavalry en potence on the French right, watching the Wood of Paris (estimated)
    const potence: [string, string, string, Vec, Formation, Vec[]][] = [
      [DOMON1, '15:02', '15:30', [4300, 2480], 'line', [[3700, 3190], [4050, 3190]]],
      [DOMON2, '15:06', '15:34', [4440, 2580], 'line', [[3800, 3330], [4100, 3330]]],
      ['fr-3cavdiv-art', '15:12', '15:38', [4190, 2560], 'battery', [[4000, 3270]]],
      [SUBERVIE2, '15:02', '15:26', [4350, 3500], 'line', []],
      [SUBERVIE1, '15:04', '15:30', [4470, 3400], 'line', [[3700, 3420]]],
      ['fr-5cavdiv-art', '15:14', '15:36', [4250, 3500], 'battery', []],
    ];
    for (const [id, t0, t1, pos, formation, via] of potence) {
      hold(id, offset(t0, -1), { src: sib });
      b.kf(id, t0, { formation: 'column', state: 'marching', facing: 90, confidence: ESTIMATED, src: sh });
      go(id, t1, pos, 70, { state: 'holding', formation, confidence: ESTIMATED, src: sh, waypoints: via, note: id === DOMON1 ? "Domon's and Subervie's cavalry drawn up en potence on the right, watching for the Prussians (positions estimated)" : undefined });
    }
    // IV Corps: the 15th and 16th Brigades with the reserve cavalry and horse guns, then the 13th and 14th
    const enter = (id: string, t0: string, from: Vec, t1: string, to: Vec, via: Vec[], formation: Formation, note?: string) => {
      if (formation !== 'battery') {
        go(id, t0, from, 270, { formation, state: 'marching', confidence: ESTIMATED, src: sh, note: note ?? 'Enters the map from the Lasne valley (time estimated)' });
        go(id, t1, to, 260, { state: 'holding', confidence: REC, src: sh, waypoints: via });
        return;
      }
      // guns travel with the row of pieces along the road (facing north here) and swing round to face west on arrival
      go(id, t0, from, 0, { formation, state: 'marching', confidence: ESTIMATED, src: sh, note: note ?? 'Enters the map from the Lasne valley (time estimated)' });
      go(id, t1, to, 0, { confidence: REC, src: sh, waypoints: via });
      go(id, offset(t1, 2), to, 250, { state: 'holding', confidence: REC, src: sh });
    };
    enter(P15, '15:40', [6590, 2150], '16:15', [5520, 1980], [[6000, 2100]], 'column', "By four o'clock the 15th and 16th Brigades have crossed the Lasne defile and reached the plateau (Siborne); they form in the Wood of Paris");
    enter(P16, '15:45', [6590, 2440], '16:20', [5640, 2330], [[6050, 2420]], 'column');
    enter(P_CAV1, '15:53', [6590, 2300], '16:22', [5900, 2330], [], 'column');
    enter(P_HORSE, '15:58', [6590, 2080], '16:38', [5280, 2160], [[5900, 2060], [5600, 2080]], 'battery');
    // debouch at 16:30 (Siborne)
    go(P15, '16:30', [5520, 1980], 265, { state: 'marching', src: sh, note: 'Half past four: the 15th (right) and 16th (left) Brigades debouch from the Wood of Paris' });
    go(P16, '16:30', [5640, 2330], 245, { state: 'marching', src: sh });
    go(P15, '16:50', [5250, 1930], 265, { state: 'holding', src: sh });
    go(P16, '16:55', [5520, 2950], 240, { state: 'holding', src: sh });
    set(P_HORSE, '16:42', 'engaged', { src: sh, note: "Blücher opens a cannonade on Domon's cavalry, to announce his arrival" });
    // Domon sends a regiment of chasseurs; the Prussian horse drives it back, then retires before Domon's line
    hold(DOMON2, '16:39', { src: sib });
    go(DOMON2, '16:40', [4440, 2580], 70, { state: 'marching', formation: 'column' });
    go(DOMON2, '16:46', [4750, 2560], 60, { state: 'engaged' });
    go(P_CAV1, '16:40', [5900, 2330], 250, { state: 'marching' });
    go(P_CAV1, '16:46', [5000, 2450], 245, { state: 'engaged', waypoints: [[5450, 2420]], note: "2nd Silesian Hussars and 2nd Neumark Landwehr Cavalry move through the infantry and charge (which reserve brigade carried them is not mapped in this OOB; Sydow's stands in)" });
    melee(DOMON2, '16:47', [4800, 2540], [P_CAV1], { confidence: DOC, src: sh });
    melee(P_CAV1, '16:47', [4860, 2510], [DOMON2], { confidence: DOC, src: sh });
    melee(DOMON2, '16:49', [4760, 2560], [P_CAV1], { men: 330, src: sh });
    melee(P_CAV1, '16:49', [4820, 2530], [DOMON2], { men: 750, src: sh });
    go(DOMON2, '16:52', [4560, 2600], 250, { state: 'routed', morale: 30, src: sh, note: 'The chasseurs are driven back' });
    go(DOMON2, '16:56', [4440, 2580], 70, { state: 'rallying', src: sh });
    go(DOMON2, '17:05', [4440, 2580], 70, { state: 'holding', formation: 'line', src: sh });
    hold(DOMON1, '16:50', { src: sib });
    go(DOMON1, '16:56', [4550, 2420], 60, { state: 'engaged', src: sh, note: 'Domon advances his whole line' });
    go(P_CAV1, '16:52', [4900, 2480], 60, { state: 'engaged', src: sh });
    go(P_CAV1, '17:00', [5150, 2950], 160, { state: 'rallying', men: 740, src: sh, note: 'Menaced in flank, the Prussian horse retires behind its guns' });
    go(P_CAV1, '17:20', [5300, 3250], 250, { state: 'holding', src: sh });
    go(DOMON1, '17:02', [4550, 2420], 60, { state: 'holding', src: sh, note: "Checked by the fire of the Prussian guns, Domon declines to follow up" });
    go(DOMON1, '17:15', [4300, 2480], 70, { state: 'holding', src: sh, note: 'Domon falls back to cover the left of Lobau' });
    // Subervie's cavalry draws back towards Plancenoit as the 16th Brigade comes on (estimated)
    for (const [id, t0, t1, pos] of [['fr-5cavdiv-art', '17:36', '17:44', [3900, 3480]], [SUBERVIE2, '17:38', '17:47', [3930, 3710]], [SUBERVIE1, '17:40', '17:50', [3950, 3600]]] as [string, string, string, Vec][]) {
      hold(id, offset(t0, -1), { src: sib });
      go(id, t0, b.last(id)!.pos as Vec, 250, { state: 'marching', formation: id.endsWith('art') ? 'battery' : 'column', confidence: ESTIMATED, src: sh });
      go(id, t1, pos, 250, { confidence: ESTIMATED, src: sh, note: id === SUBERVIE1 ? "Subervie's cavalry falls back towards Plancenoit before Bülow's left" : undefined });
      go(id, offset(t1, 1), pos, 70, { state: 'holding', formation: id.endsWith('art') ? 'battery' : 'line', confidence: ESTIMATED, src: sh });
    }
    // Lobau's VI Corps wheels to the right to face Bülow (Siborne), then falls back en échiquier towards the chaussée
    const lobau: [string, string, Vec, Vec, Vec[]][] = [
      ['fr-vi-19div-1bde', '16:30', [4250, 2700], [4130, 2680], [[3800, 3240]]],
      ['fr-vi-19div-2bde', '16:32', [4280, 2900], [4160, 2900], [[3800, 3340]]],
      ['fr-vi-20div-1bde', '16:30', [4250, 3100], [4130, 3100], [[3800, 3500]]],
      ['fr-vi-20div-2bde', '16:32', [4220, 3300], [4100, 3320], [[3800, 3600]]],
    ];
    for (const [id, t0, pos, back, via] of lobau) {
      hold(id, offset(t0, -1), { src: sib });
      go(id, t0, b.last(id)!.pos as Vec, 90, { state: 'marching', confidence: REC, src: sh, note: id === LOBAU[0] ? "Napoleon orders Lobau's VI Corps to the right, with Domon's cavalry, to meet the Prussians (Siborne's timing; Adkin and Hofschröer have VI Corps sent to the right already about 13:30-14:00)" : undefined });
      go(id, '17:05', pos, 75, { state: 'engaged', formation: 'column', waypoints: via, src: sh });
      b.kf(id, '17:40', { men: b.node(id).men - 120, confidence: ESTIMATED, src: sh });
      go(id, id.includes('19div') ? '17:52' : '17:48', back, 75, { state: 'engaged', src: sh, note: id === LOBAU[0] ? 'Outflanked towards Plancenoit, Lobau begins to withdraw his brigades en échiquier towards the Charleroi road' : undefined });
    }
    for (const [id, pos, back, via] of [['fr-vi-19div-art', [4150, 2800], [4030, 2800], [3800, 3290]], ['fr-vi-20div-art', [4120, 3200], [4000, 3200], [3800, 3550]]] as [string, Vec, Vec, Vec][]) {
      hold(id, '16:33', { src: sib });
      go(id, '16:34', b.last(id)!.pos as Vec, 90, { state: 'marching', confidence: ESTIMATED, src: sh });
      go(id, '17:08', pos, 75, { state: 'engaged', waypoints: [via], src: sh, note: id === 'fr-vi-19div-art' ? "Lobau's guns open a brisk fire on Bülow's line" : undefined });
      go(id, '17:44', back, 75, { confidence: ESTIMATED, src: sh });
    }
    // the 13th and 14th Brigades, the rest of the reserve cavalry and the foot batteries come up (~17:30)
    enter(P_6PDR, '16:50', [6590, 2440], '17:18', [5000, 2440], [[6000, 2440]], 'battery');
    enter(P_12PDR, '17:02', [6590, 2600], '17:30', [5350, 2800], [[6000, 2600], [5650, 2800]], 'battery');
    enter(P13, '16:55', [6590, 2200], '17:30', [5650, 2300], [[6000, 2250]], 'column', 'The 13th and 14th Brigades come up (Siborne: "not long" after Lobau\'s move)');
    enter(P14, '17:08', [6590, 2480], '17:40', [5850, 2500], [[6100, 2480]], 'column');
    enter(P_CAV2, '17:10', [6590, 2720], '17:42', [5600, 3000], [[6100, 2800]], 'column');
    enter(P_CAV3, '17:16', [6590, 2800], '17:48', [5750, 3150], [[6150, 2900]], 'column');
    for (const [id, t] of [[P_6PDR, '17:21'], [P_12PDR, '17:33']] as [string, string][]) set(id, t, 'engaged', { src: sh, note: id === P_6PDR ? 'The Prussian guns come into line: sixty-four in all; a foot battery loses three guns in the duel with Lobau' : undefined });
    // Bülow's left (16th, 14th in support) bears down on Plancenoit; the 13th comes up on the 15th's left
    go(P16, '17:20', [5520, 2950], 245, { state: 'marching', src: sh, note: 'The 16th Brigade takes ground to its left, towards Plancenoit' });
    go(P16, '17:45', [4450, 3600], 235, { state: 'engaged', men: 6000, src: sh });
    go(P16, '18:00', [4180, 3770], 250, { state: 'engaged', men: 5900, src: sh, note: "Hiller's brigade reaches the eastern edge of Plancenoit, in the French right rear. Siborne has the village still unoccupied; Hofschröer has Lobau's detachments already holding it before Hiller's first assault" });
    go(P13, '17:40', [5650, 2300], 255, { state: 'marching', src: sh });
    go(P13, '18:00', [5400, 2480], 250, { state: 'engaged', men: 6300, src: sh });
    go(P14, '17:46', [5850, 2500], 235, { state: 'marching', src: sh });
    go(P14, '18:00', [5500, 3080], 235, { state: 'holding', src: sh });
    go(P15, '17:20', [5250, 1930], 265, { state: 'engaged', men: 5780, src: sh, note: 'Detachments of the 15th Brigade (2/18th, 3rd Silesian Landwehr) push through to Smohain and Frischermont, covering the right (single OOB leaf)' });
    go(P15, '17:45', [5100, 1920], 265, { state: 'engaged', men: 5700, src: sh });
    go(P_CAV2, '18:00', [5100, 3200], 235, { state: 'holding', src: sh, note: "Prince William's reserve cavalry follows the left wing" });
    go(P_CAV3, '18:00', [5450, 3450], 235, { state: 'holding', src: sh });
    // Durutte's right brigade turns to meet the Prussians at Smohain (~17:30, Siborne)
    hold(DURUTTE_R, '17:28', { src: sib });
    go(DURUTTE_R, '17:34', [4300, 1960], 80, { state: 'engaged', men: 1600, src: sh, note: 'Prussians debouch from Smohain at right angles to the French extreme right; the French advance at once and drive them back into the hedges' });
    go(DURUTTE_R, '17:55', [4150, 1900], 60, { state: 'engaged', men: 1560, src: sh });
  }

  // ================================================================ events
  function events(): void {
    b.event('15:00', 'Hougoumont burns: shells from a howitzer battery set fire to the great barn, the outbuildings and the château. Many wounded perish in the flames; the fire stops at the feet of the crucifix in the chapel. The garrison does not give up a yard.', ['br-1div-2bde-ltcoys', 'br-1div-2bde-coldstream-2', 'nl-2div-2bde-nassau2-1'], 'documented', sib);
    b.event('15:13', "Bachelu's column, marching across towards Hougoumont, is struck by Cleeves' battery: three rounds a gun at the point laid in advance scatter it. A second attempt fares no better, and Bachelu takes post on the right of Foy.", [BACH1, 'br-3div-art-cleeves'], 'documented', sib);
    b.event('15:14', "Hepburn's battalion of the 3rd Guards rushes the great orchard from the hollow way and lines its front hedge; Saltoun, with hardly a man of his own left, rejoins Maitland.", [HEPBURN, SALTOUN], 'documented', sib);
    b.event('15:45', "Napoleon turns to his cavalry against Wellington's right centre. Under a furious cannonade Ney forms Milhaud's twenty-four squadrons of cuirassiers in the hollow west of La Haye Sainte, with Lefebvre-Desnouettes' Guard lancers and chasseurs behind.", [FARINE, VIAL, DUBOIS, TRAVERS, G_LANC, G_CHASS], 'documented', sib);
    b.event('15:58', 'The Allied infantry between the high roads forms squares en échiquier on the interior slope: Maitland, the Brunswickers, Halkett, Kielmansegge, Ompteda.', [MAITLAND_2, MAITLAND_3, BW_LINE, BW_LT, HALKETT, KIELM_MAIN, L5, L8], 'documented', sib);
    b.event('16:02', "Two columns of Donzelot's division attack La Haye Sainte. They seize the rifles through the loopholes; seventeen dead form a rampart at the open door of the great barn.", [DONZ2, BARING], 'documented', sib);
    b.event('16:08', 'The first cavalry attack: the cuirassiers crown the ridge and take the guns, whose crews run to the squares. The horsemen open out before each square\'s fire and flow round its flanks to the squares behind; no square is broken.', [FARINE, VIAL, G_LANC, G_CHASS, ...FRONT_GUNS], 'documented', sib);
    b.event('16:14', "The Allied cavalry charges the disordered French: the 23rd Light Dragoons and Trip's 1st Carabiniers drive a column of cuirassiers back across the crest, the Brunswick and KGL light horse the lancers.", [DORNBERG, BW_CAV, FARINE, G_LANC], 'documented', sib);
    b.event('16:30', 'Half past four: the 15th and 16th Prussian Brigades debouch from the Wood of Paris against the French right flank, Blücher having decided not to wait for the rest of the corps.', [P15, P16], 'documented', sh);
    b.event('16:30', "Napoleon sends Lobau's VI Corps to the right to meet the Prussians, with Domon's cavalry in support.", LOBAU, 'documented', sib);
    b.event('16:40', 'The second cavalry attack: part of the French horse charges the squares again while the rest stays formed against the Allied cavalry. Somerset, the 23rd LD, the Brunswickers and the KGL light dragoons meet them; after a desperate struggle the French go about.', [DUBOIS, TRAVERS, G_LANC, G_CHASS, HOUSEHOLD, DORNBERG, BW_CAV], 'documented', sib);
    b.event('16:45', 'At La Haye Sainte the attackers draw off. Baring finds his ammunition down to less than half and sends for more.', [BARING, DONZ2], 'documented', sib);
    b.event('16:47', "Domon sends a regiment of chasseurs at the Prussian column; the 2nd Silesian Hussars and 2nd Neumark Landwehr Cavalry drive it back, then retire before Domon's whole line under cover of their guns.", [DOMON2, DOMON1, P_CAV1], 'documented', sh);
    b.event('17:10', "Kellermann's corps and Guyot's Guard heavy cavalry join the attack: some 80 squadrons in all. Mercer's troop is ordered into the front line between two squares of Brunswickers.", [ROUSSEL_CARAB, ROUSSEL_CUIR, LHER_DRAG, LHER_CUIR, GUYOT_GREN, GUYOT_DRAG, MERCER], 'documented', sib);
    b.event('17:22', "A column of Horse Grenadiers and cuirassiers rides at Mercer's guns and recoils from their case shot in confusion; re-formed, it comes on again at a walk and is shattered once more.", [GUYOT_GREN, MERCER], 'documented', sib);
    b.event('17:22', "Grant, back from the extreme right, launches the 13th Light Dragoons at French dragoons coming up by Hougoumont and the 15th Hussars at a mass of cuirassiers, driving both some 300 yards (drawn as one fight with L'Héritier's cuirassiers).", [GRANT, LHER_CUIR], 'documented', sib);
    b.event('17:42', "Ney sends a column of Bachelu's infantry with cavalry against the centre of the right wing. Somerset's weakened brigade checks it but cannot break it; Trip's carabiniers refuse to follow Uxbridge and flee.", [BACH2, HOUSEHOLD, TRIP], 'documented', sib);
    b.event('17:22', 'La Haye Sainte attacked again; the barn is set on fire and put out with the camp kettles of the Nassauers. Baring\'s second request for ammunition goes unanswered. The light company of the 5th Line is sent in, and two flank companies of the 1st Nassau (not shown entering: no room in the farm\'s footprint for a third garrison leaf).', [DONZ1, BARING, L5_LTCOY, 'na-bde-1-lhs'], 'documented', sib);
    b.event('17:29', 'The 3rd Hussars KGL charge a line of cuirassiers and dragoons, break through, and are cut up: two weak squadrons remain.', [ARENTSCHILDT, ROUSSEL_CUIR], 'documented', sib);
    b.event('17:47', "Du Plat's KGL brigade comes into the front line by the great orchard, with Sympher's horse battery (whose move is not drawn). Its squares beat off three charges of cuirassiers; Du Plat is mortally wounded by the skirmishers' fire.", [DUPLAT, LHER_CUIR], 'documented', sib);
    b.event('17:30', 'Half past five: Prussian battalions debouch from Smohain at right angles to the French right; driven back to the hedges, they keep up a skirmish. Lobau and Bülow\'s guns, 64 Prussian pieces by now, are in full action.', [P15, DURUTTE_R, ...LOBAU], 'documented', sh);
    b.event('17:36', 'The Cumberland Hussars, posted to fill the gap left by Somerset and Ponsonby, leave the field under Colonel Hake and ride off towards Brussels.', [CUMBERLAND], 'documented', sib);
    b.event('17:47', 'The 5th and 8th Line KGL are ordered to charge a French column above La Haye Sainte; cuirassiers catch the 8th in flank, cut down its right wing and take its colour. Somerset comes up in time to save the 5th.', [L8, L5, VIAL], 'documented', sib);
    b.event('17:45', "Bülow's left wing bears down on Plancenoit, in the French right rear; Lobau, outflanked, falls back en échiquier towards the chaussée.", [P16, P14, ...LOBAU], 'documented', sib);
    b.event('17:52', "The great cavalry attacks are spent: not one square has been broken. The French horsemen re-form below the ridge and the Allied guns reopen.", [ROUSSEL_CARAB, ROUSSEL_CUIR, LHER_DRAG, LHER_CUIR, GUYOT_GREN, GUYOT_DRAG, FARINE, VIAL], 'documented', sib);
    void sa;
  }
}

/** `t` shifted by `d` minutes (HH:MM). */
function offset(t: string, d: number): string {
  const [h, m] = t.split(':').map(Number) as [number, number];
  const total = h * 60 + m + d;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
