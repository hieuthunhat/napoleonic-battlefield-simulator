/**
 * The day's losses, brought to the sourced totals. The phase scripts give each unit the losses its own fight
 * suggests (the flèche assaults, Semyonovskoye, the Kurgan battery, the cavalry fights, the late cannonade); summed
 * at 19:00 they come to about 7,100 French and 14,100 Russians, far below every estimate of the day. This pass adds
 * the difference to the units that fought in each sector, at the times of those fights.
 *
 * Totals at 19:00 (killed, wounded and taken: men at 05:30 less men at 19:00, summed over the leaves, as the forces
 * bar counts them):
 * - French: about 30,000. The official return of the inspector of reviews Denniée gives 28,086 (6,567 killed,
 *   21,519 wounded); Mikaberidze (2007) treats it as a floor and puts the two armies' losses together at 75,000-80,000,
 *   other estimates of the French loss run to 35,000. 30,000 sits at the low end of that range, just above Denniée.
 * - Russians: about 45,000, the figure Mikaberidze (2007) takes from the Russian returns (other estimates run from
 *   38,500 to 53,000 and more). With the French 30,000 it gives his 75,000.
 *
 * Where the added men go (only the side totals are sourced; the split between corps, divisions and battalions
 * is estimated from where each fought and how long, following Mikaberidze's narrative):
 * - French: Davout's I Corps at the flèches (Compans, Dessaix) and at Semyonovskoye (Friant), Morand's and
 *   Gérard's divisions and Eugène's IV Corps at the Kurgan battery (morning and afternoon), Ney's III Corps at the
 *   flèches and Semyonovskoye, Junot's Westphalians in the Utitsa wood, Poniatowski's Poles at Utitsa, Delzons at
 *   Borodino and under Uvarov's raid, and the reserve cavalry at Semyonovskoye and round the battery.
 * - Russians: Vorontsov's combined grenadiers (all but destroyed), Neverovsky's 27th Division, the 2nd Grenadier
 *   Division, Konovnitsyn's 3rd Division and Raevsky's VII Corps at the flèches and Semyonovskoye; Paskevich's
 *   26th and Likhachev's 24th Divisions at the battery; Eugen of Württemberg's 4th Division and the Guard regiments
 *   at Semyonovskoye; Ostermann-Tolstoy's IV Corps and Dokhturov's 7th Division under the afternoon fire behind
 *   the battery; Tuchkov's and Baggovut's men at Utitsa; the cuirassiers and dragoons in the cavalry fights.
 *
 * Each loss is a [unit, from, to, men, where] entry: the unit's men are pinned at `from` (an estimated keyframe
 * with the men it has then), and the loss falls between `from` and `to` (TrackBuilder.lose), so it comes during
 * the fight and not spread back over hours of standing. Every later keyframe keeps it, so men never rise. A
 * tracked parent above the leaf (a brigade kept at its battalions' centre, phases 3-5) loses the same men at the
 * same moments, so its card stays the sum of its leaves; the brigades rolled up from their leaves are built after
 * this pass. Times that fall on a keyframe move on by a minute until free.
 */
import { flattenOob } from '../../../src/data/validate';
import { src, type Borodino } from './common';

/** [unit (a leaf, or a tracked unit whose children inherit from it), from, to, men lost, where] */
type Loss = [string, string, string, number, string];

const NOTE = {
  fr: 'the Grande Armée lost about 30,000 killed, wounded and taken in the day (Denniée\'s return 28,086; Mikaberidze 2007: 75,000-80,000 for both armies); this unit\'s share is estimated',
  ru: 'the Russian army lost about 45,000 killed, wounded and taken in the day (Mikaberidze 2007, from the Russian returns); this unit\'s share is estimated',
} as const;

const FLECHES = 'the fight for the flèches';
const SEMYON = 'the fight for Semyonovskoye';
const KURGAN_AM = 'the morning fight for the Kurgan battery';
const KURGAN_PM = 'the storm of the Kurgan battery';
const BEHIND = 'the fire behind the Kurgan battery';
const BORODINO = 'the fight for Borodino';
const UTITSA = 'the fight at Utitsa';
const WOOD = 'the fight in the Utitsa wood';
const RAID = 'Uvarov\'s and Platov\'s raid';
const CANNONADE = 'the cannonade';

/** the same loss for several units */
const each = (ids: string[], from: string, to: string, n: number, where: string): Loss[] => ids.map((id) => [id, from, to, n, where]);
const bns = (reg: string, ns: number[]): string[] => ns.map((n) => `${reg}-${n}`);

const FRENCH: Loss[] = [
  // ---- the flèches (06:00-10:15): Compans, Dessaix, Ledru, Razout, the Württembergers, the great batteries
  ...each(bns('fr-57e', [1, 2, 3]), '06:30', '06:50', 120, FLECHES),
  ...each(bns('fr-57e', [4, 5]), '06:30', '06:55', 160, FLECHES),
  ...each(bns('fr-85e', [1, 2, 3, 4, 5]), '06:40', '07:30', 150, FLECHES),
  ...each(bns('fr-108e', [1, 2, 3, 4, 5]), '06:40', '08:00', 100, FLECHES),
  ...each(bns('fr-111e', [1, 2, 3]), '07:00', '09:00', 150, FLECHES),
  ...each(bns('fr-61e', [1, 2]), '07:36', '08:00', 80, FLECHES),
  ['fr-61e-3', '07:36', '08:00', 100, FLECHES],
  ...each(bns('fr-61e', [4, 5]), '08:20', '09:10', 60, FLECHES),
  ['fr-25e-2', '09:40', '10:10', 80, FLECHES],
  ...each(bns('fr-25e', [3, 4, 5]), '08:20', '09:50', 150, FLECHES),
  ['fr-iii-10div-1bde-port', '07:30', '09:05', 100, FLECHES],
  ['fr-iii-10div-2bde', '07:30', '10:10', 250, FLECHES],
  ['fr-iii-10div-3bde', '07:30', '10:10', 150, FLECHES],
  ['fr-iii-11div-1bde', '08:20', '10:10', 100, FLECHES],
  ['fr-iii-11div-2bde', '08:20', '10:15', 600, FLECHES],
  ['fr-iii-11div-3bde', '09:40', '10:15', 300, FLECHES],
  ['fr-iii-25div-inf', '08:00', '09:20', 250, FLECHES],
  ['fr-i-lc1', '08:00', '10:00', 100, FLECHES],
  ['fr-i-lc2', '08:00', '10:00', 80, FLECHES],
  ['fr-iii-lc9', '08:50', '10:00', 150, FLECHES],
  ['fr-iii-lc14', '08:50', '10:00', 250, FLECHES],
  ['fr-i-art', '06:00', '10:00', 60, FLECHES],
  ['fr-iii-art', '06:00', '10:00', 60, FLECHES],
  ['fr-i-5div-art', '06:10', '08:00', 40, FLECHES],
  ['fr-i-4div-art', '06:10', '08:00', 40, FLECHES],
  ['fr-guard-art-foot', '07:15', '10:00', 30, FLECHES],
  ['fr-guard-art-horse', '07:15', '10:00', 20, FLECHES],
  // ---- Semyonovskoye (10:30-13:00, then the fire until 16:00): Friant, Razout, Marchand, the reserve cavalry
  ['fr-i-2div-1bde', '10:30', '12:00', 600, SEMYON],
  ['fr-i-2div-1bde', '13:00', '15:55', 400, CANNONADE],
  ['fr-33e-1', '11:20', '11:50', 120, SEMYON],
  ['fr-33e-2', '11:20', '11:50', 80, SEMYON],
  ...each(bns('fr-33e', [3, 4, 5]), '11:20', '11:50', 120, SEMYON),
  ...each(bns('fr-48e', [1, 2]), '11:30', '11:50', 80, SEMYON),
  ...each(bns('fr-48e', [3, 4, 5]), '11:30', '11:50', 120, SEMYON),
  ['fr-i-2div-jn', '11:20', '12:30', 150, SEMYON],
  ['fr-iii-11div-2bde', '11:20', '12:00', 600, SEMYON],
  ['fr-iii-25div-inf', '11:00', '12:00', 150, SEMYON],
  ['fr-icav-1lc-3bde', '11:30', '13:00', 120, SEMYON],
  ['fr-icav-1lc-4bde', '11:30', '13:00', 120, SEMYON],
  ['fr-icav-1lc-15bde', '11:30', '13:00', 200, SEMYON],
  ...each(['fr-icav-1cuir-1bde', 'fr-icav-1cuir-2bde', 'fr-icav-5cuir-1bde', 'fr-icav-5cuir-2bde'], '11:30', '13:00', 100, SEMYON),
  ...each(['fr-icav-1cuir-3bde', 'fr-icav-5cuir-3bde'], '11:30', '13:00', 120, SEMYON),
  ['fr-iiicav-3lc-11bde', '12:20', '15:25', 100, SEMYON],
  ['fr-iiicav-3lc-10bde', '12:20', '15:25', 100, SEMYON],
  ['fr-iiicav-3lc-17bde', '12:20', '15:25', 200, SEMYON],
  ...each(['fr-iiicav-6hv-1bde', 'fr-iiicav-6hv-2bde'], '12:30', '15:25', 150, SEMYON),
  ['fr-ivcav-4lc-29bde', '12:00', '13:00', 200, SEMYON],
  ['fr-ivcav-7cuir-2bde', '12:22', '12:50', 150, SEMYON],
  ['fr-pl-14cuir', '12:23', '12:29', 30, SEMYON],
  // ---- the Utitsa wood (10:30-13:00): Junot's Westphalians
  ['fr-viii-23div-1bde', '10:30', '13:00', 800, WOOD],
  ['fr-viii-23div-2bde', '10:30', '13:00', 700, WOOD],
  ['fr-viii-24div-bde', '10:30', '13:00', 500, WOOD],
  ['fr-viii-24cav', '10:30', '13:00', 150, WOOD],
  ['fr-viii-gdcav', '10:30', '13:00', 80, WOOD],
  // ---- Utitsa (08:30-09:30, 11:38-12:10, 16:12-17:25): Poniatowski
  ['fr-v-16div-1bde', '08:30', '09:30', 250, UTITSA],
  ['fr-v-16div-1bde', '11:38', '12:10', 250, UTITSA],
  ['fr-v-16div-2bde', '08:30', '09:30', 300, UTITSA],
  ...each([...bns('fr-pl2', [1, 2, 3]), ...bns('fr-pl8', [1, 2, 3])], '16:43', '17:25', 60, UTITSA),
  ['fr-v-18div-2bde', '16:12', '17:25', 250, UTITSA],
  ['fr-v-cav-18bde', '08:30', '12:00', 80, UTITSA],
  ['fr-v-cav-19bde', '08:30', '12:00', 100, UTITSA],
  ['fr-v-cav-20bde', '08:30', '12:00', 150, UTITSA],
  ['fr-v-16div-art', '08:30', '17:00', 30, UTITSA],
  // ---- Borodino (06:00-07:10): Delzons
  ...each(bns('fr-106e', [1, 2]), '06:00', '07:10', 60, BORODINO),
  ...each(bns('fr-106e', [3, 4]), '06:00', '07:10', 80, BORODINO),
  ['fr-iv-13div-2bde-92e', '06:45', '07:10', 400, BORODINO],
  // ---- Uvarov's raid and the fire on the north bank (11:30-16:00): Huard's brigade, the Italian Guard
  ['fr-8leger', '11:30', '16:00', 150, RAID],
  ...each(bns('fr-84e', [1, 2, 3, 4]), '11:30', '16:00', 60, RAID),
  ['fr-iv-13div-1bde-cro', '11:30', '16:00', 150, RAID],
  ['fr-iv-itg-inf', '12:00', '13:10', 150, RAID],
  ['fr-iv-itg-cav', '11:58', '15:25', 150, RAID],
  // ---- the Kurgan battery in the morning (09:45-10:40): Morand
  ['fr-i-1div-1bde', '09:58', '10:35', 500, KURGAN_AM],
  ['fr-i-1div-2bde', '09:58', '10:35', 500, KURGAN_AM],
  ...each(bns('fr-30e', [4, 5]), '10:20', '10:40', 60, KURGAN_AM),
  // ---- the storm of the Kurgan battery (14:30-15:35): Gérard, Broussier, the cavalry of II and IV Corps
  ['fr-i-3div-1bde', '14:30', '15:30', 400, KURGAN_PM],
  ['fr-i-3div-2bde', '14:30', '15:30', 400, KURGAN_PM],
  ['fr-i-3div-3bde', '14:30', '15:30', 600, KURGAN_PM],
  ['fr-iv-14div-1bde', '14:30', '15:30', 900, KURGAN_PM],
  ['fr-9e-1', '14:48', '15:11', 100, KURGAN_PM],
  ...each(bns('fr-9e', [2, 3, 4]), '14:50', '15:30', 150, KURGAN_PM),
  ['fr-35e-1', '14:50', '15:11', 100, KURGAN_PM],
  ...each(bns('fr-35e', [2, 3, 4]), '14:50', '15:30', 150, KURGAN_PM),
  ...each(['fr-iv-cav-12bde', 'fr-iv-cav-13bde'], '14:30', '15:30', 150, KURGAN_PM),
  ...each(['fr-iv-bav-21bde', 'fr-iv-bav-22bde'], '14:30', '15:30', 200, KURGAN_PM),
  ['fr-iicav-2lc-7bde', '14:30', '15:35', 100, KURGAN_PM],
  ['fr-iicav-2lc-8bde', '14:30', '15:35', 150, KURGAN_PM],
  ['fr-iicav-2lc-16bde', '14:30', '15:35', 200, KURGAN_PM],
  ['fr-iicav-2cuir-1bde', '14:44', '14:54', 60, KURGAN_PM],
  ['fr-iicav-2cuir-2bde', '15:26', '15:34', 60, KURGAN_PM],
  ['fr-iicav-2cuir-3bde', '15:26', '15:34', 70, KURGAN_PM],
  ...each(['fr-iicav-4cuir-1bde', 'fr-iicav-4cuir-2bde'], '14:30', '15:35', 100, KURGAN_PM),
  ['fr-iicav-4cuir-3bde', '14:30', '15:35', 120, KURGAN_PM],
  ['fr-saxon-zastrow', '14:52', '15:01', 30, KURGAN_PM],
  ['fr-saxon-gdc', '15:26', '15:34', 40, KURGAN_PM],
  ['fr-iv-art', '09:00', '16:00', 50, KURGAN_PM],
  ['fr-i-3div-art', '14:30', '16:00', 30, KURGAN_PM],
];

const RUSSIAN: Loss[] = [
  // ---- the flèches (06:30-10:15): Vorontsov's combined grenadiers, Neverovsky, Konovnitsyn, Raevsky's 12th
  // Division, the 2nd Grenadier Division in Bagration's counter-attack, the 2nd Army's guns, Duka's cuirassiers
  ...each(['ru-cg-12-1', 'ru-cg-12-2'], '06:35', '07:47', 100, FLECHES),
  ['ru-cg-7-1', '07:36', '07:47', 250, FLECHES],
  ['ru-cg-7-2', '07:36', '08:30', 350, FLECHES],
  ['ru-cg-24-1', '08:52', '09:49', 80, FLECHES],
  ...each(['ru-cg-24-2', 'ru-cg-2g-1', 'ru-cg-2g-2', 'ru-cg-26-2', 'ru-cg-27-1', 'ru-cg-27-2'], '09:20', '09:50', 200, FLECHES),
  ...each(['ru-odessa-1', 'ru-odessa-3', 'ru-vilna-1', 'ru-vilna-3'], '07:49', '08:30', 80, FLECHES),
  ...each(['ru-tarnopol-1', 'ru-tarnopol-3'], '08:52', '09:50', 50, FLECHES),
  ...each(['ru-simbirsk-1', 'ru-simbirsk-3'], '07:49', '09:50', 200, FLECHES),
  ...each(['ru-49j-1', 'ru-49j-3', 'ru-50j-1', 'ru-50j-3'], '06:25', '10:00', 150, FLECHES),
  ['ru-iii-3div-1bde', '08:52', '10:15', 400, FLECHES],
  ['ru-iii-3div-2bde', '08:52', '10:15', 350, FLECHES],
  ['ru-vii-12div-1bde', '08:00', '10:15', 900, FLECHES],
  ['ru-vii-12div-2bde', '08:00', '10:15', 900, FLECHES],
  ['ru-vii-12div-3bde', '08:00', '10:15', 800, FLECHES],
  ['ru-viii-2grdiv-1bde', '10:01', '10:15', 300, FLECHES],
  ['ru-viii-2grdiv-2bde', '10:01', '10:15', 300, FLECHES],
  ['ru-2cuir-1bde', '08:55', '09:20', 250, FLECHES],
  ['ru-2wa-art-23', '06:05', '07:47', 40, FLECHES],
  ['ru-2wa-art-26', '06:05', '07:47', 30, FLECHES],
  ['ru-2wa-art-2', '06:05', '10:00', 120, FLECHES],
  ['ru-2wa-art-12', '06:05', '10:15', 150, FLECHES],
  ['ru-viii-2cgdiv-art', '06:05', '08:41', 50, FLECHES],
  ['ru-viii-art', '06:05', '11:50', 150, FLECHES],
  // ---- Semyonovskoye (10:30-13:00) and the fire there until dark: the 2nd Grenadiers, Eugen of Württemberg, the
  // Guard, Duka's and Sievers's horse
  ['ru-viii-2grdiv-1bde', '11:20', '11:50', 300, SEMYON],
  ['ru-viii-2grdiv-2bde', '11:20', '11:50', 300, SEMYON],
  ['ru-viii-2grdiv-3bde', '11:20', '11:50', 1000, SEMYON],
  ...each(['ru-ii-4div-1bde', 'ru-ii-4div-2bde', 'ru-ii-4div-3bde'], '10:30', '12:30', 900, SEMYON),
  ['ru-ii-4div-art', '10:30', '12:30', 80, SEMYON],
  ...each(bns('ru-lg-izmailovsky', [1, 2, 3]), '11:50', '13:10', 200, SEMYON),
  ...each(bns('ru-lg-lithuanian', [1, 2, 3]), '11:50', '13:10', 250, SEMYON),
  ['ru-lg-finland', '11:00', '13:30', 700, SEMYON],
  ['ru-v-gddiv-1bde', '12:45', '18:20', 500, CANNONADE],
  ['ru-v-1cgbde', '12:00', '16:00', 300, CANNONADE],
  ['ru-v-gddiv-art', '12:00', '18:20', 80, CANNONADE],
  ['ru-v-1cuir-2bde', '12:37', '12:49', 250, SEMYON],
  ['ru-2cuir-1bde', '12:00', '15:00', 150, SEMYON],
  ['ru-2cuir-2bde', '12:00', '15:00', 500, SEMYON],
  ['ru-4cav-1bde', '10:30', '12:00', 150, SEMYON],
  ['ru-4cav-2bde', '10:30', '12:00', 150, SEMYON],
  ['ru-4cav-3bde', '10:30', '12:00', 300, SEMYON],
  // ---- Borodino (06:08-07:10): the Life Guard Jäger and the jäger on the Gorki bank
  ['ru-lg-jager-1', '06:08', '06:40', 50, BORODINO],
  ['ru-lg-jager-2', '06:08', '06:40', 50, BORODINO],
  ['ru-lg-jager-3', '06:08', '07:10', 100, BORODINO],
  ['ru-iv-11div-3bde', '06:47', '07:10', 150, BORODINO],
  // ---- the Kurgan battery in the morning (09:42-10:35): Paskevich's 26th Division, Yermolov's counter-attack
  ['ru-vii-26div-1bde', '10:12', '10:32', 600, KURGAN_AM],
  ['ru-vii-26div-2bde', '09:42', '10:32', 600, KURGAN_AM],
  ['ru-vii-26div-3bde', '09:42', '09:58', 400, KURGAN_AM],
  ['ru-vi-24div-3bde', '10:12', '10:32', 150, KURGAN_AM],
  // ---- the storm of the Kurgan battery (14:30-15:40) and the fire behind it (13:00-16:00): Likhachev, Ostermann-
  // Tolstoy, Dokhturov's 7th Division, Korf's and Kreutz's horse, the Guard cuirassiers, the reserve guns
  ['ru-vi-24div-2bde', '14:30', '15:07', 150, KURGAN_PM],
  ['ru-vi-24div-3bde', '14:30', '14:43', 150, KURGAN_PM],
  ['ru-vi-24div-art', '14:30', '15:30', 150, KURGAN_PM],
  ['ru-iv-11div-1bde', '13:00', '15:50', 500, BEHIND],
  ['ru-iv-11div-2bde', '13:00', '16:00', 800, BEHIND],
  ['ru-iv-11div-3bde', '13:00', '16:00', 300, BEHIND],
  ['ru-iv-23div-1bde', '14:56', '15:50', 500, KURGAN_PM],
  ['ru-iv-23div-2bde', '13:00', '16:00', 800, BEHIND],
  ['ru-iv-2cgbde', '13:00', '16:00', 300, BEHIND],
  ['ru-iv-11div-art', '13:00', '16:00', 100, BEHIND],
  ['ru-iv-23div-art', '13:00', '16:00', 50, BEHIND],
  ...each(['ru-vi-7div-1bde', 'ru-vi-7div-2bde', 'ru-vi-7div-3bde'], '14:30', '16:00', 600, BEHIND),
  ['ru-vi-7div-art', '14:30', '16:00', 100, BEHIND],
  ['ru-2cav-1bde', '14:30', '15:40', 150, KURGAN_PM],
  ['ru-2cav-2bde', '14:30', '15:40', 500, KURGAN_PM],
  ...each(['ru-3cav-1bde', 'ru-3cav-2bde'], '14:30', '15:40', 150, KURGAN_PM),
  ['ru-3cav-3bde', '14:30', '15:40', 500, KURGAN_PM],
  ['ru-v-1cuir-1bde', '15:26', '15:35', 150, KURGAN_PM],
  ['ru-1wa-art-1', '14:30', '16:00', 80, BEHIND],
  ['ru-1wa-art-3', '06:05', '16:00', 60, BEHIND],
  ['ru-1wa-art-2res', '14:30', '16:00', 150, BEHIND],
  ['ru-1wa-art-3res', '14:30', '16:00', 80, BEHIND],
  ['ru-1wa-art-4rep', '14:30', '16:00', 40, BEHIND],
  // ---- Utitsa (07:50-09:00, 11:38-13:00, 16:12-17:00): Tuchkov, Baggovut's 17th Division, Shakhovsky's jäger
  ['ru-iii-3div-3bde', '07:50', '09:00', 300, UTITSA],
  ['ru-iii-3div-3bde', '16:12', '17:00', 200, UTITSA],
  ['ru-iii-1grdiv-1bde', '11:38', '12:10', 300, UTITSA],
  ['ru-iii-1grdiv-1bde', '16:12', '17:00', 200, UTITSA],
  ...each(['ru-pavlovsk-1', 'ru-pavlovsk-3', 'ru-yekaterinoslav-1', 'ru-yekaterinoslav-3'], '11:44', '12:06', 100, UTITSA),
  ['ru-iii-1grdiv-3bde', '11:38', '13:00', 700, UTITSA],
  ...each(['ru-ii-17div-1bde', 'ru-ii-17div-2bde'], '11:38', '13:00', 500, UTITSA),
  ['ru-ii-17div-3bde', '12:14', '17:00', 300, UTITSA],
  ['ru-ii-17div-art', '11:38', '17:00', 80, UTITSA],
  ['ru-iii-3div-art', '08:30', '17:00', 80, UTITSA],
  ['ru-karpov', '16:12', '17:00', 100, UTITSA],
  ['ru-opol-moscow-1div', '11:38', '13:00', 200, UTITSA],
  // ---- Uvarov's raid (11:46-12:20)
  ['ru-1cav-2bde', '11:46', '11:52', 60, RAID],
  ['ru-1cav-3bde', '12:08', '12:14', 60, RAID],
  ['ru-1cav-1bde', '12:00', '13:00', 40, RAID],
  ['ru-platov-sep', '12:10', '12:20', 50, RAID],
  ['ru-platov-1bde', '12:03', '12:13', 50, RAID],
];

export function losses(w: Borodino): void {
  const { b } = w;
  const flat = flattenOob(b.oob);
  /** the leaf and every ancestor tracked at this point (brigades kept at their battalions' centre) */
  const chain = (id: string): string[] => {
    const out = [id];
    for (let p = flat.get(id)!.parentId; p; p = flat.get(p)!.parentId) if (b.has(p)) out.push(p);
    return out;
  };
  /** the first minute from `t` on with no keyframe of any unit in `ids` */
  const free = (ids: string[], t: string, after = -1): number => {
    const taken = new Set(ids.flatMap((id) => b.keyframes(id).map((k) => b.minutes(k.t))));
    let m = Math.max(b.minutes(t), after + 1);
    while (taken.has(m)) m++;
    return m;
  };
  const put = (list: Loss[], why: string) => {
    for (const [id, from, to, n, where] of list) {
      if (!b.has(id) || [...flat.values()].some((e) => e.parentId === id && b.has(e.node.id))) throw new Error(`losses: ${id} is not a tracked leaf`);
      const ids = chain(id);
      const m0 = free(ids, from);
      for (const u of ids) b.lose(u, b.isoAt(m0), 0, { src: src('mik') });
      const m1 = free(ids, to, m0);
      for (const u of ids) b.lose(u, b.isoAt(m1), n, { note: `Losses in ${where}: ${why}`, src: src('mik') });
    }
  };
  put(FRENCH, NOTE.fr);
  put(RUSSIAN, NOTE.ru);
}
