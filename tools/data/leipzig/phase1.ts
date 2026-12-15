/**
 * Phase 1, 16 October 07:00-12:00: the first period of the battle of Wachau (the Allied columns of Kleist,
 * Eugen of Württemberg, Gortchakow and Klenau against Poniatowski, Victor and Lauriston; Wachau, Markkleeberg
 * and Liebertwolkwitz), Meerveldt's attacks on the Pleisse crossings, Macdonald's march from Taucha, Gyulai's
 * advance on Lindenau, and in the north Marmont falling back from Lindenthal to the Möckern line as Blücher
 * leaves Schkeuditz.
 *
 * Narrative and times: Petre (1912), pp. 318-347, which follows Friederich's Prussian General Staff history,
 * unless a keyframe says otherwise. Petre gives few positions to the metre: deployments are read off his text
 * against the villages of the map and are 'reconstructed'; reserve and march positions that he does not give
 * are 'estimated'.
 *
 * Not on the map in this phase (events say where they are): the Russian and Prussian Guards and the Russian
 * grenadiers and cuirassiers (marching from beyond the Pleisse and from Gruhna), Colloredo's I Army Abteilung,
 * the Austrian army artillery reserve, Langeron and Sacken (Radefeld, Schkeuditz), Delmas (on the Düben road),
 * Reynier (Düben), and the armies of the North and of Poland.
 */
import { ESTIMATED } from '../lib/builder';
import { bearing, dist, local, type Vec } from '../lib/geo';
import type { Confidence, UnitState } from '../../../src/data/schema';
import { src, type Leipzig, type Pose } from './common';

const P = (x: number, y: number, facing: number, formation: Pose['formation'], extra: Partial<Pose> = {}): Pose => ({ at: [x, y], facing, formation, ...extra });

/** Metres of a polyline. */

const hhmm = (m: number): string => `${String(7 + Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Minutes after 07:00 of an "HH:MM" on the 16th. */
const mins = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  return (h! - 7) * 60 + m!;
};

/**
 * A column on the march: groups (head first) leave `start` together from their present poses (each already one
 * `spacing` behind the one in front) and follow `route` at `speed` m/min to their own deployment poses, so
 * they arrive one after another. With `enter`, a group has no pose yet: it appears at route[0] at its turn.
 */
export function column(w: Leipzig, groups: { g: string; to: Pose; note?: string }[], route: Vec[], start: string, speed: number, opts: { enter?: boolean; state?: UnitState; confidence?: Confidence } = {}): void {
  const m = w.b.minutes(start);
  let clear = -Infinity;
  for (const { g, to, note } of groups) {
    clear = w.convoy(g, m, route, to, speed, { state: opts.state ?? 'holding', confidence: opts.confidence ?? ESTIMATED, src: src('petre'), note }, clear + 60 / speed);
  }
}

/** Two units in melee from `t` to `t2`: their contact zone is the clear point nearest `near`. */
export function melee(w: Leipzig, a: string, b: string, t: string, t2: string, near: Vec, fromA: number, k: { menA?: number[]; menB?: number[]; note?: string; noteB?: string; conf?: 'documented' | 'reconstructed' | 'estimated' } = {}): Vec {
  const mid = w.meleeSpot(near);
  const off = (bear: number, d: number): Vec => [mid[0] + Math.sin((bear * Math.PI) / 180) * d, mid[1] - Math.cos((bear * Math.PI) / 180) * d];
  const A = off(fromA, 45);
  const B = off(fromA + 180, 45);
  const conf = k.conf ?? 'reconstructed';
  w.holdUntil(b, t);
  // a unit already at close quarters (in the village) stands until it goes in
  const la = w.b.last(a, t);
  if (la && dist(la.pos as Vec, mid) < 250) w.holdUntil(a, t);
  w.b.kf(a, t, { pos: A, facing: (fromA + 180) % 360, meleeWith: [b], men: k.menA?.[0], confidence: conf, src: src('petre'), note: k.note });
  w.b.kf(b, t, { pos: B, facing: fromA, meleeWith: [a], men: k.menB?.[0], confidence: conf, src: src('petre'), note: k.noteB ?? k.note });
  w.b.kf(a, t2, { meleeWith: [b], men: k.menA?.[1], confidence: conf, src: src('petre') });
  w.b.kf(b, t2, { meleeWith: [a], men: k.menB?.[1], confidence: conf, src: src('petre') });
  return mid;
}

/**
 * The loser of a melee leaves it when the winner does (at `at`, a minute after it ends): a keyframe on its way from
 * the melee to its next keyframe (already set), exactly where the interpolation puts it then, so its motion is
 * unchanged and only its state changes.
 */
function release(w: Leipzig, id: string, at: string, state: UnitState): void {
  const ma = w.b.minutes(at);
  const A = w.b.last(id, at)!;
  const list = w.b.keyframes(id);
  const N = list.find((k) => w.b.minutes(k.t) > ma)!;
  const m0 = w.b.minutes(A.t);
  const f = (ma - m0) / (w.b.minutes(N.t) - m0);
  const pts: Vec[] = [A.pos as Vec, ...((N.waypoints ?? []) as Vec[]), N.pos as Vec];
  const legs = pts.slice(1).map((p, i) => dist(pts[i]!, p));
  let d = f * legs.reduce((a, l) => a + l, 0);
  let i = 0;
  while (i < legs.length - 1 && d > legs[i]!) d -= legs[i++]!;
  const p = pts[i]!;
  const q = pts[i + 1]!;
  const g = legs[i]! ? d / legs[i]! : 0;
  const turn = ((((N.facing - A.facing) % 360) + 540) % 360) - 180;
  w.b.kf(id, at, {
    pos: [p[0] + (q[0] - p[0]) * g, p[1] + (q[1] - p[1]) * g],
    facing: (A.facing + turn * f + 360) % 360,
    men: A.men + (N.men - A.men) * f,
    morale: Math.round(A.morale + (N.morale - A.morale) * f),
    state,
    confidence: ESTIMATED,
  });
  // the waypoints already passed are behind it
  if (N.waypoints) {
    const rest = N.waypoints.slice(i);
    if (rest.length) N.waypoints = rest;
    else delete N.waypoints;
  }
}

// ---------------------------------------------------------------------------------------------------------
// The French south of Leipzig at 07:00 (Petre p. 329: the line Connewitz-Lössnig-Dölitz-Markkleeberg, Victor
// on both sides of Wachau, Lauriston between Wachau and Liebertwolkwitz, Augereau behind Zuckelhausen, the
// Guard and the cavalry mass in reserve about Probstheida)
// ---------------------------------------------------------------------------------------------------------

const WACHAU_GARRISON = ['fr-ii-4div-ferriere-1-24l', 'fr-ii-4div-ferriere-2-24l'];
const LW_GARRISON = ['fr-v-16div-mandeville-1-152', 'fr-v-16div-mandeville-2-152', 'fr-v-16div-mandeville-3-152'];
const MKB_GARRISON = ['fr-viii-26div-sierawski-1-vist', 'fr-viii-26div-sierawski-2-vist'];

function frenchSouth(w: Leipzig): void {
  const { b, g } = w;
  const t = '07:00';
  const E = { confidence: ESTIMATED };
  // VIII Corps: Markkleeberg to Dölitz; Lefol at Connewitz; Sokolnicki's Polish cavalry at Dösen
  w.gkf('fr-viii-26div-sierawski', t, P(6520, 13010, 180, 'column'), { except: MKB_GARRISON, note: 'Main body of the VIII Corps behind Markkleeberg' });
  w.gkf('fr-viii-26div-malachowski', t, P(7050, 12700, 180, 'column'), E);
  w.gkf('fr-viii-26div-grabowski', t, P(6620, 12000, 250, 'column'), { note: 'Holding the Pleisse crossings at Dölitz and Lössnig' });
  w.gkf('fr-viii-27lcb', t, P(7330, 13060, 180, 'column'), E);
  w.gkf('fr-viii-art', t, P(7650, 13520, 185, 'battery'), E);
  w.gkf('fr-lefol', t, P(6300, 10760, 240, 'column'), { note: "Lefol's small division at Connewitz (regiments de marche newly arrived)" });
  w.gkf('fr-ivcav-7lcd', t, P(7720, 12660, 180, 'column'), { note: 'IV Cavalry Corps under Sokolnicki (Kellermann sick) at Dösen' });
  w.gkf('fr-ivcav-8lcd', t, P(8060, 12660, 180, 'column'));
  w.gkf('fr-ivcav-art', t, P(7900, 12930, 180, 'battery'), E);
  MKB_GARRISON.forEach((id, i) => {
    const near: Vec = i === 0 ? [6430, 13250] : [6560, 13330];
    const p = w.spot(id, near, 180, 'garrison');
    b.kf(id, t, { pos: p, facing: 180, formation: 'garrison', state: 'holding', morale: 80, src: src('petre'), note: 'Polish garrison of Markkleeberg' });
  });

  // II Corps (Victor) on both sides of Wachau; two battalions in the village
  w.gkf('fr-ii-4div-ferriere', t, P(8760, 13560, 180, 'column'), { except: WACHAU_GARRISON });
  w.gkf('fr-ii-4div-brun', t, P(8760, 13250, 180, 'column'), E);
  w.gkf('fr-ii-4div-art', t, P(8760, 13800, 180, 'battery'));
  w.gkf('fr-ii-5div-estko', t, P(9300, 13250, 180, 'column'), E);
  w.gkf('fr-ii-5div-revest', t, P(9300, 12960, 180, 'column'), E);
  w.gkf('fr-ii-5div-art', t, P(8450, 13950, 180, 'battery'), E);
  w.gkf('fr-ii-res', t, P(9700, 14020, 175, 'battery'), E);
  w.gkf('fr-ii-6div-valory', t, P(9860, 13560, 175, 'column'));
  w.gkf('fr-ii-6div-bronikowski', t, P(9860, 13250, 175, 'column'), E);
  w.gkf('fr-ii-6div-art', t, P(9880, 13830, 175, 'battery'));
  WACHAU_GARRISON.forEach((id, i) => {
    const near: Vec = i === 0 ? [9200, 13640] : [9340, 13700];
    b.kf(id, t, { pos: w.spot(id, near, 180, 'garrison'), facing: 180, formation: 'garrison', state: 'holding', morale: 80, src: src('petre'), note: 'Wachau is held by part of Victor\'s corps (which battalions is not recorded: 24e Léger assumed)', confidence: ESTIMATED });
  });

  // V Corps (Lauriston) between Wachau and Liebertwolkwitz; Maison's 16th Division in Liebertwolkwitz
  w.gkf('fr-v-19div-lafitte', t, P(10400, 13460, 175, 'column'), E);
  w.gkf('fr-v-19div-harlet', t, P(10400, 13160, 175, 'column'), E);
  w.gkf('fr-v-19div-art', t, P(10400, 13730, 175, 'battery'), E);
  w.gkf('fr-v-10div-bachelet', t, P(10960, 13360, 170, 'column'), E);
  w.gkf('fr-v-10div-bertrand', t, P(10960, 13060, 170, 'column'), E);
  w.gkf('fr-v-10div-art', t, P(10980, 13630, 170, 'battery'), E);
  w.gkf('fr-v-res', t, P(10660, 13960, 175, 'battery'), E);
  w.gkf('fr-v-16div-mandeville', t, P(11500, 12420, 160, 'column'), { except: LW_GARRISON, note: "Maison's division holds Liebertwolkwitz" });
  w.gkf('fr-v-16div-simmer', t, P(11960, 12620, 120, 'column'), E);
  w.gkf('fr-v-16div-art', t, P(11200, 13260, 170, 'battery'), E);
  w.gkf('fr-v-6lcb', t, P(12150, 12300, 140, 'column'), E);
  const lwSpots: Vec[] = [[11420, 12860], [11610, 12960], [11530, 12790]];
  LW_GARRISON.forEach((id, i) => {
    b.kf(id, t, { pos: w.spot(id, lwSpots[i]!, 160, 'garrison'), facing: 160, formation: 'garrison', state: 'holding', morale: 80, src: src('petre'), note: i === 2 ? 'In the church of Liebertwolkwitz' : 'Liebertwolkwitz, much ruined in the cavalry fight of the 14th' });
  });

  // IX Corps (Augereau) behind Zuckelhausen
  w.gkf('fr-ix-51div', t, P(10450, 10150, 180, 'column', { artAhead: -70 }), { note: "Augereau's IX Corps behind Zuckelhausen" });
  w.gkf('fr-ix-52div', t, P(11300, 10100, 180, 'column', { artAhead: -70 }));

  // the Guard and the cavalry mass in reserve about Probstheida (positions estimated)
  w.gkf('fr-guard-og1', t, P(9300, 10700, 180, 'column'), { ...E, morale: 95, note: "Friant's Old Guard division at Probstheida" });
  w.gkf('fr-guard-og2', t, P(9800, 10700, 180, 'column'), { ...E, morale: 95, note: "Curial's Old Guard division" });
  w.gkf('fr-guard-yg1-1div', t, P(9300, 11250, 180, 'column'), { ...E, morale: 85, note: "Oudinot's I Young Guard Corps" });
  w.gkf('fr-guard-yg1-3div', t, P(9920, 11250, 180, 'column'), { ...E, morale: 85 });
  w.gkf('fr-guard-yg2-2div', t, P(10540, 11250, 180, 'column'), { ...E, morale: 85, note: "Mortier's II Young Guard Corps" });
  w.gkf('fr-guard-yg2-4div', t, P(11160, 11250, 180, 'column'), { ...E, morale: 85 });
  w.gkf('fr-guard-art', t, P(10600, 9700, 180, 'battery'), { ...E, morale: 90, note: "The Guard artillery reserve under Drouot" });
  // cavalry west of the Probstheida-Meusdorf road, three lines
  const cav1 = w.row([8150, 10900], 180, [
    { id: 'fr-icav-1lcd', formation: 'column' }, { id: 'fr-icav-2lcd', formation: 'column' }, { id: 'fr-icav-3lcd', formation: 'column' },
    { id: 'fr-icav-1hcd', formation: 'column' }, { id: 'fr-icav-3hcd', formation: 'column' },
  ], 70);
  for (const [id] of cav1) w.gkf(id, t, P(...gw(w, id, cav1), 180, 'column'), { ...E, note: id === 'fr-icav-1lcd' ? "Latour-Maubourg's I Cavalry Corps" : undefined });
  w.gkf('fr-icav-art', t, P(8150, 10700, 180, 'battery'), E);
  const cav2Ids = ['fr-guard-cav-1div-colbert', 'fr-guard-cav-1div-pinteville', 'fr-guard-cav-2div-krasinski', 'fr-guard-cav-2div-castex', 'fr-guard-cav-3div-lyon', 'fr-guard-cav-3div-letort', 'fr-guard-cav-3div-laferriere'];
  const cav2 = w.row([8150, 11400], 180, cav2Ids.map((id) => ({ id, formation: 'column' as const })), 60);
  for (const [id] of cav2) w.gkf(id, t, P(...gw(w, id, cav2), 180, 'column'), { ...E, morale: 90, note: id === 'fr-guard-cav-1div-colbert' ? 'Guard cavalry (Nansouty)' : undefined });
  const cav2a = w.row([8150, 11220], 180, ['fr-guard-cav-1div-art', 'fr-guard-cav-2div-art', 'fr-guard-cav-3div-art'].map((id) => ({ id, formation: 'battery' as const })), 120);
  for (const [id, p] of cav2a) w.gkf(id, t, P(p[0], p[1], 180, 'battery'), { ...E, morale: 90 });
  const cav3Ids = ['fr-vcav-9lcd-klicki', 'fr-vcav-9lcd-vial', 'fr-vcav-5hcd-queunot', 'fr-vcav-5hcd-collaert', 'fr-vcav-6hcd-lamotte', 'fr-vcav-6hcd-montelegier'];
  const cav3 = w.row([8150, 11900], 180, cav3Ids.map((id) => ({ id, formation: 'column' as const })), 60);
  for (const [id] of cav3) w.gkf(id, t, P(...gw(w, id, cav3), 180, 'column'), { ...E, note: id === 'fr-vcav-9lcd-klicki' ? "Pajol's V Cavalry Corps" : undefined });
  w.gkf('fr-vcav-art', t, P(8150, 11720, 180, 'battery'), E);
}

/** A group's anchor from a row of groups laid out by `row` (the row places single leaves; for a group the
 * returned point is the centre of its frontage, which is where its pose anchor goes). */
function gw(_w: Leipzig, id: string, m: Map<string, Vec>): [number, number] {
  const p = m.get(id)!;
  return [p[0], p[1]];
}

// ---------------------------------------------------------------------------------------------------------
// The Allied columns south of Leipzig (Petre p. 331: Wittgenstein's five columns)
// ---------------------------------------------------------------------------------------------------------

const P9_STORM = ['pr-ii-9bde-1wpr', 'pr-ii-9bde-6res'];
const P12_STORM = ['pr-ii-12bde-2sil', 'pr-ii-12bde-11res'];
const MOHR_STORM = ['au-iv-mohr-paumgarten-wallachill', 'au-iv-mohr-paumgarten-wallach1'];
const KOLMBERG = ['au-iv-hohenlohe-splenyi-wurttemberg', 'au-iv-hohenlohe-splenyi-bty'];

function alliedSouthDeploy(w: Leipzig): void {
  const t = '07:00';
  const E = { confidence: ESTIMATED };
  // Kleist's column south of Cröbern
  w.gkf('pr-ii-12bde', t, P(8250, 16650, 345, 'column', { artAhead: -70, cavBack: 160 }), { note: "Kleist's column: Prince August of Prussia's 12th Brigade" });
  w.gkf('ru-witt-i-14div-1bde', t, P(8720, 16560, 345, 'column'), { note: "Helfreich's 14th Division with Kleist" });
  w.gkf('ru-witt-i-14div-2bde', t, P(8720, 16800, 345, 'column'));
  w.gkf('pr-ii-resart', t, P(8350, 17250, 345, 'battery'), E);
  // Eugen of Württemberg at Güldengossa
  w.gkf('ru-witt-ii-3div-1bde', t, P(9700, 16150, 340, 'column'), { note: "Eugen of Württemberg's II Infantry Corps" });
  w.gkf('ru-witt-ii-3div-2bde', t, P(9950, 16150, 340, 'column'));
  w.gkf('ru-witt-ii-3div-3bde', t, P(10200, 16150, 340, 'column'));
  w.gkf('ru-witt-ii-4div-reibnitz', t, P(9780, 16420, 340, 'column'));
  w.gkf('ru-witt-ii-4div-feodorov', t, P(10120, 16420, 340, 'column'));
  w.gkf('ru-witt-ii-art', t, P(10050, 15560, 345, 'battery'), E);
  w.gkf('pr-ii-9bde', t, P(9200, 15950, 345, 'column', { artAhead: -70, cavBack: 160 }), { note: "Klüx's 9th Brigade with Eugen" });
  w.gkf('pr-ii-10bde', t, P(10700, 16600, 345, 'column'), { note: "Pirch's 10th Brigade, Eugen's second line" });
  // Pahlen's cavalry east of Güldengossa, with Kleist's reserve cavalry under Röder
  w.gkf('ru-witt-pahlen-rudinger', t, P(11050, 15500, 340, 'column'), { note: "Pahlen's cavalry, to link Eugen with Gortchakow" });
  w.gkf('ru-witt-pahlen-lissanevich', t, P(11350, 15500, 340, 'column'));
  w.gkf('ru-witt-pahlen-ilovaisky', t, P(11250, 15850, 340, 'column'));
  w.gkf('pr-ii-rescav-wrangel', t, P(11750, 15800, 345, 'column'), { note: "Kleist's reserve cavalry under Röder, with Pahlen (position estimated)", confidence: ESTIMATED });
  w.gkf('pr-ii-rescav-mutius', t, P(11750, 16150, 345, 'column'), E);
  w.gkf('pr-ii-rescav-hb', t, P(11750, 15550, 345, 'battery'), E);
  // Gortchakow between the Universitätsholz and Störmthal
  w.gkf('ru-witt-i-5div', t, P(12950, 16350, 320, 'column'), { note: "Gortchakow's column: the 5th Division" });
  w.gkf('ru-witt-i-art', t, P(12550, 16720, 320, 'battery'), E);
  // Klenau between Fuchshain and the Ober Holz, Ziethen with him
  w.gkf('au-iv-mohr-paumgarten', t, P(15350, 14250, 300, 'column', { artAhead: -70 }), { note: "Klenau's IV Army Abteilung: Mohr's light division" });
  w.gkf('au-iv-hohenlohe-schaffer', t, P(15650, 14750, 300, 'column', { artAhead: -70 }), E);
  w.gkf('au-iv-hohenlohe-splenyi', t, P(16200, 14250, 300, 'column', { artAhead: -70 }), E);
  w.gkf('au-iv-mayer-abele', t, P(16250, 15100, 300, 'column', { artAhead: -70 }), E);
  w.gkf('au-iv-mayer-best', t, P(16600, 15550, 300, 'column', { artAhead: -70 }), E);
  w.gkf('au-iv-mayer-desfours', t, P(16650, 13900, 300, 'column', { artAhead: -70 }), E);
  w.gkf('au-iv-res', t, P(15900, 15450, 300, 'battery'), E);
  w.gkf('pr-ii-11bde', t, P(15200, 15500, 300, 'column', { artAhead: -70 }), { ...E, note: "Ziethen's 11th Brigade with Klenau" });
}

// ---------------------------------------------------------------------------------------------------------
// 08:00-12:00 the attack (Petre pp. 331-334)
// ---------------------------------------------------------------------------------------------------------

function wachau(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  // Eugen advances at 08:00 when the mist clears; Klüx leads on Wachau
  w.gmarch('pr-ii-9bde', '08:00', '08:50', [[9300, 15200]], P(9420, 14500, 345, 'column', { artAhead: -70, cavBack: 160 }), { state: 'forming-up', src: s });
  // the two leading regiments go for the village
  const appr: Vec[] = [[9180, 13990], [9420, 14010]];
  P9_STORM.forEach((id, i) => {
    w.holdUntil(id, '09:20', 0);
    b.kf(id, '09:27', { pos: appr[i], facing: 345, formation: 'column', state: 'marching', confidence: ESTIMATED, src: s });
  });
  w.ghold('pr-ii-9bde', '09:05', { src: s });
  for (const id of WACHAU_GARRISON) b.hold(id, '09:28', { src: s });
  const m1 = melee(w, P9_STORM[0]!, WACHAU_GARRISON[0]!, '09:30', '09:40', [9200, 13700], 190, { menA: [1950, 1800], menB: [560, 470], note: 'Eugen of Württemberg gets into Wachau at 9.30; a furious hand-to-hand fight follows in the village' });
  const m2 = melee(w, P9_STORM[1]!, WACHAU_GARRISON[1]!, '09:31', '09:41', [9480, 13660], 175, { menA: [1950, 1810], menB: [450, 380] });
  void m1; void m2;
  // the garrison is pushed out to the north edge; the Prussians hold the village
  const fslot = (id: string) => w.layout('fr-ii-4div-ferriere', w.pose('fr-ii-4div-ferriere')).get(id)!.pos;
  b.kf(WACHAU_GARRISON[0]!, '09:41', { pos: [9090, 13600], facing: 330, formation: 'column', state: 'rallying', morale: 45, confidence: ESTIMATED, src: s });
  b.kf(WACHAU_GARRISON[1]!, '09:42', { pos: [9520, 13560], facing: 0, formation: 'column', state: 'rallying', morale: 45, confidence: ESTIMATED, src: s });
  b.kf(WACHAU_GARRISON[0]!, '09:52', { pos: fslot(WACHAU_GARRISON[0]!), facing: 180, formation: 'column', state: 'rallying', morale: 50, confidence: 'reconstructed', src: s, note: 'Driven out of Wachau, rallies on its brigade' });
  b.kf(WACHAU_GARRISON[1]!, '09:55', { pos: fslot(WACHAU_GARRISON[1]!), facing: 180, formation: 'column', state: 'rallying', morale: 50, confidence: 'reconstructed', src: s, waypoints: [[9500, 13470], [9300, 13430], [fslot(WACHAU_GARRISON[1]!)[0], 13470]] });
  b.kf(P9_STORM[0]!, '09:41', { pos: w.spot(P9_STORM[0]!, [9230, 13660], 0, 'garrison', 50), facing: 0, formation: 'garrison', state: 'engaged', morale: 65, src: s, note: 'Holding Wachau' });
  b.kf(P9_STORM[1]!, '09:42', { pos: w.spot(P9_STORM[1]!, [9420, 13700], 0, 'garrison', 50), facing: 0, formation: 'garrison', state: 'engaged', morale: 65, src: s });
  // Dufour's 26e Léger counter-attacks from the north (the village changes hands several times)
  const COUNTER = ['fr-ii-5div-estko-2-26l', 'fr-ii-5div-estko-1-26l'];
  for (const id of COUNTER) b.hold(id, '09:55', { src: s });
  COUNTER.forEach((id, i) => b.kf(id, '10:05', { pos: [9110 + i * 370, 13440], facing: 180, formation: 'column', state: 'marching', confidence: ESTIMATED, src: s }));
  w.ghold('fr-ii-5div-estko', '10:04', { except: COUNTER, src: s });
  melee(w, COUNTER[0]!, P9_STORM[0]!, '10:12', '10:22', [9110, 13620], 0, { menA: [530, 470], menB: [1790, 1650], note: 'French counter-attack on Wachau' });
  melee(w, COUNTER[1]!, P9_STORM[1]!, '10:13', '10:23', [9480, 13620], 0, { menA: [530, 480], menB: [1800, 1660] });
  b.kf(COUNTER[0]!, '10:23', { pos: w.spot(COUNTER[0]!, [9230, 13600], 180, 'garrison', 50), facing: 180, formation: 'garrison', state: 'engaged', morale: 65, src: s, note: 'The north half of Wachau retaken' });
  b.kf(COUNTER[1]!, '10:24', { pos: w.spot(COUNTER[1]!, [9350, 13620], 180, 'garrison', 50), facing: 180, formation: 'garrison', state: 'engaged', morale: 65, src: s });
  b.kf(P9_STORM[0]!, '10:23', { pos: w.spot(P9_STORM[0]!, [9200, 13790], 0, 'garrison', 40), facing: 0, formation: 'garrison', state: 'engaged', morale: 55, src: s });
  b.kf(P9_STORM[1]!, '10:24', { pos: w.spot(P9_STORM[1]!, [9380, 13800], 0, 'garrison', 40), facing: 0, formation: 'garrison', state: 'engaged', morale: 55, src: s });
  // the last struggle: by 11:00 Wachau is finally recaptured; Eugen's men take shelter in a fold south of it
  melee(w, COUNTER[0]!, P9_STORM[0]!, '10:45', '10:55', [9210, 13730], 0, { menA: [460, 420], menB: [1620, 1500], note: 'Wachau finally recaptured by the French' });
  melee(w, COUNTER[1]!, P9_STORM[1]!, '10:46', '10:56', [9370, 13760], 0, { menA: [470, 430], menB: [1630, 1510] });
  b.kf(P9_STORM[0]!, '11:05', { pos: [9150, 14250], facing: 350, formation: 'line', state: 'engaged', morale: 45, men: 1480, src: s, note: 'In a fold of the ground south of Wachau, keeping up a continuous fire' });
  b.kf(P9_STORM[1]!, '11:06', { pos: [9470, 14270], facing: 350, formation: 'line', state: 'engaged', morale: 45, men: 1490, src: s });
  release(w, P9_STORM[0]!, '10:56', 'engaged');
  release(w, P9_STORM[1]!, '10:57', 'engaged');
  b.kf(COUNTER[0]!, '10:56', { pos: w.spot(COUNTER[0]!, [9230, 13680], 180, 'garrison', 50), facing: 180, formation: 'garrison', state: 'engaged', morale: 70, src: s });
  b.kf(COUNTER[1]!, '10:57', { pos: w.spot(COUNTER[1]!, [9370, 13730], 180, 'garrison', 50), facing: 180, formation: 'garrison', state: 'engaged', morale: 70, src: s });
  // the beaten garrison battalions rejoin their brigade behind the village
  b.hold(WACHAU_GARRISON[0]!, '10:10', { state: 'holding', morale: 60, confidence: ESTIMATED, src: s, note: 'Back in its place in the brigade' });
  b.hold(WACHAU_GARRISON[1]!, '10:11', { state: 'holding', morale: 60, confidence: ESTIMATED, src: s, note: 'Back in its place in the brigade' });
  // the rest of Klüx's brigade in the fold south of Wachau
  w.gmarch('pr-ii-9bde', '09:28', '09:40', [], P(9200, 14450, 350, 'column', { artAhead: -70, cavBack: 160 }), { except: P9_STORM, state: 'engaged', src: s });
  w.ghold('pr-ii-9bde', '11:00', { except: P9_STORM, state: 'engaged', morale: 55, menFrac: 0.85, src: s });

  // the Russian II Corps attacks between Wachau and the Galgenberg and is held by the artillery
  const eug: [string, Pose][] = [
    ['ru-witt-ii-3div-1bde', P(9760, 14400, 350, 'line')],
    ['ru-witt-ii-3div-2bde', P(10020, 14400, 350, 'line')],
    ['ru-witt-ii-3div-3bde', P(10280, 14400, 350, 'line')],
    ['ru-witt-ii-4div-reibnitz', P(9880, 14740, 350, 'column')],
    ['ru-witt-ii-4div-feodorov', P(10220, 14740, 350, 'column')],
  ];
  for (const [id, pose] of eug) {
    w.gmarch(id, '08:00', '09:10', [], pose, { state: 'forming-up', src: s, waypoints: id === 'ru-witt-ii-4div-feodorov' ? [[9980, 15750]] : id === 'ru-witt-ii-3div-3bde' ? [[10060, 15750]] : undefined });
    w.ghold(id, '09:30', { state: 'engaged', src: s, confidence: 'reconstructed', note: id === 'ru-witt-ii-3div-1bde' ? 'Unable to get beyond Wachau under the heavy artillery fire' : undefined });
    w.ghold(id, '12:00', { state: 'engaged', morale: 55, menFrac: 0.7, src: s, confidence: ESTIMATED });
  }
  w.gmarch('ru-witt-ii-art', '08:00', '08:50', [], P(10300, 14250, 350, 'battery'), { state: 'engaged', src: s, note: 'Eugen\'s guns in front of his infantry, outnumbered by the French artillery' });
  // Victor's and Lauriston's guns, and the Young Guard artillery sent to this part of the field
  for (const id of ['fr-ii-4div-art', 'fr-ii-5div-art', 'fr-ii-res', 'fr-ii-6div-art', 'fr-v-19div-art', 'fr-v-res', 'fr-v-10div-art', 'fr-v-16div-art', 'fr-viii-art']) {
    w.ghold(id, '08:40', { src: s });
    w.ghold(id, '08:45', { state: 'engaged', src: s });
  }
  // Pirch fills the gap left by Gortchakow's repulse
  w.ghold('pr-ii-10bde', '10:20', { src: s });
  w.gmarch('pr-ii-10bde', '10:30', '11:05', [], P(11100, 14500, 345, 'column'), { state: 'engaged', src: s, confidence: 'reconstructed', note: "Pirch's brigade from Eugen's second line fills the gap towards Gortchakow" });
}

function kleist(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  // through Cröbern on the space between Wachau and Markkleeberg
  w.gmarch('pr-ii-12bde', '08:00', '08:55', [[7950, 15500]], P(6560, 13900, 345, 'column', { artAhead: -70, cavBack: 160 }), { state: 'forming-up', src: s });
  const appr: Vec[] = [[6380, 13620], [6600, 13640]];
  P12_STORM.forEach((id, i) => {
    w.holdUntil(id, '09:03', 0);
    b.kf(id, '09:12', { pos: appr[i], facing: 345, formation: 'column', state: 'marching', confidence: ESTIMATED, src: s });
  });
  w.gmarch('ru-witt-i-14div-1bde', '08:05', '09:00', [[8250, 15300]], P(7900, 14550, 340, 'column'), { state: 'holding', src: s });
  w.gmarch('ru-witt-i-14div-2bde', '08:10', '09:05', [[8450, 15500]], P(8180, 14700, 340, 'column'), { state: 'holding', src: s });
  w.gmarch('pr-ii-resart', '08:15', '09:10', [[8100, 15500]], P(7800, 14950, 345, 'battery'), { state: 'engaged', src: s });
  // the storm of Markkleeberg
  for (const id of MKB_GARRISON) b.hold(id, '09:13', { state: 'engaged', src: s });
  melee(w, P12_STORM[0]!, MKB_GARRISON[0]!, '09:15', '09:25', [6420, 13300], 190, { menA: [1760, 1640], menB: [358, 290], note: 'Kleist storms Markkleeberg' });
  melee(w, P12_STORM[1]!, MKB_GARRISON[1]!, '09:16', '09:26', [6560, 13360], 185, { menA: [1760, 1650], menB: [358, 300] });
  b.kf(MKB_GARRISON[0]!, '09:35', { pos: [6250, 12900], facing: 180, formation: 'column', waypoints: [[6230, 13090]], state: 'rallying', morale: 45, confidence: 'reconstructed', src: s, note: 'Driven out of Markkleeberg' });
  b.kf(MKB_GARRISON[1]!, '09:36', { pos: [6790, 12930], facing: 180, formation: 'column', state: 'rallying', morale: 45, confidence: 'reconstructed', src: s });
  release(w, MKB_GARRISON[0]!, '09:26', 'rallying');
  release(w, MKB_GARRISON[1]!, '09:27', 'rallying');
  b.hold(MKB_GARRISON[0]!, '10:00', { state: 'holding', morale: 55, src: s });
  b.hold(MKB_GARRISON[1]!, '10:00', { state: 'holding', morale: 55, src: s });
  b.kf(P12_STORM[0]!, '09:26', { pos: w.spot(P12_STORM[0]!, [6440, 13260], 0, 'garrison', 50), facing: 0, formation: 'garrison', state: 'engaged', morale: 70, src: s, note: 'Kleist holds Markkleeberg but cannot get forward under the French artillery' });
  b.kf(P12_STORM[1]!, '09:27', { pos: w.spot(P12_STORM[1]!, [6560, 13340], 0, 'garrison', 50), facing: 0, formation: 'garrison', state: 'engaged', morale: 70, src: s });
  b.hold(P12_STORM[0]!, '12:00', { men: 1450, morale: 55, src: s, note: 'Still holding Markkleeberg at 11 a.m., having suffered heavily' });
  b.hold(P12_STORM[1]!, '12:00', { men: 1480, morale: 55, src: s });
  w.ghold('pr-ii-12bde', '09:20', { except: P12_STORM, state: 'engaged', src: s });
  w.ghold('pr-ii-12bde', '12:00', { except: P12_STORM, state: 'engaged', morale: 60, menFrac: 0.85, src: s });
  // the Polish counter-pressure: the VIII Corps' remaining battalions close up on Markkleeberg
  w.ghold('fr-viii-26div-sierawski', '09:20', { except: MKB_GARRISON, src: s });
  w.ghold('fr-viii-26div-sierawski', '09:40', { except: MKB_GARRISON, state: 'engaged', src: s });
  // Kleist's attempt on the west side of Wachau to support Eugen is beaten off
  w.ghold('ru-witt-i-14div-1bde', '10:00', { src: s });
  w.ghold('ru-witt-i-14div-2bde', '10:00', { src: s });
  w.gmarch('ru-witt-i-14div-1bde', '10:05', '10:25', [], P(8300, 14150, 10, 'line'), { state: 'engaged', src: s, confidence: 'reconstructed', note: 'Attack on the west side of Wachau in support of Eugen' }, false);
  w.gmarch('ru-witt-i-14div-2bde', '10:08', '10:28', [], P(8560, 14200, 10, 'line'), { state: 'engaged', src: s, confidence: 'reconstructed' }, false);
  w.gkf('ru-witt-i-14div-1bde', '10:45', P(8300, 14150, 10, 'line'), { state: 'wavering', morale: 40, menFrac: 0.7, src: s });
  w.gkf('ru-witt-i-14div-2bde', '10:46', P(8560, 14200, 10, 'line'), { state: 'wavering', morale: 40, menFrac: 0.7, src: s });
  w.gmarch('ru-witt-i-14div-1bde', '10:50', '11:10', [], P(7950, 14700, 350, 'column'), { state: 'rallying', morale: 45, menFrac: 0.68, src: s });
  w.gmarch('ru-witt-i-14div-2bde', '10:52', '11:12', [], P(8220, 14820, 350, 'column'), { state: 'rallying', morale: 45, menFrac: 0.68, src: s });
}

function gortchakowPahlenKlenau(w: Leipzig): void {
  const { b, g } = w;
  const s = src('petre');
  // Gortchakow on the south side of Liebertwolkwitz, without waiting for Klenau; crushed by the artillery
  w.gmarch('ru-witt-i-5div', '08:00', '09:35', [[12500, 15300]], P(11850, 14250, 335, 'column'), { state: 'engaged', src: s, confidence: 'reconstructed', note: 'Advances on Liebertwolkwitz without waiting for Klenau' });
  w.gmarch('ru-witt-i-art', '08:05', '09:40', [], P(12150, 14650, 335, 'battery'), { state: 'engaged', src: s });
  w.ghold('ru-witt-i-5div', '10:30', { state: 'wavering', morale: 40, menFrac: 0.8, src: s, confidence: 'reconstructed' });
  w.gmarch('ru-witt-i-5div', '10:35', '11:15', [], P(12750, 15200, 330, 'column'), { state: 'rallying', morale: 45, menFrac: 0.78, src: s, confidence: 'reconstructed', note: 'Falls back towards the Nieder Holz' });
  w.ghold('ru-witt-i-art', '10:40', { src: s });
  w.gmarch('ru-witt-i-art', '10:45', '11:20', [], P(12400, 15650, 330, 'battery'), { state: 'engaged', src: s });
  // Pahlen moves on the heights between Wachau and Liebertwolkwitz but cannot face the artillery
  const pah: [string, Pose][] = [
    ['ru-witt-pahlen-rudinger', P(11400, 14950, 345, 'column')],
    ['ru-witt-pahlen-lissanevich', P(11600, 15150, 345, 'column')],
    ['ru-witt-pahlen-ilovaisky', P(11500, 15350, 345, 'column')],
  ];
  for (const [id, pose] of pah) w.gmarch(id, '08:00', '08:45', [], pose, { state: 'holding', src: s, note: id === 'ru-witt-pahlen-rudinger' ? 'Unable to face the French artillery' : undefined });
  // Klenau sends 14 squadrons of Pahlen's to the left of the Kolmberg (which regiments: estimated);
  // Petre p. 333: in place by 11 A.M., so they leave at Klenau's appeal (10:40) at a trot
  w.ghold('ru-witt-pahlen-rudinger', '10:40', { src: s });
  w.gmarch('ru-witt-pahlen-rudinger', '10:42', '11:00', [[12300, 14200], [13300, 13700]], P(13050, 12850, 320, 'column'), { state: 'holding', src: s, confidence: 'reconstructed', note: "Pahlen's 14 squadrons, sent to Klenau, on the left of the Kolmberg" });

  // Klenau advances from Gross Pösna at 10:00
  for (const id of ['au-iv-mohr-paumgarten', 'au-iv-hohenlohe-schaffer', 'au-iv-hohenlohe-splenyi', 'au-iv-mayer-abele', 'au-iv-mayer-best', 'au-iv-mayer-desfours', 'au-iv-res', 'pr-ii-11bde']) w.ghold(id, '09:55', { src: s });
  // the Kolmberg is found unoccupied: two battalions and its guns on it, Schäfer's brigade in support
  b.kf(KOLMBERG[0]!, '10:00', { state: 'marching', formation: 'column', confidence: ESTIMATED, src: s });
  b.kf(KOLMBERG[0]!, '10:40', { pos: rel(g.at('Kolmberg'), -140, 130), facing: 300, formation: 'column', state: 'holding', confidence: 'reconstructed', src: s, waypoints: [[15000, 13300]], note: 'On the Kolmberg (the Swedish redoubt), found unoccupied. Petre: two battalions; the regiment is shown' });
  b.kf(KOLMBERG[1]!, '10:22', { state: 'marching', confidence: ESTIMATED, src: s });
  b.kf(KOLMBERG[1]!, '10:58', { pos: rel(g.at('Kolmberg'), 30, 20), facing: 300, formation: 'battery', state: 'engaged', confidence: 'reconstructed', src: s, waypoints: [[14900, 13100]], note: 'Guns on the Kolmberg (Petre: 12)' });
  w.gmarch('au-iv-hohenlohe-splenyi', '10:00', '10:45', [], P(14800, 13500, 300, 'column', { artAhead: -70 }), { except: KOLMBERG, src: s });
  w.gmarch('au-iv-hohenlohe-schaffer', '10:30', '11:10', [], P(13950, 12600, 300, 'column', { artAhead: -70 }), { state: 'holding', src: s, confidence: 'reconstructed', note: "Schäfer's brigade in support of the Kolmberg" });
  w.gmarch('au-iv-mayer-desfours', '10:05', '10:40', [], P(14900, 12500, 290, 'column', { artAhead: -70 }), { src: s });
  w.gmarch('au-iv-res', '10:05', '10:50', [], P(14300, 13700, 300, 'battery'), { src: s });
  // Abele and Ziethen remain between Fuchshain and Gross Pösna; Best behind Gross Pösna
  w.ghold('au-iv-mayer-abele', '11:00', { src: s, confidence: 'reconstructed', note: "Abele's brigade between Fuchshain and Gross Pösna" });
  w.ghold('pr-ii-11bde', '11:00', { src: s, confidence: 'reconstructed', note: "Ziethen's brigade between Fuchshain and Gross Pösna" });
  w.gmarch('au-iv-mayer-best', '10:10', '10:45', [], P(15200, 14800, 300, 'column', { artAhead: -70 }), { src: s });

  // 5 battalions, 4 squadrons and 14 guns against Liebertwolkwitz (Mohr's light division)
  w.ghold('au-iv-mohr-paumgarten', '10:10', { except: MOHR_STORM, src: s });
  w.gmarch('au-iv-mohr-paumgarten', '10:12', '10:50', [[13300, 13650]], P(12600, 13300, 290, 'column', { artAhead: -70 }), { except: MOHR_STORM, state: 'engaged', src: s });
  const appr: Vec[] = [[11900, 12860], [11900, 13030]];
  MOHR_STORM.forEach((id, i) => {
    b.kf(id, i ? '10:04' : '10:00', { state: 'marching', formation: 'column', confidence: ESTIMATED, src: s });
    b.kf(id, i ? '10:48' : '10:46', { pos: appr[i], facing: 280, formation: 'column', state: 'marching', confidence: ESTIMATED, src: s, waypoints: [[13300, 13650]] });
  });
  for (const id of LW_GARRISON.slice(0, 2)) b.hold(id, '10:48', { state: 'engaged', src: s });
  melee(w, MOHR_STORM[0]!, LW_GARRISON[0]!, '10:50', '11:02', [11700, 12880], 85, { menA: [1628, 1480], menB: [429, 350], note: "Klenau's left fights its way into Liebertwolkwitz" });
  melee(w, MOHR_STORM[1]!, LW_GARRISON[1]!, '10:51', '11:03', [11690, 13010], 95, { menA: [986, 880], menB: [467, 390] });
  b.kf(MOHR_STORM[0]!, '11:03', { pos: w.spot(MOHR_STORM[0]!, [11640, 12880], 270, 'garrison', 50), facing: 270, formation: 'garrison', state: 'engaged', morale: 60, src: s, note: 'Liebertwolkwitz taken, all but the church' });
  b.kf(MOHR_STORM[1]!, '11:04', { pos: w.spot(MOHR_STORM[1]!, [11650, 13050], 270, 'garrison', 50), facing: 270, formation: 'garrison', state: 'engaged', morale: 60, src: s });
  b.hold(MOHR_STORM[0]!, '12:00', { men: 1400, morale: 55, src: s });
  b.hold(MOHR_STORM[1]!, '12:00', { men: 820, morale: 55, src: s });
  // the beaten garrison goes out by the open north-east corner of the village and round its north side
  b.kf(LW_GARRISON[0]!, '11:03', { pos: [11790, 12640], facing: 0, formation: 'column', state: 'rallying', morale: 40, confidence: ESTIMATED, src: s });
  b.kf(LW_GARRISON[1]!, '11:04', { pos: [11840, 12760], facing: 0, formation: 'column', state: 'rallying', morale: 40, confidence: ESTIMATED, src: s });
  const mslot = (id: string) => w.layout('fr-v-16div-mandeville', w.pose('fr-v-16div-mandeville')).get(id)!.pos;
  b.kf(LW_GARRISON[0]!, '11:12', { pos: mslot(LW_GARRISON[0]!), facing: 160, formation: 'column', state: 'rallying', morale: 45, confidence: 'reconstructed', src: s, note: 'Rallies on its brigade behind the village' });
  b.kf(LW_GARRISON[1]!, '11:15', { pos: mslot(LW_GARRISON[1]!), facing: 160, formation: 'column', state: 'rallying', morale: 45, confidence: 'reconstructed', src: s });
  b.hold(LW_GARRISON[0]!, '11:40', { state: 'holding', morale: 55, src: s });
  b.hold(LW_GARRISON[1]!, '11:40', { state: 'holding', morale: 55, src: s });
  b.hold(LW_GARRISON[2]!, '10:50', { state: 'engaged', src: s });
  b.hold(LW_GARRISON[2]!, '12:00', { men: 360, morale: 70, src: s, note: 'The French hold out in the church after losing the rest of the village' });
  w.ghold('fr-v-16div-simmer', '10:50', { state: 'engaged', src: s });
}

function rel(p: Vec, east: number, north: number): Vec {
  return [p[0] + east, p[1] - north];
}

function frenchReserves(w: Leipzig): void {
  const s = src('petre');
  // 09:00-11:00 Napoleon reinforces the threatened points (Petre p. 334)
  // Oudinot behind Wachau when it first falls; the Young Guard artillery against Eugen
  w.ghold('fr-guard-yg1-1div', '09:40', { src: s });
  w.ghold('fr-guard-yg1-3div', '09:40', { src: s });
  w.gmarch('fr-guard-yg1-1div', '09:45', '10:25', [], P(8950, 12580, 180, 'column', { artAhead: 90 }), { state: 'holding', src: s, confidence: 'reconstructed', note: 'Oudinot sent to behind Wachau when it first falls; his artillery joins the fire on Eugen' });
  w.gmarch('fr-guard-yg1-3div', '09:47', '10:27', [], P(9700, 12580, 180, 'column', { artAhead: 90 }), { state: 'holding', src: s, confidence: 'reconstructed', waypoints: [[9450, 11950]] });
  w.ghold('fr-guard-yg1-1div', '10:30', { state: 'engaged', src: s });
  w.ghold('fr-guard-yg1-3div', '10:30', { state: 'engaged', src: s });
  // Mortier's two divisions and Curial behind Liebertwolkwitz when Klenau attacks it
  w.ghold('fr-guard-yg2-2div', '10:10', { src: s });
  w.ghold('fr-guard-yg2-4div', '10:10', { src: s });
  w.ghold('fr-guard-og2', '10:40', { src: s });
  w.gmarch('fr-guard-yg2-2div', '10:15', '10:55', [], P(10650, 12250, 160, 'column'), { state: 'holding', src: s, confidence: 'reconstructed', note: 'Mortier\'s Young Guard placed behind Liebertwolkwitz' });
  w.gmarch('fr-guard-yg2-4div', '10:17', '11:00', [], P(11250, 11950, 160, 'column'), { state: 'holding', src: s, confidence: 'reconstructed' });
  w.gmarch('fr-guard-og2', '10:45', '11:25', [], P(11900, 11850, 150, 'column'), { state: 'holding', src: s, confidence: 'reconstructed', note: "Curial's Old Guard division behind Liebertwolkwitz" });
  // Friant from Probstheida to the Meusdorf farm
  w.ghold('fr-guard-og1', '09:55', { src: s });
  w.gmarch('fr-guard-og1', '10:00', '10:35', [], P(9650, 11650, 180, 'column'), { state: 'holding', src: s, confidence: 'reconstructed', note: 'Friant moved forward from Probstheida to the Meusdorf farm' });
  // Augereau to support Poniatowski on the line Dösen-Wachau
  w.ghold('fr-ix-51div', '10:00', { src: s });
  w.ghold('fr-ix-52div', '10:00', { src: s });
  column(w, [
    { g: 'fr-ix-51div', to: P(8250, 12700, 190, 'column', { artAhead: -70 }), note: 'Augereau sent to support Poniatowski on the line Dösen-Wachau' },
    { g: 'fr-ix-52div', to: P(7450, 12300, 190, 'column', { artAhead: -70 }) },
  ], [[10250, 10500], [10150, 10980], [9000, 10980], [9000, 12150]], '10:05', 65, { confidence: 'reconstructed' });
  // Letort's Guard cavalry supports the Poles
  w.ghold('fr-guard-cav-3div-letort', '10:00', { src: s });
  // (by the west of Pajol's V Cavalry Corps, not through its last regiment)
  w.gmarch('fr-guard-cav-3div-letort', '10:05', '10:30', [], P(6950, 12300, 190, 'column'), { state: 'holding', src: s, confidence: 'reconstructed', waypoints: [[7220, 11850]], note: "Letort's Guard cavalry supports the Poles" });
}

// ---------------------------------------------------------------------------------------------------------
// Meerveldt between the Pleisse and the Elster (Petre p. 333)
// ---------------------------------------------------------------------------------------------------------

function meerveldt(w: Leipzig): void {
  const s = src('petre');
  const E = { confidence: ESTIMATED };
  const t = '07:00';
  w.gkf('au-ii-lederer-sorbenberg', t, P(4650, 12500, 60, 'column'), { ...E, note: "Meerveldt's II Army Abteilung at Gautzsch" });
  w.gkf('au-ii-lederer-longueville', t, P(4700, 12900, 70, 'column'), E);
  w.gkf('au-ii-aliechtenstein-ennsbruck', t, P(4750, 13350, 70, 'column'), E);
  w.gkf('au-ii-aliechtenstein-meszery', t, P(4600, 13800, 70, 'column'), E);
  w.gkf('au-ii-res', t, P(4300, 12900, 70, 'battery'), E);
  // the Austrian reserve, about 15,000 men between Zöbigker and Prödel
  w.gkf('au-res-weissenwolf-furstenwarther', t, P(4450, 14300, 60, 'column'), { ...E, note: 'The Austrian reserve between the rivers' });
  w.gkf('au-res-weissenwolf-koller', t, P(4450, 14700, 60, 'column'), E);
  w.gkf('au-res-bianchi-phhomburg', t, P(5050, 14200, 60, 'column'), E);
  w.gkf('au-res-bianchi-haugwitz', t, P(5050, 14600, 60, 'column'), E);
  w.gkf('au-res-bianchi-quallenberg', t, P(5050, 15000, 60, 'column'), E);
  w.gkf('au-cuir-klebelsberg-rothkirch', t, P(4500, 15300, 60, 'column'), E);
  w.gkf('au-cuir-klebelsberg-auersperg', t, P(4500, 15650, 60, 'column'), E);
  w.gkf('au-cuir-civalart-kuttalek', t, P(4900, 15500, 60, 'column'), E);
  // 08:00 the attacks on the crossings of Connewitz, Lössnig and Dölitz
  w.gmarch('au-ii-lederer-sorbenberg', '08:00', '08:45', [[4900, 11600]], P(5250, 11000, 75, 'column'), { state: 'engaged', src: s, confidence: 'reconstructed', note: 'Against Connewitz: all the bridges are gone but one, barricaded and flanked by artillery' }, false);
  w.gmarch('au-ii-lederer-longueville', '08:00', '08:40', [], P(5330, 11850, 80, 'column'), { state: 'engaged', src: s, confidence: 'reconstructed', note: 'Against Lössnig and Dölitz. The one success of the day here is the storm of the Dölitz manor on the Austrian side of the Pleisse; on this map the manor stands between the two channels and the detachment is not shown crossing' }, false);
  w.gmarch('au-ii-aliechtenstein-ennsbruck', '08:05', '08:50', [], P(5250, 12450, 75, 'column'), { state: 'engaged', src: s, confidence: 'reconstructed' }, false);
  w.gmarch('au-ii-aliechtenstein-meszery', '08:10', '08:50', [], P(4900, 12950, 70, 'column'), { state: 'holding', src: s }, false);
  w.ghold('au-ii-res', '08:30', { state: 'engaged', src: s, note: 'Unable to bring its guns up in the bad ground' });
  for (const id of ['au-ii-lederer-sorbenberg', 'au-ii-lederer-longueville', 'au-ii-aliechtenstein-ennsbruck']) {
    w.ghold(id, '11:00', { state: 'engaged', morale: 50, menFrac: 0.8, src: s, confidence: 'reconstructed', note: id === 'au-ii-lederer-sorbenberg' ? 'By 11 a.m. every attack has failed; Meerveldt is reduced to the defensive' : undefined });
  }
  w.ghold('fr-viii-26div-grabowski', '08:10', { state: 'engaged', src: s });
  w.ghold('fr-lefol', '08:10', { state: 'engaged', src: s });
}

// ---------------------------------------------------------------------------------------------------------
// Macdonald's XI Corps and Sebastiani's II Cavalry Corps from Taucha to Holzhausen (Petre pp. 321, 333-334)
// ---------------------------------------------------------------------------------------------------------

function macdonald(w: Leipzig): void {
  const s = src('petre');
  const xi = [
    'fr-xi-36div-art', 'fr-xi-36div-charras', 'fr-xi-36div-meunier',
    'fr-xi-35div-art', 'fr-xi-35div-lesenecal', 'fr-xi-35div-zucchi',
    'fr-xi-31div-art', 'fr-xi-31div-fressinet', 'fr-xi-31div-henin', 'fr-xi-31div-macdonald',
    'fr-xi-39div-art', 'fr-xi-39div-stockhorn', 'fr-xi-39div-emil', 'fr-xi-28lcb', 'fr-xi-res',
  ];
  // bivouac south of Taucha, in column of route, head to the south
  xi.forEach((id, i) => w.gkf(id, '07:00', P(13650, 4900 - i * 190, 180, 'column'), { confidence: ESTIMATED, note: i === 0 ? "Macdonald's XI Corps, ordered to march from Taucha at daybreak on Holzhausen and Seifertshain" : undefined }));
  const sb = ['fr-iicav-art', 'fr-iicav-2lcd', 'fr-iicav-4lcd', 'fr-iicav-2hcd'];
  sb.forEach((id, i) => w.gkf(id, '07:00', P(15250, 4500 - i * 230, 180, 'column'), { confidence: ESTIMATED, note: i === 0 ? "Sebastiani's II Cavalry Corps" : undefined }));
  // deployment between Holzhausen and Liebertwolkwitz, facing the Kolmberg (Charpentier on the right)
  const L0: Vec = [12900, 11300];
  const F = 140;
  const at = (s: number, ahead: number): [number, number] => {
    const p = local(L0, F, s, -ahead);
    return [p[0], p[1]];
  };
  const to: Record<string, Pose> = {
    'fr-xi-36div-charras': P(...at(380, 0), F, 'column'),
    'fr-xi-36div-meunier': P(...at(80, 0), F, 'column'),
    'fr-xi-36div-art': P(...at(230, 110), F, 'battery'),
    'fr-xi-35div-lesenecal': P(...at(-260, 0), F, 'column'),
    'fr-xi-35div-zucchi': P(...at(-540, 0), F, 'column'),
    'fr-xi-35div-art': P(...at(-400, 110), F, 'battery'),
    'fr-xi-31div-fressinet': P(...at(-880, 0), F, 'column'),
    'fr-xi-31div-henin': P(...at(-1180, 0), F, 'column'),
    'fr-xi-31div-macdonald': P(...at(-1420, 0), F, 'column'),
    'fr-xi-31div-art': P(...at(-1150, 110), F, 'battery'),
    'fr-xi-39div-stockhorn': P(...at(-100, -420), F, 'column'),
    'fr-xi-39div-emil': P(...at(-450, -420), F, 'column'),
    'fr-xi-39div-art': P(...at(-280, -300), F, 'battery'),
    'fr-xi-28lcb': P(...at(-900, -480), F, 'column'),
    'fr-xi-res': P(...at(300, -330), F, 'battery'),
  };
  column(w, xi.map((g) => ({ g, to: to[g]!, note: g === 'fr-xi-36div-art' ? 'Macdonald deploys between Holzhausen and Liebertwolkwitz' : undefined })), [[13650, 5200], [13620, 7300], [13600, 8700], [13250, 9450], [13000, 10100]], '08:30', 55, {});
  const tosb: Record<string, Pose> = {
    'fr-iicav-2lcd': P(...at(-1950, 0), F, 'column'),
    'fr-iicav-4lcd': P(...at(-2350, 0), F, 'column'),
    'fr-iicav-2hcd': P(...at(-2150, -350), F, 'column'),
    'fr-iicav-art': P(...at(-2050, 180), F, 'battery'),
  };
  column(w, sb.map((g) => ({ g, to: tosb[g]!, note: g === 'fr-iicav-art' ? "Sebastiani's cavalry on Macdonald's left, marching on Seifertshain" : undefined })), [[15250, 4800], [15250, 6200], [15100, 7400], [14600, 8800], [14350, 9300]], '08:40', 55, {});
}

// ---------------------------------------------------------------------------------------------------------
// Lindenau: Gyulai against Arrighi (Margaron) (Petre pp. 339-341)
// ---------------------------------------------------------------------------------------------------------

function lindenau(w: Leipzig): void {
  const { b, g } = w;
  const s = src('petre');
  const t = '07:00';
  const ZSCHOCHER = 'fr-margaron-hochberg-lingg';
  // the French in two lines across the Lützen road in front of Lindenau and Plagwitz, guns in three redoubts
  w.gkf('fr-margaron-bertrand', t, P(2330, 6830, 262, 'line'), { note: "Arrighi's garrison of Lindenau: Margaron's division, first line across the Lützen road" });
  w.gkf('fr-margaron-hochberg', t, P(2620, 7230, 262, 'line'), { except: [ZSCHOCHER], note: 'Baden brigade, second line' });
  w.gkf('fr-margaron-art', t, P(2150, 7000, 262, 'battery'), { note: 'Guns in the redoubts before Lindenau' });
  w.gkf('fr-margaron-cav', t, P(2380, 6150, 262, 'column'), E1());
  b.kf(ZSCHOCHER, t, { pos: w.spot(ZSCHOCHER, g.at('Kleinzschocher'), 260, 'garrison', 60), facing: 260, formation: 'garrison', state: 'holding', morale: 75, src: s, confidence: ESTIMATED, note: 'French garrison of Klein Zschocher (which battalion is not recorded)' });
  // Gyulai leaves Markranstädt at 8 a.m.; the road column enters the map about 9.30
  const road: Vec[] = [g.at('luetzen-road-west'), [700, 7680]];
  column(w, [
    { g: 'au-iii-crenneville-hecht', to: P(1650, 6700, 75, 'column', { cavBack: -150, artAhead: -70 }), note: "Gyulai's advanced guard (Crenneville)" },
    { g: 'au-iii-murray-lamezan', to: P(1500, 7250, 80, 'column') },
    { g: 'au-iii-res', to: P(1650, 7550, 70, 'battery') },
    { g: 'au-iii-phhomburg-csollich', to: P(1500, 8700, 70, 'column') },
    { g: 'au-iii-phhomburg-grimmer', to: P(1200, 8300, 70, 'column') },
    { g: 'au-iii-murray-weigl', to: P(900, 8000, 80, 'column'), note: 'Reserve by the Markranstädt road' },
  ], road, '09:25', 60, { enter: true });
  // Moritz Liechtenstein's light division on the left, towards Leutzsch
  column(w, [
    { g: 'au-1lt-hhomburg', to: P(1250, 5500, 110, 'column'), note: 'Liechtenstein\'s light division on the Austrian left' },
    { g: 'au-1lt-scheither', to: P(1000, 5950, 110, 'column') },
  ], [[60, 5600], [500, 5650]], '09:40', 60, { enter: true });
  // 10.30: the Austrian guns open; 10 squadrons drive the French cavalry back behind its guns
  for (const id of ['au-iii-res', 'au-iii-murray-lamezan', 'fr-margaron-art', 'fr-margaron-bertrand']) w.ghold(id, '10:30', { state: 'engaged', src: s, confidence: 'reconstructed' });
  w.ghold('fr-margaron-cav', '10:30', { state: 'engaged', src: s });
  // the charge: Crenneville's two chevauleger regiments (13 squadrons; Petre: ten) in two waves; the French
  // horse gives way before contact is made and goes back behind its guns; the Austrians pull up well short of
  // the French infantry and guns, come back and re-form
  const CH = ['au-iii-crenneville-hecht-klenauchl', 'au-iii-crenneville-hecht-rosenberg'];
  w.ghold('au-iii-crenneville-hecht', '10:35', { except: CH, state: 'engaged', src: s });
  const home = (id: string) => w.layout('au-iii-crenneville-hecht', w.pose('au-iii-crenneville-hecht')).get(id)!.pos;
  b.hold(CH[0]!, '10:36', { src: s });
  b.hold(CH[1]!, '10:39', { src: s });
  b.kf(CH[0]!, '10:43', { pos: [2170, 6230], facing: 70, formation: 'line', state: 'engaged', src: s, note: 'First wave of the charge on the French cavalry north of the Lützen road' });
  b.kf(CH[1]!, '10:46', { pos: [2057, 6271], facing: 70, formation: 'line', state: 'engaged', src: s, note: 'Second wave' });
  w.ghold('fr-margaron-cav', '10:41', { state: 'engaged', src: s });
  // the first wave wheels off to its left and the second comes straight back
  b.hold(CH[0]!, '10:46', { src: s });
  b.kf(CH[0]!, '10:50', { pos: [2150, 5990], facing: 70, formation: 'line', state: 'rallying', morale: 70, confidence: ESTIMATED, src: s });
  b.kf(CH[0]!, '10:55', { pos: [1980, 5990], facing: 70, formation: 'line', state: 'rallying', confidence: ESTIMATED, src: s });
  b.hold(CH[1]!, '10:50', { src: s });
  b.kf(CH[1]!, '11:00', { pos: home(CH[1]!), facing: 75, formation: 'column', state: 'holding', morale: 75, confidence: ESTIMATED, src: s, note: 'Re-formed' });
  b.hold(CH[0]!, '11:00', { src: s });
  // it forms column of route before it goes back, so its line does not sweep over the second regiment
  b.kf(CH[0]!, '11:01', { formation: 'column', state: 'rallying', confidence: ESTIMATED, src: s });
  b.kf(CH[0]!, '11:10', { pos: home(CH[0]!), facing: 75, formation: 'column', state: 'holding', morale: 75, confidence: ESTIMATED, src: s, note: 'Re-formed' });
  w.ghold('au-iii-crenneville-hecht', '10:55', { except: CH, state: 'holding', src: s });
  // Klein Zschocher taken after a desperate struggle; its garrison retires on Plagwitz
  const KOTT = 'au-iii-phhomburg-csollich-kottulinsky';
  w.holdUntil(KOTT, '11:00', 0);
  b.kf(KOTT, '11:08', { pos: [2050, 8950], facing: 80, formation: 'column', state: 'marching', confidence: ESTIMATED, src: s, waypoints: [[1470, 8520], [1800, 8520]] });
  b.hold(ZSCHOCHER, '11:08', { state: 'engaged', src: s });
  melee(w, KOTT, ZSCHOCHER, '11:10', '11:22', g.at('Kleinzschocher'), 260, { menA: [2214, 2050], menB: [500, 380], note: 'Klein Zschocher is taken after a desperate struggle with the French garrison' });
  b.kf(ZSCHOCHER, '11:35', { pos: [3180, 7650], facing: 200, formation: 'column', state: 'rallying', morale: 45, src: s, confidence: 'reconstructed', note: 'Retires on Plagwitz', waypoints: [[2800, 8500]] });
  release(w, ZSCHOCHER, '11:23', 'rallying');
  b.hold(ZSCHOCHER, '12:00', { state: 'holding', morale: 55, src: s });
  b.kf(KOTT, '11:23', { pos: w.spot(KOTT, g.at('Kleinzschocher'), 80, 'garrison', 60), facing: 50, formation: 'garrison', state: 'holding', morale: 65, src: s, note: 'Holds Klein Zschocher' });
  w.gmarch('au-iii-phhomburg-csollich', '11:05', '11:40', [], P(2250, 8550, 40, 'column'), { except: [KOTT], state: 'engaged', src: s, note: 'Attacks on Plagwitz fail: it is strongly held and flanked by artillery beyond the Elster' }, false);
  // Leutzsch taken by Liechtenstein; then the ditches of the Luppe towards Lindenau
  w.ghold('au-1lt-hhomburg', '10:40', { src: s });
  w.gmarch('au-1lt-hhomburg', '10:45', '11:15', [], P(1700, 5480, 120, 'column'), { state: 'engaged', src: s, confidence: 'reconstructed', note: 'Leutzsch is taken by the Hessen-Homburg brigade' }, false);
  w.gmarch('au-1lt-hhomburg', '11:20', '11:58', [], P(2150, 5850, 150, 'column'), { state: 'engaged', src: s, confidence: 'reconstructed', note: 'Working forward through the network of ditches and branches of the Luppe towards Lindenau' }, false);
  w.ghold('au-1lt-scheither', '11:00', { src: s });
}

function E1() {
  return { confidence: ESTIMATED };
}

// ---------------------------------------------------------------------------------------------------------
// The north: Marmont, Bertrand, Souham and Dombrowski; Blücher from Schkeuditz (Petre pp. 321, 341-344)
// ---------------------------------------------------------------------------------------------------------

function north(w: Leipzig): void {
  const { b, g } = w;
  const s = src('petre');
  const E = { confidence: ESTIMATED };
  const t = '07:00';
  // Marmont's left at Lindenthal, facing Halle; the rest of the VI Corps towards Breitenfeld, beyond the north edge
  w.gkf('fr-vi-21div-jamin', t, P(3450, 760, 290, 'column'), { note: 'VI Corps (Marmont) in its position of Lindenthal and Breitenfeld, facing Halle' });
  w.gkf('fr-vi-21div-buquet', t, P(3800, 1050, 290, 'column'), E);
  w.gkf('fr-vi-21div-art', t, P(3250, 1000, 290, 'battery'), E);
  w.gkf('fr-vi-25lcb', t, P(2650, 800, 290, 'column'), { note: "Normann's Württemberg cavalry by Lindenthal" });
  // Bertrand at Eutritzsch; Souham's two divisions arriving at Mockau; Dombrowski at Plaussig
  w.gkf('fr-iv-12div', t, P(6950, 2700, 320, 'column', { artAhead: -70 }), { note: "Bertrand's IV Corps at Eutritzsch" });
  w.gkf('fr-iv-15div', t, P(7000, 3350, 320, 'column', { artAhead: -70 }), E);
  w.gkf('fr-iv-38div', t, P(6050, 3500, 320, 'column'), E);
  w.gkf('fr-iv-29lcb', t, P(7350, 3050, 320, 'column'), E);
  w.gkf('fr-iv-quinette', t, P(7200, 2100, 320, 'column'), E);
  w.gkf('fr-iv-res', t, P(6650, 2400, 320, 'battery'), E);
  w.gkf('fr-iii-8div', t, P(8350, 2250, 200, 'column'), { ...E, note: "Souham's III Corps: Brayer's and Ricard's divisions at Mockau" });
  w.gkf('fr-iii-11div', t, P(7700, 2300, 200, 'column'), E);
  w.gkf('fr-iii-res', t, P(8000, 1950, 200, 'battery'), E);
  w.gkf('fr-iii-23lcb', t, P(7950, 1650, 200, 'column'), E);
  w.gkf('fr-iii-axamitowsky', t, P(8650, 1650, 200, 'column'), E);
  w.gkf('fr-iii-6lcd', t, P(7250, 1650, 200, 'column'), E);
  w.gkf('fr-27div', t, P(10400, 900, 270, 'column'), { ...E, note: "Dombrowski's division by Plaussig, north of the Parthe" });

  // Dombrowski and Fournier to Wiederitzsch
  w.gmarch('fr-27div', '08:30', '10:20', [[9500, 1050], [7500, 900]], P(6150, 800, 300, 'column'), { state: 'holding', src: s, confidence: 'reconstructed', note: "Dombrowski's Poles hold Gross and Klein Wiederitzsch" });
  w.gmarch('fr-iii-6lcd', '10:00', '10:45', [], P(6550, 1350, 200, 'column'), { state: 'holding', src: s, confidence: 'reconstructed', note: "Fournier's cavalry with Dombrowski at Wiederitzsch" });

  // 10:00 Marmont begins his movement towards Leipzig as Blücher appears; he takes post at Möckern
  for (const id of ['fr-vi-21div-art', 'fr-vi-21div-jamin', 'fr-vi-21div-buquet']) w.ghold(id, '10:25', { src: s });
  column(w, [
    { g: 'fr-vi-21div-buquet', to: P(3650, 3180, 340, 'column') },
    { g: 'fr-vi-21div-jamin', to: P(3350, 2700, 340, 'column'), note: "Lagrange's division forms the left, in and about the long village of Möckern" },
    { g: 'fr-vi-21div-art', to: P(3700, 2380, 340, 'battery') },
  ], [[3600, 1700]], '10:30', 55, { confidence: 'reconstructed' });
  w.ghold('fr-vi-25lcb', '11:00', { state: 'holding', src: s, confidence: 'reconstructed', note: "Normann's cavalry and 16 guns stay at Lindenthal as rearguard" });
  // the rest of the corps comes down from Breitenfeld
  column(w, [
    { g: 'fr-vi-5lcd', to: P(4700, 3350, 340, 'column'), note: "Lorge's cavalry behind the centre" },
    { g: 'fr-vi-20div-joubert', to: P(4350, 2800, 340, 'column') },
    { g: 'fr-vi-22div-choisy', to: P(5250, 2650, 340, 'column'), note: "Friederichs' division, the right, towards the Rietzschke (Coehorn's brigade is still the rearguard at Radefeld)" },
    { g: 'fr-vi-20div-pelleport', to: P(4350, 2450, 340, 'column'), note: "Compans' division, the centre" },
    { g: 'fr-vi-20div-art', to: P(4250, 2160, 340, 'battery') },
    { g: 'fr-vi-res', to: P(4850, 2180, 340, 'battery'), note: "The corps' guns on the highest point of the front (Petre: 84 in all)" },
    { g: 'fr-vi-22div-art', to: P(5350, 2150, 340, 'battery') },
  ], [[5000, 30], [4900, 1200]], '10:15', 60, { enter: true });

  // Bertrand is sent south at 10:00 and then turns towards Lindenau; by noon his head is at the Halle suburb
  for (const id of ['fr-iv-12div', 'fr-iv-15div', 'fr-iv-res', 'fr-iv-quinette', 'fr-iv-29lcb']) w.ghold(id, '10:35', { src: s });
  column(w, [
    { g: 'fr-iv-12div', to: P(5950, 4950, 190, 'column', { artAhead: -70 }), note: "Ordered south of Leipzig at 10 a.m.; on the way, Arrighi's appeal from Lindenau turns the corps towards the Lindenau causeway" },
    { g: 'fr-iv-15div', to: P(6000, 4550, 190, 'column', { artAhead: -70 }) },
    { g: 'fr-iv-res', to: P(6050, 4250, 190, 'battery') },
    { g: 'fr-iv-quinette', to: P(6450, 4150, 190, 'column', { artAhead: -70 }) },
    { g: 'fr-iv-29lcb', to: P(6500, 3850, 190, 'column') },
  ], [[6700, 3300], [6350, 3850]], '10:40', 65);
  w.ghold('fr-iv-38div', '11:00', { src: s, note: "Franquemont's Württembergers stay north of the city (estimated)" });
  // Souham ordered south as well (only two of his divisions reach the southern field, late in the day)
  w.ghold('fr-iii-8div', '10:50', { src: s });
  w.ghold('fr-iii-11div', '10:50', { src: s });
  w.gmarch('fr-iii-8div', '11:00', '11:55', [], P(7800, 3800, 200, 'column'), { state: 'holding', src: s, note: 'Souham moves towards Leipzig to join the Emperor' });
  w.gmarch('fr-iii-11div', '11:05', '12:00', [], P(7150, 3650, 200, 'column'), { state: 'holding', src: s });
  w.ghold('fr-iii-res', '11:15', { src: s });
  w.gmarch('fr-iii-res', '11:20', '12:00', [], P(7500, 3300, 200, 'battery'), { state: 'holding', src: s });

  // Blücher's troops leave their bivouacs at Schkeuditz at 10:00: Yorck's advanced guard on the Halle road,
  // Horn and Hünerbein turning left at Lützschena for Lindenthal
  column(w, [
    { g: 'pr-i-advgd', to: P(1150, 1450, 110, 'column'), note: "Yorck's advanced guard (Katzler) on the main road, driving the French outposts from Stahmeln and Wahren" },
  ], [g.at('halle-road-west'), [500, 1500]], '11:15', 70, { enter: true });
  column(w, [
    { g: 'pr-i-7bde', to: P(1200, 700, 70, 'column'), note: "Horn's 7th Brigade turning left from the Leipzig road at Lützschena for Lindenthal" },
    { g: 'pr-i-8bde', to: P(700, 1000, 70, 'column') },
  ], [[60, 900], [400, 850]], '11:35', 70, { enter: true });
  void b;
}

function events(w: Leipzig): void {
  const { b } = w;
  const s = src('petre');
  b.event('07:00', "Saturday 16 October breaks cold and rainy, with a thick mist. South of Leipzig the French hold the line Connewitz-Lössnig-Dölitz-Markkleeberg (Lefol and Poniatowski), Wachau (Victor) and Liebertwolkwitz (Lauriston), with Augereau behind Zuckelhausen and the Guard and the cavalry mass in reserve about Probstheida. Facing them, Wittgenstein's columns under Kleist, Eugen of Württemberg, Gortchakow and Klenau, with Pahlen's cavalry; Meerveldt and the Austrian reserve stand between the Pleisse and the Elster.", ['fr-army', 'pr-ii', 'ru-witt', 'au-iv', 'au-ii'], 'documented', s);
  b.event('07:00', "North of the city Marmont's VI Corps holds its position of Lindenthal and Breitenfeld facing Halle, Bertrand is at Eutritzsch, two of Souham's divisions are reaching Mockau and Dombrowski is at Plaussig; Macdonald's XI Corps is at Taucha. Blücher's army is about Schkeuditz, off the map to the west, and Gyulai at Markranstädt.", ['fr-vi', 'fr-iv', 'fr-iii', 'fr-27div', 'fr-xi', 'pr-i', 'au-iii'], 'documented', s);
  b.event('07:00', "Napoleon's letter of 7 a.m. orders Marmont south of Leipzig, insisting that there is nothing of importance on the Halle road.", ['fr-vi'], 'documented', s);
  b.event('08:00', 'A west wind clears the mist and the Allies begin to move, an hour late. At the same hour Gyulai, told from the church tower of Markranstädt of heavy firing to the south, starts for Lindenau, and Meerveldt attacks the crossings of the Pleisse.', ['ru-witt-ii', 'pr-ii-9bde', 'pr-ii-12bde', 'au-iii', 'au-ii'], 'documented', s);
  b.event('08:30', "Macdonald's XI Corps and Sebastiani's cavalry march from Taucha on Holzhausen to turn the Allied right (the start time is estimated).", ['fr-xi', 'fr-iicav'], 'estimated', s);
  b.event('09:00', 'Napoleon reaches the battlefield shortly after 9 and meets Murat on the Galgenberg. The Tsar, on the height south of Güldengossa, sees the weakness of the separated columns and orders up the Russian grenadiers and cuirassiers to Auenhain and the Russian and Prussian Guards towards Cröbern and Güldengossa (they arrive in the afternoon); he asks Schwarzenberg to send the Austrian reserve over the Pleisse.', ['fr-army', 'ru-hq', 'ru-res'], 'documented', s);
  b.event('09:15', "Kleist's column takes Markkleeberg from the Poles; he holds it, but cannot get forward against the French artillery.", ['pr-ii-12bde', 'fr-viii-26div-sierawski'], 'documented', s);
  b.event('09:30', 'Eugen of Württemberg, the first of the Allies to advance, gets into Wachau but cannot get beyond it under the fire of the artillery, to which the Young Guard batteries are added. For the next hour a furious hand-to-hand fight rages in the village, which changes hands several times.', ['ru-witt-ii', 'pr-ii-9bde', 'fr-ii', 'fr-guard-yg1'], 'documented', s);
  b.event('09:45', 'Gortchakow, advancing on Liebertwolkwitz without waiting for Klenau, is crushed by the French artillery; Pahlen\'s cavalry cannot face it either.', ['ru-witt-i-5div', 'ru-witt-pahlen'], 'documented', s);
  b.event('10:00', 'Klenau begins his advance from Gross Pösna. Napoleon reinforces his threatened points: Oudinot to behind Wachau, Augereau to support Poniatowski on the line Dösen-Wachau, Letort\'s Guard cavalry to the Poles.', ['au-iv', 'fr-guard-yg1', 'fr-ix', 'fr-guard-cav-3div-letort'], 'documented', s);
  b.event('10:00', 'Ney directs Bertrand south of Leipzig in place of Marmont, whom the enemy now holds fast; on the way, an urgent appeal from Arrighi turns the IV Corps towards Lindenau. Blücher\'s troops leave their bivouacs about Schkeuditz.', ['fr-iv', 'pr-i'], 'documented', s);
  b.event('10:30', 'Scarcely has Marmont begun to move towards Leipzig when the enemy appears and occupies Radefeld; he falls back to a position from Möckern, on the Elster, to the Rietzschke towards Eutritzsch. His rearguard under Coehorn is still at Radefeld, beyond the north edge of the map.', ['fr-vi'], 'documented', s);
  b.event('10:30', "Gyulai's Austrians approach Lindenau and find the French in two lines across the Lützen road, their guns in three redoubts. Their artillery opens, and ten squadrons drive the French cavalry behind its guns.", ['au-iii', 'fr-margaron'], 'documented', s);
  b.event('10:40', 'Klenau finds the Kolmberg unoccupied and puts two battalions and its guns on it, with Schäfer\'s brigade in support; Pahlen sends him 14 squadrons. From the hill he sees heavy French columns between Baalsdorf and Holzhausen.', ['au-iv-hohenlohe-splenyi', 'au-iv-hohenlohe-schaffer', 'ru-witt-pahlen-rudinger', 'fr-xi'], 'documented', s);
  b.event('10:30', "Pirch's brigade comes up from Eugen's second line to fill the gap left by Gortchakow's retreat towards the Nieder Holz; Kleist's attempt on the west side of Wachau is beaten off with heavy loss.", ['pr-ii-10bde', 'ru-witt-i-5div', 'ru-witt-i-14div'], 'documented', s);
  b.event('10:50', 'Five battalions, four squadrons and 14 guns of Klenau\'s left storm Liebertwolkwitz and take it all but the church, where the French hold out. Mortier\'s two Young Guard divisions and Curial\'s Old Guard are placed behind the village, and Friant moves up to the Meusdorf farm.', ['au-iv-mohr-paumgarten', 'fr-v-16div', 'fr-guard-yg2', 'fr-guard-og2', 'fr-guard-og1'], 'documented', s);
  b.event('11:00', "Wachau is finally recaptured by the French. Eugen's men take shelter in a fold of the ground south of it and keep up a continuous fire. Kleist still holds Markkleeberg. Between the rivers all of Meerveldt's attacks have failed except that on the manor of Dölitz, and he is reduced to the defensive.", ['fr-ii', 'pr-ii-9bde', 'ru-witt-ii', 'pr-ii-12bde', 'au-ii'], 'documented', s);
  b.event('11:00', 'Macdonald deploys between Holzhausen and Liebertwolkwitz, with Sebastiani\'s cavalry on his left marching on Seifertshain. The first, defensive period of the battle ends well for Napoleon; he prepares the counter-stroke.', ['fr-xi', 'fr-iicav'], 'documented', s);
  b.event('11:10', 'At Lindenau the Austrians take Klein Zschocher after a desperate struggle; its garrison falls back on Plagwitz, which holds against every attack. On their left, the Hessen-Homburg brigade takes Leutzsch and works forward through the ditches of the Luppe.', ['au-iii-phhomburg-csollich', 'au-1lt-hhomburg', 'fr-margaron'], 'documented', s);
  b.event('11:15', "Yorck's advanced guard comes down the Halle road and drives the French from Stahmeln and Wahren, while Horn's and Hünerbein's brigades turn left at Lützschena for Lindenthal, where Normann's cavalry and 16 guns wait. Langeron marches on Radefeld, Sacken behind him.", ['pr-i-advgd', 'pr-i-7bde', 'pr-i-8bde', 'fr-vi-25lcb', 'ru-langeron'], 'documented', s);
  b.event('12:00', "Schwarzenberg is at last persuaded to part with the Austrian reserve: Bianchi's and Weissenwolf's divisions, preceded by Nostitz's cuirassiers, start by Gaschwitz and Deuben for the right bank of the Pleisse.", ['au-res', 'au-cuir'], 'documented', s);
}

export function phase1(w: Leipzig): void {
  frenchSouth(w);
  alliedSouthDeploy(w);
  w.gkf('ru-hq', '09:00', P(10350, 16550, 0, 'column'), { confidence: 'reconstructed', note: "The Tsar's escort on the height south of Güldengossa" });
  meerveldt(w);
  macdonald(w);
  lindenau(w);
  north(w);
  wachau(w);
  kleist(w);
  gortchakowPahlenKlenau(w);
  frenchReserves(w);
  events(w);
  w.b.holdAll('12:00');
}
