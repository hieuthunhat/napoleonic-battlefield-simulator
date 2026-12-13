/**
 * Phase 5, 19:30-21:30: the attack of the Middle Guard, its repulse, the general advance and the French collapse.
 *
 * - Adam's brigade is split into its four battalions (OOB). Their tracks up to 19:30 are copied from the brigade's
 *   with fixed offsets (explodeAdam), so earlier phases are unchanged in substance.
 * - Chassé's 3rd Netherlands Division comes on from Braine-l'Alleud (west edge) from 19:00: Detmers behind the
 *   gap between Maitland and Halkett, d'Aubremé and Lux further back, Krahmer's horse battery into the line.
 * - The Middle Guard, by battalion: 1/3e and 4e Grenadiers, 1/3e and 2/3e Chasseurs and the two battalions of
 *   the 4e Chasseurs go up between Hougoumont and La Haye Sainte in échelon, the right leading; 2/3e Grenadiers
 *   stays in square in reserve. The Grenadiers are checked by Halkett, the Brunswickers and Krahmer's case and
 *   charged by Detmers; the Chasseurs are broken by Maitland's Guards and by the 52nd wheeling onto their flank.
 * - Zieten's 1st Brigade comes down on Durutte (19:50, "trahison"); the panic runs from the east along d'Erlon's
 *   line and from the front to the rear. The Allied line goes forward at 20:06, the cavalry first.
 * - The French collapse (frenchCollapse): the six Old Guard battalions in reserve form square beside the chaussée,
 *   never on it: two south of La Belle Alliance, one each side of the road, which fall back towards Rossomme at
 *   20:24-20:30; the 1er Grenadiers west of Rossomme; the 1er Chasseurs east of the road. The two Old Guard
 *   battalions leave Plancenoit in column and halt east of the road near the map's south edge. The grand-battery
 *   guns the advance reaches are taken with what is left of their crews; a few brigades caught between the British
 *   and Bülow are taken. Every other French leaf (the Guard reserve batteries and the horse battery that went up
 *   with the attack among them) routs. Each flight is routed on a 40 m grid round the farms, the squares and the
 *   prisoners, with ground more than 200 m off the chaussée (south of La Belle Alliance) costing more, and timed
 *   (start delayed up to 45 min, or up to 12 min earlier than the panic front) so that it keeps clear of every
 *   Allied and Prussian figure, of the formed French and of those not yet gone, all measured as the sanity check
 *   draws them. Fugitives of two flights may mingle (the sanity check's routed-flight exemption, R32). No unit
 *   ever leaves the map (R33): the fugitives pile up, still routed, just inside its south edge on the Genappe
 *   road, and the pursuit halts inside it.
 * - The Prussians: Pirch's 5th Brigade and Bülow storm Plancenoit for the last time; the Young Guard is broken
 *   and its last men taken; Pirch's 5th Brigade pushes on west towards Rossomme and the chaussée; Gneisenau's
 *   cavalry takes up the pursuit past Plancenoit towards the Maison du Roi.
 * - A Guard horse battery goes up with the échelon and unlimbers in the interval behind the leading Grenadiers.
 * - The famous words ("Now, Maitland", "La Garde meurt...") are tradition and labelled so; the place where
 *   Wellington met Blücher is disputed and both places are given.
 */
import { ESTIMATED, type KfIn } from '../lib/builder';
import { forward, right, type Vec } from '../lib/geo';
import type { Formation, UnitState } from '../../../src/data/schema';
import { flattenOob } from '../../../src/data/validate';
import { placeFigures } from '../../../src/sim/figures';
import { TrackSource } from '../../../src/sim/track';
import { MEN_PER_FIGURE } from '../lib/layout';
import { src, type Waterloo } from './common';

// ---------------------------------------------------------------- unit ids
const ADAM = 'br-2div-3bde';
const A52 = 'br-2div-3bde-52';
const A71 = 'br-2div-3bde-71';
const A2_95 = 'br-2div-3bde-2-95';
const A3_95 = 'br-2div-3bde-3-95';
const GDS2 = 'br-1div-1bde-1gds-2';
const GDS3 = 'br-1div-1bde-1gds-3';
const GDS_LT = 'br-1div-1bde-ltcoys';
const HALKETT = 'br-3div-5bde';
const MERCER = 'al-cav-art-mercer';
const KUHLMANN = 'br-1div-art-kuhlmann';
const CLEEVES = 'br-3div-art-cleeves';
const ARENTS = 'br-cav-3bde';
const DETMERS = 'nl-3div-1bde';
const AUBREME = 'nl-3div-2bde';
const KRAHMER = 'nl-3div-art-krahmer';
const LUX = 'nl-3div-art-lux';
const HEW_HALKETT = 'br-2div-3hanbde';
const KIELM_MAIN = 'br-3div-1hanbde-main';
const BW_LINE = 'bw-2bde';
const VANDELEUR = 'br-cav-4bde';
const VIVIAN = 'br-cav-6bde';
const KEMPT = 'br-5div-8bde';
const PACK = 'br-5div-9bde';
const LAMBERT = 'br-6div-10bde';
const BEST = 'br-6div-4hanbde';
const VINCKE = 'br-5div-5hanbde';

const VIAL = 'fr-ivcav-14div-2bde';
/** The Middle Guard battalions of the attack, right (east) to left, and the 2/3e Grenadiers kept back in square. */
const G31 = 'fr-guard-gren-3-1';
const G4 = 'fr-guard-gren-4';
const C31 = 'fr-guard-chass-3-1';
const C32 = 'fr-guard-chass-3-2';
const C41 = 'fr-guard-chass-4-1';
const C42 = 'fr-guard-chass-4-2';
const G32 = 'fr-guard-gren-3-2';
/** the Guard horse battery that goes up with the attack, and where it unlimbers (estimated) */
const HGUN = 'fr-guard-hcav-art2';
const HGUN_AT: Vec = [2050, 2060];
const YG1 = 'fr-guard-yg-1bde';
const YG2 = 'fr-guard-yg-2bde';

const STEINMETZ = 'pr-i-1bde';
const TRESKOW = 'pr-i-cav-treskow';
const LUTZOW = 'pr-i-cav-lutzow';
const P13 = 'pr-iv-13bde';
const P14 = 'pr-iv-14bde';
const P15 = 'pr-iv-15bde';
const P16 = 'pr-iv-16bde';
const SYDOW = 'pr-iv-cav-sydow';
const SCHWERIN = 'pr-iv-cav-schwerin';
const PII_5 = 'pr-ii-5bde';
const PII_5A = 'pr-ii-art-5bde';
const PII_6 = 'pr-ii-6bde';
const PII_6A = 'pr-ii-art-6bde';
/** Old Guard battalions still with the reserve south of La Belle Alliance */
const OG_RESERVE = ['fr-guard-gren-1-1', 'fr-guard-gren-1-2', 'fr-guard-chass-1-1', 'fr-guard-chass-1-2'];

/** Adam's battalions, drawn as a compact block of the brigade's track (phases 1-4) until they act alone. */
const ADAM_BLOCK: Record<string, { column: Vec; square: Vec }> = {
  [A52]: { column: [0, -45], square: [-55, -30] },
  [A71]: { column: [0, 0], square: [45, -30] },
  [A2_95]: { column: [0, 35], square: [-45, 60] },
  [A3_95]: { column: [0, -78], square: [50, 50] },
};

export function phase5(w: Waterloo): void {
  const { b } = w;
  const sib = src('siborne');
  const sh = src('sibHof');
  const REC = 'reconstructed' as const;
  const DOC = 'documented' as const;
  /** the map: no unit is ever placed beyond it (fugitives pile up on its south edge) */
  const { widthM: W, heightM: H } = b.meta.extent;

  const go = (id: string, t: string, pos: Vec, facing: number, k: KfIn = {}) =>
    b.kf(id, t, { pos, facing, confidence: REC, src: sib, ...k });
  const set = (id: string, t: string, state: UnitState, k: KfIn = {}) => b.kf(id, t, { state, confidence: REC, src: sib, ...k });
  const hold = (id: string, t: string, k: KfIn = {}) => {
    const l = b.last(id, t);
    if (l && b.minutes(l.t) === b.minutes(t)) return;
    b.hold(id, t, k);
  };
  const form = (id: string, t: string, formation: Formation, k: KfIn = {}) => b.kf(id, t, { formation, confidence: REC, src: sib, ...k });
  const march = (id: string, t0: string, t1: string, path: Vec[], facing: number, state: UnitState, k: KfIn = {}, move: KfIn = {}) =>
    b.march(id, t0, t1, path, { facing, state, src: sib, ...k }, { src: sib, ...move });

  explodeAdam();
  detachGuard();
  chasse();
  guardAttack();
  repulse();
  zieten();
  plancenoit();
  // the Allied and Prussian advance first: the French flights are then timed and routed round it
  alliedAdvance();
  prussians();
  frenchCollapse();
  events();
  b.holdAll('21:30');

  // ---------------------------------------------------------------- Adam's brigade per battalion
  /**
   * Adam's brigade was one leaf in the OOB until this phase; it is now split into its four battalions. Its
   * brigade track (phases 1-4) is kept as the parent's track, and each battalion gets its own copy of it with a
   * fixed offset in the brigade's frame (a compact block, instead of the renderer's spread of children across the
   * frontage, which would push the outer battalions into Grant's and the Brunswick cavalry).
   */
  function explodeAdam(): void {
    const kfs = b.keyframes(ADAM);
    const men = b.node(ADAM).men;
    for (const [id, off] of Object.entries(ADAM_BLOCK)) {
      const share = b.node(id).men / men;
      for (const k of kfs) {
        const o = k.formation === 'square' ? off.square : off.column;
        const at = (p: Vec | readonly number[]): Vec => {
          const r = right(k.facing);
          const f = forward(k.facing);
          return [p[0]! + r[0] * o[0] - f[0] * o[1], p[1]! + r[1] * o[0] - f[1] * o[1]];
        };
        b.kfAt(id, b.minutes(k.t), {
          pos: at(k.pos),
          facing: k.facing,
          formation: k.formation,
          state: k.state,
          men: k.men * share,
          morale: k.morale,
          confidence: k.confidence,
          src: [...k.sourceRefs],
          waypoints: k.waypoints?.map((p) => at(p)),
          note: k.note,
        });
      }
    }
  }

  // ---------------------------------------------------------------- the Guard battalions get their own tracks
  function detachGuard(): void {
    for (const id of [G31, G32, C31, C32, C41, C42, ...OG_RESERVE]) b.detach(id, '19:30');
  }

  // ---------------------------------------------------------------- Chassé's division comes to the centre
  function chasse(): void {
    const road = (y: number): Vec[] => [[600, y], [1500, y]];
    const enterW = (id: string, t: string, facing: number, formation: Formation) =>
      b.kf(id, t, { pos: [0, 1300], facing, formation, state: 'marching', confidence: ESTIMATED, src: sib });
    enterW(KRAHMER, '19:00', 180, 'battery');
    b.march(KRAHMER, '19:00', '19:52', [...road(1300), [1880, 1320], [1880, 1830], [1900, 1890]], { facing: 190, state: 'holding', src: sib, note: "Krahmer de Bichin's horse battery comes up between Maitland's Guards and Halkett (position reconstructed)" }, { src: sib });
    enterW(DETMERS, '19:06', 90, 'column');
    b.march(DETMERS, '19:06', '19:49', [...road(1300), [1790, 1300], [1790, 1640]], { facing: 180, state: 'holding', src: sib, note: "Chassé's 3rd Netherlands Division, brought from Braine-l'Alleud, comes up behind the right centre; Detmers' brigade halts behind the gap between Maitland's Guards and Halkett (route and times reconstructed)" }, { src: sib });
    enterW(AUBREME, '19:13', 90, 'column');
    b.march(AUBREME, '19:13', '19:47', [...road(1300), [1480, 1430]], { facing: 180, state: 'holding', src: sib, note: "D'Aubremé's brigade halts in second line behind the Guards (position reconstructed)" }, { src: sib });
    enterW(LUX, '19:22', 180, 'battery');
    b.march(LUX, '19:22', '19:48', [[600, 1300], [1250, 1300], [1250, 1380]], { facing: 180, state: 'holding', src: sib }, { src: sib });
  }

  // ---------------------------------------------------------------- the attack of the Middle Guard
  function guardAttack(): void {
    // the Allied right centre makes ready
    march(ARENTS, '19:31', '19:36', [[1700, 1420]], 185, 'holding', { confidence: ESTIMATED });
    b.march(GDS_LT, '19:31', '19:35', [[1480, 1880], [1520, 1800]], { facing: 190, state: 'holding', src: sib });
    hold(GDS2, '19:36');
    hold(GDS3, '19:36');
    form(GDS2, '19:42', 'line', { pos: [1585, 1860], facing: 190, note: "Wellington has Maitland's Guards lie down behind the crest, in line four deep" });
    form(GDS3, '19:42', 'line', { pos: [1705, 1862], facing: 190 });
    march(MERCER, '19:31', '19:39', [[1625, 1950], [1625, 1800], [1530, 1690]], 190, 'holding', { confidence: ESTIMATED, note: 'Drawn back behind the Guards so the attack can be drawn clear of the guns (position estimated)' });
    march(KUHLMANN, '19:31', '19:38', [[1800, 1990], [1800, 1780], [1650, 1700]], 190, 'holding', { confidence: ESTIMATED });
    march(CLEEVES, '19:34', '19:44', [[2230, 1950]], 195, 'engaged', { confidence: ESTIMATED });
    march(VIAL, '19:31', '19:36', [[2300, 2330]], 0, 'holding', { confidence: ESTIMATED });

    // up the valley west of La Belle Alliance in one file of battalion columns, then inclining left in échelon
    const LANE: Vec[] = [[2480, 3760], [2480, 2260]];
    const SPEED = 105;
    const order: [string, Vec[], Vec, number][] = [
      [G31, [], [2110, 1960], 345],
      [G4, [], [1990, 1995], 345],
      [C31, [], [1705, 1940], 345],
      [C32, [], [1590, 1955], 345],
      [C41, [[1760, 2220]], [1505, 2108], 330],
      [C42, [[1760, 2240]], [1420, 2135], 320],
      [G32, [[2480, 2430]], [2380, 2420], 330],
    ];
    order.forEach(([id, via, halt, facing], i) => {
      const p0 = b.last(id, '19:30')!.pos as Vec;
      const atLane = b.minutes('19:32') + i + (id === G32 ? 1 : 0);
      const t0 = Math.max(b.minutes('19:30'), Math.round(atLane - pathLen([p0, LANE[0]!]) / SPEED));
      const path = id === G32 ? [LANE[0]!, ...via, halt] : [...LANE, ...via, halt];
      const t1 = atLane + Math.round(pathLen([LANE[0]!, ...path.slice(1)]) / SPEED);
      const arrive: KfIn & { facing: number; state: UnitState } = id === G32
        ? { facing, state: 'holding', formation: 'square', confidence: REC, src: sib, note: 'The 2/3e Grenadiers are left in square on the slope as a reserve for the attack (position reconstructed)' }
        : { facing, state: 'engaged', confidence: REC, src: sib };
      b.march(id, b.isoAt(t0), b.isoAt(t1), path, arrive, { formation: 'column', src: sib });
    });
    // a Guard horse battery goes up with the échelon, on the chaussée side of the battalions' lane, and unlimbers in
    // the interval behind the 1/3e and the 4e Grenadiers once the Chasseurs have passed behind them (which battery,
    // its route and position are estimated)
    march(HGUN, '19:40', '19:56', [[2450, 3790], [2580, 3700], [2700, 2600], [2720, 2280], [2400, 2170], [2250, 2140], HGUN_AT], 345, 'engaged', { formation: 'battery', confidence: ESTIMATED, note: 'Guard horse guns in the interval between the 1/3e and the 4e Grenadiers fire case into Halkett and the Brunswickers (battery and position estimated)' });
  }

  function pathLen(p: Vec[]): number {
    let d = 0;
    for (let i = 1; i < p.length; i++) d += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]);
    return d;
  }

  // ---------------------------------------------------------------- the repulse (19:52-20:06)
  function repulse(): void {
    set(KRAHMER, '19:53', 'engaged', { note: "Krahmer's guns fire case into the Grenadiers at close range (Chassé's report)" });
    set(HALKETT, '19:53', 'engaged', { note: "Halkett's battalions fire into the 4e Grenadiers; the 30th and 73rd waver and are rallied" });
    set(G31, '19:57', 'wavering', { men: 520, morale: 35, confidence: ESTIMATED, note: 'Checked by the fire of Halkett, the Brunswickers and Krahmer' });
    set(G4, '19:57', 'wavering', { men: 460, morale: 35, confidence: ESTIMATED });
    march(KRAHMER, '20:00', '20:04', [[1960, 2010], [2100, 2010]], 190, 'engaged', { confidence: ESTIMATED, note: 'Krahmer limbers up and goes forward with Detmers (position estimated)' });
    march(DETMERS, '19:58', '20:06', [[1795, 1960], [2000, 2080]], 150, 'engaged', { note: "Detmers' brigade charges with the bayonet; the Grenadiers do not wait for it (Chassé's account; the drawn line is reconstructed)" }, { state: 'engaged' });
    // Maitland's Guards
    set(GDS2, '19:57', 'engaged', { note: 'The Guards rise and fire at some fifty yards into the head of the Chasseurs ("Now, Maitland, now\'s your time" is tradition; the words vary)' });
    set(GDS3, '19:57', 'engaged');
    set(C31, '19:58', 'wavering', { men: 400, morale: 25, confidence: ESTIMATED, note: 'Some 300 men fall in the first volleys; the column tries to deploy and cannot' });
    set(C32, '19:59', 'wavering', { men: 450, morale: 30, confidence: ESTIMATED });
    march(GDS2, '20:00', '20:04', [[1585, 1910]], 190, 'engaged', { men: 570, confidence: ESTIMATED, note: 'The Guards charge down the slope after the broken Chasseurs, then halt' }, { state: 'engaged' });
    march(GDS3, '20:00', '20:04', [[1705, 1910]], 190, 'engaged', { men: 620, confidence: ESTIMATED }, { state: 'engaged' });
    set(GDS2, '20:08', 'holding', { confidence: ESTIMATED });
    set(GDS3, '20:08', 'holding', { confidence: ESTIMATED });
    // Adam: the 52nd wheels onto the flank of the 4e Chasseurs
    march(A2_95, '19:40', '19:46', [[1250, 2050]], 180, 'engaged', { formation: 'open-order', confidence: ESTIMATED });
    form(GDS_LT, '19:46', 'column', { confidence: ESTIMATED });
    form(A52, '19:59', 'line', { pos: [1375, 2150], facing: 90, state: 'engaged', note: "Colborne wheels the 52nd to its left, out of the line, so that it stands parallel to the left flank of the 4e Chasseurs, and opens fire" });
    set(C41, '20:02', 'wavering', { men: 470, morale: 30, confidence: ESTIMATED, note: "Fired into from the flank by the 52nd" });
    set(C42, '20:03', 'wavering', { men: 450, morale: 30, confidence: ESTIMATED });
    set(A52, '20:03', 'engaged', { men: 1000, confidence: ESTIMATED });
    hold(A71, '19:46', { state: 'engaged' });
    hold(A3_95, '19:46', { state: 'engaged' });
    hold(G32, '20:05', { state: 'holding' });
  }

  // ---------------------------------------------------------------- Zieten finishes the left
  function zieten(): void {
    const DUR_R = 'fr-i-4div-2bde';
    b.march(STEINMETZ, '19:38', '19:50', [[4250, 1980]], { facing: 215, state: 'engaged', confidence: REC, src: sh, note: "Steinmetz's battalions come down past Papelotte and Smohain on Durutte's flank" }, { state: 'engaged', src: sh });
    set(DUR_R, '19:50', 'wavering', { men: 1400, morale: 20, src: sh, note: 'Taken in flank as the Prussians appear, the cry of "trahison" goes up and Durutte\'s men give way' });
    b.march(STEINMETZ, '20:02', '20:12', [[4150, 2300]], { facing: 215, state: 'engaged', men: 5700, confidence: ESTIMATED, src: sh }, { state: 'engaged', src: sh });
    b.march(STEINMETZ, '20:20', '20:40', [[3900, 2500], [3700, 2600]], { facing: 180, state: 'holding', men: 5650, confidence: ESTIMATED, src: sh, note: 'Steinmetz halts on the ground Durutte held (position estimated)' }, { src: sh });
    b.march(TRESKOW, '19:58', '20:16', [[4400, 1200], [4400, 2000], [4400, 2550]], { facing: 225, state: 'engaged', confidence: ESTIMATED, src: sh, note: "Zieten's cavalry rides down past Smohain into the broken French right" }, { src: sh });
    b.march(LUTZOW, '20:02', '20:20', [[4400, 1200], [4400, 2000], [4300, 2400]], { facing: 225, state: 'engaged', confidence: ESTIMATED, src: sh }, { src: sh });
  }

  // ---------------------------------------------------------------- Plancenoit stormed for the last time
  function plancenoit(): void {
    // Pirch's 5th Brigade (Tippelskirch) arrives from Maransart; the 6th follows too late to fight
    const enterE = (id: string, t: string, y: number, formation: Formation) =>
      b.kf(id, t, { pos: [W, y], facing: 270, formation, state: 'marching', confidence: ESTIMATED, src: sh });
    enterE(PII_5, '19:24', 3950, 'column');
    b.march(PII_5, '19:24', '20:00', [[4760, 3950]], { facing: 270, state: 'holding', src: sh, confidence: ESTIMATED, note: "Pirch's 5th Brigade (Tippelskirch) comes up from Maransart in support of Bülow's attack (route and time estimated)" }, { src: sh });
    enterE(PII_5A, '19:30', 3950, 'battery');
    b.march(PII_5A, '19:30', '20:02', [[5100, 3950]], { facing: 270, state: 'holding', src: sh, confidence: ESTIMATED }, { src: sh });
    enterE(PII_6, '20:05', 4050, 'column');
    b.march(PII_6, '20:05', '20:35', [[5450, 4050]], { facing: 270, state: 'holding', src: sh, confidence: ESTIMATED, note: "Pirch's 6th Brigade arrives as the fighting ends (position estimated)" }, { src: sh });
    enterE(PII_6A, '20:12', 4050, 'battery');
    b.march(PII_6A, '20:12', '20:36', [[5750, 4050]], { facing: 270, state: 'holding', src: sh, confidence: ESTIMATED }, { src: sh });

    const OG_GREN = 'fr-guard-gren-2-1';
    const OG_CHASS = 'fr-guard-chass-2-1';
    b.march(P16, '20:04', '20:12', [[3960, 3740]], { facing: 270, state: 'engaged', confidence: ESTIMATED, src: sh }, { src: sh });
    b.march(P14, '20:04', '20:12', [[4150, 3870]], { facing: 270, state: 'engaged', confidence: ESTIMATED, src: sh }, { src: sh });
    const pm = (id: string, t: string, pos: Vec, foes: string[], k: KfIn = {}) =>
      b.kf(id, t, { pos, meleeWith: foes, confidence: REC, src: sh, ...k });
    pm(P16, '20:13', [3960, 3740], [OG_GREN], { note: 'Hiller, the 5th Brigade behind him, storms the village again from the north-east (Hofschröer)' });
    pm(OG_GREN, '20:13', [3816, 3778], [P16], { men: 480 });
    pm(P14, '20:13', [4150, 3870], [OG_CHASS], { note: 'Ryssel attacks from the east along the lane' });
    pm(OG_CHASS, '20:13', [3990, 3885], [P14], { men: 460 });
    pm(P16, '20:21', [3960, 3740], [OG_GREN], { men: 3300, confidence: ESTIMATED });
    pm(OG_GREN, '20:21', [3816, 3778], [P16], { men: 380, confidence: ESTIMATED });
    pm(P14, '20:21', [4150, 3870], [OG_CHASS], { men: 5300, confidence: ESTIMATED });
    pm(OG_CHASS, '20:21', [3990, 3885], [P14], { men: 360, confidence: ESTIMATED });
    set(YG1, '20:12', 'engaged', { src: sh });
    set(YG2, '20:12', 'engaged', { src: sh });
    b.march(PII_5, '20:06', '20:16', [[4500, 3760]], { facing: 270, state: 'engaged', confidence: ESTIMATED, src: sh }, { src: sh });
    // the Guard battalions fall back in order; the Young Guard breaks
    set(YG1, '20:22', 'wavering', { men: 1500, morale: 20, src: sh });
    b.kf(YG2, '20:26', { state: 'surrendered', men: 600, confidence: ESTIMATED, src: sh, note: 'The last of the Young Guard in the village are cut off and taken (numbers estimated)' });
    // the Prussians take the village
    b.march(P16, '20:24', '20:34', [[3800, 3700], [3660, 3700]], { facing: 260, state: 'holding', men: 3250, confidence: ESTIMATED, src: sh, note: 'Plancenoit is in Prussian hands' }, { src: sh });
    b.march(P14, '20:24', '20:34', [[3990, 3880]], { facing: 270, state: 'holding', men: 5000, confidence: ESTIMATED, src: sh }, { src: sh });
    b.march(PII_5, '20:24', '20:40', [[4150, 3700]], { facing: 270, state: 'holding', men: 4300, confidence: ESTIMATED, src: sh }, { src: sh });
    // the breakout: Tippelskirch's brigade goes on west out of the village towards Rossomme and the chaussée
    b.march(PII_5, '20:46', '21:08', [[3950, 3560], [3450, 3560], [3250, 3640]], { facing: 250, state: 'engaged', men: 4250, confidence: ESTIMATED, src: sh, note: "Pirch's 5th Brigade pushes on west out of Plancenoit towards Rossomme and the chaussée, into the flank of the retreat (route and halt estimated)" }, { state: 'engaged', src: sh });
  }

  // ---------------------------------------------------------------- the French collapse
  interface Plan {
    id: string;
    t0: number;
    pts: Vec[];
    t1: number;
    /** routed: the renderer's scatter; otherwise a fixed half-size box */
    routed: boolean;
    hx: number;
    hy: number;
  }
  function frenchCollapse(): void {
    const flat = flattenOob(w.inp.oob);
    const fr = [...flat].filter(([, e]) => e.node.side === 'fr' && !e.node.children?.length).map(([id]) => id);
    const pos0 = (id: string, t: string): Vec => b.last(id, t)!.pos as Vec;
    const T = (t: string) => b.minutes(t);
    const END = T('21:30');
    type Box = [number, number, number, number];
    const hit = (a: Box, c: Box, g = 15) => a[0] < c[2] + g && c[0] < a[2] + g && a[1] < c[3] + g && c[1] < a[3] + g;
    // ---- where the Allied and Prussian figures are, minute by minute (as the sanity check will draw them)
    const ts = new TrackSource(b.data());
    const M0 = T('19:50');
    const foeBoxes: [string, Box][][] = [];
    const ownBox = new Map<string, Box>();
    const figBox = (id: string, m: number, snaps: ReturnType<typeof ts.at>): Box | undefined => {
      const sn = snaps.get(id);
      if (!sn) return undefined;
      const n = Math.round(sn.men / MEN_PER_FIGURE);
      if (n <= 0) return undefined;
      const figs = placeFigures(b.node(id), sn, m, Array.from({ length: n }, (_, i) => i));
      const bx: Box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const f of figs) {
        bx[0] = Math.min(bx[0], f.x - 4); bx[1] = Math.min(bx[1], f.y - 4);
        bx[2] = Math.max(bx[2], f.x + 4); bx[3] = Math.max(bx[3], f.y + 4);
      }
      return bx;
    };
    const foes = [...flat].filter(([, e]) => e.node.side !== 'fr' && !e.node.children?.length).map(([id]) => id);
    for (let m = M0; m <= END; m++) {
      const snaps = ts.at(m);
      foeBoxes.push(foes.map((id) => [id, figBox(id, m, snaps)] as [string, Box | undefined]).filter((x): x is [string, Box] => !!x[1]));
    }
    /** minutes in which a box meets an Allied or Prussian figure box */
    const foeHit = (bx: Box, m: number, g = 2): string => {
      const list = foeBoxes[Math.min(END, Math.max(M0, Math.round(m))) - M0]!;
      for (const [fid, f] of list) if (hit(bx, f, g)) return fid;
      return '';
    };
    for (const id of fr) if (!b.has(id)) b.detach(id, '19:30');
    /** the chaussée's line (x at a given y) south of La Belle Alliance, read off the baked road (features.geojson) */
    const ROAD: Vec[] = [[2400, 2580], [2850, 2610], [3400, 2650], [3800, 2645], [4200, 2615], [4450, 2615], [4560, 2645], [4700, 2700], [4800, 2760], [4910, 2825], [5000, 2880]];
    const roadX = (y: number): number => {
      if (y <= ROAD[0]![0]) return ROAD[0]![1];
      for (let i = 1; i < ROAD.length; i++) if (y <= ROAD[i]![0]) {
        const [y0, x0] = ROAD[i - 1]!;
        const [y1, x1] = ROAD[i]!;
        return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
      }
      return ROAD[ROAD.length - 1]![1];
    };
    /** where the fugitives stop: in a heap on the map's south edge (the routed scatter reaches 0.25 x 120 m ahead) */
    const EDGE_Y = H - 40;
    /** arrival at pace v, or at the end of the battle if the way is too long for that */
    const arrive = (pts: Vec[], t0: number, v: number): number => Math.min(END, t0 + 2 + Math.ceil(pathLen(pts) / v));

    // ---- surrenders and captured guns
    /** time, share of the men still with the unit who are taken (the rest are killed or wounded, or get away) */
    const SURRENDER: Record<string, [string, number, string?]> = {
      'fr-vi-20div-2bde': ['20:24', 0.8, "The remnant of Lobau's 107e is cut off and taken (numbers estimated)"],
      'fr-i-3div-2bde': ['20:22', 0.85, 'Overtaken by the British advance and taken (numbers estimated)'],
      'fr-i-1div-2bde': ['20:22', 0.85, 'Overtaken by the British advance and taken (numbers estimated)'],
      'fr-i-2div-2bde': ['20:12', 0.85, "Donzelot's skirmishers below La Haye Sainte are caught as the Allied line comes down the slope, and taken (numbers estimated)"],
      'fr-i-3div-1bde': ['20:24', 0.85, 'Overtaken by the British advance and taken (numbers estimated)'],
      'fr-vi-19div-2bde': ['20:32', 0.85, "Caught between Bülow and the British advance; Lobau himself is taken (numbers estimated)"],
      'fr-vi-20div-1bde': ['20:32', 0.85, 'Caught between Bülow and the British advance and taken (numbers estimated)'],
    };
    /** the Guard foot batteries of the reserve, by the chaussée north of Rossomme */
    const GUARD_PARK = ['fr-guard-gren-art1', 'fr-guard-gren-art2', 'fr-guard-chass-art1', 'fr-guard-chass-art2', 'fr-guard-yg-art1', 'fr-guard-yg-art2', 'fr-guard-art-12pdr4'];
    // The gunners cut their traces or simply run, and the guns are found where they stood (not drawn: only crews
    // are figures); the crews join the flight.
    const gunTaken = new Map<string, number>();
    for (const id of fr) {
      if (b.node(id).arm !== 'artillery' || GUARD_PARK.includes(id) || pos0(id, '20:00')[1] > 2800) continue;
      const p = pos0(id, '20:00');
      const own: Box = [p[0] - 22, p[1] - 22, p[0] + 22, p[1] + 22];
      const near: Box = [p[0] - 150, p[1] - 150, p[0] + 150, p[1] + 150];
      let first = -1;
      for (let m = T('20:08'); m <= END && first < 0; m++) if (foeHit(near, m, 0)) first = m;
      if (first < 0) continue;
      let clear = true;
      for (let m = first; m <= END && clear; m++) if (foeHit(own, m, 2)) clear = false;
      if (clear) gunTaken.set(id, first);
    }
    const guns = [...gunTaken.keys()];
    for (const id of guns) {
      const m = gunTaken.get(id)!;
      hold(id, b.isoAt(m - 2), { state: b.last(id, '20:00')!.state });
      b.kfAt(id, m, { state: 'surrendered', men: Math.round(b.last(id, '20:00')!.men * 0.7), confidence: ESTIMATED, src: sib, note: 'Guns of the grand battery overrun where they stand; the gunners who stayed are prisoners (time and numbers estimated)' });
    }
    for (const [id, [t, share, note]] of Object.entries(SURRENDER)) {
      hold(id, b.isoAt(T(t) - 2));
      b.kf(id, t, { state: 'surrendered', men: Math.round(b.last(id, t)!.men * share), confidence: ESTIMATED, src: sib, note });
    }

    const plans: Plan[] = [];
    /** where the formed French stand for a while, as blocks the fugitives go round */
    const finals: Vec[] = [];
    // ---- fixed plans: the Old Guard squares and the Guard battalions from Plancenoit
    /**
     * An Old Guard battalion marches to `at` (beside the chaussée), forms square there and holds; then, if `back` is
     * given, falls back in square at the pace of a square (70 m/min) to stand again further south.
     */
    const sq = (id: string, tMove: string, at: Vec, tForm: string, note: string, back?: { t: string; via: Vec[]; to: Vec; note: string }, via: Vec[] = []) => {
      const p = pos0(id, tMove);
      b.march(id, tMove, tForm, [...via, at], { facing: 0, state: 'holding', formation: 'square', confidence: ESTIMATED, src: sib, note }, { formation: 'column', src: sib });
      plans.push({ id, t0: T(tMove), pts: [p, ...via, at], t1: T(tForm), routed: false, hx: 45, hy: 45 });
      finals.push(at);
      if (!back) return;
      const pts = [at, ...back.via, back.to];
      const t1 = arrive(pts, T(back.t), 70);
      b.march(id, back.t, b.isoAt(t1), pts.slice(1), { facing: 0, state: 'holding', formation: 'square', confidence: ESTIMATED, src: sib, note: back.note }, { state: 'marching', formation: 'square', src: sib });
      plans.push({ id, t0: T(back.t), pts, t1, routed: false, hx: 45, hy: 45 });
      finals.push(back.to);
    };
    // Napoleon forms the battalions still in hand in squares to cover the retreat: two by La Belle Alliance, one each
    // side of the chaussée, which fall back on Rossomme as Adam and Vivian come on; the 1er Grenadiers by Rossomme,
    // west of the farm; the 1er Chasseurs east of the road. None stands on the road: the fugitives stream down it
    // between the squares. (Positions estimated; Siborne has the squares at La Belle Alliance and at Rossomme.)
    sq('fr-guard-gren-2-2', '20:06', [2150, 3400], '20:12', 'In square west of the chaussée south of La Belle Alliance (position estimated)',
      { t: '20:24', via: [], to: [2150, 3800], note: 'Falls back in square towards Rossomme as the British come on (position estimated)' }, [[2490, 3560]]);
    sq('fr-guard-chass-2-2', '20:06', [2900, 3450], '20:12', 'In square east of the chaussée south of La Belle Alliance (position estimated)',
      { t: '20:30', via: [], to: [3000, 3850], note: 'Falls back in square towards Rossomme (position estimated)' });
    sq('fr-guard-gren-1-1', '20:08', [2380, 4250], '20:12', 'The 1/1er Grenadiers form square by Rossomme, west of the chaussée; Napoleon shelters in one of the squares of the 1er Grenadiers (position estimated)');
    b.march('fr-guard-gren-1-2', '20:08', '20:14', [[2480, 4300], [2400, 4450]], { facing: 0, state: 'holding', formation: 'square', confidence: ESTIMATED, src: sib, note: 'The 2/1er Grenadiers form square south of Rossomme, west of the chaussée (position estimated)' }, { formation: 'column', src: sib });
    plans.push({ id: 'fr-guard-gren-1-2', t0: T('20:08'), pts: [pos0('fr-guard-gren-1-2', '20:08'), [2480, 4300], [2400, 4450]], t1: T('20:14'), routed: false, hx: 45, hy: 45 });
    finals.push([2400, 4450]);
    sq('fr-guard-chass-1-1', '20:08', [3000, 4650], '20:17', 'The 1/1er Chasseurs in square east of the chaussée south of Rossomme (position estimated)');
    sq('fr-guard-chass-1-2', '20:09', [3060, 4200], '20:14', 'The 2/1er Chasseurs in square east of the chaussée by Rossomme (position estimated)');
    b.event('20:15', "Napoleon has the battalions of the Old Guard still in hand formed in squares to cover the retreat, by La Belle Alliance and by Rossomme on either side of the chaussée; he takes shelter for a time in a square of the 1er Grenadiers by Rossomme.", ['fr-guard-gren-1-1', 'fr-guard-gren-1-2', 'fr-guard-chass-1-1', 'fr-guard-chass-1-2', 'fr-guard-gren-2-2', 'fr-guard-chass-2-2'], 'documented', sib);
    // the two Old Guard battalions leave Plancenoit in column and in order, and halt east of the chaussée near the map's edge
    for (const [id, y, xLane, end] of [['fr-guard-gren-2-1', 3700, 3150, [3250, 4820]], ['fr-guard-chass-2-1', 3800, 3250, [3390, 4760]]] as [string, number, number, Vec][]) {
      const p = pos0(id, '20:21');
      const pts: Vec[] = [p, ...(id === 'fr-guard-chass-2-1' ? [[3900, 3790] as Vec] : []), [3350, id === 'fr-guard-chass-2-1' ? 3790 : y], [xLane, y + 300], end];
      const t1 = arrive(pts, T('20:22'), 80);
      b.march(id, '20:22', b.isoAt(t1), pts.slice(1), { facing: 0, state: 'holding', confidence: ESTIMATED, src: sh, note: 'The Old Guard battalions leave the village in column and in order, and halt to cover the retreat (route and halt estimated)' }, { formation: 'column', state: 'marching', src: sh });
      plans.push({ id, t0: T('20:22'), pts, t1, routed: false, hx: 45, hy: 45 });
      finals.push(end);
    }

    // ---- the routing units
    const fixed = new Set([...plans.map((p) => p.id), ...guns, ...Object.keys(SURRENDER), YG2]);
    const routers = fr.filter((id) => !fixed.has(id));
    const EARLY: Record<string, string> = {
      [G31]: '19:59', [G4]: '19:59', [C31]: '20:00', [C32]: '20:01', [C41]: '20:04', [C42]: '20:05',
      'fr-i-4div-2bde': '19:53', [YG1]: '20:24', [G32]: '20:20',
      // the cavalry in the centre goes as soon as the Guard is seen to break
      ...Object.fromEntries(['fr-guard-lcav-chass', 'fr-guard-lcav-lanc', 'fr-guard-hcav-gren', 'fr-guard-hcav-drag', 'fr-iiicav-11div-1bde', 'fr-iiicav-11div-2bde', 'fr-iiicav-12div-1bde', 'fr-iiicav-12div-2bde', 'fr-ivcav-13div-1bde', 'fr-ivcav-13div-2bde', 'fr-ivcav-14div-1bde', 'fr-ivcav-14div-2bde'].map((id) => [id, '20:03'])),
      'fr-ii-5div-2bde': '20:04', 'fr-ii-9div-1bde-92-1': '20:03',
      // the horse guns in the interval go with their battalions
      [HGUN]: '20:00',
      // the reserve batteries limber up and try to get away as soon as the Guard is seen to break
      ...Object.fromEntries(GUARD_PARK.map((id) => [id, '20:02'])),
    };
    /** first legs of the broken Guard: back down the slope the way they came, away from their pursuers */
    const LEAD: Record<string, Vec[]> = {
      [G31]: [[2250, 2180], [2200, 2280], [2200, 2440], [2300, 2560], [2320, 2760], [2400, 2880], [2400, 3160]],
      [G4]: [[2120, 2240], [2200, 2320], [2200, 2560], [2320, 2680], [2320, 2800], [2400, 2880], [2400, 3160]], [C31]: [[1700, 2200], [1900, 2420]], [C32]: [[1610, 2190], [1820, 2440], [1990, 2850]],
      [C41]: [[1700, 2230], [1960, 2480], [2050, 2900]], [C42]: [[1640, 2290], [1870, 2520], [1980, 2950]],
      'fr-guard-lcav-lanc': [[1900, 2700]], 'fr-guard-hcav-gren': [[1780, 2700]],
      'fr-iiicav-11div-2bde': [[1750, 2450], [1900, 2800]], 'fr-iiicav-12div-2bde': [[1950, 2800]], 'fr-ii-5div-2bde': [[2050, 2900]],
      // Donzelot's men by La Haye Sainte go back down the chaussée's side, between the abandoned guns
      'fr-i-2div-1bde': [[2470, 2100], [2490, 2600]],
      [YG1]: [[3350, 3550]],
      [HGUN]: [[2200, 2300], [2300, 2700], [2350, 3000]],
    };
    const earliest = (id: string): number => {
      if (EARLY[id]) return T(EARLY[id]);
      const [x, y] = pos0(id, '20:00');
      // the panic runs from Durutte westwards along the front, and from the front to the rear
      const front = x > 2400 ? T('20:00') + Math.max(-4, (3800 - x) / 200) : T('20:07') + (2400 - x) / 250;
      return Math.round(front + Math.max(0, y - 2300) / 400);
    };
    const BANDS: [number, number, number, number][] = [
      [1245, 2650, 1528, 2861], // Hougoumont
      [2473, 1918, 2581, 1994], // La Haye Sainte
      [2585, 2980, 2669, 3041], // La Belle Alliance
      [2543, 4281, 2590, 4343], // Rossomme
      [3469, 3821, 4169, 4222], // Plancenoit
    ];
    const SPEED = 110;
    const spread = (age: number) => Math.min(120, 15 + 4.25 * Math.max(0, age));
    const cum = (pts: Vec[]) => {
      const c = [0];
      for (let i = 1; i < pts.length; i++) c.push(c[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
      return c;
    };
    const posAt = (p: Plan, m: number): Vec => {
      if (m <= p.t0 + 1) return p.pts[0]!;
      if (m >= p.t1 - 1) return p.pts[p.pts.length - 1]!;
      const c = cum(p.pts);
      const d = (c[c.length - 1]! * (m - p.t0 - 1)) / Math.max(1, p.t1 - p.t0 - 2);
      for (let i = 1; i < p.pts.length; i++) {
        if (d <= c[i]!) {
          const f = (d - c[i - 1]!) / Math.max(1e-6, c[i]! - c[i - 1]!);
          return [p.pts[i - 1]![0] + (p.pts[i]![0] - p.pts[i - 1]![0]) * f, p.pts[i - 1]![1] + (p.pts[i]![1] - p.pts[i - 1]![1]) * f];
        }
      }
      return p.pts[p.pts.length - 1]!;
    };
    const boxAt = (p: Plan, m: number): Box => {
      const [x, y] = posAt(p, m);
      if (m < p.t0) return ownBox.get(p.id) ?? [x - 75, y - 60, x + 75, y + 60];
      if (!p.routed) return [x - p.hx, y - p.hy, x + p.hx, y + p.hy];
      // the routed scatter as figures.ts lays it: +-sp across the facing, -0.25..+0.75 sp behind the front
      const sp = spread(m - p.t0);
      const [nx, ny] = posAt(p, m + 1);
      const a = (Math.hypot(nx - x, ny - y) > 1 ? Math.atan2(nx - x, -(ny - y)) : Math.PI);
      const rx = Math.cos(a), ry = Math.sin(a), fx = Math.sin(a), fy = -Math.cos(a);
      const bx: Box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const lx of [-sp, sp]) for (const ly of [-0.25 * sp, 0.75 * sp]) {
        const wx = x + rx * lx - fx * ly;
        const wy = y + ry * lx - fy * ly;
        bx[0] = Math.min(bx[0], wx); bx[1] = Math.min(bx[1], wy); bx[2] = Math.max(bx[2], wx); bx[3] = Math.max(bx[3], wy);
      }
      return bx;
    };
    // static French: the captured guns and the surrendered
    const statics: { box: Box; from: number }[] = [];
    for (const id of [...guns, ...Object.keys(SURRENDER), YG2]) {
      const p = pos0(id, '21:30');
      const arty = b.node(id).arm === 'artillery';
      statics.push({ box: arty ? [p[0] - 25, p[1] - 25, p[0] + 25, p[1] + 25] : [p[0] - 45, p[1] - 45, p[0] + 45, p[1] + 45], from: 0 });
    }
    for (const id of routers) ownBox.set(id, figBox(id, earliest(id), ts.at(earliest(id)))!);
    const pending = new Map(routers.map((id) => [id, { p: pos0(id, b.isoAt(earliest(id))), e: earliest(id) }]));
    const order = [...routers].sort((a, c) => earliest(a) - earliest(c) || pos0(c, '20:00')[1] - pos0(a, '20:00')[1]);
    // ---- flight routes: A* on a 40 m grid, south and sideways only, clear of buildings (by a router's spread),
    // the captured guns and the Prussian side; then a start time that keeps every pair of flights apart
    const GS = 40;
    const GY0 = 1400;
    const NX = Math.ceil(W / GS) + 1;
    const NY = Math.floor((H - GY0) / GS) + 1;
    /** a flight is home once it reaches this row; it then goes straight on to EDGE_Y and stops */
    const GOAL_Y = H - 80;
    const blocked = new Uint8Array(NX * NY);
    const hard = new Uint8Array(NX * NY);
    const used = new Float32Array(NX * NY);
    const cell = (x: number, y: number) => Math.min(NY - 1, Math.max(0, Math.round((y - GY0) / GS))) * NX + Math.min(NX - 1, Math.max(0, Math.round(x / GS)));
    const mark = (arr: Uint8Array | Float32Array, x0: number, y0: number, x1: number, y1: number, v: number, add = false) => {
      for (let cy = Math.max(0, Math.round((y0 - GY0) / GS)); cy <= Math.min(NY - 1, Math.round((y1 - GY0) / GS)); cy++)
        for (let cx = Math.max(0, Math.round(x0 / GS)); cx <= Math.min(NX - 1, Math.round(x1 / GS)); cx++) arr[cy * NX + cx] = add ? arr[cy * NX + cx]! + v : v;
    };
    for (const [x0, y0, x1, y1] of BANDS) mark(blocked, x0 - 130, y0 - 100, x1 + 130, y1 + 100, 1);
    for (const st of statics) mark(hard, st.box[0] - 45, st.box[1] - 35, st.box[2] + 45, st.box[3] + 35, 1);
    mark(blocked, 4620, 2300, W, H, 1); // the Prussian side
    mark(blocked, 4300, 3300, W, H, 1); // and Plancenoit's east side, where Bülow and Pirch come in
    // where the formed Guard stands at the end: a flight passes it by more than its own scatter
    for (const [x, y] of finals) mark(blocked, x - 180, y - 165, x + 180, y + 165, 1);
    // the flight keeps to the chaussée: ground more than 200 m off the road costs more the further off it is
    const road = new Float32Array(NX * NY);
    // (from La Belle Alliance on: on the slope below the crest they come back the way they can)
    for (let cy = 0; cy < NY; cy++) {
      const y = cy * GS + GY0;
      const k = Math.min(1, Math.max(0, (y - 2900) / 400));
      for (let cx = 0; cx < NX; cx++) road[cy * NX + cx] = (k * Math.max(0, Math.abs(cx * GS - roadX(y)) - 200)) / 150;
    }
    // and gives the taken guns and the prisoners a wide berth where it can (a fugitive's scatter is wider than the hard margin)
    for (const st of statics) mark(road, st.box[0] - 130, st.box[1] - 130, st.box[2] + 130, st.box[3] + 130, 3, true);
    // the Old Guard squares and the Plancenoit columns on the move: a flight goes wide of them
    for (const q of plans) for (let i = 0; i < q.pts.length; i++) {
      const a = q.pts[Math.max(0, i - 1)]!;
      const c = q.pts[i]!;
      mark(used, Math.min(a[0], c[0]) - 150, Math.min(a[1], c[1]) - 120, Math.max(a[0], c[0]) + 150, Math.max(a[1], c[1]) + 120, 0.5, true);
    }
    const pend = new Uint8Array(NX * NY);
    const foeMask = new Uint8Array(NX * NY);
    const astar = (start: Vec, avoidFoes = true, avoidPending = true): Vec[] | undefined => {
      const s0 = cell(start[0], start[1]);
      const gx = (c: number) => (c % NX) * GS;
      const gy = (c: number) => Math.floor(c / NX) * GS + GY0;
      const near = (c: number, r: number) => Math.hypot(gx(c) - start[0], gy(c) - start[1]) < r;
      const free = (c: number) => (!blocked[c] || near(c, 210)) && (!hard[c] || near(c, 100)) && (!avoidPending || !pend[c] || near(c, 100)) && (!avoidFoes || !foeMask[c] || near(c, 60));
      const dist = new Map<number, number>([[s0, 0]]);
      const prev = new Map<number, number>();
      const open: [number, number][] = [[GOAL_Y - gy(s0), s0]];
      while (open.length) {
        let bi = 0;
        for (let i = 1; i < open.length; i++) if (open[i]![0] < open[bi]![0]) bi = i;
        const [, c] = open.splice(bi, 1)[0]!;
        if (gy(c) >= GOAL_Y) {
          const out: Vec[] = [];
          for (let k: number | undefined = c; k !== undefined; k = prev.get(k)) out.unshift([gx(k), gy(k)]);
          return out;
        }
        const cx = c % NX;
        const cy = Math.floor(c / NX);
        for (const [dx, dy] of [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= NX || ny < 0 || ny >= NY) continue;
          const n = ny * NX + nx;
          if (!free(n)) continue;
          const nd = dist.get(c)! + Math.hypot(dx, dy) * GS * (1 + used[n]! + road[n]!) + (dy === 0 ? GS : dy < 0 ? 4 * GS : 0);
          if (nd < (dist.get(n) ?? Infinity)) {
            dist.set(n, nd);
            prev.set(n, c);
            open.push([nd + Math.max(0, GOAL_Y - gy(n)), n]);
          }
        }
      }
      return undefined;
    };
    const simplify = (pts: Vec[]): Vec[] => {
      const out: Vec[] = [pts[0]!];
      for (let i = 1; i < pts.length - 1; i++) {
        const a = out[out.length - 1]!;
        const c = pts[i + 1]!;
        const b0 = pts[i]!;
        if (Math.abs((b0[0] - a[0]) * (c[1] - a[1]) - (b0[1] - a[1]) * (c[0] - a[0])) > 1) out.push(b0);
      }
      out.push(pts[pts.length - 1]!);
      return out;
    };
    const out: Plan[] = [];
    /** why a plan is not clean ('' if it is) */
    const conflict = (plan: Plan): string => {
      const own = ownBox.get(plan.id)!;
      // standing where it was until it goes: not overrun, and not run over by a flight already placed
      for (let m = earliest(plan.id); m < plan.t0; m++) {
        const fh = foeHit(own, m, 2);
        if (fh) return `overrun by ${fh} @${b.isoAt(m)}`;
        for (const q of [...plans, ...out]) if (m >= q.t0 - 1 && hit(own, boxAt(q, Math.min(m, q.t1)))) return `stood on by ${q.id} @${b.isoAt(m)}`;
      }
      // on the way: clear of the Old Guard and the Guard batteries, of those not yet gone, and of the enemy (a cavalry
      // flight keeps a horse's length more, for the clearance rule); fugitives of two flights may mingle
      for (let m = plan.t0; m <= END; m++) {
        const bx = boxAt(plan, m);
        for (const q of [...plans, ...out]) if (!(q.routed && m >= q.t0) && hit(bx, boxAt(q, Math.min(m, q.t1)))) return `plan ${q.id} @${b.isoAt(m)}`;
        for (const [pid, v] of pending) if (m < v.e && hit(bx, ownBox.get(pid)!)) return `pending ${pid} @${b.isoAt(m)}`;
        if (m > plan.t0 + 2) for (const st of statics) if (hit(bx, st.box, 0)) return `static @${b.isoAt(m)}`;
        const fh = foeHit(bx, m, b.node(plan.id).arm === 'cavalry' ? 14 : 2);
        if (fh) return `foe ${fh} @${b.isoAt(m)}`;
      }
      return '';
    };
    for (const id of order) {
      pending.delete(id);
      pend.fill(0);
      foeMask.fill(0);
      for (let m = earliest(id); m <= Math.min(END, earliest(id) + 25); m += 5) for (const [, f] of foeBoxes[m - M0]!) mark(foeMask, f[0] - 70, f[1] - 70, f[2] + 70, f[3] + 70, 1);
      const p = pos0(id, b.isoAt(earliest(id)));
      // those not yet gone, if they will still be there when this flight comes by
      for (const [pid, v] of pending) {
        const o = ownBox.get(pid)!;
        if (v.e < earliest(id) + Math.hypot((o[0] + o[2]) / 2 - p[0], (o[1] + o[3]) / 2 - p[1]) / (b.node(id).arm === "cavalry" ? 180 : SPEED) + 1) continue;
        mark(pend, o[0] - 30, o[1] - 30, o[2] + 30, o[3] + 30, 1);
      }
      const e = earliest(id);
      let chosen: Plan | undefined;
      let firstWhy = '';
      const usedBefore = used.slice();
      for (let attempt = 0; attempt < 6 && !chosen; attempt++) {
        const lead = LEAD[id] ?? [];
        const from = lead.length ? lead[lead.length - 1]! : p;
        const route = astar(from) ?? astar(from, false) ?? astar(from, false, false);
        if (!route) break;
        const pts = simplify([p, ...lead, ...route.slice(1)]);
        const last = pts[pts.length - 1]!;
        pts[pts.length - 1] = [last[0], EDGE_Y];
        const v = b.node(id).arm === 'cavalry' ? 180 : SPEED;
        const delays = [...Array.from({ length: 46 }, (_, i) => i), ...(EARLY[id] ? [] : Array.from({ length: 12 }, (_, i) => -1 - i))];
        for (const d of delays) {
          if (chosen) break;
          const t0 = e + d;
          const plan: Plan = { id, t0, pts, t1: arrive(pts, t0, v), routed: true, hx: 0, hy: 0 };
          const why = conflict(plan);
          if (!why) chosen = plan;
          else if (d === 0) firstWhy ||= why;
        }
        // crowded: make the cells near the other flights dearer and look for another way
        for (const q of out) for (const pt of q.pts) mark(used, pt[0] - 150, pt[1] - 150, pt[0] + 150, pt[1] + 150, 0.2, true);
      }
      // every flight must be clean by the scheduler's own measure; the sanity check then has the last word
      used.set(usedBefore);
      if (!chosen) throw new Error(`frenchCollapse: no clean flight for ${id} (on time: ${firstWhy})`);
      for (let i = 1; i < chosen.pts.length; i++) mark(used, Math.min(chosen.pts[i - 1]![0], chosen.pts[i]![0]) - 120, Math.min(chosen.pts[i - 1]![1], chosen.pts[i]![1]), Math.max(chosen.pts[i - 1]![0], chosen.pts[i]![0]) + 120, Math.max(chosen.pts[i - 1]![1], chosen.pts[i]![1]), 0.01, true);
      out.push(chosen);
      // keyframes
      const men = b.last(id, b.isoAt(chosen.t0))!.men;
      const guard = id.startsWith('fr-guard');
      hold(id, b.isoAt(chosen.t0 - 1), {});
      const arty = b.node(id).arm === 'artillery';
      // a square breaks up as it goes (G32 is the one still in square)
      const formation: Formation | undefined = b.last(id, b.isoAt(chosen.t0))!.formation === 'square' ? 'column' : undefined;
      const note = GUARD_PARK.includes(id) ? 'The Guard reserve batteries try to get away down the chaussée; the teams are caught in the press of the flight and the guns lost (estimated)'
        : id === HGUN ? 'The horse gunners limber up and go back with the broken Guard (estimated)'
        : guard ? '"La Garde recule!": the broken Guard goes back down the slope'
        : arty ? 'The gunners abandon their guns and join the flight; the guns are taken where they stand' : 'In flight (route and pace estimated)';
      b.kfAt(id, chosen.t0, { state: 'routed', formation, men: Math.round(men * (guard ? 0.88 : 0.95)), morale: 5, confidence: ESTIMATED, src: sib, note });
      b.march(id, b.isoAt(chosen.t0), b.isoAt(chosen.t1), chosen.pts.slice(1), { facing: 180, state: 'routed', men: Math.round(men * (guard ? 0.72 : 0.82)), confidence: ESTIMATED, src: sib, note: chosen.t1 < END ? 'The fugitives pile up on the road to Genappe at the map\'s southern edge, still in flight (the rout goes on beyond the map)' : undefined }, { state: 'routed', src: sib });
    }
  }

  // ---------------------------------------------------------------- the general advance
  function alliedAdvance(): void {
    // Adam's brigade sweeps across the front of the Allied right towards La Belle Alliance
    march(A52, '20:07', '20:14', [[1600, 2330]], 135, 'engaged', { men: 950, confidence: ESTIMATED, note: 'The 52nd charges the broken Guard and goes on down the slope' }, { formation: 'column', state: 'engaged' });
    march(A52, '20:16', '20:46', [[1950, 2700], [2250, 3150]], 180, 'holding', { formation: 'column', men: 920, confidence: ESTIMATED, note: "Adam's brigade halts beyond La Belle Alliance (position estimated)" }, { formation: 'column' });
    march(A71, '20:12', '20:48', [[1540, 2210], [1700, 2480], [2050, 2850], [2100, 3280]], 180, 'holding', { formation: 'column', men: 820, confidence: ESTIMATED }, { formation: 'column' });
    march(A2_95, '20:08', '20:50', [[1540, 2160], [1720, 2450], [1880, 2700], [1900, 3050]], 180, 'holding', { formation: 'column', men: 590, confidence: ESTIMATED }, { formation: 'column' });
    march(A3_95, '20:16', '20:50', [[1540, 2200], [1760, 2500], [1980, 2800], [2180, 2950]], 180, 'holding', { formation: 'column', men: 235, confidence: ESTIMATED }, { formation: 'column' });
    // Hew Halkett's Hanoverians follow; the Osnabrück battalion takes Cambronne
    march(HEW_HALKETT, '20:10', '20:40', [[850, 1800], [850, 2450], [950, 2950], [1500, 3150]], 120, 'engaged', { men: 2380, confidence: ESTIMATED, note: "Hew Halkett's Landwehr press the last Guard battalions; Halkett himself takes Cambronne prisoner" }, { formation: 'column' });
    set(HEW_HALKETT, '20:50', 'holding', { confidence: ESTIMATED });
    // the Guards and Chassé
    march(GDS2, '20:15', '20:28', [[1585, 2100]], 180, 'holding', { formation: 'column', confidence: ESTIMATED }, { formation: 'column' });
    march(GDS3, '20:15', '20:28', [[1705, 2100]], 180, 'holding', { formation: 'column', confidence: ESTIMATED }, { formation: 'column' });
    march(DETMERS, '20:14', '20:30', [[2050, 2450]], 180, 'holding', { men: 2950, confidence: ESTIMATED }, { formation: 'column' });
    // Vandeleur and Vivian
    b.march(VANDELEUR, '20:06', '20:30', [[1870, 1330], [1870, 2250], [1750, 2650], [1800, 3250]], { facing: 180, state: 'holding', men: 1100, confidence: ESTIMATED, src: sib, note: "Vandeleur's light dragoons sweep down on Vivian's right (route estimated)" }, { state: 'engaged', src: sib });
    b.march(VIVIAN, '20:11', '20:34', [[1870, 1330], [1870, 2250], [2150, 2700], [2200, 3550]], { facing: 180, state: 'holding', men: 1220, confidence: ESTIMATED, src: sib, note: "Vivian's hussars ride down past La Belle Alliance after the broken French; their charges on the last French cavalry and squares there are not drawn as melees (route and halt estimated)" }, { state: 'engaged', src: sib });
    // east of the chaussée: Picton's and Lambert's brigades, Best and Vincke go forward in columns
    form(KEMPT, '20:12', 'column', { pos: [2760, 1630], facing: 180, confidence: ESTIMATED });
    march(KEMPT, '20:14', '20:44', [[2720, 1700], [2720, 2650]], 180, 'holding', { men: 1600, confidence: ESTIMATED }, { formation: 'column' });
    march(LAMBERT, '20:16', '20:46', [[2790, 1500], [2790, 1700], [2720, 1800], [2720, 2350]], 180, 'holding', { men: 2250, confidence: ESTIMATED }, { formation: 'column' });
    form(PACK, '20:12', 'column', { pos: [2991, 1600], facing: 180, confidence: ESTIMATED });
    march(PACK, '20:14', '20:44', [[2991, 2550]], 180, 'holding', { men: 1500, confidence: ESTIMATED }, { formation: 'column' });
    march(BEST, '20:14', '20:44', [[3260, 1520], [3260, 2420]], 180, 'holding', { men: 2500, confidence: ESTIMATED }, { formation: 'column' });
    march(VINCKE, '20:14', '20:40', [[3570, 1560], [3480, 2120]], 180, 'holding', { men: 2490, confidence: ESTIMATED }, { formation: 'column' });
    // losses in the last hour among those who stay on the crest
    for (const [id, men] of [[HALKETT, 1420], [KIELM_MAIN, 1860], [BW_LINE, 1250], ['bw-1bde', 2100], [KRAHMER, 255]] as [string, number][]) b.kf(id, '20:30', { men, confidence: ESTIMATED, src: sib });
  }

  // ---------------------------------------------------------------- the Prussians come on; the pursuit
  function prussians(): void {
    b.march(P15, '20:05', '20:40', [[4950, 1780], [4700, 1780], [4600, 2300]], { facing: 240, state: 'holding', men: 5450, confidence: ESTIMATED, src: sh }, { src: sh });
    b.kf(P13, '20:45', { state: 'holding', men: 5950, confidence: ESTIMATED, src: sh, note: 'The 13th Brigade stays in second line behind the guns' });
    // Gneisenau takes up the pursuit with the cavalry and what infantry can follow, down the Genappe road
    // round the south of Plancenoit and down the lane to the Maison du Roi, where it meets the chaussée beyond the map
    b.march(SCHWERIN, '20:40', '21:22', [[4600, 3450], [4380, 4330], [3700, 4330], [3560, 4420]], { facing: 235, state: 'marching', confidence: ESTIMATED, src: sh, note: 'Gneisenau leads the pursuit by moonlight past Plancenoit towards the Maison du Roi and Genappe (route estimated; the pursuit goes on beyond the map)' }, { state: 'marching', src: sh });
    b.march(SYDOW, '20:48', '21:28', [[4600, 3450], [4380, 4330], [3860, 4330]], { facing: 250, state: 'marching', confidence: ESTIMATED, src: sh }, { state: 'marching', src: sh });
    b.march(TRESKOW, '20:30', '21:00', [[3700, 3000], [3250, 3250]], { facing: 225, state: 'holding', confidence: ESTIMATED, src: sh }, { src: sh });
    b.march(LUTZOW, '20:40', '21:08', [[3900, 2900], [3500, 3200]], { facing: 225, state: 'holding', confidence: ESTIMATED, src: sh }, { src: sh });
  }

  // ---------------------------------------------------------------- events
  function events(): void {
    b.event('19:30', "Napoleon sends the Middle Guard against the Allied right centre and has it spread along the line that Grouchy's troops are arriving on the right: in fact they are Zieten's Prussians.", [G31, G4, C31, C32, C41, C42], 'documented', sib);
    b.event('19:40', 'Napoleon leads the Guard down past La Belle Alliance and hands it over to Ney. The battalions go up the slope between Hougoumont and La Haye Sainte in échelon, the right leading, with horse guns in the intervals (the number of battalions in the attack, five or six, varies between accounts).', [G31, G4, C31, C32, C41, C42], 'documented', sib);
    b.event('19:50', "Zieten's 1st Brigade comes down past Papelotte and Smohain onto the flank of Durutte's division. The cry of \"trahison!\" goes up and Durutte's men break; the panic spreads along d'Erlon's line from east to west.", [STEINMETZ, 'fr-i-4div-2bde', 'fr-i-4div-1bde'], 'documented', sh);
    b.event('19:53', "The 1/3e Grenadiers and the 4e Grenadiers reach Halkett's brigade and the Brunswickers and are checked by musketry and by Krahmer's case shot.", [G31, G4, HALKETT, BW_LINE, KRAHMER], 'documented', sib);
    b.event('19:57', 'The Chasseurs reach the crest in front of Maitland\'s Guards, who rise from the corn and fire at some fifty yards. Wellington\'s words are given in many forms ("Now, Maitland! Now\'s your time!" is tradition).', [C31, C32, GDS2, GDS3], 'documented', sib);
    b.event('19:58', "Detmers' brigade of Chassé's division charges the Grenadiers with the bayonet; they fall back.", [DETMERS, G31, G4], 'documented', sib);
    b.event('20:00', "Colborne wheels the 52nd out of the line onto the left flank of the 4e Chasseurs and pours in its fire; the Guards' Chasseurs break.", [A52, C41, C42], 'documented', sib);
    b.event('20:04', '"La Garde recule!" The repulse of the Guard is seen all along the French line, and the army begins to dissolve.', [G31, G4, C31, C32, C41, C42], 'reconstructed', sib);
    b.event('20:06', 'Wellington rides to the crest, waves his hat, and the whole Allied line goes forward. Vivian and Vandeleur sweep down into the valley ahead of the infantry.', [VIVIAN, VANDELEUR, A52, A71, KEMPT, PACK], 'documented', sib);
    b.event('20:15', "Bülow's corps, with Pirch's 5th Brigade, storms Plancenoit for the last time; the Old Guard battalions leave it in order and the Young Guard is broken.", [P16, P14, PII_5, YG1, YG2, 'fr-guard-gren-2-1', 'fr-guard-chass-2-1'], 'documented', sh);
    b.event('20:30', "Cambronne, with one of the last Guard battalions, is taken prisoner by Hew Halkett. The words \"La Garde meurt mais ne se rend pas\" are tradition: Cambronne denied saying them, and which square he was in is disputed.", [HEW_HALKETT, G32], 'documented', sib);
    b.event('20:40', 'The Old Guard squares by La Belle Alliance fall back in order towards Rossomme, the flood of fugitives streaming down the chaussée between them. Lobau is taken; the French army is in rout towards Genappe.', ['fr-guard-gren-1-1', 'fr-guard-gren-1-2', 'fr-guard-chass-1-1', 'fr-guard-chass-1-2', 'fr-guard-gren-2-2', 'fr-guard-chass-2-2'], 'documented', sib);
    b.event('21:15', 'Wellington and Blücher meet. Where is disputed: Wellington himself always said it was at Genappe, well beyond the map to the south (his account in Stanhope, Notes of Conversations with the Duke of Wellington); Prussian accounts and tradition put it at La Belle Alliance or at the Maison du Roi on the Genappe road. Wellington leaves the pursuit to the Prussians; his army bivouacs on the field.', [VIVIAN, SCHWERIN], 'reconstructed', sh);
    b.event('21:30', 'Gneisenau presses the pursuit through the night, past Genappe. The French have lost some 25,000 killed and wounded and 8,000 prisoners, and almost all their guns; the Allies some 17,000 and the Prussians some 7,000.', [SCHWERIN, SYDOW], 'documented', sh);
  }

}
