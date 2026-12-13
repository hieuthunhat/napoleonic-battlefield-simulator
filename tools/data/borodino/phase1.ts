/**
 * Phase 1, 05:30-08:00: both armies at dawn; the French great batteries open on the flèches; Delzons storms
 * Borodino village, the 106e crosses the Kolocha bridge after the Life Guard Jäger and is thrown back by the
 * Russian jäger regiments; Davout's first attack on the southern flèche (Compans) and the second attack, with
 * Ney's III Corps, on the northern and southern flèches, both thrown out by Vorontsov's grenadiers and
 * Neverovsky's counter-attack; Morand's division crosses the Kolocha to face the Raevsky redoubt; Poniatowski's
 * V Corps marches up the Old Smolensk road to Utitsa.
 *
 * Narrative and times: Mikaberidze (2007) unless a keyframe says otherwise; Borodino village also after Labaume.
 * Exact clock times in this phase are approximate in every account ("about six", "towards seven"); they are
 * marked 'reconstructed'. Positions of units the sources only place by sector are 'estimated'.
 */
import type { Confidence } from '../../../src/data/schema';
import type { WoodAllowance } from '../lib/woods';
import { ESTIMATED } from '../lib/builder';
import { along, local, type Vec } from '../lib/geo';
import { OLD_SMOLENSK_ROAD, src, type Borodino, type Dep } from './common';

const E = ESTIMATED;
const MIK = src('mik');
const ML = src('mikLab');
const OFR = src('mikOobFr');
const ORU = src('mikOobRu');

// ---------------------------------------------------------------------------------------------- ids
const J = (n: number) => `ru-lg-jager-${n}`;
const F106 = (n: number | 'art') => `fr-106e-${n}`;
const R92 = 'fr-iv-13div-2bde-92e';
const HUARD = 'fr-iv-13div-1bde';
const JAG1 = 'ru-iv-11div-3bde'; // 1st and 33rd Jäger
const JAG19 = 'ru-vi-24div-3bde'; // 19th and 40th Jäger (Vuich)
const B = (reg: string, n: number | 'art') => `fr-${reg}-${n}`;
const CG = (s: string) => `ru-cg-${s}`;
const NEV = (reg: string, n: 1 | 3) => `ru-${reg}-${n}`;
/** Ledru's brigades in the order they march off (the southernmost first). */
const LEDRU = ['fr-iii-10div-3bde', 'fr-iii-10div-2bde', 'fr-iii-10div-1bde'];
const ART_N = 'ru-2wa-art-23'; // in the northern flèche
const ART_M = 'ru-viii-2cgdiv-art'; // in the middle flèche
const ART_S = 'ru-2wa-art-26'; // in the southern flèche

/** The French great batteries against the flèches (some 100 guns: Guard, I and III Corps reserve artillery). */
export const GREAT_BATTERIES = ['fr-iii-art', 'fr-guard-art-foot', 'fr-i-art', 'fr-guard-art-horse'];

// ---------------------------------------------------------------------------------------------- Russians
function russians(w: Borodino): void {
  const g = w.g;
  const deps: Dep[] = [];
  const add = (id: string, pos: Vec, facing: number, formation: Dep['formation'], extra: Partial<Dep> = {}) =>
    deps.push({ id, pos, facing, formation, morale: 80, ...extra });
  const est = { confidence: E, src: ORU };

  // Platov's Cossacks on the extreme right, towards Maslovo and the Moskva
  add('ru-platov-sep', [7450, 650], 270, 'column', est);
  add('ru-platov-1bde', [7700, 650], 270, 'column', est);
  add('ru-platov-2bde', [7950, 650], 270, 'column', est);
  add('ru-platov-3bde', [7550, 900], 270, 'column', est);
  add('ru-platov-5bde', [7800, 900], 270, 'column', est);
  add('ru-platov-art', [8100, 900], 270, 'battery', est);
  // Uvarov's I Cavalry Corps behind the right
  add('ru-1cav-1bde', [7700, 1450], 270, 'column', est);
  add('ru-1cav-2bde', [7700, 1650], 270, 'column', est);
  add('ru-1cav-3bde', [7700, 1880], 270, 'column', est);
  add('ru-1cav-art', [7950, 1650], 270, 'battery', est);
  // Baggovut's II Corps on the right, behind the Kolocha by Maslovo
  add('ru-ii-17div-1bde', [7180, 1250], 280, 'column', { src: ORU, note: "Baggovut's II Corps on the right wing, beyond the Kolocha towards Maslovo" });
  add('ru-ii-17div-2bde', [7180, 1480], 280, 'column', { src: ORU });
  add('ru-ii-17div-3bde', [6900, 1360], 280, 'open-order', est);
  add('ru-ii-17div-art', [7030, 1360], 280, 'battery', est);
  add('ru-ii-4div-1bde', [7180, 1950], 280, 'column', { src: ORU });
  add('ru-ii-4div-2bde', [7180, 2180], 280, 'column', { src: ORU });
  add('ru-ii-4div-3bde', [6900, 2080], 280, 'open-order', est);
  add('ru-ii-4div-art', [7030, 2090], 280, 'battery', est);
  // Osterman-Tolstoy's IV Corps, left of II Corps north of Gorki
  add('ru-iv-11div-1bde', [6500, 2450], 270, 'column', { src: ORU });
  add('ru-iv-11div-2bde', [6500, 2700], 270, 'column', { src: ORU });
  add('ru-iv-11div-art', [6350, 2575], 270, 'battery', est);
  add(JAG1, [5720, 3020], 250, 'open-order', { ...est, note: "1st and 33rd Jäger (Bistrom II) in the Kolocha valley below Gorki" });
  add('ru-iv-23div-1bde', [6780, 2450], 270, 'column', est);
  add('ru-iv-23div-2bde', [6780, 2700], 270, 'column', est);
  add('ru-iv-23div-art', [6780, 2950], 270, 'battery', est);
  add('ru-iv-2cgbde', [6950, 2575], 270, 'column', est);
  // Gorki: Kutuzov's command post; a battery on the slope overlooking Borodino
  add('ru-1wa-art-3', [5850, 3330], 255, 'battery', { ...est, note: 'On the Gorki heights, firing on Borodino' });
  // Dokhturov's VI Corps from Gorki to the Kurgan height: guns in front, jäger along the Stonets and the Kolocha
  const vi = 300;
  const viA: Vec = [5300, 3720];
  for (const [id, p] of w.row(viA, vi, [{ id: 'ru-vi-24div-art', formation: 'battery' }, { id: 'ru-vi-7div-art', formation: 'battery' }], 30)) add(id, p, vi, 'battery', { src: ORU });
  for (const [id, p] of w.row(local(viA, vi, 0, 150), vi, ['ru-vi-24div-2bde', 'ru-vi-24div-1bde', 'ru-vi-7div-2bde', 'ru-vi-7div-1bde'].map((id) => ({ id, formation: 'column' as const })), 250)) add(id, p, vi, 'column', { src: ORU, note: id === 'ru-vi-7div-1bde' ? "Dokhturov's VI Corps between Gorki and the Kurgan height" : undefined });
  add(JAG19, [4867, 3969], vi, 'open-order', { src: ORU, confidence: E, note: "Vuich's 19th and 40th Jäger along the Kolocha below the Kurgan height" });
  add('ru-vi-7div-3bde', [5300, 3221], vi, 'open-order', { src: ORU, confidence: E });
  // Raevsky's VII Corps: the 26th Division at the Kurgan battery (the Raevsky redoubt), the 12th to its left
  add('ru-vii-26div-art', g.at('raevsky'), 280, 'battery', { note: 'The Kurgan battery (Raevsky redoubt), 18 guns of the 26th Artillery Brigade (the OOB leaf has all 24)' });
  add('ru-vii-26div-1bde', [4960, 4640], 280, 'column');
  add('ru-vii-26div-2bde', [5110, 4660], 280, 'column');
  add('ru-vii-26div-3bde', [4470, 4660], 270, 'open-order', { confidence: E, note: '5th and 42nd Jäger in front of the redoubt' });
  add('ru-vii-12div-1bde', [5050, 5050], 270, 'column');
  add('ru-vii-12div-2bde', [5150, 5250], 270, 'column');
  add('ru-vii-12div-3bde', [4680, 5200], 265, 'open-order', { confidence: E });
  // Borozdin's VIII Corps: Vorontsov in the flèches, Neverovsky behind them, the 2nd Grenadiers in reserve
  add('ru-viii-art', [5000, 5450], 260, 'battery', est);
  add('ru-2wa-art-2', [5300, 5550], 260, 'battery', est);
  add('ru-viii-2grdiv-1bde', [5650, 5400], 265, 'column', { src: ORU, note: "Karl of Mecklenburg's 2nd Grenadier Division in reserve behind Semyonovskoye" });
  add('ru-viii-2grdiv-2bde', [5650, 5600], 265, 'column', { src: ORU });
  add('ru-viii-2grdiv-3bde', [5800, 5500], 265, 'column', { src: ORU });
  add('ru-viii-2grdiv-art', [5500, 5450], 265, 'battery', est);
  add(ART_N, g.at('fleche-n'), 260, 'battery', { note: 'In the northern flèche' });
  add(ART_M, g.at('fleche-m'), 250, 'battery', { note: 'In the middle flèche' });
  add(ART_S, g.at('fleche-s'), 265, 'battery', { note: 'In the southern flèche' });
  const vor = { src: MIK, morale: 85 };
  add(CG('7-1'), [4940, 5990], 260, 'column', { ...vor, note: "Vorontsov's combined grenadier battalions behind and between the flèches" });
  add(CG('7-2'), [4945, 6080], 260, 'column', vor);
  add(CG('24-1'), [5100, 6190], 255, 'column', vor);
  add(CG('24-2'), [5110, 6310], 255, 'column', vor);
  add(CG('12-1'), [4965, 6440], 265, 'column', vor);
  add(CG('12-2'), [4970, 6560], 265, 'column', vor);
  add(CG('2g-1'), [5240, 6060], 260, 'column', { ...vor, confidence: E });
  add(CG('2g-2'), [5250, 6170], 260, 'column', { ...vor, confidence: E });
  add(CG('26-2'), [5230, 6230], 260, 'column', { ...vor, confidence: E });
  add(CG('27-1'), [5240, 6330], 260, 'column', { ...vor, confidence: E });
  add(CG('27-2'), [5900, 6100], 260, 'column', { ...vor, confidence: E });
  const nev = { src: MIK, morale: 85, confidence: E };
  add(NEV('odessa', 1), [5250, 5830], 250, 'column', { ...nev, note: "Neverovsky's 27th Division in second line behind the flèches" });
  add(NEV('odessa', 3), [5330, 5870], 250, 'column', nev);
  add(NEV('tarnopol', 1), [5400, 5800], 250, 'column', nev);
  add(NEV('tarnopol', 3), [5480, 5850], 250, 'column', nev);
  add(NEV('vilna', 1), [5350, 6450], 270, 'column', nev);
  add(NEV('vilna', 3), [5360, 6560], 270, 'column', nev);
  add(NEV('simbirsk', 1), [6600, 6380], 270, 'column', nev);
  add(NEV('simbirsk', 3), [6600, 6460], 270, 'column', nev);
  add(NEV('49j', 1), [4780, 6800], 240, 'open-order', { ...nev, note: "Jäger of the 49th and 50th in the edge of the Utitsa wood, covering the left of the flèches" });
  add(NEV('49j', 3), [4890, 6760], 240, 'open-order', nev);
  add(NEV('50j', 1), [5020, 6820], 240, 'open-order', nev);
  add(NEV('50j', 3), [5150, 6880], 240, 'open-order', nev);
  add('ru-viii-27div-art', [6700, 6420], 260, 'battery', est);
  add('ru-2wa-art-12', [6000, 5900], 255, 'battery', est);
  // 2nd Western Army cavalry: Sievers behind VII Corps, Duka's cuirassiers behind Semyonovskoye
  add('ru-4cav-1bde', [5600, 4850], 270, 'column', est);
  add('ru-4cav-2bde', [5600, 5050], 270, 'column', est);
  add('ru-4cav-3bde', [5800, 4950], 270, 'column', est);
  add('ru-4cav-art', [5450, 4700], 270, 'battery', est);
  add('ru-2cuir-1bde', [5950, 5300], 265, 'column', est);
  add('ru-2cuir-2bde', [6150, 5300], 265, 'column', est);
  // Tuchkov's III Corps by the Utitsa kurgan, Shakhovsky's jäger by the village, Karpov's Cossacks on the left
  add('ru-iii-3div-art', g.at('utitsa-kurgan'), 245, 'battery', { note: 'On the Utitsa kurgan' });
  add('ru-iii-3div-1bde', [6650, 7620], 245, 'column', { note: "Tuchkov's III Corps, brought forward from its concealed position to the kurgan on Bennigsen's order" });
  add('ru-iii-3div-2bde', [6720, 7860], 245, 'column');
  add('ru-iii-3div-3bde', [6130, 8150], 250, 'open-order', { note: "Shakhovsky's jäger (20th and 21st) by Utitsa" });
  add('ru-iii-1grdiv-1bde', [6950, 7450], 245, 'column');
  add('ru-iii-1grdiv-2bde', [7000, 7650], 245, 'column');
  add('ru-iii-1grdiv-3bde', [6900, 7250], 245, 'column');
  add('ru-karpov', [6350, 8380], 250, 'column', est);
  add('ru-opol-moscow-1div', [7100, 6900], 245, 'column', { ...est, morale: 60, note: 'Part of the Moscow opolchenie (about 7,000 men) behind Tuchkov; which division stood here is not recorded' });
  // the Guard and the reserves near Knyazkovo; the 1st Army's artillery park at Psarevo
  add('ru-v-gddiv-1bde', [6900, 4700], 270, 'column', { ...est, morale: 90, note: 'The Guard Corps in reserve near Knyazkovo' });
  add('ru-v-gddiv-2bde', [6900, 4950], 270, 'column', { ...est, morale: 90 });
  add('ru-lg-finland', [6900, 5180], 270, 'column', { ...est, morale: 90 });
  add('ru-v-1cgbde', [6900, 5380], 270, 'column', { ...est, morale: 85 });
  add('ru-v-gddiv-art', [7250, 4900], 270, 'battery', est);
  add('ru-v-1cuir-1bde', [7550, 4650], 270, 'column', { ...est, morale: 90 });
  add('ru-v-1cuir-2bde', [7550, 4900], 270, 'column', { ...est, morale: 90 });
  add('ru-v-1cuir-art', [7550, 5200], 270, 'battery', est);
  add('ru-2cav-1bde', [6250, 3600], 300, 'column', est);
  add('ru-2cav-2bde', [6250, 3850], 300, 'column', est);
  add('ru-2cav-art', [6450, 3700], 300, 'battery', est);
  add('ru-3cav-1bde', [5950, 4250], 290, 'column', est);
  add('ru-3cav-2bde', [5950, 4450], 290, 'column', est);
  add('ru-3cav-3bde', [6150, 4350], 290, 'column', est);
  add('ru-3cav-art', [6150, 4100], 290, 'battery', est);
  add('ru-1wa-art-1', [7900, 4700], 270, 'battery', { ...est, note: "The 1st Army's artillery reserve parked by Psarevo" });
  add('ru-1wa-art-2res', [8150, 4950], 270, 'battery', est);
  add('ru-1wa-art-3res', [7900, 5250], 270, 'battery', est);
  add('ru-1wa-art-4rep', [8400, 4500], 270, 'battery', est);
  add('ru-opol-moscow-2div', [7800, 6000], 270, 'column', { ...est, morale: 60 });
  add('ru-opol-moscow-3div', [8200, 5800], 270, 'column', { ...est, morale: 60 });
  add('ru-opol-moscow-uezd', [7800, 6250], 270, 'column', { ...est, morale: 60 });
  add('ru-opol-smolensk', [8500, 3500], 270, 'column', { ...est, morale: 60, note: 'The Smolensk opolchenie behind the army, carrying off the wounded' });
  // Borodino village: the Life Guard Jäger, the Guard Equipage at the bridge
  add(J(1), [4085, 3770], 275, 'open-order', { morale: 85, note: 'Life Guard Jäger holding Borodino and the line of the Voina' });
  add(J(2), [4090, 3950], 265, 'open-order', { morale: 85 });
  add(J(3), [5060, 3320], 250, 'column', { morale: 85, confidence: E, note: 'In reserve beyond the Kolocha bridge' });
  w.deploy('05:30', deps);
}

// ---------------------------------------------------------------------------------------------- French
function french(w: Borodino): void {
  const deps: Dep[] = [];
  const add = (id: string, pos: Vec, facing: number, formation: Dep['formation'], extra: Partial<Dep> = {}) =>
    deps.push({ id, pos, facing, formation, morale: 85, ...extra });
  const est = { confidence: E, src: OFR };
  const guard = { confidence: E, src: OFR, morale: 95 };

  // Imperial headquarters at the Shevardino redoubt; the Guard behind it
  add('fr-hq-baden', [2820, 6700], 90, 'column', { ...est, note: "Napoleon's command post by the Shevardino redoubt" });
  add('fr-hq-cav', [2820, 6600], 90, 'column', est);
  add('fr-guard-berthezene', [2450, 6300], 90, 'column', guard);
  add('fr-guard-2div-1bde', [2600, 6300], 90, 'column', guard);
  add('fr-guard-2div-2bde', [2750, 6300], 90, 'column', guard);
  add('fr-guard-2div-art', [2750, 6420], 90, 'battery', guard);
  add('fr-guard-vistula-1bde', [2450, 6450], 90, 'column', guard);
  add('fr-guard-vistula-2bde', [2600, 6450], 90, 'column', guard);
  add('fr-guard-vistula-art', [2600, 6560], 90, 'battery', guard);
  add('fr-guard-3div-1bde', [2450, 6650], 90, 'column', { ...guard, note: 'The Old Guard in reserve behind Shevardino' });
  add('fr-guard-3div-2bde', [2650, 6700], 90, 'column', guard);
  add('fr-guard-3div-art', [2250, 6600], 90, 'battery', guard);
  add('fr-guard-cav-chass', [2000, 6300], 90, 'column', guard);
  add('fr-guard-cav-drag', [2000, 6450], 90, 'column', guard);
  add('fr-guard-cav-gren', [2000, 6600], 90, 'column', guard);
  add('fr-guard-cav-1cll', [1850, 6300], 90, 'column', guard);
  add('fr-guard-cav-2cll', [1850, 6450], 90, 'column', guard);
  add('fr-guard-cav-gend', [1850, 6600], 90, 'column', guard);
  add('fr-guard-cav-art', [1700, 6450], 90, 'battery', guard);

  // the great batteries, 1,200-1,300 m from the flèches: two groups with a lane between them for Ney's columns
  add('fr-iii-art', [3720, 5660], 95, 'battery', { note: "The great batteries before Shevardino open the battle: Sorbier's Guard guns, Pernetty's (I Corps) and Foucher's (III Corps)" });
  add('fr-guard-art-foot', [3660, 5640], 95, 'battery', { morale: 95 });
  add('fr-i-art', [3720, 6420], 95, 'battery');
  add('fr-guard-art-horse', [3660, 6330], 95, 'battery', { morale: 95 });

  // Ney's III Corps north of Davout, behind the guns
  add('fr-iii-10div-1bde', [3450, 5610], 95, 'column', { note: "Ledru's division, first line of Ney's corps" });
  add('fr-iii-10div-2bde', [3450, 5780], 95, 'column');
  add('fr-iii-10div-3bde', [3450, 5940], 95, 'column');
  add('fr-iii-10div-art', [3330, 5320], 95, 'battery', est);
  add('fr-iii-11div-1bde', [3250, 5480], 95, 'column', est);
  add('fr-iii-11div-2bde', [3250, 5650], 95, 'column', est);
  add('fr-iii-11div-3bde', [3250, 5850], 95, 'column', est);
  add('fr-iii-11div-art', [3100, 5320], 95, 'battery', est);
  add('fr-iii-25div-inf', [3050, 5820], 95, 'column', est);
  add('fr-iii-25div-art', [2950, 5600], 95, 'battery', est);
  add('fr-iii-lc9', [2780, 5300], 95, 'column', est);
  add('fr-iii-lc14', [2780, 5480], 95, 'column', est);
  add('fr-iii-lc-art', [2780, 5650], 95, 'battery', est);
  // Junot's VIII Corps behind Ney, by Shevardino village
  add('fr-viii-23div-1bde', [2550, 5850], 95, 'column', est);
  add('fr-viii-23div-2bde', [2550, 6000], 95, 'column', est);
  add('fr-viii-23div-art', [2420, 5930], 95, 'battery', est);
  add('fr-viii-24div-bde', [2350, 5800], 95, 'column', est);
  add('fr-viii-24div-art', [2350, 6050], 95, 'battery', est);
  add('fr-viii-24cav', [2150, 5750], 95, 'column', est);
  add('fr-viii-gdcav', [2150, 5950], 95, 'column', est);
  add('fr-viii-art', [2150, 6100], 95, 'battery', est);
  // Montbrun's II Cavalry Corps behind Ney's left, south of the Kolocha
  const mb: [string, Dep['formation']][] = [
    ['fr-iicav-2lc-7bde', 'column'], ['fr-iicav-2lc-8bde', 'column'], ['fr-iicav-2lc-16bde', 'column'], ['fr-iicav-2lc-art', 'battery'],
    ['fr-iicav-2cuir-1bde', 'column'], ['fr-iicav-2cuir-2bde', 'column'], ['fr-iicav-2cuir-3bde', 'column'], ['fr-iicav-2cuir-art', 'battery'],
    ['fr-iicav-4cuir-1bde', 'column'], ['fr-iicav-4cuir-2bde', 'column'], ['fr-iicav-4cuir-3bde', 'column'], ['fr-iicav-4cuir-art', 'battery'],
  ];
  mb.forEach(([id, f], i) => add(id, [2950 + (i % 6) * 160, 4990 + Math.floor(i / 6) * 170], 95, f, est));
  // Nansouty's I Cavalry Corps and Latour-Maubourg's IV behind Davout
  const ns: [string, Vec, Dep['formation']][] = [
    ['fr-icav-1lc-3bde', [2950, 6050], 'column'], ['fr-icav-1lc-4bde', [3100, 6050], 'column'], ['fr-icav-1lc-15bde', [3250, 6050], 'column'],
    ['fr-icav-1lc-art', [3100, 5950], 'battery'],
    ['fr-icav-1cuir-1bde', [2950, 6230], 'column'], ['fr-icav-1cuir-2bde', [3100, 6230], 'column'], ['fr-icav-1cuir-3bde', [3230, 6280], 'column'],
    ['fr-icav-1cuir-art', [2950, 6400], 'battery'],
    ['fr-icav-5cuir-1bde', [3100, 6450], 'column'], ['fr-icav-5cuir-2bde', [3230, 6450], 'column'], ['fr-icav-5cuir-3bde', [3100, 6600], 'column'],
    ['fr-icav-5cuir-art', [3230, 6640], 'battery'],
    ['fr-i-lc1', [2970, 6600], 'column'], ['fr-i-lc2', [2970, 6750], 'column'],
    ['fr-ivcav-4lc-29bde', [3120, 6780], 'column'], ['fr-ivcav-4lc-art', [3240, 6830], 'battery'],
    ['fr-ivcav-7cuir-1bde', [3400, 6770], 'column'], ['fr-ivcav-7cuir-2bde', [3550, 6770], 'column'], ['fr-ivcav-7cuir-art', [3420, 6900], 'battery'],
  ];
  for (const [id, p, f] of ns) add(id, p, 95, f, est);
  // Davout: Friant in reserve; Compans and Dessaix formed in the edge of the Utitsa wood, Compans on the left
  add('fr-i-2div-1bde', [3450, 6280], 90, 'column', est);
  add('fr-i-2div-2bde', [3450, 6420], 90, 'column', est);
  add('fr-i-2div-3bde', [3450, 6560], 90, 'column', est);
  add('fr-i-2div-jn', [3330, 6180], 90, 'column', est);
  add('fr-i-2div-art', [3330, 6450], 90, 'battery', est);
  const ys = [6640, 6710, 6780, 6850, 6920];
  const rx: [string, number][] = [['57e', 4080], ['61e', 3970], ['25e', 3860]];
  for (const [reg, x] of rx) {
    ys.forEach((y, i) => add(B(reg, i + 1), [x, y], 80, 'column', { note: reg === '57e' && i === 0 ? "Compans' division in the wood edge: 57e and 61e in front, 25e and 111e behind" : undefined }));
    if (reg === '57e') add(B(reg, 'art'), [x + 20, 6570], 80, 'battery');
  }
  add(B('61e', 'art'), [4010, 6600], 80, 'battery');
  add(B('25e', 'art'), [3930, 6990], 80, 'battery');
  [7020, 7090, 7160].forEach((y, i) => add(B('111e', i + 1), [3860, y], 80, 'column'));
  add('fr-i-5div-art', [3780, 6990], 80, 'battery', est);
  const ys2 = [7010, 7080, 7150, 7220, 7290];
  for (const [reg, x] of [['85e', 4060], ['108e', 3950]] as [string, number][]) {
    ys2.forEach((y, i) => add(B(reg, i + 1), [x, y], 80, 'column', { confidence: E, note: reg === '85e' && i === 0 ? "Dessaix's division on Compans' right, in the wood" : undefined }));
    add(B(reg, 'art'), [x - 100, 7380], 80, 'battery', est);
  }
  add('fr-i-4div-art', [3780, 7250], 80, 'battery', est);

  // Eugène north of the Kolocha: Delzons before Borodino, Broussier, Gérard and the Italian Guard behind;
  // Morand (with Bonamy's 30e) ready to cross the Kolocha; Grouchy, Ornano and the Bavarians on the left
  add(F106(1), [3700, 3740], 95, 'column', { src: ML, note: "Plauzonne's brigade (106e, 92e) of Delzons' division opposite Borodino" });
  add(F106(2), [3700, 3850], 95, 'column', { src: ML });
  add(F106(3), [3600, 3740], 95, 'column', { src: ML });
  add(F106(4), [3600, 3850], 95, 'column', { src: ML });
  add(F106('art'), [3780, 3930], 90, 'battery', { src: ML });
  add(R92, [3480, 3790], 95, 'column', { src: ML });
  add(HUARD, [3560, 3560], 100, 'column', { src: ML });
  add('fr-iv-13div-art', [3800, 3280], 100, 'battery', { src: ML });
  add('fr-iv-14div-1bde', [3030, 3620], 100, 'column', est);
  add('fr-iv-14div-2bde', [3030, 3800], 100, 'column', est);
  add('fr-iv-14div-art', [3330, 3450], 100, 'battery', est);
  add('fr-i-3div-1bde', [2900, 3700], 100, 'column', est);
  add('fr-i-3div-2bde', [2900, 3880], 100, 'column', est);
  add('fr-i-3div-3bde', [2900, 4060], 100, 'column', est);
  add('fr-i-3div-art', [2780, 3880], 100, 'battery', est);
  add('fr-iv-itg-inf', [2600, 3800], 100, 'column', { ...est, morale: 90 });
  add('fr-iv-itg-cav', [2550, 3550], 100, 'column', { ...est, morale: 90 });
  add('fr-iv-itg-art', [2650, 4050], 100, 'battery', { ...est, morale: 90 });
  add('fr-iv-art', [3300, 4420], 110, 'battery', { ...est, note: "Eugène's reserve guns on the left bank, against the Kurgan battery" });
  add('fr-i-1div-1bde', [3350, 3950], 110, 'column', { ...est, note: "Morand's division, attached to Eugène, north of the Kolocha" });
  add('fr-i-1div-2bde', [3350, 4080], 110, 'column', est);
  add('fr-i-1div-art', [3150, 4330], 110, 'battery', est);
  [[3230, 3830], [3210, 3900], [3190, 3970], [3170, 4040], [3150, 4110]].forEach((p, i) => add(B('30e', i + 1), p as Vec, 110, 'column', est));
  add(B('30e', 'art'), [3060, 4180], 110, 'battery', est);
  add('fr-iiicav-3lc-11bde', [3100, 3000], 100, 'column', est);
  add('fr-iiicav-3lc-10bde', [3300, 3000], 100, 'column', est);
  add('fr-iiicav-3lc-17bde', [3500, 3000], 100, 'column', est);
  add('fr-iiicav-3lc-art', [3300, 2850], 100, 'battery', est);
  add('fr-iiicav-6hv-1bde', [3150, 3200], 100, 'column', est);
  add('fr-iiicav-6hv-2bde', [3350, 3200], 100, 'column', est);
  add('fr-iiicav-6hv-art', [3550, 3200], 100, 'battery', est);
  add('fr-iv-cav-12bde', [3300, 2300], 100, 'column', est);
  add('fr-iv-cav-13bde', [3500, 2300], 100, 'column', est);
  add('fr-iv-bav-21bde', [3300, 2500], 100, 'column', est);
  add('fr-iv-bav-22bde', [3500, 2500], 100, 'column', est);
  add('fr-iv-bav-art', [3150, 2400], 100, 'battery', est);
  w.deploy('05:30', deps);
}

// ---------------------------------------------------------------------------------------------- Poniatowski
/** V Corps on the Old Smolensk road, head first: [id, metres of road it occupies]. */
const V_CORPS: [string, number][] = [
  ['fr-v-cav-20bde', 90], ['fr-v-16div-1bde', 110], ['fr-v-16div-2bde', 70], ['fr-v-16div-art', 240], ['fr-v-art', 300],
  ['fr-v-18div-1bde', 110], ['fr-v-18div-2bde', 70], ['fr-v-18div-art', 240], ['fr-v-cav-19bde', 60], ['fr-v-cav-18bde', 60],
];
const V_GAP = 45;
const V_TAIL = 250; // tail's arc length at 05:30, clear of Yelnya's houses
const V_HEAD_END = 4430; // head's arc length on arrival before Utitsa

function poniatowski(w: Borodino): void {
  const { b } = w;
  // arc length of each unit's centre at 05:30, laid out back from the head
  const total = V_CORPS.reduce((a, [, l]) => a + l, 0) + V_GAP * (V_CORPS.length - 1);
  const heads: [string, number][] = [];
  let s = V_TAIL + total;
  for (const [id, len] of V_CORPS) {
    heads.push([id, s - len / 2]);
    s -= len + V_GAP;
  }
  const dist = V_HEAD_END - (V_TAIL + total);
  for (const [id, s0] of heads) {
    const arty = b.node(id).arm === 'artillery';
    const { p, f } = (() => {
      const r = along(OLD_SMOLENSK_ROAD, s0);
      return { p: r.p, f: arty ? (r.dir + 90) % 360 : r.dir };
    })();
    b.kf(id, '05:30', {
      pos: p, facing: f, formation: arty ? 'battery' : 'column', state: 'marching', morale: 85, confidence: 'reconstructed', src: OFR,
      note: id === 'fr-v-cav-20bde' ? "Poniatowski's V Corps on the march from Yelnya by the Old Smolensk road, to turn the Russian left at Utitsa" : undefined,
    });
  }
  w.columnMarch(OLD_SMOLENSK_ROAD, '05:30', '07:40', heads, dist, { confidence: E, src: OFR }, { src: OFR });
  // the head of the column deploys in the clearing before Utitsa
  const dep: [string, Vec, number, Dep['formation'], string][] = [
    ['fr-v-cav-20bde', [5520, 8420], 70, 'column', '07:52'],
    ['fr-v-16div-1bde', [5470, 8190], 75, 'column', '07:58'],
    ['fr-v-16div-2bde', [5300, 8300], 75, 'column', '08:00'],
  ];
  for (const [id, p, f, form, t] of dep) {
    b.kf(id, t, { pos: p, facing: f, formation: form, state: 'forming-up', confidence: E, src: MIK, note: id === 'fr-v-16div-1bde' ? 'The head of V Corps emerges from the forest before Utitsa, about 8 a.m.' : undefined });
  }
  b.kf('ru-iii-3div-3bde', '07:50', { state: 'engaged', confidence: E, src: MIK });
}

// ---------------------------------------------------------------------------------------------- Borodino village
function borodinoVillage(w: Borodino): void {
  const { b, g } = w;
  const bridge = g.at('borodino-bridge');
  // 06:00 Delzons attacks in the fog: the 106e leads, covered by its voltigeurs
  for (const n of [1, 2, 3, 4]) b.hold(F106(n), '06:00', { state: 'marching', src: ML });
  b.hold(R92, '06:00', { src: ML });
  b.kf(F106(1), '06:08', { pos: [3950, 3755], facing: 90, state: 'engaged', src: ML, note: 'The 106e attacks Borodino out of the fog' });
  b.kf(F106(2), '06:08', { pos: [3950, 3920], facing: 90, state: 'engaged', src: ML });
  b.kf(F106(3), '06:08', { pos: [3830, 3740], src: ML, confidence: E });
  b.kf(F106(4), '06:08', { pos: [3830, 3860], src: ML, confidence: E });
  b.hold(J(1), '06:08', { state: 'engaged', src: ML });
  b.hold(J(2), '06:08', { state: 'engaged', src: ML });
  b.kf(J(1), '06:14', { men: 560, morale: 60, confidence: E, src: ML });
  b.kf(J(2), '06:14', { men: 560, morale: 60, confidence: E, src: ML, note: 'Surprised in the fog and attacked from two sides, the Jäger are driven out of the village' });
  // the Jäger fall back on the bridge, round the north and south ends of the village
  b.march(J(1), '06:14', '06:30', [[4105, 3650], [4200, 3632], [4330, 3700], [4470, 3665], [4600, 3632], bridge, [4782, 3581], [4922, 3520], [5100, 3420]],
    { facing: 250, state: 'rallying', formation: 'column', men: 450, morale: 45, src: ML }, { formation: 'column', src: ML });
  b.march(J(2), '06:14', '06:26', [[4185, 3948], [4300, 3810], [4420, 3700], [4570, 3655]],
    { facing: 255, state: 'engaged', formation: 'column', men: 480, morale: 55, src: ML, note: 'The rear of the Jäger turns at the bridge' }, { formation: 'column', src: ML });
  // the 106e follows on both sides of the village
  b.march(F106(1), '06:18', '06:30', [[4105, 3650], [4200, 3632], [4330, 3690], [4470, 3640]],
    { facing: 100, state: 'engaged', men: 440, src: ML }, { src: ML });
  b.march(F106(2), '06:16', '06:28', [[4060, 3955], [4185, 3948], [4300, 3810], [4420, 3705], [4500, 3678]],
    { facing: 105, state: 'engaged', men: 445, src: ML }, { src: ML });
  // 06:29-06:35 bayonets at the bridge
  b.kf(F106(2), '06:29', { pos: [4535, 3667], meleeWith: [J(2)], src: ML, note: 'Hand-to-hand at the bridge' });
  b.kf(J(2), '06:29', { pos: [4590, 3648], meleeWith: [F106(2)], src: ML, note: 'The Jäger rearguard fights at the bridge' });
  b.kf(F106(2), '06:35', { meleeWith: [J(2)], men: 420, src: ML, confidence: E });
  b.kf(J(2), '06:35', { meleeWith: [F106(2)], men: 420, morale: 40, src: ML, confidence: E });
  b.march(J(2), '06:35', '06:44', [bridge, [4782, 3581], [4922, 3520], [5000, 3440]], { facing: 250, state: 'rallying', men: 410, morale: 40, src: ML }, { state: 'wavering', src: ML });
  // 06:37-06:46 the 106e crosses after them, towards Gorki
  b.kf(F106(2), '06:36', { state: 'engaged', src: ML, confidence: E });
  b.march(F106(2), '06:37', '06:43', [bridge, [4775, 3640]], { facing: 60, state: 'engaged', men: 410, src: ML, note: 'Carried away by its success, the 106e crosses the bridge in pursuit' }, { src: ML });
  b.march(F106(1), '06:39', '06:46', [[4600, 3600], bridge, [4790, 3545]], { facing: 50, state: 'engaged', men: 430, src: ML }, { src: ML });
  // the Russian jäger regiments come down from the heights: Vuich's 19th and 40th, and the 1st Jäger
  b.hold(JAG19, '06:36', { src: MIK });
  b.kf(JAG19, '06:38', { formation: 'column', state: 'marching', facing: 330, confidence: E, src: MIK });
  b.kf(JAG19, '06:47', { pos: [4855, 3690], facing: 290, state: 'engaged', confidence: 'reconstructed', src: MIK });
  b.hold(JAG1, '06:20', { src: MIK });
  b.march(JAG1, '06:20', '06:47', [[5520, 3150], [5330, 3420], [5150, 3560], [4875, 3500]], { facing: 255, formation: 'column', state: 'engaged', src: MIK, note: 'Barclay sends the 1st Jäger down to the bridge' }, { formation: 'column', src: MIK });
  b.kf(F106(1), '06:48', { pos: [4800, 3540], meleeWith: [JAG1], src: ML, note: 'Counter-attacked from three sides on the Gorki bank' });
  b.kf(JAG1, '06:48', { pos: [4860, 3520], meleeWith: [F106(1)], src: MIK, note: 'The jäger throw the 106e back over the Kolocha with the bayonet' });
  b.kf(F106(2), '06:48', { pos: [4785, 3645], meleeWith: [JAG19], src: ML });
  b.kf(JAG19, '06:48', { pos: [4845, 3680], meleeWith: [F106(2)], src: MIK });
  b.kf(F106(1), '06:58', { meleeWith: [JAG1], men: 330, morale: 35, src: ML, confidence: E });
  b.kf(JAG1, '06:58', { meleeWith: [F106(1)], men: 1880, src: MIK, confidence: E });
  b.kf(F106(2), '06:58', { meleeWith: [JAG19], men: 310, morale: 35, src: ML, confidence: E });
  b.kf(JAG19, '06:58', { meleeWith: [F106(2)], men: 1740, src: MIK, confidence: E });
  // 06:58-07:08 back over the bridge, the Russians on their heels as far as the river
  b.march(F106(2), '06:58', '07:05', [bridge, [4540, 3650], [4330, 3680]], { facing: 70, state: 'rallying', men: 300, morale: 35, src: ML, note: 'Thrown back over the bridge with heavy loss; General Plauzonne is killed rallying it' }, { state: 'wavering', src: ML });
  b.march(F106(1), '06:59', '07:07', [bridge, [4540, 3610], [4390, 3590]], { facing: 70, state: 'rallying', men: 320, morale: 35, src: ML }, { state: 'wavering', src: ML });
  b.march(JAG1, '07:00', '07:08', [[4880, 3480]], { facing: 250, state: 'engaged', src: MIK, note: 'The jäger hold the right bank; the Guard Equipage sailors burn the bridge' }, { src: MIK });
  b.march(JAG19, '07:00', '07:08', [[4867, 3969]], { facing: 300, formation: 'open-order', state: 'engaged', src: MIK }, { src: MIK });
  // the 92e comes up to save the 106e and holds the end of the bridge; the 106e's other battalions hold the village
  b.march(R92, '06:24', '06:52', [[3620, 3960], [3800, 4020], [4000, 4000], [4200, 3995], [4380, 3880], [4470, 3790]], { facing: 65, state: 'engaged', src: ML, note: 'The 92e comes up to support the 106e' }, { src: ML });
  b.march(F106(3), '06:18', '06:34', [[4105, 3650], [4250, 3640]], { facing: 80, state: 'holding', src: ML }, { src: ML, confidence: E });
  b.march(F106(4), '06:22', '06:38', [[4060, 3955], [4185, 3948], [4260, 3820]], { facing: 80, state: 'holding', src: ML }, { src: ML, confidence: E });
  b.hold(F106('art'), '06:05', { state: 'engaged', src: ML });
  // Huard's brigade comes up on the left of the village
  b.hold(HUARD, '06:05', { state: 'marching', src: ML });
  b.kf(HUARD, '06:30', { pos: [3950, 3540], facing: 95, state: 'holding', confidence: E, src: ML });
  // the Life Guard Jäger re-form behind the Stonets
  b.hold(J(1), '07:00', { state: 'holding', morale: 55, src: MIK });
  b.hold(J(2), '07:05', { state: 'holding', morale: 50, src: MIK });
  // guns on both banks
  for (const id of ['fr-iv-13div-art', 'ru-1wa-art-3']) b.hold(id, '06:05', { state: 'engaged', src: MIK });
  for (const id of [F106(1), F106(2)]) b.hold(id, '07:30', { state: 'holding', morale: 45, src: ML });
  b.hold(R92, '07:30', { src: ML });
}

// ---------------------------------------------------------------------------------------------- the great batteries
function greatBatteries(w: Borodino): void {
  const { b } = w;
  for (const id of GREAT_BATTERIES) {
    b.kf(id, '06:00', { state: 'engaged', confidence: 'reconstructed', src: MIK, note: id === 'fr-iii-art' ? 'The great batteries open at about 6 a.m.; at this range most rounds fall short' : undefined });
    const k = b.last(id)!;
    b.hold(id, '06:58', { src: MIK });
    b.kf(id, '07:00', { state: 'marching', confidence: E, src: MIK });
    b.kf(id, '07:15', { pos: [k.pos[0] + 380, k.pos[1]], state: 'engaged', confidence: 'reconstructed', src: MIK, note: id === 'fr-iii-art' ? 'The batteries are pushed forward to within effective range' : undefined });
  }
  for (const id of [ART_N, ART_M, ART_S, 'ru-viii-art', 'ru-2wa-art-2', 'ru-vii-26div-art']) b.hold(id, '06:05', { state: 'engaged', src: MIK });
  for (const id of ['fr-iv-art', 'fr-i-5div-art', 'fr-i-4div-art']) b.hold(id, '06:10', { state: 'engaged', src: MIK, confidence: E });
}

// ---------------------------------------------------------------------------------------------- the flèches
function fleches(w: Borodino): void {
  const { b } = w;
  // ---- first attack, 06:00-07:05: Compans along the edge of the wood against the southern flèche
  const lineY = [6400, 6470, 6540, 6610, 6680];
  for (let i = 0; i < 5; i++) {
    b.hold(B('57e', i + 1), '06:00', { state: 'marching', src: MIK });
    b.kf(B('57e', i + 1), '06:30', { pos: [4560, lineY[i]!], facing: 95, state: 'engaged', confidence: 'reconstructed', src: MIK, note: i === 0 ? 'Compans deploys out of the wood under canister; he is wounded' : undefined });
    b.hold(B('61e', i + 1), '06:05', { state: 'marching', src: MIK });
    b.kf(B('61e', i + 1), '06:32', { pos: [4250, 6380 + i * 70], facing: 95, state: 'holding', confidence: E, src: MIK, note: i === 0 ? 'The 61e follows in second line' : undefined });
  }
  b.march(B('57e', 'art'), '06:05', '06:30', [[4450, 6340]], { facing: 95, state: 'engaged', src: MIK }, { src: MIK, confidence: E });
  b.march(B('61e', 'art'), '06:05', '06:32', [[4250, 6290]], { facing: 95, state: 'engaged', src: MIK }, { src: MIK, confidence: E });
  // the jäger in the wood fire into the flank
  for (const id of [NEV('49j', 1), NEV('49j', 3)]) b.hold(id, '06:25', { state: 'engaged', src: MIK });
  // 06:36-06:48 the 57e storms the southern flèche: hand-to-hand with the gunners and Vorontsov's grenadiers
  const fr1 = [B('57e', 1), B('57e', 2), B('57e', 3)];
  const ru1 = [CG('12-1'), ART_S, CG('12-2')];
  const atk1: Vec[] = [[4815, 6420], [4825, 6500], [4815, 6585]];
  const def1: Vec[] = [[4905, 6420], g0(w, 'fleche-s'), [4965, 6590]];
  fr1.forEach((id, i) => b.kf(id, '06:35', { pos: [atk1[i]![0] - 70, atk1[i]![1]], facing: 95, state: 'marching', confidence: E, src: MIK }));
  for (const id of [CG('12-1'), CG('12-2')]) b.hold(id, '06:35', { state: 'engaged', src: MIK });
  const meleeSet = (t: string, frs: string[], rus: string[], fp: Vec[] | null, rp: Vec[] | null, note?: [string, string], men?: [number[], number[]], conf: Confidence = 'reconstructed') => {
    frs.forEach((id, i) => b.kf(id, t, { ...(fp ? { pos: fp[i] } : {}), meleeWith: [...rus.slice(i), ...rus.slice(0, i)], confidence: conf, src: MIK, men: men?.[0][i], note: i === 0 ? note?.[0] : undefined }));
    rus.forEach((id, i) => b.kf(id, t, { ...(rp ? { pos: rp[i] } : {}), meleeWith: [...frs.slice(i), ...frs.slice(0, i)], confidence: conf, src: MIK, men: men?.[1][i], note: i === 0 ? note?.[1] : undefined }));
  };
  meleeSet('06:38', fr1, ru1, atk1, def1, ['The 57e storms the southern flèche', "Vorontsov's grenadiers and the gunners fight hand to hand"]);
  meleeSet('06:48', fr1, ru1, null, null, undefined, [[360, 350, 360], [330, 190, 340]], E);
  // 06:49 the grenadiers throw them out; the 57e falls back to the edge of the wood
  const rally57: Vec[] = [[4300, 6770], [4300, 6850], [4420, 6930], [4420, 7010], [4420, 7090]];
  fr1.forEach((id, i) => b.march(id, '06:49', '07:02', [rally57[i + 2]!], { facing: 95, state: 'rallying', morale: 50, src: MIK, note: i === 0 ? 'Driven out of the flèche by the counter-attack' : undefined }, { state: 'wavering', src: MIK }));
  b.kf(CG('12-1'), '06:49', { pos: [4965, 6440], state: 'engaged', confidence: E, src: MIK });
  b.kf(CG('12-2'), '06:49', { pos: [4970, 6560], state: 'engaged', confidence: E, src: MIK });
  b.kf(ART_S, '06:49', { state: 'engaged', confidence: E, src: MIK });
  for (const n of [4, 5]) b.march(B('57e', n), '06:52', '07:04', [rally57[n - 4]!], { facing: 95, state: 'holding', morale: 60, src: MIK }, { src: MIK, confidence: E });
  // Dessaix in the wood on the right, against the jäger
  for (let i = 0; i < 2; i++) {
    b.hold(B('85e', i + 1), '06:00', { state: 'marching', src: MIK });
    b.kf(B('85e', i + 1), '06:40', { formation: 'open-order', pos: [4580 + i * 60, 7150 + i * 110], facing: 60, state: 'engaged', confidence: E, src: MIK, note: i === 0 ? "Dessaix's light troops push through the wood on Compans' right against the jäger" : undefined });
  }

  // ---- second attack, 07:00-08:00: Ney (Ledru) on the northern flèche, Compans' second line on the southern
  // Ledru's columns pass between the two groups of guns by the lane to Semyonovskoye, the southernmost first
  const ledruTo: Vec[] = [[4620, 6020], [4640, 6130], [4600, 6250]];
  LEDRU.forEach((id, i) => {
    b.hold(id, `07:0${i * 3}`, { state: 'forming-up', src: MIK });
    b.march(id, `07:0${i * 3 + 1}`, `07:3${i}`, [[3560, 6080], [3900, 6080], [4200, 6080], ledruTo[i]!], { facing: 90, state: 'engaged', src: MIK, note: i === 0 ? "Ney's corps joins the attack: Ledru's division against the northern flèche" : undefined }, { src: MIK });
  });
  // Razout follows in support
  const raz: [string, Vec, string, string][] = [['fr-iii-11div-2bde', [4300, 6010], '07:10', '07:42'], ['fr-iii-11div-3bde', [4250, 6140], '07:20', '07:47'], ['fr-iii-11div-1bde', [4300, 5900], '07:24', '07:52']];
  raz.forEach(([id, p, t0, t1]) => b.march(id, t0, t1, [[3560, 6080], [3900, 6080], p], { facing: 90, state: 'holding', src: MIK, confidence: E }, { src: MIK }));
  // 07:36-07:46 the northern flèche
  const fr2 = [LEDRU[0]!, LEDRU[1]!];
  const ru2 = [CG('7-1'), ART_N];
  meleeSet('07:36', fr2, ru2, [[4790, 6040], [4800, 6140]], [[4880, 6030], g0(w, 'fleche-n')], ["Ledru's division takes the northern flèche", 'The defenders of the northern flèche are overwhelmed']);
  meleeSet('07:46', fr2, ru2, null, null, undefined, [[1330, 1380], [330, 80]], E);
  b.kf(LEDRU[2]!, '07:40', { state: 'engaged', confidence: E, src: MIK });
  // 07:36-07:46 the southern flèche: the 61e, with the 25e behind it
  for (let i = 0; i < 5; i++) {
    b.hold(B('61e', i + 1), '07:10', { state: 'marching', src: MIK });
    b.hold(B('25e', i + 1), '07:12', { state: 'marching', src: MIK });
  }
  const fr3 = [B('61e', 1), B('61e', 2), B('61e', 3)];
  fr3.forEach((id, i) => b.kf(id, '07:33', { pos: [atk1[i]![0] - 70, atk1[i]![1]], facing: 95, state: 'marching', confidence: E, src: MIK }));
  [4, 5].forEach((n, i) => b.kf(B('61e', n), '07:33', { pos: [4600, 6630 + i * 70], facing: 95, state: 'engaged', confidence: E, src: MIK }));
  for (let i = 0; i < 5; i++) b.kf(B('25e', i + 1), '07:35', { pos: [4200, 6640 + i * 70], facing: 95, state: 'holding', confidence: E, src: MIK, note: i === 0 ? "Compans' second line comes up behind the 61e" : undefined });
  meleeSet('07:36', fr3, ru1, atk1, def1, ["Compans' division takes the southern flèche again", 'The grenadiers of the southern flèche are overwhelmed']);
  meleeSet('07:46', fr3, ru1, null, null, undefined, [[350, 340, 350], [220, 60, 230]], E);
  // 07:46 the flèches are in French hands: the broken grenadiers fall back, the guns are lost
  const back: [string, Vec[]][] = [[CG('7-1'), [[4930, 5850]]], [CG('12-1'), [[4960, 6680]]], [CG('12-2'), [[5050, 6680]]]];
  for (const [id, path] of back) b.march(id, '07:46', '07:52', path, { facing: 260, state: 'rallying', morale: 35, src: MIK }, { state: 'wavering', src: MIK });
  b.kf(ART_N, '07:47', { state: 'wavering', morale: 20, confidence: E, src: MIK, note: 'The guns of the northern flèche are taken; few of the gunners survive' });
  b.kf(ART_S, '07:47', { state: 'wavering', morale: 20, confidence: E, src: MIK });
  b.kf(fr2[0]!, '07:48', { pos: [4840, 6050], state: 'engaged', confidence: E, src: MIK });
  b.kf(fr2[1]!, '07:48', { pos: [4850, 6160], state: 'engaged', confidence: E, src: MIK });
  fr3.forEach((id, i) => b.kf(id, '07:47', { pos: [4810, 6420 + i * 85], state: 'engaged', confidence: E, src: MIK }));
  // 07:50-07:56 Neverovsky's counter-attack with the bayonet
  const nevN = [NEV('odessa', 1), NEV('odessa', 3)];
  const nevS = [NEV('vilna', 1), NEV('vilna', 3)];
  b.march(nevN[0]!, '07:41', '07:49', [[5100, 5930], [4970, 5975]], { facing: 240, state: 'engaged', src: MIK, note: "Bagration sends in Neverovsky's division" }, { src: MIK });
  b.march(nevN[1]!, '07:41', '07:49', [[5080, 6030], [4985, 6070]], { facing: 240, state: 'engaged', src: MIK }, { src: MIK });
  b.march(nevS[0]!, '07:41', '07:49', [[5100, 6470], [4980, 6440]], { facing: 265, state: 'engaged', src: MIK }, { src: MIK });
  b.march(nevS[1]!, '07:41', '07:49', [[5120, 6530], [4990, 6515]], { facing: 265, state: 'engaged', src: MIK }, { src: MIK });
  meleeSet('07:50', fr2, nevN, null, [[4920, 6000], [4930, 6080]], ['Neverovsky counter-attacks', "Neverovsky's battalions retake the northern flèche with the bayonet"]);
  meleeSet('07:50', [fr3[0]!, fr3[1]!], nevS, null, [[4900, 6430], [4905, 6510]], undefined);
  meleeSet('07:56', fr2, nevN, null, null, undefined, [[1230, 1280], [380, 390]], E);
  meleeSet('07:56', [fr3[0]!, fr3[1]!], nevS, null, null, undefined, [[300, 290], [380, 390]], E);
  // 07:57-08:00 the French are thrown out of both flèches
  fr2.forEach((id, i) => b.kf(id, '08:00', { pos: [4600, 6020 + i * 120], state: 'wavering', morale: 40, confidence: 'reconstructed', src: MIK, note: i === 0 ? 'Thrown out of the flèche' : undefined }));
  b.kf(LEDRU[2]!, '07:57', { state: 'engaged', confidence: E, src: MIK });
  fr3.forEach((id, i) => b.kf(id, '08:00', { pos: [4600, 6400 + i * 85], state: 'wavering', morale: 40, confidence: 'reconstructed', src: MIK }));
  b.kf(fr3[2]!, '07:57', { state: 'engaged', men: 330, confidence: E, src: MIK });
  nevN.forEach((id, i) => b.kf(id, '07:57', { pos: [4905, 6000 + i * 90], facing: 260, state: 'engaged', confidence: E, src: MIK }));
  nevS.forEach((id, i) => b.kf(id, '07:57', { pos: [4905, 6430 + i * 80], facing: 265, state: 'engaged', confidence: E, src: MIK }));
  b.kf(ART_N, '07:57', { state: 'rallying', confidence: E, src: MIK });
  b.kf(ART_S, '07:57', { state: 'rallying', confidence: E, src: MIK });
}

/** A landmark as a Vec (helper so melee position tables stay readable). */
function g0(w: Borodino, name: string): Vec {
  return w.g.at(name);
}

// ---------------------------------------------------------------------------------------------- Morand
function morand(w: Borodino): void {
  const { b, g } = w;
  // Eugène's bridges below Borodino: Morand's division crosses to the right bank to face the Kurgan battery
  const path: Vec[] = [[3650, 3990], [3950, 4010], [4020, 4120], g.at('kolocha-bridge-e'), [4090, 4440]];
  const units: [string, string, string, Vec, number][] = [
    ['fr-i-1div-1bde', '07:00', '07:30', [4180, 4760], 80],
    ['fr-i-1div-2bde', '07:07', '07:36', [4180, 4560], 80],
    ['fr-i-1div-art', '07:14', '07:42', [4340, 4440], 80],
    [B('30e', 1), '07:20', '07:50', [4030, 4760], 80],
    [B('30e', 2), '07:23', '07:52', [4030, 4690], 80],
    [B('30e', 3), '07:26', '07:54', [4030, 4620], 80],
    [B('30e', 4), '07:29', '07:56', [4030, 4550], 80],
    [B('30e', 5), '07:32', '07:58', [4030, 4480], 80],
  ];
  for (const [id, t0, t1, to, f] of units) {
    const lead: Vec[] = id === 'fr-i-1div-art' ? [[3250, 4150]] : [];
    b.march(id, t0, t1, [...lead, ...path, to], { facing: f, state: 'forming-up', confidence: E, src: MIK, note: id === 'fr-i-1div-1bde' ? "Morand's division crosses the Kolocha by Eugène's bridges and forms opposite the Kurgan battery" : undefined }, { src: MIK });
  }
  b.hold(B('30e', 'art'), '07:30', { src: MIK });
}

// ---------------------------------------------------------------------------------------------- events
function events(w: Borodino): void {
  const { b } = w;
  b.event('05:30', "Dawn on 7 September, with mist in the valleys. Napoleon stands by the Shevardino redoubt; Kutuzov is at Gorki. The Russian line runs from Maslovo by the Kolocha past Gorki to the Kurgan battery, Semyonovskoye and the flèches, then through the Utitsa wood to Tuchkov's III Corps by the Utitsa kurgan.", ['fr-army', 'ru-army'], 'documented', MIK);
  b.event('05:30', "Poniatowski's V Corps sets off from Yelnya along the Old Smolensk road to turn the Russian left at Utitsa; the forest road slows it badly.", ['fr-v-corps'], 'reconstructed', MIK);
  b.event('06:00', "The great batteries before Shevardino open on the flèches, some 100 guns of the Guard, I and III Corps. At 1,200 to 1,300 metres most rounds fall short and the batteries are later pushed forward.", GREAT_BATTERIES, 'reconstructed', MIK);
  b.event('06:00', "Delzons' division attacks Borodino out of the fog: the 106e Ligne leads, with the 92e in support and Huard's brigade on the left. The village is held by the Life Guard Jäger.", [F106(1), F106(2), R92, HUARD, J(1), J(2)], 'documented', ML);
  b.event('06:00', "Davout's first attack on the flèches: Compans' division advances along the edge of the Utitsa wood towards the southern flèche, Dessaix's division through the wood on its right.", [B('57e', 1), B('57e', 2), B('57e', 3), B('57e', 4), B('57e', 5), B('85e', 1)], 'documented', MIK);
  b.event('06:14', 'Attacked from two sides in the fog, the Life Guard Jäger are driven out of Borodino with heavy loss and fall back on the Kolocha bridge.', [J(1), J(2), F106(1), F106(2)], 'reconstructed', ML);
  b.event('06:29', 'The rear of the Jäger turns at the bridge and fights hand to hand with the 106e before crossing.', [J(2), F106(2)], 'reconstructed', ML);
  b.event('06:30', 'Compans deploys his leading regiment out of the wood under canister from the flèches and is wounded.', [B('57e', 1)], 'reconstructed', MIK);
  b.event('06:38', "The 57e storms the southern flèche. Davout's horse is killed under him and the marshal is badly bruised. Vorontsov's grenadiers and the gunners fight hand to hand and throw the French out.", [...fr1Ids(), ...ru1Ids()], 'reconstructed', MIK);
  b.event('06:37', 'Carried away by its success, the 106e crosses the Kolocha bridge in pursuit towards Gorki.', [F106(1), F106(2)], 'reconstructed', ML);
  b.event('06:48', "The 1st Jäger and Vuich's 19th and 40th Jäger counter-attack the 106e on the Gorki bank and drive it back over the bridge with the bayonet. General Plauzonne is killed rallying his men; the 92e comes up to save the remnant.", [F106(1), F106(2), JAG1, JAG19, R92], 'reconstructed', ML);
  b.event('07:00', "Napoleon sends Ney's III Corps in on Davout's left. The great batteries are pushed forward to within effective range of the flèches.", ['fr-iii-10div-1bde', 'fr-iii-10div-2bde', 'fr-iii-10div-3bde', ...GREAT_BATTERIES], 'reconstructed', MIK);
  b.event('07:00', "Morand's division crosses the Kolocha below Borodino by the bridges Eugène had thrown over it, and forms opposite the Kurgan battery.", ['fr-i-1div-1bde', 'fr-i-1div-2bde'], 'estimated', MIK);
  b.event('07:06', 'The sailors of the Guard Equipage burn the Borodino bridge. The French hold the village; the jäger line the right bank of the Kolocha.', [JAG1, JAG19], 'reconstructed', ML);
  b.event('07:36', "Second attack: Ledru's division of Ney's corps takes the northern flèche while Compans' second line, the 61e with the 25e behind it, carries the southern one. Dessaix and then Rapp, who has taken over Compans' division, are wounded in these attacks.", [...fr2Ids(), ...fr3Ids()], 'reconstructed', MIK);
  b.event('07:50', "Bagration throws in Neverovsky's 27th Division. In a bayonet counter-attack it retakes both flèches; the French are driven back towards the wood and the Kamenka.", [...nevIds(), ...fr2Ids(), ...fr3Ids()], 'reconstructed', MIK);
  b.event('07:52', "The head of Poniatowski's corps emerges from the forest before Utitsa, where Shakhovsky's jäger cover Tuchkov's III Corps on the kurgan.", ['fr-v-cav-20bde', 'fr-v-16div-1bde', 'ru-iii-3div-3bde'], 'reconstructed', MIK);
}
const fr1Ids = () => [B('57e', 1), B('57e', 2), B('57e', 3)];
const ru1Ids = () => [CG('12-1'), ART_S, CG('12-2')];
const fr2Ids = () => [LEDRU[0]!, LEDRU[1]!];
const fr3Ids = () => [B('61e', 1), B('61e', 2), B('61e', 3)];
const nevIds = () => [NEV('odessa', 1), NEV('odessa', 3), NEV('vilna', 1), NEV('vilna', 3)];


export function phase1(w: Borodino): void {
  russians(w);
  french(w);
  poniatowski(w);
  borodinoVillage(w);
  greatBatteries(w);
  fleches(w);
  morand(w);
  events(w);
  // everyone on the field holds to the end of the phase
  w.b.holdAll('08:00');
}

/** Parents whose children are all tracked: their tracks are derived from the children (children first). */
export const PHASE1_ROLLUPS = [
  'fr-106e', 'fr-iv-13div-2bde',
  'fr-25e', 'fr-57e', 'fr-61e', 'fr-111e', 'fr-85e', 'fr-108e', 'fr-30e',
  'fr-i-5div-1bde', 'fr-i-5div-2bde', 'fr-i-5div-3bde', 'fr-i-5div-4bde', 'fr-i-4div-1bde', 'fr-i-4div-2bde', 'fr-i-1div-3bde',
  'ru-lg-jager', 'ru-v-gddiv-3bde',
  'ru-odessa', 'ru-tarnopol', 'ru-vilna', 'ru-simbirsk', 'ru-49j', 'ru-50j',
  'ru-viii-27div-1bde', 'ru-viii-27div-2bde', 'ru-viii-27div-3bde', 'ru-viii-2cgdiv-1bde', 'ru-viii-2cgdiv-2bde',
];

/**
 * Units this phase authors inside a wood polygon, until the given time (the generator's wood check skips them
 * there): Davout's 4th and 5th Divisions, which formed in the Utitsa wood and made the first attacks through and
 * along it (Mikaberidze), and Poniatowski's V Corps, which came up the Old Smolensk road through the forest.
 */
export const PHASE1_WOODS: WoodAllowance[] = [
  { match: /^fr-(25e|57e|61e|85e|108e|111e)-/, until: '08:00', why: "Davout's 4th and 5th Divisions in the Utitsa wood" },
  { match: /^fr-i-[45]div-art$/, until: '08:00', why: "the 4th and 5th Divisions' guns with them" },
  { match: /^fr-v-/, until: '08:00', why: 'V Corps on the Old Smolensk road through the forest' },
  // written before the wood check, at the edge of the wood tongue behind the southern flèche
  { match: /^ru-vilna-[13]$/, until: '07:45', why: "Neverovsky's Vilna battalions at the edge of the wood tongue" },
  { match: /^ru-cg-12-[12]$/, until: '07:59', why: "the 12th Division's grenadiers thrown back into the wood edge" },
];
