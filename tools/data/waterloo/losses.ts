/**
 * Anglo-Allied casualties not already drawn by the phase scripts (ruling R34).
 *
 * The phase scripts take men off where a unit is seen to suffer (a charge, a melee, the fall of La Haye Sainte).
 * That left the Anglo-Allied army some 9,100 down at 21:30 against the ~15,000 killed and wounded of the returns
 * (~17,000 with the missing). The rest was lost to the cannonade and to musketry over hours, in squares and lines
 * that hardly moved: it is added here, after all phases, as dated losses (TrackBuilder.lose) that carry through
 * every later keyframe, so nothing authored later is undone and men never rises.
 *
 * Unit totals follow the regimental returns as Siborne prints them and Adkin tabulates them; the share of a total
 * that falls at a given hour, and the hour itself, are estimated, and every entry says so in its note. Missing
 * men (stragglers, the Cumberland Hussars who left the field) are not counted.
 */
import { ESTIMATED } from '../lib/builder';
import type { Waterloo } from './common';

/** time, unit, men lost, why (the note's first half) */
const LOSSES: [string, string, number, string][] = [
  // d'Erlon's attack, 13:30-15:00
  ['14:10', 'nl-2div-1bde', 250, "Bylandt's brigade under the grand battery and d'Erlon's attack"],
  ['14:20', 'br-5div-8bde', 300, "Kempt's brigade beats off d'Erlon's columns; Picton is killed at its head"],
  ['14:25', 'br-5div-9bde', 250, "Pack's brigade beats off d'Erlon's columns"],
  // the afternoon: cannonade, the cavalry charges on the squares, Hougoumont, 15:00-18:00
  ['16:00', 'br-1div-art-sandham', 30, 'Gunners lost to counter-battery fire'],
  ['16:05', 'br-2div-art-bolton', 30, 'Gunners lost to counter-battery fire'],
  ['16:10', 'br-5div-art-rogers', 30, 'Gunners lost to counter-battery fire'],
  ['16:15', 'br-6div-art-sinclair', 30, 'Gunners lost to counter-battery fire'],
  ['16:20', 'al-cav-art-mercer', 30, "Gunners lost under fire and the cavalry charges (Mercer's journal)"],
  ['16:25', 'br-2div-art-sympher', 30, 'Gunners lost to counter-battery fire'],
  ['16:30', 'br-4div-art-rettberg', 30, 'Gunners lost to counter-battery fire'],
  ['16:35', 'al-cav-art-bull', 30, 'Gunners lost to counter-battery fire'],
  ['16:30', 'br-6div-4hanbde', 250, "Best's Hanoverians under the cannonade east of the chaussée"],
  ['16:30', 'nl-cavdiv-hvbde', 200, "Trip's carabiniers in the counter-charges on the French cavalry"],
  ['16:40', 'nl-cavdiv-1ltbde', 150, "Ghigny's light cavalry in the counter-charges"],
  ['16:50', 'nl-cavdiv-2ltbde', 200, "Van Merlen's light cavalry in the counter-charges; van Merlen is killed"],
  ['16:40', 'br-1div-2bde-coldstream-2', 200, 'The Coldstream in and about Hougoumont'],
  ['16:45', 'br-cav-3bde', 200, "Dörnberg's brigade in the counter-charges on the French cavalry"],
  ['16:50', 'br-cav-5bde', 150, "Grant's brigade (the 7th Hussars above all) in the counter-charges"],
  ['16:50', 'br-2div-1kglbde', 450, "Du Plat's KGL squares on the right under the cavalry and the guns; du Plat is mortally wounded"],
  ['17:00', 'br-4div-4bde', 200, "Mitchell's brigade in square on the right under the cannonade"],
  ['17:00', 'br-5div-5hanbde', 100, "Vincke's Hanoverians under the cannonade on the left"],
  ['17:00', 'nl-2div-2bde-oranjenassau-1', 50, "Saxe-Weimar's Nassauers skirmishing about Papelotte"],
  ['17:00', 'nl-2div-2bde-nassau2-2', 50, "Saxe-Weimar's Nassauers skirmishing about Papelotte"],
  ['17:10', 'br-3div-5bde', 250, "Halkett's squares under the cannonade and the cavalry charges"],
  ['17:20', 'br-1div-1bde-1gds-2', 100, "Maitland's Guards in square under the cannonade"],
  ['17:20', 'br-1div-1bde-1gds-3', 100, "Maitland's Guards in square under the cannonade"],
  ['17:30', 'br-2div-3hanbde', 200, "Hew Halkett's Landwehr in square behind Hougoumont"],
  ['17:30', 'na-bde-1', 250, "Kruse's Nassauers in the centre under the cannonade and the cavalry"],
  ['17:35', 'na-bde-2', 300, "Kruse's Nassauers in the centre under the cannonade and the cavalry"],
  ['17:40', 'br-6div-10bde', 300, "Lambert's brigade at the crossroads; the 27th (Inniskilling) is shot down in square"],
  // the crisis and the last hour, 18:00-21:30
  ['18:40', 'nl-2div-1bde', 150, "What is left of Bylandt's brigade, behind the crest by the crossroads"],
  ['19:15', 'br-6div-10bde', 300, "Lambert's brigade holds the crossroads once La Haye Sainte has fallen; the 27th loses two in three"],
  ['20:01', 'nl-3div-2bde', 150, "D'Aubremé's brigade under fire behind the Guards"],
  ['20:10', 'br-3div-5bde', 150, "Halkett's brigade against the Grenadiers of the Middle Guard"],
  ['20:19', 'br-1div-1bde-1gds-2', 60, "Maitland's Guards against the Chasseurs of the Middle Guard"],
  ['20:19', 'br-1div-1bde-1gds-3', 60, "Maitland's Guards against the Chasseurs of the Middle Guard"],
  ['20:20', 'nl-3div-1bde', 150, "Detmers' brigade in its charge on the Grenadiers"],
  ['20:45', 'br-2div-3hanbde', 100, "Hew Halkett's Landwehr pressing the last Guard battalions"],
];

export function allLosses(w: Waterloo): void {
  const { b } = w;
  for (const [t, id, lost, why] of LOSSES) {
    let m = b.minutes(t);
    // the first free minute at or after t (a loss never lands on an authored keyframe)
    while (b.keyframes(id).some((k) => b.minutes(k.t) === m)) m++;
    b.lose(id, b.isoAt(m), lost, {
      note: `${why}: ${lost} men lost. The unit's Waterloo loss is from the returns (Siborne; Adkin); the share falling here, and when, is estimated`,
      confidence: ESTIMATED,
      src: ['siborne', 'adkin'],
    });
  }
}

/** for the report: men lost here, in all */
export const LOSSES_TOTAL = LOSSES.reduce((s, l) => s + l[2], 0);
