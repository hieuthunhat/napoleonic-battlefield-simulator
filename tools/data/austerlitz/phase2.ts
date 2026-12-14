/**
 * Phase 2, 09:00-11:00: the sun breaks through the mist over the Pratzen and Soult's two divisions climb out
 * of the bottom: Saint-Hilaire on Pratzen village and the heights south of it, Vandamme on the heights to the
 * north towards Staré Vinohrady. Kutuzov's 4th column (Miloradovich's Russians, Kollowrat's Austrians) is
 * caught in column of march; it shows a front, fights for about two hours and is thrown off the plateau.
 * Kamensky's brigade of Langeron's column turns back and fights on the Pratzeberg against Thiébault.
 * On the north flank Bernadotte crosses the Goldbach at Girschikowitz, Murat forms on his left and Lannes
 * advances astride the Olmütz road; the Grand Duke Constantine's uhlans charge Kellermann, run on into the
 * fire of Caffarelli's and Rivaud's infantry and are routed; the Russian Guard comes up to Blasowitz and loses
 * the village to Bernadotte. Bagration's guns cannonade the Santon. In the south Telnitz is retaken by the
 * Allies once the fog lifts, Sokolnitz changes hands between Langeron's and Przhebishevsky's men and Friant's
 * division, and the Austrian cavalry passes the Telnitz defile.
 *
 * Narrative and times: Stutterheim (1807) throughout (his "about two hours" for the fight on the Pratzen);
 * Duffy (1977) and Goetz (2005) for the French side, the sun, Kamensky's brigade and the Sokolnitz fighting.
 * Melee: only Nostitz's hussar charge on the 108e at Telnitz, where Stutterheim records some hundreds of the
 * French taken. The bayonet attacks on the Pratzen are stopped by fire (Stutterheim) and are shown short of
 * contact; the uhlans are stopped by fire before Kellermann's second line.
 */
import { ESTIMATED, type KfIn, type Time } from '../lib/builder';
import { bearing, type Vec } from '../lib/geo';
import type { UnitState } from '../../../src/data/schema';
import { TrackSource } from '../../../src/sim/track';
import { src, type Austerlitz } from './common';

const STUT = src('stut');
const SD = src('stutDuffy');
const DG = src('duffyGoetz');
const DUF = src('duffy');

/** Facing that points from a towards b. */
const toward = (a: Vec, b: Vec): number => Math.round(bearing(a, b));

type Arrive = KfIn & { facing: number; state: UnitState };

/** march with one source set for the en-route legs and the arrival (arrival keeps its own if given). */
function go(w: Austerlitz, id: string, start: Time, end: Time, path: Vec[], arrive: Arrive, srcs: string[], move: KfIn = {}): void {
  w.b.march(id, start, end, path, { src: srcs, ...arrive }, { src: srcs, ...move });
}

// ---------------------------------------------------------------------------------------------------------
// Unit ids
// ---------------------------------------------------------------------------------------------------------

const L10_1 = 'fr-iv-10leg-1';
const L10_2 = 'fr-iv-10leg-2';
const L14 = 'fr-iv-14lig';
const L36_1 = 'fr-iv-36lig-1';
const L36_2 = 'fr-iv-36lig-2';
const VARE = 'fr-iv-sthilaire-3bde';
const SH_ART = 'fr-iv-sthilaire-art';
const SCHINER = 'fr-iv-vandamme-1bde';
const L4_1 = 'fr-iv-4lig-1';
const L4_2 = 'fr-iv-4lig-2';
const L28 = 'fr-iv-28lig';
const CANDRAS = 'fr-iv-vandamme-3bde';
const V_ART = 'fr-iv-vandamme-art';
const IV_ART = 'fr-iv-art';

const ADVGD = 'ru-col4-advgd';
const ADV_DRAG = 'au-col4-advgd-drag';
const BERG = 'ru-col4-1bde';
const REPNIN = 'ru-col4-2bde';
const R4_ART = 'ru-col4-art';
const ROTT = 'au-col4-rottermund';
const JURC = 'au-col4-jurczik';
const A4_PION = 'au-col4-pion';
const A4_ART = 'au-col4-art';
const RYAZAN = 'ru-col2-ryazan';
const FANAG = 'ru-col2-fanagoria';

const GLADKOV = 'ru-col5-gladkov';
const UVAROV = 'ru-col5-uvarov';
const R5_ART = 'ru-col5-art';
const CARAMELLI = 'au-col5-caramelli';
const WEBER = 'au-col5-weber';
const A5_ART = 'au-col5-art';

const G_INF = 'ru-guard-inf';
const G_JAG = 'ru-guard-jager';
const G_CAV1 = 'ru-guard-cav-1bde';
const G_CAV2 = 'ru-guard-cav-2bde';
const G_ART = 'ru-guard-art';

const KELL1 = 'fr-cav-kellermann-1bde';
const KELL2 = 'fr-cav-kellermann-2bde';
const MILHAUD = 'fr-cav-milhaud';
const CAFF = ['fr-v-caffarelli-1bde', 'fr-v-caffarelli-2bde', 'fr-v-caffarelli-3bde'];
const RIV1 = 'fr-i-rivaud-1bde';
const RIV2 = 'fr-i-rivaud-2bde';

const HEUDELET = 'fr-iii-friant-3bde';
const KISTER = 'fr-iii-friant-1bde';
const LOCHET = 'fr-iii-friant-2bde';
const NOSTITZ = 'au-kien-nostitz';

// ---------------------------------------------------------------------------------------------------------
// The Pratzen: Saint-Hilaire against the 4th column and Kamensky
// ---------------------------------------------------------------------------------------------------------

function sthilaire(w: Austerlitz): void {
  const { b } = w;
  for (const id of [L10_1, L10_2, L14, L36_1, L36_2]) b.detach(id, '09:00');

  // Morand's 10e Léger leads, the 2nd battalion against the hill south-west of the village, the 1st round
  // the north side of it
  go(w, L10_2, '09:02', '09:18', [[4750, 7650], [4900, 8150]], { pos: [4950, 8300], facing: 95, state: 'engaged', formation: 'column', note: "Morand's 10e Léger climbs out of the bottom; its 2nd battalion makes for the hill where the Russian advance guard has posted a battalion" }, DG);
  go(w, L10_1, '09:02', '09:20', [[4800, 7450]], { pos: [5150, 7800], facing: 80, state: 'holding', formation: 'column', note: 'The 1st battalion passes north of Pratzen at a slow pace, without firing' }, DG);
  b.kf(L10_1, '09:28', { state: 'marching', confidence: ESTIMATED, src: STUT });
  b.kf(L10_1, '09:45', { pos: [5550, 7790], state: 'engaged', src: STUT, note: 'The Russians open fire at too great a distance; the French column comes on without firing a shot' });
  b.kf(L10_1, '09:50', { pos: [5600, 7790], formation: 'line', men: 720, src: STUT, note: 'At about a hundred paces the French open a general and destructive fire' });
  b.kf(L10_1, '10:00', { state: 'marching', confidence: ESTIMATED, src: STUT });
  b.kf(L10_1, '10:08', { pos: [6150, 7880], facing: 95, state: 'holding', src: STUT, note: 'The right of the French rests on the most elevated point of the heights' });
  b.kf(L10_1, '10:20', { state: 'engaged', src: STUT });
  // the Austrians fall on this, the first regiment on the crest: it gives way, is reinforced and comes back
  b.kf(L10_1, '10:24', { state: 'engaged', men: 640, src: STUT, note: 'Nearly surrounded by the Austrian battalions' });
  b.kf(L10_1, '10:30', { pos: [6030, 7880], state: 'wavering', men: 600, morale: 50, src: STUT, note: 'Forced to give ground' });
  b.kf(L10_1, '10:36', { state: 'rallying', morale: 60, src: STUT });
  b.kf(L10_1, '10:40', { pos: [6130, 7880], state: 'engaged', morale: 65, src: STUT, note: 'Reinforced, the regiment quickly regains the lost ground' });
  b.kf(L10_1, '10:50', { men: 560, src: STUT });
  b.kf(L10_1, '11:00', { pos: [6250, 7880], men: 540, src: STUT });

  b.kf(L10_2, '09:24', { state: 'holding', men: 720, confidence: ESTIMATED, src: STUT, note: 'The Russian battalion abandons the hill after a very short resistance' });
  go(w, L10_2, '09:45', '09:57', [[5250, 8300], [5500, 8300]], { pos: [5750, 8220], facing: 100, state: 'holding', formation: 'column' }, STUT);
  go(w, L10_2, '09:59', '10:08', [[5950, 8130]], { pos: [6080, 8070], facing: 105, state: 'holding', formation: 'line' }, STUT);
  b.kf(L10_2, '10:20', { state: 'engaged', src: STUT });
  b.kf(L10_2, '10:50', { men: 640, src: STUT });
  b.kf(L10_2, '11:00', { pos: [6200, 8090], men: 630, src: STUT });

  // Thiébault's brigade south of the village; once on the crest it forms an angle facing south, against
  // Kamensky's brigade on the Pratzeberg
  go(w, L14, '09:13', '09:44', [[4850, 7900], [5250, 8380]], { pos: [5500, 8430], facing: 100, state: 'holding', formation: 'column', note: "Thiébault's brigade climbs south of Pratzen behind the 10e Léger" }, DG);
  go(w, L36_1, '09:09', '09:46', [[4800, 7980], [5200, 8470]], { pos: [5350, 8530], facing: 100, state: 'holding', formation: 'column' }, DG);
  go(w, L36_2, '09:05', '09:48', [[4700, 8150], [4900, 8550]], { pos: [5250, 8640], facing: 100, state: 'holding', formation: 'column' }, DG);
  go(w, L14, '09:55', '10:08', [[5700, 8440]], { pos: [5800, 8450], facing: 175, state: 'holding', formation: 'line', note: 'Thiébault forms his brigade at an angle, facing south against Kamensky' }, STUT);
  go(w, L36_1, '09:55', '10:08', [[5450, 8500]], { pos: [5560, 8475], facing: 185, state: 'holding', formation: 'line' }, STUT);
  go(w, L36_2, '09:55', '10:08', [[5600, 8600], [5950, 8420]], { pos: [6100, 8360], facing: 160, state: 'holding', formation: 'line' }, STUT);
  for (const id of [L14, L36_1, L36_2]) b.kf(id, '10:12', { state: 'engaged', src: STUT });
  b.kf(L14, '10:46', { men: 1350, src: STUT, note: 'The Russians charge with the bayonet, shouting; the French receive them with a steady, well-supported fire' });
  b.kf(L36_1, '10:46', { men: 640, src: STUT });
  b.kf(L36_2, '10:46', { men: 650, src: STUT });
  for (const id of [L14, L36_1, L36_2]) b.hold(id, '11:00', { state: 'engaged', src: STUT });

  // Varé's brigade in second line, north of the village; it reinforces the 10e Léger on the crest
  go(w, VARE, '09:10', '09:50', [[4700, 7700], [5000, 7735]], { pos: [5150, 7700], facing: 85, state: 'holding', formation: 'column', note: "Varé's brigade (43e, 55e) follows in second line north of the village" }, DG);
  go(w, VARE, '10:05', '10:20', [[5700, 7700]], { pos: [5900, 7720], facing: 95, state: 'holding', formation: 'column' }, DG);
  go(w, VARE, '10:28', '10:34', [[6050, 7720]], { pos: [6120, 7730], facing: 100, state: 'engaged', formation: 'column', note: 'The reinforcement that lets the 10e Léger regain the crest' }, STUT);
  b.kf(VARE, '10:50', { men: 3150, src: STUT });
  b.kf(VARE, '11:00', { pos: [6260, 7730], men: 3120, src: STUT });

  // the guns: the division's battery with Thiébault, the corps reserve on the slope west of the village
  go(w, SH_ART, '09:15', '09:55', [[4800, 7800], [5250, 8300], [5700, 8330]], { pos: [5930, 8340], facing: 170, state: 'engaged', note: "Saint-Hilaire's guns with Thiébault's brigade fire on Kamensky's battalions" }, DG);
  go(w, IV_ART, '09:35', '10:00', [[4600, 7600]], { pos: [4950, 7350], facing: 80, state: 'engaged', confidence: ESTIMATED, note: 'The corps reserve artillery on the slope west of Pratzen (position estimated)' }, DG);
  b.hold(SH_ART, '10:30', { src: DG });
  b.hold(IV_ART, '10:30', { src: DG });
  b.hold(SH_ART, '11:00', { src: DG });
  b.hold(IV_ART, '11:00', { src: DG });
}

function vandamme(w: Austerlitz): void {
  const { b } = w;
  for (const id of [L4_1, L4_2, L28]) b.detach(id, '09:00');
  // Vandamme's columns climb on the right of Saint-Hilaire's towards the heights north of Pratzen
  go(w, CANDRAS, '09:05', '09:45', [[5150, 7050]], { pos: [5450, 7250], facing: 105, state: 'holding', formation: 'column', note: "Vandamme's right (Candras: 46e, 57e) climbs north of Pratzen beside Saint-Hilaire's left" }, DG);
  go(w, L4_1, '09:05', '09:45', [[4900, 6650]], { pos: [5250, 6780], facing: 100, state: 'holding', formation: 'column', note: "Ferey's brigade: the 4e Ligne (Major Bigarré; Joseph Bonaparte its colonel) and the 28e" }, DG);
  go(w, L4_2, '09:08', '09:47', [[4900, 6800]], { pos: [5300, 6950], facing: 100, state: 'holding', formation: 'column' }, DG);
  go(w, L28, '09:11', '09:49', [[4900, 6950]], { pos: [5350, 7120], facing: 95, state: 'holding', formation: 'column' }, DG);
  go(w, SCHINER, '09:12', '09:48', [[5000, 6450]], { pos: [5300, 6600], facing: 90, state: 'holding', formation: 'column', note: "Schiner's 24e Léger on Vandamme's left, towards the vineyards between Girschikowitz and Pratzen" }, DG);
  go(w, V_ART, '09:20', '09:45', [[4950, 6300]], { pos: [5100, 6250], facing: 100, state: 'engaged', confidence: ESTIMATED }, DG);

  // 09:50 under fire from Miloradovich's line; 10:00-10:10 deploy and press on up the slope
  b.kf(CANDRAS, '09:50', { state: 'engaged', src: STUT });
  for (const id of [L4_1, L4_2, L28, SCHINER]) b.hold(id, '09:52', { state: 'marching', src: STUT });
  go(w, CANDRAS, '10:00', '10:12', [[5700, 7260]], { pos: [5900, 7260], facing: 100, state: 'engaged', formation: 'line', men: 2950, note: 'The French open out their masses by degrees and form in several lines' }, STUT);
  go(w, L4_1, '09:52', '10:12', [[5600, 6790]], { pos: [5950, 6800], facing: 95, state: 'holding', formation: 'column' }, STUT);
  go(w, L4_2, '09:53', '10:13', [[5550, 6950]], { pos: [5800, 6950], facing: 95, state: 'holding', formation: 'column' }, STUT);
  go(w, L28, '09:54', '10:14', [[5500, 7100]], { pos: [5700, 7080], facing: 90, state: 'holding', formation: 'column' }, STUT);
  go(w, SCHINER, '09:54', '10:14', [[5600, 6600]], { pos: [5900, 6560], facing: 80, state: 'holding', formation: 'line' }, STUT);
  // 10:20-10:45 up the slope towards the Russians
  go(w, CANDRAS, '10:20', '10:40', [[6050, 7260]], { pos: [6150, 7260], facing: 95, state: 'engaged' }, STUT);
  go(w, L4_1, '10:20', '10:40', [[6150, 6800]], { pos: [6250, 6800], facing: 85, state: 'engaged', men: 800 }, STUT);
  go(w, L4_2, '10:21', '10:41', [[6000, 6950]], { pos: [6100, 6950], facing: 90, state: 'holding' }, STUT);
  go(w, L28, '10:22', '10:42', [[5900, 7080]], { pos: [6000, 7080], facing: 90, state: 'holding' }, STUT);
  go(w, SCHINER, '10:22', '10:38', [[6100, 6560]], { pos: [6200, 6560], facing: 75, state: 'engaged', note: 'The 24e Léger, coming on through the vineyards' }, STUT);
  // Caramelli's cuirassiers check the left for a moment (see liechtenstein())
  b.kf(SCHINER, '10:41', { men: 1220, src: STUT, note: 'Checked for a moment by the charge of the Lorraine Cuirassiers' });
  // 10:52-11:00 the counter-attack: the 4th column is driven off; Vandamme on the heights by Staré Vinohrady
  go(w, CANDRAS, '10:52', '11:00', [[6300, 7330]], { pos: [6400, 7380], facing: 95, state: 'engaged', men: 2850 }, STUT);
  go(w, L4_1, '10:52', '11:00', [[6500, 6780]], { pos: [6720, 6760], facing: 80, state: 'engaged', men: 790 }, STUT);
  go(w, L4_2, '10:52', '11:00', [[6350, 6930]], { pos: [6550, 6900], facing: 85, state: 'holding', men: 810 }, STUT);
  go(w, L28, '10:52', '11:00', [[6250, 7070]], { pos: [6450, 7050], facing: 90, state: 'holding', men: 1560 }, STUT);
  go(w, SCHINER, '10:52', '11:00', [[6450, 6530]], { pos: [6600, 6500], facing: 70, state: 'engaged', men: 1200 }, STUT);
  go(w, V_ART, '10:20', '10:40', [[5500, 6500]], { pos: [5850, 6700], facing: 95, state: 'engaged', confidence: ESTIMATED }, DG);
  b.hold(V_ART, '11:00', { src: DG });
}

function fourthColumn(w: Austerlitz): void {
  const { b } = w;
  // the advance guard: occupies Pratzen and the bridge beyond, posts a battalion on a hill in front of the
  // village; one unit here, shown on the hill (Stutterheim: the other battalion in the village)
  go(w, ADVGD, '09:02', '09:12', [[5750, 8320], [5400, 8410]], { pos: [5170, 8390], facing: 265, state: 'holding', formation: 'line', note: 'Monakhtin occupies Pratzen and the little bridge beyond it before the French skirmishers, and posts a battalion on a hill in front of the village' }, STUT);
  b.kf(ADVGD, '09:18', { state: 'engaged', src: STUT });
  b.kf(ADVGD, '09:24', { state: 'wavering', men: 680, morale: 45, src: STUT, note: 'Attacked by superior numbers, the advance guard abandons the hill after a very short resistance' });
  go(w, ADVGD, '09:25', '09:36', [[5450, 8420], [5800, 8330]], { pos: [6050, 8200], facing: 260, state: 'rallying', formation: 'column', men: 650 }, STUT, { state: 'wavering' });
  go(w, ADVGD, '09:44', '09:58', [[6400, 7800]], { pos: [6650, 7350], facing: 255, state: 'holding', morale: 55 }, STUT);
  b.kf(ADVGD, '10:30', { state: 'holding', confidence: ESTIMATED, src: STUT });
  go(w, ADVGD, '10:45', '10:55', [[6900, 7500]], { pos: [7150, 7650], facing: 255, state: 'wavering', men: 600, morale: 40 }, STUT);
  b.hold(ADVGD, '11:00', { src: STUT });

  go(w, ADV_DRAG, '09:00', '09:07', [[5700, 8400]], { pos: [5450, 8520], facing: 265, state: 'holding', formation: 'column', confidence: ESTIMATED, note: 'Two squadrons of Archduke John Dragoons with the advance guard' }, STUT);
  go(w, ADV_DRAG, '09:24', '09:40', [[5800, 8450], [6400, 8350]], { pos: [6700, 8400], facing: 260, state: 'holding' }, STUT);
  b.kf(ADV_DRAG, '10:20', { state: 'holding', confidence: ESTIMATED, src: STUT });
  go(w, ADV_DRAG, '10:52', '11:00', [[6850, 8680]], { pos: [7300, 8680], facing: 260, state: 'holding', confidence: ESTIMATED }, STUT);

  // Miloradovich's Russians march to the right of Pratzen and show a front
  go(w, BERG, '09:00', '09:22', [[6050, 7900]], { pos: [5820, 7700], facing: 255, state: 'holding', formation: 'line', note: "Berg's brigade (Little Russia Grenadiers, Smolensk) forms on the right of Pratzen" }, STUT);
  go(w, REPNIN, '09:00', '09:28', [[6150, 7700]], { pos: [5950, 7420], facing: 250, state: 'holding', formation: 'line', note: "Repnin's brigade (Novgorod, Apsheron) beside it" }, STUT);
  b.kf(BERG, '09:35', { state: 'engaged', src: STUT, note: 'The Russians open their fire at too great a distance, and without much effect' });
  b.kf(REPNIN, '09:35', { state: 'engaged', src: STUT });
  b.kf(BERG, '09:50', { men: 1750, src: STUT });
  b.kf(REPNIN, '09:50', { men: 1600, src: STUT });
  b.kf(BERG, '09:53', { state: 'wavering', morale: 45, src: STUT, note: 'Shaken by the French volley at a hundred paces' });
  b.kf(REPNIN, '09:53', { state: 'wavering', men: 1550, morale: 45, src: STUT });
  go(w, BERG, '09:54', '10:05', [[6050, 7620]], { pos: [6250, 7560], facing: 255, state: 'engaged', men: 1650, morale: 50 }, STUT, { state: 'wavering' });
  go(w, REPNIN, '09:54', '10:05', [[6150, 7380]], { pos: [6350, 7330], facing: 250, state: 'engaged', men: 1500, morale: 50 }, STUT, { state: 'wavering' });
  // 10:42 Miloradovich advances again on the right; Berg and Repnin wounded, the attack dies away
  b.kf(BERG, '10:40', { state: 'marching', confidence: ESTIMATED, src: STUT });
  b.kf(REPNIN, '10:40', { state: 'marching', confidence: ESTIMATED, src: STUT });
  b.kf(BERG, '10:46', { pos: [6380, 7470], state: 'engaged', men: 1500, src: STUT, note: 'Miloradovich advances on the right; Berg is wounded' });
  b.kf(REPNIN, '10:46', { pos: [6420, 7250], state: 'engaged', men: 1380, src: STUT, note: 'Repnin is wounded; the troops lose confidence and the attack slows to an uncertain pace' });
  b.kf(BERG, '10:51', { state: 'wavering', men: 1400, morale: 35, src: STUT });
  b.kf(REPNIN, '10:51', { state: 'wavering', men: 1300, morale: 35, src: STUT });
  go(w, BERG, '10:52', '11:00', [[6520, 7190]], { pos: [6950, 7160], facing: 255, state: 'routed', men: 1300, morale: 25, note: 'The 4th column loses the heights beyond recovery' }, STUT, { state: 'wavering' });
  go(w, REPNIN, '10:52', '11:00', [[6650, 7080]], { pos: [7100, 6980], facing: 250, state: 'routed', men: 1200, morale: 25 }, STUT, { state: 'wavering' });

  // the Russian guns in battery north of the road; lost in the clay at the end
  go(w, R4_ART, '09:02', '09:20', [[6700, 7700]], { pos: [6650, 7600], facing: 260, state: 'engaged', note: "The 4th column's Russian guns unlimber on the crest" }, STUT);
  b.hold(R4_ART, '10:00', { src: STUT });
  b.hold(R4_ART, '10:30', { src: STUT });
  b.hold(R4_ART, '10:52', { state: 'wavering', men: 330, morale: 30, src: STUT, note: 'Most of the column\'s artillery is lost, entangled in the deep clay' });
  b.hold(R4_ART, '11:00', { state: 'wavering', men: 300, morale: 25, src: STUT });

  // Kollowrat's Austrians: up the road, then against the heights on the left
  go(w, ROTT, '09:00', '09:40', [[6900, 7950], [6700, 8150]], { pos: [6550, 8180], facing: 275, state: 'holding', formation: 'column', note: "Rottermund's brigade (Kaunitz, Salzburg, Auersperg) forms on the left; all new levies" }, STUT);
  go(w, JURC, '09:00', '09:45', [[7200, 7950], [6800, 7950]], { pos: [6550, 7930], facing: 270, state: 'holding', formation: 'column', note: "Jurczik's brigade beside it" }, STUT);
  go(w, ROTT, '10:12', '10:20', [[6450, 8170]], { pos: [6380, 8160], facing: 280, state: 'engaged' }, STUT);
  go(w, JURC, '10:12', '10:20', [[6450, 7910]], { pos: [6400, 7900], facing: 270, state: 'engaged', note: 'The Austrians attack the French regiment first on the crest with coolness and intrepidity' }, STUT);
  b.kf(JURC, '10:30', { pos: [6300, 7900], men: 4300, src: STUT, note: 'The French regiment is forced back' });
  b.kf(ROTT, '10:30', { pos: [6340, 8150], men: 4250, src: STUT });
  b.kf(JURC, '10:38', { state: 'marching', confidence: ESTIMATED, src: STUT });
  b.kf(JURC, '10:41', { pos: [6430, 7900], state: 'holding', men: 4100, src: STUT, note: 'Thrown back as the French are reinforced' });
  b.kf(JURC, '10:44', { state: 'marching', confidence: ESTIMATED, src: STUT });
  b.kf(ROTT, '10:44', { state: 'marching', confidence: ESTIMATED, src: STUT });
  b.kf(JURC, '10:46', { pos: [6370, 7900], state: 'engaged', src: STUT, note: 'The general and desperate attack at the point of the bayonet; Jurczik is severely wounded' });
  b.kf(ROTT, '10:46', { pos: [6330, 8150], state: 'engaged', src: STUT, note: 'The Salzburg regiment and the battalion of Auersperg fight with much courage' });
  b.kf(JURC, '10:51', { state: 'wavering', men: 3700, morale: 35, src: STUT });
  b.kf(ROTT, '10:51', { state: 'wavering', men: 3800, morale: 35, src: STUT });
  go(w, JURC, '10:52', '11:00', [[6600, 7990]], { pos: [6850, 8150], facing: 285, state: 'routed', men: 3500, morale: 25, note: 'Without support, the Austrian brigades lose the heights and fall back towards Waschan' }, STUT, { state: 'wavering' });
  go(w, ROTT, '10:52', '11:00', [[6550, 8250]], { pos: [6800, 8420], facing: 285, state: 'routed', men: 3700, morale: 25 }, STUT, { state: 'wavering' });

  // pioneers and the Austrian guns stay back on the road
  go(w, A4_PION, '09:00', '09:30', [[7500, 7950]], { pos: [7350, 8100], facing: 270, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);
  go(w, A4_ART, '09:00', '09:40', [[7700, 7900]], { pos: [7080, 8150], facing: 270, state: 'engaged', confidence: ESTIMATED, note: "Kollowrat's position batteries on the rear slope (position estimated)" }, STUT);
  b.hold(A4_ART, '10:20', { src: STUT });
  b.hold(A4_ART, '10:52', { state: 'wavering', men: 380, src: STUT });
  b.hold(A4_ART, '11:00', { state: 'wavering', men: 360, src: STUT });
  b.hold(A4_PION, '10:30', { src: STUT });
  b.hold(A4_PION, '11:00', { state: 'wavering', src: STUT });
}

/** Kamensky's brigade of Langeron's column turns back to the Pratzeberg. */
function kamensky(w: Austerlitz): void {
  const { b } = w;
  const note = "Kamensky's brigade (Ryazan, Fanagoria Grenadiers) at the tail of Langeron's column turns back to the heights to face Soult's right. Stutterheim has these two regiments sent to reinforce a brigade 'under Kamensky'; Duffy has them as Kamensky's own brigade";
  go(w, RYAZAN, '09:24', '10:08', [[4150, 10450], [4700, 9700], [5300, 9100]], { pos: [5700, 8800], facing: 355, state: 'holding', formation: 'line', note }, SD);
  go(w, FANAG, '09:16', '10:10', [[4150, 10380], [4400, 10200], [5100, 9400], [5800, 9000]], { pos: [6060, 8760], facing: 345, state: 'holding', formation: 'line' }, SD);
  b.kf(RYAZAN, '10:12', { state: 'engaged', src: STUT });
  b.kf(FANAG, '10:12', { state: 'engaged', src: STUT });
  b.kf(RYAZAN, '10:40', { men: 1850, src: STUT });
  b.kf(FANAG, '10:40', { men: 1880, src: STUT });
  b.kf(RYAZAN, '10:42', { state: 'marching', src: STUT });
  b.kf(FANAG, '10:42', { state: 'marching', src: STUT });
  b.kf(RYAZAN, '10:46', { pos: [5720, 8620], state: 'engaged', src: STUT, note: 'Kamensky charges with the bayonet beside the Austrians; the fire makes a dreadful carnage in the compact Russian ranks' });
  b.kf(FANAG, '10:46', { pos: [6070, 8590], state: 'engaged', src: STUT });
  b.kf(RYAZAN, '10:50', { state: 'wavering', men: 1550, morale: 45, src: STUT });
  b.kf(FANAG, '10:50', { state: 'wavering', men: 1600, morale: 45, src: STUT });
  go(w, RYAZAN, '10:51', '10:56', [[5710, 8700]], { pos: [5700, 8800], facing: 355, state: 'engaged', morale: 50, note: 'Kamensky\'s brigade, which "always distinguished itself", holds on the Pratzeberg' }, STUT, { state: 'wavering' });
  go(w, FANAG, '10:51', '10:56', [[6065, 8680]], { pos: [6060, 8760], facing: 345, state: 'engaged', morale: 50 }, STUT, { state: 'wavering' });
  b.hold(RYAZAN, '11:00', { src: STUT });
  b.hold(FANAG, '11:00', { src: STUT });
}

// ---------------------------------------------------------------------------------------------------------
// The north flank: Bernadotte, Murat, Lannes, Liechtenstein, the Russian Guard, Bagration
// ---------------------------------------------------------------------------------------------------------

/** Caffarelli's and Rivaud's lines, with the interval the uhlans ride into. */
function northLine(w: Austerlitz): Map<string, Vec> {
  return w.row([6000, 4520], 90, [
    { id: CAFF[0]!, formation: 'line' },
    { id: CAFF[1]!, formation: 'line' },
    { id: CAFF[2]!, formation: 'line' },
    { id: RIV1, formation: 'line', pad: 330 },
    { id: RIV2, formation: 'line' },
  ], 40);
}

function bernadotte(w: Austerlitz, at: Map<string, Vec>): void {
  const { b } = w;
  // across the Goldbach by the bad, narrow bridge at Girschikowitz, Rivaud on the left, Drouet on the right
  go(w, RIV2, '09:12', '09:58', [[4800, 5045], [5200, 5065], [5800, 5470]], { pos: at.get(RIV2)!, facing: 90, state: 'holding', formation: 'line', note: "Bernadotte crosses the Goldbach by a bad, narrow bridge at Girschikowitz, a few musket shots from the enemy, and takes the direction of the heights of Blasowitz" }, STUT, { formation: 'column' });
  go(w, RIV1, '09:18', '10:02', [[4500, 5045], [4800, 5045], [5200, 5050], [5800, 5060]], { pos: at.get(RIV1)!, facing: 90, state: 'holding', formation: 'line', note: "Rivaud's division on the left of the corps" }, STUT, { formation: 'column' });
  go(w, 'fr-i-rivaud-art', '10:22', '10:50', [[4800, 5045], [5200, 5065], [5900, 5160]], { pos: [6180, 5180], facing: 90, state: 'engaged', confidence: ESTIMATED }, STUT);
  go(w, 'fr-i-drouet-1bde', '09:35', '10:20', [[4500, 5050], [4800, 5050], [5200, 5080]], { pos: [5500, 5800], facing: 100, state: 'holding', formation: 'column', note: "Drouet's division on the right, in second line" }, STUT);
  go(w, 'fr-i-drouet-2bde', '09:40', '10:28', [[4500, 5060], [4800, 5060], [5200, 5100]], { pos: [5500, 6160], facing: 100, state: 'holding', formation: 'column' }, STUT);
  go(w, 'fr-i-art', '10:26', '10:56', [[4500, 5060], [4800, 5060], [5300, 5120], [5600, 5300]], { pos: [5800, 5450], facing: 95, state: 'holding', confidence: ESTIMATED }, STUT);
  go(w, 'fr-i-drouet-art', '10:28', '10:58', [[4500, 5060], [4800, 5060], [5300, 5200]], { pos: [5800, 6000], facing: 100, state: 'holding', confidence: ESTIMATED }, STUT);
  b.kf(RIV1, '10:20', { state: 'engaged', src: STUT, note: 'The uhlans, carried through the battalions, take the fire of Rivaud on their left' });
  b.kf(RIV1, '10:30', { state: 'holding', men: 3400, src: STUT });
  b.hold(RIV1, '11:00', { src: STUT });
  // 10:40-11:00 Blasowitz: Rivaud's left brigade (Pacthod, 54e) carries the village from the Guard Jäger
  b.kf(RIV2, '10:30', { state: 'holding', confidence: ESTIMATED, src: STUT });
  go(w, RIV2, '10:32', '10:44', [[6400, 5420]], { pos: [6530, 5340], facing: 80, state: 'engaged', formation: 'column' }, STUT);
  b.kf(RIV2, '10:48', { men: 1500, src: STUT, note: 'Bernadotte\'s men carry Blasowitz' });
  go(w, RIV2, '10:49', '10:56', [[6560, 5320], [6740, 5160], [6830, 5230]], { pos: [6840, 5240], facing: 80, state: 'engaged', formation: 'garrison', men: 1450 }, STUT, { formation: 'garrison', state: 'engaged' });
  b.hold(RIV2, '11:00', { src: STUT });
    b.hold('fr-i-rivaud-art', '11:00', { src: STUT });
  for (const id of ['fr-i-drouet-1bde', 'fr-i-drouet-2bde', 'fr-i-art', 'fr-i-drouet-art']) b.hold(id, '11:00', { src: STUT });
}

function lannes(w: Austerlitz, at: Map<string, Vec>): void {
  const { b } = w;
  // Caffarelli south of the causeway, Suchet north of it; the Santon held by Claparède
  const caffNote = "Lannes moves forward on each side of the causeway, Caffarelli on the right";
  go(w, CAFF[0]!, '09:35', '10:05', [[5500, 3300]], { pos: at.get(CAFF[0]!)!, facing: 90, state: 'holding', formation: 'line', note: caffNote }, STUT, { formation: 'column' });
  go(w, CAFF[1]!, '09:37', '10:07', [[5500, 3600]], { pos: at.get(CAFF[1]!)!, facing: 90, state: 'holding', formation: 'line' }, STUT, { formation: 'column' });
  go(w, CAFF[2]!, '09:40', '10:10', [[5500, 3900]], { pos: at.get(CAFF[2]!)!, facing: 90, state: 'holding', formation: 'line' }, STUT, { formation: 'column' });
  go(w, 'fr-v-caffarelli-art', '09:25', '09:50', [[5700, 3500]], { pos: [6200, 3700], facing: 90, state: 'holding', confidence: ESTIMATED }, STUT);
  b.kf(CAFF[2]!, '10:20', { state: 'engaged', src: STUT, note: 'Caffarelli forms a line on the right of the charging uhlans and takes them in flank' });
  b.kf(CAFF[2]!, '10:30', { state: 'holding', men: 2440, src: STUT });
  b.kf('fr-v-caffarelli-art', '10:20', { state: 'engaged', src: STUT });
  b.kf('fr-v-caffarelli-art', '10:40', { state: 'holding', confidence: ESTIMATED, src: STUT });
  for (const id of [...CAFF, 'fr-v-caffarelli-art']) b.hold(id, '11:00', { src: STUT });

  go(w, 'fr-v-suchet-2bde', '10:00', '10:30', [[5100, 2750], [5450, 2700]], { pos: [5650, 2620], facing: 90, state: 'holding', formation: 'column', note: 'Suchet advances north of the causeway, on the left of Caffarelli' }, STUT);
  go(w, 'fr-v-suchet-3bde', '10:04', '10:34', [[5300, 2900]], { pos: [5650, 2880], facing: 90, state: 'holding', formation: 'column' }, STUT);
  go(w, 'fr-v-suchet-art', '09:55', '10:20', [[5500, 2720]], { pos: [5850, 2720], facing: 90, state: 'engaged', confidence: ESTIMATED }, STUT);
  b.hold('fr-v-suchet-1bde', '10:10', { state: 'engaged', src: DG, note: "Claparède's 17e Léger holds the Santon under the fire of Bagration's guns" });
  b.hold('fr-v-art', '10:10', { state: 'engaged', src: DG });
  for (const id of ['fr-v-suchet-1bde', 'fr-v-art', 'fr-v-suchet-2bde', 'fr-v-suchet-3bde', 'fr-v-suchet-art', 'fr-v-treilhard']) b.hold(id, '11:00', { src: DG });
}

function murat(w: Austerlitz): void {
  const { b } = w;
  const note = "Murat's cavalry forms in several lines on Bernadotte's left, between Girschikowitz and Krug; Kellermann's light horse in front";
  go(w, KELL1, '09:20', '09:52', [[5450, 4450], [6000, 4660]], { pos: [6400, 4660], facing: 90, state: 'holding', formation: 'line', note }, STUT, { formation: 'column' });
  go(w, KELL2, '09:20', '09:45', [[5200, 4500]], { pos: [5650, 4770], facing: 90, state: 'holding', formation: 'column', note: "Picard's brigade forms Kellermann's second line" }, STUT);
  go(w, MILHAUD, '09:40', '09:55', [[5000, 4430]], { pos: [5250, 4400], facing: 90, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);
  go(w, 'fr-cav-walther-1bde', '09:35', '09:52', [[4700, 4100]], { pos: [4900, 4250], facing: 90, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);
  go(w, 'fr-cav-walther-2bde', '09:36', '09:53', [[4700, 4250]], { pos: [4900, 4400], facing: 90, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);
  go(w, 'fr-cav-walther-3bde', '09:37', '09:54', [[4700, 4400]], { pos: [4900, 4550], facing: 90, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);

  // 10:13-10:30 the uhlans' charge: Kellermann's first line goes back through the interval of the infantry
  b.kf(KELL1, '10:12', { formation: 'column', state: 'holding', confidence: ESTIMATED, src: STUT });
  go(w, KELL1, '10:13', '10:18', [[6000, 4660], [5800, 4620]], { pos: [5500, 4560], facing: 90, state: 'holding', formation: 'column', note: 'Kellermann retires through the intervals of the infantry, drawing the uhlans after him' }, STUT);
  b.kf(KELL2, '10:20', { state: 'engaged', src: STUT, note: 'The uhlans reach the French second line in disorder and are received with determination' });
  b.kf(KELL2, '10:26', { state: 'holding', src: STUT });
  go(w, KELL1, '10:34', '10:44', [[5800, 4620], [6000, 4660]], { pos: [6350, 4660], facing: 90, state: 'holding', formation: 'line', men: 640 }, STUT);
  for (const id of [KELL1, KELL2, MILHAUD, 'fr-cav-walther-1bde', 'fr-cav-walther-2bde', 'fr-cav-walther-3bde']) b.hold(id, '11:00', { src: STUT });
}

function liechtenstein(w: Austerlitz): void {
  const { b } = w;
  // Uvarov's ten squadrons to Bagration's left
  go(w, UVAROV, '09:05', '09:40', [[8000, 6000], [8000, 4800]], { pos: [7500, 3850], facing: 250, state: 'holding', formation: 'column', note: "Liechtenstein sends ten squadrons under Uvarov to cover Bagration's left" }, STUT);
  b.hold(UVAROV, '10:10', { src: STUT });
  b.hold(UVAROV, '10:40', { src: STUT });
  b.hold(UVAROV, '11:00', { src: STUT });

  // the Grand Duke Constantine Uhlans: deploy on the Guard's left and charge without waiting for the line
  go(w, GLADKOV, '09:30', '09:52', [[7150, 6150], [7150, 5500]], { pos: [7100, 4700], facing: 255, state: 'holding', formation: 'column', note: "The Grand Duke Constantine Uhlans, now at the head of Liechtenstein's column, form on the Grand Duke's left" }, STUT);
  b.kf(GLADKOV, '10:12', { facing: 265, state: 'holding', src: STUT });
  go(w, GLADKOV, '10:13', '10:20', [[6600, 4660], [6100, 4660]], { pos: [5900, 4660], facing: 270, state: 'engaged', note: "Carried away by General Essen's ardour, the uhlans charge without support, pursue Kellermann's light horse through the battalions and come under the fire of Caffarelli on their right and Rivaud on their left" }, STUT, { state: 'marching' });
  b.kf(GLADKOV, '10:24', { men: 1150, morale: 30, src: STUT });
  b.kf(GLADKOV, '10:25', { state: 'routed', men: 1100, morale: 20, src: STUT, note: 'Put completely to the rout: above 400 men lost; Essen mortally wounded' });
  go(w, GLADKOV, '10:26', '10:40', [[6400, 4640], [7000, 4500], [8000, 4430]], { pos: [8500, 4380], facing: 260, state: 'routed', men: 1000 }, STUT, { state: 'routed' });
  go(w, GLADKOV, '10:41', '10:50', [[8650, 4330]], { pos: [8750, 4300], facing: 260, state: 'rallying', formation: 'column', morale: 30, note: "The uhlans re-form behind Bagration's corps" }, STUT, { state: 'routed' });
  b.hold(GLADKOV, '11:00', { state: 'holding', src: STUT });

  // the Austrian cuirassiers between Blasowitz and Pratzen; Caramelli charges Vandamme's left at 10:40
  go(w, CARAMELLI, '09:30', '09:45', [[7450, 6450]], { pos: [7400, 6400], facing: 260, state: 'holding', formation: 'column', note: 'Liechtenstein covers the ground between Blasowitz and Pratzen with the rest of his cavalry' }, STUT);
  go(w, WEBER, '09:30', '09:45', [[7650, 6300]], { pos: [7650, 6250], facing: 260, state: 'holding', formation: 'column' }, STUT);
  b.kf(CARAMELLI, '10:36', { facing: 265, state: 'holding', src: STUT });
  go(w, CARAMELLI, '10:37', '10:41', [[6900, 6480]], { pos: [6420, 6540], facing: 268, state: 'engaged', formation: 'line', note: "Caramelli charges with the Lorraine Cuirassiers the infantry coming through the vineyards between Girschikowitz and Pratzen; his horse is shot under him and Major Count Auersperg is killed" }, STUT, { state: 'marching' });
  b.kf(CARAMELLI, '10:45', { state: 'wavering', men: 540, morale: 45, src: STUT, note: 'The charge checks the French for a moment' });
  go(w, CARAMELLI, '10:46', '10:54', [[6900, 6450]], { pos: [7400, 6400], facing: 265, state: 'rallying', formation: 'column', men: 530 }, STUT, { state: 'wavering' });
  b.hold(CARAMELLI, '11:00', { state: 'holding', src: STUT });
  b.hold(WEBER, '10:30', { src: STUT });
  b.hold(WEBER, '11:00', { src: STUT });

  // the batteries of the 5th column
  go(w, R5_ART, '09:10', '09:40', [[7550, 7000]], { pos: [7600, 6900], facing: 255, state: 'engaged', confidence: ESTIMATED }, STUT);
  go(w, A5_ART, '09:10', '09:40', [[7350, 7000]], { pos: [7300, 6700], facing: 260, state: 'engaged', confidence: ESTIMATED }, STUT);
  for (const id of [R5_ART, A5_ART]) {
    b.hold(id, '10:10', { src: STUT });
    b.hold(id, '10:40', { src: STUT });
    b.hold(id, '11:00', { src: STUT });
  }
}

function russianGuard(w: Austerlitz): void {
  const { b } = w;
  const gNote = "The Grand Duke Constantine takes the Guard up to the heights by Blasowitz, meant as the reserve of the right, and finds himself in first line";
  go(w, G_CAV2, '09:10', '09:40', [[9100, 5850], [8600, 5900]], { pos: [8250, 5900], facing: 260, state: 'holding', formation: 'column' }, STUT);
  go(w, G_INF, '09:15', '09:50', [[9000, 5500], [8200, 5450]], { pos: [7700, 5450], facing: 260, state: 'holding', formation: 'column', note: gNote }, STUT);
  go(w, G_CAV1, '09:20', '09:55', [[9200, 5300], [8600, 5200]], { pos: [8250, 5150], facing: 260, state: 'holding', formation: 'column' }, STUT);
  go(w, G_ART, '09:25', '10:05', [[9500, 6100], [7700, 6100]], { pos: [7350, 5720], facing: 260, state: 'engaged', confidence: ESTIMATED, note: 'The Guard batteries in front of the infantry (position estimated)' }, STUT);
  // the Guard Jäger battalion into Blasowitz
  b.detach(G_JAG, '09:50');
  go(w, G_JAG, '09:51', '10:06', [[7480, 5330], [7250, 5260], [6930, 5080], [6790, 5110], [6770, 5150], [6840, 5220]], { pos: [6840, 5240], facing: 255, state: 'holding', formation: 'garrison', note: 'The Grand Duke hastens to occupy Blasowitz with the Guard Jäger battalion' }, STUT, { formation: 'column' });
  b.kf(G_JAG, '10:40', { state: 'engaged', src: STUT });
  b.kf(G_JAG, '10:48', { state: 'wavering', men: 220, morale: 35, src: STUT, note: 'Driven out of Blasowitz by Bernadotte' });
  go(w, G_JAG, '10:48', '10:56', [[6770, 5150], [6790, 5110], [6930, 5080], [7150, 5080]], { pos: [7300, 5150], facing: 255, state: 'rallying', formation: 'column', men: 200 }, STUT, { state: 'wavering', formation: 'garrison' });
  b.hold(G_JAG, '11:00', { state: 'holding', src: STUT });
  for (const id of [G_INF, G_CAV1, G_CAV2, G_ART]) {
    b.hold(id, '10:20', { src: STUT });
    b.hold(id, '10:50', { src: STUT });
  }
  b.hold(G_ART, '11:00', { src: STUT });
  for (const id of [G_INF, G_CAV1, G_CAV2]) b.hold(id, '11:00', { src: STUT });
}

function bagration(w: Austerlitz): void {
  const { b } = w;
  go(w, 'ru-bag-horse-art', '09:45', '10:10', [[7000, 3250]], { pos: [6600, 2760], facing: 265, state: 'engaged', confidence: ESTIMATED, note: "Bagration's horse batteries cannonade the Santon and Suchet's columns (position estimated)" }, DG);
  go(w, 'ru-bag-dolgorukov', '09:50', '10:15', [[7200, 2580]], { pos: [6850, 2560], facing: 265, state: 'holding', formation: 'column', confidence: ESTIMATED, note: "Dolgorukov's Jäger come forward to cover the guns; Stutterheim has three light battalions under Ulanius holding Krug and Holubitz" }, DG);
  b.hold('ru-bag-horse-art', '10:40', { src: DG });
  for (const id of ['ru-bag-horse-art', 'ru-bag-dolgorukov']) b.hold(id, '11:00', { src: DG });
  b.hold('ru-bag-foot-art', '10:00', { state: 'engaged', src: DG });
}

// ---------------------------------------------------------------------------------------------------------
// Telnitz and Sokolnitz
// ---------------------------------------------------------------------------------------------------------

function telnitz(w: Austerlitz): void {
  const { b, g } = w;
  const sq = g.at('telnitz-square');
  // 09:00-09:08 Nostitz's charge with two squadrons of Hessen-Homburg Hussars
  b.kf(NOSTITZ, '09:01', { formation: 'column', state: 'marching', src: STUT });
  b.kf(NOSTITZ, '09:04', { pos: [2530, 12100], facing: 250, meleeWith: [HEUDELET], waypoints: [[2700, 11900], [2560, 12030]], src: STUT, note: 'Nostitz makes a rapid charge with two squadrons of the Hessen-Homburg Hussars to check the French' });
  b.kf(HEUDELET, '09:04', { meleeWith: [NOSTITZ], src: STUT });
  b.kf(NOSTITZ, '09:08', { state: 'marching', men: 640, src: STUT });
  b.kf(HEUDELET, '09:08', { pos: [2400, 12130], state: 'wavering', men: 460, morale: 35, src: STUT, note: 'The charge checks the French infantry; some hundreds of them are made prisoners' });
  go(w, NOSTITZ, '09:08', '09:17', [[2520, 11950], [3100, 11800]], { pos: [4000, 11750], facing: 250, state: 'holding', formation: 'column' }, STUT);
  go(w, HEUDELET, '09:09', '09:22', [[2300, 11930], [2000, 11840]], { pos: [1750, 11550], facing: 110, state: 'rallying', formation: 'column' }, STUT, { state: 'wavering' });
  go(w, HEUDELET, '09:25', '09:40', [[1650, 11350]], { pos: [1550, 11150], facing: 100, state: 'holding', morale: 50, note: "The 108e falls back beyond the Goldbach; in the fog it has also been fired on by the 26e Léger" }, DUF);

  // 09:15-09:40 the fog lifts; the Allies come on again and the 1st column deploys in lines on the hill
  const J7 = 'ru-col1-7jag';
  const SZ1 = 'au-kien-szekler1';
  const SZ2 = 'au-kien-szekler2';
  go(w, J7, '09:10', '09:22', [[3200, 12050]], { pos: [3650, 12000], facing: 265, state: 'rallying', formation: 'column' }, STUT, { state: 'wavering' });
  go(w, SZ1, '09:10', '09:24', [[3200, 12250]], { pos: [3650, 12220], facing: 265, state: 'rallying', formation: 'column' }, STUT, { state: 'wavering' });
  go(w, 'au-kien-brod', '09:10', '09:24', [[3400, 12100]], { pos: [3850, 12020], facing: 265, state: 'rallying', formation: 'column' }, STUT, { state: 'wavering' });
  go(w, 'au-kien-pion', '09:12', '09:24', [[3400, 12350]], { pos: [3850, 12230], facing: 265, state: 'holding', formation: 'column' }, STUT);
  go(w, SZ2, '09:26', '09:36', [[2600, 12050], [2530, 12110], [2460, 12110], [2290, 12140]], { pos: sq, facing: 270, state: 'holding', formation: 'garrison', note: 'The fog disperses, the troops move forward again and the French abandon the village: Telnitz is retaken' }, STUT, { formation: 'garrison' });
  b.kf('ru-col1-newing', '09:15', { state: 'rallying', confidence: ESTIMATED, src: STUT });
  b.kf('ru-col1-newing', '09:40', { state: 'holding', morale: 60, src: STUT });
  go(w, 'au-kien-art', '09:15', '09:30', [[3100, 11800]], { pos: [2650, 11800], facing: 275, state: 'engaged', note: 'A cannonade takes place' }, STUT);
  const lineNote = 'The 1st column makes a deployment in several lines upon the hill';
  go(w, 'ru-col1-yaroslavl', '09:20', '09:46', [[3450, 11800]], { pos: [2850, 11950], facing: 270, state: 'holding', formation: 'line', note: lineNote }, STUT);
  go(w, 'ru-col1-vladimir', '09:22', '09:46', [[3550, 11800]], { pos: [3100, 11950], facing: 270, state: 'holding', formation: 'line' }, STUT);
  go(w, 'ru-col1-bryansk', '09:24', '09:46', [[3700, 11800]], { pos: [3350, 11950], facing: 270, state: 'holding', formation: 'line' }, STUT);
  b.hold('au-kien-art', '10:10', { state: 'holding', src: STUT });

  // the French withdraw entirely from the plain between Telnitz and Turas
  const L3_1 = 'fr-iv-3lig-1';
  const L3_2 = 'fr-iv-3lig-2';
  const abandon = 'The French abandon the plain between Telnitz and Turas and close up towards Sokolnitz';
  go(w, 'fr-iv-tir-corses', '09:35', '09:50', [[1550, 11600]], { pos: [1500, 11400], facing: 100, state: 'holding', formation: 'open-order', note: abandon }, STUT, { formation: 'column' });
  go(w, L3_1, '09:40', '10:00', [[1450, 11550]], { pos: [1300, 11300], facing: 110, state: 'holding', formation: 'line' }, STUT, { formation: 'column' });
  go(w, L3_2, '09:45', '10:05', [[1400, 11900]], { pos: [1150, 11520], facing: 110, state: 'holding', formation: 'line' }, STUT, { formation: 'column' });
  go(w, 'fr-iv-tir-po', '09:50', '10:05', [[1400, 12100]], { pos: [1250, 11760], facing: 105, state: 'holding', formation: 'open-order' }, STUT, { formation: 'column' });
  go(w, 'fr-iv-margaron', '09:50', '10:05', [[1100, 12200]], { pos: [850, 11880], facing: 100, state: 'holding', formation: 'line' }, STUT);

  // 10:05-10:40 Moritz Liechtenstein's and Stutterheim's cavalry pass the defile and draw up beyond it
  const pass: Vec[] = [[2700, 12300], [2550, 12060], [2300, 11930], [2000, 11840]];
  go(w, 'au-kien-mliechtenstein', '10:05', '10:25', pass, { pos: [1650, 12150], facing: 270, state: 'holding', formation: 'line', note: 'Once the French have entirely withdrawn, the defile is passed without opposition by the cavalry brigades of Prince Moritz Liechtenstein and General Stutterheim, which draw up in order of battle on the farther side' }, STUT, { formation: 'column' });
  go(w, 'au-kien-stutterheim', '10:10', '10:40', [[4000, 12450], [3300, 12480], ...pass], { pos: [1900, 11900], facing: 280, state: 'holding', formation: 'line', note: 'The French are not followed up: the link with the 2nd column is not yet made' }, STUT, { formation: 'column' });
}

function sokolnitz(w: Austerlitz): void {
  const { b, g } = w;
  const yard = g.at('sokolnitz-yard');
  /** open ground at the east and west ends of the village street, clear of the buildings */
  const eastYard: Vec = [2470, 10950];
  const westYard: Vec = [2190, 10920];
  const castle = g.at('sokolnitz-castle-yard');
  /** lanes through Sokolnitz between the buildings, from the yard to the west and east edges */
  const W_LANE: Vec[] = [[2250, 10905], [2240, 10945], [2220, 10965], [2040, 10965]];
  const J8 = 'ru-col2-8jag';
  const J7 = 'ru-col3-7jag';
  const L26_1 = 'fr-iv-26leg-1';
  const L26_2 = 'fr-iv-26leg-2';

  // 09:00-09:45 the cannonade; the 2nd and 3rd columns take the village and the castle
  b.kf(L26_1, '09:30', { men: 700, confidence: ESTIMATED, src: STUT, note: 'A heavy cannonade sets the village on fire' });
  go(w, L26_1, '09:36', '09:46', [...W_LANE, [1900, 10950]], { pos: [1750, 10950], facing: 95, state: 'holding', formation: 'line', men: 650, note: 'The two battalions of the 26e Léger give up Sokolnitz without much resistance' }, STUT, { formation: 'garrison' });
  go(w, L26_2, '09:36', '09:46', [[2600, 10400], [2300, 10420]], { pos: [2150, 10450], facing: 100, state: 'holding', formation: 'line', men: 700 }, STUT, { formation: 'column' });
  go(w, J8, '09:44', '09:56', [[2750, 10945]], { pos: eastYard, facing: 270, state: 'engaged', formation: 'garrison', note: "Langeron's 8th Jäger enter Sokolnitz" }, STUT, { formation: 'garrison' });
  b.hold(L26_1, '09:56', { src: STUT });
  b.hold(L26_2, '09:56', { src: STUT });
  go(w, J7, '09:46', '09:56', [[2850, 10380]], { pos: castle, facing: 270, state: 'engaged', formation: 'garrison', note: "Przhebishevsky's 7th Jäger take the castle; General Müller is wounded beyond the village" }, STUT, { formation: 'garrison' });
  go(w, 'ru-col2-vyborg', '09:35', '09:55', [[3100, 10900]], { pos: [2850, 10850], facing: 260, state: 'holding', formation: 'column' }, STUT);
  go(w, 'ru-col2-perm', '09:40', '10:00', [[3300, 10950]], { pos: [3050, 11050], facing: 260, state: 'holding', formation: 'column', note: 'The 2nd and 3rd columns cross each other at the village, and some confusion ensues' }, STUT);
  go(w, 'ru-col2-kursk', '09:42', '10:05', [[3450, 10900]], { pos: [3250, 10950], facing: 260, state: 'holding', formation: 'column' }, STUT);
  go(w, 'ru-col2-pion', '09:02', '09:10', [[4150, 10600]], { pos: [4250, 10650], facing: 250, state: 'holding', formation: 'column', confidence: ESTIMATED }, DG);
  go(w, 'ru-col2-isayev', '09:02', '09:08', [[4250, 10500]], { pos: [4350, 10560], facing: 250, state: 'holding', formation: 'column', confidence: ESTIMATED }, DG);
  go(w, 'ru-col3-narva', '10:15', '10:30', [[3250, 10500]], { pos: [3050, 10650], facing: 250, state: 'holding', formation: 'column', confidence: ESTIMATED }, DG);

  // Friant's division comes up from Telnitz road; Lochet's brigade retakes Sokolnitz at about ten
  go(w, KISTER, '09:00', '09:40', [[1700, 10750]], { pos: [1980, 10600], facing: 95, state: 'holding', formation: 'column', note: "Kister's brigade (15e Léger, 33e) turns north towards Sokolnitz" }, DG);
  go(w, LOCHET, '09:05', '09:48', [[1400, 10900], [1700, 10920]], { pos: [1950, 10900], facing: 90, state: 'holding', formation: 'column', note: "Lochet's brigade (48e, 111e) comes up to retake Sokolnitz" }, DG);
  go(w, 'fr-iii-friant-art', '09:00', '09:35', [[1300, 10300]], { pos: [1650, 10600], facing: 95, state: 'engaged' }, DG);
  b.kf(LOCHET, '10:00', { state: 'engaged', src: DG });
  b.kf(J8, '10:02', { men: 1100, src: DG });
  go(w, J8, '10:04', '10:14', [[2750, 10945]], { pos: [2850, 11050], facing: 270, state: 'wavering', formation: 'column', men: 1000, morale: 40 }, DG, { formation: 'garrison', state: 'wavering' });
  go(w, LOCHET, '10:06', '10:16', [[1990, 10920]], { pos: westYard, facing: 90, state: 'engaged', formation: 'garrison', men: 1300, note: 'The 48e storms back into Sokolnitz (Duffy, Goetz; Stutterheim does not record it)' }, DG, { formation: 'garrison', state: 'engaged' });
  b.kf(KISTER, '10:16', { state: 'engaged', src: DG });
  b.kf(J8, '10:24', { state: 'rallying', morale: 50, src: DG });

  // 10:36-10:50 the Russians mass and take the village again; Friant holds the edge beyond it
  b.kf(J8, '10:34', { state: 'holding', morale: 55, src: DG });
  go(w, LOCHET, '10:36', '10:46', [[1990, 10920]], { pos: [1950, 10900], facing: 90, state: 'engaged', formation: 'line', men: 1150, note: 'Driven out again by weight of numbers, Lochet holds the edge of the village' }, DG, { formation: 'garrison', state: 'engaged' });
  go(w, J8, '10:38', '10:50', [[2750, 10945]], { pos: eastYard, facing: 270, state: 'engaged', formation: 'garrison', men: 950 }, DG, { formation: 'garrison', state: 'engaged' });
  b.kf('ru-col2-vyborg', '10:40', { state: 'engaged', src: DG });
  b.kf('ru-col2-vyborg', '10:55', { men: 1800, src: DG });

  // Levasseur's brigade comes down from Kobelnitz to the pheasantry
  go(w, 'fr-iv-legrand-3bde', '09:40', '10:15', [[2200, 9300], [2450, 9650]], { pos: [2550, 9980], facing: 120, state: 'holding', formation: 'column', note: "Levasseur's brigade (18e, 75e) comes down from Kobelnitz towards the pheasantry and the castle" }, DG);
  b.kf('fr-iv-legrand-3bde', '10:30', { state: 'engaged', src: DG });
  b.kf(J7, '10:30', { men: 800, confidence: ESTIMATED, src: DG });
}

// ---------------------------------------------------------------------------------------------------------
// Parents whose children all have their own tracks from 09:00: keep the parent's (undrawn) track with them
// ---------------------------------------------------------------------------------------------------------

/** IV Corps brigades whose battalions have their own tracks from 09:00; their tracks follow them (followBrigades). */
export const FOLLOWED = ['fr-iv-sthilaire-1bde', 'fr-iv-sthilaire-2bde', 'fr-iv-vandamme-2bde'];

/**
 * The FOLLOWED brigades' tracks, 09:00-17:00, from their battalions. Run after every phase and after the day's
 * losses (losses.ts), so the brigades' men are the sum of their battalions'; the phases leave them out of holdAll.
 */
export function followBrigades(w: Austerlitz): void {
  for (const p of FOLLOWED) follow(w, p, '09:00', '11:00');
  for (const p of FOLLOWED) follow(w, p, '11:00', '13:30');
  for (const p of FOLLOWED) follow(w, p, '13:30', '17:00', 10, '');
}

/**
 * Keyframes for `parent` every `step` minutes over (from, to]: men-weighted centre of its children. The first
 * one carries `firstNote` (pass undefined for none).
 */
export function follow(
  w: Austerlitz, parent: string, from: Time, to: Time, step = 10,
  firstNote: string | undefined = 'Its battalions have their own tracks from 09:00; this is their centre',
): void {
  const { b } = w;
  const kids = (b.node(parent).children ?? []).map((k) => k.id);
  const srcData = new TrackSource(b.data());
  const m0 = b.minutes(from);
  const m1 = b.minutes(to);
  for (let m = m0 + step; m <= m1; m += step) {
    const ss = kids.map((k) => srcData.at(m).get(k)).filter((s) => s !== undefined);
    const men = ss.reduce((a, s) => a + s.men, 0);
    const big = ss.reduce((a, s) => (s.men > a.men ? s : a));
    let fx = 0;
    let fy = 0;
    for (const s of ss) {
      fx += Math.sin(s.facing) * s.men;
      fy += Math.cos(s.facing) * s.men;
    }
    const h = 7 + Math.floor(m / 60);
    const t = `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    b.kf(parent, t, {
      pos: [ss.reduce((a, s) => a + s.pos[0] * s.men, 0) / men, ss.reduce((a, s) => a + s.pos[1] * s.men, 0) / men],
      facing: (Math.atan2(fx, fy) * 180) / Math.PI,
      formation: big.formation,
      state: big.state === 'melee' ? 'engaged' : big.state,
      men,
      morale: ss.reduce((a, s) => a + s.morale * s.men, 0) / men,
      confidence: big.confidence,
      src: [...new Set(ss.flatMap((s) => s.sourceRefs))].sort(),
      note: m === m0 + step ? firstNote : undefined,
    });
  }
}

// ---------------------------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------------------------

function events(w: Austerlitz): void {
  const { b } = w;
  b.event('09:00', '"The sun of Austerlitz": the mist in the valleys thins and a bright winter sun breaks over the Pratzen. From the Žuráň Napoleon sends Soult forward; Saint-Hilaire\'s and Vandamme\'s columns climb out of the bottom below Pratzen, at a slow pace and without firing.', ['fr-iv-sthilaire', 'fr-iv-vandamme'], 'reconstructed', DG);
  b.event('09:00', "Kutuzov, at the head of the 4th column with the Tsar, sees a massive French column suddenly appear in the bottom in front of Pratzen. Monakhtin's advance guard occupies the village and the little bridge beyond it before the French skirmishers and posts a battalion on a hill in front of the village. Kutuzov orders the column to show a front and sends to Liechtenstein for cavalry.", [ADVGD, ADV_DRAG, 'ru-col4', 'au-col4'], 'documented', STUT);
  b.event('09:04', "At Telnitz, as the 108e pushes on in the fog, General Nostitz charges it with two squadrons of the Hessen-Homburg Hussars. The French infantry is checked and some hundreds of them are taken prisoner.", [NOSTITZ, HEUDELET], 'documented', STUT);
  b.event('09:12', "Bernadotte crosses the Goldbach at Girschikowitz by a bad, narrow bridge a few musket shots from the enemy, Rivaud's division on the left and Drouet's on the right, and takes the direction of the heights of Blasowitz. Murat's cavalry forms in several lines on his left; Lannes moves forward on each side of the Olmütz causeway, Caffarelli on the right and Suchet on the left.", ['fr-i-corps', 'fr-cav-reserve', 'fr-v-corps', RIV2], 'documented', STUT);
  b.event('09:24', "Kamensky's brigade (Ryazan and Fanagoria Grenadiers), at the tail of Langeron's column, turns back up the heights to face Soult's right. Stutterheim has these two regiments sent by Kutuzov to reinforce a brigade 'under Kamensky'; Duffy treats them as Kamensky's own brigade.", ['ru-col2-2bde', RYAZAN, FANAG], 'reconstructed', SD);
  b.event('09:24', "Attacked by superior numbers, Morand's 10e Léger in front, the Russian advance guard abandons its hill in front of Pratzen after a very short resistance.", [ADVGD, L10_2], 'documented', STUT);
  b.event('09:36', "At Telnitz the fog disperses, the Allies move forward again and the French abandon the village: Telnitz is retaken.", ['au-kien-szekler2'], 'documented', STUT);
  b.event('09:46', "Dokhturov's 1st column deploys in several lines on the hill east of Telnitz; Telnitz and the defile are held by some battalions with artillery, and a cannonade follows.", ['ru-col1-yaroslavl', 'ru-col1-vladimir', 'ru-col1-bryansk'], 'documented', STUT);
  b.event('09:56', "Sokolnitz falls to Langeron's and Przhebishevsky's columns after a long cannonade has set it on fire: the two battalions of the 26e Léger give up the village and the castle without much resistance. The two columns cross each other in the village and some confusion follows.", ['fr-iv-26leg-1', 'fr-iv-26leg-2', 'ru-col2-8jag', 'ru-col3-7jag'], 'documented', STUT);
  b.event('09:50', "North of Pratzen Miloradovich's Russians open fire at too great a distance; the French columns come on without firing and at about a hundred paces open a general and very destructive fire. The Russians are shaken.", [L10_1, CANDRAS, BERG, REPNIN], 'documented', STUT);
  b.event('09:50', "The Russian Guard reaches the heights by Blasowitz to form the reserve of the right and finds itself in first line, facing Rivaud's skirmishers and Kellermann's light cavalry. The Grand Duke Constantine hastens to put the Guard Jäger battalion into Blasowitz.", ['ru-guard', G_JAG], 'documented', STUT);
  b.event('10:08', "The French open out their masses into several lines and march rapidly up the height, their left on the church of Pratzen and their right on the highest point of the heights. Thiébault's brigade forms at an angle facing south, against Kamensky's brigade on the Pratzeberg.", [L10_1, L10_2, L14, L36_1, L36_2], 'documented', STUT);
  b.event('10:10', "Bagration's horse batteries come forward and cannonade the Santon and Suchet's columns; Claparède's 17e Léger holds the hill (positions estimated).", ['ru-bag-horse-art', 'fr-v-suchet-1bde'], 'estimated', DG);
  b.event('10:16', "Friant's Lochet brigade (48e, 111e) storms back into Sokolnitz; Kister's brigade and the division's guns support it from the west bank. Stutterheim does not record this counter-attack; Duffy and Goetz do.", [LOCHET, KISTER], 'reconstructed', DG);
  b.event('10:13', "The Grand Duke Constantine Uhlans, the first of Liechtenstein's regiments to deploy, charge without waiting for the rest of the line, led by General Essen. Kellermann's light horse retires through the intervals of the infantry and the uhlans pursue it through the battalions.", [GLADKOV, KELL1], 'documented', STUT);
  b.event('10:20', "The uhlans reach Kellermann's second line in disorder and are received with determination, taken between the fire of Caffarelli's division on their right and Rivaud's on their left. They lose above 400 men; Essen is mortally wounded. Routed, they ride back and re-form behind Bagration's corps.", [GLADKOV, KELL2, CAFF[2]!, RIV1], 'documented', STUT);
  b.event('10:20', "Kollowrat sends the Austrian brigades of Jurczik and Rottermund against the heights. These new levies fall with coolness on the French regiment first on the crest and force it back, but the French are reinforced and quickly regain the ground.", [JURC, ROTT, L10_1, VARE], 'documented', STUT);
  b.event('10:25', "The Austrian cavalry brigades of Moritz Liechtenstein and Stutterheim pass the Telnitz defile without opposition and draw up beyond it. The French have abandoned the plain between Telnitz and Turas but are not followed up: the link with the 2nd column is not yet made.", ['au-kien-mliechtenstein'], 'documented', STUT);
  b.event('10:41', "Caramelli charges with the Lorraine Cuirassiers the French infantry coming through the vineyards between Girschikowitz and Pratzen to take the Russians in flank. He has his horse shot under him and the regiment's major, Count Auersperg, is killed; the charge checks the French for a moment.", [CARAMELLI, SCHINER], 'documented', STUT);
  b.event('10:46', "The last effort on the Pratzen: the Austrian brigades and Kamensky's charge with the bayonet, the Russians shouting, while Miloradovich advances on the right. The French receive them with a steady fire that makes a dreadful carnage in the compact ranks. Berg and Repnin are wounded and their men lose heart; the Austrian General Jurczik is severely wounded.", [JURC, ROTT, RYAZAN, FANAG, BERG, REPNIN], 'documented', STUT);
  b.event('10:48', "Blasowitz is attacked and carried by Bernadotte's corps; the Guard Jäger battalion falls back on the Guard.", [RIV2, G_JAG], 'documented', STUT);
  b.event('10:52', "The French attack in turn and the 4th column loses the heights of Pratzen beyond recovery, with most of its artillery, which is stuck in the deep clay. Miloradovich's Russians fall back towards Krzenowitz, Kollowrat's Austrians towards Waschan. The action on the Pratzen has lasted about two hours. Kamensky's brigade still holds the Pratzeberg.", ['ru-col4', 'au-col4', BERG, REPNIN, JURC, ROTT, R4_ART, CANDRAS, L4_1], 'documented', STUT);
}

export function phase2(w: Austerlitz): void {
  const at = northLine(w);
  sthilaire(w);
  vandamme(w);
  fourthColumn(w);
  kamensky(w);
  bernadotte(w, at);
  lannes(w, at);
  murat(w);
  liechtenstein(w);
  russianGuard(w);
  bagration(w);
  telnitz(w);
  sokolnitz(w);
  events(w);
  // the IV Corps brigades that follow their battalions are derived once the day's losses are in (generate.ts)
  w.b.holdAll('11:00', (id) => !FOLLOWED.includes(id));
}
