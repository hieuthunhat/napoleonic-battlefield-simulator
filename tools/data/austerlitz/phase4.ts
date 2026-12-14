/**
 * Phase 4, 13:30-17:00: the end of the battle. With the Allied centre broken, Napoleon turns the right wing
 * of his army south against the Allied left, which still stands in Sokolnitz and before Telnitz. "The French
 * troops of the right wing were turning their backs upon Austerlitz to attack the remains of the left of the
 * allies; to do which, the French were now quitting the same heights, whence the allies had marched in the
 * morning, to attack them" (Stutterheim).
 *
 * - Saint-Hilaire comes down the Pratzeberg on the rear of Przhebishevsky's 3rd column while Friant, Legrand's
 *   Merle and Levasseur press Sokolnitz from the west and the north. The Russians in and beyond the village
 *   are surrounded and surrender: Przhebishevsky is taken in the valley of Sokolnitz with some 6,000 men of
 *   the 2nd and 3rd columns and all their artillery. Langeron gets away with the remnant towards the 1st column.
 * - Buxhöwden turns the 1st column back towards Augezd by the road it came. He passes the village with a few
 *   battalions; then Vandamme, who has wheeled south from the Staré Vinohrady to the heights above Augezd,
 *   rushes down on it. 4,000 men are taken in or about Augezd with their guns; fugitives go onto the frozen
 *   pond, are plied with artillery, and get away through Satschan.
 * - Dokhturov collects the rest of the 1st column on the plain between Telnitz and the pond. Kienmayer goes
 *   over the dike first with the Hessen-Homburg hussars to hold the heights beyond. The Austrian cavalry
 *   (O'Reilly, the Szekler hussars, Cossacks) covers the infantry; two French dragoon regiments come up from
 *   the Sokolnitz side and turn off to the heights by Augezd. Then ("about two o'clock", Stutterheim) Vandamme comes
 *   on to finish it: the Russians go back onto the hill between Telnitz and Mönitz, a regiment under Löwis
 *   holds the ditches of Telnitz, the Guard's light artillery comes down to the edge of the pond and fires
 *   into O'Reilly's, and the infantry files over the narrow dike between the ponds, two men abreast. At
 *   about four, as it grows dark, the generals re-form some 8,000 men beyond the dike; the Austrian cavalry
 *   forms the rear guard. The French take Telnitz and the hill and halt at the dike.
 * - North of the battlefield Bagration, having held long at Posoritz, retires on the heights of Rausnitz
 *   along the Olmütz road, covered by Uvarov's cavalry; Lannes and Murat follow to Posoritz. The Russian
 *   Guard and the 4th column go back past Krzenowitz towards Austerlitz; Liechtenstein's cavalry holds the
 *   bottom of the heights between Pratzen and Krzenowitz until night. Bernadotte advances to the heights
 *   the Guard has left and halts.
 *
 * Narrative and sequence: Stutterheim (1807). French movements and the units: Duffy (1977) and Goetz (2005).
 * Stutterheim gives "about two o'clock" for Vandamme's advance on Telnitz (Augezd has fallen by then) and "about
 * four o'clock" for the passage of the dike. Phase 3 has Vandamme fighting the Russian Guard on the Staré
 * Vinohrady until 13:30, so he comes down on Augezd at 14:18-14:28 at the soonest and advances on Telnitz at
 * 14:40: some 30-40 minutes after Stutterheim, which the 14:18 and 14:40 events say (marked 'reconstructed').
 * The Telnitz sequence (Dokhturov collecting the column, Kienmayer over the dike about 14:30, the stand-off with
 * the dragoons at 14:27) is timed to fit; the dike passage is kept at about four. Other times in between are
 * estimated. The ice: Stutterheim has many fugitives
 * perish in the pond; the guns breaking through the ice is Napoleon's bulletin story, much exaggerated (when the
 * ponds were drained Duffy has only a handful of bodies found) and is marked 'reconstructed'.
 *
 * The dike runs off the south edge of the map towards Neuhof, and no unit may stand beyond the edge. The column
 * therefore ends the day closed up on the dike in column of route, its head (Kienmayer's hussars, who went over
 * first) at the edge, then the infantry, Degenfeld's guns and the three cavalry regiments of the rear guard at the
 * north end of the dike, turned about; their notes say the retreat went on off the map. The fugitives from the
 * ice end south of Satschan, near the edge, on the way to Ottnitz.
 *
 * No melee in this phase: Sokolnitz, Augezd and Telnitz end in surrender or flight after fire (Stutterheim:
 * "a sharp fire of musketry ... of short duration"); the Austrian cavalry and the French dragoons do not meet.
 */
import { ESTIMATED, type KfIn, type Time } from '../lib/builder';
import { bearing, dist, polyLength, type Vec } from '../lib/geo';
import type { UnitState } from '../../../src/data/schema';
import { slotLayout } from '../../../src/sim/formation';
import { TrackSource } from '../../../src/sim/track';
import { MEN_PER_FIGURE } from '../lib/layout';
import { src, subPath, type Austerlitz } from './common';
import { follow, FOLLOWED } from './phase2';

const STUT = src('stut');
const SD = src('stutDuffy');
const DG = src('duffyGoetz');

type Arrive = KfIn & { facing: number; state: UnitState; pos: Vec };

/** march along `wps` to `arrive.pos` (reached at `end`); en-route legs estimated, arrival reconstructed. */
function go(w: Austerlitz, id: string, start: Time, end: Time, wps: Vec[], arrive: Arrive, srcs: string[], move: KfIn = {}): void {
  w.b.march(id, start, end, [...wps, arrive.pos], { src: srcs, ...arrive }, { src: srcs, ...move });
}

/**
 * Moves `id` from its last position along `path` at an even pace, starting at battle-minute `m0` and arriving at
 * `m1` (to the second; unlike `march`, no dwell at either end), so units on the same road keep their spacing.
 * A keyframe at each bend, a second later turned to the next leg.
 */
function drive(w: Austerlitz, id: string, m0: number, m1: number, path: Vec[], arrive: KfIn & { facing: number; state: UnitState }, srcs: string[], move: KfIn = {}): void {
  const { b } = w;
  const prev = b.last(id)!;
  const pts: Vec[] = [prev.pos as Vec, ...path];
  const common: KfIn = { state: 'marching', formation: 'column', confidence: ESTIMATED, src: srcs, ...move };
  if (b.minutes(prev.t) < m0 - 1 / 60) b.kf(id, hm(m0 - 1 / 60), { ...common, state: prev.state, formation: prev.formation, facing: prev.facing, pos: pts[0] });
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + dist(pts[i - 1]!, pts[i]!));
  const total = cum[cum.length - 1]! || 1;
  if (Math.abs(b.minutes(prev.t) - m0) > 1 / 120) b.kf(id, hm(m0), { ...common, pos: pts[0], facing: toward(pts[0]!, pts[1]!) });
  for (let i = 1; i < pts.length - 1; i++) {
    const m = m0 + ((m1 - m0) * cum[i]!) / total;
    b.kf(id, hm(m), { ...common, pos: pts[i], facing: toward(pts[i - 1]!, pts[i]!) });
    b.kf(id, hm(m + 1 / 60), { ...common, pos: pts[i], facing: toward(pts[i]!, pts[i + 1]!) });
  }
  b.kf(id, hm(m1), { ...common, ...arrive, pos: pts[pts.length - 1], src: srcs });
}

/** Battle-minute (from 07:00) as "HH:MM" (or "HH:MM:SS" for fractional minutes). */
function hm(m: number): Time {
  const s = Math.round(m * 60);
  const h = 7 + Math.floor(s / 3600);
  const mi = Math.floor((s % 3600) / 60);
  const se = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(h)}:${p(mi)}${se ? `:${p(se)}` : ''}`;
}

/** go(), with the arrival time set by the path length and a speed in metres per minute (whole minutes). */
function goAt(w: Austerlitz, id: string, start: Time, speed: number, wps: Vec[], arrive: Arrive, srcs: string[], move: KfIn = {}): number {
  const from = w.b.last(id, start)!.pos as Vec;
  const len = polyLength([from, ...wps, arrive.pos]);
  const m0 = w.b.minutes(start);
  const m1 = m0 + Math.max(3, Math.ceil(len / speed));
  go(w, id, start, hm(m1), wps, arrive, srcs, move);
  return m1;
}

/** Facing that points from a towards b. */
const toward = (a: Vec, b: Vec): number => Math.round(bearing(a, b));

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
const LEVASSEUR = 'fr-iv-legrand-3bde';
const L26_1 = 'fr-iv-26leg-1';
const L26_2 = 'fr-iv-26leg-2';
const L3_1 = 'fr-iv-3lig-1';
const L3_2 = 'fr-iv-3lig-2';
const TIR_PO = 'fr-iv-tir-po';
const KISTER = 'fr-iii-friant-1bde';
const LOCHET = 'fr-iii-friant-2bde';
const HEUDELET = 'fr-iii-friant-3bde';
const BOYE = 'fr-cav-beaumont-1bde';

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

const DROUET1 = 'fr-i-drouet-1bde';
const DROUET2 = 'fr-i-drouet-2bde';
const DROUET_ART = 'fr-i-drouet-art';
const RIV1 = 'fr-i-rivaud-1bde';
const RIV_ART = 'fr-i-rivaud-art';

const CAFF = ['fr-v-caffarelli-1bde', 'fr-v-caffarelli-2bde', 'fr-v-caffarelli-3bde'];
const CAFF_ART = 'fr-v-caffarelli-art';
const SUCHET2 = 'fr-v-suchet-2bde';
const SUCHET3 = 'fr-v-suchet-3bde';
const SUCHET_ART = 'fr-v-suchet-art';
const TREILHARD = 'fr-v-treilhard';
const NANS = ['fr-cav-nansouty-1bde', 'fr-cav-nansouty-2bde', 'fr-cav-nansouty-3bde'];
const NANS_ART = 'fr-cav-nansouty-art';

// Allied left
const J7_1 = 'ru-col1-7jag';
const NEWING = 'ru-col1-newing';
const YAR = 'ru-col1-yaroslavl';
const VLAD = 'ru-col1-vladimir';
const BRYANSK = 'ru-col1-bryansk';
const VYATKA = 'ru-col1-vyatka';
const MOSCOW = 'ru-col1-moscow';
const KIEV = 'ru-col1-kiev';
const C1_PION = 'ru-col1-pion';
const DENISOV = 'ru-col1-denisov';
const C1_ART = 'ru-col1-art';
const J8 = 'ru-col2-8jag';
const VYBORG = 'ru-col2-vyborg';
const PERM = 'ru-col2-perm';
const KURSK = 'ru-col2-kursk';
const RYAZAN = 'ru-col2-ryazan';
const FANAG = 'ru-col2-fanagoria';
const C2_PION = 'ru-col2-pion';
const ISAYEV = 'ru-col2-isayev';
const C2_ART = 'ru-col2-art';
const J7_3 = 'ru-col3-7jag';
const GALICIA = 'ru-col3-galicia';
const BUTYRSK = 'ru-col3-butyrsk';
const C3_PION = 'ru-col3-pion';
const NARVA = 'ru-col3-narva';
const AZOV = 'ru-col3-azov';
const PODOLSK = 'ru-col3-podolsk';
const C3_ART = 'ru-col3-art';
const KCOSS = 'ru-kien-cossacks';
const BROD = 'au-kien-brod';
const SZ1 = 'au-kien-szekler1';
const SZ2 = 'au-kien-szekler2';
const K_PION = 'au-kien-pion';
const OREILLY = 'au-kien-stutterheim';
const NOSTITZ = 'au-kien-nostitz';
const SZHUSS = 'au-kien-mliechtenstein';
const K_ART = 'au-kien-art';

// Allied centre and right
const PREOB = 'ru-guard-preob';
const SEMEN = 'ru-guard-semen';
const IZMAIL = 'ru-guard-izmail';
const G_JAG = 'ru-guard-jager';
const LEIBGREN = 'ru-guard-leibgren';
const G_PION = 'ru-guard-pion';
const CHEVAL = 'ru-guard-chevaliers';
const LGHORSE = 'ru-guard-lghorse';
const LGHUSSAR = 'ru-guard-lghussar';
const LGCOSSACK = 'ru-guard-lgcossack';
const G_ART = 'ru-guard-art';
const ADVGD = 'ru-col4-advgd';
const BERG = 'ru-col4-1bde';
const REPNIN = 'ru-col4-2bde';
const R4_ART = 'ru-col4-art';
const ROTT = 'au-col4-rottermund';
const JURC = 'au-col4-jurczik';
const A4_PION = 'au-col4-pion';
const A4_ART = 'au-col4-art';
const ADV_DRAG = 'au-col4-advgd-drag';
const CARAMELLI = 'au-col5-caramelli';
const WEBER = 'au-col5-weber';
const A5_ART = 'au-col5-art';
const R5_ART = 'ru-col5-art';
const GLADKOV = 'ru-col5-gladkov';
const UVAROV = 'ru-col5-uvarov';
const DOLG = 'ru-bag-dolgorukov';
const KAM2 = 'ru-bag-kamensky';
const ENGEL = 'ru-bag-engelhardt';
const WITTG = 'ru-bag-wittgenstein';
const VOROP = 'ru-bag-voropaitzky';
const CHAPLITZ = 'ru-bag-chaplitz';
const BAG_FART = 'ru-bag-foot-art';
const BAG_HART = 'ru-bag-horse-art';
const BAG_AHBTY = 'au-bag-hbty';

// ---------------------------------------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------------------------------------

/**
 * The way of the 1st column off the plain and over the dike between the Satschan and Mönitz ponds (the dam scarp
 * of features.ts, at the west edge of the Satschan pond bed), as far as the south edge of the map, beyond which it
 * goes on towards Neuhof. It runs west along the north shore of the pond (the units step onto it from where they
 * were collected), through the gap between Telnitz and the pond, over the hill between Telnitz and Mönitz to the
 * dike.
 */
const DIKE_ROUTE: Vec[] = [
  [4500, 12540], [3400, 12500], [2600, 12465], [2200, 12480], [1950, 12700], [1800, 13000], [1850, 13400], [2110, 13650],
  [2150, 13900], [2150, 14250], [2154, 14500],
];
/** Arc length of DIKE_ROUTE at the dike's north end (2110, 13650). */
const DIKE_S = polyLength(DIKE_ROUTE.slice(0, 8));
/** Arc length at which DIKE_ROUTE reaches the south edge of the map (y = 14500). */
const EDGE_S = polyLength(DIKE_ROUTE);
/** Clear road between two units closed up on the dike, metres. */
const CLOSE_GAP = 10;

/**
 * Half the length along the road of `id` closed up on it: a column's depth, or a battery's gun line (laid along
 * the road, see TrackBuilder.march), from the renderer's own slot layout at the unit's present strength.
 */
function halfLength(w: Austerlitz, id: string): number {
  const node = w.b.node(id);
  const n = Math.max(1, Math.round(w.b.last(id)!.men / MEN_PER_FIGURE));
  const arty = node.arm === 'artillery';
  const slots = slotLayout(node.arm, arty ? 'battery' : 'column', n, node.guns);
  return Math.max(...slots.map((s) => Math.abs(arty ? s[0] : s[1]))) + (arty ? 10 : 3);
}

/** Radius of the circle `id` sweeps turning about in column (half its diagonal), plus a margin. */
function turnRadius(w: Austerlitz, id: string): number {
  const node = w.b.node(id);
  const slots = slotLayout(node.arm, 'column', Math.max(1, Math.round(w.b.last(id)!.men / MEN_PER_FIGURE)), node.guns);
  return Math.max(...slots.map((s) => Math.hypot(s[0], s[1]))) + 3;
}
/** Arc length on the hill where the rear guard joins the route. */
const HILL_S = polyLength(DIKE_ROUTE.slice(0, 6));

/** Arc length of the point of `path` nearest to `p`. */
function project(path: Vec[], p: Vec): number {
  let best = Infinity;
  let at = 0;
  let s0 = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const c = path[i]!;
    const l = dist(a, c);
    const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * (c[0] - a[0]) + (p[1] - a[1]) * (c[1] - a[1])) / (l * l)));
    const q: Vec = [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u];
    const d = dist(p, q);
    if (d < best) {
      best = d;
      at = s0 + u * l;
    }
    s0 += l;
  }
  return at;
}

/** The fugitives' way from Augezd over the frozen marsh and the head of the Satschan pond, past Satschan, and south towards Ottnitz. */
const ICE_ROUTE: Vec[] = [[5450, 12150], [5050, 12650], [4400, 13000], [3800, 13150], [3150, 13250], [2850, 13500], [2900, 14150]];

// ---------------------------------------------------------------------------------------------------------
// Napoleon turns the right wing south
// ---------------------------------------------------------------------------------------------------------

function wheelSouth(w: Austerlitz): void {
  const { b } = w;
  // Vandamme's division (Candras, Ferey's 28e and II/4e, the guns) from the Staré Vinohrady to the heights
  // above Augezd; Schiner's 24e Léger and the I/4e, broken by the Russian Guard, rally on the heights
  const vNote = "Napoleon turns Vandamme's division south from the Staré Vinohrady towards the heights above Augezd, on the line of retreat of the Allied left";
  const vRoad: Vec[] = [[6950, 8400], [6600, 9200], [6150, 10100]];
  go(w, CANDRAS, '13:31', '14:17', [...vRoad, [5850, 10800]], { pos: [5550, 11000], facing: 215, state: 'holding', formation: 'line', note: vNote }, DG, { formation: 'column' });
  go(w, L28, '13:32', '14:20', [[7150, 8400], [6950, 9350], [6500, 10200]], { pos: [5900, 11000], facing: 215, state: 'holding', formation: 'column' }, DG);
  go(w, L4_2, '13:33', '14:21', [[7000, 8450], [6850, 9400], [6550, 10400]], { pos: [6250, 11100], facing: 225, state: 'holding', formation: 'column' }, DG);
  go(w, V_ART, '13:32', '14:18', [[6800, 8350], [6600, 9400], [6150, 10200]], { pos: [5850, 10650], facing: 215, state: 'engaged', confidence: ESTIMATED }, DG);
  b.kf(SCHINER, '14:00', { state: 'holding', morale: 50, src: DG });
  b.kf(L4_1, '14:00', { state: 'holding', morale: 40, src: DG, note: 'The I/4e, which has lost its eagle, rallies and stays on the heights (estimated)' });

  // the Guard and Oudinot's grenadiers come up behind Saint-Hilaire and Vandamme; Napoleon with the Guard
  // cavalry comes down from the Pratzeberg
  const gNote = "The reserve, twenty battalions of grenadiers, reaches the heights in rear of the divisions of Saint-Hilaire and Vandamme; the Emperor, with the cavalry of the Guard, comes down from the chapel of St Anthony (note by a French officer in Stutterheim)";
  go(w, GREN[0]!, '14:10', '15:00', [[6170, 7750], [6170, 8300], [6150, 9100]], { pos: [6150, 9700], facing: 210, state: 'holding', formation: 'column', note: gNote }, SD);
  go(w, GREN[1]!, '14:12', '15:00', [[5900, 8250], [5850, 9150]], { pos: [5850, 9650], facing: 210, state: 'holding', formation: 'column' }, SD);
  go(w, GREN[2]!, '14:14', '15:00', [[5700, 8250], [5550, 9150]], { pos: [5550, 9600], facing: 210, state: 'holding', formation: 'column' }, SD);
  go(w, HULIN, '14:20', '15:10', [[6500, 7700], [6600, 8700]], { pos: [6500, 9200], facing: 200, state: 'holding', formation: 'column', confidence: ESTIMATED }, SD);
  go(w, SOULES, '14:22', '15:10', [[6250, 8250]], { pos: [6150, 9150], facing: 200, state: 'holding', formation: 'column', confidence: ESTIMATED }, SD);
  go(w, LECCHI, '14:24', '15:10', [[6700, 7800], [6800, 8800]], { pos: [6800, 9300], facing: 200, state: 'holding', formation: 'column', confidence: ESTIMATED }, SD);
  const lane: Vec[] = [[7300, 7400], [7400, 8400], [7200, 9400], [6900, 9950]];
  const gcav: [string, string, Vec, KfIn][] = [
    [ORDENER, '14:30', [6650, 10250], { morale: 75 }], [CHASS, '14:34', [6300, 10250], {}], [MAMS, '14:38', [6450, 10400], {}], [GEND, '14:42', [6900, 10150], { confidence: ESTIMATED }],
  ];
  // the Mamelukes bear off west at the end of the lane, clear of the horse grenadiers halted on their left
  const bear: Record<string, Vec[]> = { [MAMS]: [[6550, 10100]] };
  for (const [id, t, p, k] of gcav) goAt(w, id, t, 95, [...lane, ...(bear[id] ?? [])], { pos: p, facing: 210, state: 'holding', formation: 'column', ...k }, SD);
  // the IV Corps reserve artillery to the heights north of Augezd, against the fugitives on the ice
  go(w, IV_ART, '14:05', '15:02', [[5150, 8600], [5100, 9600], [4950, 10350]], { pos: [4950, 10650], facing: 205, state: 'engaged', confidence: ESTIMATED }, DG);
  // the Guard's light artillery down to the edge of the pond (Stutterheim), behind Vandamme
  go(w, FG_ART, '14:20', '15:15', [[5300, 7600], [5250, 8400], [5300, 9800]], { pos: [5350, 10450], facing: 215, state: 'holding', confidence: ESTIMATED }, DG);
  go(w, FG_ART, '15:20', '15:58', [[4900, 10450], [4300, 10700], [3800, 11500], [3000, 11950]], { pos: [3150, 12420], facing: 225, state: 'engaged', note: 'The light artillery of the Guard is brought down to the edge of the pond to drive the Austrian cavalry from the hill, and fires into the flank of the O\'Reilly light horse' }, STUT);
  b.kf(FG_ART, '16:20', { facing: 215, src: STUT, note: 'The guns keep firing on the dike until the column is out of reach' });
  b.kf(FG_ART, '16:50', { state: 'holding', src: STUT });

  // Morand's 10e Léger stays on the plateau, the Guard comes up past it
  for (const id of [L10_1, L10_2]) b.hold(id, '14:30', { src: DG });
}

// ---------------------------------------------------------------------------------------------------------
// Sokolnitz: the 2nd and 3rd columns surrounded
// ---------------------------------------------------------------------------------------------------------

function sokolnitz(w: Austerlitz): void {
  const { b } = w;
  // 13:50-14:30 Saint-Hilaire comes down off the Pratzeberg on the rear of the 3rd column
  const shNote = "Saint-Hilaire comes down from the Pratzeberg on the rear of Przhebishevsky's column, which is still facing the Goldbach";
  go(w, L36_1, '13:50', '14:30', [[5000, 9250]], { pos: [3950, 9600], facing: 250, state: 'holding', formation: 'line' }, DG, { formation: 'column' });
  go(w, L14, '13:50', '14:32', [[5200, 9350], [4600, 9650]], { pos: [4050, 9900], facing: 250, state: 'holding', formation: 'line', note: shNote }, DG, { formation: 'column' });
  go(w, L36_2, '13:52', '14:34', [[5450, 9450], [4800, 9900]], { pos: [4150, 10200], facing: 245, state: 'holding', formation: 'line' }, DG, { formation: 'column' });
  go(w, VARE, '13:54', '14:38', [[5800, 9650], [5000, 10200]], { pos: [4350, 10500], facing: 245, state: 'holding', formation: 'column', note: "Varé's brigade on the right, towards the road from Sokolnitz to Augezd" }, DG);
  go(w, SH_ART, '13:58', '14:36', [[5000, 9200]], { pos: [4250, 9350], facing: 245, state: 'engaged', confidence: ESTIMATED }, DG);
  // the 3rd column turns about to face them; Langeron's remnant gets away to the south
  for (const id of [GALICIA, BUTYRSK, AZOV, PODOLSK, C3_PION]) {
    b.kf(id, '14:25', { facing: 70, state: 'holding', src: DG });
    b.kf(id, '14:34', { state: 'engaged', src: DG, note: id === GALICIA ? 'The 3rd column finds the French on the heights behind it' : undefined });
  }
  b.kf(NARVA, '14:34', { state: 'engaged', src: DG });
  for (const id of [L36_1, L14, L36_2]) b.kf(id, '14:40', { state: 'engaged', src: DG });
  b.kf(VARE, '14:42', { state: 'engaged', src: DG });

  // 14:40 from the west and north: Friant and Merle against the village, Levasseur against the castle
  b.kf(LOCHET, '14:40', { state: 'engaged', src: DG });
  b.kf(KISTER, '14:40', { state: 'engaged', src: DG });
  b.kf(L26_1, '14:40', { state: 'engaged', src: DG });
  b.kf(L26_2, '14:40', { state: 'engaged', src: DG });
  go(w, LEVASSEUR, '14:36', '14:46', [], { pos: [2560, 10100], facing: 150, state: 'engaged', formation: 'column', note: "Levasseur's brigade attacks the castle from the pheasantry" }, DG);
  b.kf(J8, '14:40', { state: 'engaged', src: DG });
  b.kf(VYBORG, '14:40', { state: 'engaged', src: DG });

  // 15:00-15:10 the French close in; the Russians are pressed back into the valley
  go(w, L36_1, '15:00', '15:08', [], { pos: [3700, 9700], facing: 250, state: 'engaged', formation: 'line', men: 560 }, DG);
  go(w, L14, '15:00', '15:08', [], { pos: [3800, 9990], facing: 250, state: 'engaged', formation: 'line', men: 1200 }, DG);
  go(w, L36_2, '15:00', '15:08', [], { pos: [3880, 10280], facing: 245, state: 'engaged', formation: 'line', men: 570 }, DG);
  go(w, VARE, '15:00', '15:10', [], { pos: [3800, 10650], facing: 250, state: 'engaged', formation: 'column', men: 2950 }, DG);
  go(w, LOCHET, '15:00', '15:08', [], { pos: [2110, 10880], facing: 90, state: 'engaged', formation: 'line', men: 1000 }, DG);
  go(w, L26_2, '15:00', '15:08', [], { pos: [2330, 10560], facing: 110, state: 'engaged', formation: 'line', men: 680 }, DG);
  go(w, KISTER, '15:00', '15:08', [[2100, 10650]], { pos: [2150, 10700], facing: 95, state: 'engaged', formation: 'column', men: 900 }, DG);
  const into: [string, Vec][] = [[GALICIA, [3260, 9800]], [BUTYRSK, [3300, 9950]], [AZOV, [3340, 10110]], [PODOLSK, [3370, 10250]], [C3_PION, [3410, 10390]]];
  for (const [id, p] of into) {
    go(w, id, '15:02', '15:10', [], { pos: p, facing: 70, state: 'wavering', morale: 25, men: Math.round(b.last(id)!.men * 0.92) }, DG, { state: 'wavering' });
  }

  // 15:15 surrounded, they surrender: Przhebishevsky and 6,000 men of the 2nd and 3rd columns
  const sNote = "Seeing themselves surrounded, the Russians in and beyond Sokolnitz surrender. Lieutenant-General Przhebishevsky is taken in the valley of Sokolnitz with 6,000 men of the 2nd and 3rd columns, which lose the whole of their artillery";
  for (const id of [GALICIA, BUTYRSK, AZOV, PODOLSK, C3_PION, NARVA, J7_3, J8, VYBORG]) {
    b.kf(id, '15:15', { state: 'surrendered', morale: 0, src: STUT, note: id === GALICIA ? sNote : undefined });
  }
  for (const id of [L36_1, L14, L36_2, VARE, LOCHET, L26_2, KISTER, LEVASSEUR, L26_1]) b.kf(id, '15:16', { state: 'holding', src: DG });
  for (const id of [SH_ART, 'fr-iii-friant-art', 'fr-iv-legrand-art']) b.kf(id, '15:16', { state: 'holding', src: DG });
}

// ---------------------------------------------------------------------------------------------------------
// Augezd: Buxhöwden turns back, Vandamme falls on the village
// ---------------------------------------------------------------------------------------------------------

function augezd(w: Austerlitz): void {
  const { b } = w;
  // Kamensky's brigade goes down to Augezd from the slope of the Pratzeberg
  const kNote = "Kamensky's brigade goes down to Augezd (estimated); the relics of Langeron's column fall back on Augezd and the 1st column";
  go(w, RYAZAN, '13:35', '14:05', [[5850, 10500], [5800, 11100]], { pos: [5600, 11700], facing: 20, state: 'holding', formation: 'column', morale: 35, note: kNote }, STUT, { state: 'wavering', confidence: ESTIMATED });
  go(w, FANAG, '13:37', '14:08', [[6050, 10600], [5850, 11500]], { pos: [5750, 11950], facing: 20, state: 'holding', formation: 'column', morale: 35 }, STUT, { state: 'wavering', confidence: ESTIMATED });
  // the guns of the 2nd and 3rd columns, stuck on the slope, are abandoned to the French
  const gunsNote = 'The 2nd and 3rd columns lose the whole of their artillery (Stutterheim); these guns are left on the slope and taken as the French come down (estimated)';
  b.kf(C2_ART, '14:20', { state: 'surrendered', morale: 0, confidence: ESTIMATED, src: STUT, note: gunsNote });
  b.kf(C3_ART, '14:20', { state: 'surrendered', morale: 0, confidence: ESTIMATED, src: STUT });

  // 13:40 Buxhöwden turns the 1st column back towards Augezd "by the same route he had advanced"
  const bNote = "Informed too late of the attack on the centre, Buxhöwden turns the 1st column back towards Augezd by the road it came, to move to its support";
  const east: Vec[] = [[5000, 11380], [5500, 11250], [6500, 11380], [7800, 11200], [9000, 10600]];
  goAt(w, DENISOV, '13:40', 95, east, { pos: [10350, 9900], facing: 250, state: 'holding', formation: 'column', note: 'With a few battalions Buxhöwden gets through Augezd and rejoins the army near Austerlitz' }, STUT);
  goAt(w, C1_PION, '13:41', 68, east, { pos: [10050, 10050], facing: 250, state: 'holding', formation: 'column' }, STUT);
  goAt(w, KIEV, '13:43', 68, east, { pos: [9750, 10200], facing: 250, state: 'holding', formation: 'column', men: 1080, note: bNote }, STUT);
  go(w, MOSCOW, '13:50', '14:10', [[5000, 11380]], { pos: [5300, 11530], facing: 30, state: 'holding', formation: 'column' }, STUT);
  go(w, VYATKA, '13:55', '14:10', [], { pos: [4900, 11440], facing: 30, state: 'holding', formation: 'column' }, STUT);
  b.kf(C1_ART, '14:20', { state: 'surrendered', morale: 0, men: 800, confidence: ESTIMATED, src: STUT, note: 'The 1st column loses its artillery about Augezd (Stutterheim); the guns halted above the village are taken as Vandamme comes down' });

  // 14:18-14:25 "the French rushed like a torrent down upon the village"
  const tNote = 'As soon as the column arrives in Augezd the French rush like a torrent down on the village; a sharp fire of musketry, of short duration';
  for (const id of [MOSCOW, VYATKA, RYAZAN, FANAG]) b.kf(id, '14:18', { state: 'engaged', src: STUT });
  go(w, CANDRAS, '14:18', '14:25', [], { pos: [5320, 11330], facing: 215, state: 'engaged', formation: 'line', men: 2780, note: tNote }, STUT);
  go(w, L28, '14:20', '14:27', [], { pos: [5700, 11420], facing: 200, state: 'engaged', formation: 'column', men: 1520 }, STUT);
  go(w, L4_2, '14:21', '14:28', [], { pos: [6150, 11700], facing: 250, state: 'engaged', formation: 'column', men: 790 }, STUT);
  b.kf(V_ART, '14:21', { facing: 225, src: DG });
  b.kf(IV_ART, '15:04', { state: 'engaged', src: DG, note: 'The French guns ply the fugitives on the pond' });

  // 14:28 the village is taken: 4,000 prisoners
  const pNote = 'Some confusion takes place and 4,000 men are taken prisoners in or about Augezd, with their artillery';
  b.kf(VYATKA, '14:28', { state: 'surrendered', morale: 0, men: 1850, src: STUT, note: pNote });
  b.kf(RYAZAN, '14:28', { state: 'surrendered', morale: 0, men: 1200, src: STUT });
  b.kf(MOSCOW, '14:30', { state: 'routed', men: 900, morale: 10, src: STUT });
  b.kf(FANAG, '14:21', { state: 'routed', men: 950, morale: 10, src: STUT });
  // the fugitives over the ice and through Satschan
  const iNote = 'Many of the fugitives take to the pond, which is frozen over, but not enough to prevent many from perishing in it; the French guns ply them as they go, and they pass through Satschan';
  // they stop to collect south of Satschan by the edge of the map; their flight goes on beyond it, by Ottnitz
  const offNote = 'What is left collects south of Satschan; the flight goes on off the map, towards Ottnitz and the rest of the column beyond the dike (position estimated)';
  go(w, FANAG, '14:21', '15:05', ICE_ROUTE, { pos: [2950, 14420], facing: 330, state: 'rallying', men: 820, morale: 20, note: iNote }, STUT, { state: 'routed' });
  b.kf(FANAG, '15:12', { state: 'rallying', confidence: ESTIMATED, src: STUT, note: offNote });
  go(w, MOSCOW, '14:30', '15:20', [[5500, 11900], ...ICE_ROUTE.slice(1)], { pos: [3500, 14430], facing: 330, state: 'rallying', men: 780, morale: 20 }, STUT, { state: 'routed' });
  b.kf(MOSCOW, '15:27', { state: 'rallying', confidence: ESTIMATED, src: STUT, note: offNote });

  // 14:34 the village held; the French re-form for the advance on Telnitz
  for (const id of [CANDRAS, L28, L4_2]) b.kf(id, '14:34', { state: 'holding', src: DG });
  b.kf(V_ART, '14:34', { facing: 215, src: DG });
  b.kf(V_ART, '15:40', { state: 'holding', src: DG });
  b.kf(IV_ART, '15:40', { state: 'holding', src: DG });
}

// ---------------------------------------------------------------------------------------------------------
// Telnitz: Dokhturov's retreat over the dike
// ---------------------------------------------------------------------------------------------------------

/**
 * The retreat over the dike as a column of route: the units collected on the plain stand in one row north of
 * DIKE_ROUTE; each steps onto it as its place in the column comes by (front first, SPACING apart at SPEED), the
 * column halts with its head at the dike while the cavalry holds the hill, then files over at the same speed,
 * so the spacing holds over the dike and beyond the map edge.
 */
const SPEED = 70;
const SPACING = 120;

function telnitz(w: Austerlitz): void {
  const { b } = w;

  // 13:40-14:11 the Austrian cavalry comes back past the north of Telnitz onto the plain to cover the flank
  const cNote = "To protect the flank of the Russian infantry the Szekler hussars and O'Reilly's light horse, with two Cossack regiments, advance onto the plain between the foot of the heights and Telnitz and Sokolnitz";
  const north: Vec[] = [[2000, 11750], [2400, 11600], [2750, 11450]];
  go(w, OREILLY, '13:40', '14:05', north, { pos: [3500, 11300], facing: 15, state: 'holding', formation: 'line', note: cNote }, STUT, { formation: 'column' });
  go(w, SZHUSS, '13:43', '14:11', [[1750, 11950], ...north, [3300, 11480]], { pos: [3950, 11430], facing: 20, state: 'holding', formation: 'line' }, STUT, { formation: 'column' });
  go(w, KCOSS, '13:45', '14:05', [], { pos: [4250, 11700], facing: 30, state: 'holding', formation: 'line' }, STUT);
  // Degenfeld's horse battery goes to the hill behind Telnitz first
  go(w, K_ART, '14:05', '14:31', [[2400, 11650], [2000, 11750], [1750, 12050], [1700, 12350]], { pos: [1580, 12950], facing: 45, state: 'holding', confidence: ESTIMATED }, STUT);

  // 14:05-14:35 Dokhturov collects the rest of the 1st column on the plain between Telnitz and the pond, in
  // one row: Urusov's regiments, the Grenzer, the 7th Jäger, Langeron's remnant
  const dNote = "The centre and rear of the 1st column fall back under Dokhturov on the plain between Telnitz and the pond; collected, but not in good order";
  const ROW_Y = 12330;
  const rowX = (k: number): number => 2650 + 150 * k;
  const rowOrder = [SZ2, PERM, YAR, KURSK, VLAD, BRYANSK, C2_PION, SZ1, J7_1, K_PION, BROD, ISAYEV];
  const spot = (id: string): Vec => [rowX(rowOrder.indexOf(id)), ROW_Y];
  const inRow: KfIn = { facing: 45, state: 'holding', formation: 'column', morale: 40 };
  b.kf(J7_1, '14:05', { state: 'holding', morale: 40, src: STUT });
  go(w, SZ1, '14:05', '14:11', [], { pos: spot(SZ1), ...inRow } as Arrive, STUT);
  go(w, K_PION, '14:05', '14:11', [], { pos: spot(K_PION), ...inRow } as Arrive, STUT);
  go(w, J7_1, '14:13', '14:21', [], { pos: spot(J7_1), ...inRow } as Arrive, STUT);
  go(w, BROD, '14:13', '14:21', [], { pos: spot(BROD), ...inRow } as Arrive, STUT);
  go(w, YAR, '14:25', '14:33', [], { pos: spot(YAR), ...inRow, note: dNote } as Arrive, STUT, { formation: 'column' });
  go(w, VLAD, '14:25', '14:33', [], { pos: spot(VLAD), ...inRow } as Arrive, STUT, { formation: 'column' });
  go(w, BRYANSK, '14:25', '14:33', [], { pos: spot(BRYANSK), ...inRow } as Arrive, STUT, { formation: 'column' });
  // Langeron's remnant (Perm, Kursk) and the 2nd column's Cossacks and pioneers come back from Sokolnitz
  const lNote = "Langeron gets away from Sokolnitz with the relics of the 2nd column; what still holds together falls back on the 1st column";
  go(w, PERM, '13:57', '14:23', [[2950, 11350], [2640, 11700], [2640, 12150]], { pos: spot(PERM), ...inRow, state: 'rallying', men: 1300, morale: 25, note: lNote } as Arrive, STUT, { state: 'routed' });
  go(w, KURSK, '14:01', '14:25', [[3150, 11300], [2975, 11650], [2975, 12150]], { pos: spot(KURSK), ...inRow, state: 'rallying', men: 1200, morale: 25 } as Arrive, STUT, { state: 'routed' });
  go(w, C2_PION, '14:01', '14:29', [[4150, 11200], [3480, 11650]], { pos: spot(C2_PION), ...inRow } as Arrive, STUT);
  go(w, ISAYEV, '13:55', '14:19', [[4550, 11500], [4450, 12050]], { pos: spot(ISAYEV), ...inRow } as Arrive, STUT);
  // Löwis's New Ingermanland lines the ditches on the north-east side of Telnitz; the Grenzer leave the village
  const ingNote = 'To give the rest of the column time to file off, a regiment of Russian infantry under Major-General Löwis is posted behind the ditches of Telnitz, where it is attacked but defends itself with resolution';
  go(w, NEWING, '14:11', '14:29', [[2900, 11750]], { pos: [2400, 11900], facing: 45, state: 'holding', formation: 'line', morale: 45 }, STUT, { formation: 'column' });
  b.kf(NEWING, '14:40', { state: 'engaged', src: STUT, note: ingNote });
  go(w, SZ2, '14:27', '14:35', [[2290, 12140], [2460, 12110], [2600, 12050], [2700, 12200]], { pos: spot(SZ2), ...inRow } as Arrive, STUT, { formation: 'column' });

  // 13:55-14:45 Kienmayer goes over the dike (about 14:30) with the Hessen-Homburg hussars to hold the heights beyond
  const nNote = 'Kienmayer, with the Hessen-Homburg hussars, is sent over the dike in advance to secure the retreat, and posts himself on the heights between Satschan and Ottnitz';
  // the heights lie beyond the south edge of the map: the hussars are shown leaving it, standing on the edge at the
  // far end of the dike, at the head of the column that closes up behind them
  const nSlot = EDGE_S;
  const nWay = subPath(DIKE_ROUTE, project(DIKE_ROUTE, [3900, 12560]), nSlot);
  goAt(w, NOSTITZ, '13:55', 110, [[4000, 12150], [3900, 12560], ...nWay.slice(1, -1)], { pos: nWay[nWay.length - 1]!, facing: toward(nWay[nWay.length - 2]!, nWay[nWay.length - 1]!), state: 'holding', formation: 'column', note: `${nNote}. The heights are beyond the south edge of the map: the regiment is shown at the far end of the dike, keeping it open, and goes on off the map` }, STUT, { formation: 'column' });

  // 14:21-14:31 the Austrian cavalry advances against two French dragoon regiments coming from Sokolnitz,
  // which turn off by their left onto the height by Augezd (see dragoons)
  const aNote = "The Szekler hussars and O'Reilly's light horse advance to the attack of two French dragoon regiments coming from Sokolnitz; seeing the Russian infantry supported, the dragoons go off by their left";
  go(w, OREILLY, '14:21', '14:27', [], { pos: [3650, 11150], facing: 25, state: 'engaged', formation: 'line', note: aNote }, STUT);
  go(w, SZHUSS, '14:21', '14:27', [], { pos: [4100, 11230], facing: 25, state: 'engaged', formation: 'line' }, STUT);

  // 14:31-15:05 the cavalry goes back to cover the hill behind Telnitz
  const cover: [string, Vec, string][] = [[OREILLY, [1700, 12600], '14:31'], [SZHUSS, [1380, 12700], '14:34'], [KCOSS, [1150, 12900], '14:37']];
  for (const [id, p, t] of cover) {
    const end: Vec[] = id === KCOSS ? [[1500, 12300], [1250, 12500]] : [[1700, 12350]];
    goAt(w, id, t, 110, [[3000, 11400], [2400, 11600], [2000, 11750], [1750, 12050], ...end], { pos: p, facing: 45, state: 'holding', formation: 'line' }, STUT, { formation: 'column' });
  }
  b.kf(K_ART, '14:50', { state: 'engaged', src: STUT, note: 'Colonel Degenfeld posts his light artillery so well that it damps the fire of the French guns' });

  // 14:15-16:10 the column of route: onto the road, halt with the head at the dike (about 15:10), then over it from 15:46
  const hillNote = "Vandamme advances to complete the defeat (about two o'clock by Stutterheim, 14:40 here): the Russian infantry retires onto the hill between Telnitz and Mönitz, whose right is on the pond, still under the protection of the Austrian cavalry";
  const queue = [...rowOrder, NEWING];
  const enter0 = b.minutes('14:15'); // when the head of the column would pass the east end of the road
  const gap = SPACING / SPEED;
  const halt = Math.ceil(enter0 + DIKE_S / SPEED);
  // the column waits on the hill, under the cavalry and Degenfeld's guns, while it files over the dike two men
  // abreast; the passage is shown as one move ending "about four o'clock, as it grows dark" (Stutterheim)
  const goM = b.minutes('15:46');
  const tailS = DIKE_S - (queue.length - 1) * SPACING;
  // over the dike the column closes up behind Kienmayer's hussars at the map edge: each unit stops CLOSE_GAP short
  // of the one ahead (its length from the renderer's layout), so the head stops first and the rest close up on it
  let ahead = { s: nSlot, half: halfLength(w, NOSTITZ) };
  const offNote = 'The column is shown closed up on the dike at nightfall; it goes on over it, off the map, to re-form beyond it in front of Neuhof';
  queue.forEach((id, i) => {
    const from = b.last(id)!.pos as Vec;
    const lead: Vec[] = id === NEWING ? [[2780, 12050], [2780, 12250]] : [];
    const se = project(DIKE_ROUTE, lead.length ? lead[lead.length - 1]! : from);
    const slot = DIKE_S - i * SPACING;
    // Löwis's regiment comes down from the ditches of Telnitz square to the road: it waits until the Cossacks ahead
    // of it are well past, then takes its place at a quicker pace
    const late = id === NEWING ? 1.5 : 0;
    const onRoad = Math.round((enter0 + i * gap + late + se / SPEED) * 60) / 60;
    const entry = subPath(DIKE_ROUTE, se, se + 1)[0]!;
    const approach = polyLength([from, ...lead, entry]);
    const leave = Math.max(b.minutes(b.last(id)!.t), Math.min(Math.floor(onRoad) - 3, Math.floor(onRoad - approach / SPEED)));
    const toSlot = subPath(DIKE_ROUTE, se, slot);
    const facing = toward(toSlot[toSlot.length - 2]!, toSlot[toSlot.length - 1]!);
    const k: KfIn = id === NEWING ? { men: 1300, morale: 30 } : {};
    // to the road at the moment its place in the column comes by, then along it at the column's pace
    drive(w, id, leave, onRoad, [...lead, entry], { facing: toward(entry, toSlot[1]!), state: 'marching' }, STUT);
    drive(w, id, onRoad, halt, toSlot.slice(1), { pos: toSlot[toSlot.length - 1]!, facing, state: 'holding', formation: 'column', note: i === 0 ? hillNote : undefined, ...k }, STUT, { state: 'marching', formation: 'column' });
    const half = halfLength(w, id);
    const stop = ahead.s - ahead.half - CLOSE_GAP - half;
    ahead = { s: stop, half };
    const over = subPath(DIKE_ROUTE, slot, stop);
    const note = i === 0 ? `Over the dike between the ponds, on which no more than two men can march abreast. ${offNote}` : offNote;
    drive(w, id, goM, goM + (stop - slot) / SPEED, over.slice(1), { facing: toward(over[over.length - 2]!, over[over.length - 1]!), state: 'holding', formation: 'column', morale: 35, confidence: ESTIMATED, note }, STUT, { state: 'marching', formation: 'column' });
  });
  b.kf(OREILLY, '15:50', { state: 'engaged', men: 760, morale: 50, src: STUT, note: "The French guns open on the flank of O'Reilly's light horse and destroy a great part of it; nothing prevents this brave regiment from covering the retreat" });
  b.kf(SZHUSS, '15:50', { state: 'engaged', men: 690, src: STUT, note: 'The colonel of the Szekler hussars is desperately wounded in the head by a grape-shot' });

  // 16:00-16:45 the guns and the cavalry go last, four minutes behind one another once the infantry has passed
  // the hill: Degenfeld's guns close up on the infantry; the three cavalry regiments halt at the north end of the
  // dike, turned about, as the rear guard
  const tailHill = goM + (HILL_S - tailS) / SPEED;
  const rear = [K_ART, KCOSS, SZHUSS, OREILLY];
  // the cavalry turns about where it halts: it keeps clear of the regiment ahead by the circles both sweep
  let turnAhead = 0;
  rear.forEach((id, i) => {
    const half = halfLength(w, id);
    const turn = id === K_ART ? 0 : turnRadius(w, id);
    const stop = ahead.s - Math.max(ahead.half + CLOSE_GAP + half, turnAhead + turn + CLOSE_GAP, ahead.half + CLOSE_GAP + turn);
    ahead = { s: stop, half };
    turnAhead = turn;
    const from = b.last(id)!.pos as Vec;
    const join = HILL_S + 60;
    const onRoad = Math.round((tailHill + 6 + 4 * i) * 60) / 60;
    const entry = subPath(DIKE_ROUTE, join, join + 1)[0]!;
    const leave = Math.max(b.minutes(b.last(id)!.t) + 1, Math.min(Math.floor(onRoad) - 3, Math.floor(onRoad - dist(from, entry) / SPEED)));
    const arty = id === K_ART;
    const mv: KfIn = { formation: arty ? 'battery' : 'column' };
    const j = subPath(DIKE_ROUTE, join, stop);
    const fwd = toward(j[j.length - 2]!, j[j.length - 1]!);
    drive(w, id, leave, onRoad, [entry], { facing: toward(entry, j[1]!), state: 'marching', ...mv }, STUT, mv);
    const arr = onRoad + (stop - join) / SPEED;
    const rearNote = 'Last of the column at nightfall; it follows the infantry over the dike, off the map';
    drive(w, id, onRoad, arr, j.slice(1), { facing: arty ? (fwd + 90) % 360 : fwd, state: arty ? 'holding' : 'marching', confidence: ESTIMATED, note: arty ? offNote : undefined, ...mv }, STUT, mv);
    if (!arty) {
      b.kfAt(id, Math.ceil(arr) + 2, { facing: (fwd + 180) % 360, state: 'holding', formation: 'column', confidence: ESTIMATED, src: STUT, note: id === OREILLY ? `The famous dike is reached at last; the Austrian cavalry forms the rear guard and is not pursued by the French, who halt at the dike. O'Reilly's regiment brings off its guns. ${rearNote}` : rearNote });
    }
  });
}

// the two French dragoon regiments: shown as Boyé's brigade of Beaumont's division (identification estimated)
function dragoons(w: Austerlitz): void {
  goAt(w, BOYE, '13:31', 190, [[3850, 3900], [4100, 4400], [4300, 6000], [4400, 7600], [4500, 8800], [4450, 9900]], { pos: [4500, 10950], facing: 215, state: 'holding', formation: 'column', confidence: ESTIMATED, note: "Two French dragoon regiments come up from the Sokolnitz side (Stutterheim); shown as Boyé's brigade of Beaumont's division, sent south with Vandamme (estimated)" }, STUT, { formation: 'column' });
  go(w, BOYE, '14:21', '14:25', [], { pos: [4380, 11080], facing: 215, state: 'holding', formation: 'line' }, STUT);
  go(w, BOYE, '14:31', '14:41', [[4500, 10900]], { pos: [4620, 10960], facing: 240, state: 'holding', formation: 'line', note: 'Seeing the Russian infantry supported, the dragoons go off by their left to the height near Augezd and post themselves at the head of Vandamme\'s division' }, STUT);
}

// 14:40-16:40 Vandamme from Augezd along the north shore to the plain and the hill; Legrand retakes Telnitz
function frenchFollow(w: Austerlitz): void {
  const { b } = w;
  go(w, CANDRAS, '14:40', '15:20', [[4500, 11280], [4000, 11700]], { pos: [3600, 12100], facing: 250, state: 'engaged', formation: 'line', note: 'Vandamme comes on along the pond towards Telnitz' }, DG, { formation: 'column' });
  go(w, L28, '14:42', '15:26', [[5850, 11800], [5600, 12250], [4700, 12300]], { pos: [3850, 12420], facing: 250, state: 'engaged', formation: 'column' }, DG);
  b.kf(L4_2, '14:44', { state: 'holding', src: DG, note: 'The II/4e stays at Augezd with the prisoners (estimated)' });
  // 16:28-16:44 onto the hill the Austrian cavalry has left; the French halt at the dike
  const hill = 'The French occupy the hill as soon as the Austrian cavalry quits it, and fire on the column with their artillery until it is out of reach. They halt at the dike';
  go(w, CANDRAS, '16:12', '16:34', [[2500, 12400], [2150, 12520], [1900, 12750]], { pos: [1700, 13050], facing: 175, state: 'engaged', formation: 'line', note: hill }, STUT, { formation: 'column' });
  go(w, L28, '16:14', '16:38', [[3450, 12200], [2500, 12450], [2150, 12560], [1950, 12800]], { pos: [1980, 13130], facing: 170, state: 'holding', formation: 'column' }, STUT);
  b.kf(CANDRAS, '16:50', { state: 'holding', src: STUT });

  // Legrand's 3e Ligne retakes Telnitz from the west once Löwis has gone
  const tNote = "The French take Telnitz, with many stragglers; the 3e Ligne, which lost the village in the morning, comes back into it from the Goldbach (estimated)";
  go(w, L3_1, '15:10', '15:26', [[1450, 11550], [2000, 11800], [2260, 11920]], { pos: w.g.at('telnitz-square'), facing: 140, state: 'holding', formation: 'garrison', confidence: ESTIMATED, note: tNote }, STUT, { formation: 'column' });
  go(w, L3_2, '15:12', '15:28', [[1350, 11750]], { pos: [1500, 11950], facing: 140, state: 'holding', formation: 'line', confidence: ESTIMATED }, STUT, { formation: 'column' });
  go(w, TIR_PO, '15:14', '15:30', [], { pos: [1900, 12250], facing: 150, state: 'engaged', formation: 'open-order', confidence: ESTIMATED }, STUT);
  b.kf(TIR_PO, '16:30', { state: 'holding', src: STUT });
  b.kf(HEUDELET, '15:20', { state: 'holding', confidence: ESTIMATED, src: DG });
}

// ---------------------------------------------------------------------------------------------------------
// The Allied centre goes back on Austerlitz; Bernadotte follows to the heights
// ---------------------------------------------------------------------------------------------------------

function centre(w: Austerlitz): void {
  const { b } = w;
  // the 4th column goes on past Krzenowitz towards Austerlitz and Hodiegitz
  const hNote = 'The 4th column goes back behind Austerlitz towards Hodiegitz, where the army collects in the evening';
  go(w, BERG, '13:40', '14:45', [[10000, 7370], [10600, 7390], [11200, 7620]], { pos: [12500, 7950], facing: 260, state: 'holding', formation: 'column', note: hNote }, STUT);
  go(w, REPNIN, '13:42', '14:45', [[10000, 7270], [11200, 7400]], { pos: [12750, 7550], facing: 260, state: 'holding', formation: 'column' }, STUT);
  go(w, ADVGD, '13:44', '14:50', [[9800, 8050], [11200, 8150]], { pos: [12300, 8300], facing: 260, state: 'holding', formation: 'column' }, STUT);
  go(w, R4_ART, '13:46', '15:00', [[9900, 8150], [11400, 8300]], { pos: [13100, 8250], facing: 260, state: 'holding' }, STUT);
  // Kollowrat's Austrians collect towards Waschan
  go(w, JURC, '14:00', '15:00', [[10600, 8350], [11800, 8550], [12400, 8700], [12700, 9100]], { pos: [12900, 9250], facing: 285, state: 'holding', formation: 'column' }, STUT);
  go(w, ROTT, '14:02', '15:00', [[10200, 9250], [11500, 9600]], { pos: [12400, 9550], facing: 285, state: 'holding', formation: 'column' }, STUT);
  go(w, A4_PION, '14:00', '14:50', [], { pos: [13300, 9000], facing: 285, state: 'holding' }, STUT);
  go(w, A4_ART, '14:04', '15:04', [[11800, 9500]], { pos: [13200, 9600], facing: 285, state: 'holding' }, STUT);
  go(w, ADV_DRAG, '14:20', '14:50', [[10450, 9130]], { pos: [11300, 9200], facing: 285, state: 'holding', confidence: ESTIMATED }, STUT);

  // the Russian Guard goes back from the heights behind Blasowitz, past Krzenowitz
  const gNote = 'The Russian Guard goes back past Krzenowitz towards Austerlitz, behind which the army retires in the evening';
  go(w, LEIBGREN, '14:00', '15:20', [[9500, 5600]], { pos: [12200, 5950], facing: 260, state: 'holding', formation: 'column', note: gNote }, STUT);
  go(w, G_PION, '14:00', '15:20', [[9500, 5500]], { pos: [12500, 5750], facing: 260, state: 'holding', formation: 'column' }, STUT);
  go(w, G_JAG, '14:02', '15:20', [[9300, 5350]], { pos: [11900, 5650], facing: 260, state: 'holding', formation: 'column' }, STUT);
  go(w, SEMEN, '14:04', '15:24', [[9400, 6200]], { pos: [11900, 6450], facing: 260, state: 'holding', formation: 'column', morale: 50 }, STUT, { state: 'marching' });
  go(w, PREOB, '14:06', '15:24', [[9500, 6400]], { pos: [12250, 6700], facing: 260, state: 'holding', formation: 'column', morale: 55 }, STUT, { state: 'marching' });
  go(w, IZMAIL, '14:08', '15:20', [[9400, 6050]], { pos: [11550, 6200], facing: 260, state: 'holding', formation: 'column' }, STUT);
  go(w, G_ART, '14:10', '15:30', [[9000, 5850]], { pos: [11250, 5900], facing: 260, state: 'holding' }, STUT);
  go(w, CHEVAL, '13:40', '14:30', [[10500, 7100]], { pos: [12800, 7200], facing: 260, state: 'rallying', formation: 'column' }, STUT, { state: 'wavering' });
  go(w, LGHORSE, '13:42', '14:30', [[10500, 6750]], { pos: [12550, 6900], facing: 260, state: 'holding', formation: 'column', morale: 50 }, STUT);
  go(w, LGCOSSACK, '14:00', '14:40', [], { pos: [11000, 7150], facing: 255, state: 'holding', formation: 'column' }, STUT);
  go(w, LGHUSSAR, '14:30', '15:10', [[9000, 6700]], { pos: [10500, 6800], facing: 255, state: 'holding', formation: 'line', note: 'The hussars of the Guard cover the retreat (estimated)' }, STUT);
  // Liechtenstein's cavalry stays at the bottom of the heights until night; the guns with it
  for (const id of [CARAMELLI, WEBER, A5_ART, R5_ART]) b.hold(id, '14:00', { src: STUT });
  for (const id of [A5_ART, R5_ART]) b.kf(id, '14:30', { state: 'holding', src: STUT });

  // Bernadotte comes up to the heights the Guard has left and halts
  const bNote = "Bernadotte's corps advances to the heights the Russian Guard has left and halts: of his eighteen battalions not half have burnt priming (note by a French officer in Stutterheim)";
  go(w, DROUET1, '14:10', '14:50', [], { pos: [7400, 6500], facing: 100, state: 'holding', formation: 'line', note: bNote }, SD, { formation: 'column' });
  go(w, DROUET2, '14:14', '14:56', [], { pos: [7400, 6050], facing: 95, state: 'holding', formation: 'column' }, SD);
  go(w, DROUET_ART, '14:20', '14:56', [[6600, 6250]], { pos: [7150, 6300], facing: 100, state: 'holding' }, SD);
  go(w, RIV1, '14:36', '15:10', [[6600, 4950], [7200, 5000]], { pos: [7400, 5200], facing: 95, state: 'holding', formation: 'line' }, SD, { formation: 'column' });
  go(w, RIV_ART, '14:30', '15:04', [[6600, 5600]], { pos: [7150, 5650], facing: 95, state: 'holding' }, SD);
  // Schiner and the I/4e rally on the Staré Vinohrady (see wheelSouth)
}

// ---------------------------------------------------------------------------------------------------------
// North of the Olmütz road: Bagration retires on Rausnitz
// ---------------------------------------------------------------------------------------------------------

function north(w: Austerlitz): void {
  const { b } = w;
  const rNote = 'Prince Bagration, after long holding at Posoritz, retires on the heights of Rausnitz along the Olmütz road, as the Russian Guard leaves the heights behind Blasowitz';
  const road: Vec[] = [[8534, 2892], [9590, 2832], [9863, 2770], [11121, 2261], [12421, 1540]];
  go(w, ENGEL, '14:00', '15:40', [[8600, 2700], [9600, 2700], [11000, 2200]], { pos: [12500, 1350], facing: 240, state: 'holding', formation: 'column', note: rNote }, STUT);
  go(w, KAM2, '14:05', '15:40', [[9000, 3100], [10000, 2950], [11300, 2450]], { pos: [12150, 1850], facing: 240, state: 'holding', formation: 'column' }, STUT);
  go(w, BAG_FART, '14:05', '15:30', [[8534, 2892], ...road.slice(1, 4)], { pos: [11400, 1700], facing: 240, state: 'holding' }, STUT);
  go(w, BAG_AHBTY, '14:00', '15:20', [[8600, 2450], [11000, 2050]], { pos: [12850, 1000], facing: 240, state: 'holding' }, STUT);
  go(w, CHAPLITZ, '14:00', '15:00', [[9500, 1500]], { pos: [11400, 1250], facing: 240, state: 'holding', formation: 'column' }, STUT);
  go(w, DOLG, '14:30', '16:00', [[8534, 2850], [9863, 2900], [10900, 2700]], { pos: [11200, 2150], facing: 245, state: 'holding', formation: 'column', note: 'The Jäger form the rear of the infantry (estimated)' }, STUT);
  go(w, BAG_HART, '14:30', '15:50', [[8600, 2350], [9800, 2350]], { pos: [10700, 2400], facing: 245, state: 'engaged' }, STUT);
  // Uvarov's cavalry protects the retreat
  const uNote = 'Lieutenant-General Uvarov, with the cavalry, protects the retreat';
  go(w, UVAROV, '14:40', '15:40', [[8500, 4000], [9600, 3800]], { pos: [10500, 3000], facing: 245, state: 'holding', formation: 'line', note: uNote }, STUT, { formation: 'column' });
  go(w, WITTG, '14:40', '15:40', [[9200, 4300]], { pos: [10900, 3450], facing: 245, state: 'holding', formation: 'line' }, STUT, { formation: 'column' });
  go(w, VOROP, '14:30', '15:30', [[8600, 3300], [9800, 3100]], { pos: [11700, 2700], facing: 245, state: 'holding', formation: 'column' }, STUT);
  go(w, GLADKOV, '14:20', '15:20', [[9800, 4300]], { pos: [11400, 3700], facing: 245, state: 'holding', formation: 'column' }, STUT);

  // Lannes and Murat follow to Posoritz and halt
  const lNote = 'Lannes follows the Russian right as far as the post house of Posoritz';
  go(w, SUCHET2, '14:40', '16:10', [[7500, 2650]], { pos: [9300, 2550], facing: 70, state: 'holding', formation: 'column', note: lNote }, STUT);
  go(w, SUCHET3, '14:42', '16:12', [[7500, 2950]], { pos: [9300, 3050], facing: 70, state: 'holding', formation: 'column' }, STUT);
  go(w, SUCHET_ART, '14:45', '16:10', [[7600, 2800]], { pos: [9550, 2800], facing: 70, state: 'engaged', confidence: ESTIMATED }, STUT);
  go(w, CAFF[0]!, '14:45', '16:05', [[7600, 3350]], { pos: [8700, 3250], facing: 75, state: 'holding', formation: 'column' }, STUT);
  go(w, CAFF[1]!, '14:45', '16:05', [[7600, 3800]], { pos: [8500, 3950], facing: 75, state: 'holding', formation: 'column' }, STUT);
  go(w, CAFF[2]!, '14:45', '16:05', [[7600, 4300]], { pos: [8550, 4450], facing: 75, state: 'holding', formation: 'column' }, STUT);
  go(w, CAFF_ART, '14:50', '16:05', [], { pos: [8300, 3500], facing: 70, state: 'engaged', confidence: ESTIMATED }, STUT);
  go(w, TREILHARD, '14:40', '15:50', [[5600, 1900], [7000, 1900], [8200, 2000]], { pos: [9000, 2100], facing: 70, state: 'holding', formation: 'line', confidence: ESTIMATED }, STUT, { formation: 'column' });
  go(w, NANS[0]!, '14:50', '16:00', [], { pos: [7700, 3700], facing: 75, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);
  go(w, NANS[1]!, '14:52', '16:00', [], { pos: [7600, 4150], facing: 75, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);
  go(w, NANS[2]!, '14:54', '16:00', [], { pos: [7650, 4650], facing: 75, state: 'holding', formation: 'column', confidence: ESTIMATED }, STUT);
  go(w, NANS_ART, '14:56', '16:00', [], { pos: [7450, 3950], facing: 75, state: 'holding', confidence: ESTIMATED }, STUT);
  for (const id of [CAFF_ART, SUCHET_ART, BAG_HART]) b.kf(id, '16:40', { state: 'holding', src: STUT });
}

// ---------------------------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------------------------

function events(w: Austerlitz): void {
  const { b } = w;
  b.event('13:31', "Napoleon turns the right wing of his army south against the Allied left, which still stands in Sokolnitz and before Telnitz. Vandamme wheels from the Staré Vinohrady towards the heights above Augezd; Saint-Hilaire comes down the Pratzeberg on Sokolnitz; the Guard and Oudinot's grenadiers follow. \"The French troops of the right wing were turning their backs upon Austerlitz to attack the remains of the left of the allies\" (Stutterheim). Clock time estimated: Vandamme is shown leaving the Staré Vinohrady as soon as the fight with the Russian Guard is over, so as to reach Augezd near Stutterheim's time (see 14:18).", [CANDRAS, L28, L14, L36_1, VARE], 'reconstructed', SD);
  b.event('14:00', "The Allied centre goes back past Krzenowitz towards Austerlitz: the Russian Guard leaves the heights behind Blasowitz and the 4th column follows. Prince John Liechtenstein's cavalry holds the bottom of the heights between Pratzen and Krzenowitz until night. Bernadotte comes up to the heights the Guard has left and halts.", [LEIBGREN, SEMEN, BERG, CARAMELLI], 'documented', STUT);
  b.event('14:00', "Prince Bagration, after long holding at Posoritz, retires along the Olmütz road on the heights of Rausnitz, covered by Uvarov's cavalry; the road to Wischau, on which the army's baggage stands, is left uncovered. Lannes follows as far as Posoritz.", [ENGEL, KAM2, UVAROV], 'documented', STUT);
  b.event('13:40', "Informed too late of the French attack on the centre, Buxhöwden turns the 1st column back towards Augezd by the road it came. With a few battalions he gets through the village and rejoins the army near Austerlitz.", ['ru-col1', DENISOV, KIEV], 'documented', STUT);
  b.event('14:34', "Saint-Hilaire's division, come down from the Pratzeberg, takes Przhebishevsky's 3rd column in the rear on the slope above Sokolnitz, while Friant, Merle's 26e Léger and Levasseur's brigade press the village and the castle from the west and the north. Positions and times after Duffy and Goetz.", [GALICIA, L14, LEVASSEUR, LOCHET], 'reconstructed', DG);
  b.event('13:57', "Langeron gets away from Sokolnitz with the relics of his 2nd column, which fall back in disorder on Augezd and the 1st column.", [PERM, KURSK], 'documented', STUT);
  b.event('14:18', "Vandamme's division rushes like a torrent down on Augezd as the 1st column reaches it. A sharp fire of musketry, of short duration, and the village is taken: 4,000 men are made prisoners in or about Augezd and lose their artillery. Sources disagree on the clock: Stutterheim has Augezd fall before the advance on Telnitz, which he puts at about two o'clock, so somewhat before 14:00. Shown at 14:18-14:28, the soonest Vandamme can come down here from the Staré Vinohrady, where he fights the Russian Guard until about 13:30 (estimated).", [CANDRAS, L28, VYATKA, MOSCOW, RYAZAN], 'reconstructed', STUT);
  b.event('14:30', "Many of the fugitives from Augezd take to the pond, which is frozen over but not enough to prevent many from perishing in it; the French guns ply them as they cross, and they get away through Satschan. Napoleon's bulletin made it thousands drowned and whole batteries going through the ice under French fire; the story is much exaggerated: when the ponds were drained, Duffy notes, only a handful of bodies were found, with some 150 horses. The guns firing on the ice are shown; the scale of the disaster is not.", [MOSCOW, V_ART], 'reconstructed', SD);
  b.event('14:13', "Dokhturov collects the centre and rear of the 1st column on the plain between Telnitz and the pond; the only way left is the narrow dike between the ponds, two men abreast. Kienmayer goes over it first with the Hessen-Homburg hussars and posts himself on the heights between Satschan and Ottnitz to keep it open.", [YAR, VLAD, BRYANSK, NOSTITZ], 'documented', STUT);
  b.event('14:27', "The Szekler hussars and O'Reilly's light horse advance on two French dragoon regiments coming from the Sokolnitz side; seeing the Russian infantry supported, the dragoons go off by their left to the height near Augezd, at the head of Vandamme's division. No contact is recorded. The dragoons are shown as Boyé's brigade (identification estimated).", [OREILLY, SZHUSS, BOYE], 'documented', STUT);
  b.event('15:15', "Surrounded in and beyond Sokolnitz, the Russians surrender: Lieutenant-General Przhebishevsky is taken in the valley of Sokolnitz with 6,000 men of the 2nd and 3rd columns, which lose the whole of their artillery. Clock time estimated.", [GALICIA, BUTYRSK, NARVA, J8, VYBORG, J7_3], 'documented', STUT);
  b.event('14:40', "Vandamme comes on to complete the defeat. The Russian infantry retires onto the hill between Telnitz and Mönitz, its right on the pond, under the protection of the Austrian cavalry; a regiment under Löwis holds the ditches of Telnitz to let the rest file off. Stutterheim gives about two o'clock; shown at 14:40, after the later fall of Augezd here (see 14:18). The passage of the dike, which he puts at about four, is kept at that time.", [NEWING], 'reconstructed', STUT);
  b.event('15:50', "The light artillery of the Guard, brought down to the edge of the pond, fires into the flank of O'Reilly's light horse and destroys a great part of it; Colonel Degenfeld's Austrian horse battery answers it. The colonel of the Szekler hussars is badly wounded.", [OREILLY, SZHUSS], 'documented', STUT);
  b.event('15:26', "The French take Telnitz, in which a great many Russian stragglers are made prisoners. The 3e Ligne, which lost the village in the morning, is shown coming back into it (estimated).", [L3_1], 'documented', STUT);
  b.event('16:25', "It grows dark. The dike, the only way left to the wreck of the 1st column, is passed at last, the Austrian cavalry last of all; beyond it the two Austrian generals re-form, in front of Neuhof, a corps of at least 8,000 men. The retreat goes on through the night by Boschowitz, in heavy rain. The far side of the dike is off the map: the column is shown closed up on the dike, its head at the map's south edge.", [NEWING, OREILLY], 'documented', STUT);
  b.event('16:34', "The French occupy the hill as soon as the Austrian cavalry leaves it and fire on the column until it is out of reach; they halt at the dike. The Austrian cavalry forms the rear guard and is not pursued.", [CANDRAS, FG_ART], 'documented', STUT);
}

// ---------------------------------------------------------------------------------------------------------
// Key moments: every tracked unit named in an event of this phase gets a keyframe at the event time
// ---------------------------------------------------------------------------------------------------------

const RAD = Math.PI / 180;

/** Keyframe where track.ts puts the unit at `t` (same playback); only where the next keyframe has no waypoints. */
function pin(w: Austerlitz, id: string, t: Time): void {
  const { b } = w;
  const m = b.minutes(t);
  const kfs = b.keyframes(id);
  if (!kfs.length || kfs.some((k) => b.minutes(k.t) === m)) return;
  const next = kfs.find((k) => b.minutes(k.t) > m);
  if (next?.waypoints?.length) throw new Error(`pin: ${id} @${t} would split a path with waypoints`);
  const s = new TrackSource(b.data()).at(m).get(id);
  if (!s) throw new Error(`pin: ${id} not on the map at ${t}`);
  b.kf(id, t, {
    pos: [s.pos[0], s.pos[1]], facing: s.facing / RAD, formation: s.formation, state: s.state, men: s.men, morale: s.morale,
    confidence: ESTIMATED, src: [...s.sourceRefs],
  });
}

export function phase4(w: Austerlitz): void {
  wheelSouth(w);
  sokolnitz(w);
  augezd(w);
  telnitz(w);
  dragoons(w);
  frenchFollow(w);
  centre(w);
  north(w);
  events(w);
  const PIN_FROM = w.b.minutes('13:30');
  for (const e of w.b.data().events) {
    const m = w.b.minutes(e.t);
    if (m <= PIN_FROM) continue;
    for (const u of e.units) if (w.b.has(u)) pin(w, u, e.t);
  }
  for (const p of [MORLAND, 'ru-guard-inf', 'ru-guard-cav-1bde', 'ru-guard-cav-2bde']) follow(w, p, '13:30', '17:00', 10, '');
  w.b.holdAll('17:00', (id) => !FOLLOWED.includes(id));
}
