/**
 * The day's losses, brought to the sourced totals. The phase scripts give each unit the losses its own fight
 * suggests; summed at 17:00 they come out far below the historical figures. This pass adds the difference to the
 * units that fought hardest, spread over the fights they were in (TrackBuilder.lose: the men fall from the
 * previous keyframe to the moment given, and every later keyframe keeps the loss).
 *
 * Totals at 17:00 (killed and wounded: first-keyframe men less 17:00 men, or less men at surrender):
 * - French: about 8,800 (Duffy, Goetz: 8,800-9,000 killed and wounded). The added 4,616 go to Saint-Hilaire (+1,418) and Vandamme (+1,329) on
 *   the Pratzen, the Staré Vinohrady and at Augezd, Legrand (+1,315) at Telnitz and Sokolnitz, and Friant (+554)
 *   at Sokolnitz. The split between divisions and battalions is estimated; only the side total is sourced.
 * - Austrians: about 5,900 (Duffy, Goetz). The added 2,140 go to Kollowrat's brigades, which lost the Pratzen
 *   (10:00-11:00).
 * - Russians taken: about 9,850, Stutterheim's "6,000" at Sokolnitz (the 2nd and 3rd columns, with their guns)
 *   and "4,000" at Augezd. The men of the Sokolnitz units at their surrender come down from 9,754 (with the 600
 *   gunners taken on the slope, 10,354) to 5,400 (6,000): the rest fell in the day's fight for the village or got
 *   away with Langeron (not tracked).
 */
import type { Time } from '../lib/builder';
import { src, type Austerlitz } from './common';

/** [unit, time, men lost, where] */
type Loss = [string, Time, number, string];

const FR_NOTE = 'the French lost about 8,800 killed and wounded in the day (Duffy, Goetz); this unit\'s share is estimated';
const AU_NOTE = 'the Austrians lost about 5,900 in the day (Duffy, Goetz); this brigade\'s share is estimated';
const RU_NOTE = 'some 6,000 of the 2nd and 3rd columns are left to surrender at Sokolnitz (Stutterheim); the rest fall in the day\'s fight for the village or get away with Langeron (estimated)';

const PRATZEN = 'the fight for the Pratzen heights';
const PRATZEBERG = 'the fight against Kamensky on the Pratzeberg';
const SOKOLNITZ = 'the fight for Sokolnitz';
const TELNITZ = 'the fight for Telnitz';
const VINOHRADY = 'the fight on the Staré Vinohrady';
const GUARD = 'the fight against the Russian Guard';
const AUGEZD = 'the storm of Augezd';

const FRENCH: Loss[] = [
  // Saint-Hilaire: +1,418
  ['fr-iv-10leg-1', '10:27', 120, PRATZEN],
  ['fr-iv-10leg-1', '10:44', 80, PRATZEN],
  ['fr-iv-10leg-2', '10:10', 80, PRATZEN],
  ['fr-iv-10leg-2', '10:45', 70, PRATZEN],
  ['fr-iv-14lig', '10:40', 150, PRATZEN],
  ['fr-iv-14lig', '11:42', 100, PRATZEBERG],
  ['fr-iv-14lig', '15:05', 100, SOKOLNITZ],
  ['fr-iv-36lig-1', '10:40', 60, PRATZEN],
  ['fr-iv-36lig-1', '11:42', 40, PRATZEBERG],
  ['fr-iv-36lig-1', '15:05', 50, SOKOLNITZ],
  ['fr-iv-36lig-2', '10:40', 60, PRATZEN],
  ['fr-iv-36lig-2', '11:42', 40, PRATZEBERG],
  ['fr-iv-36lig-2', '15:05', 50, SOKOLNITZ],
  ['fr-iv-sthilaire-3bde', '10:40', 150, PRATZEN],
  ['fr-iv-sthilaire-3bde', '11:42', 118, PRATZEBERG],
  ['fr-iv-sthilaire-3bde', '15:05', 150, SOKOLNITZ],
  // Vandamme: +1,329
  ['fr-iv-vandamme-1bde', '10:35', 130, VINOHRADY],
  ['fr-iv-vandamme-1bde', '13:02', 200, GUARD],
  ['fr-iv-4lig-1', '10:35', 50, VINOHRADY],
  ['fr-iv-4lig-1', '12:58', 120, GUARD],
  ['fr-iv-4lig-2', '10:35', 70, VINOHRADY],
  ['fr-iv-4lig-2', '14:25', 100, AUGEZD],
  ['fr-iv-28lig', '10:35', 100, VINOHRADY],
  ['fr-iv-28lig', '12:55', 50, GUARD],
  ['fr-iv-28lig', '14:24', 100, AUGEZD],
  ['fr-iv-vandamme-3bde', '10:35', 200, VINOHRADY],
  ['fr-iv-vandamme-3bde', '14:23', 209, AUGEZD],
  // Legrand: +1,315
  ['fr-iv-3lig-1', '07:45', 120, TELNITZ],
  ['fr-iv-3lig-1', '08:30', 130, TELNITZ],
  ['fr-iv-3lig-2', '07:45', 100, TELNITZ],
  ['fr-iv-3lig-2', '08:33', 120, TELNITZ],
  ['fr-iv-tir-corses', '07:50', 40, TELNITZ],
  ['fr-iv-tir-corses', '08:20', 40, TELNITZ],
  ['fr-iv-tir-po', '07:50', 35, TELNITZ],
  ['fr-iv-tir-po', '08:20', 30, TELNITZ],
  ['fr-iv-26leg-1', '09:25', 120, SOKOLNITZ],
  ['fr-iv-26leg-1', '12:15', 80, SOKOLNITZ],
  ['fr-iv-26leg-2', '09:25', 120, SOKOLNITZ],
  ['fr-iv-26leg-2', '12:15', 80, SOKOLNITZ],
  ['fr-iv-legrand-3bde', '10:45', 120, SOKOLNITZ],
  ['fr-iv-legrand-3bde', '12:30', 80, SOKOLNITZ],
  ['fr-iv-legrand-3bde', '14:50', 100, SOKOLNITZ],
  // Friant: +554
  ['fr-iii-friant-1bde', '09:50', 100, SOKOLNITZ],
  ['fr-iii-friant-1bde', '12:15', 60, SOKOLNITZ],
  ['fr-iii-friant-1bde', '15:04', 60, SOKOLNITZ],
  ['fr-iii-friant-2bde', '10:20', 120, SOKOLNITZ],
  ['fr-iii-friant-2bde', '12:45', 60, SOKOLNITZ],
  ['fr-iii-friant-2bde', '15:04', 54, SOKOLNITZ],
  ['fr-iii-friant-3bde', '09:20', 50, TELNITZ],
  ['fr-iii-friant-3bde', '10:35', 50, SOKOLNITZ],
];

const AUSTRIAN: Loss[] = [
  // Kollowrat: +2,140
  ['au-col4-rottermund', '10:22', 400, PRATZEN],
  ['au-col4-rottermund', '10:45', 350, PRATZEN],
  ['au-col4-rottermund', '10:56', 200, PRATZEN],
  ['au-col4-jurczik', '10:22', 400, PRATZEN],
  ['au-col4-jurczik', '10:45', 400, PRATZEN],
  ['au-col4-jurczik', '10:56', 200, PRATZEN],
  ['au-col4-art', '10:45', 80, PRATZEN],
  ['au-col4-art', '10:56', 40, PRATZEN],
  ['au-col4-pion', '10:45', 70, PRATZEN],
];

const RUSSIAN: Loss[] = [
  // the Sokolnitz prisoners down to Stutterheim's 6,000: -4,354
  ['ru-col2-8jag', '09:47', 200, SOKOLNITZ],
  ['ru-col2-8jag', '15:05', 180, SOKOLNITZ],
  ['ru-col2-vyborg', '10:20', 400, SOKOLNITZ],
  ['ru-col2-vyborg', '15:05', 360, SOKOLNITZ],
  ['ru-col3-7jag', '09:30', 200, SOKOLNITZ],
  ['ru-col3-7jag', '15:05', 140, SOKOLNITZ],
  ['ru-col3-galicia', '10:58', 300, SOKOLNITZ],
  ['ru-col3-galicia', '15:06', 328, SOKOLNITZ],
  ['ru-col3-butyrsk', '10:58', 300, SOKOLNITZ],
  ['ru-col3-butyrsk', '15:06', 328, SOKOLNITZ],
  ['ru-col3-pion', '15:06', 70, SOKOLNITZ],
  ['ru-col3-narva', '12:00', 400, SOKOLNITZ],
  ['ru-col3-narva', '15:06', 490, SOKOLNITZ],
  ['ru-col3-azov', '10:58', 150, SOKOLNITZ],
  ['ru-col3-azov', '15:06', 179, SOKOLNITZ],
  ['ru-col3-podolsk', '10:58', 150, SOKOLNITZ],
  ['ru-col3-podolsk', '15:06', 179, SOKOLNITZ],
];

export function losses(w: Austerlitz): void {
  const put = (list: Loss[], why: string, refs: string[]) => {
    for (const [id, t, n, where] of list) w.b.lose(id, t, n, { note: `Losses in ${where}: ${why}`, src: refs });
  };
  put(FRENCH, FR_NOTE, src('duffyGoetz'));
  put(AUSTRIAN, AU_NOTE, src('duffyGoetz'));
  put(RUSSIAN, RU_NOTE, src('stutDuffy'));
}
