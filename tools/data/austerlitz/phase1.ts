/**
 * Phase 1, 07:00-09:00: the Allied columns come down from the Pratzen towards Telnitz and Sokolnitz in the
 * morning mist; Kienmayer's Grenzer storm the vineyard knoll and, with Dokhturov's 7th Jäger, Telnitz itself;
 * Legrand's division holds the Goldbach until Friant's division (Davout's III Corps) arrives from Raigern and
 * Heudelet's brigade retakes Telnitz in a sudden fog. Meanwhile Liechtenstein's cavalry crosses the plateau to
 * Blasowitz, delaying Langeron; Kollowrat's 4th column moves off the heights towards Pratzen; the Russian Guard
 * comes up from Austerlitz; Soult's two divisions mass, unseen, in the bottom below the Pratzen. The north
 * (Lannes, Murat, Bagration) is quiet.
 *
 * Narrative and times: Stutterheim (1807), the Allied side and the fight at Telnitz; Duffy (1977) and Goetz
 * (2005) for the French positions and Davout's arrival. Where they differ the keyframe or event note says so.
 */
import { ESTIMATED, type KfIn, type Time } from '../lib/builder';
import { bearing, dist, polyLength, type Vec } from '../lib/geo';
import { src, subPath, type Austerlitz, type Dep } from './common';

const STUT = src('stut');
const SD = src('stutDuffy');
const DG = src('duffyGoetz');

/** Battle-minutes of `t` plus `min`. */
const plus = (w: Austerlitz, t: Time, min: number): number => w.b.minutes(t) + min;

/** Clock time ("HH:MM") of a battle-minute (the battle starts at 07:00 on one day). */
const clock = (m: number): Time => {
  const tot = 7 * 60 + Math.round(m);
  return `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
};

/** Facing that points from a towards b. */
const toward = (a: Vec, b: Vec): number => Math.round(bearing(a, b));

// ---------------------------------------------------------------------------------------------------------
// The French: static deployments (north and centre), Soult's divisions before they move, Legrand's reserve.
// ---------------------------------------------------------------------------------------------------------

function frenchLeftAndCentre(w: Austerlitz): void {
  const lannes: Dep[] = [
    { id: 'fr-v-suchet-1bde', pos: [5250, 2560], facing: 90, formation: 'column', note: "Claparède's 17e Léger holds the Santon, fortified overnight, with a battery on its summit" },
    { id: 'fr-v-art', pos: [5420, 2470], facing: 80, formation: 'battery', confidence: ESTIMATED, note: 'Guns on the Santon (shown with the corps reserve artillery)' },
    { id: 'fr-v-suchet-2bde', pos: [4900, 2600], facing: 90, formation: 'column' },
    { id: 'fr-v-suchet-3bde', pos: [4900, 2800], facing: 90, formation: 'column' },
    { id: 'fr-v-suchet-art', pos: [5080, 2700], facing: 90, formation: 'battery', confidence: ESTIMATED },
    { id: 'fr-v-caffarelli-1bde', pos: [5000, 3200], facing: 90, formation: 'column', note: "Caffarelli's division south of the Olmütz road, linked on its right with Murat" },
    { id: 'fr-v-caffarelli-2bde', pos: [4950, 3400], facing: 90, formation: 'column' },
    { id: 'fr-v-caffarelli-3bde', pos: [4950, 3600], facing: 90, formation: 'column' },
    { id: 'fr-v-caffarelli-art', pos: [5150, 3400], facing: 90, formation: 'battery', confidence: ESTIMATED },
    { id: 'fr-v-treilhard', pos: [4750, 2350], facing: 90, formation: 'line', confidence: ESTIMATED },
  ];
  w.deploy('07:00', lannes, { src: DG, morale: 85 });

  // Murat's cavalry behind and on the left of Bernadotte, joining Caffarelli (Stutterheim)
  const murat: Dep[] = [
    { id: 'fr-cav-kellermann-1bde', pos: [4850, 3950], facing: 90, formation: 'line', note: "Kellermann's light cavalry in the first line of Murat's reserve, on Caffarelli's right" },
    { id: 'fr-cav-kellermann-2bde', pos: [4850, 4200], facing: 90, formation: 'line' },
    { id: 'fr-cav-milhaud', pos: [4700, 4450], facing: 90, formation: 'line' },
    { id: 'fr-cav-walther-1bde', pos: [4500, 3850], facing: 90, formation: 'line' },
    { id: 'fr-cav-walther-2bde', pos: [4500, 4000], facing: 90, formation: 'line' },
    { id: 'fr-cav-walther-3bde', pos: [4500, 4150], facing: 90, formation: 'line' },
    { id: 'fr-cav-walther-art', pos: [4500, 4350], facing: 90, formation: 'battery' },
    { id: 'fr-cav-nansouty-1bde', pos: [4150, 3750], facing: 90, formation: 'line', note: "Nansouty's and d'Hautpoul's heavy cavalry behind, between the Žuráň and Girschikowitz" },
    { id: 'fr-cav-nansouty-2bde', pos: [4150, 3920], facing: 90, formation: 'line' },
    { id: 'fr-cav-nansouty-3bde', pos: [4150, 4110], facing: 90, formation: 'line' },
    { id: 'fr-cav-nansouty-art', pos: [4150, 4290], facing: 90, formation: 'battery' },
    { id: 'fr-cav-hautpoul-1bde', pos: [3850, 3800], facing: 90, formation: 'line' },
    { id: 'fr-cav-hautpoul-2bde', pos: [3850, 4020], facing: 90, formation: 'line' },
    { id: 'fr-cav-hautpoul-art', pos: [3850, 4200], facing: 90, formation: 'battery' },
    { id: 'fr-cav-beaumont-1bde', pos: [3550, 3850], facing: 90, formation: 'line' },
    { id: 'fr-cav-beaumont-2bde', pos: [3550, 4080], facing: 90, formation: 'line' },
    { id: 'fr-cav-beaumont-art', pos: [3550, 4260], facing: 90, formation: 'battery' },
  ];
  w.deploy('07:00', murat, { src: STUT, confidence: ESTIMATED, morale: 85 });

  // Bernadotte moved across the road in the night, to the rear of Girschikowitz (Stutterheim)
  const bernadotte: Dep[] = [
    { id: 'fr-i-rivaud-1bde', pos: [4450, 4800], facing: 90, formation: 'column', note: "Bernadotte's I Corps, brought across the Olmütz road in the night, stands in rear of Girschikowitz" },
    { id: 'fr-i-rivaud-2bde', pos: [4450, 5000], facing: 90, formation: 'column' },
    { id: 'fr-i-rivaud-art', pos: [4650, 4900], facing: 90, formation: 'battery' },
    { id: 'fr-i-drouet-1bde', pos: [4100, 4800], facing: 90, formation: 'column' },
    { id: 'fr-i-drouet-2bde', pos: [4100, 5000], facing: 90, formation: 'column' },
    { id: 'fr-i-drouet-art', pos: [4100, 5200], facing: 90, formation: 'battery' },
    { id: 'fr-i-art', pos: [4400, 5200], facing: 90, formation: 'battery' },
  ];
  w.deploy('07:00', bernadotte, { src: STUT, confidence: ESTIMATED, morale: 85 });

  // Soult's two divisions in the valley of the Goldbach (Stutterheim: "in the valley of Kobelnitz"; a French
  // officer's note: "at seven o'clock in rear of Puntowitz and Schlapanitz"), Vandamme on the left
  const soult: Dep[] = [
    { id: 'fr-iv-vandamme-1bde', pos: [4100, 5650], facing: 100, formation: 'column', note: "Vandamme's division massed in the Goldbach valley below Girschikowitz, hidden by the mist" },
    { id: 'fr-iv-vandamme-2bde', pos: [3900, 5850], facing: 100, formation: 'column' },
    { id: 'fr-iv-vandamme-3bde', pos: [4150, 6050], facing: 100, formation: 'column' },
    { id: 'fr-iv-vandamme-art', pos: [4350, 5600], facing: 100, formation: 'battery' },
    { id: 'fr-iv-sthilaire-1bde', pos: [3400, 6700], facing: 100, formation: 'column', note: "Saint-Hilaire's division massed in the valley west of Puntowitz" },
    { id: 'fr-iv-sthilaire-2bde', pos: [3350, 6950], facing: 100, formation: 'column' },
    { id: 'fr-iv-sthilaire-3bde', pos: [3250, 7250], facing: 100, formation: 'column' },
    { id: 'fr-iv-sthilaire-art', pos: [3050, 6750], facing: 100, formation: 'battery' },
    { id: 'fr-iv-art', pos: [3000, 7050], facing: 100, formation: 'battery' },
  ];
  w.deploy('07:00', soult, { src: SD, confidence: ESTIMATED, morale: 85 });

  // The reserve: Stutterheim has it near Turas at first and on the heights between Schlapanitz and Kobelnitz
  // during the battle; shown on those heights from the start
  const reserveNote = "The Guard and Oudinot's grenadiers (under Duroc) in reserve on the heights between Schlapanitz and Kobelnitz; Stutterheim has them near Turas at dawn";
  const reserve: Dep[] = [
    { id: 'fr-guard-hulin', pos: [2500, 5600], facing: 100, formation: 'column', morale: 95, note: reserveNote },
    { id: 'fr-guard-soules', pos: [2500, 5800], facing: 100, formation: 'column', morale: 95 },
    { id: 'fr-guard-lecchi', pos: [2500, 5980], facing: 100, formation: 'column', morale: 90 },
    { id: 'fr-guard-ordener', pos: [2200, 5600], facing: 100, formation: 'column', morale: 95 },
    { id: 'fr-guard-morland', pos: [2200, 5800], facing: 100, formation: 'column', morale: 95 },
    { id: 'fr-guard-gendarmes', pos: [2200, 5980], facing: 100, formation: 'column', morale: 95 },
    { id: 'fr-guard-art', pos: [2800, 5800], facing: 100, formation: 'battery', morale: 95 },
    { id: 'fr-gren-1bde', pos: [2450, 6300], facing: 100, formation: 'column', morale: 90 },
    { id: 'fr-gren-2bde', pos: [2450, 6520], facing: 100, formation: 'column', morale: 90 },
    { id: 'fr-gren-3bde', pos: [2450, 6720], facing: 100, formation: 'column', morale: 90 },
  ];
  w.deploy('07:00', reserve, { src: STUT, confidence: ESTIMATED });

  // Legrand's reserve at Kobelnitz and his guns on the hill between Sokolnitz and Kobelnitz (Stutterheim)
  w.deploy('07:00', [
    { id: 'fr-iv-legrand-3bde', pos: [2250, 8200], facing: 110, formation: 'column', note: "Levasseur's brigade, Legrand's reserve, by Kobelnitz" },
    { id: 'fr-iv-legrand-art', pos: [2300, 9800], facing: 110, formation: 'battery', note: 'On the hill between Sokolnitz and Kobelnitz' },
    { id: 'fr-iv-margaron', pos: [1300, 12450], facing: 90, formation: 'line', note: "Margaron's light cavalry beyond the defile of Telnitz, its right on the Mönitz pond" },
  ], { src: STUT, confidence: ESTIMATED, morale: 80 });
}

/** Soult's divisions cross the Goldbach under the mist and mass in the bottom below the Pratzen. */
function soultCrosses(w: Austerlitz): void {
  const { b } = w;
  const moves: [string, string, string, Vec[], number][] = [
    ['fr-iv-vandamme-1bde', '08:02', '08:38', [[4450, 6000], [4700, 6300]], 105],
    ['fr-iv-vandamme-2bde', '08:04', '08:40', [[4300, 6150], [4550, 6550]], 105],
    ['fr-iv-vandamme-3bde', '08:06', '08:42', [[4500, 6400], [4800, 6800]], 105],
    ['fr-iv-vandamme-art', '08:00', '08:36', [[4700, 5800], [5000, 6450]], 105],
    ['fr-iv-sthilaire-1bde', '08:00', '08:38', [[3800, 6900], [4450, 7150]], 105],
    ['fr-iv-sthilaire-2bde', '08:02', '08:42', [[3750, 7130], [4400, 7400]], 105],
    ['fr-iv-sthilaire-3bde', '08:04', '08:45', [[3650, 7420], [4150, 7650]], 105],
    ['fr-iv-sthilaire-art', '08:10', '08:42', [[3400, 6700], [3900, 6800], [4500, 6950]], 105],
    ['fr-iv-art', '08:15', '08:45', [[3450, 7500], [4250, 7900]], 105],
  ];
  for (const [id, s, e, path, f] of moves) {
    b.hold(id, s, { state: 'marching', src: SD });
    b.march(id, s, e, path, { facing: f, state: 'forming-up', confidence: ESTIMATED, src: SD }, { src: SD });
  }
  b.kf('fr-iv-sthilaire-1bde', '08:45', { state: 'holding', confidence: ESTIMATED, src: SD, note: "Saint-Hilaire's columns wait in the bottom before Pratzen, unseen in the mist, for the order to climb" });
}

// ---------------------------------------------------------------------------------------------------------
// Telnitz: Legrand's garrison, Kienmayer, Dokhturov's 1st column, Davout's arrival.
// ---------------------------------------------------------------------------------------------------------

const TIR_CORSES = 'fr-iv-tir-corses';
const TIR_PO = 'fr-iv-tir-po';
const L3_1 = 'fr-iv-3lig-1';
const L3_2 = 'fr-iv-3lig-2';
const SZ1 = 'au-kien-szekler1';
const SZ2 = 'au-kien-szekler2';
const BROD = 'au-kien-brod';
const KPION = 'au-kien-pion';
const NOSTITZ = 'au-kien-nostitz';
const MLIECHT = 'au-kien-mliechtenstein';
const J7 = 'ru-col1-7jag';
const NEWING = 'ru-col1-newing';
const HEUDELET = 'fr-iii-friant-3bde';

/** The 1st column's road: from its bivouac on the heights north-east of Augezd, past the north of the village. */
const P1: Vec[] = [[6200, 10750], [5500, 11200], [5000, 11380], [4400, 11470], [3500, 11500]];
const COL1 = [J7, NEWING, 'ru-col1-yaroslavl', 'ru-col1-vladimir', 'ru-col1-bryansk', 'ru-col1-vyatka', 'ru-col1-moscow', 'ru-col1-kiev', 'ru-col1-pion', 'ru-col1-denisov'];
const COL_SPACING = 140;

function telnitz(w: Austerlitz): void {
  const { b, g } = w;
  const sq = g.at('telnitz-square');

  // 07:00 the French: "several companies" on the vineyard knoll in front of the village, the 3e Ligne and
  // two battalions of tirailleurs in Telnitz and the vineyards round it (Stutterheim)
  const tirNote = "Stutterheim puts both tirailleur battalions (du Pô and corses) with the 3e Ligne at Telnitz; some accounts have the Tirailleurs corses with the 26e Léger at Sokolnitz";
  w.deploy('07:00', [
    { id: TIR_CORSES, pos: [2920, 12110], facing: 95, formation: 'open-order', note: tirNote },
    { id: TIR_PO, pos: [2920, 12300], facing: 95, formation: 'open-order', note: 'Skirmishers on the vineyard knoll in front of the village, in the ditches round the vines' },
    { id: L3_2, pos: [2650, 12200], facing: 95, formation: 'line', note: 'II/3e Ligne in the vineyards on the knoll' },
    { id: L3_1, pos: sq, facing: 90, formation: 'garrison', note: 'I/3e Ligne holds Telnitz' },
  ], { src: STUT, morale: 85 });

  // Kienmayer's advance guard in front of Augezd
  w.deploy('07:00', [
    { id: SZ1, pos: [3500, 12150], facing: 270, formation: 'column', note: '1st Szekler Grenzer (2 bns), at the head of the attack on the knoll' },
    { id: SZ2, pos: [3700, 12030], facing: 270, formation: 'column' },
    { id: BROD, pos: [3900, 12150], facing: 270, formation: 'column' },
    { id: KPION, pos: [3900, 12300], facing: 270, formation: 'column' },
    { id: NOSTITZ, pos: [3450, 11800], facing: 265, formation: 'line', note: "Hessen-Homburg Hussars under Nostitz on the right of the Grenzer" },
    { id: MLIECHT, pos: [3350, 12480], facing: 275, formation: 'line', note: 'Szekler Hussars under Moritz Liechtenstein on the left' },
    { id: 'au-kien-stutterheim', pos: [4250, 11950], facing: 270, formation: 'column', confidence: ESTIMATED },
    { id: 'au-kien-art', pos: [3700, 11800], facing: 265, formation: 'battery', confidence: ESTIMATED },
    { id: 'ru-kien-cossacks', pos: [4300, 12350], facing: 270, formation: 'line', confidence: ESTIMATED, note: "Sysoev's and Melentev's Cossacks on the extreme left by the Satschan pond" },
  ], { src: STUT, morale: 75 });

  // 07:10-07:30 the first attack on the knoll, repulsed
  b.hold(SZ1, '07:10', { state: 'marching', src: STUT });
  b.kf(SZ1, '07:20', { pos: [3130, 12170], state: 'engaged', src: STUT, note: 'A battalion of the 1st Szeklers attacks the knoll; a warm musketry fight' });
  for (const id of [TIR_CORSES, TIR_PO, L3_2]) b.hold(id, '07:18', { state: 'engaged', src: STUT });
  b.hold(L3_1, '07:20', { state: 'engaged', src: STUT });
  b.hold('au-kien-art', '07:15', { state: 'engaged', src: STUT });
  b.kf(NOSTITZ, '07:20', { pos: [3280, 11830], state: 'holding', src: STUT });
  b.kf(MLIECHT, '07:20', { pos: [3180, 12480], state: 'holding', src: STUT });
  b.kf(SZ1, '07:32', { pos: [3330, 12170], state: 'wavering', men: 1120, morale: 55, src: STUT, note: 'Repulsed' });
  b.kf(TIR_CORSES, '07:35', { men: 495, confidence: ESTIMATED, src: STUT });
  b.kf(TIR_PO, '07:35', { men: 295, confidence: ESTIMATED, src: STUT });
  // 07:40 the second battalion comes up; both attack again and are thrown back a second time
  b.kf(SZ1, '07:40', { state: 'rallying', morale: 60, src: STUT });
  b.hold(SZ2, '07:30', { state: 'marching', src: STUT });
  b.kf(SZ2, '07:40', { pos: [3330, 12010], state: 'holding', src: STUT, note: 'The second battalion comes up to reinforce the first' });
  b.kf(SZ1, '07:44', { state: 'marching', src: STUT });
  b.hold(SZ2, '07:44', { state: 'marching', src: STUT });
  b.kf(SZ1, '07:50', { pos: [3120, 12200], state: 'engaged', morale: 65, src: STUT });
  b.kf(SZ2, '07:50', { pos: [3120, 12040], state: 'engaged', src: STUT });
  b.kf(SZ1, '07:56', { pos: [3260, 12200], state: 'wavering', men: 950, morale: 50, src: STUT, note: 'Repulsed a second time' });
  b.kf(SZ2, '07:56', { pos: [3260, 12040], state: 'wavering', men: 1200, morale: 55, src: STUT });
  b.kf(NOSTITZ, '07:56', { men: 670, confidence: ESTIMATED, src: STUT, note: "The hussars suffer from the French sharpshooters in the vineyards and ditches" });
  b.kf(MLIECHT, '07:56', { men: 770, confidence: ESTIMATED, src: STUT });
  // 08:00-08:08 General Stutterheim carries the knoll with the two battalions; the tirailleurs fall back
  b.kf(SZ1, '08:00', { state: 'marching', morale: 60, src: STUT });
  b.kf(SZ2, '08:00', { state: 'marching', morale: 60, src: STUT });
  b.hold(TIR_CORSES, '08:01', { state: 'marching', src: STUT });
  b.hold(TIR_PO, '08:01', { state: 'marching', src: STUT });
  b.hold(L3_2, '08:02', { state: 'marching', src: STUT });
  b.kf(TIR_CORSES, '08:08', { pos: [2430, 12010], state: 'engaged', men: 470, src: STUT, note: 'Back to the ditch round the vineyards by the village' });
  b.kf(TIR_PO, '08:08', { pos: [2440, 12350], state: 'engaged', men: 280, src: STUT });
  b.kf(L3_2, '08:08', { pos: [2450, 12190], state: 'engaged', men: 790, src: STUT });
  b.kf(SZ1, '08:08', { pos: [2640, 12250], state: 'engaged', men: 860, src: STUT, note: 'The knoll is carried at length' });
  b.kf(SZ2, '08:08', { pos: [2640, 12060], state: 'engaged', men: 1120, src: STUT });
  b.kf(NOSTITZ, '08:08', { pos: [3000, 11850], src: STUT });
  b.kf(MLIECHT, '08:08', { pos: [3050, 12540], src: STUT });
  // 08:12-08:25 Carneville brings up the rest of the infantry; the Austrians reach the village and are repulsed
  b.hold(BROD, '08:08', { state: 'marching', src: STUT });
  b.hold(KPION, '08:08', { state: 'marching', src: STUT });
  b.kf(BROD, '08:16', { pos: [2820, 12150], state: 'holding', src: STUT, note: 'Carneville advances with the rest of the Grenzer' });
  b.kf(KPION, '08:16', { pos: [2950, 12340], state: 'holding', src: STUT });
  b.kf(BROD, '08:20', { pos: [2540, 12150], state: 'engaged', src: STUT, note: 'The Austrians penetrate as far as the village...' });
  b.kf(BROD, '08:25', { pos: [2930, 12200], state: 'wavering', men: 430, morale: 50, src: STUT, note: '...but are repulsed, and barely hold the knoll' });
  b.kf(L3_1, '08:25', { men: 760, confidence: ESTIMATED, src: STUT });

  // Dokhturov's 1st column: off at 07:35, the head (7th Jäger) north of Augezd at 08:10 (Stutterheim: more
  // than an hour after Kienmayer's attack began)
  const head0 = 600;
  COL1.forEach((id, i) => {
    const s = head0 - COL_SPACING * i;
    const seg = subPath(P1, s, s + 1);
    b.kf(id, '07:00', {
      pos: seg[0], facing: toward(seg[0]!, seg[1]!), formation: 'column', state: 'holding', morale: 75,
      confidence: ESTIMATED, src: STUT, note: i === 0 ? "Dokhturov's 1st column (Buxhöwden with it) in column of route on the heights north-east of Augezd" : undefined,
    });
  });
  const L1 = 2870;
  const go = '07:35';
  COL1.forEach((id, i) => {
    const a = head0 - COL_SPACING * i;
    const pts = subPath(P1, a, a + (L1 - head0));
    const last = pts[pts.length - 1]!;
    b.march(id, go, '08:10', pts.slice(1), { facing: toward(pts[pts.length - 2]!, last), state: 'holding', confidence: ESTIMATED, src: STUT }, { src: STUT });
  });
  // the 7th Jäger to the knoll, New Ingermanland to form the reserve
  b.march(J7, '08:12', '08:28', [[3300, 11900], [2900, 12060], [2760, 12150]], { facing: 265, state: 'holding', src: STUT, note: 'A battalion of the 7th Jäger is sent to support the Austrians' }, { src: STUT });
  b.march(NEWING, '08:12', '08:24', [[3250, 11620]], { facing: 245, state: 'holding', src: STUT, note: 'New Ingermanland forms the reserve behind the knoll' }, { src: STUT });

  // 08:30-08:42 the 7th Jäger and the Szeklers storm the village; the French evacuate the defile
  b.hold(J7, '08:33', { state: 'marching', src: STUT });
  b.hold(SZ1, '08:33', { state: 'marching', src: STUT });
  b.march(J7, '08:33', '08:42', [[2420, 12110], [2300, 12110], sq], { facing: 270, state: 'holding', formation: 'garrison', src: STUT, note: 'The Jäger and two Austrian battalions charge with impetuosity and carry the village' }, { src: STUT });
  b.march(SZ1, '08:33', '08:42', [[2420, 12230]], { facing: 270, state: 'holding', men: 820, src: STUT }, { src: STUT });
  b.kf(SZ2, '08:42', { state: 'holding', src: STUT });

  // the French route out of the village and across the Goldbach, round its north side
  const north: Vec[] = [[2300, 11930], [2000, 11840]];
  b.hold(TIR_CORSES, '08:29', { state: 'marching', formation: 'column', src: STUT });
  b.march(TIR_CORSES, '08:29', '08:44', [...north, [1550, 11790]], { facing: 100, state: 'holding', formation: 'open-order', src: STUT }, { src: STUT });
  b.hold(L3_1, '08:34', { state: 'marching', src: STUT });
  b.march(L3_1, '08:34', '08:47', [[2245, 12010], ...north, [1700, 11990]], { facing: 100, state: 'holding', formation: 'line', men: 740, morale: 70, src: STUT, note: 'The 3e Ligne evacuates the defile and draws up in order of battle beyond the Goldbach' }, { src: STUT, formation: 'column' });
  b.hold(L3_2, '08:30', { state: 'marching', formation: 'column', src: STUT });
  b.march(L3_2, '08:30', '08:45', [...north, [1650, 12190]], { facing: 100, state: 'holding', formation: 'line', men: 770, morale: 70, src: STUT }, { src: STUT });
  b.hold(TIR_PO, '08:31', { state: 'marching', formation: 'column', src: STUT });
  b.march(TIR_PO, '08:31', '08:46', [[2300, 12480], [2050, 12470], [1620, 12390]], { facing: 100, state: 'holding', formation: 'open-order', src: STUT }, { src: STUT });

  // 08:50-09:00 in a sudden fog Heudelet's 108e retakes Telnitz and pushes on to the knoll; the Jäger and the
  // Austrian battalion fall back in disorder
  b.hold(J7, '08:50', { state: 'engaged', src: STUT });
  b.hold(SZ1, '08:51', { state: 'engaged', src: STUT });
  b.march(J7, '08:51', '08:57', [[2300, 12110], [2420, 12110], [2780, 12180]], { facing: 270, state: 'wavering', formation: 'column', men: 360, morale: 40, src: STUT, note: 'Driven out of Telnitz in the fog, falling back in disorder' }, { src: STUT, state: 'routed' });
  b.march(SZ1, '08:52', '08:58', [[2830, 12300]], { facing: 270, state: 'wavering', men: 720, morale: 40, src: STUT }, { src: STUT, state: 'routed' });
  b.hold(NEWING, '08:55', { state: 'wavering', morale: 55, src: STUT, note: 'New Ingermanland, which should have supported them, gives way in the fog' });
}

/** Davout: Friant's division and Bourcier's dragoons from the Raigern road (the Turas-Telnitz road). */
function davout(w: Austerlitz): void {
  const { b, g } = w;
  // lane-380 of features.geojson (the Turas-Telnitz road), from the west edge to Telnitz; the stretch off the
  // map to Raigern is not drawn. Davout's route on the map is estimated.
  const F: Vec[] = [[0, 9184], [378, 9500], [492, 9611], [1215, 10834], [1244, 10912], [1445, 11215], [1524, 11331], [1776, 11666], [1852, 11760]];
  const enter = (id: string, t: Time, note?: string) =>
    b.kf(id, t, { pos: F[0], facing: toward(F[0]!, F[1]!), formation: id.endsWith('-art') ? 'battery' : 'column', state: 'marching', morale: 80, confidence: ESTIMATED, src: DG, note });
  const arcPath = (metres: number): Vec[] => subPath(F, 0, metres).slice(1);

  enter('fr-iii-bourcier-1bde', '07:45', "Bourcier's dragoons, with Friant's division of Davout's III Corps, come up from Raigern");
  b.march('fr-iii-bourcier-1bde', '07:45', '08:12', [...arcPath(2073), [950, 11300]], { facing: 110, state: 'holding', src: DG }, { src: DG });
  enter('fr-iii-bourcier-2bde', '07:50');
  b.march('fr-iii-bourcier-2bde', '07:50', '08:15', [...arcPath(1500), [800, 10900]], { facing: 110, state: 'holding', src: DG }, { src: DG });
  enter('fr-iii-bourcier-art', '07:55');
  b.march('fr-iii-bourcier-art', '07:55', '08:20', [...arcPath(2073), [1050, 11050]], { facing: 110, state: 'holding', src: DG }, { src: DG });

  enter(HEUDELET, '08:02', "Heudelet's brigade (108e Ligne and the voltigeurs of the 15e Léger) leads Friant's division after a forced march from Vienna");
  b.march(HEUDELET, '08:02', '08:47', arcPath(polyLength(F)), { facing: 60, state: 'marching', confidence: ESTIMATED, src: DG }, { src: DG });
  b.march(HEUDELET, '08:47', '08:55', [[1990, 11880], [2240, 11995], g.at('telnitz-square')], { facing: 100, state: 'engaged', formation: 'garrison', src: STUT, note: 'In a sudden thick fog the 108e retakes Telnitz' }, { src: STUT, state: 'engaged' });
  b.march(HEUDELET, '08:55', '09:00', [[2420, 12150]], { facing: 90, state: 'engaged', formation: 'column', men: 760, src: STUT, note: '...and pushes on towards the knoll beyond the village' }, { src: STUT, state: 'engaged' });

  enter('fr-iii-friant-1bde', '08:25', "Kister's brigade follows; Friant's other brigades reach the field in column");
  b.march('fr-iii-friant-1bde', '08:25', '09:00', arcPath(2280), { facing: 150, state: 'marching', confidence: ESTIMATED, src: DG }, { src: DG });
  enter('fr-iii-friant-2bde', '08:35');
  b.march('fr-iii-friant-2bde', '08:35', '09:00', arcPath(1620), { facing: 150, state: 'marching', confidence: ESTIMATED, src: DG }, { src: DG });
  enter('fr-iii-friant-art', '08:45');
  b.march('fr-iii-friant-art', '08:45', '09:00', arcPath(980), { facing: 150, state: 'marching', confidence: ESTIMATED, src: DG }, { src: DG });
  // the 3e Ligne and the tirailleurs, drawn up beyond the Goldbach, watch the 108e go in
  for (const id of [L3_1, L3_2, TIR_CORSES, TIR_PO]) b.hold(id, '08:55', { state: 'holding', src: STUT });
}

// ---------------------------------------------------------------------------------------------------------
// Sokolnitz: the 26e Léger, Przhebishevsky's 3rd column and Langeron's 2nd column.
// ---------------------------------------------------------------------------------------------------------

/** Przhebishevsky's road from his bivouac by Pratzen down to the heights east of the Sokolnitz pheasantry. */
const P3: Vec[] = [[6000, 8550], [5500, 8750], [4800, 9150], [4200, 9500], [3700, 9800]];
/** File interval of the 3rd column: wider than the others', so the columns clear each other as they fan out at the end of the road. */
const COL3_SPACING = 160;
const COL3 = ['ru-col3-7jag', 'ru-col3-galicia', 'ru-col3-butyrsk', 'ru-col3-narva', 'ru-col3-azov', 'ru-col3-podolsk', 'ru-col3-pion'];
/** Langeron's road from the Pratzeberg towards the Goldbach below Sokolnitz. */
const P2: Vec[] = [[5900, 9500], [5300, 9600], [4700, 9950], [4100, 10450], [3700, 10800], [3350, 11000]];
const COL2 = ['ru-col2-8jag', 'ru-col2-vyborg', 'ru-col2-perm', 'ru-col2-kursk', 'ru-col2-ryazan', 'ru-col2-fanagoria', 'ru-col2-pion', 'ru-col2-isayev'];

function fileAt(w: Austerlitz, ids: string[], path: Vec[], head: number, t: Time, extra: KfIn, spacing = COL_SPACING): void {
  ids.forEach((id, i) => {
    const s = head - spacing * i;
    const seg = subPath(path, s, s + 1);
    w.b.kf(id, t, { pos: seg[0], facing: toward(seg[0]!, seg[1]!), formation: 'column', state: 'holding', confidence: ESTIMATED, ...extra, note: i === 0 ? extra.note : undefined });
  });
}

function sokolnitz(w: Austerlitz): void {
  const { b, g } = w;
  w.deploy('07:00', [
    { id: 'fr-iv-26leg-1', pos: g.at('sokolnitz-yard'), facing: 90, formation: 'garrison', note: 'Two battalions of the 26e Léger hold Sokolnitz and its castle' },
    { id: 'fr-iv-26leg-2', pos: g.at('sokolnitz-castle-yard'), facing: 90, formation: 'garrison' },
  ], { src: STUT, morale: 85 });

  // the 3rd column: bivouac by Pratzen, off at 07:50 (after Liechtenstein's cavalry has gone by), on the
  // heights east of the pheasantry from about 08:30
  const h3 = 300;
  fileAt(w, COL3, P3, h3, '07:00', { morale: 75, src: STUT, note: "Przhebishevsky's 3rd column in column of route by Pratzen" }, COL3_SPACING);
  const L3 = polyLength(P3);
  // slots: a line of columns facing the castle, 130 m apart, across the end of the road; each unit goes to the
  // next slot south, so no unit crosses one already in place
  const rowC: Vec = [3480, 10050];
  const rowDir: Vec = [Math.sin(162 * Math.PI / 180), -Math.cos(162 * Math.PI / 180)];
  const slots: [string, Vec, number][] = COL3.slice(1).map((id, k) => [id, [rowC[0] + rowDir[0] * 130 * (k - 2.5), rowC[1] + rowDir[1] * 130 * (k - 2.5)], 252]);
  const speed = 62;
  COL3.forEach((id, i) => {
    const a = h3 - COL3_SPACING * i;
    const jag = id === 'ru-col3-7jag';
    const slot = jag ? undefined : slots.find((x) => x[0] === id)!;
    const tail: Vec[] = jag ? [[3350, 10120], [3060, 10400]] : [slot![1]];
    const path = [...subPath(P3, a, L3).slice(1), ...tail];
    const tArr = Math.round(plus(w, '07:50', polyLength([subPath(P3, a, a + 1)[0]!, ...path]) / speed));
    b.march(id, '07:50', clock(tArr), path, jag
      ? { facing: 245, state: 'engaged', formation: 'open-order', src: STUT, note: 'The 7th Jäger, at the head of the 3rd column, skirmish with the 26e Léger at the castle' }
      : { facing: slot![2], state: 'holding', confidence: ESTIMATED, src: STUT }, { src: STUT });
  });
  b.hold('fr-iv-26leg-2', '08:42', { state: 'engaged', src: STUT });
  b.hold('fr-iv-legrand-art', '08:40', { state: 'engaged', src: STUT, note: "The French guns on the hill between Sokolnitz and Kobelnitz open on the Russian columns" });

  // the 2nd column: held up until about 08:05 by the cavalry crossing its route; its head reaches the
  // Goldbach below Sokolnitz towards nine
  const h2 = 600;
  fileAt(w, COL2, P2, h2, '07:00', { morale: 75, src: DG, note: "Langeron's 2nd column on the Pratzeberg, waiting while Liechtenstein's cavalry crosses its route" });
  const L2 = polyLength(P2);
  const go2 = '08:05';
  const move2 = L2 - h2;
  COL2.forEach((id, i) => {
    const a = h2 - COL_SPACING * i;
    const pts = subPath(P2, a, a + move2);
    b.hold(id, '08:00', { state: 'forming-up', src: DG });
    b.march(id, go2, '08:45', pts.slice(1), { facing: toward(pts[pts.length - 2]!, pts[pts.length - 1]!), state: i === 0 ? 'holding' : 'marching', confidence: ESTIMATED, src: DG }, { src: DG });
  });
  b.march('ru-col2-8jag', '08:46', '08:56', [[2950, 11000]], { facing: 255, state: 'engaged', formation: 'open-order', src: STUT, note: "The 8th Jäger at the head of Langeron's column open fire on Sokolnitz" }, { src: STUT });
  b.hold('fr-iv-26leg-1', '08:56', { state: 'engaged', src: STUT });
  b.kf('ru-col2-vyborg', '09:00', { state: 'holding', confidence: ESTIMATED, src: DG });

  // the columns' guns stay on the heights for now
  w.deploy('07:00', [
    { id: 'ru-col1-art', pos: [5040, 10850], facing: 180, formation: 'battery', note: "The 1st column's artillery (64 guns with the battalion pieces, one line here) halted in column of route above Augezd" },
    { id: 'ru-col2-art', pos: [5750, 10050], facing: 250, formation: 'battery', note: "The 2nd column's guns on the Pratzeberg" },
    { id: 'ru-col3-art', pos: [6700, 8900], facing: 250, formation: 'battery', note: "The 3rd column's guns on the heights by Pratzen" },
  ], { src: STUT, confidence: ESTIMATED, morale: 75 });
}

// ---------------------------------------------------------------------------------------------------------
// The plateau and the north: Liechtenstein, Kollowrat, the Russian Guard, Bagration.
// ---------------------------------------------------------------------------------------------------------

/** Liechtenstein's 5th column: from its bivouac south of the Pratzeberg north across the plateau to Blasowitz. */
const P5: Vec[] = [[7350, 10000], [7200, 9300], [7200, 8400], [7350, 7500], [7550, 6700], [7700, 6100]];
const COL5: [string, number][] = [['ru-col5-gladkov', 900], ['ru-col5-uvarov', 670], ['au-col5-caramelli', 440], ['au-col5-weber', 230], ['ru-col5-art', -100], ['au-col5-art', -450]];
/** Kollowrat's 4th column: from its camp east of the Pratzen heights westward towards Pratzen village. */
const P4: Vec[] = [[9000, 7300], [8000, 7700], [7000, 7950], [6300, 8050], [5950, 8100]];
const COL4: [string, number][] = [
  ['au-col4-advgd-drag', 0], ['ru-col4-advgd', -120], ['ru-col4-1bde', -260], ['ru-col4-2bde', -400],
  ['ru-col4-art', -860], ['au-col4-rottermund', -1365], ['au-col4-jurczik', -1635], ['au-col4-pion', -1800], ['au-col4-art', -2250],
];
/** The Russian Guard's march from Austerlitz towards Blasowitz. */
const PG: Vec[] = [[12600, 5800], [11200, 5700], [10000, 5600], [9300, 5600]];
const GUARD: [string, number][] = [['ru-guard-cav-2bde', 900], ['ru-guard-inf', 600], ['ru-guard-cav-1bde', 300], ['ru-guard-art', -200]];

function trainAt(w: Austerlitz, units: [string, number][], path: Vec[], head: number, t: Time, extra: KfIn): void {
  for (const [id, off] of units) {
    const s = head + off;
    const seg = subPath(path, s, s + 1);
    const arty = w.b.node(id).arm === 'artillery';
    const dir = toward(seg[0]!, seg[1]!);
    w.b.kf(id, t, { pos: seg[0], facing: arty ? (dir + 90) % 360 : dir, formation: arty ? 'battery' : 'column', state: 'holding', confidence: ESTIMATED, ...extra, note: off === units[0]![1] ? extra.note : undefined });
  }
}

function trainMove(w: Austerlitz, units: [string, number][], path: Vec[], head: number, metres: number, start: Time, end: Time, srcs: string[], arrive: Partial<KfIn> = {}): void {
  for (const [id, off] of units) {
    const a = head + off;
    const pts = subPath(path, a, a + metres);
    const arty = w.b.node(id).arm === 'artillery';
    const dir = toward(pts[pts.length - 2]!, pts[pts.length - 1]!);
    w.b.march(id, start, end, pts.slice(1), { state: 'holding', confidence: ESTIMATED, src: srcs, ...arrive, facing: arty ? (dir + 90) % 360 : dir }, { src: srcs });
  }
}

function plateau(w: Austerlitz): void {
  const { b } = w;
  // Liechtenstein's cavalry, posted overnight on the wrong wing, rides north across the plateau
  trainAt(w, COL5, P5, 0, '07:00', { morale: 75, src: DG, note: "Liechtenstein's cavalry (5th column), posted overnight behind the left, sets off for its place by Blasowitz" });
  trainMove(w, COL5, P5, 0, polyLength(P5) - 900, '07:05', '07:42', DG);
  b.kf('ru-col5-gladkov', '07:45', { confidence: ESTIMATED, src: DG, note: 'Halted in column south of Blasowitz, in touch with Bagration on the right' });

  // Kollowrat waits until about eight, then forms and moves off by platoons from the left (Stutterheim)
  const h4 = 1300;
  trainAt(w, COL4, P4, h4, '07:00', { morale: 75, src: STUT, note: "Kollowrat's 4th column (Miloradovich's Russians leading) waits on the heights east of Pratzen" });
  for (const [id] of COL4) b.hold(id, '08:00', { state: 'forming-up', src: STUT });
  trainMove(w, COL4, P4, h4, polyLength(P4) - h4, '08:10', '08:58', STUT, { state: 'marching' });
  b.kf('ru-col4-advgd', '09:00', { state: 'marching', src: STUT, confidence: 'reconstructed', note: "Monakhtin's advance guard (I/Novgorod, I/Apsheron) nears Pratzen village; the Tsar and Kutuzov ride with the column" });

  // the Russian Guard comes up from Austerlitz behind the cavalry
  trainAt(w, GUARD, PG, 0, '07:00', { morale: 90, src: DG, note: "The Russian Guard under Grand Duke Constantine marches from Austerlitz to take post as the reserve behind Blasowitz" });
  trainMove(w, GUARD, PG, 0, 2400, '07:45', '08:50', DG);

  // Bagration by the Olmütz road between Krug and Holubitz, waiting for Liechtenstein
  w.deploy('07:00', [
    { id: 'ru-bag-dolgorukov', pos: [7600, 2550], facing: 270, formation: 'column', note: "Bagration's advance guard astride the Olmütz road between Krug and Holubitz, waiting for Liechtenstein's cavalry on its left" },
    { id: 'ru-bag-engelhardt', pos: [8100, 2500], facing: 270, formation: 'column' },
    { id: 'ru-bag-kamensky', pos: [8000, 3200], facing: 270, formation: 'column' },
    { id: 'ru-bag-foot-art', pos: [7300, 3000], facing: 270, formation: 'battery' },
    { id: 'ru-bag-horse-art', pos: [7700, 3500], facing: 260, formation: 'battery' },
    { id: 'au-bag-hbty', pos: [7500, 2250], facing: 270, formation: 'battery' },
    { id: 'ru-bag-wittgenstein', pos: [8200, 4100], facing: 250, formation: 'column' },
    { id: 'ru-bag-voropaitzky', pos: [8700, 2300], facing: 270, formation: 'column' },
    { id: 'ru-bag-chaplitz', pos: [7700, 1700], facing: 270, formation: 'column' },
  ], { src: DG, confidence: ESTIMATED, morale: 80 });
}

// ---------------------------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------------------------

function events(w: Austerlitz): void {
  const { b } = w;
  b.event('07:00', 'At seven the Allied columns leave the Pratzen heights in the half-light to turn the French right: Dokhturov (1st), Langeron (2nd) and Przhebishevsky (3rd) towards Telnitz and Sokolnitz, Kollowrat (4th) to follow later towards Kobelnitz. The valleys are full of mist. Kienmayer\'s advance guard, in front of Augezd, is nearest the enemy and is to open the defile of Telnitz.', ['ru-col1', 'ru-col2', 'ru-col3', 'au-kienmayer'], 'documented', STUT);
  b.event('07:00', "The French wait below the Pratzen. Legrand's division alone holds the Goldbach from Kobelnitz to Telnitz: the 3e Ligne and two battalions of tirailleurs in Telnitz and its vineyards, two battalions of the 26e Léger in Sokolnitz and the castle, Levasseur's brigade in reserve by Kobelnitz. Saint-Hilaire and Vandamme are massed in the valley behind Puntowitz, Bernadotte behind Girschikowitz, Murat and Lannes on the left as far as the Santon, the Guard and Oudinot's grenadiers in reserve.", ['fr-iv-legrand', 'fr-iv-sthilaire', 'fr-iv-vandamme', 'fr-i-corps', 'fr-v-corps', 'fr-cav-reserve', 'fr-guard', 'fr-grenadiers'], 'documented', SD);
  b.event('07:05', "Liechtenstein's cavalry (the 5th column), wrongly posted overnight behind the left, rides north across the plateau towards Blasowitz. Its march cuts across the route of Langeron's 2nd column, which has to halt for the best part of an hour.", ['ru-col5', 'au-col5', 'ru-col2'], 'reconstructed', DG);
  b.event('07:10', "Kienmayer sends hussars across the plain to reconnoitre and a battalion of the 1st Szekler Grenzer against the vineyard knoll in front of Telnitz, held by French skirmishers. Nostitz's Hessen-Homburg Hussars cover the right of the attack and Moritz Liechtenstein's Szekler Hussars the left, against French cavalry seen beyond the defile.", [SZ1, NOSTITZ, MLIECHT, TIR_CORSES, TIR_PO, 'fr-iv-margaron'], 'documented', STUT);
  b.event('07:32', 'The Szeklers are thrown back. The second battalion comes up and they attack again, only to be repulsed a second time; the hussars suffer from the French sharpshooters in the vines and ditches.', [SZ1, SZ2, NOSTITZ, MLIECHT], 'documented', STUT);
  b.event('08:00', "Under cover of the mist Soult's divisions, Saint-Hilaire's and Vandamme's, cross the Goldbach by Puntowitz and below Girschikowitz and mass in the bottom below the Pratzen, unseen from the heights.", ['fr-iv-sthilaire', 'fr-iv-vandamme'], 'reconstructed', SD);
  b.event('08:00', "Kollowrat's 4th column, ordered not to move until about eight to give the left time to gain ground, forms and breaks into platoons from the left. Miloradovich's Russians lead, with Monakhtin's advance guard (I/Novgorod, I/Apsheron) and two squadrons of Archduke John Dragoons a short way ahead.", ['ru-col4', 'au-col4', 'ru-col4-advgd', 'au-col4-advgd-drag'], 'documented', STUT);
  b.event('08:08', 'At length General Stutterheim carries the knoll with the two Szekler battalions. The French fall back to the ditch-lined vineyards round the village and keep up their fire.', [SZ1, SZ2, TIR_CORSES, TIR_PO, L3_2], 'documented', STUT);
  b.event('08:10', "Buxhöwden and the head of Dokhturov's 1st column appear from Augezd, more than an hour after the fight began. A battalion of the 7th Jäger is sent to help the Austrians and New Ingermanland forms the reserve; the rest of the column halts on the road.", ['ru-col1', J7, NEWING], 'documented', STUT);
  b.event('08:16', 'Carneville brings up the rest of the Grenzer. The Austrians penetrate as far as the village but are driven back and barely hold the knoll; the 1st Szekler Regiment has lost more than half its strength.', [BROD, KPION, SZ1, L3_1], 'documented', STUT);
  b.event('08:30', "The 7th Jäger and two Szekler battalions charge and carry Telnitz. Faced with such numbers the 3e Ligne and the tirailleurs evacuate the village and the defile and draw up in order of battle beyond the Goldbach. Buxhöwden waits for the 2nd column before going further.", [J7, SZ1, L3_1, L3_2, TIR_CORSES, TIR_PO], 'documented', STUT);
  b.event('08:30', "Przhebishevsky's 3rd column reaches the heights east of the Sokolnitz pheasantry; its 7th Jäger skirmish with the 26e Léger in the castle. The French guns on the hill between Sokolnitz and Kobelnitz open on the Russian columns.", ['ru-col3', 'ru-col3-7jag', 'fr-iv-26leg-2', 'fr-iv-legrand-art'], 'reconstructed', STUT);
  b.event('08:45', "Friant's division of Davout's III Corps reaches the field from Raigern after a forced march of some 110 km from Vienna in two days; Bourcier's dragoons are already on the plain west of Telnitz. Stutterheim puts the reinforcement at 4,000 men.", ['fr-iii-friant', 'fr-iii-bourcier'], 'documented', SD);
  b.event('08:50', "A sudden thick fog fills the valley. Heudelet's 108e Ligne retakes Telnitz and pushes on towards the knoll beyond it; the 7th Jäger and the Austrian battalion in the village fall back in disorder, and New Ingermanland, which should have supported them, gives way.", [HEUDELET, J7, SZ1, NEWING], 'documented', STUT);
  b.event('08:56', "Langeron's 2nd column at last reaches the Goldbach below Sokolnitz; its 8th Jäger open fire on the village.", ['ru-col2', 'ru-col2-8jag', 'fr-iv-26leg-1'], 'reconstructed', STUT);
  b.event('09:00', "Kollowrat's 4th column, with the Tsar and Kutuzov at its head, comes down on Pratzen village; Liechtenstein's cavalry stands south of Blasowitz and the Russian Guard comes up behind it. On the north flank Bagration waits by the Olmütz road; Lannes holds the Santon.", ['ru-col4', 'au-col4', 'ru-col5', 'ru-guard', 'ru-bagration', 'fr-v-suchet-1bde'], 'reconstructed', STUT);
}

export function phase1(w: Austerlitz): void {
  frenchLeftAndCentre(w);
  telnitz(w);
  davout(w);
  sokolnitz(w);
  plateau(w);
  soultCrosses(w);
  events(w);
  w.b.holdAll('09:00');
}

/** Parents whose children are all tracked: their tracks are derived from the children. */
export const PHASE1_ROLLUPS = [
  'fr-iv-legrand-1bde', 'fr-iv-legrand-2bde',
  'ru-col1-1bde', 'ru-col1-2bde', 'ru-col1-3bde', 'ru-col2-1bde', 'ru-col2-2bde', 'ru-col3-1bde', 'ru-col3-2bde',
  'au-kien-carneville',
];
