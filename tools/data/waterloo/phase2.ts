/**
 * Phase 2, 13:30-15:00: d'Erlon's attack on the Allied centre-left and its defeat.
 *
 * - I Corps advances through the intervals of the Grand Battery: Quiot against La Haye Sainte (west of the
 *   chaussée), Bourgeois, Donzelot and Marcognet against Picton's line, Durutte towards Papelotte and in support.
 * - Bylandt's brigade, deployed on the exterior slope (Siborne), breaks and flees over the ridge.
 * - Dubois' and Travers' cuirassiers ride down the KGL skirmishers and the Lüneburg battalion west of the farm.
 * - Kempt's volley and charge (Picton killed); the 92nd charges Marcognet's head.
 * - Uxbridge launches the Household Brigade (against the cuirassiers) and the Union Brigade (through Picton's
 *   intervals into the columns); the 105e and 45e eagles; the Union rides on into the Grand Battery.
 * - Farine's cuirassiers and Jacquinot's lancers counter-attack; Ponsonby killed; Vandeleur's covering charge.
 * - d'Erlon's broken divisions rally behind the guns; the British cavalry rallies on the ridge by ~15:00.
 *
 * Narrative and times: Siborne (1844; Arber ed.), ch. XI, unless a keyframe says otherwise. Single-leaf
 * brigades (Union, Household, Vandeleur, every French brigade) carry their regiments' actions together.
 * Cavalry never rides through formed troops: the Union passes Picton's line through the interval Bylandt left
 * (Siborne: companies wheeled back to let squadrons through) and contact is shown only as `melee`.
 */
import { ESTIMATED, type KfIn } from '../lib/builder';
import type { Vec } from '../lib/geo';
import { src, type Waterloo } from './common';
import { behindGb, GB_GAPS } from './phase1';

const KEMPT = 'br-5div-8bde';
const PACK = 'br-5div-9bde';
const BYLANDT = 'nl-2div-1bde';
const BIJLEVELD = 'nl-2div-art-bijleveld';
const ROGERS = 'br-5div-art-rogers';
const UNION = 'br-cav-2bde';
const HOUSEHOLD = 'br-cav-1bde';
const VANDELEUR = 'br-cav-4bde';
const LAMBERT = 'br-6div-10bde';
const BARING = 'br-3div-2kglbde-2lt';
const KGL_DET = 'br-3div-2kglbde-1lt-det';
const KIELMANSEGGE = 'br-3div-1hanbde'; // tracked at brigade level; the Lüneburg battalion is inside its -main leaf
const PAPELOTTE = 'nl-2div-2bde-nassau2-3';

const QUIOT = 'fr-i-1div-1bde';
const BOURGEOIS = 'fr-i-1div-2bde';
const DONZ1 = 'fr-i-2div-1bde';
const DONZ2 = 'fr-i-2div-2bde';
const MARC_LEAD = 'fr-i-3div-2bde'; // 25e, 45e
const MARC_SUP = 'fr-i-3div-1bde'; // 21e, 46e
const DUR_L = 'fr-i-4div-1bde'; // 8e, 29e: left, in support of Marcognet
const DUR_R = 'fr-i-4div-2bde'; // 85e, 95e: right, against Papelotte
const DUBOIS = 'fr-ivcav-13div-1bde';
const TRAVERS = 'fr-ivcav-13div-2bde';
const FARINE = 'fr-ivcav-14div-1bde';
const LANCERS = 'fr-i-1cavdiv-2bde';
const BACH1 = 'fr-ii-5div-1bde';
const BACH2 = 'fr-ii-5div-2bde';
const GUNS_HIT = ['fr-i-1div-art', 'fr-i-2div-art'];

/** In front of (negative back) or behind a Grand Battery interval. */
const gap = (i: number, back: number): Vec => behindGb(GB_GAPS[i]!, back);

export function phase2(w: Waterloo): void {
  const { b } = w;
  const sib = src('siborne');
  const sa = src('sibAdkin');
  const ad = src('adkin');
  const REC = 'reconstructed' as const;
  const DOC = 'documented' as const;
  /** a melee keyframe (state melee implied by meleeWith) */
  const melee = (id: string, t: string, pos: Vec, foes: string[], k: KfIn = {}) =>
    b.kf(id, t, { pos, meleeWith: foes, confidence: REC, src: sib, ...k });

  // ---------------------------------------------------------------- French: I Corps advances (13:35)
  for (const id of [BOURGEOIS, DONZ1, MARC_LEAD, DUR_L, DUR_R]) b.hold(id, '13:35', { state: 'marching', src: sib });
  for (const id of [DONZ2, MARC_SUP]) b.hold(id, '13:40', { state: 'marching', src: sib });
  b.hold(QUIOT, '13:35', { state: 'marching', src: sib });
  // through the intervals of the guns
  b.kf(BOURGEOIS, '13:41', { pos: gap(0, -70), facing: 340, confidence: REC, src: sib, note: 'Through the guns: the heads of the columns clear their own batteries' });
  b.kf(DONZ1, '13:41', { pos: gap(1, -70), facing: 335, confidence: REC, src: sib });
  b.kf(MARC_LEAD, '13:41', { pos: gap(2, -70), facing: 330, confidence: REC, src: sib });
  b.kf(DUR_L, '13:41', { pos: gap(3, -70), facing: 320, confidence: REC, src: sib });
  b.kf(DUR_R, '13:41', { pos: gap(4, -70), facing: 20, confidence: REC, src: sib });
  b.kf(DONZ2, '13:47', { pos: gap(1, -70), facing: 335, confidence: REC, src: sib, note: 'Second brigade in support, en échelon' });
  b.kf(MARC_SUP, '13:47', { pos: gap(2, -70), facing: 330, confidence: REC, src: sib, note: 'Second brigade in support, en échelon' });
  // down the slope and up the exterior slope of the Allied position
  b.kf(BOURGEOIS, '13:50', { pos: [2660, 1880], facing: 345, confidence: REC, src: sib, note: 'Checked by the 95th in the sandpit, the column inclines to its right' });
  b.kf(DONZ1, '13:50', { pos: [2900, 1860], facing: 345, confidence: REC, src: sib });
  b.kf(MARC_LEAD, '13:50', { pos: [3080, 1830], facing: 345, confidence: REC, src: sib });
  b.kf(BOURGEOIS, '13:56', { pos: [2630, 1725], facing: 350, state: 'engaged', confidence: REC, src: sib, note: 'Within forty yards of the hedge; begins to deploy to its right' });
  b.kf(DONZ1, '13:57', { pos: [2845, 1725], facing: 350, state: 'engaged', confidence: REC, src: sib, note: 'Into the interval left by Bylandt, unopposed by infantry in front' });
  b.kf(MARC_LEAD, '13:57', { pos: [3010, 1632], facing: 355, state: 'engaged', confidence: REC, src: sib, note: "Crossing the hedge after passing close by Rettberg's battery" });
  b.kf(DONZ2, '13:58', { pos: [2930, 1915], facing: 345, confidence: REC, src: sib });
  b.kf(MARC_SUP, '13:58', { pos: [3110, 1840], facing: 345, confidence: REC, src: sib });
  b.kf(DUR_L, '13:58', { pos: [3270, 1800], facing: 345, state: 'engaged', confidence: REC, src: sib, note: "Durutte's left brigade, in support of Marcognet, engages Best and Rettberg" });
  // Durutte's right against Papelotte
  b.kf(DUR_R, '13:55', { pos: [4010, 1840], facing: 20, state: 'engaged', confidence: REC, src: sib, note: "Durutte's right brigade thrown out against Papelotte, La Haie and Smohain" });
  // Quiot against La Haye Sainte, west of the chaussée
  b.kf(QUIOT, '13:45', { pos: [2492, 2170], facing: 350, state: 'engaged', waypoints: [[2500, 2420]], confidence: REC, src: sib, note: 'At the orchard hedge: skirmishing with the KGL companies in the orchard' });
  b.kf(QUIOT, '13:52', { pos: [2482, 2075], facing: 355, state: 'engaged', confidence: REC, src: sib, note: "Quiot's brigade attacks the orchard of La Haye Sainte in two columns (one on the orchard, one on the buildings)" });
  // Bachelu moves up to the height by the chaussée, between La Belle Alliance and La Haye Sainte
  b.kf(BACH1, '13:36', { pos: [2425, 3050], facing: 350, formation: 'column', state: 'marching', confidence: ESTIMATED, src: sib });
  b.kf(BACH1, '13:50', { pos: [2420, 2420], facing: 350, state: 'holding', waypoints: [[2440, 2900]], confidence: REC, src: sib, note: "Bachelu moved forward to the height cut by the chaussée's hollow way, in reserve to the attack" });
  b.hold(BACH2, '13:52', { src: sib });
  b.kf(BACH2, '13:53', { formation: 'column', state: 'marching', confidence: ESTIMATED, src: sib });
  b.kf(BACH2, '14:05', { pos: [2420, 2530], facing: 350, state: 'holding', waypoints: [[2460, 3120], [2440, 2900]], confidence: REC, src: sib });
  // the Grand Battery fires until the columns near the crest, then suspends fire
  for (const id of ['fr-i-art-12pdr', 'fr-ii-art-12pdr', 'fr-vi-art-12pdr', 'fr-guard-art-12pdr1', 'fr-guard-art-12pdr2', 'fr-guard-art-12pdr3', 'fr-i-1div-art', 'fr-i-2div-art', 'fr-i-3div-art', 'fr-i-4div-art']) {
    b.hold(id, '13:53', { state: 'holding', src: sib, note: id === 'fr-i-art-12pdr' ? 'The batteries cannonading the attacked front suspend their fire as the columns near the crest' : undefined });
    if (!GUNS_HIT.includes(id)) b.hold(id, '14:30', { state: 'engaged', src: sib });
  }

  // ---------------------------------------------------------------- La Haye Sainte (13:35-14:10)
  // Baring's three orchard companies are not a separate leaf: the battalion stays drawn in the farm (garrison)
  // and the orchard fight is carried by its state, men and notes
  b.hold(BARING, '13:44', { src: sib });
  b.kf(BARING, '13:45', { state: 'engaged', confidence: REC, src: sib, note: 'Three companies in the orchard, the rest in the buildings and garden, engage the head of Quiot\'s column' });
  b.kf(BARING, '13:52', { men: 375, confidence: REC, src: sib, note: 'Outflanked, the orchard companies fall back on the barn and buildings' });
  b.kf(BARING, '14:30', { men: 365, confidence: ESTIMATED, src: sib, note: 'Reoccupies the farm, reinforced by two companies of the 1st Light (Siborne)' });
  b.hold(KGL_DET, '13:35', { state: 'marching', formation: 'column', src: sib });
  b.kf(KGL_DET, '13:41', { pos: [2425, 1935], facing: 190, formation: 'open-order', state: 'engaged', waypoints: [[2362, 1655], [2362, 1770]], confidence: REC, src: sib, note: 'Two companies of the 1st Light (Wynecken, Goeden) extended on the right of the farm' });
  // Ompteda's battalions form square as the cuirassiers come up the slope
  for (const id of ['br-3div-2kglbde-1lt', 'br-3div-2kglbde-5line', 'br-3div-2kglbde-8line']) {
    b.hold(id, '13:53', { src: sib });
    b.kf(id, '13:55', { formation: 'square', state: 'holding', confidence: REC, src: sib, note: id.endsWith('5line') ? 'Alten\'s battalions in square as the cuirassiers come close' : undefined });
    b.hold(id, '14:08', { src: sib });
    b.kf(id, '14:10', { formation: 'column', confidence: REC, src: sib });
  }
  for (const id of ['al-reserve-art-ross', 'br-3div-art-lloyd']) b.hold(id, '13:56', { state: 'engaged', src: sib, note: id === 'al-reserve-art-ross' ? "Ross's and Lloyd's guns fire on the advancing cuirassiers" : undefined });

  // ---------------------------------------------------------------- Dubois and Travers west of the farm
  for (const id of [DUBOIS, TRAVERS]) b.hold(id, '13:38', { formation: 'column', state: 'marching', src: sib });
  b.kf(DUBOIS, '13:49', { pos: [2250, 2640], facing: 330, waypoints: [[2900, 2730]], confidence: ESTIMATED, src: sib });
  b.kf(TRAVERS, '13:51', { pos: [2250, 2640], facing: 330, waypoints: [[2900, 2730]], confidence: ESTIMATED, src: sib });
  b.kf(DUBOIS, '13:53', { pos: [2330, 2040], facing: 10, waypoints: [[2260, 2300]], confidence: REC, src: sib, note: 'A strong line of cuirassiers forms in right front of the orchard' });
  melee(DUBOIS, '13:54', [2400, 1960], [KGL_DET], { confidence: DOC, note: 'Ride over and sabre the KGL skirmishers and the Lüneburg battalion as they run in' });
  melee(KGL_DET, '13:54', [2425, 1935], [DUBOIS], { confidence: DOC, state: 'melee', facing: 190 });
  b.kf(TRAVERS, '13:55', { pos: [2390, 2040], facing: 10, waypoints: [[2260, 2300]], confidence: ESTIMATED, src: sib });
  melee(DUBOIS, '13:56', [2405, 1925], [KGL_DET], { confidence: REC });
  melee(KGL_DET, '13:56', [2430, 1910], [DUBOIS], { men: 90, morale: 20 });
  b.kf(KGL_DET, '13:57', { pos: [2445, 1845], facing: 10, state: 'routed', men: 80, morale: 15, confidence: REC, src: sib, note: 'Dispersed; some reach the main position, others shut themselves into the buildings' });
  b.kf(KGL_DET, '14:02', { pos: [2465, 1765], facing: 0, state: 'rallying', men: 75, morale: 25, confidence: REC, src: sib });
  b.kf(KGL_DET, '14:20', { facing: 185, formation: 'column', state: 'holding', morale: 40, confidence: ESTIMATED, src: sib });
  b.kf(KIELMANSEGGE, '14:00', { men: b.last(KIELMANSEGGE)!.men! - 300, confidence: ESTIMATED, src: sib, note: 'The Lüneburg field battalion, sent down to reinforce La Haye Sainte, is cut up by the cuirassiers (not shown separately: part of this OOB leaf)' });
  b.kf(DUBOIS, '13:58', { pos: [2360, 1880], facing: 340, state: 'engaged', men: 740, confidence: REC, src: sib, note: 'On up the slope against the squares of Alten\'s division' });
  b.kf(TRAVERS, '13:58', { pos: [2470, 1875], facing: 350, state: 'engaged', confidence: REC, src: sib });

  // ---------------------------------------------------------------- Household Brigade (13:55-14:30)
  b.hold(HOUSEHOLD, '13:55', { src: sib });
  b.kf(HOUSEHOLD, '13:56', { formation: 'column', state: 'marching', confidence: REC, src: sib, note: 'Uxbridge leads the Household Brigade forward through the intervals of Alten\'s squares' });
  b.kf(HOUSEHOLD, '13:58', { pos: [2215, 1770], facing: 150, waypoints: [[2200, 1640]], confidence: REC, src: sib });
  melee(HOUSEHOLD, '13:58:30', [2300, 1820], [DUBOIS, TRAVERS], { confidence: DOC, note: 'The two lines dash into each other on the brow of the ridge' });
  melee(DUBOIS, '13:58:30', [2360, 1865], [HOUSEHOLD], { confidence: DOC });
  melee(TRAVERS, '13:58:30', [2460, 1860], [HOUSEHOLD], { confidence: DOC, note: "Part of the line falls into the hollow way by the crossroads and is pursued by the 2nd Life Guards" });
  melee(HOUSEHOLD, '14:03', [2335, 1905], [DUBOIS, TRAVERS], { men: 1170 });
  melee(DUBOIS, '14:03', [2370, 1965], [HOUSEHOLD], { men: 650 });
  melee(TRAVERS, '14:03', [2420, 1990], [HOUSEHOLD], { men: 370 });
  // the cuirassiers are driven off the ridge and down past the farm; the Life Guards press their rear
  melee(HOUSEHOLD, '14:07', [2320, 2110], [DUBOIS, TRAVERS], { men: 1040, note: 'Pressing the rear of the cuirassiers down the slope west of La Haye Sainte' });
  melee(DUBOIS, '14:07', [2290, 2230], [HOUSEHOLD], { men: 600, state: 'melee' });
  melee(TRAVERS, '14:07', [2370, 2200], [HOUSEHOLD], { men: 340 });
  b.kf(HOUSEHOLD, '14:09', { pos: [2320, 2100], facing: 180, state: 'wavering', men: 980, morale: 55, confidence: REC, src: sib, note: "Fire from Bachelu's light troops on the banks; no support at hand: the brigade is drawn off, the Blues covering" });
  b.kf(HOUSEHOLD, '14:11', { facing: 0, formation: 'column', state: 'rallying', confidence: REC, src: sib });
  b.kf(HOUSEHOLD, '14:20', { pos: [2210, 1760], facing: 0, state: 'rallying', men: 920, waypoints: [[2345, 1960], [2345, 1800]], confidence: REC, src: sib });
  b.kf(HOUSEHOLD, '14:27', { pos: [2246, 1525], facing: 0, men: 890, waypoints: [[2200, 1640]], confidence: REC, src: sib });
  b.kf(HOUSEHOLD, '14:28', { pos: [2250, 1500], facing: 180, formation: 'line', state: 'rallying', men: 880, confidence: REC, src: sib, note: 'Re-forms on the right of the chaussée, in rear of Alten' });
  b.kf(HOUSEHOLD, '14:50', { state: 'holding', morale: 60, confidence: ESTIMATED, src: sib });
  for (const [id, pos, men] of [[DUBOIS, [2200, 2480], 560], [TRAVERS, [2300, 2600], 320]] as [string, Vec, number][]) {
    b.kf(id, '14:09', { state: 'routed', facing: 200, confidence: REC, src: sib });
    b.kf(id, '14:13', { state: 'rallying', confidence: REC, src: sib });
    b.kf(id, '14:22', { pos, facing: 10, state: 'rallying', men, morale: 45, confidence: REC, src: sib, note: id === DUBOIS ? 'The cuirassiers re-form west of the chaussée behind Bachelu' : undefined });
    b.kf(id, '14:50', { state: 'holding', morale: 55, confidence: ESTIMATED, src: sib });
  }

  // ---------------------------------------------------------------- the Allied left before the shock
  // Bijleveld's and Rogers' guns are withdrawn as the columns come on; Bylandt fires and breaks
  b.hold(BIJLEVELD, '13:42', { state: 'marching', src: sib });
  b.kf(BIJLEVELD, '13:43', { pos: [2850, 1630], facing: 170, confidence: ESTIMATED, src: sib });
  b.kf(BIJLEVELD, '13:43:30', { facing: 90, confidence: ESTIMATED, src: sib });
  b.kf(BIJLEVELD, '13:45', { pos: [2850, 1300], facing: 90, confidence: ESTIMATED, src: sib });
  b.kf(BIJLEVELD, '13:48', { pos: [3200, 1300], facing: 90, state: 'wavering', men: 190, morale: 35, confidence: REC, src: sib, note: "Swept away by Bylandt's retreat; the gunners join the flight" });
  b.kf(BIJLEVELD, '13:48:30', { facing: 170, confidence: ESTIMATED, src: sib });
  b.kf(BIJLEVELD, '14:20', { state: 'holding', morale: 45, confidence: ESTIMATED, src: sib });
  b.hold(ROGERS, '13:37', { state: 'marching', src: sib });
  b.kf(ROGERS, '13:39', { pos: [2832, 1655], facing: 170, confidence: ESTIMATED, src: sib });
  b.kf(ROGERS, '13:39:30', { facing: 90, confidence: ESTIMATED, src: sib });
  b.kf(ROGERS, '13:41', { pos: [2832, 1470], facing: 90, confidence: ESTIMATED, src: sib });
  b.kf(ROGERS, '13:42', { pos: [2720, 1470], facing: 90, state: 'holding', confidence: ESTIMATED, src: sib, note: 'Withdrawn behind the infantry as the columns close (estimated)' });
  b.kf(ROGERS, '13:42:30', { facing: 170, confidence: ESTIMATED, src: sib });
  b.hold(ROGERS, '14:33', { src: sib });
  b.kf(ROGERS, '14:34', { pos: [2760, 1470], facing: 170, state: 'marching', confidence: ESTIMATED, src: sib });
  b.kf(ROGERS, '14:34:30', { facing: 90, confidence: ESTIMATED, src: sib });
  b.kf(ROGERS, '14:38', { pos: [2832, 1668], facing: 90, waypoints: [[2832, 1470]], confidence: ESTIMATED, src: sib });
  b.kf(ROGERS, '14:38:30', { facing: 170, confidence: ESTIMATED, src: sib });
  b.kf(ROGERS, '14:42', { pos: [2660, 1668], facing: 170, state: 'engaged', confidence: ESTIMATED, src: sib, note: 'Back in its position in front of Kempt (estimated)' });
  b.hold(BYLANDT, '13:46', { src: sib });
  b.kf(BYLANDT, '13:47', { state: 'engaged', men: 2400, confidence: REC, src: sib, note: 'Opens fire, with little effect, as the skirmishers come on' });
  b.kf(BYLANDT, '13:49', { state: 'wavering', men: 2360, morale: 30, confidence: REC, src: sib });
  b.hold(BYLANDT, '13:49:45', { src: sib });
  b.kf(BYLANDT, '13:50', { pos: [2838, 1695], facing: 0, formation: 'column', state: 'routed', men: 2300, morale: 15, confidence: REC, src: sib, note: "Siborne: a hurried retreat, collective and simultaneous, through the British line and over the ridge. (Modern research, e.g. de Wit, puts the brigade behind the hedge by now and its retreat as less general.)" });
  b.kf(BYLANDT, '13:53', { pos: [2838, 1380], facing: 0, men: 2150, confidence: REC, src: sib });
  b.kf(BYLANDT, '13:55', { pos: [3050, 1250], facing: 60, men: 1900, waypoints: [[2860, 1310]], confidence: REC, src: sib });
  b.kf(BYLANDT, '13:58', { facing: 180, state: 'rallying', men: 1850, morale: 20, confidence: REC, src: sib, note: 'Behind the main ridge; kept there as a reserve for the rest of the day' });
  b.kf(BYLANDT, '14:40', { state: 'holding', morale: 30, confidence: ESTIMATED, src: sib });

  // ---------------------------------------------------------------- Kempt and Pack
  b.hold(KEMPT, '13:54', { src: sib });
  b.kf(KEMPT, '13:56', { pos: [2650, 1645], state: 'engaged', men: 1860, confidence: REC, src: sib, note: 'Picton moves Kempt\'s brigade forward close to the hedge' });
  melee(KEMPT, '13:58', [2675, 1647], [BOURGEOIS], { men: 1830, confidence: DOC, note: 'Volley into the deploying column and charge through the hedges ("Charge! charge! Hurrah!"); Picton killed; the struggle for the 32nd\'s colour' });
  melee(BOURGEOIS, '13:58', [2630, 1720], [KEMPT, UNION], { confidence: DOC });
  melee(KEMPT, '14:01', [2680, 1690], [BOURGEOIS], { men: 1780 });
  b.kf(KEMPT, '14:03', { pos: [2690, 1715], state: 'engaged', men: 1760, confidence: REC, src: sib, note: 'Kempt halts and re-forms: no support on his left' });
  b.kf(KEMPT, '14:06', { state: 'holding', confidence: REC, src: sib });
  b.kf(KEMPT, '14:16', { pos: [2650, 1630], facing: 170, waypoints: [[2700, 1645]], men: 1750, confidence: REC, src: sib });
  b.hold(PACK, '13:53', { src: sib });
  b.kf(PACK, '13:56', { pos: [3010, 1560], state: 'engaged', men: 1650, confidence: REC, src: sib });
  melee(PACK, '13:58', [3010, 1575], [MARC_LEAD], { men: 1630, confidence: DOC, note: '"92nd, you must charge!": the head of the column faces about as the Highlanders close; the Greys pass through them' });
  melee(MARC_LEAD, '13:58', [3010, 1630], [PACK, UNION], { confidence: DOC });
  melee(PACK, '14:03', [2960, 1630], [MARC_LEAD], { men: 1560, note: 'The Royal Scots and 42nd cross the hedge to help secure prisoners' });
  b.kf(PACK, '14:05', { pos: [2960, 1640], state: 'engaged', confidence: REC, src: sib });
  b.kf(PACK, '14:12', { pos: [3005, 1565], state: 'holding', men: 1540, confidence: REC, src: sib });
  b.hold(PACK, '14:42', { src: sib });
  b.kf(PACK, '14:49', { pos: [2945, 1600], men: 1530, confidence: REC, src: sib, note: 'Pack and Best close to their right on Kempt, filling the interval left by Bylandt' });
  b.hold('br-6div-4hanbde', '14:42', { src: sib });
  b.kf('br-6div-4hanbde', '14:49', { pos: [3230, 1500], men: 2540, confidence: REC, src: sib });

  // ---------------------------------------------------------------- the Union Brigade
  // through the interval between Kempt and Pack, then into the columns
  b.hold(UNION, '13:53', { src: sib });
  b.kf(UNION, '13:54', { formation: 'column', state: 'marching', confidence: REC, src: sib, note: 'Ponsonby wheels his brigade into the interval on Kempt\'s left' });
  b.kf(UNION, '13:55', { pos: [2720, 1295], facing: 90, confidence: REC, src: sib });
  b.kf(UNION, '13:56', { pos: [2838, 1300], facing: 180, confidence: REC, src: sib });
  b.kf(UNION, '13:58', { pos: [2838, 1530], facing: 180, state: 'engaged', confidence: REC, src: sib });
  melee(UNION, '13:58:15', [2842, 1655], [DONZ1, MARC_LEAD, BOURGEOIS], { confidence: DOC, note: 'The Union Brigade charges: Royals on the right, Inniskillings in the centre, Greys on the left' });
  melee(DONZ1, '13:58:15', [2845, 1725], [UNION], { confidence: DOC });
  melee(MARC_LEAD, '13:59', [3010, 1635], [PACK, UNION], { confidence: DOC });
  melee(BOURGEOIS, '14:00', [2640, 1740], [KEMPT, UNION], { men: 1500, confidence: DOC, note: 'Eagle of the 105e taken by Capt. Clark and Cpl Stiles of the Royals' });
  melee(UNION, '14:02', [2870, 1740], [DONZ1, MARC_LEAD, BOURGEOIS], { men: 1290 });
  melee(DONZ1, '14:02', [2860, 1800], [UNION], { men: 2400 });
  melee(MARC_LEAD, '14:02', [3030, 1700], [PACK, UNION], { men: 1450, note: 'Eagle of the 45e taken by Sgt Ewart of the Greys' });
  // Kempt's opponent breaks first
  b.kf(BOURGEOIS, '14:02', { pos: [2660, 1820], facing: 170, state: 'routed', men: 1250, morale: 10, confidence: REC, src: sib, note: 'Flees in disorder, pursued by the Royals to the foot of the valley; many prisoners' });
  // the Greys and Inniskillings on into the supporting columns
  melee(UNION, '14:05', [2960, 1850], [MARC_SUP, DONZ2, MARC_LEAD, DONZ1], { men: 1240 });
  melee(MARC_SUP, '14:05', [3160, 1900], [UNION], { confidence: DOC, note: 'The supporting column sinks under the charge: hundreds surrender' });
  melee(DONZ2, '14:05', [2800, 2000], [UNION], { confidence: REC });
  melee(MARC_LEAD, '14:05', [3060, 1820], [UNION], { men: 1150, state: 'melee' });
  melee(DONZ1, '14:05', [2960, 1930], [UNION], { men: 2050 });
  melee(UNION, '14:08', [3080, 1990], [MARC_SUP, DONZ2, MARC_LEAD, DONZ1], { men: 1200 });
  melee(MARC_SUP, '14:08', [3230, 2010], [UNION], { men: 1450 });
  melee(DONZ2, '14:08', [2860, 2100], [UNION], { men: 1850 });
  melee(MARC_LEAD, '14:08', [3110, 1960], [UNION], { men: 1000 });
  melee(DONZ1, '14:08', [3000, 2060], [UNION], { men: 1850 });
  // wild pursuit across the valley and into the guns
  melee(UNION, '14:10', [3300, 2090], [MARC_SUP], { men: 1170 });
  melee(MARC_SUP, '14:10', [3330, 2110], [UNION], { men: 1350 });
  b.kf(UNION, '14:11', { pos: [3380, 2140], facing: 160, state: 'engaged', men: 1150, confidence: REC, src: sib, note: 'No support at hand: Uxbridge sounds the rally in vain' });
  melee(UNION, '14:11:30', [3440, 2195], GUNS_HIT, { men: 1130, confidence: DOC, note: 'The Greys and many of the Royals and Inniskillings dash in among the batteries and ride along the line of guns, sabring gunners and horses' });
  for (const id of GUNS_HIT) melee(id, '14:11:30', b.last(id)!.pos as Vec, [UNION], { confidence: REC, src: sa, note: id === GUNS_HIT[0] ? 'Which batteries were overrun is not recorded; these two stand where the Greys struck' : undefined });
  melee(UNION, '14:16', [3450, 2190], GUNS_HIT, { men: 1080 });
  for (const id of GUNS_HIT) {
    melee(id, '14:16', b.last(id)!.pos as Vec, [UNION], { men: 110, morale: 30 });
    b.kf(id, '14:17', { state: 'wavering', confidence: REC, src: sib, note: id === GUNS_HIT[0] ? 'Between thirty and forty guns put out of action for much of the afternoon (Siborne)' : undefined });
    b.kf(id, '14:40', { state: 'holding', morale: 45, confidence: ESTIMATED, src: sib });
  }

  // ---------------------------------------------------------------- the counter-attack (14:13-14:30)
  b.hold(FARINE, '14:06', { src: ad });
  b.kf(FARINE, '14:07', { facing: 330, formation: 'column', state: 'marching', confidence: ESTIMATED, src: ad });
  b.kf(FARINE, '14:13', { pos: gap(3, 160), facing: 335, confidence: ESTIMATED, src: ad });
  b.kf(FARINE, '14:16', { pos: gap(3, -50), facing: 300, state: 'engaged', confidence: REC, src: ad, note: "Farine's cuirassiers (5e, 10e) come out through the guns against the Union Brigade's flank (modern accounts; Siborne: 'a strong and well formed body of cuirassiers')" });
  melee(FARINE, '14:17', [3510, 2140], [UNION], { confidence: REC, src: sa });
  melee(UNION, '14:17', [3440, 2165], [FARINE], { men: 1020, src: sa, note: 'Horses blown, the brigade falls back' });
  b.hold(LANCERS, '14:06', { src: sib });
  b.kf(LANCERS, '14:07', { formation: 'column', state: 'marching', confidence: ESTIMATED, src: sib });
  b.kf(LANCERS, '14:17', { pos: [3780, 1990], facing: 285, waypoints: [[4220, 2290], [4180, 2100]], confidence: REC, src: sib, note: "Jacquinot's lancers move down obliquely from the French right" });
  melee(LANCERS, '14:19', [3460, 2080], [UNION], { confidence: DOC });
  melee(UNION, '14:19', [3380, 2110], [LANCERS, FARINE], { men: 960 });
  melee(FARINE, '14:19', [3450, 2120], [UNION], { men: 860 });
  b.kf(FARINE, '14:21', { pos: [3500, 2130], facing: 150, state: 'rallying', confidence: REC, src: sa });
  b.kf(FARINE, '14:27', { pos: gap(3, 160), facing: 150, state: 'rallying', confidence: ESTIMATED, src: ad });
  b.kf(FARINE, '14:36', { pos: [3714, 2702], facing: 331, formation: 'line', state: 'holding', men: 850, waypoints: [[3640, 2550]], confidence: ESTIMATED, src: ad });
  melee(UNION, '14:22', [3200, 1960], [LANCERS], { men: 820, confidence: DOC, note: 'Overtaken by the lancers and chasseurs: Sir William Ponsonby, his horse stuck in a ploughed field, is speared' });
  melee(LANCERS, '14:22', [3250, 2000], [UNION, VANDELEUR], { confidence: DOC });
  melee(UNION, '14:25', [3020, 1840], [LANCERS], { men: 720 });
  melee(LANCERS, '14:25', [3080, 1880], [UNION, VANDELEUR], { men: 640 });
  b.kf(LANCERS, '14:27', { pos: [3190, 2010], facing: 120, state: 'wavering', men: 620, morale: 40, confidence: REC, src: sib, note: 'Checked by the double attack of the 12th and 16th Light Dragoons and driven down to the foot of the valley' });
  b.kf(LANCERS, '14:30', { pos: [3400, 2060], facing: 90, state: 'rallying', confidence: REC, src: sib });
  b.kf(LANCERS, '14:50', { pos: [4400, 2270], facing: 345, formation: 'line', state: 'holding', men: 610, morale: 55, waypoints: [[3900, 2000], [4180, 2100], [4220, 2290]], confidence: ESTIMATED, src: sib });
  // the remnant of the Union Brigade back through the interval to re-form below Mont-Saint-Jean
  b.kf(UNION, '14:27', { pos: [2860, 1720], facing: 340, formation: 'column', state: 'rallying', men: 680, morale: 25, confidence: REC, src: sib });
  b.kf(UNION, '14:30', { pos: [2832, 1520], facing: 0, men: 670, confidence: REC, src: sib });
  b.kf(UNION, '14:33', { pos: [2832, 1280], facing: 0, men: 665, confidence: REC, src: sib });
  b.kf(UNION, '14:38', { pos: [2620, 1180], facing: 175, formation: 'line', men: 660, waypoints: [[2700, 1220]], confidence: REC, src: sib, note: 'Re-forms in rear of a coppice below Mont-Saint-Jean farm: about half its strength lost' });
  b.kf(UNION, '14:55', { state: 'holding', morale: 35, confidence: ESTIMATED, src: sib });

  // ---------------------------------------------------------------- Vandeleur's covering charge
  b.hold(VANDELEUR, '14:08', { state: 'marching', src: sib });
  b.kf(VANDELEUR, '14:15', { pos: [3530, 1650], facing: 200, waypoints: [[3530, 1420]], confidence: REC, src: sib, note: "Vandeleur comes forward in open column of divisions past Best's brigade" });
  b.kf(VANDELEUR, '14:18', { pos: [3410, 1720], facing: 240, state: 'engaged', confidence: REC, src: sib });
  melee(VANDELEUR, '14:18:15', [3300, 1790], [DUR_L], { confidence: DOC, note: 'The 12th Light Dragoons charge through the last intact column (Durutte) and onto the lancers\' flank' });
  melee(DUR_L, '14:18:15', [3270, 1805], [VANDELEUR], { confidence: DOC });
  melee(VANDELEUR, '14:21', [3270, 1830], [DUR_L], { men: 1230 });
  melee(DUR_L, '14:21', [3280, 1850], [VANDELEUR], { men: 1750 });
  melee(VANDELEUR, '14:22', [3210, 1900], [LANCERS], { men: 1220, note: 'The 16th, with Vandeleur at their head, charge the lancers in front; Lt-Col Frederick Ponsonby falls' });
  melee(VANDELEUR, '14:25', [3110, 1860], [LANCERS], { men: 1170 });
  b.kf(VANDELEUR, '14:27', { pos: [3080, 1835], facing: 160, state: 'holding', confidence: REC, src: sib, note: 'Ordered not to pass the foot of the valley' });
  b.kf(VANDELEUR, '14:29', { formation: 'column', facing: 30, state: 'marching', confidence: REC, src: sib });
  b.kf(VANDELEUR, '14:42', { pos: [3360, 1300], facing: 165, state: 'holding', men: 1160, waypoints: [[3530, 1650], [3530, 1420]], confidence: REC, src: sib, note: 'Re-forms on the interior slope, more to the right than before' });
  // Durutte's left brigade breaks and falls back to the guns
  b.kf(DUR_L, '14:23', { pos: [3380, 1950], facing: 150, state: 'routed', men: 1600, morale: 15, confidence: REC, src: sib });

  // ---------------------------------------------------------------- d'Erlon's broken divisions rally behind the guns
  // Each broken brigade streams back to an interval of the guns (rallying as it nears them, so the crowd
  // funnels through the interval), passes it and re-forms on its starting slot behind the battery.
  // [id, routed from, interval, time at the interval, re-forming slot, men re-formed]
  const back: [string, string, number, string, Vec, number][] = [
    [BOURGEOIS, '14:02', 0, '14:12', behindGb(GB_GAPS[0]!, 150), 1000],
    // first through an interval goes to the rear slot behind it, the second to the front slot
    [DONZ1, '14:09', 1, '14:15', behindGb(GB_GAPS[1]!, 262), 1700],
    [DONZ2, '14:09', 1, '14:24', behindGb(GB_GAPS[1]!, 140), 1600],
    [MARC_LEAD, '14:09', 2, '14:23', behindGb(GB_GAPS[2]!, 140), 900],
    [MARC_SUP, '14:11', 2, '14:16', behindGb(GB_GAPS[2]!, 255), 1200],
    [DUR_L, '14:23', 3, '14:31', behindGb(GB_GAPS[3]!, 150), 1500],
  ];
  for (const [id, t0, gi, t1, slot, men] of back) {
    const m1 = b.minutes(t1);
    if (b.last(id)!.state !== 'routed') b.kf(id, t0, { facing: 165, formation: 'column', state: 'routed', morale: 10, confidence: REC, src: sib, note: id === BOURGEOIS ? undefined : 'Broken; streaming back across the valley, leaving many prisoners' });
    b.kfAt(id, m1 - 4, { pos: gap(gi, -220), facing: 170, state: 'rallying', confidence: REC, src: sib });
    b.kfAt(id, m1, { pos: gap(gi, -60), facing: 170, confidence: ESTIMATED, src: sib });
    b.kfAt(id, m1 + 3, { pos: gap(gi, 60), facing: 175, confidence: ESTIMATED, src: sib });
    b.kfAt(id, m1 + 6, { pos: gap(gi, 130), facing: 175, confidence: ESTIMATED, src: sib });
    b.kfAt(id, m1 + 10, { pos: slot, facing: 350, men, morale: 25, confidence: REC, src: sib, note: id === DONZ1 ? 'The retiring crowds disappear behind the foremost ridge to collect and re-form' : undefined });
    b.hold(id, '14:55', { state: 'holding', morale: 35, src: sib });
  }
  // Quiot gives up the orchard as the attack collapses
  b.kf(QUIOT, '14:06', { state: 'holding', confidence: ESTIMATED, src: sib });
  b.kf(QUIOT, '14:07', { facing: 170, state: 'marching', confidence: REC, src: sib });
  b.kf(QUIOT, '14:18', { pos: [2545, 2495], facing: 350, state: 'holding', men: 1900, morale: 50, waypoints: [[2495, 2210], [2500, 2420]], confidence: REC, src: sib, note: 'Falls back from La Haye Sainte to its starting point by the chaussée' });

  // ---------------------------------------------------------------- Papelotte
  b.hold(PAPELOTTE, '13:56', { state: 'engaged', src: sib });
  b.kf(PAPELOTTE, '14:02', { state: 'wavering', men: 800, morale: 45, confidence: REC, src: sib, note: "Durutte's skirmishers drive Capt. Rettberg's light company out of the farm" });
  b.kf(PAPELOTTE, '14:05', { pos: [3990, 1600], facing: 160, formation: 'column', state: 'rallying', confidence: REC, src: sib });
  b.kf(DUR_R, '14:05', { pos: [4040, 1790], state: 'engaged', confidence: REC, src: sib });
  b.kf(PAPELOTTE, '14:10', { state: 'engaged', confidence: REC, src: sib });
  b.kf(DUR_R, '14:12', { pos: [4010, 1840], men: 1680, confidence: REC, src: sib });
  b.kf(PAPELOTTE, '14:15', { pos: [4070, 1690], facing: 170, formation: 'garrison', state: 'engaged', men: 780, morale: 60, confidence: REC, src: sib, note: 'Reinforced by four more companies, the Nassauers retake the farm; a persistent skirmish follows along La Haie and Smohain' });
  b.kf(DUR_R, '14:40', { men: 1650, confidence: ESTIMATED, src: sib });

  // ---------------------------------------------------------------- Lambert comes up behind the Fifth Division
  b.hold(LAMBERT, '14:00', { state: 'marching', src: sib });
  b.kf(LAMBERT, '14:20', { pos: [2650, 1340], facing: 170, state: 'holding', waypoints: [[2700, 1000]], confidence: REC, src: sib, note: "Lambert's brigade, put in motion as Ponsonby charged, stands in column left of the chaussée in support of the Fifth Division" });

  events(w);
  w.b.holdAll('15:00');
}

function events(w: Waterloo): void {
  const { b } = w;
  const sib = src('siborne');
  const sa = src('sibAdkin');
  b.event('13:35', "D'Erlon's four divisions advance through the intervals of the Grand Battery, more than 16,000 men in heavy columns, to shouts of \"Vive l'Empereur!\". Bachelu's division moves up to the height by the chaussée in reserve.", ['fr-i-corps', 'fr-ii-5div'], 'documented', sib);
  b.event('13:45', "Quiot's brigade attacks the orchard of La Haye Sainte; after a stiff fight (to about 13:52) Major Baring's orchard companies fall back on the buildings.", [QUIOT, BARING], 'documented', sib);
  b.event('13:50', "Bylandt's Dutch-Belgian brigade, deployed on the exterior slope, fires a ragged volley and breaks, streaming back through the British line and over the ridge (Siborne; modern research has the brigade already behind the hedge and the flight less general).", [BYLANDT, BIJLEVELD], 'documented', sib);
  b.event('13:54', "Dubois' and Travers' cuirassiers ride down the KGL skirmishers and the Lüneburg battalion sent to reinforce La Haye Sainte; Lt-Col Klencke is wounded and the battalion all but destroyed.", [DUBOIS, TRAVERS, KGL_DET, KIELMANSEGGE], 'documented', sib);
  b.event('13:58', "Picton launches Kempt's brigade at the hedge: a volley into the deploying column, then the bayonet charge. Sir Thomas Picton is shot through the head and killed.", [KEMPT, BOURGEOIS], 'documented', sib);
  b.event('13:58', 'Pack orders the 92nd to charge the head of Marcognet\'s column as it crosses the hedge.', [PACK, MARC_LEAD], 'documented', sib);
  b.event('13:59', "Uxbridge launches the heavy cavalry: the Household Brigade against the cuirassiers west of the chaussée, the Union Brigade through Picton's infantry into d'Erlon's columns.", [HOUSEHOLD, UNION], 'documented', sib);
  b.event('14:00', "The Royals break Bourgeois' brigade; Captain Clark and Corporal Stiles take the eagle of the 105e de Ligne.", [UNION, BOURGEOIS], 'documented', sa);
  b.event('14:02', "The Scots Greys ride through the 92nd into Marcognet's division; Sergeant Ewart takes the eagle of the 45e de Ligne.", [UNION, MARC_LEAD, PACK], 'documented', sa);
  b.event('14:05', "The Greys and Inniskillings plunge on into the supporting columns, which collapse: some 3,000 prisoners are taken in all.", [UNION, MARC_SUP, DONZ2], 'documented', sib);
  b.event('14:07', "The Household Brigade drives the cuirassiers off the ridge and down past La Haye Sainte, until fire from Bachelu's light troops on the banks of the chaussée turns it back.", [HOUSEHOLD, DUBOIS, TRAVERS, BACH1], 'documented', sib);
  b.event('14:12', "Out of control, the Union Brigade gallops across the valley into the Grand Battery and rides along the line of guns, sabring gunners and horses.", [UNION, ...GUNS_HIT], 'documented', sib);
  b.event('14:15', "Reinforced, the Nassauers retake Papelotte from Durutte's skirmishers.", [PAPELOTTE, DUR_R], 'documented', sib);
  b.event('14:17', "Farine's cuirassiers and Jacquinot's lancers counter-attack the blown British dragoons.", [FARINE, LANCERS, UNION], 'reconstructed', sa);
  b.event('14:22', "Major-General Sir William Ponsonby, his horse stuck in a ploughed field, is caught and killed by the lancers.", [UNION, LANCERS], 'documented', sib);
  b.event('14:19', "Vandeleur's light dragoons come down to cover the retreat: the 12th charge through Durutte's column and into the lancers' flank, the 16th charge them in front. Lt-Col Frederick Ponsonby is left for dead.", [VANDELEUR, DUR_L, LANCERS], 'documented', sib);
  b.event('14:20', "Lambert's brigade comes up in column behind the Fifth Division, left of the chaussée.", [LAMBERT], 'documented', sib);
  b.event('14:40', "The attack has failed: about 3,000 prisoners and two eagles taken; Siborne has thirty to forty guns put out of action, of which only the two batteries struck are shown in melee here. The Union Brigade has lost about half its strength. The British cavalry re-forms on the ridge; Pack and Best close up on Kempt.", [UNION, HOUSEHOLD, VANDELEUR, PACK, 'br-6div-4hanbde', KEMPT], 'documented', sib);
  b.event('14:45', "D'Erlon's broken divisions re-form behind the Grand Battery.", ['fr-i-corps'], 'documented', sib);
}
