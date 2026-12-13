/**
 * Phase 4, 18:00-19:30: the fall of La Haye Sainte and the crisis of the Allied centre; Plancenoit taken and
 * retaken; Zieten's I Corps reaches the Allied left.
 *
 * - La Haye Sainte: Ney's final assault with Donzelot's division (the 13e Léger at the head) and sappers.
 *   Baring's garrison, out of rifle ammunition, is stormed; he gets away through the house and the garden with
 *   42 men of roughly 400. The French push guns and skirmishers up to the farm, the sandpit and the crest.
 * - The 5th Line KGL, ordered to deploy and attack, is ridden down by cuirassiers; Ompteda is killed.
 * - Halkett's and Kielmansegge's squares are thinned by case shot at short range; Alten is wounded; Wellington
 *   brings the Brunswick line battalions into the gap and Kruse's Nassauers up behind it. Vivian and
 *   Vandeleur, freed by the Prussians' approach on the left, ride to the centre. Adam's brigade is brought
 *   forward on the right, Hew Halkett's Hanoverians behind it.
 * - Plancenoit: Hiller's 16th Brigade takes the village; Duhesme's Young Guard retakes it; Hiller and Ryssel's
 *   14th Brigade storm it again; two Old Guard battalions (Morand; Pelet with the 2e Chasseurs) clear it with
 *   the bayonet without firing a shot (~19:10). Lobau falls back towards the chaussée.
 * - Zieten's advance guard (Steinmetz's 1st Brigade, the reserve cavalry and guns) comes down the Ohain road
 *   past Smohain and La Haie; Durutte's right is pushed back from Papelotte.
 *
 * Narrative: Siborne (1844), ch. XIV-XV, for the Anglo-Allied side; Hofschröer for the Prussians (Plancenoit,
 * Zieten). Siborne gives few clock times in this hour; times are reconstructed from his sequence and from
 * Hofschröer's Prussian timings, and the confidence on every keyframe says so. Positions inside Plancenoit are
 * placed on open ground clear of the churchyard wall and the houses: a whole brigade leaf stands for the
 * battalions that fought there, so the drawn blocks are a summary of the street fighting, not its layout.
 */
import { ESTIMATED, type KfIn } from '../lib/builder';
import type { Vec } from '../lib/geo';
import type { Formation, UnitState } from '../../../src/data/schema';
import { src, type Waterloo } from './common';

// ---------------------------------------------------------------- unit ids
const BARING = 'br-3div-2kglbde-2lt';
const L5 = 'br-3div-2kglbde-5line';
const L5_LTCOY = 'br-3div-2kglbde-5line-ltcoy';
const L8 = 'br-3div-2kglbde-8line';
const LT1 = 'br-3div-2kglbde-1lt';
const LT1_DET = 'br-3div-2kglbde-1lt-det';
const HALKETT = 'br-3div-5bde';
const KIELM_MAIN = 'br-3div-1hanbde-main';
const BW_LINE = 'bw-2bde';
const ADAM = 'br-2div-3bde';
const HEW_HALKETT = 'br-2div-3hanbde';
const NASSAU_1 = 'na-bde-1';
const NASSAU_2 = 'na-bde-2';
const VANDELEUR = 'br-cav-4bde';
const VIVIAN = 'br-cav-6bde';
const ROSS = 'al-reserve-art-ross';

const DONZ1 = 'fr-i-2div-1bde'; // 13e Léger, 17e Ligne
const DONZ2 = 'fr-i-2div-2bde'; // 19e, 51e Ligne
const DONZ_ART = 'fr-i-2div-art';
const VIAL = 'fr-ivcav-14div-2bde';
const DUR_R = 'fr-i-4div-2bde';
const LOBAU: [string, Vec][] = [
  ['fr-vi-19div-1bde', [4010, 2640]],
  ['fr-vi-19div-2bde', [4060, 2950]],
  ['fr-vi-20div-1bde', [4000, 3060]],
  ['fr-vi-20div-2bde', [3960, 3360]],
];
const SUB1 = 'fr-5cavdiv-1bde';
const SUB2 = 'fr-5cavdiv-2bde';
const YG1 = 'fr-guard-yg-1bde';
const YG2 = 'fr-guard-yg-2bde';
/** the 1st battalions of the 2e Grenadiers and 2e Chasseurs à pied (their 2nd battalions stay with the reserve) */
const OG_GREN = 'fr-guard-gren-2-1';
const OG_CHASS = 'fr-guard-chass-2-1';

const P13 = 'pr-iv-13bde';
const P14 = 'pr-iv-14bde';
const P15 = 'pr-iv-15bde';
const P16 = 'pr-iv-16bde';
const STEINMETZ = 'pr-i-1bde';
const Z_ART = 'pr-i-art-1bde';
const Z_HORSE = 'pr-i-art-horse';
const TRESKOW = 'pr-i-cav-treskow';
const LUTZOW = 'pr-i-cav-lutzow';

// ---------------------------------------------------------------- places
/** La Haye Sainte: the kitchen garden north of the buildings (open ground), and the outside of the barn. */
const LHS_GARDEN: Vec = [2500, 1890];
const LHS_WEST: Vec = [2430, 1960];
const LHS_SOUTH: Vec = [2505, 2055];
/** Plancenoit (open ground): north of the churchyard wall, and the lane east of it below the houses. */
const PL_NORTH: Vec = [3816, 3778];
const PL_EAST: Vec = [3990, 3885];
/** where the Old Guard's bayonet fights are drawn (each pair's midpoint lies on open ground) */
const OG_GREN_FIGHT: Vec = [3700, 3772];
const OG_CHASS_FIGHT: Vec = [3945, 3800];
const PL_WEST: Vec = [3700, 3870];
/** the Ohain road where it enters the map (north edge), and its course towards La Haie */
const OHAIN_EDGE: Vec = [5150, 10];
const OHAIN_ROAD: Vec = [4560, 520];

export function phase4(w: Waterloo): void {
  const { b } = w;
  const sib = src('siborne');
  const sa = src('sibAdkin');
  const sh = src('sibHof');
  const hof = ['hofschroer'];
  const REC = 'reconstructed' as const;

  const go = (id: string, t: string, pos: Vec, facing: number, k: KfIn = {}) =>
    b.kf(id, t, { pos, facing, confidence: REC, src: sib, ...k });
  const set = (id: string, t: string, state: UnitState, k: KfIn = {}) => b.kf(id, t, { state, confidence: REC, src: sib, ...k });
  const melee = (id: string, t: string, pos: Vec, foes: string[], k: KfIn = {}) =>
    b.kf(id, t, { pos, meleeWith: foes, confidence: REC, src: sib, ...k });
  /** hold until `t` unless a keyframe already stands at `t` (phase 3 ends with holdAll('18:00')) */
  const hold = (id: string, t: string, k: KfIn = {}) => {
    const l = b.last(id, t);
    if (l && b.minutes(l.t) === b.minutes(t)) return;
    b.hold(id, t, k);
  };
  const loss = (id: string, t: string, men: number, s: string[] = sib) => b.kf(id, t, { men, confidence: ESTIMATED, src: s });
  const form = (id: string, t: string, formation: Formation, k: KfIn = {}) => b.kf(id, t, { formation, confidence: REC, src: sib, ...k });

  laHayeSainte();
  ompteda();
  centre();
  rightWing();
  plancenoit();
  lobau();
  zieten();
  events();
  b.holdAll('19:30');

  // ================================================================ La Haye Sainte falls
  function laHayeSainte(): void {
    // Ompteda's other elements clear the ground north of the farm the garrison will fall back over (estimated)
    hold(LT1_DET, '18:04', { src: sib });
    go(LT1_DET, '18:08', [2420, 1648], 185, { state: 'holding', confidence: ESTIMATED, waypoints: [[2420, 1740]], note: 'The remnant of the light detachment falls back behind the 5th Line (estimated)' });
    hold(L8, '18:04', { src: sib });
    go(L8, '18:08', [2335, 1775], 185, { state: 'holding', confidence: ESTIMATED, note: 'The remnant of the 8th Line, re-formed, edges west to clear the front of the 5th Line (estimated)' });

    // Ney's last assault: the 13e Léger and sappers at the west side of the barn, the 19e/51e from the south
    go(DONZ1, '18:02', [2480, 2140], 0, { state: 'marching', formation: 'column', note: "Ney, ordered to take La Haye Sainte at all costs, sends in Donzelot's division with the 13e Léger and a company of sappers" });
    go(DONZ1, '18:08', LHS_WEST, 80, { state: 'engaged', men: 1500, waypoints: [[2420, 2080]], note: 'Round the west side of the farm to the barn: sappers break in the door, men climb onto the roofs and the walls' });
    hold(DONZ2, '18:02', { src: sib });
    go(DONZ2, '18:03', [3180, 2470], 330, { state: 'marching', confidence: ESTIMATED });
    go(DONZ2, '18:14', LHS_SOUTH, 350, { state: 'engaged', men: 1420, waypoints: [[3040, 2420], [3040, 2300], [2560, 2240], [2540, 2120]], note: 'The second column against the south side and the gateway on the chaussée' });
    set(BARING, '18:10', 'engaged', { men: 270, confidence: ESTIMATED });
    set(BARING, '18:15', 'engaged', { men: 230, note: 'No rifle ammunition left: the men answer with the bayonet through the loopholes and doorways; the barn is set on fire again', src: sa });
    set(L5_LTCOY, '18:15', 'engaged', { men: 70, confidence: ESTIMATED });
    hold(BARING, '18:17', { src: sib });
    hold(L5_LTCOY, '18:17', { src: sib });
    hold(DONZ1, '18:17', { src: sib });
    // the French are in: Baring takes the survivors back through the house to the garden; the fight is there
    melee(BARING, '18:18', LHS_GARDEN, [DONZ1], { men: 190, note: 'The French force the gateway and swarm over the walls and roofs; Baring orders the survivors back through the house into the garden. The narrow passage is choked and men are bayoneted in the house (documented; men estimated, and the fight is drawn in the garden)' });
    melee(L5_LTCOY, '18:18', LHS_GARDEN, [DONZ1], { men: 60, confidence: ESTIMATED });
    melee(DONZ1, '18:18', [2440, 1885], [BARING, L5_LTCOY], { men: 1470, note: 'The 13e Léger follows through the buildings into the garden (the melee is drawn on open ground in the garden, not in the yard)' });
    melee(BARING, '18:21', LHS_GARDEN, [DONZ1], { men: 90, confidence: ESTIMATED });
    melee(L5_LTCOY, '18:21', LHS_GARDEN, [DONZ1], { men: 30, confidence: ESTIMATED });
    melee(DONZ1, '18:21', [2440, 1885], [BARING, L5_LTCOY], { men: 1420, confidence: ESTIMATED });
    // Baring gets away to the main line with 42 men; the rest of the garden party is taken
    go(BARING, '18:22', [2470, 1845], 0, { state: 'routed', formation: 'column', men: 42, morale: 15, src: sa, note: 'Baring and 42 men (of about 400 who had held the farm, the KGL light companies and the Nassauers together) get back to the main line (the count is documented; the route drawn is reconstructed)' });
    go(BARING, '18:25', [2425, 1775], 0, { state: 'marching', morale: 25 });
    go(BARING, '18:30', [2395, 1648], 0, { waypoints: [[2420, 1700]] });
    go(BARING, '18:31', [2395, 1648], 185, { state: 'holding', confidence: ESTIMATED });
    go(L5_LTCOY, '18:22', [2505, 1895], 180, { state: 'surrendered', formation: 'column', men: 25, morale: 0, confidence: REC, note: 'The men cut off in the garden lay down their arms (number estimated)' });
    b.kf(L5_LTCOY, '18:32', { men: 0, confidence: ESTIMATED, src: sib, note: 'The prisoners are taken to the rear (not shown)' });
    // the 13e Léger holds the farm; Donzelot's second brigade spreads its skirmishers up to the crest
    go(DONZ1, '18:22', [2440, 1885], 80, { state: 'engaged', formation: 'column', men: 1400 });
    go(DONZ1, '18:23', [2440, 1885], 80, { confidence: ESTIMATED });
    go(DONZ1, '18:24', w.g.at('lhs-yard'), 0, { formation: 'garrison', state: 'engaged', men: 1390, note: 'La Haye Sainte in French hands; its walls and windows filled with tirailleurs who fire into the Allied squares above' });
    hold(DONZ2, '18:22', { src: sib });
    go(DONZ2, '18:30', [2640, 1760], 350, { formation: 'open-order', state: 'engaged', men: 1380, waypoints: [[2600, 1980]], note: 'Skirmishers swarm up to the sandpit and the knoll and onto the crest of the Allied position, within 100 yards of Kempt and the Hanoverians' });
    loss(DONZ2, '19:00', 1300);
    loss(DONZ2, '19:30', 1240);
    loss(DONZ1, '19:00', 1340);
    loss(DONZ1, '19:30', 1300);
    // guns brought up to the sandpit by the chaussée: case shot at short range into Alten's squares
    hold(DONZ_ART, '18:20', { src: sib });
    b.march(DONZ_ART, '18:20', '18:38', [[3540, 2300], [3540, 2150], [3000, 2100], [2760, 1880], [2640, 1850]], { facing: 350, state: 'engaged', confidence: ESTIMATED, note: 'Guns are run up to the knoll and the sandpit and open with case shot on the squares at a hundred yards. Siborne does not say which battery: Donzelot\'s divisional battery is a stand-in' }, { src: sib });
    for (const id of ['br-5div-8bde', ROSS]) loss(id, '19:30', id === ROSS ? 150 : 1650);
  }

  // ================================================================ Ompteda's attack
  function ompteda(): void {
    hold(L5, '18:32', { src: sib });
    form(L5, '18:33', 'line', { facing: 175, state: 'engaged', note: 'The Prince of Orange orders Ompteda to deploy the 5th Line and attack the French near the farm' });
    go(L5, '18:36', [2425, 1800], 175, { state: 'engaged', note: 'The battalion advances in line and drives the tirailleurs back towards the garden hedge' });
    // a regiment of cuirassiers, hidden in the hollow, takes it in flank
    hold(VIAL, '18:20', { src: sib });
    set(VIAL, '18:21', 'holding', { facing: 0, confidence: ESTIMATED });
    go(VIAL, '18:33', [2345, 2150], 0, { state: 'marching', formation: 'column', confidence: ESTIMATED });
    go(VIAL, '18:37', [2345, 1890], 30, { waypoints: [[2345, 1980]] });
    melee(VIAL, '18:38', [2345, 1890], [L5], { men: 680, note: "Siborne names only 'cuirassiers': Vial's brigade here is a reconstruction" });
    melee(L5, '18:38', [2425, 1800], [VIAL], { men: 300, note: 'Cuirassiers fall on the flank of the line: the battalion is cut to pieces and Ompteda is killed (documented; men and the spot drawn are reconstructed)' });
    melee(L5, '18:41', [2425, 1800], [VIAL], { men: 160, confidence: ESTIMATED });
    melee(VIAL, '18:41', [2345, 1890], [L5], { men: 650, confidence: ESTIMATED });
    go(L5, '18:42', [2410, 1745], 0, { state: 'routed', formation: 'column', men: 150, morale: 10 });
    go(L5, '18:46', [2385, 1690], 180, { state: 'rallying', note: 'The survivors, with the stragglers who come in, rally behind the crest (number estimated)' });
    set(L5, '18:52', 'holding', { confidence: ESTIMATED });
    go(VIAL, '18:42', [2345, 1900], 190, { state: 'wavering', note: 'Fired into by the Hanoverian squares, the cuirassiers draw off' });
    go(VIAL, '18:45', [2345, 1980], 180, { state: 'rallying' });
    go(VIAL, '18:52', [2345, 2160], 0, { state: 'holding', men: 640 });
  }

  // ================================================================ the crisis in the centre
  function centre(): void {
    // Halkett and Kielmansegge stand in square under case shot and skirmishers' fire
    loss(HALKETT, '18:30', 1800);
    loss(HALKETT, '19:00', 1650);
    loss(HALKETT, '19:30', 1520);
    loss(KIELM_MAIN, '18:30', 2280);
    loss(KIELM_MAIN, '19:00', 2080);
    loss(KIELM_MAIN, '19:30', 1920);
    loss(LT1, '19:00', 270);
    loss(L8, '19:00', 280);
    loss('br-3div-art-cleeves', '19:00', 190);
    loss('br-3div-art-lloyd', '19:00', 300);
    // Wellington brings the Brunswick line battalions across into the gap between Halkett and Kielmansegge
    hold(BW_LINE, '18:43', { src: sib });
    b.march(BW_LINE, '18:43', '18:58', [[1830, 1880], [1870, 1640], [2105, 1640], [2105, 1720]],
      { facing: 180, state: 'engaged', formation: 'column', men: 1420, confidence: REC, note: "Into the interval between Halkett's and Kielmansegge's squares (position reconstructed)" },
      { formation: 'column', src: sib, note: "Wellington brings the Brunswick battalions from the right towards the centre, where Alten's line is broken by the loss of Ompteda's brigade" });
    set(BW_LINE, '19:02', 'wavering', { men: 1380, morale: 30, note: "Under the case shot and the tirailleurs' fire at close range the young Brunswickers give way" });
    set(BW_LINE, '19:04', 'rallying', { note: 'The Duke rallies them in person' });
    set(BW_LINE, '19:08', 'engaged', { morale: 50 });
    loss(BW_LINE, '19:30', 1300);
    // Kruse's Nassauers come up behind the gap (positions estimated)
    for (const id of [NASSAU_1, NASSAU_2]) b.detach(id, '18:57');
    b.march(NASSAU_1, '18:58', '19:12', [[1600, 1550], [1900, 1550], [1990, 1600]],
      { facing: 180, state: 'holding', confidence: ESTIMATED, note: "Kruse's Nassauers are brought up into the second line behind Halkett and Kielmansegge (position estimated)" }, { src: sib });
    b.march(NASSAU_2, '19:00', '19:20', [[1294, 1530], [1990, 1530], [2095, 1560]],
      { facing: 180, state: 'holding', confidence: ESTIMATED }, { src: sib });
    // Vandeleur and Vivian, freed on the left by the Prussians' approach, ride to the centre (Siborne)
    hold(VANDELEUR, '19:04', { src: sib });
    b.march(VANDELEUR, '19:04', '19:22', [[3360, 1150], [3000, 1100], [2800, 1080], [2450, 1130], [2330, 1250], [1960, 1250]],
      { facing: 180, state: 'holding', formation: 'column' },
      { formation: 'column', src: sib, note: 'Vandeleur follows Vivian towards the centre once the Prussians come up on the left (time reconstructed)' });
    hold(VIVIAN, '19:08', { src: sib });
    b.march(VIVIAN, '19:08', '19:28', [[3500, 1080], [2800, 1080], [2450, 1130], [2330, 1250], [2180, 1250]],
      { facing: 180, state: 'holding', formation: 'column' },
      { formation: 'column', src: sib, note: "Vivian, seeing Zieten's cavalry coming up on the left, moves his hussars to the centre on his own responsibility (Siborne); time reconstructed" });
  }

  // ================================================================ the right: Adam forward, Hew Halkett behind
  function rightWing(): void {
    hold(ADAM, '18:04', { src: sib });
    b.march(ADAM, '18:04', '18:20', [[1300, 2170]],
      { facing: 165, state: 'holding', formation: 'square', note: "Lord Hill brings Adam's brigade (52nd, 71st, 2/95th, 3/95th) forward to the crest above the Hougoumont inclosures, in squares, under a heavy fire of skirmishers (Siborne places the move after the third cavalry attack; time reconstructed)" },
      { formation: 'column', src: sib });
    loss(ADAM, '19:00', 2850);
    loss(ADAM, '19:30', 2800);
    hold(HEW_HALKETT, '18:30', { src: sib });
    b.march(HEW_HALKETT, '18:30', '18:50', [[985, 1500], [1000, 1760]],
      { facing: 165, state: 'holding', confidence: ESTIMATED, note: "Hew Halkett's Hanoverian Landwehr brigade moves up in support of the right, behind Adam (position estimated)" }, { src: sib });
  }


  // ================================================================ Plancenoit
  function plancenoit(): void {
    // Subervie's cavalry draws back west of the village to clear the fighting (estimated)
    for (const [id, pos] of [[SUB1, [3650, 3450]], [SUB2, [3480, 3590]]] as [string, Vec][]) {
      hold(id, '18:02', { src: sh });
      b.march(id, '18:02', '18:12', [pos], { facing: 70, state: 'holding', formation: 'line', confidence: ESTIMATED }, { formation: 'column', src: sh });
    }
    // Hiller's 16th Brigade storms the village
    go(P16, '18:12', PL_EAST, 270, { state: 'engaged', men: 5600, src: hof, note: "Hiller's columns storm Plancenoit and take the churchyard (Hofschröer); Siborne has the village still unoccupied before the attack. The brigade leaf is drawn on the open lane east of the church" });
    go(P16, '18:20', PL_NORTH, 270, { state: 'engaged', men: 5450, src: hof, confidence: ESTIMATED, waypoints: [[3960, 3800]] });
    // Ryssel's 14th Brigade follows up on Hiller's left rear
    hold(P14, '18:04', { src: sh });
    b.march(P14, '18:04', '18:44', [[5470, 3260], [5600, 3330], [5640, 3420], [5550, 3650], [5000, 3750], [4420, 3900]],
      { facing: 265, state: 'holding', src: hof, note: "Ryssel's 14th Brigade comes up behind Hiller (time reconstructed)" }, { src: hof });

    // Duhesme's Young Guard sent from the reserve (~18:15)
    hold(YG2, '18:14', { src: sib });
    b.march(YG2, '18:14', '18:40', [[2790, 4185], [3050, 4185], [3350, 3860], [3650, 3860]],
      { facing: 90, state: 'marching', formation: 'column' }, { src: sib, note: "Napoleon sends Duhesme's Young Guard, eight battalions, to retake Plancenoit" });
    hold(YG1, '18:17', { src: sib });
    b.march(YG1, '18:17', '18:42', [[2560, 4185], [3050, 4185], [3350, 3780], [3600, 3770]],
      { facing: 90, state: 'marching', formation: 'column' }, { src: sib });
    // the Young Guard drives the Prussians out
    go(P16, '18:44', PL_NORTH, 270, { state: 'wavering', men: 5100, morale: 35, src: hof, note: 'The Young Guard falls on the village: Hiller is driven out of the churchyard and the houses' });
    go(P16, '18:50', [4250, 3760], 270, { state: 'rallying', src: hof, waypoints: [[3960, 3780]] });
    set(P16, '18:54', 'holding', { morale: 45, src: hof });
    go(YG1, '18:48', [3700, 3778], 90, { state: 'engaged', men: 2200, src: sib });
    go(YG1, '18:52', PL_NORTH, 90, { state: 'engaged', men: 2100, src: sib, confidence: ESTIMATED });
    go(YG2, '18:48', PL_WEST, 90, { state: 'engaged', men: 1880, src: sib, confidence: ESTIMATED, note: 'The second brigade takes the houses west of the church' });
    loss(YG2, '18:52', 1820);
    // Hiller and Ryssel storm it again (~19:00) and win most of the village back
    set(YG2, '18:56', 'wavering', { men: 1700, morale: 30, note: 'Outflanked as the Prussians come on again, the Young Guard gives way' });
    b.march(YG2, '18:56', '19:02', [[3450, 3870]], { facing: 90, state: 'rallying', men: 1550 }, { state: 'routed', src: sib });
    set(YG1, '18:59', 'wavering', { men: 1900, morale: 30 });
    b.march(YG1, '18:59', '19:03', [[3760, 3680], [3620, 3600]], { facing: 90, state: 'rallying', men: 1800 }, { state: 'routed', src: sib });
    set(YG1, '19:12', 'holding', { morale: 40, confidence: ESTIMATED });
    set(YG2, '19:12', 'holding', { morale: 40, confidence: ESTIMATED });
    go(P16, '18:58', [4250, 3760], 270, { state: 'marching', src: hof });
    go(P14, '18:57', [4420, 3900], 265, { state: 'marching', src: hof });
    go(P16, '19:05', [3880, 3770], 270, { state: 'engaged', men: 4800, src: hof, note: 'Hiller and Ryssel attack again with every battalion they have: the Young Guard is driven out of most of the village' });
    go(P14, '19:04', [4005, 3885], 270, { state: 'engaged', men: 6600, src: hof });

    // two Old Guard battalions clear the village with the bayonet (~19:10)
    const ogNote = "1/2e Chasseurs (Pelet) and 1/2e Grenadiers, under Morand, are sent; the 2nd battalions stay with the reserve. Their presence is documented; strengths, routes and positions are reconstructed";
    b.detach(OG_CHASS, '18:44');
    b.detach('fr-guard-chass-2-2', '18:44'); // own track from here: the 2nd battalion stays with the reserve at battalion strength
    b.march(OG_CHASS, '18:44', '19:08', [[2595, 3965], [2595, 3780], [3680, 3780], [3740, 3680], [3900, 3680]], { facing: 90, state: 'marching' }, { formation: 'column', src: sib, note: ogNote });
    b.detach(OG_GREN, '18:48');
    b.detach('fr-guard-gren-2-2', '18:48');
    b.march(OG_GREN, '18:48', '19:08', [[2360, 3965], [2360, 3780], [3380, 3790], [3680, 3772]], { facing: 90, state: 'marching' }, { formation: 'column', src: sib });
    melee(OG_GREN, '19:10', OG_GREN_FIGHT, [P16], { men: 550, note: 'In column of attack, drums beating, without firing a shot: the Old Guard clears the churchyard and the streets with the bayonet (documented by Hofschröer and Siborne; men and the spot drawn are reconstructed)' });
    melee(P16, '19:10', [3880, 3770], [OG_GREN, OG_CHASS], { men: 4700, src: hof });
    melee(OG_CHASS, '19:09', OG_CHASS_FIGHT, [P14, P16], { men: 535 });
    melee(OG_CHASS, '19:10', OG_CHASS_FIGHT, [P14, P16], { men: 530, confidence: ESTIMATED });
    melee(P14, '19:10', [4005, 3885], [OG_CHASS], { men: 6500, src: hof });
    melee(OG_GREN, '19:16', OG_GREN_FIGHT, [P16], { men: 505, confidence: ESTIMATED });
    melee(P16, '19:16', [3880, 3770], [OG_GREN, OG_CHASS], { men: 4100, confidence: ESTIMATED, src: hof });
    melee(OG_CHASS, '19:16', OG_CHASS_FIGHT, [P14, P16], { men: 485, confidence: ESTIMATED });
    melee(P14, '19:16', [4005, 3885], [OG_CHASS], { men: 6000, confidence: ESTIMATED, src: hof });
    go(P16, '19:17', [4100, 3720], 270, { state: 'routed', morale: 15, src: hof, note: 'The Prussians are driven out of Plancenoit and pursued some 600 yards' });
    go(P14, '19:17', [4250, 3900], 270, { state: 'routed', morale: 20, src: hof });
    go(P16, '19:21', [4380, 3700], 270, { state: 'rallying', men: 4000, src: hof });
    go(P14, '19:21', [4480, 3920], 270, { state: 'rallying', men: 5900, src: hof });
    set(P16, '19:28', 'holding', { morale: 40, src: hof, confidence: ESTIMATED });
    set(P14, '19:28', 'holding', { morale: 45, src: hof, confidence: ESTIMATED });
    go(OG_GREN, '19:18', PL_NORTH, 90, { state: 'engaged', formation: 'column', men: 495 });
    go(OG_CHASS, '19:18', PL_EAST, 90, { state: 'engaged', formation: 'column', men: 475 });
    set(OG_GREN, '19:26', 'holding', { confidence: ESTIMATED, note: 'The Guard battalions halt and hold the village; the Young Guard re-occupies the houses behind them' });
    set(OG_CHASS, '19:26', 'holding', { confidence: ESTIMATED });
  }


  // ================================================================ Lobau and Domon fall back; Bülow's right presses on
  function lobau(): void {
    for (const [id, pos] of LOBAU) {
      hold(id, '18:30', { src: sh });
      go(id, '18:50', pos, 75, { state: 'engaged', src: sh, confidence: ESTIMATED, note: id === LOBAU[0]![0] ? "Lobau, outflanked by Plancenoit, gives ground step by step towards the Charleroi road under the fire of Bülow's guns" : undefined });
      loss(id, '19:30', b.last(id)!.men - 330, sh);
    }
    hold(P15, '18:20', { src: sh });
    go(P15, '18:40', [5060, 2060], 260, { state: 'engaged', men: 5600, src: hof, confidence: ESTIMATED, note: "Losthin's 15th Brigade presses on from Frischermont towards Lobau's left (position estimated)" });
    loss(P13, '19:00', 6100, hof);
  }


  // ================================================================ Zieten
  function zieten(): void {
    const enter = (id: string, t0: string, t1: string, path: Vec[], facing: number, formation: Formation, k: KfIn = {}) => {
      go(id, t0, OHAIN_EDGE, 215, { formation, state: 'marching', confidence: ESTIMATED, src: hof, ...k });
      b.march(id, t0, t1, path, { facing, state: 'holding', formation, src: hof }, { formation, src: hof });
    };
    enter(STEINMETZ, '19:00', '19:24', [OHAIN_ROAD, [4500, 900], [4450, 1250], [4450, 1650]], 180, 'column', { note: "Zieten's advance guard (Steinmetz's 1st Brigade) comes down the Ohain road; Müffling has steered it to Wellington's left (time reconstructed: Hofschröer has the head near Smohain about 19:00-19:30)" });
    set(STEINMETZ, '19:25', 'engaged', { src: hof, note: 'The head of the column is down between La Haie and Smohain, its skirmishers in the hedges towards Papelotte (position reconstructed)' });
    go(STEINMETZ, '19:30', [4450, 1690], 185, { state: 'engaged', men: 5950, src: hof, confidence: ESTIMATED });
    enter(Z_ART, '19:05', '19:25', [OHAIN_ROAD, [4330, 950], [4250, 1250]], 190, 'battery');
    set(Z_ART, '19:26', 'engaged', { src: hof, note: "The Prussian guns open on Durutte's men by Papelotte" });
    enter(Z_HORSE, '19:08', '19:29', [OHAIN_ROAD, [4100, 950], [3990, 1150]], 180, 'battery', { note: "Zieten's horse batteries come up on the heights by the Ohain road (position estimated)" });
    enter(TRESKOW, '19:12', '19:28', [OHAIN_ROAD, [4750, 900]], 200, 'column');
    enter(LUTZOW, '19:16', '19:30', [[5000, 400], [4950, 700]], 200, 'column');
    // Durutte's right is pushed back from before Papelotte
    hold(DUR_R, '19:26', { src: sh });
    set(DUR_R, '19:27', 'wavering', { men: 1500, morale: 35, src: sh, confidence: REC, note: "Under the fire of Zieten's guns, with Prussian columns coming down past Smohain on its flank, Durutte's right begins to give ground" });
    go(DUR_R, '19:30', [4040, 2030], 40, { state: 'engaged', men: 1470, morale: 40, src: sh });
  }


  // ================================================================ events
  function events(): void {
    b.event('18:02', "Ney, ordered by Napoleon to take La Haye Sainte at any cost, sends in Donzelot's division with the 13e Léger at its head and a company of sappers.", [DONZ1, DONZ2, BARING], 'documented', sib);
    b.event('18:12', "Hiller's 16th Brigade storms Plancenoit in three columns and takes the churchyard, in the French right rear.", [P16], 'documented', hof);
    b.event('18:15', 'In La Haye Sainte the rifle ammunition is gone. The garrison holds the doors and loopholes with the bayonet while the French fire the barn again and climb onto the roofs.', [BARING, L5_LTCOY, DONZ1], 'documented', sa);
    b.event('18:15', "Napoleon sends Duhesme's Young Guard, eight battalions, to retake Plancenoit.", [YG1, YG2], 'documented', sib);
    b.event('18:18', 'La Haye Sainte falls. The French force the gateway; Baring orders the survivors back through the house into the garden, where many are bayoneted or taken. Baring gets back to the main line with 42 men of about 400.', [BARING, L5_LTCOY, DONZ1], 'documented', sa);
    b.event('18:20', "Hill brings Adam's brigade forward to the crest above the Hougoumont inclosures, where it stands in squares under the skirmishers' fire.", [ADAM], 'reconstructed', sib);
    b.event('18:30', "The crisis of the centre. The French run guns up to the knoll and the sandpit by La Haye Sainte and fire case shot into Alten's squares at a hundred yards; their skirmishers reach the crest. Halkett's and Kielmansegge's squares melt away where they stand.", [DONZ_ART, DONZ2, DONZ1, HALKETT, KIELM_MAIN], 'documented', sib);
    b.event('18:38', "The Prince of Orange orders Ompteda to deploy the 5th Line KGL and drive the French from the garden. The battalion advances in line and French cuirassiers ride it down. Ompteda is killed; the 5th Line is all but destroyed.", [L5, VIAL], 'documented', sib);
    b.event('18:45', 'The Young Guard retakes Plancenoit and drives Hiller out of the churchyard.', [YG1, YG2, P16], 'documented', hof);
    b.event('18:45', 'Alten is badly wounded; Kielmansegge takes command of the 3rd Division. Ompteda\'s brigade is a remnant, and the line between the chaussée and Halkett is broken.', [KIELM_MAIN, HALKETT, LT1, L8, L5], 'reconstructed', sib);
    b.event('18:58', "Wellington brings the Brunswick line battalions into the gap between Halkett and Kielmansegge. Under the fire they give way; the Duke rallies them in person. Kruse's Nassauers are brought up behind them.", [BW_LINE, NASSAU_1, NASSAU_2], 'reconstructed', sib);
    b.event('19:00', "Hiller and Ryssel's 14th Brigade storm Plancenoit again and drive the Young Guard out of most of the village.", [P16, P14, YG1, YG2], 'documented', hof);
    b.event('19:00', "Zieten's advance guard reaches the field by the Ohain road. Müffling, Wellington's Prussian liaison, persuades Zieten to come to the Allied left rather than join Bülow.", [STEINMETZ], 'documented', sh);
    b.event('19:05', 'Vivian and Vandeleur, freed by the Prussians coming up on the left, move their light cavalry brigades behind the centre.', [VIVIAN, VANDELEUR], 'reconstructed', sib);
    b.event('19:10', 'Two Old Guard battalions, the 1st of the 2e Grenadiers and the 1st of the 2e Chasseurs (Morand; Pelet), go into Plancenoit with the bayonet, drums beating, without firing a shot. In some twenty minutes they clear the village and throw the Prussians back some 600 yards; the Young Guard re-occupies it.', [OG_GREN, OG_CHASS, P16, P14, YG1, YG2], 'documented', hof);
    b.event('19:27', "Zieten's leading troops come down between La Haie and Smohain towards Papelotte; his guns open and Durutte's right begins to give ground. In the dusk and smoke Prussian guns and skirmishers fire on Prince Bernhard's Nassauers about Smohain, taking their uniforms for French, and drive them out before the mistake is found (not drawn: where and by which units is not clear).", [STEINMETZ, Z_ART, DUR_R, 'nl-2div-2bde-oranjenassau-2', 'nl-2div-2bde-oranjenassau-1'], 'reconstructed', hof);
    b.event('19:30', "Lobau's VI Corps, outflanked by Plancenoit and pressed by Bülow's 13th and 15th Brigades, has fallen back towards the chaussée.", [...LOBAU.map(([id]) => id), P13, P15], 'documented', sh);
  }
}
