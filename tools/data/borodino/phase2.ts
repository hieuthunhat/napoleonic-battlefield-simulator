/**
 * Phase 2, 08:00-11:00: the struggle for the flèches and the first storm of the Kurgan battery.
 *
 * - The flèches change hands repeatedly. Ney (Razout, Ledru's 1st Brigade) and Davout (the last fresh battalions
 *   of Compans' division) carry them about 08:20-08:30; Konovnitsyn's 3rd Division, brought over from Tuchkov at
 *   Utitsa, and Neverovsky's Tarnopol Regiment retake them about 08:50-09:00, while Duka's cuirassiers charge the
 *   French north of the flèches and Murat takes refuge in a Württemberg square. Ney and Davout take them a third
 *   time about 09:40; Bagration's general counter-attack about 10:00 fails and Bagration is mortally wounded.
 *   Konovnitsyn takes the 2nd Army back behind the Semyonovka ravine to Semyonovskoye.
 * - Eugène sends Morand's division at the Kurgan battery (the Raevsky redoubt): Bonamy's 30e Ligne storms it about
 *   09:50 and is thrown out about 10:15 by the counter-attack Yermolov leads with the Ufa Regiment and the 19th and
 *   40th Jäger, Paskevich's regiments falling on the flanks. Bonamy is taken; Kutaisov is killed.
 * - The battalions of Davout's 4th and 5th Divisions not yet committed leave the Utitsa wood and re-form in the
 *   open; nothing formed stands in a wood after about 08:30 (the generator checks it).
 * - Poniatowski takes Utitsa; Tuchkov's jäger burn the village and fall back on the kurgan; artillery duel.
 * - Kutuzov moves Baggovut's II Corps from the right to the left: Eugen of Württemberg's 4th Division goes into
 *   reserve behind Semyonovskoye (about 10:30), Olsufiev's 17th Division on to Tuchkov at Utitsa (about 10:50), its
 *   jäger into the wood beside the Utitsa kurgan (Foord). Guard regiments are sent towards Semyonovskoye; Junot's
 *   VIII Corps moves up behind Davout; Friant's division comes up behind the flèches.
 *
 * Narrative and times: Mikaberidze (2007); the Kurgan battery also after Labaume (Eugène's staff) and Yermolov's
 * memoirs. The accounts' clock times for this phase disagree by up to an hour (Bagration's wound is put anywhere
 * from about 9 to about 11 a.m.); the times here are 'reconstructed', and which battalion met which in the melees,
 * and the positions of units the sources place only by sector, are 'estimated'.
 */
import type { Confidence } from '../../../src/data/schema';
import { ESTIMATED, type KfIn } from '../lib/builder';
import type { WoodAllowance } from '../lib/woods';
import { along, bearing, type Vec } from '../lib/geo';
import { src, type Borodino } from './common';

const E = ESTIMATED;
const MIK = src('mik');
const ML = src('mikLab');
const MY = src('mikYer');
const MLY = src('mikLabYer');
const OFR = src('mikOobFr');
const ORU = src('mikOobRu');
const MF = src('mikFoord');

// ---------------------------------------------------------------------------------------------- ids
const B = (reg: string, n: number | 'art') => `fr-${reg}-${n}`;
const CG = (s: string) => `ru-cg-${s}`;
const NEV = (reg: string, n: 1 | 3) => `ru-${reg}-${n}`;
const RAZ1 = 'fr-iii-11div-1bde';
const RAZ2 = 'fr-iii-11div-2bde';
const RAZ3 = 'fr-iii-11div-3bde';
const L24 = 'fr-iii-10div-1bde'; // 24e Léger and the 1st Portuguese Legion
const L2 = 'fr-iii-10div-2bde';
const L3 = 'fr-iii-10div-3bde';
const WUR = 'fr-iii-25div-inf';
const ART_N = 'ru-2wa-art-23';
const ART_M = 'ru-viii-2cgdiv-art';
const ART_S = 'ru-2wa-art-26';
const KON1 = 'ru-iii-3div-1bde';
const KON2 = 'ru-iii-3div-2bde';
const SHAKH = 'ru-iii-3div-3bde';
const GR = (n: 1 | 2 | 3) => `ru-viii-2grdiv-${n}bde`;
const DUKA1 = 'ru-2cuir-1bde';
const UFA = 'ru-vi-24div-1bde';
const JAG19 = 'ru-vi-24div-3bde';
const PASK1 = 'ru-vii-26div-1bde';
const PASKJ = 'ru-vii-26div-3bde';
const KURGAN_ART = 'ru-vii-26div-art';
/** Olsufiev's 3rd Brigade, the 30th and 48th Jäger */
export const D17J = 'ru-ii-17div-3bde';
/** where it waits in open order inside the edge of the wood east of the Utitsa kurgan (the edge is ~110 m west) */
export const D17J_WOOD: Vec = [6960, 7880];
const FRIANT = ['fr-i-2div-1bde', 'fr-i-2div-2bde', 'fr-i-2div-3bde'];

interface Ctx {
  w: Borodino;
  go: (id: string, t: string, pos: Vec | null, facing: number | null, k?: KfIn) => void;
  mv: (id: string, t0: string, t1: string, path: Vec[], facing: number, arrive: KfIn & { state: KfIn['state'] & string }, move?: KfIn) => void;
  clash: (t: string, a: string, pa: Vec | null, c: string, pc: Vec | null, o: ClashOpts) => void;
}
interface ClashOpts {
  src: string[];
  confidence?: Confidence;
  men?: [number | undefined, number | undefined];
  morale?: [number | undefined, number | undefined];
  note?: [string | undefined, string | undefined];
}

function ctx(w: Borodino): Ctx {
  const { b } = w;
  const go: Ctx['go'] = (id, t, pos, facing, k = {}) => b.kf(id, t, { ...(pos ? { pos } : {}), ...(facing !== null ? { facing } : {}), ...k });
  const mv: Ctx['mv'] = (id, t0, t1, path, facing, arrive, move = {}) => b.march(id, t0, t1, path, { facing, ...arrive } as KfIn & { facing: number; state: NonNullable<KfIn['state']> }, move);
  /** A melee pair: both sides name each other; each faces the other. */
  const clash: Ctx['clash'] = (t, a, pa, c, pc, o) => {
    const posA = pa ?? (b.last(a, t)!.pos as Vec);
    const posC = pc ?? (b.last(c, t)!.pos as Vec);
    b.kf(a, t, { pos: posA, facing: bearing(posA, posC), meleeWith: [c], src: o.src, confidence: o.confidence, men: o.men?.[0], morale: o.morale?.[0], note: o.note?.[0] });
    b.kf(c, t, { pos: posC, facing: bearing(posC, posA), meleeWith: [a], src: o.src, confidence: o.confidence, men: o.men?.[1], morale: o.morale?.[1], note: o.note?.[1] });
  };
  return { w, go, mv, clash };
}

// ---------------------------------------------------------------------------------------------- the flèches
/** French positions holding the flèches after a successful attack (north, north, middle, south, south). */
const HOLD_N1: Vec = [4870, 6000];
const HOLD_N2: Vec = [4870, 6095];
const HOLD_M: Vec = [4975, 6240];
const HOLD_S1: Vec = [4880, 6460];
const HOLD_S2: Vec = [4885, 6545];
/** Ledru's 1st Brigade is driven by its leading regiment (the 24e Léger); the Portuguese stay in support. */
const PORT = 'fr-iii-10div-1bde-port';
/** Parent position that puts the 24e Léger (first of two inherited slots, 36 m to the left) at `p`, facing ~east. */
const l24 = (p: Vec): Vec => [p[0], p[1] + 36];

/**
 * Rally area for the wrecked combined grenadier and Neverovsky battalions: the open ground behind (east of) the
 * 2nd Army's reserve battery (2wa-art-12). The way there from the flèches goes round the north tip of the wood
 * tongue that reaches up from the Utitsa wood behind the flèches (wood-264000682, x 5200-5800, y 6225-6650), then
 * round the south end of the battery. Columns of slots fill from the east, each from the north, so that no
 * battalion crosses one already there.
 */
const REAR: Record<string, Vec> = {};
[
  [CG('12-2'), CG('12-1')],
  [CG('7-1'), NEV('odessa', 1), NEV('odessa', 3), CG('7-2')],
  [CG('27-2'), CG('27-1'), CG('26-2'), CG('2g-2')],
  [CG('24-2'), CG('2g-1'), NEV('tarnopol', 3), CG('24-1')],
  [NEV('vilna', 3), NEV('vilna', 1), NEV('tarnopol', 1)],
].forEach((col, ci) => col.forEach((id, ri) => (REAR[id] = [6520 - ci * 80, 5960 + ri * 80])));
/** the way into the rally area: north-east of the wood tongue's tip, then round the south end of the battery */
const REAR_WAY: Vec[] = [[5730, 6040], [5990, 6320], [6130, 6300]];
/** round the north tip of the wood tongue (the wood starts about 60 m south of it) */
const TIP: Vec = [5480, 6160];
/**
 * The lane between the two files of the combined grenadiers in the second line (x 5100 and x 5240), the only
 * open way from the north to the southern flèche between those files and the wood tongue.
 */
const LANE_N: Vec = [5170, 5995];
const LANE_S: Vec = [5170, 6385];

function fleches(c: Ctx): void {
  const { go, mv, clash, w } = c;
  const { b } = w;
  // (`east`: the unit already stands east of the wood tongue and goes straight round the battery)
  const toRear = (id: string, t0: string, t1: string, via: Vec[], k: KfIn = {}, east = false) =>
    mv(id, t0, t1, [...via, ...REAR_WAY.slice(east ? 1 : 0), REAR[id]!], 240, { state: 'rallying', src: MIK, confidence: E, ...k }, { state: 'rallying', src: MIK });
  b.detach(PORT, '08:00');

  // ---- 08:00-08:30 the wrecked flèche batteries and the 12th Division's combined grenadiers, thrown back into the
  // wood edge behind the southern flèche, go back: out of the wood, up the lane in the second line and round its
  // north end
  toRear(CG('12-2'), '08:00', '08:22', [[5110, 6560], [5170, 6490], LANE_S, LANE_N, [5450, 5990]], { men: 200 });
  toRear(CG('12-1'), '08:01', '08:24', [[5040, 6570], [5120, 6480], LANE_S, LANE_N, [5450, 5990]], { men: 200 });
  mv(ART_N, '08:02', '08:24', [[4800, 6080], [4840, 5930], [5000, 5930], [5450, 5900], [5900, 5560], [6600, 5520]], 255, { state: 'rallying', src: MIK, confidence: E, note: 'The remnant of the northern flèche battery goes back to refit' }, { state: 'rallying', src: MIK });
  mv(ART_S, '08:07', '08:41', [[5000, 6390], LANE_S, [5170, 6060], LANE_N, [5250, 5950], [5450, 5980], ...REAR_WAY, [6660, 6160]], 255, { state: 'rallying', src: MIK, confidence: E }, { state: 'rallying', src: MIK });

  // ---- 08:02-08:22 the third attack: Ledru's rallied brigades on the northern flèche, the 24e Léger on the
  // middle one, the 61e's last fresh battalions on the southern; Razout's division moves up in support
  mv(L3, '08:05', '08:19', [[4790, 6000]], 90, { state: 'marching', morale: 60, src: MIK, note: "Ney's third attack: Ledru's division, rallied, goes in again against the northern flèche" }, { src: MIK });
  mv(L2, '08:05', '08:19', [[4795, 6090]], 90, { state: 'marching', morale: 60, src: MIK }, { src: MIK });
  mv(L24, '08:04', '08:19', [l24([4860, 6240])], 85, { state: 'marching', src: MIK, note: 'The 24e Léger attacks the middle flèche; the Portuguese stay in support' }, { src: MIK });
  mv(B('61e', 4), '08:06', '08:19', [[4700, 6570], [4780, 6440]], 80, { state: 'marching', src: MIK, note: "The 61e's 4th and 5th Battalions lead Davout's part of the third attack" }, { src: MIK });
  mv(B('61e', 5), '08:07', '08:19', [[4720, 6650], [4790, 6520]], 80, { state: 'marching', src: MIK }, { src: MIK });
  // the 61e's three wrecked battalions rally in the open north of the wood edge, behind the guns: up the lane
  // between the 57e's battery and the Portuguese, then west (the deepest slot first)
  [4300, 4400, 4500].forEach((x, i) =>
    mv(B('61e', i + 1), `08:0${i}`, `08:1${i}`, [[4515, 6385 - i * 10], [4515, 6260], [x, 6220]], 95, { state: 'rallying', src: MIK, confidence: E }, { state: 'wavering', src: MIK }));
  mv(RAZ1, '08:00', '08:05', [[4300, 5840]], 90, { state: 'holding', src: MIK, confidence: E }, { src: MIK });
  mv(RAZ2, '08:10', '08:24', [[4560, 6020]], 90, { state: 'engaged', src: MIK, note: "Razout's division moves up behind Ledru" }, { src: MIK });
  mv(RAZ3, '08:12', '08:26', [[4540, 6140]], 90, { state: 'engaged', src: MIK, confidence: E }, { src: MIK });
  // the 25e's first two battalions come out of the wood edge and move up behind the 61e, on open ground
  mv(B('25e', 1), '08:08', '08:22', [[4190, 6480], [4440, 6450], [4560, 6390]], 90, { state: 'engaged', src: MIK, confidence: E }, { src: MIK });
  mv(B('25e', 2), '08:09', '08:24', [[4200, 6560], [4260, 6480], [4460, 6475], [4580, 6460]], 90, { state: 'engaged', src: MIK, confidence: E }, { src: MIK });
  // (these start in the wood edge: the 12th Division's grenadiers thrown back into it, the 61e and 25e battalions
  // that attacked through it)
  Object.assign(PHASE2_WOOD_EXITS, { [CG('12-1')]: '08:05', [CG('12-2')]: '08:04', [B('61e', 3)]: '08:12', [B('61e', 4)]: '08:19', [B('61e', 5)]: '08:19', [B('25e', 1)]: '08:22', [B('25e', 2)]: '08:24' });
  // the Württembergers come up on the left, by the edge of the Semyonovka ravine
  mv(WUR, '08:05', '08:38', [[3500, 5955], [4100, 5955], [4650, 5905]], 90, { state: 'engaged', src: MIK, note: "Marchand's Württembergers come up on the left of the flèches" }, { src: MIK });

  // 08:21-08:29 hand to hand in the flèches
  const n1 = { src: MIK };
  const e1 = { src: MIK, confidence: E };
  clash('08:21', L3, [4800, 6000], NEV('odessa', 1), null, { ...n1, note: ['The northern flèche is stormed a third time', "Neverovsky's battalions fight for the northern flèche"] });
  clash('08:21', L2, [4800, 6090], NEV('odessa', 3), null, n1);
  clash('08:22', L24, l24([4905, 6245]), ART_M, null, { ...n1, note: ['The middle flèche is carried', 'The gunners of the middle flèche fight at their guns'] });
  clash('08:22', B('61e', 4), [4815, 6428], NEV('vilna', 1), null, { ...n1, note: ['The southern flèche is carried', undefined] });
  clash('08:22', B('61e', 5), [4825, 6510], NEV('vilna', 3), null, n1);
  clash('08:29', L3, null, NEV('odessa', 1), null, { ...e1, men: [1100, 260] });
  clash('08:29', L2, null, NEV('odessa', 3), null, { ...e1, men: [1150, 270] });
  clash('08:29', L24, null, ART_M, null, { ...e1, men: [1000, 120] });
  clash('08:29', B('61e', 4), null, NEV('vilna', 1), null, { ...e1, men: [360, 260] });
  clash('08:29', B('61e', 5), null, NEV('vilna', 3), null, { ...e1, men: [360, 270] });
  // 08:30 Neverovsky's battalions and the gunners fall back; the French close up into the flèches
  for (const id of [L3, L2, L24, B('61e', 4), B('61e', 5)]) go(id, '08:30', null, 90, { state: 'engaged', src: MIK, confidence: E });
  // round the north of the combined grenadiers still in the second line, then south-east to the rally area
  const NORTH_OF_BLOCK: Vec[] = [[5150, 5985], [5450, 5985]];
  toRear(NEV('odessa', 1), '08:30', '08:52', NORTH_OF_BLOCK, { morale: 35 });
  toRear(NEV('odessa', 3), '08:32', '08:55', NORTH_OF_BLOCK, { morale: 35 });
  toRear(CG('7-2'), '08:34', '08:58', NORTH_OF_BLOCK);
  toRear(CG('7-1'), '08:24', '08:48', [[5050, 5930], ...NORTH_OF_BLOCK]);
  // the Vilna battalions fall back into the open pocket between the southern flèche and the wood tongue
  mv(NEV('vilna', 1), '08:33', '08:41', [[5080, 6605]], 260, { state: 'rallying', morale: 35, src: MIK, confidence: E }, { state: 'wavering', src: MIK });
  mv(NEV('vilna', 3), '08:30', '08:38', [[5150, 6625]], 260, { state: 'rallying', morale: 35, src: MIK, confidence: E }, { state: 'wavering', src: MIK });
  // the middle flèche battery, its guns lost, goes back behind Neverovsky's battalions
  mv(ART_M, '08:41', '09:01', [[5050, 6150], [5070, 6020], [5150, 5985], [5450, 5985], ...REAR_WAY, [6640, 6300]], 255, { state: 'rallying', morale: 30, src: MIK, confidence: E, note: 'The middle flèche battery loses its guns; the survivors go back' }, { state: 'rallying', src: MIK });
  go(L3, '08:37', HOLD_N1, 90, { state: 'engaged', src: MIK, note: 'The flèches are in French hands again' });
  go(L2, '08:37', HOLD_N2, 90, { state: 'engaged', src: MIK, confidence: E });
  go(L24, '08:38', l24(HOLD_M), 90, { state: 'engaged', src: MIK, confidence: E });
  go(B('61e', 4), '08:38', HOLD_S1, 90, { state: 'engaged', src: MIK, confidence: E });
  go(B('61e', 5), '08:38', HOLD_S2, 90, { state: 'engaged', src: MIK, confidence: E });

  // ---- 08:00-09:02 Konovnitsyn's 3rd Division comes over from Tuchkov at the Utitsa kurgan: north up the open
  // ground east of the Utitsa wood, round the east side of the wood tongue to wait north-east of its tip until the
  // beaten battalions have gone by, then west and down the lane in the second line to the southern flèche
  const KON_WAIT1: Vec = [5800, 6330];
  const KON_WAIT2: Vec = [5830, 6420];
  mv(KON1, '08:00', '08:36', [[6550, 7100], [6530, 6780], [6300, 6590], [5850, 6420], KON_WAIT1], 290, { state: 'holding', src: MIK, confidence: E, note: "Bagration calls Konovnitsyn's 3rd Division from Tuchkov's corps to the flèches" }, { state: 'marching', src: MIK });
  mv(KON2, '08:03', '08:38', [[6600, 7300], [6560, 6900], [6380, 6640], [5870, 6480], KON_WAIT2], 290, { state: 'holding', src: MIK, confidence: E }, { state: 'marching', src: MIK });
  const KON_IN: Vec[] = [[5400, 6010], LANE_N, LANE_S];
  mv(KON1, '08:42', '08:59', [[5550, 6100], ...KON_IN, [4975, 6465]], 260, { state: 'marching', src: MIK }, { src: MIK });
  mv(KON2, '08:44', '09:01', [[5580, 6150], [5450, 6040], ...KON_IN, [4985, 6550]], 260, { state: 'marching', src: MIK }, { src: MIK });
  // Neverovsky's Tarnopol Regiment and the combined grenadiers of the 24th Division come in on the north
  mv(NEV('tarnopol', 1), '08:40', '08:50', [[5250, 5870], [5000, 6005]], 250, { state: 'marching', src: MIK, confidence: E }, { src: MIK });
  mv(NEV('tarnopol', 3), '08:41', '08:51', [[5300, 5900], [5150, 5960], [5000, 6100]], 255, { state: 'marching', src: MIK, confidence: E }, { src: MIK });
  mv(CG('24-1'), '08:42', '08:50', [[5090, 6240]], 260, { state: 'marching', src: MIK, confidence: E }, { src: MIK });

  // 08:52-09:01 the Russian counter-attack retakes the flèches with the bayonet
  clash('08:52', L3, null, NEV('tarnopol', 1), [4965, 6005], { ...n1, note: [undefined, 'The Tarnopol Regiment retakes the northern flèche'] });
  clash('08:52', L2, null, NEV('tarnopol', 3), [4965, 6100], n1);
  clash('08:52', L24, null, CG('24-1'), [5070, 6245], n1);
  clash('09:00', B('61e', 4), null, KON1, [4975, 6465], { ...n1, note: [undefined, "Konovnitsyn's 3rd Division throws the French out of the southern flèche"] });
  clash('09:02', B('61e', 5), null, KON2, [4985, 6550], n1);
  clash('09:01', L3, null, NEV('tarnopol', 1), null, { ...e1, men: [900, 330] });
  clash('09:01', L2, null, NEV('tarnopol', 3), null, { ...e1, men: [950, 340] });
  clash('09:01', L24, null, CG('24-1'), null, { ...e1, men: [850, 300] });
  clash('09:05', B('61e', 4), null, KON1, null, { ...e1, men: [250, 1800] });
  clash('09:06', B('61e', 5), null, KON2, null, { ...e1, men: [260, 1400] });
  // 09:02-09:12 the French are thrown back; the Russians re-occupy the flèches
  mv(L3, '09:02', '09:12', [[4690, 6000]], 90, { state: 'rallying', morale: 45, src: MIK, note: 'Thrown out of the flèches' }, { state: 'wavering', src: MIK });
  mv(L2, '09:02', '09:12', [[4690, 6095]], 90, { state: 'rallying', morale: 45, src: MIK, confidence: E }, { state: 'wavering', src: MIK });
  // the 24e Léger backs off facing the flèche (a march would turn it, and its inherited slot with it)
  go(L24, '09:02', null, 90, { state: 'wavering', src: MIK, confidence: E });
  go(L24, '09:14', l24([4640, 6230]), 90, { state: 'rallying', morale: 45, src: MIK, confidence: E });
  // (they rally just behind the flèche, north of the wood edge and clear of the 25e waiting behind them)
  mv(B('61e', 4), '09:06', '09:16', [[4730, 6290]], 95, { state: 'rallying', morale: 35, src: MIK, confidence: E }, { state: 'wavering', src: MIK });
  mv(B('61e', 5), '09:07', '09:17', [[4740, 6365]], 95, { state: 'rallying', morale: 35, src: MIK, confidence: E }, { state: 'wavering', src: MIK });
  go(NEV('tarnopol', 1), '09:09', [4900, 6005], 265, { state: 'engaged', src: MIK, confidence: E });
  go(NEV('tarnopol', 3), '09:09', [4895, 6100], 265, { state: 'engaged', src: MIK, confidence: E });
  go(CG('24-1'), '09:09', [5010, 6235], 255, { state: 'engaged', src: MIK, confidence: E });
  go(KON1, '09:12', [4920, 6452], 265, { state: 'engaged', src: MIK, confidence: E });
  go(KON2, '09:11', [4925, 6562], 265, { state: 'engaged', src: MIK, confidence: E });

  // ---- 08:40-09:30 Duka's cuirassiers charge the French north of the flèches. The Württembergers form square
  // and Murat, nearly taken, finds refuge inside it; the cuirassiers pull up short of the square, go about and
  // re-form, charge again and are driven off by its fire.
  const dukaIn: Vec[] = [[5900, 5640], [5560, 5880], [5300, 5900], [4990, 5890]];
  mv(DUKA1, '08:38', '08:54', dukaIn, 270, { state: 'marching', formation: 'column', src: MIK, note: "Duka's cuirassiers charge across the Semyonovka" }, { src: MIK });
  go(WUR, '08:54', null, null, { formation: 'square', state: 'engaged', src: MIK, note: 'Charged by Russian cuirassiers, the Württembergers form square; Murat takes refuge in it' });
  go(DUKA1, '08:57', [4840, 5890], 270, { state: 'engaged', src: MIK, confidence: E, note: 'The charge pulls up short of the square under its fire' });
  go(DUKA1, '09:02', [4840, 5890], 270, { state: 'engaged', src: MIK, confidence: E });
  go(DUKA1, '09:05', [5000, 5890], 90, { state: 'rallying', src: MIK, confidence: E });
  go(DUKA1, '09:09', [5000, 5890], 270, { state: 'holding', src: MIK, confidence: E, note: 'Re-formed for a second charge' });
  go(DUKA1, '09:12', [4845, 5890], 270, { state: 'engaged', src: MIK, confidence: E });
  go(DUKA1, '09:16', [4845, 5890], 270, { state: 'engaged', src: MIK, confidence: E });
  go(DUKA1, '09:19', [5010, 5890], 90, { state: 'rallying', morale: 55, src: MIK, confidence: E });
  mv(DUKA1, '09:20', '09:36', [...dukaIn.slice(0, 3).reverse(), [5950, 5300]], 265, { state: 'holding', morale: 60, src: MIK, confidence: E }, { src: MIK });
  go(WUR, '09:24', null, null, { formation: 'column', state: 'engaged', src: MIK, confidence: E });

  // ---- 09:15-09:30 the combined grenadiers of the second line, much reduced, go back to the rally area
  // (the 27th Division's 1st battalion, beside the wood tongue, first steps north clear of it; its 2nd already
  // stands east of the tongue and goes straight round the battery)
  [CG('27-2'), CG('27-1'), CG('26-2'), CG('2g-2'), CG('24-2'), CG('2g-1')].forEach((id, i) =>
    toRear(id, `09:${String(12 + i * 3)}`, `09:${30 + i * 3}`, id === CG('27-1') ? [[5290, 6235]] : [], { state: 'holding', men: 300, note: i === 0 ? 'The combined grenadier battalions, much reduced, re-form in the rear' : undefined }, id === CG('27-2')));

  // (the 2nd Combined Grenadiers of the 2nd Grenadier Division first step back clear of their neighbours)
  go(CG('2g-2'), '09:16', null, null, { src: MIK, confidence: E });
  go(CG('2g-2'), '09:19', [5260, 6130], null, { state: 'marching', src: MIK, confidence: E });

  // ---- 09:15-09:40 Ney and Davout re-form for a fourth attack
  for (const id of [L3, L2]) go(id, '09:26', null, 90, { state: 'holding', morale: 60, src: MIK, confidence: E });
  mv(L3, '09:28', '09:38', [[4795, 6005]], 90, { state: 'marching', src: MIK, note: 'The fourth attack on the flèches' }, { src: MIK });
  mv(L2, '09:28', '09:38', [[4795, 6100]], 90, { state: 'marching', src: MIK, confidence: E }, { src: MIK });
  mv(RAZ3, '09:27', '09:38', [[4910, 6240]], 75, { state: 'marching', src: MIK, confidence: E, note: "Razout's 3rd Brigade against the middle flèche" }, { src: MIK });
  mv(B('25e', 1), '09:26', '09:38', [[4820, 6460]], 90, { state: 'marching', src: MIK, confidence: E }, { src: MIK });
  mv(B('25e', 2), '09:26', '09:38', [[4830, 6550]], 90, { state: 'marching', src: MIK, confidence: E }, { src: MIK });
  clash('09:40', L3, null, NEV('tarnopol', 1), null, { ...n1, note: ['The northern flèche is stormed again', undefined] });
  clash('09:40', L2, null, NEV('tarnopol', 3), null, n1);
  clash('09:40', RAZ3, null, CG('24-1'), null, n1);
  clash('09:40', B('25e', 1), null, KON1, null, { ...n1, note: ['The 25e takes the southern flèche', undefined] });
  clash('09:40', B('25e', 2), null, KON2, null, n1);
  clash('09:47', L3, null, NEV('tarnopol', 1), null, { ...e1, men: [750, 200] });
  clash('09:47', L2, null, NEV('tarnopol', 3), null, { ...e1, men: [800, 210] });
  clash('09:47', RAZ3, null, CG('24-1'), null, { ...e1, men: [1250, 160] });
  clash('09:47', B('25e', 1), null, KON1, null, { ...e1, men: [330, 1550] });
  clash('09:47', B('25e', 2), null, KON2, null, { ...e1, men: [330, 1200] });
  for (const id of [L3, L2, RAZ3, B('25e', 1), B('25e', 2)]) go(id, '09:48', null, 90, { state: 'engaged', src: MIK, confidence: E });
  // the defenders of the northern and middle flèches are spent and go to the rear; Konovnitsyn's men give ground
  // (the Vilna battalions, rallied behind the southern flèche, go first: up the lane, now empty, and round the
  // north of the wood tongue)
  toRear(NEV('vilna', 3), '09:36', '09:56', [LANE_S, [5170, 6110], TIP]);
  toRear(NEV('vilna', 1), '09:38', '09:58', [LANE_S, [5170, 6110], TIP]);
  toRear(NEV('tarnopol', 3), '09:48', '10:08', [[5200, 6180]], { morale: 35 });
  toRear(CG('24-1'), '09:49', '10:12', [[5260, 6250]], { morale: 30 });
  toRear(NEV('tarnopol', 1), '09:51', '10:15', [[5100, 6080], [5300, 6200]], { morale: 35 });
  mv(KON1, '09:48', '09:56', [[5070, 6445]], 265, { state: 'engaged', morale: 60, src: MIK, confidence: E }, { src: MIK });
  mv(KON2, '09:48', '09:56', [[5080, 6545]], 265, { state: 'engaged', morale: 60, src: MIK, confidence: E }, { src: MIK });
  go(L3, '09:55', HOLD_N1, 90, { state: 'engaged', src: MIK, confidence: E });
  go(L2, '09:55', HOLD_N2, 90, { state: 'engaged', src: MIK, confidence: E });
  go(RAZ3, '09:55', HOLD_M, 90, { state: 'engaged', src: MIK, confidence: E });
  go(B('25e', 1), '09:55', HOLD_S1, 90, { state: 'engaged', src: MIK, confidence: E });
  go(B('25e', 2), '09:55', HOLD_S2, 90, { state: 'engaged', src: MIK, confidence: E });

  // ---- 09:30-10:10 Bagration's general counter-attack with the 2nd Grenadier Division; Bagration is wounded
  mv(GR(1), '09:30', '09:58', [[5572, 5470], [5572, 5700], [5330, 5880], [5050, 5990]], 255, { state: 'marching', src: MIK, note: 'Bagration leads the 2nd Grenadier Division in a general counter-attack' }, { src: MIK });
  mv(GR(2), '09:40', '10:04', [[5520, 5800], [5400, 5960], [5220, 6140], [5100, 6250]], 255, { state: 'marching', src: MIK, confidence: E }, { src: MIK });
  clash('10:01', L3, null, GR(1), [4965, 6000], { src: MIK, note: [undefined, 'The grenadiers reach the northern flèche'] });
  clash('10:05', RAZ3, null, GR(2), [5065, 6245], { src: MIK, confidence: E });
  clash('10:02', B('25e', 1), null, KON1, [4970, 6460], { src: MIK, confidence: E });
  go(GR(1), '10:05', null, null, { meleeWith: [L3], src: MIK, note: 'Bagration is struck in the leg by a shell fragment and carried from the field; the attack loses heart' });
  clash('10:09', L3, null, GR(1), null, { ...e1, men: [600, 1350] });
  clash('10:11', RAZ3, null, GR(2), null, { ...e1, men: [1050, 1400] });
  clash('10:09', B('25e', 1), null, KON1, null, { ...e1, men: [270, 1300] });
  go(L2, '10:02', null, null, { state: 'engaged', src: MIK, confidence: E });
  go(B('25e', 2), '10:02', null, null, { state: 'engaged', src: MIK, confidence: E });
  go(L3, '10:10', HOLD_N1, 90, { state: 'engaged', src: MIK, confidence: E, note: 'The flèches remain in French hands' });
  go(RAZ3, '10:12', HOLD_M, 90, { state: 'engaged', src: MIK, confidence: E });
  go(B('25e', 1), '10:10', HOLD_S1, 90, { state: 'engaged', src: MIK, confidence: E });

  // ---- 10:10-10:40 Konovnitsyn brings the 2nd Army back behind the Semyonovka ravine to Semyonovskoye
  const line: [string, string, Vec][] = [
    [GR(1), '10:11', [5300, 5880]], [GR(2), '10:13', [5400, 5975]], [GR(3), '10:14', [5490, 6060]],
    [KON1, '10:15', [5600, 6110]], [KON2, '10:11', [5720, 6130]],
  ];
  line.forEach(([id, t, p], i) => mv(id, t, '10:40', id === KON2 ? [[5180, 6300], [5300, 6190], p] : id === KON1 ? [[5050, 6250], p] : [p], 225, { state: 'holding', src: MIK, confidence: E, note: i === 0 ? 'Konovnitsyn takes command and brings the 2nd Army back behind the Semyonovka ravine' : undefined }, { state: id === GR(3) ? 'marching' : 'rallying', src: MIK }));
}

// ---------------------------------------------------------------------------------------------- out of the wood
/**
 * Units allowed inside a wood polygon in this phase, until the given time: those that start it in the wood edge
 * behind the southern flèche, and the rest of Davout's 4th and 5th Divisions, which spent the first attacks in and
 * along the Utitsa wood, coming out of it (see `leaveWood`). Filled in as the phase is authored.
 */
export const PHASE2_WOOD_EXITS: Record<string, string> = {};

/** Units allowed in a wood in this phase: those leaving the Utitsa wood, and the rest of V Corps still on the forest road. */
export function phase2Woods(): WoodAllowance[] {
  return [
    ...Object.entries(PHASE2_WOOD_EXITS).map(([id, until]) => ({ match: id, until, why: 'leaving the Utitsa wood' })),
    { match: /^fr-v-/, until: '08:30', why: 'the rest of V Corps coming out of the forest by the Old Smolensk road' },
  ];
}

/**
 * 08:00-08:25 the battalions of Compans' and Dessaix's divisions not yet in the fight, and their guns, leave the
 * Utitsa wood. Compans' (5th) Division re-forms on the open ground between the wood edge and Friant's division,
 * west of the flèches; Dessaix's (4th) Division, Dessaix wounded, on the open ground west of the wood, where it
 * stands as Davout's reserve. The sources put the 4th and 5th Divisions in and along the wood for the first
 * attacks and the later attacks across the open ground before the flèches; where the uncommitted battalions
 * stood meanwhile they do not say ('estimated').
 */
function leaveWood(c: Ctx): void {
  const { mv } = c;
  const out = (id: string, t0: string, t1: string, path: Vec[], note?: string) => {
    mv(id, t0, t1, path, 90, { state: 'holding', src: MIK, confidence: E, note }, { state: 'marching', src: MIK });
    PHASE2_WOOD_EXITS[id] = t1;
  };
  // Compans: three files of battalions, x 3980 / 3890 / 3800, rows from the north; the deepest slots fill first
  out(B('111e', 1), '08:00', '08:10', [[3830, 6800], [3800, 6545]], "The uncommitted battalions of Compans' division come out of the wood and re-form in the open west of the flèches");
  out(B('111e', 2), '08:01', '08:11', [[3840, 6850], [3800, 6608]]);
  out(B('111e', 3), '08:02', '08:12', [[3850, 6900], [3800, 6671]]);
  out(B('25e', 3), '08:00', '08:09', [[4120, 6720], [3890, 6545]]);
  out(B('25e', 4), '08:01', '08:10', [[4120, 6790], [3890, 6608]]);
  out(B('25e', 5), '08:02', '08:11', [[4120, 6860], [3890, 6671]]);
  out(B('57e', 4), '08:10', '08:18', [[4150, 6700], [3980, 6545]]);
  out(B('57e', 5), '08:11', '08:19', [[4160, 6760], [3980, 6608]]);
  out(B('57e', 1), '08:08', '08:20', [[4250, 6880], [4080, 6750], [3980, 6671]]);
  out(B('57e', 2), '08:10', '08:22', [[4250, 6960], [4000, 6800], [3890, 6730]]);
  out(B('57e', 3), '08:12', '08:24', [[4250, 7040], [3920, 6830], [3800, 6730]]);
  out(B('25e', 'art'), '08:10', '08:22', [[3800, 6900], [3640, 6800], [3610, 6650]]);
  out('fr-i-5div-art', '08:04', '08:16', [[3700, 6880], [3700, 6670]]);
  // Dessaix: west through the wood to the open ground beyond its west edge
  out('fr-i-4div-art', '08:00', '08:16', [[3300, 7150], [2740, 7100]], "Dessaix's division, Dessaix wounded, comes back out of the wood to the open ground west of it as Davout's reserve");
  out(B('108e', 4), '08:04', '08:18', [[3400, 7190], [2880, 7110]]);
  out(B('108e', 5), '08:05', '08:19', [[3400, 7230], [2880, 7180]]);
  out(B('108e', 1), '08:06', '08:17', [[3400, 7040], [2970, 7040]]);
  out(B('108e', 2), '08:07', '08:18', [[3400, 7100], [2970, 7110]]);
  out(B('108e', 3), '08:08', '08:19', [[3400, 7170], [2970, 7180]]);
  out(B('85e', 3), '08:09', '08:20', [[3450, 7060], [3060, 7040]]);
  out(B('85e', 4), '08:10', '08:21', [[3450, 7120], [3060, 7110]]);
  out(B('85e', 5), '08:11', '08:22', [[3450, 7190], [3060, 7180]]);
  out(B('108e', 'art'), '08:12', '08:24', [[3450, 7250], [3150, 7110]]);
  out(B('85e', 'art'), '08:14', '08:26', [[3450, 7280], [3240, 7110]]);
}

// ---------------------------------------------------------------------------------------------- the Kurgan battery
function kurgan(c: Ctx): void {
  const { go, mv, clash, w } = c;
  const { b, g } = w;
  const red = g.at('raevsky');
  // 09:00-09:45 Eugène's guns; Morand's guns move up; the jäger before the battery fall back on it
  for (const id of ['fr-iv-art', 'fr-iv-13div-art']) b.hold(id, '09:00', { state: 'engaged', src: ML });
  mv('fr-i-1div-art', '09:10', '09:25', [[4470, 4280]], 100, { state: 'engaged', src: ML, confidence: E }, { src: ML });
  mv(PASKJ, '09:30', '09:42', [[4830, 4400]], 255, { state: 'engaged', formation: 'column', src: ML, confidence: E, note: 'The jäger before the battery fall back as Morand advances' }, { formation: 'column', src: ML });
  // Bonamy's 30e leads; the 13e Léger and the 17e follow on its right and left and lag behind
  mv(B('30e', 2), '09:30', '09:46', [[4110, 4675], [4500, 4675], [4640, 4640]], 85, { state: 'marching', src: ML, note: "Bonamy's 30e Ligne leads Morand's attack on the Kurgan battery" }, { src: ML });
  mv(B('30e', 1), '09:34', '09:48', [[4110, 4700], [4420, 4700], [4560, 4570], [4650, 4545]], 70, { state: 'marching', src: ML }, { src: ML });
  mv(B('30e', 5), '09:30', '09:46', [[4130, 4475], [4500, 4470]], 85, { state: 'engaged', src: ML, confidence: E }, { src: ML });
  mv(B('30e', 4), '09:36', '09:50', [[4130, 4475], [4400, 4470]], 85, { state: 'engaged', src: ML, confidence: E }, { src: ML });
  mv(B('30e', 3), '09:38', '09:52', [[4110, 4680], [4520, 4640]], 85, { state: 'engaged', src: ML, confidence: E }, { src: ML });
  mv('fr-i-1div-1bde', '09:40', '09:58', [[4420, 4800]], 80, { state: 'engaged', src: ML, confidence: E }, { src: ML });
  mv('fr-i-1div-2bde', '09:40', '09:58', [[4300, 4570]], 80, { state: 'engaged', src: ML, confidence: E }, { src: ML });
  // 09:49-09:57 the 30e storms the battery
  clash('09:49', B('30e', 2), [4690, 4630], KURGAN_ART, null, { src: MLY, note: ['The 30e storms the Kurgan battery with the bayonet', 'The gunners fight at their guns'] });
  clash('09:50', B('30e', 1), [4700, 4535], PASKJ, [4790, 4480], { src: MLY, confidence: E });
  clash('09:57', B('30e', 2), null, KURGAN_ART, null, { src: MLY, confidence: E, men: [330, 180] });
  clash('09:57', B('30e', 1), null, PASKJ, null, { src: MLY, confidence: E, men: [340, 1500] });
  mv(KURGAN_ART, '09:58', '10:08', [[5000, 4580], [5250, 4520]], 260, { state: 'rallying', morale: 25, src: MLY, confidence: E }, { state: 'rallying', src: MLY });
  mv(PASKJ, '09:58', '10:06', [[5150, 4560]], 255, { state: 'wavering', morale: 40, src: MLY, confidence: E }, { state: 'wavering', src: MLY });
  go(B('30e', 2), '10:00', red, 90, { state: 'engaged', src: MLY, note: 'The battery is in French hands' });
  go(B('30e', 1), '10:01', [4760, 4530], 80, { state: 'engaged', src: MLY, confidence: E });
  mv(B('30e', 3), '09:58', '10:06', [[4680, 4440]], 70, { state: 'engaged', src: MLY, confidence: E });

  // ---- 10:00-10:27 Yermolov's counter-attack
  mv(UFA, '09:58', '10:11', [[5300, 4250], [5050, 4500], [4880, 4510]], 250, { state: 'marching', src: MY, note: 'Yermolov, riding by, leads the 3rd Battalion of the Ufa Regiment at the battery' }, { src: MY });
  mv(JAG19, '09:58', '10:11', [[4720, 4250], [4700, 4320]], 180, { state: 'marching', formation: 'column', src: MY, note: 'The 19th and 40th Jäger join the counter-attack' }, { formation: 'column', src: MY });
  mv(PASK1, '10:03', '10:11', [[4870, 4650]], 270, { state: 'marching', src: MY, confidence: E }, { src: MY });
  clash('10:12', UFA, [4850, 4515], B('30e', 1), null, { src: MY, note: ['The Ufa battalion and the jäger storm back into the battery with the bayonet', undefined] });
  clash('10:12', JAG19, [4700, 4350], B('30e', 3), null, { src: MY, confidence: E });
  clash('10:12', PASK1, [4850, 4650], B('30e', 2), null, { src: MY, confidence: E, note: ["Paskevich's regiments fall on the flank", 'Bonamy is taken, wounded by many bayonet thrusts'] });
  clash('10:19', UFA, null, B('30e', 1), null, { src: MY, confidence: E, men: [1650, 120] });
  clash('10:19', JAG19, null, B('30e', 3), null, { src: MY, confidence: E, men: [1550, 180] });
  clash('10:19', PASK1, null, B('30e', 2), null, { src: MY, confidence: E, men: [1750, 110] });
  // 10:20-10:34 the remnant of the 30e is driven back down the slope; Morand's other brigades fall back with it
  const r30: [string, Vec][] = [[B('30e', 1), [4250, 4640]], [B('30e', 2), [4250, 4720]], [B('30e', 3), [4260, 4560]], [B('30e', 4), [4260, 4480]], [B('30e', 5), [4330, 4400]]];
  for (const [id, p] of r30) mv(id, '10:20', '10:34', [p], 85, { state: 'rallying', morale: 25, src: MLY, confidence: E, men: Math.min(b.last(id)!.men, 260) }, { state: 'wavering', src: MLY });
  mv('fr-i-1div-1bde', '10:22', '10:34', [[4250, 4840]], 80, { state: 'holding', morale: 60, src: ML, confidence: E }, { src: ML });
  mv('fr-i-1div-2bde', '10:20', '10:28', [[4150, 4600]], 80, { state: 'holding', morale: 60, src: ML, confidence: E }, { src: ML });
  // the Russians re-occupy the battery; Likhachev's 24th Division takes it over
  go(UFA, '10:20', null, null, { state: 'engaged', src: MY, confidence: E });
  go(JAG19, '10:20', null, null, { state: 'engaged', src: MY, confidence: E });
  go(PASK1, '10:20', null, null, { state: 'engaged', src: MY, confidence: E });
  go(UFA, '10:27', red, 270, { state: 'engaged', src: MY, note: 'The battery is retaken' });
  go(JAG19, '10:30', [4630, 4460], 270, { formation: 'open-order', state: 'engaged', src: MY, confidence: E });
  go(PASK1, '10:30', [4900, 4680], 270, { state: 'engaged', src: MY, confidence: E });
  // the Ufa battalion holds the battery; its wrecked company re-forms behind the 26th Division (re-armed in phase 3)
  mv(UFA, '10:32', '10:38', [[4850, 4600]], 270, { state: 'holding', src: MY, confidence: E });
  mv(PASK1, '10:32', '10:38', [[4940, 4720]], 270, { state: 'holding', src: MY, confidence: E });
  mv('ru-vi-24div-2bde', '10:20', '10:50', [[5250, 4380], [5070, 4380]], 260, { state: 'holding', src: MIK, confidence: E, note: "Likhachev's 24th Division takes over the defence of the battery" }, { src: MIK });
}

// ---------------------------------------------------------------------------------------------- Eugène's support
function eugene(c: Ctx): void {
  const { mv, w } = c;
  // Gérard's division crosses the Kolocha behind Morand by the western bridge and forms on his right
  const gPath: Vec[] = [[2900, 4100], [3150, 4100], [3500, 4110], [3800, 4170], w.g.at('kolocha-bridge-w'), [3920, 4600], [3980, 4880]];
  const ger: [string, string, string, Vec][] = [
    ['fr-i-3div-3bde', '09:00', '09:45', [4380, 5040]],
    ['fr-i-3div-2bde', '09:07', '09:52', [4250, 5000]],
    ['fr-i-3div-1bde', '09:14', '09:59', [4120, 4960]],
  ];
  for (const [id, t0, t1, to] of ger) mv(id, t0, t1, [...gPath, to], 90, { state: 'holding', src: ML, confidence: E, note: id === 'fr-i-3div-3bde' ? "Gérard's division crosses the Kolocha and forms on Morand's right" : undefined }, { src: ML });
  // Broussier's division crosses after it by the eastern bridge and stands in reserve behind Morand
  const bPath: Vec[] = [[3650, 4050], [3950, 4060], [4020, 4120], w.g.at('kolocha-bridge-e'), [4050, 4450]];
  const bro: [string, string, string, Vec][] = [
    ['fr-iv-14div-1bde', '09:40', '10:20', [3990, 4820]],
    ['fr-iv-14div-2bde', '10:00', '10:40', [3980, 4620]],
  ];
  for (const [id, t0, t1, to] of bro) mv(id, t0, t1, [...bPath, to], 90, { state: 'holding', src: ML, confidence: E, note: id === 'fr-iv-14div-1bde' ? "Broussier's division crosses the Kolocha in support" : undefined }, { src: ML });
}

// ---------------------------------------------------------------------------------------------- Utitsa
function utitsa(c: Ctx): void {
  const { go, mv, w } = c;
  const { b } = w;
  // the rest of V Corps comes out of the forest and deploys in the clearing before Utitsa
  const dep: [string, string, string, Vec, number][] = [
    ['fr-v-16div-art', '08:00', '08:25', [5620, 7960], 75],
    ['fr-v-art', '08:00', '08:30', [5900, 7900], 75],
    ['fr-v-18div-1bde', '08:00', '08:30', [5250, 8380], 70],
    ['fr-v-18div-2bde', '08:00', '08:32', [5080, 8440], 70],
    ['fr-v-18div-art', '08:00', '08:40', [5340, 8010], 75],
    ['fr-v-cav-19bde', '08:00', '08:45', [4900, 8560], 70],
    ['fr-v-cav-18bde', '08:00', '08:45', [4760, 8610], 70],
  ];
  for (const [id, t0, t1, to, f] of dep) {
    const arty = b.node(id).arm === 'artillery';
    mv(id, t0, t1, [to], f, { state: arty ? 'engaged' : 'holding', src: MIK, confidence: E }, { src: OFR });
  }
  // 08:30-09:00 the 16th Division attacks Utitsa; Shakhovsky's jäger fire the village and fall back to the kurgan
  mv('fr-v-16div-1bde', '08:30', '08:52', [[5700, 8130], [5850, 8090]], 75, { state: 'engaged', src: MIK, note: "Poniatowski's 16th Division attacks Utitsa" }, { src: MIK });
  mv('fr-v-16div-2bde', '08:32', '08:55', [[5600, 8250], [5780, 8330]], 75, { state: 'engaged', src: MIK, confidence: E }, { src: MIK });
  b.hold(SHAKH, '08:40', { state: 'engaged', src: MIK });
  mv(SHAKH, '08:50', '09:05', [[6320, 7960]], 235, { state: 'engaged', src: MIK, note: 'The jäger set Utitsa on fire and fall back on the kurgan' }, { state: 'marching', src: MIK });
  // Karpov's Cossacks draw back east, clear of the Polish columns and short of the wood
  mv('ru-karpov', '08:50', '09:15', [[6560, 8250]], 250, { state: 'holding', src: MIK, confidence: E }, { src: ORU });
  mv('fr-v-16div-1bde', '09:05', '09:20', [[6100, 8080]], 55, { state: 'engaged', src: MIK, confidence: E, note: 'Beyond the burning village, facing the kurgan' }, { src: MIK });
  mv('fr-v-16div-2bde', '09:08', '09:25', [[5950, 8340], [6100, 8280]], 50, { state: 'engaged', src: MIK, confidence: E }, { src: MIK });
  mv('fr-v-cav-20bde', '09:00', '09:20', [[5700, 8480]], 60, { state: 'holding', src: MIK, confidence: E }, { src: OFR });
  // Tuchkov, weakened by Konovnitsyn's departure, closes up on the kurgan with the 1st Grenadier Division
  mv('ru-iii-1grdiv-1bde', '08:20', '08:45', [[6650, 7600]], 235, { state: 'holding', src: MIK, confidence: E, note: "Tuchkov closes up on the kurgan with Stroganov's 1st Grenadier Division" }, { src: MIK });
  mv('ru-iii-1grdiv-2bde', '08:22', '08:48', [[6720, 7860]], 235, { state: 'holding', src: MIK, confidence: E }, { src: MIK });
  b.hold('ru-iii-3div-art', '09:00', { state: 'engaged', src: MIK });
  go('fr-v-16div-art', '09:00', null, null, { state: 'engaged', src: MIK, note: 'The Polish guns open on the kurgan; an artillery duel follows' });
}

// ---------------------------------------------------------------------------------------------- reserves
function reserves(c: Ctx): void {
  const { mv, w } = c;
  // Friant's division comes up behind the great batteries opposite the flèches
  FRIANT.forEach((id, i) => mv(id, `10:${10 + i * 4}`, `10:${30 + i * 4}`, [[3850, 6200 + i * 130]], 90, { state: 'holding', src: MIK, confidence: E, note: i === 0 ? "Friant's division is brought up behind the flèches" : undefined }, { src: MIK }));
  // Junot's VIII Corps moves up into the ground Ney's corps has left
  const ju: [string, Vec][] = [['fr-viii-23div-1bde', [3300, 5560]], ['fr-viii-23div-2bde', [3300, 5705]], ['fr-viii-24div-bde', [3300, 5845]]];
  ju.forEach(([id, p], i) => mv(id, `10:${30 + i * 6}`, `10:${50 + i * 4}`, [[2780, 5860], p], 95, { state: 'holding', src: MIK, confidence: E, note: i === 0 ? "Junot's VIII Corps is ordered forward to close the gap between Davout and Poniatowski" : undefined }, { src: MIK }));

  // Baggovut's II Corps leaves the right wing for the left by the road behind the line (its guns follow later).
  // Foord has it ordered off about 07:30 and arriving about 9 a.m.; Mikaberidze has the order about 9. Both put the
  // 4th Division in reserve behind Semyonovskoye and the 17th with Tuchkov at Utitsa before Semyonovskoye falls and
  // before the Poles' attack on the Utitsa kurgan about 11:30. The corps marches at a normal pace (about 70 m a
  // minute) from the order at 09:15, so the 4th Division stands behind Semyonovskoye by 10:35 and the 17th at the
  // edge of the wood beside the Utitsa kurgan by 11:00 ('reconstructed' times, between the two accounts).
  const road: Vec[] = [[7280, 1200], [7280, 2350], [7310, 3300], [7300, 4150]];
  /** the 4th Division: down the road, then south-west behind the Guard and west to the ground behind Semyonovskoye */
  const road4: Vec[] = [...road, [7100, 4350], [7050, 5000], [7060, 5650], [6700, 5700]];
  /** the 17th Division: down the road and on south behind the line to Tuchkov at Utitsa */
  const road17: Vec[] = [...road, [7360, 4400], [7360, 5500], [7350, 6600], [7330, 6950], [7200, 7050]];
  const len = (pts: Vec[]) => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);
  const onto = (id: string, t0: string, t1: string, s: number) => {
    const { p } = along(road, s);
    mv(id, t0, t1, [p], 180, { state: 'marching', formation: 'column', src: MIK, confidence: E, }, { formation: 'column', src: MIK });
  };
  // the jäger brigades go round the south end of their gun lines
  mv('ru-ii-4div-3bde', '09:10', '09:22', [[6940, 2490], [7280, 2500]], 180, { state: 'marching', formation: 'column', src: MIK, confidence: E, note: "Kutuzov orders Baggovut's II Corps from the right wing to the left" }, { formation: 'column', src: MIK });
  onto('ru-ii-4div-2bde', '09:15', '09:22', 1160);
  onto('ru-ii-4div-1bde', '09:15', '09:23', 1030);
  w.columnMarch(road4, '09:25', '10:17', [['ru-ii-4div-3bde', 1300], ['ru-ii-4div-2bde', 1160], ['ru-ii-4div-1bde', 1030]], len(road4) - 1300, { state: 'marching', formation: 'column', confidence: E, src: MF }, { src: MF });
  // the 4th Division forms behind Semyonovskoye, two brigades in front, the 1st behind (spots 'estimated')
  const d4: [string, string, Vec[]][] = [
    ['ru-ii-4div-3bde', '10:18', [[6400, 5640], [6100, 5560]]],
    ['ru-ii-4div-2bde', '10:20', [[6400, 5700], [6100, 5740]]],
    ['ru-ii-4div-1bde', '10:22', [[6500, 5680], [6280, 5650]]],
  ];
  for (const [id, t0, path] of d4) {
    const t1 = `10:${String(Number(t0.slice(3)) + 12)}`;
    mv(id, t0, t1, path, 250, { state: 'holding', formation: 'column', src: MF, confidence: E, note: id === 'ru-ii-4div-3bde' ? "Eugen of Württemberg's 4th Division forms in reserve behind Semyonovskoye" : undefined }, { formation: 'column', src: MF });
  }
  mv('ru-ii-17div-3bde', '09:22', '09:34', [[6920, 1780], [7280, 1760]], 180, { state: 'marching', formation: 'column', src: MIK, confidence: E }, { formation: 'column', src: MIK });
  onto('ru-ii-17div-2bde', '09:27', '09:34', 420);
  onto('ru-ii-17div-1bde', '09:27', '09:35', 290);
  w.columnMarch(road17, '09:36', '10:48', [['ru-ii-17div-3bde', 560], ['ru-ii-17div-2bde', 420], ['ru-ii-17div-1bde', 290]], len(road17) - 560, { state: 'marching', formation: 'column', confidence: E, src: MF }, { src: MF });
  // Olsufiev's 1st and 2nd Brigades close up behind Tuchkov's grenadiers; the 3rd (the 30th and 48th Jäger) goes
  // on into the edge of the wood east of the Utitsa kurgan and waits there in open order (phase 3: it breaks out
  // of the wood on the Poles' flank)
  mv('ru-ii-17div-1bde', '10:49', '10:58', [[7000, 7130]], 240, { state: 'holding', formation: 'column', src: MF, confidence: E }, { formation: 'column', src: MF });
  mv('ru-ii-17div-2bde', '10:49', '10:56', [[7130, 7250]], 240, { state: 'holding', formation: 'column', src: MF, confidence: E }, { formation: 'column', src: MF });
  mv(D17J, '10:49', '10:56', [[7080, 7400], [7010, 7680]], 250, { state: 'holding', formation: 'column', src: MF, confidence: E, note: "Olsufiev's 17th Division reaches Tuchkov at Utitsa; its jäger go into the edge of the wood beside the kurgan" }, { formation: 'column', src: MF });
  c.go(D17J, '10:57', null, 250, { formation: 'open-order', state: 'holding', src: MF, confidence: E });
  mv(D17J, '10:57', '11:00', [D17J_WOOD], 250, { state: 'holding', formation: 'open-order', src: MF, confidence: E }, { formation: 'open-order', src: MF });
  // Guard regiments sent towards Semyonovskoye
  mv('ru-v-gddiv-2bde', '10:15', '11:00', [[6400, 5050], [6000, 5130], [5850, 5200], [5800, 5420]], 250, { state: 'marching', src: MIK, confidence: E, note: 'The Izmailovsky and Lithuanian Guard regiments are sent to Semyonovskoye' }, { src: MIK });
  mv('ru-lg-finland', '10:20', '11:00', [[6450, 5380], [6320, 5420]], 250, { state: 'marching', src: MIK, confidence: E }, { src: MIK });
  // Duka's second brigade stands behind Semyonovskoye
}

// ---------------------------------------------------------------------------------------------- events
function events(c: Ctx): void {
  const { b } = c.w;
  b.event('08:00', "Third attack on the flèches: Ney sends Ledru's division against the northern and middle flèches with Razout's division in support, Davout the last fresh battalions of Compans' division against the southern; Marchand's Württembergers follow on the left. Bagration calls Konovnitsyn's 3rd Division from Tuchkov's corps.", [L3, L2, L24, RAZ2, B('61e', 4), B('61e', 5), WUR, KON1, KON2], 'reconstructed', MIK);
  b.event('08:21', 'The French storm all three flèches and fight hand to hand with Neverovsky\'s battalions and the gunners; by about 08:30 the flèches are theirs again.', [L3, L2, L24, B('61e', 4), B('61e', 5), NEV('odessa', 1), NEV('odessa', 3), NEV('vilna', 1), NEV('vilna', 3), ART_M], 'reconstructed', MIK);
  b.event('08:30', "Poniatowski attacks Utitsa. Shakhovsky's jäger set the village on fire and fall back on the kurgan, where Tuchkov stands with the 1st Grenadier Division; an artillery duel follows.", ['fr-v-16div-1bde', 'fr-v-16div-2bde', SHAKH, 'ru-iii-1grdiv-1bde'], 'reconstructed', MIK);
  b.event('08:52', "Konovnitsyn's 3rd Division and Neverovsky's Tarnopol Regiment counter-attack with the bayonet and retake the flèches; the French are thrown back to their guns.", [KON1, KON2, NEV('tarnopol', 1), NEV('tarnopol', 3), CG('24-1'), L3, L2, L24, B('61e', 4), B('61e', 5)], 'reconstructed', MIK);
  b.event('08:55', "Duka's cuirassiers charge the French north of the flèches. Murat, nearly taken, escapes into a square of the Württemberg infantry; the cuirassiers twice pull up short of the square under its fire and go back across the Semyonovka.", [DUKA1, WUR], 'reconstructed', MIK);
  b.event('09:00', "Eugène's guns open on the Kurgan battery; Gérard's and then Broussier's divisions cross the Kolocha below Borodino to support Morand.", ['fr-iv-art', 'fr-i-3div-1bde', 'fr-iv-14div-1bde'], 'reconstructed', ML);
  b.event('09:15', "Kutuzov orders Baggovut's II Corps from the quiet right wing to the left; the 4th Division marches first, the 17th follows.", ['ru-ii-4div-1bde', 'ru-ii-17div-1bde'], 'reconstructed', MIK);
  b.event('10:30', "Eugen of Württemberg's 4th Division of Baggovut's corps comes up into reserve behind Semyonovskoye.", ['ru-ii-4div-1bde', 'ru-ii-4div-3bde'], 'reconstructed', MF);
  b.event('10:50', "Olsufiev's 17th Division reaches Tuchkov at Utitsa: two brigades close up behind the grenadiers, the 30th and 48th Jäger go into the wood beside the kurgan.", ['ru-ii-17div-1bde', D17J], 'reconstructed', MF);
  b.event('09:40', 'Ney and Davout storm the flèches a fourth time and take them.', [L3, L2, RAZ3, B('25e', 1), B('25e', 2), NEV('tarnopol', 1), KON1, KON2], 'reconstructed', MIK);
  b.event('09:49', "Morand's division attacks the Kurgan battery. Bonamy's 30e Ligne, far ahead of the rest, storms it with the bayonet and takes the guns.", [B('30e', 1), B('30e', 2), KURGAN_ART, PASKJ], 'documented', MLY);
  b.event('10:01', "Bagration leads the 2nd Grenadier Division and the remnants of his army in a general counter-attack on the flèches. He is struck in the left leg by a shell fragment and carried from the field (the accounts put the wound anywhere between 9 and 11 a.m.); he dies of it on 24 September. The attack falters.", [GR(1), GR(2), KON1, RAZ2], 'reconstructed', MIK);
  b.event('10:12', "Yermolov, passing on his way to the left, rallies the troops behind the battery and leads the 3rd Battalion of the Ufa Regiment and the 19th and 40th Jäger back into it with the bayonet while Paskevich's regiments fall on the flanks. The 30e is destroyed; Bonamy is taken, wounded by many bayonet thrusts. Kutaisov, chief of the 1st Army's artillery, is killed.", [UFA, JAG19, PASK1, B('30e', 1), B('30e', 2), B('30e', 3)], 'documented', MY);
  b.event('10:15', 'Konovnitsyn takes command of the 2nd Army and withdraws it behind the Semyonovka ravine to Semyonovskoye. The flèches remain in French hands.', [GR(1), KON1, NEV('tarnopol', 1), NEV('odessa', 1)], 'reconstructed', MIK);
  b.event('10:15', "Kutuzov sends the Izmailovsky, Lithuanian and Finland Guard regiments towards Semyonovskoye. Likhachev's 24th Division takes over the Kurgan battery.", ['ru-v-gddiv-2bde', 'ru-lg-finland', 'ru-vi-24div-2bde'], 'reconstructed', MIK);
  b.event('10:30', "Friant's division is brought up behind the flèches and Junot's Westphalian corps is ordered forward to close the gap between Davout and Poniatowski.", [...FRIANT, 'fr-viii-23div-1bde'], 'reconstructed', MIK);
}

export function phase2(w: Borodino): void {
  const c = ctx(w);
  fleches(c);
  leaveWood(c);
  kurgan(c);
  eugene(c);
  utitsa(c);
  reserves(c);
  events(c);
  w.b.holdAll('11:00');
}

/** Phase 2 adds no new rolled-up parents (phase 1 already lists every parent whose children are all tracked). */
export const PHASE2_ROLLUPS: string[] = [];
