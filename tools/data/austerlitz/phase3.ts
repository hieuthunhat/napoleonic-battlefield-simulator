/**
 * Phase 3, 11:00-13:30: the Allied centre is broken. Liechtenstein's cuirassiers cover the 4th column as it
 * goes back off the Pratzen, the Russians towards Krzenowitz and the Austrians towards Waschan. Saint-Hilaire
 * drives Kamensky's brigade off the Pratzeberg. Napoleon brings the reserve (the Guard and Oudinot's
 * grenadiers) up onto the plateau, and Bernadotte sends Drouet's division forward between Blasowitz and
 * Vandamme. North of the Olmütz road Lannes advances in column against Bagration, who sends almost all of his
 * cavalry to Uvarov; the two cavalries exchange charges. In the south the three Allied columns stand in
 * Sokolnitz and before Telnitz and no longer act together.
 *
 * About 12:45 the Grand Duke Constantine takes the Russian Guard down from the heights behind Blasowitz
 * against Vandamme's left. His infantry drives in the French skirmishers with the bayonet; the Life Guard Horse
 * rides into the I/4e Ligne and takes its eagle, and the 24e Léger gives way. Drouet's battalions let the
 * fugitives through and fire into the Russian flank. Napoleon sends Bessières: Rapp charges with the Guard
 * chasseurs à cheval and Mamelukes, the Chevalier Guard counter-charges, the Guard horse grenadiers decide it,
 * and the Russian Guard goes back to the heights it started from, its hussars checking the pursuit.
 *
 * Narrative: Stutterheim (1807) for the Allied side, the 4th column's retreat, Liechtenstein, the Russian
 * Guard's attack and the eagle of "a battalion of the fourth regiment", Rapp and the horse grenadiers, Prince
 * Repnin, Lannes and Uvarov. Duffy (1977) and Goetz (2005) for the French side, the order of the Guard cavalry
 * charges (chasseurs and Mamelukes first, then the Chevalier Guard against them, then the horse grenadiers),
 * Drouet's intervention, Kamensky on the Pratzeberg and the clock times (Stutterheim gives none for this
 * phase). Stutterheim puts Bessières' charge on the Russian infantry before the Life Guard Horse's charge; the
 * tracks follow Duffy's order and say so on the event.
 *
 * Melee (documented contact only): the Life Guard Horse and the I/4e Ligne (eagle taken); Rapp's chasseurs
 * and Mamelukes and the Life Guard Horse; the Chevalier Guard and Rapp's chasseurs and Mamelukes; the
 * Chevalier Guard and the horse grenadiers ("closely engaged", Stutterheim). The Guard infantry's bayonet
 * charge drives skirmishers in and is shown short of contact; the cavalry charges north of the road ("fine
 * charges on both sides", Stutterheim, with no contact recorded) pull up short and fall back to re-form.
 */
import { ESTIMATED, type KfIn, type Time } from '../lib/builder';
import type { Vec } from '../lib/geo';
import type { UnitState } from '../../../src/data/schema';
import { src, type Austerlitz } from './common';
import { follow } from './phase2';

const STUT = src('stut');
const SD = src('stutDuffy');
const DG = src('duffyGoetz');

type Arrive = KfIn & { facing: number; state: UnitState; pos: Vec };

/** march along `wps` to `arrive.pos` (reached at `end`); en-route legs estimated, arrival reconstructed. */
function go(w: Austerlitz, id: string, start: Time, end: Time, wps: Vec[], arrive: Arrive, srcs: string[], move: KfIn = {}): void {
  w.b.march(id, start, end, [...wps, arrive.pos], { src: srcs, ...arrive }, { src: srcs, ...move });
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

const DROUET1 = 'fr-i-drouet-1bde';
const DROUET2 = 'fr-i-drouet-2bde';
const DROUET_ART = 'fr-i-drouet-art';

const HULIN = 'fr-guard-hulin';
const SOULES = 'fr-guard-soules';
const LECCHI = 'fr-guard-lecchi';
const ORDENER = 'fr-guard-ordener';
const MORLAND = 'fr-guard-morland';
const CHASS = 'fr-guard-chasseurs';
const MAMS = 'fr-guard-mamelukes';
const GEND = 'fr-guard-gendarmes';
const FG_ART = 'fr-guard-art';
const GREN = ['fr-gren-1bde', 'fr-gren-2bde', 'fr-gren-3bde'];

const G_INF = 'ru-guard-inf';
const PREOB = 'ru-guard-preob';
const SEMEN = 'ru-guard-semen';
const IZMAIL = 'ru-guard-izmail';
const LEIBGREN = 'ru-guard-leibgren';
const G_PION = 'ru-guard-pion';
const G_JAG = 'ru-guard-jager';
const G_CAV1 = 'ru-guard-cav-1bde';
const G_CAV2 = 'ru-guard-cav-2bde';
const CHEVAL = 'ru-guard-chevaliers';
const LGHORSE = 'ru-guard-lghorse';
const LGHUSSAR = 'ru-guard-lghussar';
const LGCOSSACK = 'ru-guard-lgcossack';
const G_ART = 'ru-guard-art';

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
const R3_ART = 'ru-col3-art';

const UVAROV = 'ru-col5-uvarov';
const R5_ART = 'ru-col5-art';
const CARAMELLI = 'au-col5-caramelli';
const WEBER = 'au-col5-weber';
const A5_ART = 'au-col5-art';

const CAFF = ['fr-v-caffarelli-1bde', 'fr-v-caffarelli-2bde', 'fr-v-caffarelli-3bde'];
const CAFF_ART = 'fr-v-caffarelli-art';
const NANS = ['fr-cav-nansouty-1bde', 'fr-cav-nansouty-2bde', 'fr-cav-nansouty-3bde'];
const NANS_ART = 'fr-cav-nansouty-art';
const HAUT = ['fr-cav-hautpoul-1bde', 'fr-cav-hautpoul-2bde'];
const HAUT_ART = 'fr-cav-hautpoul-art';
const WITTG = 'ru-bag-wittgenstein';
const VOROP = 'ru-bag-voropaitzky';
const DOLG = 'ru-bag-dolgorukov';
const BAG_HART = 'ru-bag-horse-art';

// ---------------------------------------------------------------------------------------------------------
// The 4th column goes back; Liechtenstein covers it
// ---------------------------------------------------------------------------------------------------------

function fourthColumnRetreat(w: Austerlitz): void {
  const { b } = w;
  // Nassau Cuirassiers (Caramelli's brigade) charge the French infantry as the 4th column is routed; stopped
  // by fire well short of Candras's line, they fall back to cover the retreat
  b.kf(CARAMELLI, '11:02', { facing: 255, state: 'holding', formation: 'line', src: STUT });
  b.kf(CARAMELLI, '11:06', { pos: [6870, 6620], facing: 250, state: 'engaged', waypoints: [[7150, 6500]], src: STUT, note: "Prince John Liechtenstein has the Nassau Cuirassiers charge the French infantry, at the moment when the 4th column has already lost the heights and is put to the rout" });
  b.kf(CARAMELLI, '11:08', { state: 'wavering', men: 500, morale: 40, src: STUT });
  go(w, CARAMELLI, '11:09', '11:20', [[7400, 6600]], { pos: [7900, 6650], facing: 255, state: 'rallying', formation: 'column' }, STUT, { state: 'wavering' });
  const bottom = 'The cavalry occupies the bottom of the heights of Pratzen, between that village and Krzenowitz, until night';
  go(w, CARAMELLI, '11:40', '11:55', [], { pos: [7950, 7300], facing: 260, state: 'holding', morale: 55, note: bottom }, STUT);
  go(w, WEBER, '11:40', '12:00', [[7700, 7000]], { pos: [8350, 7350], facing: 260, state: 'holding', formation: 'line', note: bottom }, STUT);

  // the guns go back with the cavalry
  go(w, A5_ART, '11:30', '11:50', [], { pos: [7800, 7600], facing: 260, state: 'engaged', confidence: ESTIMATED }, STUT);
  go(w, R5_ART, '11:30', '11:50', [], { pos: [8400, 7700], facing: 260, state: 'engaged', confidence: ESTIMATED }, STUT);

  // Miloradovich's Russians fall back on Krzenowitz and collect there
  const kNote = "Miloradovich's Russians fall back towards Krzenowitz; Prince John Liechtenstein tries to rally them under a fire of grape";
  go(w, BERG, '11:00', '11:35', [[7400, 7250], [7800, 7250], [8800, 7200]], { pos: [9450, 7250], facing: 255, state: 'rallying', formation: 'column', men: 1250, morale: 30, note: kNote }, STUT, { state: 'wavering', formation: 'column' });
  go(w, REPNIN, '11:00', '11:35', [[7450, 7130], [7800, 7120], [8800, 7000]], { pos: [9450, 6950], facing: 255, state: 'rallying', formation: 'column', men: 1150, morale: 30 }, STUT, { state: 'wavering', formation: 'column' });
  go(w, ADVGD, '11:00', '11:30', [[7700, 7600], [8800, 7550]], { pos: [9300, 7550], facing: 255, state: 'rallying', men: 560, morale: 35 }, STUT, { state: 'wavering' });
  go(w, R4_ART, '11:00', '11:40', [[7400, 7800], [8800, 7900]], { pos: [9600, 7650], facing: 255, state: 'wavering', men: 150, morale: 25, note: 'What is left of the guns; most of the column\'s artillery stays in the clay of the plateau' }, STUT);
  for (const id of [BERG, REPNIN, ADVGD]) {
    b.hold(id, '12:10', { state: 'holding', morale: 40, src: STUT });
    b.hold(id, '12:40', { src: STUT });
    b.hold(id, '13:10', { src: STUT });
  }

  // Kollowrat's Austrians go back towards Waschan
  const wNote = 'The Austrians of the 4th column march on Waschan, to collect at Hodiegitz and Herspitz as the disposition laid down. The French, once masters of the heights, do not disturb the retreat';
  // both brigades pass south of their position batteries, which stand in a long line across their way
  go(w, JURC, '11:06', '11:50', [[6950, 8600], [7300, 8620], [7700, 8450]], { pos: [10000, 8400], facing: 285, state: 'rallying', formation: 'column', men: 3300, morale: 30, note: wNote }, STUT, { state: 'wavering' });
  go(w, ROTT, '11:00', '11:52', [[7000, 8650], [7400, 8680], [9000, 8650]], { pos: [9800, 8650], facing: 285, state: 'rallying', formation: 'column', men: 3500, morale: 30 }, STUT, { state: 'wavering' });
  go(w, A4_PION, '11:00', '11:40', [[8500, 8150]], { pos: [10400, 8150], facing: 285, state: 'wavering' }, STUT);
  go(w, A4_ART, '11:20', '12:00', [[8000, 8250]], { pos: [10900, 8300], facing: 285, state: 'wavering', men: 300 }, STUT);
  go(w, ADV_DRAG, '11:00', '11:06', [], { pos: [7600, 8850], facing: 280, state: 'holding' }, STUT);
  go(w, ADV_DRAG, '11:42', '12:00', [], { pos: [8600, 8450], facing: 280, state: 'holding', note: 'The two squadrons of dragoons stay back as a rear guard (estimated)' }, STUT);
  for (const id of [JURC, ROTT]) {
    b.hold(id, '12:20', { state: 'holding', morale: 40, src: STUT });
    b.hold(id, '12:50', { src: STUT });
    b.hold(id, '13:20', { src: STUT });
  }
}

// ---------------------------------------------------------------------------------------------------------
// Saint-Hilaire drives Kamensky off the Pratzeberg
// ---------------------------------------------------------------------------------------------------------

function pratzeberg(w: Austerlitz): void {
  const { b } = w;
  // 11:00-11:35 the fire fight goes on
  b.kf(L14, '11:20', { men: 1300, src: DG });
  b.kf(L36_1, '11:20', { men: 610, src: DG });
  b.kf(L36_2, '11:20', { men: 620, src: DG });
  b.kf(RYAZAN, '11:20', { men: 1450, src: DG });
  b.kf(FANAG, '11:20', { men: 1500, src: DG });
  // Varé's brigade comes round the right of Thiébault, against Kamensky's flank
  go(w, VARE, '11:10', '11:32', [[6400, 7950], [6500, 8250]], { pos: [6500, 8450], facing: 215, state: 'holding', formation: 'column', note: "Saint-Hilaire brings Varé's brigade (43e, 55e) round to the right of Thiébault, against the flank of Kamensky's brigade" }, DG);
  // the Russian guns that had stayed with Kamensky (estimated) go back first
  go(w, R3_ART, '11:15', '11:40', [[6900, 9300]], { pos: [6650, 9800], facing: 345, state: 'holding', confidence: ESTIMATED }, DG);

  // 11:38-11:44 the French advance with the bayonet; Kamensky gives way
  go(w, L14, '11:36', '11:44', [], { pos: [5790, 8620], facing: 175, state: 'engaged', formation: 'line', men: 1260, note: 'Thiébault advances on Kamensky with the bayonet' }, DG);
  go(w, L36_1, '11:36', '11:44', [], { pos: [5550, 8640], facing: 180, state: 'engaged', formation: 'line', men: 590 }, DG);
  go(w, L36_2, '11:36', '11:44', [], { pos: [6090, 8520], facing: 165, state: 'engaged', formation: 'line', men: 600 }, DG);
  go(w, VARE, '11:36', '11:44', [], { pos: [6420, 8580], facing: 220, state: 'engaged', formation: 'column', men: 3050 }, DG);
  b.kf(RYAZAN, '11:44', { state: 'wavering', men: 1350, morale: 35, src: DG });
  b.kf(FANAG, '11:44', { state: 'wavering', men: 1400, morale: 35, src: DG, note: 'Taken in front and flank, Kamensky\'s brigade is driven off the Pratzeberg' });
  go(w, RYAZAN, '11:45', '12:05', [[5650, 9300]], { pos: [5550, 9850], facing: 355, state: 'rallying', formation: 'column', men: 1250, morale: 30, note: 'Kamensky falls back down the slope towards Augezd' }, DG, { state: 'wavering' });
  go(w, FANAG, '11:45', '12:05', [[6100, 9300]], { pos: [6050, 9800], facing: 350, state: 'rallying', formation: 'column', men: 1300, morale: 30 }, DG, { state: 'wavering' });
  for (const id of [RYAZAN, FANAG]) {
    b.kf(id, '12:30', { state: 'holding', morale: 40, src: DG });
    b.hold(id, '13:00', { src: DG });
  }

  // 11:50-12:10 Saint-Hilaire on the crest of the Pratzeberg, facing south over the Goldbach valley
  const crestNote = 'Saint-Hilaire stands on the Pratzeberg, by the chapel of St Anthony, looking down on Augezd and the rear of the Allied left';
  go(w, L14, '11:50', '12:10', [], { pos: [5780, 9000], facing: 180, state: 'holding', formation: 'line', note: crestNote }, DG, { formation: 'column' });
  go(w, L36_1, '11:50', '12:10', [], { pos: [5480, 9030], facing: 185, state: 'holding', formation: 'line' }, DG, { formation: 'column' });
  go(w, L36_2, '11:50', '12:10', [], { pos: [6090, 8960], facing: 175, state: 'holding', formation: 'line' }, DG, { formation: 'column' });
  go(w, VARE, '11:50', '12:12', [], { pos: [6450, 8950], facing: 190, state: 'holding', formation: 'column' }, DG);
  go(w, SH_ART, '11:55', '12:15', [], { pos: [5950, 8800], facing: 180, state: 'engaged', confidence: ESTIMATED }, DG);
  // the 10e Léger stays on the summit, facing east
  b.hold(L10_1, '11:30', { state: 'holding', src: DG });
  b.hold(L10_2, '11:30', { state: 'holding', src: DG });
  go(w, L10_2, '12:00', '12:15', [[6300, 8300]], { pos: [6350, 8500], facing: 120, state: 'holding', formation: 'line' }, DG);
  for (const id of [L14, L36_1, L36_2, VARE, SH_ART, L10_1, L10_2]) b.hold(id, '12:45', { src: DG });
  for (const id of [L14, L36_1, L36_2, VARE, SH_ART, L10_1, L10_2]) b.hold(id, '13:15', { src: DG });
}

// ---------------------------------------------------------------------------------------------------------
// The reserve comes up; Vandamme on the Staré Vinohrady; Drouet between Blasowitz and Vandamme
// ---------------------------------------------------------------------------------------------------------

function reserve(w: Austerlitz): void {
  const { b } = w;
  for (const id of [CHASS, MAMS]) b.detach(id, '11:00');
  // the Guard: across the Goldbach by Puntowitz and up the slope north of Pratzen. The guns go first, by the
  // grenadiers' road further south (they stand in front of the infantry), then the infantry, then the cavalry
  const road: Vec[] = [[3300, 5850], [4300, 6050], [5000, 6350], [5700, 6500]];
  const gRoad: Vec[] = [[3300, 6950], [4300, 7050], [4700, 7020], [5100, 7100], [5400, 7400]];
  const gNote = "Napoleon brings the reserve up onto the plateau behind Vandamme: the Guard follows Soult's road past Puntowitz. Stutterheim has the reserve stay between Schlapanitz and Kobelnitz and the Guard infantry fires no shot all day";
  go(w, FG_ART, '11:35', '12:20', gRoad, { pos: [5800, 7250], facing: 60, state: 'engaged', confidence: ESTIMATED, note: 'The Guard artillery on the slope north of Pratzen (position estimated)' }, DG);
  go(w, HULIN, '11:46', '12:36', [...road, [6000, 6800]], { pos: [6200, 7150], facing: 60, state: 'holding', formation: 'column', note: gNote }, DG);
  go(w, SOULES, '11:49', '12:40', [...road, [6000, 6800]], { pos: [6100, 7380], facing: 60, state: 'holding', formation: 'column' }, DG);
  go(w, LECCHI, '11:52', '12:44', [...road, [6000, 6800], [6250, 7000]], { pos: [6380, 7350], facing: 60, state: 'holding', formation: 'column', confidence: ESTIMATED }, DG);
  go(w, ORDENER, '12:02', '12:50', [...road, [6100, 6650]], { pos: [6400, 6930], facing: 75, state: 'holding', formation: 'column', note: "Bessières with the cavalry of the Guard: Ordener's horse grenadiers" }, DG);
  go(w, CHASS, '12:04', '12:52', [...road, [6100, 6600]], { pos: [6450, 6700], facing: 75, state: 'holding', formation: 'column', note: 'The chasseurs à cheval of the Guard (Morland), with Rapp' }, DG);
  go(w, MAMS, '12:06', '12:54', [...road, [6100, 6650]], { pos: [6460, 6810], facing: 75, state: 'holding', formation: 'column' }, DG);
  go(w, GEND, '12:08', '12:56', road, { pos: [6050, 6520], facing: 60, state: 'holding', formation: 'column', confidence: ESTIMATED }, DG);

  // Oudinot's grenadiers north of Pratzen, behind Saint-Hilaire's left
  const gRoad2: Vec[] = [...gRoad, [5500, 7650]];
  go(w, GREN[0]!, '11:45', '12:40', gRoad2, { pos: [6250, 7650], facing: 100, state: 'holding', formation: 'column', note: "Oudinot's grenadiers (under Duroc) come up north of Pratzen in support of Saint-Hilaire" }, DG);
  b.hold(GREN[1]!, '11:45', { src: DG });
  b.hold(GREN[2]!, '11:45', { src: DG });
  go(w, GREN[1]!, '11:51', '12:40', gRoad2, { pos: [6050, 7650], facing: 100, state: 'holding', formation: 'column' }, DG);
  go(w, GREN[2]!, '11:55', '12:40', gRoad2, { pos: [5850, 7650], facing: 100, state: 'holding', formation: 'column' }, DG);
  for (const id of [...GREN, HULIN, SOULES, LECCHI, GEND, FG_ART]) {
    b.hold(id, '13:10', { src: DG });
  }
}

function vandamme(w: Austerlitz): void {
  const { b } = w;
  // 11:10-11:40 Vandamme takes the Staré Vinohrady as the 4th column clears it
  const svNote = 'Vandamme occupies the Staré Vinohrady, the highest ground of the plateau, his left towards Krzenowitz';
  go(w, CANDRAS, '11:12', '11:40', [[6700, 7450]], { pos: [6850, 7520], facing: 90, state: 'holding', formation: 'line', note: svNote }, DG);
  go(w, L28, '11:10', '11:40', [[6800, 7150]], { pos: [7050, 7260], facing: 60, state: 'holding', formation: 'column' }, DG);
  go(w, L4_2, '11:10', '11:38', [[6700, 7000]], { pos: [6800, 7130], facing: 40, state: 'holding', formation: 'column' }, DG);
  go(w, L4_1, '11:14', '11:40', [[6950, 6900]], { pos: [7100, 6950], facing: 30, state: 'holding', formation: 'column', note: 'The I/4e Ligne (Major Bigarré) on the forward slope towards Krzenowitz' }, DG);
  go(w, SCHINER, '11:10', '11:36', [[6750, 6550]], { pos: [6800, 6550], facing: 20, state: 'holding', formation: 'line' }, DG);
  go(w, V_ART, '11:05', '11:35', [[6300, 6900]], { pos: [6600, 7050], facing: 45, state: 'engaged', confidence: ESTIMATED }, DG);
  for (const id of [CANDRAS, L28, L4_2, SCHINER, V_ART]) b.hold(id, '12:10', { src: DG });
  b.hold(L4_1, '12:10', { src: DG });
  // 12:20-12:40 the I/4e is pushed forward against the Russian Guard, and opens out into line
  go(w, L4_1, '12:20', '12:40', [], { pos: [7100, 6750], facing: 27, state: 'holding', formation: 'line', note: 'Vandamme pushes the I/4e forward; it deploys on the forward slope' }, DG, { formation: 'column' });
  b.kf(L4_1, '12:48', { state: 'engaged', src: STUT, note: 'A sharp fire of musketry; the French skirmishers covering the line dispute the ground' });
  b.kf(SCHINER, '12:48', { state: 'engaged', src: STUT });
  b.kf(L4_1, '12:56', { men: 780, src: STUT, note: 'Driven in by the bayonet charge the Grand Duke orders; the grape makes a dreadful carnage' });
  b.kf(L4_1, '12:59', { state: 'wavering', morale: 45, src: DG });
  b.kf(SCHINER, '12:58', { state: 'wavering', men: 1100, morale: 45, src: DG });
  // 13:00-13:05 the Life Guard Horse rides into the I/4e (see russianGuard): the eagle is taken
  b.kf(L4_1, '13:02', { meleeWith: [LGHORSE], men: 700, morale: 30, src: STUT, note: "The Life Guard Horse rides into the battalion and takes its eagle: \"a French eagle belonging to a Battalion of the fourth regiment\" (Stutterheim)" });
  b.kf(L4_1, '13:05', { meleeWith: [LGHORSE], men: 620, morale: 20, src: STUT });
  // the fugitives run back behind Drouet's line, which opens to let them through
  go(w, L4_1, '13:06', '13:13', [[6900, 6500]], { pos: [6500, 6480], facing: 250, state: 'routed', formation: 'column', men: 600, morale: 15, note: "Broken, the battalion runs back; Drouet's battalions open their ranks to let it through. Bigarré's men lose some 200 and the eagle (Duffy)" }, DG, { state: 'routed' });
  go(w, SCHINER, '13:00', '13:07', [[6700, 6420]], { pos: [6560, 6300], facing: 250, state: 'routed', formation: 'column', men: 1050, morale: 25, note: 'The 24e Léger gives way as well' }, DG, { state: 'routed' });
  b.kf(L4_1, '13:20', { facing: 60, state: 'rallying', morale: 30, src: DG });
  b.kf(SCHINER, '13:20', { facing: 60, state: 'rallying', morale: 35, src: DG });
  for (const id of [CANDRAS, L28, L4_2, V_ART]) {
    b.kf(id, '12:50', { state: 'engaged', confidence: ESTIMATED, src: DG });
  }
}

function drouet(w: Austerlitz): void {
  const { b } = w;
  const dNote = "Bernadotte sends Drouet's division (27e Léger, 94e and 95e Ligne) forward into the gap between Blasowitz and Vandamme";
  go(w, DROUET1, '11:50', '12:25', [[6100, 5850]], { pos: [6600, 6150], facing: 100, state: 'holding', formation: 'column', note: dNote }, DG);
  b.hold(DROUET2, '11:50', { src: DG });
  go(w, DROUET2, '11:55', '12:30', [[6000, 6160]], { pos: [6400, 5980], facing: 100, state: 'holding', formation: 'column' }, DG);
  go(w, DROUET_ART, '12:30', '12:50', [[6000, 6250]], { pos: [6150, 6350], facing: 100, state: 'holding', confidence: ESTIMATED }, DG);
  b.kf(DROUET1, '12:55', { state: 'holding', src: DG });
  // 12:56-13:04 the 27e Léger opens out on the flank of the Russian Guard's attack and fires into it
  go(w, DROUET1, '12:56', '13:04', [], { pos: [6760, 6230], facing: 115, state: 'engaged', formation: 'line', note: "Drouet's division opens its intervals to let the fugitives through, then fires into the flank of the Russian Guard" }, DG);
  b.kf(DROUET_ART, '13:04', { state: 'engaged', facing: 110, src: DG });
  b.kf(DROUET1, '13:20', { men: 1980, src: DG });
  b.hold(DROUET2, '13:00', { src: DG });
}

// ---------------------------------------------------------------------------------------------------------
// The Russian Guard counter-attack and the Guard cavalry fight
// ---------------------------------------------------------------------------------------------------------

function russianGuard(w: Austerlitz): void {
  const { b } = w;
  for (const id of [PREOB, SEMEN, IZMAIL, LEIBGREN, G_PION]) b.detach(id, '11:00');
  for (const id of [CHEVAL, LGHORSE, LGHUSSAR, LGCOSSACK]) b.detach(id, '11:00');
  for (const id of [PREOB, SEMEN, IZMAIL, LEIBGREN, G_PION, CHEVAL, LGHORSE, LGHUSSAR, LGCOSSACK, G_JAG, G_ART]) {
    b.hold(id, '11:30', { src: STUT });
    b.hold(id, '12:00', { src: STUT });
  }
  b.hold(G_JAG, '12:30', { src: STUT });

  // 12:15-12:45 the Grand Duke leaves the heights and advances in line round the south end of his batteries
  const advNote = 'Wishing to check the French, the Grand Duke leaves the commanding heights on which he was posted and advances in line upon the enemy\'s columns';
  go(w, SEMEN, '12:19', '12:45', [[7650, 5950], [7450, 6250]], { pos: [7300, 6350], facing: 215, state: 'holding', formation: 'line', note: advNote }, STUT, { formation: 'column' });
  go(w, PREOB, '12:13', '12:47', [[7800, 6000], [7650, 6350]], { pos: [7513, 6499], facing: 215, state: 'holding', formation: 'line' }, STUT, { formation: 'column' });
  go(w, IZMAIL, '12:26', '12:52', [[7800, 6050]], { pos: [7750, 6200], facing: 215, state: 'holding', formation: 'column', note: 'The Izmailovsky in second line' }, STUT);
  b.hold(LEIBGREN, '12:30', { src: STUT, note: 'The Leib-Grenadiers stay on the heights (estimated)' });
  b.hold(G_PION, '12:30', { src: STUT });
  b.hold(G_ART, '12:30', { state: 'engaged', src: STUT, note: 'A sharp cannonade, attended with much execution' });
  // the cavalry follows behind the infantry's left
  go(w, LGHORSE, '12:22', '12:50', [[8100, 5500], [8000, 5900]], { pos: [7900, 6600], facing: 240, state: 'holding', formation: 'column', note: "The Life Guard Horse (Jankovich's brigade) behind the infantry's left" }, STUT);
  go(w, CHEVAL, '12:16', '12:54', [[8250, 5800]], { pos: [8050, 6280], facing: 235, state: 'holding', formation: 'column', note: 'The Chevalier Guard behind it' }, STUT);
  go(w, LGHUSSAR, '12:28', '12:54', [[8250, 6200]], { pos: [8200, 6650], facing: 245, state: 'holding', formation: 'column' }, STUT);
  go(w, LGCOSSACK, '12:20', '12:56', [[8400, 5850], [8500, 6400]], { pos: [8500, 7150], facing: 245, state: 'holding', formation: 'column' }, STUT);

  // 12:48-12:56 fire, then the bayonet: the skirmishers are driven in
  b.kf(SEMEN, '12:48', { state: 'engaged', src: STUT, note: 'A sharp fire of musketry ensues' });
  b.kf(PREOB, '12:48', { state: 'engaged', src: STUT });
  go(w, SEMEN, '12:52', '12:56', [], { pos: [7250, 6470], facing: 210, state: 'engaged', men: 1320, note: 'The French sharpshooters covering the columns are driven in by a charge with the bayonet ordered by the Grand Duke' }, STUT);
  go(w, PREOB, '12:52', '12:56', [], { pos: [7460, 6610], facing: 215, state: 'engaged', men: 1440 }, STUT);

  // 12:58-13:05 the Life Guard Horse charges round the infantry's left into the I/4e Ligne
  b.kf(LGHORSE, '12:58', { facing: 230, formation: 'line', state: 'holding', src: STUT });
  b.kf(LGHORSE, '13:02', { pos: [7205, 6800], facing: 290, waypoints: [[7650, 6850], [7350, 6870]], meleeWith: [L4_1], src: STUT, note: "To disengage the infantry the Grand Duke's regiment of horse-guards charges and captures the eagle of a battalion of the 4th regiment" });
  b.kf(LGHORSE, '13:05', { meleeWith: [L4_1], men: 960, src: STUT });
  b.kf(LGHORSE, '13:06', { pos: [7270, 6835], state: 'engaged', formation: 'column', morale: 70, src: DG, note: 'Carried on by its success, the regiment is in disorder on the ground the battalion held' });
  b.kf(LGHORSE, '13:09', { pos: [7160, 6780], facing: 260, src: DG });
  // 13:10-13:15 Rapp's chasseurs and Mamelukes fall on it (see guardCavalry)
  b.kf(LGHORSE, '13:10', { meleeWith: [CHASS, MAMS], src: DG });
  b.kf(LGHORSE, '13:15', { meleeWith: [CHASS, MAMS], men: 850, morale: 40, src: DG });
  go(w, LGHORSE, '13:15', '13:19', [[7500, 7050]], { pos: [7800, 7150], facing: 70, state: 'routed', formation: 'column', men: 830, morale: 30 }, DG, { state: 'routed' });
  go(w, LGHORSE, '13:20', '13:30', [[8100, 7000]], { pos: [8350, 6850], facing: 250, state: 'rallying', morale: 40 }, DG, { state: 'routed' });

  // 13:16-13:27 the Chevalier Guard counter-charges Rapp, then is broken by the horse grenadiers
  b.kf(CHEVAL, '13:14', { facing: 230, formation: 'line', src: DG });
  b.kf(CHEVAL, '13:19', { pos: [7290, 6790], facing: 260, waypoints: [[7800, 6720], [7500, 6780]], meleeWith: [CHASS, MAMS], src: DG, note: 'The Chevalier Guard charges the chasseurs and Mamelukes and drives them back' });
  b.kf(CHEVAL, '13:23', { meleeWith: [ORDENER], men: 720, src: STUT, note: 'Closely engaged with the French horse grenadiers of the Guard' });
  b.kf(CHEVAL, '13:27', { meleeWith: [ORDENER], men: 600, morale: 35, src: STUT, note: 'Prince Repnin, a colonel of the horse-guards, is wounded and taken, with some officers of the regiment' });
  go(w, CHEVAL, '13:27', '13:30', [[7600, 6950]], { pos: [8000, 7050], facing: 80, state: 'routed', formation: 'column', men: 580, morale: 25 }, STUT, { state: 'routed' });

  // 13:20-13:30 the infantry goes back to the heights it had left; the hussars check the pursuit
  const backNote = 'The Guard, without support, is driven back after a brave resistance and goes back to re-form on the heights it had left';
  b.kf(SEMEN, '13:12', { men: 1250, src: DG, note: "Taken in flank by Drouet's fire" });
  b.kf(PREOB, '13:12', { men: 1400, src: DG });
  b.kf(SEMEN, '13:18', { state: 'wavering', men: 1200, morale: 45, src: STUT });
  b.kf(PREOB, '13:18', { state: 'wavering', men: 1380, morale: 50, src: STUT });
  go(w, SEMEN, '13:19', '13:30', [[7500, 6250]], { pos: [7600, 6100], facing: 215, state: 'wavering', formation: 'column', men: 1150, note: backNote }, STUT, { state: 'wavering' });
  go(w, PREOB, '13:19', '13:30', [[7700, 6400]], { pos: [7800, 6280], facing: 215, state: 'wavering', formation: 'column', men: 1350 }, STUT, { state: 'wavering' });
  b.kf(IZMAIL, '13:18', { state: 'holding', src: STUT });
  go(w, IZMAIL, '13:20', '13:30', [], { pos: [7850, 6050], facing: 215, state: 'holding', formation: 'column' }, STUT);
  b.kf(LGHUSSAR, '13:24', { facing: 250, formation: 'line', src: STUT });
  b.kf(LGHUSSAR, '13:29', { pos: [7700, 6650], facing: 255, state: 'engaged', src: STUT, note: 'The hussars of the Guard attack the French cavalry with the greatest impetuosity as it is about to charge the retreating infantry, and check it' });
  b.kf(LGHUSSAR, '13:30', { state: 'holding', src: STUT });
  b.hold(LGCOSSACK, '13:30', { src: STUT });
  b.hold(G_ART, '13:30', { src: STUT });
}

function guardCavalry(w: Austerlitz): void {
  const { b } = w;
  // 13:06-13:10 Rapp leads the chasseurs à cheval and the Mamelukes past Vandamme's left
  const rNote = 'Napoleon sends Bessières to restore the fight; Rapp charges with the chasseurs à cheval of the Guard and the Mamelukes';
  b.kf(CHASS, '13:06', { formation: 'line', state: 'holding', src: DG });
  b.kf(MAMS, '13:06', { formation: 'line', state: 'holding', src: DG });
  b.kf(CHASS, '13:10', { pos: [7090, 6770], facing: 85, waypoints: [[6800, 6700]], meleeWith: [LGHORSE], src: DG, note: rNote });
  b.kf(MAMS, '13:10', { pos: [7140, 6875], facing: 60, waypoints: [[6820, 6820]], meleeWith: [LGHORSE], src: DG });
  b.kf(CHASS, '13:15', { meleeWith: [LGHORSE], men: 340, src: DG, note: 'The Life Guard Horse is overthrown' });
  b.kf(MAMS, '13:15', { meleeWith: [LGHORSE], men: 45, src: DG });
  // pursue a little, then are met by the Chevalier Guard
  b.kf(CHASS, '13:17', { pos: [7180, 6780], facing: 80, state: 'engaged', src: DG });
  b.kf(MAMS, '13:17', { pos: [7215, 6905], facing: 70, state: 'engaged', src: DG });
  b.kf(CHASS, '13:19', { meleeWith: [CHEVAL], src: DG });
  b.kf(MAMS, '13:19', { meleeWith: [CHEVAL], src: DG });
  b.kf(CHASS, '13:22', { meleeWith: [CHEVAL], men: 300, src: DG, note: 'Outnumbered, Rapp\'s first line is driven back' });
  b.kf(MAMS, '13:22', { meleeWith: [CHEVAL], men: 40, src: DG });
  go(w, CHASS, '13:22', '13:27', [[6950, 6700]], { pos: [6700, 6620], facing: 70, state: 'rallying', formation: 'column', morale: 60 }, DG, { state: 'wavering' });
  go(w, MAMS, '13:22', '13:27', [[6950, 6780]], { pos: [6720, 6720], facing: 70, state: 'rallying', formation: 'column', morale: 60 }, DG, { state: 'wavering' });
  b.kf(CHASS, '13:30', { state: 'holding', morale: 70, src: DG });
  b.kf(MAMS, '13:30', { state: 'holding', morale: 70, src: DG });

  // 13:19-13:23 Bessières' horse grenadiers come in on the left and decide it
  b.kf(ORDENER, '13:17', { formation: 'line', state: 'holding', src: DG });
  b.kf(ORDENER, '13:23', { pos: [7215, 6855], facing: 70, waypoints: [[6800, 6930], [7050, 6920]], meleeWith: [CHEVAL], src: STUT, note: 'The horse grenadiers of the Guard arrive to reinforce the French cavalry and are closely engaged with the Russian horse-guards' });
  b.kf(ORDENER, '13:27', { meleeWith: [CHEVAL], men: 560, src: STUT });
  go(w, ORDENER, '13:27', '13:30', [], { pos: [7380, 6840], facing: 75, state: 'engaged', formation: 'line', note: 'Following up, the horse grenadiers are checked by the hussars of the Guard' }, STUT);
}

// ---------------------------------------------------------------------------------------------------------
// North of the Olmütz road: Lannes, Murat, Bagration, Uvarov
// ---------------------------------------------------------------------------------------------------------

function northFlank(w: Austerlitz): void {
  const { b } = w;
  // 11:30-12:05 Bagration sends almost all his cavalry to Uvarov, who has about thirty squadrons
  const uNote = 'Bagration sends almost the whole of his cavalry to Uvarov on his left, near Holubitz, who has about thirty squadrons under his orders';
  go(w, WITTG, '11:30', '11:50', [], { pos: [7800, 4350], facing: 250, state: 'holding', formation: 'column', note: uNote }, STUT);
  go(w, VOROP, '11:30', '12:05', [[8750, 3300]], { pos: [8100, 3700], facing: 250, state: 'holding', formation: 'column' }, STUT);
  b.hold(UVAROV, '11:30', { src: STUT });
  // Bagration's forward guns and Jäger fall back as Lannes comes on
  go(w, BAG_HART, '11:55', '12:15', [], { pos: [7700, 2600], facing: 265, state: 'engaged', confidence: ESTIMATED }, STUT);
  go(w, DOLG, '12:00', '12:25', [], { pos: [7300, 2550], facing: 265, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);

  // 12:10-12:50 Murat brings his heavy cavalry up behind Lannes into the ground Caffarelli leaves
  go(w, NANS[0]!, '12:12', '12:50', [[5000, 3700]], { pos: [6250, 3650], facing: 90, state: 'holding', formation: 'column', note: "Murat brings Nansouty's carabiniers and cuirassiers up behind Lannes's advance" }, STUT);
  go(w, NANS[1]!, '12:14', '12:52', [[5000, 3950]], { pos: [6300, 3980], facing: 90, state: 'holding', formation: 'column' }, STUT);
  go(w, NANS[2]!, '12:16', '12:54', [[5000, 4120]], { pos: [6400, 4420], facing: 90, state: 'holding', formation: 'column' }, STUT);
  go(w, NANS_ART, '12:18', '12:56', [[4500, 4080], [5800, 4120]], { pos: [6150, 4150], facing: 90, state: 'holding', confidence: ESTIMATED }, STUT);
  go(w, HAUT[0]!, '12:20', '12:50', [], { pos: [5600, 3700], facing: 90, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);
  go(w, HAUT[1]!, '12:22', '12:52', [], { pos: [5600, 3950], facing: 90, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);
  go(w, HAUT_ART, '12:24', '12:56', [[4500, 4050]], { pos: [5450, 4100], facing: 90, state: 'holding', confidence: ESTIMATED }, STUT);

  // 12:15-12:45 Lannes advances in column; Suchet north of the causeway
  const lNote = 'Marshal Lannes advances in column on the left of Bagration and the right of Uvarov\'s cavalry and puts a stop to the march of the Allied right';
  go(w, CAFF[0]!, '12:15', '12:45', [], { pos: [6750, 3420], facing: 85, state: 'holding', formation: 'column', note: lNote }, STUT, { formation: 'column' });
  go(w, CAFF[1]!, '12:15', '12:45', [], { pos: [6750, 3850], facing: 85, state: 'holding', formation: 'column' }, STUT, { formation: 'column' });
  go(w, CAFF[2]!, '12:15', '12:45', [], { pos: [6750, 4300], facing: 85, state: 'holding', formation: 'column' }, STUT, { formation: 'column' });
  go(w, CAFF_ART, '12:15', '12:40', [], { pos: [6950, 3620], facing: 85, state: 'engaged', confidence: ESTIMATED }, STUT);
  b.hold('fr-v-suchet-2bde', '12:15', { src: STUT });
  b.hold('fr-v-suchet-3bde', '12:15', { src: STUT });
  go(w, 'fr-v-suchet-2bde', '12:20', '12:50', [], { pos: [6450, 2600], facing: 90, state: 'holding', formation: 'column' }, STUT);
  go(w, 'fr-v-suchet-3bde', '12:22', '12:52', [], { pos: [6450, 2900], facing: 90, state: 'holding', formation: 'column' }, STUT);
  go(w, 'fr-v-suchet-art', '12:20', '12:45', [], { pos: [6650, 2750], facing: 90, state: 'engaged', confidence: ESTIMATED }, STUT);
  b.kf(CAFF_ART, '13:00', { state: 'engaged', src: STUT, note: 'A heavy cannonade on Bagration\'s left' });

  // 12:50-13:15 Uvarov's horse charges Murat's cavalry, pulls up short, and is driven back to re-form
  const cNote = 'The advance gives occasion to some fine charges by both the Russian and the French cavalry (Stutterheim; no contact recorded)';
  b.kf(WITTG, '12:48', { formation: 'line', state: 'holding', src: STUT });
  go(w, WITTG, '12:50', '12:55', [], { pos: [7150, 4700], facing: 255, state: 'engaged', formation: 'line', note: cNote }, STUT, { state: 'marching' });
  b.kf(NANS[2]!, '12:56', { formation: 'line', state: 'holding', src: STUT });
  b.kf(WITTG, '12:56', { src: STUT, note: 'Pulled up by the fire and the French counter-charge' });
  go(w, NANS[2]!, '12:57', '13:01', [], { pos: [6950, 4640], facing: 75, state: 'engaged', note: "Nansouty's cuirassiers counter-charge" }, STUT, { state: 'marching' });
  go(w, WITTG, '12:57', '13:05', [[7500, 4600]], { pos: [7850, 4400], facing: 255, state: 'rallying', formation: 'column', men: 1850, morale: 55, note: 'The Russian hussars go back to re-form behind Uvarov' }, STUT, { state: 'wavering' });
  go(w, NANS[2]!, '13:03', '13:13', [], { pos: [6400, 4420], facing: 90, state: 'holding', formation: 'column' }, STUT);
  b.kf(WITTG, '13:25', { state: 'holding', morale: 65, src: STUT });
  b.hold(UVAROV, '13:00', { src: STUT });
}

// ---------------------------------------------------------------------------------------------------------
// Sokolnitz and Telnitz: the Allied left stands still
// ---------------------------------------------------------------------------------------------------------

function south(w: Austerlitz): void {
  const { b } = w;
  // the fire goes on at Sokolnitz; no new movement is recorded until Soult's wheel south (phase 4)
  b.kf('ru-col2-8jag', '11:30', { men: 900, confidence: ESTIMATED, src: DG });
  b.kf('fr-iii-friant-2bde', '11:30', { men: 1100, confidence: ESTIMATED, src: DG });
  b.kf('ru-col3-7jag', '12:00', { men: 760, confidence: ESTIMATED, src: DG });
  b.kf('fr-iv-legrand-3bde', '12:00', { men: 2950, confidence: ESTIMATED, src: DG });
  b.kf('ru-col2-vyborg', '12:00', { men: 1700, confidence: ESTIMATED, src: DG });
  b.kf('fr-iii-friant-1bde', '12:30', { men: 940, confidence: ESTIMATED, src: DG });
  b.kf('fr-iii-friant-2bde', '13:00', { men: 1050, confidence: ESTIMATED, src: DG });
  b.kf('ru-col2-8jag', '13:00', { men: 850, confidence: ESTIMATED, src: DG });
}

// ---------------------------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------------------------

function events(w: Austerlitz): void {
  const { b } = w;
  b.event('11:06', "As the 4th column is put to the rout, Prince John Liechtenstein has the Nassau Cuirassiers charge the French infantry. He flies to the help of the infantry with what is left of his cavalry, tries to rally the retreating battalions under a fire of grape, and has his horse killed under him. His cavalry holds the bottom of the heights between Pratzen and Krzenowitz until night.", [CARAMELLI, 'au-col5'], 'documented', STUT);
  b.event('11:00', "The 4th column falls back off the plateau: Miloradovich's Russians on Krzenowitz, Kollowrat's Austrians on Waschan, to collect their battalions at Hodiegitz and Herspitz. Once masters of the heights, the French do not disturb the retreat and wait near Pratzen on the movements of the Allied left.", ['ru-col4', 'au-col4', BERG, REPNIN, JURC, ROTT], 'documented', STUT);
  b.event('11:40', "Vandamme's division holds the Staré Vinohrady, the highest point of the plateau, its left towards Krzenowitz.", [CANDRAS, L4_1, L28], 'reconstructed', DG);
  b.event('11:44', "Saint-Hilaire, with Varé's brigade brought round on the right of Thiébault, drives Kamensky's brigade off the Pratzeberg with the bayonet. Kamensky falls back towards Augezd; Saint-Hilaire takes the crest by the chapel of St Anthony, looking down on the rear of the Allied left. Clock time after Duffy.", [RYAZAN, FANAG, L14, VARE], 'reconstructed', DG);
  b.event('11:45', "Napoleon moves up onto the plateau and brings the reserve after him: the Guard and Oudinot's grenadiers climb the slope north of Pratzen behind Vandamme and Saint-Hilaire. Stutterheim has the reserve stay on the heights between Schlapanitz and Kobelnitz; both agree that its infantry fires no shot all day.", ['fr-guard', 'fr-grenadiers', ...GREN], 'reconstructed', SD);
  b.event('11:50', "Bernadotte sends Drouet's division (27e Léger, 94e and 95e Ligne) forward into the gap between Blasowitz and Vandamme's left.", [DROUET1, DROUET2], 'reconstructed', DG);
  b.event('11:30', "Bagration, stopped before Posoritz, sends almost all his cavalry to Uvarov on his left, who now has about thirty squadrons near Holubitz.", [WITTG, VOROP, UVAROV], 'documented', STUT);
  b.event('12:15', "Lannes advances in column on Bagration's left, Caffarelli south of the Olmütz causeway and Suchet north of it, and puts a stop to the march of the Allied right. A heavy cannonade opens on Bagration's left; Murat's heavy cavalry covers the advance.", [...CAFF, 'fr-v-suchet-2bde', 'fr-v-suchet-3bde'], 'documented', STUT);
  b.event('12:48', "The Grand Duke Constantine leaves the commanding heights behind Blasowitz and advances in line upon Vandamme's left. A sharp fire of musketry follows; the French skirmishers are driven in by a bayonet charge, and the grape makes a dreadful carnage. Clock time after Duffy; Stutterheim gives none.", ['ru-guard', SEMEN, PREOB, L4_1], 'documented', STUT);
  b.event('12:56', "North of the causeway Uvarov's hussars charge Murat's cavalry; Nansouty's cuirassiers counter-charge and the Russians go back to re-form. Stutterheim records \"some fine charges\" on both sides.", [WITTG, NANS[2]!], 'reconstructed', STUT);
  b.event('13:02', "The Life Guard Horse rides round the Guard infantry's left into the I/4e Ligne (Major Bigarré) and takes its eagle; the 24e Léger gives way as well. The fugitives run back towards Drouet's division.", [LGHORSE, L4_1], 'documented', SD);
  b.event('13:04', "Drouet's battalions open their ranks to let the fugitives of Vandamme's left through, then the 27e Léger and the division's guns fire into the flank of the Russian Guard.", [DROUET1, DROUET_ART], 'reconstructed', DG);
  b.event('13:10', "Napoleon sends Bessières to restore the fight. Rapp charges with the chasseurs à cheval of the Guard and the Mamelukes and overthrows the Life Guard Horse. Duffy's order of the charges is followed; Stutterheim puts the French Guard cavalry's charge on the Russian infantry first.", [CHASS, MAMS, LGHORSE, MORLAND], 'reconstructed', SD);
  b.event('13:19', "The Chevalier Guard counter-charges and drives Rapp's chasseurs and Mamelukes back.", [CHEVAL, CHASS, MAMS], 'reconstructed', DG);
  b.event('13:23', "The horse grenadiers of the Guard come in and are closely engaged with the Russian horse-guards. The Chevalier Guard is broken; its colonel, Prince Repnin, is wounded and taken with some of his officers.", [ORDENER, CHEVAL], 'documented', STUT);
  b.event('13:29', "Without support, the Russian Guard goes back to re-form on the heights it had left; its hussars check the French cavalry as it is about to charge the retreating infantry. The French stay on the heights in front of Blasowitz. The Guard has suffered severely but lost few prisoners.", ['ru-guard', SEMEN, PREOB, LGHUSSAR, ORDENER], 'documented', STUT);
  b.event('12:00', "In the south the three Allied columns stand in Sokolnitz and before Telnitz. Fifty-five battalions face Legrand and Friant, but they no longer act together: once the French have taken the centre, \"all concert ceased\" on the Allied left.", ['ru-col1', 'ru-col2', 'ru-col3', 'fr-iii-friant', 'fr-iv-legrand'], 'documented', STUT);
}

export function phase3(w: Austerlitz): void {
  fourthColumnRetreat(w);
  pratzeberg(w);
  reserve(w);
  vandamme(w);
  drouet(w);
  russianGuard(w);
  guardCavalry(w);
  northFlank(w);
  south(w);
  events(w);
  for (const p of ['fr-iv-sthilaire-1bde', 'fr-iv-sthilaire-2bde', 'fr-iv-vandamme-2bde']) follow(w, p, '11:00', '13:30');
  const own = 'Its units have their own tracks from 11:00; this is their centre';
  for (const p of [MORLAND, G_INF, G_CAV1, G_CAV2]) follow(w, p, '11:00', '13:30', 10, own);
  w.b.holdAll('13:30');
}
