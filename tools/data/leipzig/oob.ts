/**
 * Builds public/battles/leipzig/oob.json, the order of battle for Leipzig, 16–19 October 1813.
 *
 *   npx tsx tools/data/leipzig/oob.ts
 *
 * Strengths are the last return before the battle (officers + men, all ranks, artillery including its
 * train). Parents carry the sum of their children; leaves carry the strengths. A leaf whose strength is
 * not in a return (a proportional split of a division or regiment total, or a battery with no return)
 * is marked `est` here; the script prints the list. The OOB has no confidence field: estimated strengths
 * are flagged on the tracks (Task 10) and listed in the report.
 *
 * Sides are the battle.json belligerents. The Coalition armies were multinational, so each army appears
 * once per nation (e.g. "Army of Bohemia: Austrian", "Army of Bohemia: Russian"): the forces bar sums
 * top-level nodes per side. The Saxons and Württembergers who changed sides on 18 October keep side fr.
 *
 * Detail: brigade (or equivalent) everywhere. Battalion, regiment or battery at the flashpoints:
 *   Möckern (VI Corps; Yorck's I Corps), Markkleeberg (VIII Corps; Kleist's brigades; Helfreich's 14th
 *   Division), Probstheida (II and V Corps; Kleist; Eugen's II Corps), Schönefeld (III Corps; Langeron),
 *   the Elster bridge (VIII and XI Corps).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Arm, OobNode } from '../../../src/data/schema';
import { UNIFORMS } from '../../../src/render/palette';

// ---------- sources (ids in battle.json) ----------
const JIA = 'nafziger-813jia'; // French OOB, Leipzig
const JIB = 'nafziger-813jib'; // Allied OOB, Leipzig
const JJG = 'nafziger-813jjg'; // French at Möckern, 16 Oct
const JJY = 'nafziger-813jjy'; // Langeron, 18 Oct
const JZA = 'nafziger-813jza'; // II, V, VI Corps, 1 Oct (battalion returns)
const JZB = 'nafziger-813jzb'; // abstract return III, XI Corps and II Cavalry Corps, 1 Oct
const JJW = 'nafziger-813jjw'; // III, IV, XI Corps, I and II Cavalry Corps, early Oct
const JZC = 'nafziger-813jzc'; // V Cavalry Corps, 10 Oct
const JZD = 'nafziger-813jzd'; // Guard cavalry, 15 Oct
const MIL = 'millar-ns-leipzig'; // Millar, Allied OOB (organisation, commanders)
const NAP = 'napoleonistyka-leipzig'; // French OOB with division strengths
const CHA = 'chandler-1966'; // army totals

// ---------- spec ----------
interface Spec {
  /** id segment; the full id is parent id + '-' + k (or `p` + '-' + k under a node with `p`) */
  k: string;
  /** id prefix for the children instead of this node's id (keeps the army roots out of every id) */
  p?: string;
  name: string;
  cmd?: string;
  nat?: string;
  arm?: Arm;
  uni?: string;
  /** leaves only */
  men?: number;
  guns?: number;
  refs?: string[];
  /** why the strength is an estimate (leaves only) */
  est?: string;
  kids?: Spec[];
}

type Opt = Partial<Omit<Spec, 'k' | 'name' | 'kids'>>;
/** Formation with children. */
const F = (k: string, name: string, cmd: string | undefined, kids: Spec[], o: Opt = {}): Spec => ({ k, name, cmd, kids, ...o });
/** Leaf unit. */
const U = (k: string, name: string, men: number, o: Opt = {}): Spec => ({ k, name, men, ...o });
/** Artillery leaf. */
const A = (k: string, name: string, men: number, guns: number, uni: string, o: Opt = {}): Spec => ({
  k, name, men, guns, arm: 'artillery', uni, ...o,
});

/** Split `total` in proportion to `weights` (largest remainder, sums exactly). */
function split(total: number, weights: number[]): number[] {
  const w = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((x) => (total * x) / w);
  const out = raw.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (let j = 0; rest > 0; j = (j + 1) % order.length, rest--) out[order[j][1]]++;
  return out;
}

/** Leaves sharing `total` in proportion to their weights (battalion counts), flagged estimated. */
function shares(total: number, why: string, items: [k: string, name: string, weight: number, o?: Opt][]): Spec[] {
  const men = split(total, items.map((i) => i[2]));
  return items.map(([k, name, , o], i) => U(k, name, men[i], { est: why, ...o }));
}

/** Leaves scaled from an earlier return so that they sum to `total`. */
function scaled(total: number, why: string, items: [k: string, name: string, men: number, o?: Opt][]): Spec[] {
  return shares(total, why, items.map(([k, n, m, o]) => [k, n, m, o]));
}

// ---------- build ----------
interface Ctx {
  side: string;
  nat: string;
  arm: Arm;
  uni: string;
  refs: string[];
}

const ESTIMATED: string[] = [];
const IDS = new Set<string>();

function build(s: Spec, parentId: string | null, ctx: Ctx): OobNode {
  const id = parentId ? `${parentId}-${s.k}` : s.k;
  if (IDS.has(id)) throw new Error(`duplicate id ${id}`);
  IDS.add(id);
  const c: Ctx = {
    side: ctx.side,
    nat: s.nat ?? ctx.nat,
    arm: s.arm ?? ctx.arm,
    uni: s.uni ?? ctx.uni,
    refs: s.refs ?? ctx.refs,
  };
  if (!Object.hasOwn(UNIFORMS, c.uni)) throw new Error(`${id}: unknown uniform ${c.uni}`);
  const node: OobNode = {
    id,
    name: s.name,
    ...(s.cmd ? { commander: s.cmd } : {}),
    nation: c.nat,
    side: c.side,
    arm: c.arm,
    uniform: c.uni,
    men: 0,
    sourceRefs: c.refs,
  };
  if (s.kids?.length) {
    if (s.men !== undefined) throw new Error(`${id}: men on a parent; parents sum their children`);
    // Children inherit arm and uniform from the parent unless they set their own; artillery never inherits.
    const kidCtx = { ...c, arm: c.arm === 'artillery' ? 'infantry' : c.arm } as Ctx;
    node.children = s.kids.map((k) => build(k, s.p ?? id, kidCtx));
    node.men = node.children.reduce((a, k) => a + k.men, 0);
    const guns = node.children.reduce((a, k) => a + (k.guns ?? 0), 0);
    if (guns) node.guns = guns;
  } else {
    if (s.men === undefined || !Number.isInteger(s.men) || s.men < 0) throw new Error(`${id}: leaf needs integer men`);
    node.men = s.men;
    if (s.guns) node.guns = s.guns;
    if (s.est) ESTIMATED.push(`${id} (${s.name}): ${s.men} men — ${s.est}`);
  }
  return node;
}

/** An army root. Its children's ids start with `prefix` (default: the side id), not with the root id. */
function root(side: string, nat: string, uni: string, refs: string[], s: Spec, prefix = side): OobNode {
  return build({ ...s, p: prefix }, null, { side, nat, arm: s.arm ?? 'infantry', uni, refs });
}

// ---------- estimate reasons ----------
const E_BTN = 'regiment or brigade total split evenly by battalion';
const E_DIV = 'division total split by battalion count';
const E_ART = 'battery strength not in the return (typical battery with train)';
const E_SQN = 'brigade total split by squadron count';
const E_SCALE = '5 October regimental figures scaled to the 1 October / 16 October division total';
const E_NONE = 'no return; typical strength for the unit type';

// =====================================================================================================
// French and allies (side fr)
// =====================================================================================================
const FRA = 'France';
const frArt = (k: string, name: string, men: number, guns: number, o: Opt = {}) => A(k, name, men, guns, 'fr-artillery', o);

const guard = F('guard', 'Imperial Guard', 'Emperor Napoleon I', [
  F('og1', '1st Old Guard Division', 'GdD Friant', [
    U('michel', 'Brigade Michel (1st, 2nd Chasseurs à pied)', 2963, { est: E_DIV }),
    U('christiani', 'Brigade Christiani (1st, 2nd Grenadiers à pied)', 2962, { est: E_DIV }),
    frArt('art', '1st and 2nd Old Guard Foot Batteries', 330, 16, { est: 'gunners per return plus estimated train' }),
  ], { uni: 'fr-guard' }),
  F('og2', '2nd Old Guard Division', 'GdD Curial', [
    U('rousseau', 'Brigade Rousseau (Fusilier-Chasseurs, Fusilier-Grenadiers, Vélites of Turin and Florence)', 3275, { est: E_DIV }),
    F('rottembourg', 'Brigade Rottembourg', 'GdB Rottembourg', [
      U('saxgd', '1/Saxon Guard Regiment', 546, { nat: 'Saxony', uni: 'saxon', est: E_DIV }),
      U('plgd', 'Polish Guard Battalion', 546, { nat: 'Duchy of Warsaw', uni: 'pl', est: E_DIV }),
    ]),
    frArt('art', '10th and 14th Young Guard Foot Batteries', 297, 16, { est: 'gunners per return plus estimated train' }),
  ], { uni: 'fr-guard' }),
  F('yg1', 'I Young Guard Corps', 'Maréchal Oudinot', [
    F('1div', '1st Young Guard Division', 'GdD Pacthod', [
      U('lacoste', 'Brigade Lacoste (1st, 2nd Voltigeurs)', 1876, { est: E_DIV }),
      U('couloumy', 'Brigade Couloumy (3rd, 4th Voltigeurs)', 1875, { est: E_DIV }),
      U('gros', 'Brigade Gros (11th Voltigeurs, 11th Tirailleurs)', 1875, { est: E_DIV }),
      frArt('art', '1st, 2nd and 8th Young Guard Foot Batteries', 418, 24, { est: 'gunners per return plus estimated train' }),
    ]),
    F('3div', '3rd Young Guard Division', 'GdD Decouz', [
      U('boyer', 'Brigade Boyer de Rebeval (5th–7th Voltigeurs)', 2015, { est: E_DIV }),
      U('pelet', 'Brigade Pelet (8th–10th, 12th Voltigeurs)', 2350, { est: E_DIV }),
      frArt('art', '9th, 11th and 13th Young Guard Foot Batteries', 366, 24, { est: 'gunners per return plus estimated train' }),
    ]),
  ], { uni: 'fr-guard' }),
  F('yg2', 'II Young Guard Corps', 'Maréchal Mortier', [
    F('2div', '2nd Young Guard Division', 'GdD Barrois', [
      U('poret', 'Brigade Poret de Morvan (1st–3rd Tirailleurs)', 2545, { est: E_DIV }),
      U('dulong', 'Brigade Dulong (4th–6th Tirailleurs)', 2544, { est: E_DIV }),
      frArt('art', '3rd, 4th and 12th Young Guard Foot Batteries', 381, 24, { est: 'gunners per return plus estimated train' }),
    ]),
    F('4div', '4th Young Guard Division', 'GdD Roguet', [
      U('flamand', 'Brigade Flamand (Flanqueurs, 7th Tirailleurs)', 2575, { est: E_DIV }),
      U('marguet', 'Brigade Marguet (8th–10th Tirailleurs)', 2574, { est: E_DIV }),
      frArt('art', '5th, 6th and 7th Young Guard Foot Batteries', 372, 24, { est: 'gunners per return plus estimated train' }),
    ]),
  ], { uni: 'fr-guard' }),
  frArt('art', 'Guard Artillery Reserve (4 Old Guard foot, 2 Old Guard and Berg horse batteries; sappers, marines, train)', 3911, 50, { cmd: 'GdD Dulauloy' }),
  F('cav', 'Guard Cavalry Corps', 'GdD Nansouty', [
    F('1div', '1st Guard Cavalry Division', "GdD d'Ornano", [
      F('colbert', 'Brigade Colbert', 'GdB Colbert', [
        U('berg', 'Berg Lancers', 448, { nat: 'Berg', uni: 'fr-line-lancer' }),
        U('2lan', '2nd Chevau-légers lanciers (Dutch "Red Lancers")', 794, { uni: 'fr-lancer' }),
      ]),
      U('pinteville', 'Brigade Pinteville (Empress Dragoons, Young Guard squadrons)', 241, { uni: 'fr-dragoon' }),
      frArt('art', '6th Old Guard Horse Battery', 160, 6),
    ], { refs: [JZD, JIA] }),
    F('2div', '2nd Guard Cavalry Division', 'GdD Lefebvre-Desnoëttes', [
      U('krasinski', 'Brigade Krasinski (1st Polish Chevau-légers lanciers, Young Guard squadrons)', 578, { nat: 'Duchy of Warsaw', uni: 'pl-cav' }),
      F('castex', 'Brigade Castex', 'GdB Castex', [
        U('chass', 'Chasseurs à cheval (Young Guard squadrons)', 666, { uni: 'fr-light-cav' }),
        U('gren', 'Grenadiers à cheval (Young Guard squadrons)', 307),
      ]),
      frArt('art', '5th Old Guard Horse Battery', 169, 6),
    ], { refs: [JZD, JIA] }),
    F('3div', '3rd Guard Cavalry Division', 'GdD Walther', [
      F('lyon', 'Brigade Lyon', 'GdB Lyon', [
        U('pllan', '1st Polish Chevau-légers lanciers (Old Guard)', 572, { nat: 'Duchy of Warsaw', uni: 'pl-cav' }),
        U('chass', 'Chasseurs à cheval (Old Guard)', 922, { uni: 'fr-light-cav' }),
        U('gdh', '1st and 4th Gardes d’honneur', 486, { uni: 'fr-light-cav' }),
      ]),
      F('letort', 'Brigade Letort', 'GdB Letort', [
        U('drag', 'Empress Dragoons (Old Guard)', 792, { uni: 'fr-dragoon' }),
        U('gdh', '2nd Gardes d’honneur', 261, { uni: 'fr-light-cav' }),
      ]),
      F('laferriere', 'Brigade Laferrière', 'GdB Laferrière', [
        U('gren', 'Grenadiers à cheval (Old Guard)', 938),
        U('gdh', '3rd Gardes d’honneur', 154, { uni: 'fr-light-cav' }),
      ]),
      frArt('art', '3rd and 4th Old Guard Horse Batteries', 319, 12),
    ], { refs: [JZD, JIA] }),
  ], { arm: 'cavalry', uni: 'fr-guard-cav' }),
], { uni: 'fr-guard', refs: [JIA, NAP] });

// II Corps — battalion level (Probstheida, 18 Oct). 1 October returns; staff folded into the 1st battalion.
const frII = F('ii', 'II Corps', 'Maréchal Victor', [
  F('4div', '4th Division', 'GdD Dubreton', [
    F('ferriere', 'Brigade Ferrière', 'GdB Ferrière', [
      U('1-24l', '1/24e Léger', 566), U('2-24l', '2/24e Léger', 450), U('4-24l', '4/24e Léger', 414),
      U('1-19', '1/19e Ligne', 450), U('2-19', '2/19e Ligne', 443), U('4-19', '4/19e Ligne', 365),
    ]),
    F('brun', 'Brigade Brun', 'GdB Brun', [
      U('1-37', '1/37e Ligne', 379), U('2-37', '2/37e Ligne', 402), U('4-37', '4/37e Ligne', 359),
      U('1-56', '1/56e Ligne', 508), U('2-56', '2/56e Ligne', 488), U('4-56', '4/56e Ligne', 397),
    ]),
    frArt('art', '7/2e and 11/4e Foot Artillery', 398, 16),
  ]),
  F('5div', '5th Division', 'GdD Dufour', [
    F('estko', 'Brigade Estko', 'GdB Estko', [
      U('1-26l', '1/26e Léger', 533), U('2-26l', '2/26e Léger', 532), U('4-26l', '4/26e Léger', 531),
      U('1-93', '1/93e Ligne', 415), U('2-93', '2/93e Ligne', 430), U('4-93', '4/93e Ligne', 432),
    ]),
    F('revest', 'Brigade Revest', 'GdB Revest', [U('1-46', '1/46e Ligne', 569), U('1-72', '1/72e Ligne', 607)]),
    frArt('art', '13/5e Foot Artillery', 186, 8),
  ]),
  F('6div', '6th Division', 'GdD Vial', [
    F('valory', 'Brigade Valory', 'GdB Valory', [
      U('1-11l', '1/11e Léger', 551), U('2-11l', '2/11e Léger', 440), U('4-11l', '4/11e Léger', 412),
      U('1-4', '1/4e Ligne', 469), U('2-4', '2/4e Ligne', 536), U('4-4', '4/4e Ligne', 376),
    ]),
    F('bronikowski', 'Brigade Bronikowski', 'GdB Bronikowski', [
      U('1-2', '1/2e Ligne', 492), U('2-2', '2/2e Ligne', 517), U('4-2', '4/2e Ligne', 420),
      U('1-18', '1/18e Ligne', 562), U('2-18', '2/18e Ligne', 543), U('4-18', '4/18e Ligne', 500),
    ]),
    frArt('art', '25/3e and 26/3e Foot Artillery', 417, 16),
  ]),
  frArt('res', 'Corps Reserve Artillery (10/6e Foot, 1/2e Horse)', 427, 14, { cmd: 'GdB Mongenet' }),
], { refs: [JZA, JIA] });

// III Corps — regiment level (Schönefeld, 18 Oct). Division totals 1 Oct / 16 Oct; regiments scaled from 5 Oct.
const frIII = F('iii', 'III Corps', 'GdD Souham', [
  F('8div', '8th Division', 'GdD Brayer', [
    F('fournier', 'Brigade J. Fournier', 'GdB J. Fournier', []),
    F('bony', 'Brigade Bony', 'GdB Bony', []),
    frArt('art', '10/2e and 5/9e Foot Artillery', 420, 8, { est: 'corps artillery (666 gunners, 1,256 train) divided among the divisions and reserve' }),
  ]),
  F('9div', '9th Division', 'GdD Delmas', [
    F('esteve', 'Brigade Estève', 'GdB Estève', []),
    F('maran', 'Brigade Maran', 'GdB Maran', []),
    frArt('art', '2/9e and 11/9e Foot Artillery', 420, 8, { est: 'corps artillery divided among the divisions and reserve' }),
  ]),
  F('11div', '11th Division', 'GdD Ricard', [
    F('charriere', 'Brigade Charrière', 'GdB Charrière', []),
    F('vergez', 'Brigade Vergez', 'GdB Vergez', []),
    frArt('art', '19/7e and 5/9e Foot Artillery', 420, 8, { est: 'corps artillery divided among the divisions and reserve' }),
  ]),
  F('23lcb', '23rd Light Cavalry Brigade', 'GdB Beurmann', shares(1065, E_SQN, [
    ['10hus', '10e Hussards (6 sqns)', 6, { uni: 'fr-light-cav' }],
    ['baden', 'Baden Light Dragoons (5 sqns)', 5, { nat: 'Baden', uni: 'fr-line' }],
  ]), { arm: 'cavalry', refs: [JZB, JIA] }),
  F('6lcd', '6th Light Cavalry Division (from III Cavalry Corps)', 'GdD Fournier-Sarlovèse', [
    F('14lcb', '14th Light Cavalry Brigade', 'GdB Mouriez', [
      U('29ch', '4/29e Chasseurs à cheval', 121), U('31ch', '4/31e Chasseurs à cheval', 177), U('1hus', '4/1er Hussards', 254),
    ]),
    F('15lcb', '15th Light Cavalry Brigade', 'GdB Ameil', [
      U('2hus', '3/,4/2e Hussards', 353), U('4hus', '5/4e Hussards', 33), U('12hus', '4/12e Hussards', 202),
    ]),
    frArt('art', 'Half horse battery', 75, 3, { est: E_ART }),
  ], { arm: 'cavalry', uni: 'fr-light-cav', refs: [JZA, JIA] }),
  F('axamitowsky', 'Brigade Axamitowsky (4th Heavy Cavalry Division, from III Cavalry Corps)', 'GdB Axamitowsky', [
    U('4dr', '4/4e Dragons', 106), U('5dr', '3/5e Dragons', 216), U('12dr', '3/12e Dragons', 127),
    U('14dr', '3/14e Dragons', 139), U('24dr', '4/24e Dragons', 58),
  ], { arm: 'cavalry', uni: 'fr-dragoon', refs: [JZA, JIA] }),
  frArt('res', 'Corps Reserve Artillery (two 12pdr foot batteries, one horse battery; Spanish sappers)', 836, 16, {
    est: 'corps artillery divided among the divisions and reserve',
  }),
], { refs: [JJG, JZB, JIA, JJW] });
// fill III Corps brigades (scaled regiment figures)
{
  const d8 = frIII.kids![0].kids!;
  const r8 = scaled(4442 - 0, E_SCALE, [
    ['6l', '2/,3/6e Léger', 856], ['16l', '2/,3/16e Léger', 801], ['40', '3/,4/40e Ligne', 708],
    ['28l', '1/,3/28e Léger', 765], ['22', '1/,3/,4/22e Ligne', 994], ['59', '2/,3/59e Ligne', 552], ['69', '3/,4/69e Ligne', 815],
  ]);
  d8[0].kids = r8.slice(0, 3);
  d8[1].kids = r8.slice(3);
  const d9 = frIII.kids![1].kids!;
  const r9 = scaled(4235, E_SCALE, [
    ['2prov', '2e Provisoire Léger (3/2e, 3/4e Léger)', 600], ['136', '1/,2/,3/136e Ligne', 1200],
    ['138', '1/,2/,3/138e Ligne', 970], ['145', '1/,2/,3/145e Ligne', 1300],
  ]);
  d9[0].kids = r9.slice(0, 2);
  d9[1].kids = r9.slice(2);
  const d11 = frIII.kids![2].kids!;
  const r11 = scaled(4407, E_SCALE, [
    ['9l', '3/,4/,6/9e Léger', 863], ['50', '2/,3/,4/50e Ligne', 1045], ['65', '3/,4/65e Ligne', 794],
    ['142', '1/,2/,3/142e Ligne', 1200], ['144', '1/,2/,3/144e Ligne', 1380],
  ]);
  d11[0].kids = r11.slice(0, 3);
  d11[1].kids = r11.slice(3);
}

const frIV = F('iv', 'IV Corps', 'GdD Bertrand', [
  F('12div', '12th Division', 'GdD Morand', [
    ...shares(5405, E_DIV, [
      ['belair', 'Brigade Belair (8e Léger, 4 bns)', 4],
      ['toussaint', 'Brigade Toussaint (13e Ligne, 4 bns)', 4],
      ['hulot', 'Brigade Hulot (23e, 137e Ligne, 6 bns)', 6],
    ]),
    frArt('art', '1/2e and 3/2e Foot Artillery', 300, 12, { est: E_ART }),
  ]),
  F('15div', '15th (Italian) Division', 'GdD Fontanelli', [
    ...shares(1709, E_DIV, [
      ['standrea', 'Brigade Saint-Andrea (1st Italian Light, 6th Italian Line)', 3],
      ['martel', 'Brigade Martel (1st, 4th Italian Line)', 2],
      ['moroni', 'Brigade Moroni (Milan Guard, 7th Italian Line)', 2],
    ]),
    A('art', 'Italian Foot Battery', 150, 6, 'it', { arm: 'artillery', est: E_ART }),
  ], { nat: 'Kingdom of Italy', uni: 'it' }),
  F('38div', '38th (Württemberg) Division', 'GL von Franquemont', [
    U('stockmayer', 'Brigade Stockmayer (four combined battalions)', 900, { est: 'division total (1,168) less estimated cavalry and battery' }),
    U('jett', '24th Light Cavalry Brigade (Prinz Adam and Herzog Louis Chevaulegers)', 180, { arm: 'cavalry', est: E_NONE }),
    A('art', 'Württemberg Horse Battery', 88, 6, 'wurt', { est: E_ART }),
  ], { nat: 'Württemberg', uni: 'wurt' }),
  F('29lcb', '29th Light Cavalry Brigade', 'GdB Wolff', shares(221, E_SQN, [
    ['westph', 'Westphalian Chevaulegers (1 sqn)', 1, { nat: 'Westphalia', uni: 'westph' }],
    ['hesse', 'Hesse-Darmstadt Chevaulegers (1 sqn)', 1, { nat: 'Hesse-Darmstadt', uni: 'fr-light-cav' }],
  ]), { arm: 'cavalry' }),
  frArt('res', 'Corps Reserve Artillery (foot battery, train, sappers, gendarmes)', 871, 8),
  F('quinette', 'Brigade Quinette (4th Heavy Cavalry Division, from III Cavalry Corps)', 'GdB Quinette', [
    U('16dr', '4/16e Dragons', 116), U('17dr', '3/17e Dragons', 200), U('21dr', '4/21e Dragons', 127),
    U('26dr', '4/26e Dragons', 70), U('27dr', '5/27e Dragons', 120), U('13cu', '5/13e Cuirassiers', 152, { uni: 'fr-cuirassier' }),
    frArt('art', 'Half horse battery', 75, 3, { est: E_ART }),
  ], { arm: 'cavalry', uni: 'fr-dragoon', refs: [JZA, JIA] }),
], { refs: [JIA, NAP] });

// V Corps — battalion level (Probstheida; units cut off at the Elster bridge). 1 October returns.
const frV = F('v', 'V Corps', 'GdD Lauriston', [
  F('10div', '10th Division', 'GdD Albert', [
    F('bachelet', 'Brigade Bachelet', 'GdB Bachelet', [
      U('4-5l', '4/5e Léger (4e Provisoire)', 337),
      U('1-139', '1/139e Ligne', 486), U('2-139', '2/139e Ligne', 449), U('3-139', '3/139e Ligne', 504),
    ]),
    F('bertrand', 'Brigade Bertrand', 'GdB Bertrand', [
      U('1-140', '1/140e Ligne', 242), U('2-140', '2/140e Ligne', 228), U('3-140', '3/140e Ligne', 215),
      U('1-141', '1/141e Ligne', 332), U('2-141', '2/141e Ligne', 313), U('3-141', '3/141e Ligne', 332),
    ]),
    frArt('art', '3/7e and 4/7e Foot Artillery', 308, 10),
  ]),
  F('16div', '16th Division', 'GdD Maison', [
    F('mandeville', 'Brigade Mandeville', 'GdB Mandeville', [
      U('1-152', '1/152e Ligne', 429), U('2-152', '2/152e Ligne', 467), U('3-152', '3/152e Ligne', 400),
      U('1-153', '1/153e Ligne', 451), U('2-153', '2/153e Ligne', 442), U('3-153', '3/153e Ligne', 440),
    ]),
    F('simmer', 'Brigade Simmer', 'GdB Simmer', [
      U('1-154', '1/154e Ligne', 363), U('2-154', '2/154e Ligne', 370), U('3-154', '3/154e Ligne', 385),
    ]),
    frArt('art', '1/1er and 3/1er Foot Artillery', 304, 10),
  ]),
  F('19div', '19th Division', 'GdD Rochambeau', [
    F('lafitte', 'Brigade Lafitte', 'GdB Lafitte', [
      U('1-135', '1/135e Ligne', 276), U('2-135', '2/135e Ligne', 254), U('3-135', '3/135e Ligne', 264),
      U('1-149', '1/149e Ligne', 297), U('2-149', '2/149e Ligne', 219), U('3-149', '3/149e Ligne', 246),
    ]),
    F('harlet', 'Brigade Harlet', 'GdB Harlet', [
      U('1-150', '1/150e Ligne', 173), U('2-150', '2/150e Ligne', 321), U('3-150', '3/150e Ligne', 417),
      U('1-155', '1/155e Ligne', 453), U('2-155', '2/155e Ligne', 396), U('3-155', '3/155e Ligne', 380),
    ]),
    frArt('art', '12/5e and 17/5e Foot Artillery', 300, 10),
  ]),
  F('6lcb', '6th Light Cavalry Brigade (from I Cavalry Corps)', 'GdB Dermoncourt', [
    U('2ch', '2e Chasseurs à cheval', 209), U('3ch', '3e Chasseurs à cheval', 224), U('6ch', '6e Chasseurs à cheval', 331),
  ], { arm: 'cavalry', uni: 'fr-light-cav' }),
  frArt('res', 'Corps Reserve Artillery (16/1er, 17/1er Foot; 2/5e, 7/6e Horse)', 590, 20),
], { refs: [JZA, JIA] });

// VI Corps — battalion level (Möckern, 16 Oct). 1 October returns; staff folded into the 1st battalion.
const frVI = F('vi', 'VI Corps', 'Maréchal Marmont', [
  F('20div', '20th Division', 'GdD Compans', [
    F('pelleport', 'Brigade Pelleport', 'GdB Pelleport', [
      U('2-32l', '2/32e Léger', 250), U('3-32l', '3/32e Léger', 328),
      U('1-1m', '1/1er Marine', 371), U('2-1m', '2/1er Marine', 351), U('3-1m', '3/1er Marine', 372),
      U('4-1m', '4/1er Marine', 360), U('5-1m', '5/1er Marine', 379),
    ]),
    F('joubert', 'Brigade Joubert', 'GdB Joubert', [
      U('1-3m', '1/3e Marine', 519), U('2-3m', '2/3e Marine', 187), U('3-3m', '3/3e Marine', 460),
      U('5-66', '5/66e Ligne (20e Provisoire)', 340), U('3-122', '3/122e Ligne (20e Provisoire)', 319),
      U('3-47', '3/47e Ligne (25e Provisoire)', 465), U('3-86', '3/86e Ligne (25e Provisoire)', 378),
    ]),
    frArt('art', '16/5e and 10/8e Foot Artillery', 509, 16),
  ]),
  F('21div', '21st Division', 'GdD Lagrange', [
    F('jamin', 'Brigade Jamin', 'GdB Jamin', [
      U('1-37l', '1/37e Léger', 384), U('2-37l', '2/37e Léger', 400), U('4-37l', '4/37e Léger', 338),
      U('1-4m', '1/4e Marine', 467), U('2-4m', '2/4e Marine', 468), U('3-4m', '3/4e Marine', 448),
      U('1-jn', '1/Joseph Napoléon (Spanish)', 330, { nat: 'Spain (Joseph Napoléon Regiment)' }),
    ]),
    F('buquet', 'Brigade Buquet', 'GdB Buquet', [
      U('1-2m', '1/2e Marine', 509), U('2-2m', '2/2e Marine', 436), U('3-2m', '3/2e Marine', 411),
      U('4-2m', '4/2e Marine', 463), U('5-2m', '5/2e Marine', 418), U('6-2m', '6/2e Marine', 471),
    ]),
    frArt('art', '10/4e and 18/5e Foot Artillery', 588, 16),
  ]),
  F('22div', '22nd Division', 'GdD Friederichs', [
    F('coehorn', 'Brigade Coehorn', 'GdB Coehorn', [
      U('3-23l', '3/23e Léger', 250), U('4-23l', '4/23e Léger', 297),
      U('4-1', '4/1er Ligne (11e Provisoire)', 297), U('2-62', '2/62e Ligne (11e Provisoire)', 352),
      U('3-14', '3/14e Ligne (13e Provisoire)', 692), U('4-16', '4/16e Ligne (13e Provisoire)', 435),
      U('3-15', '3/15e Ligne', 340), U('4-15', '4/15e Ligne', 311),
    ]),
    F('choisy', 'Brigade Choisy', 'GdB Choisy', [
      U('6-26', '6/26e Ligne (16e Provisoire)', 326), U('6-82', '6/82e Ligne (16e Provisoire)', 240),
      U('3-70', '3/70e Ligne', 328), U('4-70', '4/70e Ligne', 311),
      U('3-121', '3/121e Ligne', 306), U('4-121', '4/121e Ligne', 285),
    ]),
    frArt('art', '14/4e and 22/9e Foot Artillery', 464, 16),
  ]),
  F('25lcb', '25th Light Cavalry Brigade', 'GM von Normann', [
    U('2chl', '2nd Württemberg Chevaulegers (Leib)', 469), U('4chl', '4th Württemberg Chevaulegers (Jäger zu Pferde König)', 466),
  ], { nat: 'Württemberg', arm: 'cavalry', uni: 'wurt' }),
  frArt('res', 'Corps Reserve Artillery (26/5e, 7/9e, 3/5e Foot; 1/1er, 3/4e Horse)', 1039, 28, { cmd: 'GdD Foucher' }),
  F('5lcd', '5th Light Cavalry Division (from III Cavalry Corps)', 'GdD Lorge', [
    F('12lcb', '12th Light Cavalry Brigade', 'GdB Jacquinot', [
      U('5ch', '3/,4/5e Chasseurs à cheval', 393), U('10ch', '3/,4/10e Chasseurs à cheval', 226), U('13ch', '5/,6/13e Chasseurs à cheval', 270),
    ]),
    F('13lcb', '13th Light Cavalry Brigade', 'GdB Merlin', [
      U('15ch', '4/15e Chasseurs à cheval', 134), U('21ch', '3/21e Chasseurs à cheval', 117), U('22ch', '3/,4/22e Chasseurs à cheval', 220),
    ]),
    frArt('art', 'Half horse battery', 75, 3, { est: E_ART }),
  ], { arm: 'cavalry', uni: 'fr-light-cav', refs: [JZA, JIA] }),
], { refs: [JJG, JZA] });

const frVII = F('vii', 'VII Corps', 'GdD Reynier', [
  F('13div', '13th Division', 'GdD Guilleminot', [
    U('gruyer', 'Brigade Gruyer (1er, 18e Léger; 7e, 156e Ligne)', 2350, { est: 'corps total (12,637) less the Saxon return, split by battalion count' }),
    U('lejeune', 'Brigade Lejeune (52e, 67e, 101e Ligne; Illyrian Regiment)', 1700, { est: 'corps total less the Saxon return, split by battalion count' }),
    frArt('art', 'Foot battery', 150, 6, { est: E_ART }),
  ]),
  F('32div', '32nd Division', 'GdD Durutte', [
    U('devaux', 'Brigade Devaux (35e Léger; 131e, 132e Ligne)', 1525, { est: 'corps total less the Saxon return, split by battalion count' }),
    F('jarry', 'Brigade Jarry', 'GdB Jarry', [
      U('fr', '4/36e Léger, 3/133e Ligne', 1050, { est: 'corps total less the Saxon return, split by battalion count' }),
      U('wurzb', '3/Würzburg Regiment', 475, { nat: 'Würzburg', uni: 'saxon', est: 'corps total less the Saxon return, split by battalion count' }),
    ]),
    frArt('art', 'Foot battery', 150, 6, { est: E_ART }),
  ]),
  F('24div', '24th (Saxon) Division', 'GL von Zeschau', [
    F('brause', 'Brigade von Brause', 'GM von Brause', [
      U('lecoq', '1st Light Battalion (Lecoq)', 477), U('spiegel', 'Grenadier Battalion von Spiegel', 221),
      U('steindel', 'Infantry Regiment von Steindel', 346), U('prfried', 'Infantry Regiment Prinz Friedrich', 571),
      U('rechten', '2/Infantry Regiment von Rechten', 159),
    ]),
    F('ryssel', 'Brigade von Ryssel', 'GM von Ryssel', [
      U('sahr', '2nd Light Battalion (von Sahr)', 718), U('anger', 'Grenadier Battalion von Anger', 181),
      U('niesem', '1/Infantry Regiment von Niesemeuschel', 300), U('jager', 'Jäger Company and Sapper Company', 145, { est: 'Jäger company not in the return; sappers 45' }),
    ]),
    A('art', 'Saxon 6pdr and 12pdr Foot Batteries', 561, 16, 'saxon', { est: 'gunners per return plus train to the division total' }),
  ], { nat: 'Saxony', uni: 'saxon' }),
  F('26lcb', '26th Light Cavalry Brigade', 'Oberst von Lindenau', [
    ...shares(684, E_SQN, [['clement', 'Prinz Clemens Uhlans (5 sqns)', 5], ['hus', 'Saxon Hussars (4 sqns)', 4]]),
    A('art', '1st and 2nd Saxon Horse Batteries (Birnbaum, Grosshayn)', 184, 8, 'saxon'),
  ], { nat: 'Saxony', arm: 'cavalry', uni: 'saxon-cav' }),
  frArt('res', 'Corps Reserve Artillery (French and Saxon 12pdr foot batteries)', 690, 12, { est: 'corps total less the listed units' }),
], { refs: [JIA, NAP] });

// VIII Corps — battalion level (Markkleeberg 16 Oct; the Elster bridge 19 Oct).
const plBtns = (prefix: string, regts: [string, string][]): [string, string, number][] =>
  regts.flatMap(([k, n]) => [[`1-${k}`, `1/${n}`, 1], [`2-${k}`, `2/${n}`, 1]] as [string, string, number][]);
const viiiBtns = shares(5000, E_BTN, [
  ...plBtns('s', [['vist', 'Vistula Legion'], ['1', '1st Polish Line'], ['16', '16th Polish Line']]),
  ...plBtns('m', [['8', '8th Polish Line'], ['15', '15th Polish Line']]),
  ...plBtns('g', [['12', '12th Polish Line'], ['14', '14th Polish Line']]),
]);
const frVIII = F('viii', 'VIII (Polish) Corps', 'Prince Poniatowski', [
  F('26div', '26th Division', 'GdD Kamieniecki', [
    F('sierawski', 'Brigade Sierawski', 'GdB Sierawski', viiiBtns.slice(0, 6)),
    F('malachowski', 'Brigade Malachowski', 'GdB Malachowski', viiiBtns.slice(6, 10)),
    F('grabowski', 'Brigade Grabowski', 'GdB Grabowski', viiiBtns.slice(10)),
  ]),
  F('27lcb', '27th Light Cavalry Brigade', 'GdB Uminski', [
    U('14cu', '14th Polish Cuirassiers (2 sqns)', 200, { est: E_NONE }),
    U('krakus', 'Krakus Regiment (4 sqns)', 500, { est: E_NONE }),
  ], { arm: 'cavalry', uni: 'pl-cav' }),
  A('art', 'Corps artillery (1st–6th Polish Foot Batteries, sappers)', 900, 36, 'pl', { est: 'no return; six and a half batteries' }),
], { nat: 'Duchy of Warsaw', uni: 'pl', refs: [JIA, NAP] });

const frIX = F('ix', 'IX Corps', 'Maréchal Augereau', [
  F('51div', '51st Division', 'GdD Turreau', [
    ...shares(3950, E_DIV, [
      ['lagarde', 'Brigade Lagarde (32e Demi-brigade provisoire, 2/63e Ligne)', 3],
      ['aymard', 'Brigade Aymard (34e, 35e Demi-brigades provisoires)', 4],
    ]),
    frArt('art', '22/1er, 5/2e, 21/2e Foot Artillery', 400, 18, { est: E_ART }),
  ]),
  F('52div', '52nd Division', 'GdD Semelé', [
    ...shares(3758, E_DIV, [
      ['bagneris', 'Brigade Bagneris (37e Demi-brigade provisoire, 2/39e Ligne)', 3],
      ['godard', 'Brigade Godard (6/121e, 6/122e, 2/86e Ligne)', 3],
    ]),
    frArt('art', 'Two foot batteries, train and sappers', 539, 12),
  ]),
], { refs: [JIA, NAP] });

// XI Corps — regiment level (cut off at the Elster bridge, 19 Oct).
const frXI = F('xi', 'XI Corps', 'Maréchal Macdonald', [
  F('31div', '31st Division', 'GdD Ledru des Essarts', [
    F('fressinet', 'Brigade Fressinet', 'GdB Fressinet', shares(2286, E_DIV, [
      ['11demi', '11e Demi-brigade provisoire (6/20e, 4/102e Ligne)', 2], ['5', '3/,4/5e Ligne', 2], ['11', '3/,4/11e Ligne', 2],
    ])),
    F('henin', "Brigade d'Henin", "GdB d'Henin", shares(1144, E_DIV, [
      ['8westph', '1/,2/8th Westphalian Line', 2], ['4westphl', '4th Westphalian Light Battalion', 1],
    ]), { nat: 'Westphalia', uni: 'westph' }),
    F('macdonald', 'Brigade Macdonald', 'GdB Macdonald', shares(1143, E_DIV, [
      ['elite', '1/Neapolitan Elite Regiment', 1], ['4light', '1/,2/4th Neapolitan Light', 2],
    ]), { nat: 'Kingdom of Naples', uni: 'fr-line' }),
    frArt('art', '5/1er Foot Artillery, 2 Westphalian batteries', 450, 10, { est: 'corps guns (43, 1 Oct) and gunners divided among the divisions' }),
  ]),
  F('35div', '35th Division', 'GdD Gérard', [
    F('lesenecal', 'Brigade Le Sénécal', 'GdB Le Sénécal', shares(2276, E_DIV, [['6', '3/,4/,7/6e Ligne', 3], ['112', '1/–4/112e Ligne', 4]])),
    F('zucchi', 'Brigade Zucchi', 'GdB Zucchi', shares(975, E_DIV, [
      ['2itl', '3/2nd Italian Light', 1], ['5it', '1/,2/5th Italian Line', 2],
    ]), { nat: 'Kingdom of Italy', uni: 'it' }),
    frArt('art', '6/1er Foot Artillery, 3rd Italian Horse Battery', 300, 6, { est: 'corps guns and gunners divided among the divisions' }),
  ]),
  F('36div', '36th Division', 'GdD Charpentier', [
    F('charras', 'Brigade Charras', 'GdB Charras', shares(2116, E_DIV, [['22l', '1/–4/22e Léger', 4], ['10', '4/,6/10e Ligne', 2]])),
    F('meunier', 'Brigade Meunier', 'GdB Meunier', shares(1763, E_DIV, [['3l', '3/,4/3e Léger', 2], ['14l', '3/,4/,7/14e Léger', 3]])),
    frArt('art', '5/1er and 19/2e Foot Artillery', 350, 8, { est: 'corps guns and gunners divided among the divisions' }),
  ]),
  F('39div', '39th Division', 'GdD Marchand', [
    F('stockhorn', 'Brigade von Stockhorn', 'GM von Stockhorn', shares(1912, E_DIV, [
      ['1baden', '1/,2/1st Baden Line', 2], ['3baden', '1/,2/3rd Baden Line', 2],
    ]), { nat: 'Baden', uni: 'fr-line' }),
    F('emil', 'Brigade Prince Emil of Hesse', 'GM Prinz Emil von Hessen', shares(2390, E_DIV, [
      ['gdfus', '1/Hesse-Darmstadt Garde-Fusiliers', 1], ['leibgd', '1/,2/Hesse-Darmstadt Leibgarde', 2], ['leib', '1/,2/Hesse-Darmstadt Leib-Regiment', 2],
    ]), { nat: 'Hesse-Darmstadt', uni: 'fr-line' }),
    A('art', 'Baden and Hessian Foot Batteries', 300, 12, 'fr-artillery', { nat: 'Baden and Hesse-Darmstadt', est: 'division total less infantry; guns per JJW' }),
  ]),
  F('28lcb', '28th Light Cavalry Brigade', 'GdB Montbrun', shares(446, E_SQN, [
    ['4itch', '4th Italian Chasseurs à cheval (2 sqns)', 2, { nat: 'Kingdom of Italy', uni: 'it' }],
    ['2napch', '2nd Neapolitan Chasseurs à cheval (4 sqns)', 4, { nat: 'Kingdom of Naples', uni: 'fr-light-cav' }],
  ]), { arm: 'cavalry' }),
  frArt('res', 'Corps Reserve and Park (two 12pdr foot batteries, Neapolitan horse battery, train)', 2613, 7, {
    est: 'men per return; guns are the 1 October corps total less the divisional allotment',
  }),
], { refs: [JIA, JZB, JJW] });

const frICav = F('icav', 'I Cavalry Corps', 'GdD Latour-Maubourg', [
  F('1lcd', '1st Light Cavalry Division', 'GdD Berckheim', shares(1178, E_SQN, [
    ['montmarie', 'Brigade Montmarie (16e Chasseurs, 1er and 3e Chevau-légers lanciers)', 6],
    ['piquet', 'Brigade Piquet (5e, 8e Chevau-légers lanciers; 1st Italian Chasseurs à cheval)', 8],
  ])),
  F('2lcd', '2nd Light Cavalry Division', 'GdD Corbineau', [
    U('coetlosquet', 'Brigade du Coëtlosquet (6e, 7e, 8e Hussards)', 672, { est: '1st Light Cavalry Division total split by squadron count' }),
  ]),
  F('3lcd', '3rd Light Cavalry Division', 'GdD Chastel', shares(1910, E_SQN, [
    ['vallin', 'Brigade Vallin (8e, 9e, 25e Chasseurs à cheval)', 6],
    ['vanmerlen', 'Brigade van Merlen (1er, 19e Chasseurs à cheval)', 7],
  ])),
  F('1hcd', '1st Heavy Cavalry Division', 'GdD Bordesoulle', [
    U('sopransi', 'Brigade Sopransi (2e, 3e, 6e Cuirassiers)', 450, { est: E_SQN }),
    U('bessieres', 'Brigade Bessières (9e, 11e, 12e Cuirassiers)', 450, { est: E_SQN }),
    U('lessing', 'Brigade Lessing (Saxon Garde du Corps, Zastrow Cuirassiers)', 450, { nat: 'Saxony', uni: 'saxon-cav', est: E_SQN }),
  ], { uni: 'fr-cuirassier' }),
  F('3hcd', '3rd Heavy Cavalry Division', 'GdD Doumerc', shares(540, E_SQN, [
    ['audenarde', "Brigade d'Audenarde (4e, 7e, 14e Cuirassiers; Italian Napoleon Dragoons)", 12, { uni: 'fr-cuirassier' }],
    ['reiset', 'Brigade Reiset (7e, 23e, 28e, 30e Dragons)', 9, { uni: 'fr-dragoon' }],
  ])),
  frArt('art', 'Corps horse artillery (6/3e, 3/1er, 1/6e, 1/4e Horse; 3rd Saxon Horse Battery)', 830, 30, {
    est: 'corps total (6,480) less the division totals',
  }),
], { arm: 'cavalry', uni: 'fr-light-cav', refs: [JIA, NAP, JJW] });

const E_IICAV = '1 October division return scaled to the Leipzig corps total (5,679), split by squadron count';
const frIICav = F('iicav', 'II Cavalry Corps', 'GdD Sebastiani', [
  F('2lcd', '2nd Light Cavalry Division', "GdD Roussel d'Hurbal", shares(1773, E_IICAV, [
    ['dommanget', 'Brigade Dommanget (4e Chevau-légers; 5e, 9e Hussards)', 10],
    ['lagrange', 'Brigade Lagrange (2e Chevau-légers; 11e, 12e Chasseurs à cheval)', 9],
  ])),
  F('4lcd', '4th Light Cavalry Division', 'GdD Exelmans', shares(1987, E_IICAV, [
    ['maurin', 'Brigade Maurin (6e Chevau-légers; 4e, 7e, 20e Chasseurs à cheval)', 13],
    ['wathier', 'Brigade Wathier (23e, 24e Chasseurs à cheval; 11e Hussards)', 10],
  ])),
  F('2hcd', '2nd Heavy Cavalry Division', 'GdD Saint-Germain', shares(1521, E_IICAV, [
    ['daugeranville', "Brigade d'Augeranville (1er, 2e Carabiniers; 1er Cuirassiers)", 9, { uni: 'fr-carabinier' }],
    ['thiry', 'Brigade Thiry (5e, 8e, 10e Cuirassiers)', 8, { uni: 'fr-cuirassier' }],
  ])),
  frArt('art', 'Corps horse artillery (7/1er, 7/4e, 8/6e Horse)', 398, 12, { est: 'corps total less the division totals' }),
], {
  arm: 'cavalry', uni: 'fr-light-cav', refs: [JIA, JZB, JJW],
});

const frIVCav = F('ivcav', 'IV (Polish) Cavalry Corps', 'GdD Kellermann (Sokolnicki)', [
  F('7lcd', '7th Light Cavalry Division', 'GdD Sokolnicki', [
    U('tolinski', 'Brigade Tolinski (1st Polish Chasseurs à cheval, 3rd Polish Uhlans)', 1350, { est: 'corps total (3,000) split by division' }),
  ]),
  F('8lcd', '8th Light Cavalry Division', 'GdD Sulkowski', [
    U('krasowski', 'Brigade Krasowski (6th, 8th Polish Uhlans)', 1350, { est: 'corps total (3,000) split by division' }),
  ]),
  A('art', 'Polish and French horse batteries (4/2e, 2/6e Horse)', 300, 12, 'pl', { est: E_ART }),
], { nat: 'Duchy of Warsaw', arm: 'cavalry', uni: 'pl-cav', refs: [JIA, NAP] });

const frVCav = F('vcav', 'V Cavalry Corps', 'GdD Pajol', [
  F('9lcd', '9th Light Cavalry Division', 'GdD Subervie', [
    F('klicki', 'Brigade Klicki', 'GdB Klicki', [U('3hus', '3e Hussards', 294), U('26ch', '26e Chasseurs à cheval', 190)]),
    F('vial', 'Brigade Vial', 'GdB Vial', [U('14ch', '14e Chasseurs à cheval', 241), U('27ch', '27e Chasseurs à cheval', 385)]),
  ], { uni: 'fr-light-cav' }),
  F('5hcd', '5th Heavy Cavalry Division', "GdD L'Héritier", [
    F('queunot', 'Brigade Queunot', 'GdB Queunot', [U('2dr', '2e Dragons', 350), U('6dr', '6e Dragons', 314), U('11dr', '11e Dragons', 383)]),
    F('collaert', 'Brigade Collaert', 'GdB Collaert', [U('13dr', '13e Dragons', 240), U('15dr', '15e Dragons', 331)]),
  ], { uni: 'fr-dragoon' }),
  F('6hcd', '6th Heavy Cavalry Division', 'GdD Milhaud', [
    F('lamotte', 'Brigade Lamotte', 'GdB Lamotte', [U('18dr', '18e Dragons', 220), U('19dr', '19e Dragons', 253), U('20dr', '20e Dragons', 178)]),
    F('montelegier', 'Brigade Montélégier', 'GdB Montélégier', [U('22dr', '22e Dragons', 263), U('25dr', '25e Dragons', 266)]),
  ], { uni: 'fr-dragoon' }),
  frArt('art', '2/3e Horse Artillery', 157, 6),
], { arm: 'cavalry', uni: 'fr-dragoon', refs: [JZC, JIA] });

const frOther = [
  F('margaron', 'Division Margaron (Leipzig garrison)', 'GdD Margaron', [
    F('bertrand', 'Brigade Bertrand', 'GdB A.-J. Bertrand', [
      U('4-35l', '4/35e Léger', 605), U('1-132', '1/132e Ligne', 730), U('138', 'Detachment 138e Ligne', 352),
      U('1prov', '1er Régiment provisoire (2/96e, 2/103e Ligne)', 1942),
    ]),
    F('cav', 'Provisional cavalry', undefined, [U('1prov', '1er Régiment provisoire de cavalerie', 855), U('2prov', '2e Régiment provisoire de cavalerie', 819)], {
      arm: 'cavalry', uni: 'fr-dragoon',
    }),
    frArt('art', 'Horse battery, train and artisans', 190, 6),
    F('hochberg', 'Baden Brigade', 'GL von Hochberg', [
      U('lingg', 'Baden Jäger Battalion von Lingg', 500, { est: E_NONE }),
      U('2baden', '2nd Baden Line (combined battalion)', 600, { est: E_NONE }),
      A('art', 'Baden artillery', 80, 4, 'fr-artillery', { est: E_ART }),
    ], { nat: 'Baden', uni: 'fr-line' }),
  ], { refs: [JIA, NAP] }),
  U('lefol', 'Division Lefol (Erfurt battalions, 2/54e Ligne, bataillons de marche)', 2229, { cmd: 'GdD Lefol', refs: [JIA] }),
  F('27div', '27th (Polish) Division', 'GdD Dombrowski', [
    U('zoltowski', 'Brigade Zoltowski (2nd, 4th Polish Line)', 1300, { est: 'division total (2,350) split by arm' }),
    U('krukowiecki', '18th Light Cavalry Brigade (2nd Polish Uhlans, 4th Polish Chasseurs à cheval)', 900, {
      arm: 'cavalry', uni: 'pl-cav', est: 'division total (2,350) split by arm',
    }),
    A('art', 'Polish foot and horse batteries', 150, 8, 'pl', { est: 'division total (2,350) split by arm' }),
  ], { nat: 'Duchy of Warsaw', uni: 'pl', refs: [JIA, JJG, NAP] }),
];

const french = root('fr', FRA, 'fr-line', [JIA, CHA], F('fr-army', 'Grande Armée', 'Emperor Napoleon I', [
  guard, frII, frIII, frIV, frV, frVI, frVII, frVIII, frIX, frXI, frICav, frIICav, frIVCav, frVCav, ...frOther,
]));

// =====================================================================================================
// Austrians (side au)
// =====================================================================================================
const AUS = 'Austria';
const auBat = (k: string, name: string, guns: number, men?: number) =>
  A(k, name, men ?? (guns >= 8 ? 150 : 120), guns, 'au-artillery', men === undefined ? { est: E_ART } : {});
const auReg = (k: string, name: string, men: number, uni?: string) => U(k, name, men, uni ? { uni } : {});

const auLight = F('1lt', '1st Light Division', 'FML Moritz Liechtenstein', [
  F('hhomburg', 'Brigade Hessen-Homburg', 'GM Gustav Hessen-Homburg', [
    auReg('j1', 'Jäger Battalion Nr. 1', 850, 'au-grenz'), auReg('j2', 'Jäger Battalion Nr. 2', 527, 'au-grenz'),
    U('kaiserchl', 'Chevaulegers Kaiser Franz Nr. 1 (6 sqns)', 705, { arm: 'cavalry', uni: 'au-chevauleger' }),
    auBat('bty', '3pdr brigade battery', 6, 100),
  ]),
  F('scheither', 'Brigade Scheither', 'GM Scheither', [
    auReg('brod', '1/Brooder Grenz Nr. 7', 1043, 'au-grenz'), auReg('j7', 'Jäger Battalion Nr. 7', 532, 'au-grenz'),
    U('levenehr', 'Dragoons Levenehr Nr. 4 (4 sqns)', 613, { arm: 'cavalry', uni: 'au' }),
    U('vincent', 'Chevaulegers Vincent Nr. 4 (4 sqns)', 718, { arm: 'cavalry', uni: 'au-chevauleger' }),
    auBat('bty', '6pdr cavalry battery', 6),
  ]),
]);

const auI = F('i', 'I Army Abteilung', 'FZM Hieronymus Colloredo-Mansfeld', [
  F('hardegg', 'Light Division Hardegg', 'FML Hardegg', [
    F('raigecourt', 'Brigade Raigecourt', 'GM Raigecourt', [
      auReg('banat', '1/,2/Deutsch-Banater Grenz', 1714, 'au-grenz'),
      U('hhhus', 'Hussars Hessen-Homburg Nr. 4 (6 sqns)', 723, { arm: 'cavalry', uni: 'au-hussar' }),
      U('riesch', 'Dragoons Riesch Nr. 12 (6 sqns)', 868, { arm: 'cavalry', uni: 'au' }),
      auBat('bty', '6pdr brigade battery', 8),
    ]),
  ]),
  F('wimpffen', '2nd Division', 'FML Wimpffen', [
    F('giffing', 'Brigade Giffing', 'GM Giffing', [auReg('froon', 'IR Froon Nr. 54 (3 bns)', 2457), auReg('devaux', 'IR de Vaux Nr. 25 (3 bns)', 2469), auBat('bty', 'brigade battery', 8)]),
    F('czerwenka', 'Brigade Czerwenka', 'GM Czerwenka', [auReg('argenteau', 'IR Argenteau Nr. 35 (2 bns and Landwehr)', 2601), auReg('erbach', 'IR Erbach Nr. 42 (2 bns)', 1762), auBat('bty', '6pdr brigade battery', 8)]),
  ]),
  F('greth', '3rd Division', 'FML Greth', [
    F('mumb', 'Brigade Mumb', 'GM Mumb', [auReg('deligne', 'IR de Ligne Nr. 30 (3 bns)', 2445), auReg('czartoryski', 'IR Czartoryski Nr. 9 (2 bns)', 1816), auBat('bty', '6pdr brigade battery', 8)]),
    F('quosdanovich', 'Brigade Quosdanovich', 'GM Quosdanovich', [auReg('agyulai', 'IR Albert Gyulai Nr. 21 (2 bns)', 1828), auReg('reussplauen', 'IR Reuss-Plauen Nr. 17 (3 bns)', 2631), auBat('bty', '6pdr brigade battery', 6)]),
  ]),
  A('res', 'Reserve artillery (12pdr position battery, two 6pdr batteries)', 400, 18, 'au-artillery', { est: E_ART }),
]);

const auII = F('ii', 'II Army Abteilung', 'GdK Merveldt', [
  F('lederer', '1st Division', 'FML Lederer', [
    F('sorbenberg', 'Brigade Sorbenberg', 'GM Sorbenberg', [
      auReg('gradisca', '1/Gradiscaner Grenz', 997, 'au-grenz'),
      U('kienmayer', 'Hussars Kienmayer Nr. 8 (6 sqns)', 568, { arm: 'cavalry', uni: 'au-hussar' }),
      U('ehjohann', 'Dragoons Erzherzog Johann Nr. 1 (4 sqns)', 524, { arm: 'cavalry', uni: 'au' }),
      auBat('bty', '6pdr brigade battery', 8),
    ]),
    F('longueville', 'Brigade Longueville', 'GM Longueville', [auReg('strauch', 'IR Strauch Nr. 24 (2 bns)', 1085), auReg('bellegarde', 'IR Bellegarde Nr. 44 (2 bns)', 1592), auBat('bty', '6pdr brigade battery', 8)]),
  ]),
  F('aliechtenstein', '2nd Division', 'FML Alois Liechtenstein', [
    F('ennsbruck', 'Brigade Ennsbruck', 'GM Ennsbruck', [auReg('kaunitz', 'IR Kaunitz Nr. 20 (3 bns)', 2137), auReg('wcolloredo', 'IR Wenzel Colloredo Nr. 56 (3 bns)', 1924), auBat('bty', '6pdr brigade battery', 8)]),
    F('meszery', 'Brigade Mecsery', 'GM Mecsery', [
      auReg('vogelsang', 'IR Vogelsang Nr. 47 (2 bns and Landwehr)', 2492), auReg('reussgreitz', 'IR Reuss-Greitz Nr. 18 (2 bns)', 1651),
      auReg('rainerlw', '4/Erzherzog Rainer (Landwehr)', 1159), auBat('bty', '6pdr brigade battery', 8),
    ]),
  ]),
  A('res', 'Reserve artillery (12pdr position battery, two 6pdr foot batteries)', 400, 18, 'au-artillery', { est: E_ART }),
]);

const auIII = F('iii', 'III Army Abteilung', 'FZM Ignaz Gyulai', [
  F('crenneville', 'Light Division', 'FML Crenneville', [
    F('hecht', 'Brigade Hecht', 'GM Hecht', [
      auReg('kreuzer', '1/Warasdiner-Kreuzer Grenz', 899, 'au-grenz'), auReg('stgeorg', '1/Warasdiner-St. Georger Grenz', 1004, 'au-grenz'),
      U('klenauchl', 'Chevaulegers Klenau Nr. 5 (7 sqns)', 903, { arm: 'cavalry', uni: 'au-chevauleger' }),
      U('rosenberg', 'Chevaulegers Rosenberg Nr. 6 (6 sqns)', 804, { arm: 'cavalry', uni: 'au-chevauleger' }),
      auBat('bty', '6pdr cavalry battery', 6),
    ]),
  ]),
  F('murray', '2nd Division', 'FML Murray', [
    F('lamezan', 'Brigade Lamezan-Salins', 'GM Lamezan-Salins', [auReg('ehludwig', 'IR Erzherzog Ludwig Nr. 8 (3 bns)', 2845), auReg('wurzburg', 'IR Würzburg Nr. 7 (3 bns)', 2722), auBat('bty', '6pdr brigade battery', 8)]),
    F('weigl', 'Brigade Weigl', 'GM Weigl', [auReg('mariassy', 'IR Mariassy Nr. 37 (2 bns)', 1503), auReg('igyulai', 'IR Ignaz Gyulai Nr. 60 (2 bns)', 1652), auBat('bty', '6pdr brigade battery', 8)]),
  ]),
  F('phhomburg', '3rd Division', 'FML Philipp Hessen-Homburg', [
    F('csollich', 'Brigade Csollich', 'GM Csollich', [auReg('kottulinsky', 'IR Kottulinsky Nr. 41 (3 bns)', 2214), auReg('kaiser', 'IR Kaiser Nr. 1 (2 bns)', 1588), auBat('bty', '6pdr brigade battery', 8)]),
    F('grimmer', 'Brigade Grimmer', 'GM Grimmer', [auReg('kollowrat', 'IR Kollowrat Nr. 36 (2 bns)', 1602), auReg('frohlich', 'IR Fröhlich Nr. 28 (3 bns)', 2790), auBat('bty', '6pdr brigade battery', 8)]),
  ]),
  A('res', 'Reserve artillery (12pdr position battery, two 6pdr foot batteries)', 400, 18, 'au-artillery', { est: E_ART }),
]);

const auIV = F('iv', 'IV Army Abteilung', 'GdK Klenau', [
  F('mohr', 'Light Division', 'FML Mohr', [
    F('paumgarten', 'Brigade Paumgarten', 'GM Paumgarten', [
      auReg('wallach1', '1/1st Wallachian Grenz', 986, 'au-grenz'), auReg('wallachill', '1/,2/Wallachian-Illyrian Grenz', 1628, 'au-grenz'),
      U('hohenzchl', 'Chevaulegers Hohenzollern Nr. 2 (6 sqns)', 690, { arm: 'cavalry', uni: 'au-chevauleger' }),
      U('palatinal', 'Hussars Palatinal Nr. 12 (6 sqns)', 778, { arm: 'cavalry', uni: 'au-hussar' }),
      U('ehferd', 'Hussars Erzherzog Ferdinand Nr. 3 (6 sqns)', 626, { arm: 'cavalry', uni: 'au-hussar' }),
      auBat('bty', 'two 6pdr cavalry batteries', 10, 220),
    ]),
  ]),
  F('hohenlohe', '2nd Division', 'FML Hohenlohe-Bartenstein', [
    F('schaffer', 'Brigade Schäffer', 'GM Schäffer', [auReg('jcolloredo', 'IR Josef Colloredo Nr. 57 (2 bns)', 2014), auReg('zach', 'IR Zach Nr. 15 (3 bns)', 2721), auBat('bty', '6pdr brigade battery', 8)]),
    F('splenyi', 'Brigade Splenyi', 'GM Splenyi', [auReg('wurttemberg', 'IR Württemberg Nr. 40 (3 bns)', 2631), auReg('lindenau', 'IR Lindenau Nr. 29 (3 bns)', 2512), auBat('bty', '6pdr brigade battery', 8)]),
  ]),
  F('mayer', '3rd Division', 'FML Mayer', [
    F('abele', 'Brigade Abele', 'GM Abele', [auReg('aliechtenstein', 'IR Alois Liechtenstein Nr. 12 (3 bns)', 2725), auReg('koburg', 'IR Koburg Nr. 22 (3 bns)', 2681), auBat('bty', '6pdr brigade battery', 8)]),
    F('best', 'Brigade Best', 'GM Best', [auReg('ehkarl', 'IR Erzherzog Karl Nr. 3 (2 bns)', 1805), auReg('kerpen', 'IR Kerpen Nr. 49 (2 bns)', 1566), auBat('bty', '6pdr brigade battery', 8)]),
    F('desfours', 'Brigade Desfours', 'GM Desfours', [
      U('kaisercu', 'Cuirassiers Kaiser Nr. 1 (6 sqns)', 614, { uni: 'au-cuirassier' }),
      U('oreilly', "Chevaulegers O'Reilly Nr. 3 (6 sqns)", 577, { uni: 'au-chevauleger' }),
    ], { arm: 'cavalry' }),
  ]),
  A('res', 'Reserve artillery (3pdr brigade battery, 12pdr foot battery)', 260, 14, 'au-artillery', { est: E_ART }),
]);

const auRes = F('res', 'Reserve Army Abteilung', 'GdK Erbprinz Friedrich Hessen-Homburg', [
  F('weissenwolf', 'Grenadier Division', 'FML Weissenwolf', [
    F('furstenwarther', 'Brigade Fürstenwärther', 'GM Fürstenwärther', [
      auReg('czarnotzky', 'Grenadier Battalion Czarnotzky', 779), auReg('obermeyer', 'Grenadier Battalion Obermeyer', 792),
      auReg('berger', 'Grenadier Battalion Berger', 762), auReg('oklopsia', 'Grenadier Battalion Oklopsia', 736), auBat('bty', '6pdr brigade battery', 8),
    ], { uni: 'au-grenadier' }),
    F('koller', 'Brigade Koller', 'GM Koller', [
      auReg('habinay', 'Grenadier Battalion Habinay', 558), auReg('portner', 'Grenadier Battalion Portner', 752),
      auReg('fischer', 'Grenadier Battalion Fischer', 765), auReg('ruber', 'Grenadier Battalion Rüber', 710), auBat('bty', '6pdr brigade battery', 8),
    ], { uni: 'au-grenadier' }),
  ]),
  F('bianchi', '2nd Division', 'FML Bianchi', [
    F('phhomburg', 'Brigade Philipp Hessen-Homburg', 'GM Philipp Hessen-Homburg', [auReg('hiller', 'IR Hiller Nr. 2 (2 bns)', 1904), auReg('hcolloredo', 'IR Colloredo-Mansfeld Nr. 33 (2 bns)', 1824), auBat('bty', '6pdr brigade battery', 8)]),
    F('haugwitz', 'Brigade Haugwitz', 'GM Haugwitz', [auReg('hhomburg', 'IR Hessen-Homburg Nr. 19 (2 bns)', 1626), auReg('simbschen', 'IR Simbschen Nr. 48 (2 bns)', 1475), auBat('bty', '6pdr brigade battery', 8)]),
    F('quallenberg', 'Brigade Quallenberg', 'GM Quallenberg', [auReg('esterhazy', 'IR Esterházy Nr. 32 (2 bns)', 1596), auReg('davidovich', 'IR Davidovich Nr. 34 (2 bns)', 2078), auBat('bty', '6pdr brigade battery', 8)]),
  ]),
]);

const auCuir = F('cuir', 'Cuirassier Corps', 'FML Nostitz', [
  F('klebelsberg', '1st Cuirassier Division', 'GM Klebelsberg', [
    F('rothkirch', 'Brigade Rothkirch', 'GM Rothkirch', [U('ehfranz', 'Cuirassiers Erzherzog Franz Nr. 2 (4 sqns)', 497), U('kpferd', 'Cuirassiers Kronprinz Ferdinand Nr. 4 (4 sqns)', 443)]),
    F('auersperg', 'Brigade Auersperg', 'GM Auersperg', [U('hohenz', 'Cuirassiers Hohenzollern Nr. 8 (6 sqns)', 626), U('sommariva', 'Cuirassiers Sommariva Nr. 5 (6 sqns)', 752)]),
  ]),
  F('civalart', '2nd Cuirassier Division', 'FML Civalart', [
    F('kuttalek', 'Brigade Kuttalek', 'GM Kuttalek', [U('albert', 'Cuirassiers Herzog Albert Nr. 3 (4 sqns)', 537), U('lothringen', 'Cuirassiers Lothringen Nr. 7 (4 sqns)', 562)]),
  ]),
], { arm: 'cavalry', uni: 'au-cuirassier' });

const auArmyArt = A('art', 'Army Artillery Reserve (3pdr, 6pdr, 12pdr and 18pdr position and cavalry batteries)', 2029, 112, 'au-artillery');

const austriansBohemia = root('au', AUS, 'au', [JIB, MIL, CHA], F('au-bohemia', 'Army of Bohemia: Austrian', 'FM Prince Schwarzenberg', [
  auLight, auI, auII, auIII, auIV, auRes, auCuir, auArmyArt,
]));

const austriansPoland = root('au', AUS, 'au', [JIB, MIL], F('au-poland', 'Army of Poland: Austrian (2nd Light Division)', 'FML Bubna', [
  F('zechmeister', 'Brigade Zechmeister', 'GM Zechmeister', [
    auReg('peterw', '1/Peterwardeiner Grenz', 1229, 'au-grenz'), auReg('j6', 'Jäger Battalion Nr. 6', 848, 'au-grenz'),
    U('liecht', 'Hussars Liechtenstein Nr. 7 (6 sqns)', 825, { arm: 'cavalry', uni: 'au-hussar' }), auBat('bty', '6pdr cavalry battery', 6),
  ]),
  F('weiland', 'Brigade Weiland', 'Oberst Weiland', [
    auReg('rainer', '3/IR Erzherzog Rainer Nr. 11', 857), auReg('wurzlw', '4/IR Würzburg (Landwehr)', 1109),
    U('blankenstein', 'Hussars Blankenstein Nr. 6 (6 sqns)', 710, { arm: 'cavalry', uni: 'au-hussar' }), auBat('bty', '3pdr brigade battery', 6, 100),
  ]),
  F('neipperg', 'Brigade Neipperg', 'GM Neipperg', [
    auReg('j5', 'Jäger Battalion Nr. 5', 846, 'au-grenz'),
    U('kaiserhus', 'Hussars Kaiser Nr. 1 (6 sqns)', 838, { arm: 'cavalry', uni: 'au-hussar' }), auBat('bty', '6pdr cavalry battery', 6),
  ]),
]), 'au-bubna');

// =====================================================================================================
// Russians (side ru)
// =====================================================================================================
const RUS = 'Russia';
const ruBat = (k: string, name: string, guns: number, men: number, o: Opt = {}) => A(k, name, men, guns, 'ru-artillery', o);
const R = (k: string, name: string, men: number, uni?: string) => U(k, name, men, uni ? { uni } : {});
const RJ = (k: string, name: string, men: number) => U(k, name, men, { uni: 'ru-jager' });

const ruBohemia = root('ru', RUS, 'ru', [JIB, MIL, CHA], F('ru-bohemia', 'Army of Bohemia: Russian', 'GdI Barclay de Tolly', [
  F('hq', 'Headquarters Guard and Escort', undefined, [
    U('ingdr', 'Ingermanland Dragoons (3 sqns)', 350, { arm: 'cavalry', uni: 'ru-dragoon', est: E_NONE }),
    U('cossacks', 'Cossack regiments (Kireev, Platov 4, Popov 3, Tabunshchikov, 2nd and 3rd Bug, 1st Ural, 2 Little Russian)', 2950, {
      arm: 'cavalry', uni: 'cossack', est: 'escort total (4,000) less estimated dragoons and militia',
    }),
    U('opolch', 'Vologda, Olonets and Tula Opolchenie', 700, { uni: 'ru-opolchenie', est: E_NONE }),
  ]),
  F('witt', 'Wing Wittgenstein', 'GdK Wittgenstein', [
    F('i', 'I Infantry Corps', 'GL Prince Gorchakov', [
      F('5div', '5th Division', 'GM Mezentsov', shares(4100, E_DIV, [
        ['1bde', 'Brigade (Sevsk, Kaluga Infantry)', 4], ['2bde', 'Brigade Prince of Siberia (Perm, Mogilev Infantry; Grand Duchess Catherine Battalion)', 5],
        ['3bde', 'Brigade (23rd, 24th Jäger)', 4, { uni: 'ru-jager' }],
      ])),
      // Markkleeberg, 16 Oct: regiment level.
      F('14div', '14th Division', 'GM Helfreich', [
        F('1bde', 'Brigade (Tenginsk, Estonia Infantry)', undefined, shares(800, E_BTN, [['tengin', 'Tenginsk Infantry Regiment (2 bns)', 1], ['eston', 'Estonia Infantry Regiment (2 bns)', 1]])),
        F('2bde', 'Brigade Wlastov (25th, 26th Jäger)', 'GM Wlastov', shares(800, E_BTN, [['25j', '25th Jäger Regiment (2 bns)', 1], ['26j', '26th Jäger Regiment (2 bns)', 1]]), { uni: 'ru-jager' }),
      ]),
      ruBat('art', 'Corps artillery (Position Battery Nr. 3, Light Batteries Nr. 6 and 7)', 36, 610, { est: E_ART }),
    ]),
    // Probstheida, 18 Oct: regiment level.
    F('ii', 'II Infantry Corps', 'GL Prince Eugen of Württemberg', [
      F('3div', '3rd Division', 'GM Shakhovskoy', [
        F('1bde', 'Brigade (Murom, Revel Infantry)', undefined, shares(866, E_DIV, [['murom', 'Murom Infantry Regiment', 1], ['revel', 'Revel Infantry Regiment', 1]])),
        F('2bde', 'Brigade (Chernigov, Selenginsk Infantry)', undefined, shares(867, E_DIV, [['chernigov', 'Chernigov Infantry Regiment', 1], ['seleng', 'Selenginsk Infantry Regiment', 1]])),
        F('3bde', 'Brigade (20th, 21st Jäger)', undefined, shares(867, E_DIV, [['20j', '20th Jäger Regiment', 1], ['21j', '21st Jäger Regiment', 1]]), { uni: 'ru-jager' }),
      ]),
      F('4div', '4th Division', 'GM Pyshnitsky', [
        F('reibnitz', 'Brigade Reibnitz', 'Col. Reibnitz', shares(1300, E_DIV, [
          ['kremen', 'Kremenchug Infantry Regiment', 1], ['minsk', 'Minsk Infantry Regiment', 1], ['4j', '4th Jäger Regiment', 1, { uni: 'ru-jager' }],
        ])),
        F('feodorov', 'Brigade Feodorov', 'Col. Feodorov', shares(1300, E_DIV, [
          ['tobolsk', 'Tobolsk Infantry Regiment', 1], ['volhyn', 'Volhynia Infantry Regiment', 1], ['34j', '34th Jäger Regiment', 1, { uni: 'ru-jager' }],
        ])),
      ]),
      ruBat('art', 'Corps artillery (Position Batteries Nr. 5 and 13, Light Battery Nr. 27, two horse batteries)', 60, 1100, { est: E_ART }),
    ]),
    F('pahlen', 'Cavalry Corps', 'GL Count Pahlen III', [
      F('rudinger', 'Brigade Rüdinger', 'GM Rüdinger', shares(1418, E_SQN, [['grodno', 'Grodno Hussars (6 sqns)', 6], ['sumy', 'Sumy Hussars (6 sqns)', 6]]), { uni: 'ru-hussar' }),
      F('lissanevich', 'Brigade Lissanevich', 'GM Lissanevich', shares(1182, E_SQN, [
        ['chuguev', 'Chuguev Uhlans (6 sqns)', 6, { uni: 'ru-uhlan' }], ['lubny', 'Lubny Hussars (4 sqns)', 4, { uni: 'ru-hussar' }],
      ])),
      F('ilovaisky', 'Cossack Brigade', 'GM Ilovaisky XII', [
        U('grekov8', 'Grekov 8th Don Cossacks', 350, { est: E_NONE }), U('ilov12', 'Ilovaisky 12th Don Cossacks', 457),
        U('rodionov2', 'Rodionov 2nd Don Cossacks', 396), U('eupatoria', 'Eupatoria Tatar Regiment', 300, { est: E_NONE }),
      ], { uni: 'cossack' }),
    ], { arm: 'cavalry' }),
  ]),
  F('platov', 'Cossack Corps', 'Gen. Count Platov', [
    F('bergmann', 'Brigade Bergmann', 'Lt Col. Bergmann', [
      U('kostin', 'Chernuzubov 5th (Kostin) Cossacks', 308), U('blacksea', '1st Black Sea Cossacks', 400, { est: 'corps total less listed regiments, split' }),
      U('slyusarev', 'Slyusarev Cossacks', 260), U('shaltanovka', 'Shaltanovka Don Cossacks', 410, { est: 'corps total less listed regiments, split' }),
    ]),
    F('ataman', 'Brigade (Ataman Regiment)', undefined, [
      U('ataman', 'Ataman Don Cossacks', 796), U('ilov10', 'Ilovaisky 10th Don Cossacks', 443), U('rebrejev2', 'Rebrikov 2nd Cossacks', 382),
      U('grekov21', 'Grekov 21st Don Cossacks', 286), U('grekov1', 'Grekov 1st Don Cossacks', 179),
    ]),
  ], { arm: 'cavalry', uni: 'cossack' }),
  F('res', 'Reserve', 'Grand Duke Constantine', [
    F('iii', 'III (Grenadier) Corps', 'GL Raevsky', [
      F('1gren', '1st Grenadier Division', 'GM Pisarev', shares(4766, E_DIV, [
        ['kniaznin', 'Brigade Kniazhnin (Ekaterinoslav, Arakcheyev Grenadiers)', 4], ['sulima', 'Brigade Sulima (St Petersburg, Tauride Grenadiers)', 3],
        ['yemelianov', 'Brigade Yemelianov (Pernau, Kexholm Grenadiers)', 4],
      ])),
      F('2gren', '2nd Grenadier Division', 'GM Choglokov', shares(4334, E_DIV, [
        ['levin', 'Brigade Levin (Kiev, Moscow Grenadiers)', 4], ['damas', 'Brigade Damas (Astrakhan, Fanagoria Grenadiers)', 2],
        ['hesse', 'Brigade Hesse (Siberia, Little Russia Grenadiers)', 4],
      ])),
      ruBat('art', 'Corps artillery (Position Batteries Nr. 30 and 33, Light Battery Nr. 14)', 36, 610, { est: E_ART }),
    ]),
    F('v', 'V (Guard) Corps', 'GL Yermolov', [
      F('1gd', '1st Guard Division', 'GM Baron Rosen', shares(4483, E_DIV, [
        ['potemkin', 'Brigade Potemkin (Preobrazhensky, Semenovsky)', 6], ['bistrom', 'Brigade Bistrom (Izmailovsky, Guard Jäger)', 4],
      ])),
      F('2gd', '2nd Guard Division', 'GM Udom I', shares(3587, E_DIV, [
        ['kryzhanovski', 'Brigade Kryzhanovsky (Lithuania Guard, Guard Grenadiers)', 4], ['sheltukhin', 'Brigade Sheltukhin (Finland Guard, Pavlov Guard Grenadiers)', 4],
      ])),
      ruBat('art', 'Guard artillery (1st Guard Position, 1st and 2nd Guard Light Batteries)', 36, 650, { est: E_ART }),
    ], { uni: 'ru-guard' }),
    F('gdcav', 'Cuirassier and Guard Cavalry Corps', 'GL Prince Golitsyn V', [
      F('1cuir', '1st Cuirassier Division', 'GL Depreradovich', shares(1790, E_SQN, [
        ['arseniev', 'Guard Brigade Arseniev (Chevalier Guard, Horse Guard)', 12], ['2bde', 'Brigade (Emperor’s and Empress’s Cuirassiers)', 8],
      ])),
      F('2cuir', '2nd Cuirassier Division', 'GL Kretov', shares(1521, E_SQN, [
        ['karatiev', 'Brigade Karatiev (Astrakhan, Ekaterinoslav Cuirassiers)', 8], ['leontiev', 'Brigade Leontiev (Glukhov, Pskov Cuirassiers)', 9],
      ])),
      F('3cuir', '3rd Cuirassier Division', 'GL Duka', shares(1432, E_SQN, [
        ['gudovich', 'Brigade Gudovich (Military Order, Little Russia Cuirassiers)', 8], ['levashov', 'Brigade Levashov (Novgorod, Starodub Cuirassiers)', 8],
      ])),
      F('gdlt', 'Guard Light Cavalry Division', 'GL Shevich', [
        U('chalikov', 'Brigade Chalikov (Guard Dragoons, Guard Uhlans)', 1074, { uni: 'ru-uhlan', est: E_SQN }),
        U('hussars', 'Brigade (Guard Hussars, Guard Cossacks, Black Sea Cossack Squadron)', 983, { uni: 'ru-hussar', est: E_SQN }),
      ]),
      ruBat('art', 'Horse artillery (1st and 2nd Guard Horse Batteries, one line horse battery)', 36, 660, { est: E_ART }),
    ], { arm: 'cavalry', uni: 'ru-cuirassier' }),
  ]),
  ruBat('resart', 'Reserve Artillery (6 position, 5 horse batteries; Guard Marine Equipage guns)', 134, 2500, { cmd: 'GL Sukhozanet', est: E_ART }),
]));

// Army of Silesia, Russian corps. Schönefeld (18 Oct): Langeron at regiment level, 18 October return.
const langeron = F('langeron', 'Corps Langeron', 'GdI Count Langeron', [
  F('advgd', 'Advanced Guard', 'GL Rudzevich', [
    F('inf', 'Advanced Guard Infantry', 'GL Rudzevich', [
      RJ('7j', '7th Jäger Regiment', 489), RJ('12j', '12th Jäger Regiment', 505), RJ('22j', '22nd Jäger Regiment', 481),
      RJ('30j', '30th Jäger Regiment', 472), RJ('48j', '48th Jäger Regiment', 913),
      R('schluss', 'Schlüsselburg Infantry Regiment', 645), R('olonets', 'Olonets Infantry Regiment', 459),
    ]),
    F('emanuel', 'Brigade Emanuel', 'GM Emanuel', [R('kharkov', 'Kharkov Dragoons', 484), R('kiev', 'Kiev Dragoons', 474)], { arm: 'cavalry', uni: 'ru-dragoon' }),
  ]),
  F('x', 'X Infantry Corps', 'GL Kaptsevich', [
    F('8div', '8th Division', 'GM Urusov', [
      F('1bde', 'Brigade (Arkhangelsk, Old Ingermanland Infantry)', undefined, [R('arkh', 'Arkhangelsk Infantry Regiment', 550), R('oldingerm', 'Old Ingermanland Infantry Regiment', 723)]),
      F('2bde', 'Brigade (37th Jäger)', undefined, [RJ('37j', '37th Jäger Regiment', 514)]),
    ]),
    F('22div', '22nd Division', 'GM Turchaninov', [
      F('1bde', 'Brigade (Vyatka, Staroskol Infantry)', undefined, [R('vyatka', 'Vyatka Infantry Regiment', 850), R('staroskol', 'Staroskol Infantry Regiment', 751)]),
      F('2bde', 'Brigade (29th, 45th Jäger)', undefined, [RJ('29j', '29th Jäger Regiment', 558), RJ('45j', '45th Jäger Regiment', 418)]),
    ]),
    ruBat('art', 'Corps artillery (Position Battery Nr. 34, Light Batteries Nr. 3 and 19)', 36, 606),
  ]),
  F('viii', 'VIII Infantry Corps', 'GL Count Saint-Priest', [
    F('11div', '11th Division', 'GL Prince Gurialov', [
      F('1bde', 'Brigade (Yelets, Polotsk Infantry)', undefined, [R('yelets', 'Yelets Infantry Regiment', 526), R('polotsk', 'Polotsk Infantry Regiment', 571)]),
      F('2bde', 'Brigade (Ekaterinburg, Rylsk Infantry)', undefined, [R('ekat', 'Ekaterinburg Infantry Regiment', 936), R('rylsk', 'Rylsk Infantry Regiment', 564)]),
      F('3bde', 'Brigade (1st, 33rd Jäger)', undefined, [RJ('1j', '1st Jäger Regiment', 478), RJ('33j', '33rd Jäger Regiment', 527)]),
    ]),
    F('17div', '17th Division', 'GM Pillar', [
      F('1bde', 'Brigade (Ryazan, Belozersk Infantry)', undefined, [R('ryazan', 'Ryazan Infantry Regiment', 670), R('belozersk', 'Belozersk Infantry Regiment', 705)]),
      F('2bde', 'Brigade (Brest, Wilmanstrand Infantry)', undefined, [R('brest', 'Brest Infantry Regiment', 746), R('wilman', 'Wilmanstrand Infantry Regiment', 566)]),
    ]),
  ]),
  F('ix', 'IX Infantry Corps', 'GL Olsufiev', [
    F('9div', '9th Division', 'GM Udom II', [
      F('1bde', 'Brigade (Nasheburg, Yakutsk Infantry)', undefined, [R('nasheburg', 'Nasheburg Infantry Regiment', 638), R('yakutsk', 'Yakutsk Infantry Regiment', 518)]),
      F('2bde', 'Brigade (Ryazhsk, Apsheron Infantry)', undefined, [R('ryazhsk', 'Ryazhsk Infantry Regiment', 535), R('apsheron', 'Apsheron Infantry Regiment', 714)]),
      F('3bde', 'Brigade (10th, 38th Jäger)', undefined, [RJ('10j', '10th Jäger Regiment', 463), RJ('38j', '38th Jäger Regiment', 454)]),
    ]),
    F('15div', '15th Division', 'GM Kornilov', [
      F('1bde', 'Brigade (Vitebsk, Kozlov Infantry)', undefined, [R('vitebsk', 'Vitebsk Infantry Regiment', 388), R('kozlov', 'Kozlov Infantry Regiment', 514)]),
      F('2bde', 'Brigade (Kurin, Kolyvan Infantry)', undefined, [R('kurin', 'Kurin Infantry Regiment', 478), R('kolyvan', 'Kolyvan Infantry Regiment', 526)]),
    ]),
    ruBat('art', 'Corps artillery (Position Battery Nr. 18, Light Battery Nr. 32)', 24, 432),
  ]),
  F('cav', 'Cavalry Corps', 'GL Korff', [
    F('dragoons', 'Dragoon brigade', undefined, [
      R('kargopol', 'Kargopol Dragoons', 393), R('mitau', 'Mitau Dragoons', 458), R('kinburn', 'Kinburn Dragoons', 253), R('newrussia', 'New Russia Dragoons', 377),
    ]),
    F('chasseurs', 'Chasseur à cheval brigade', undefined, [
      R('dorpat', 'Dorpat Mounted Jäger', 266), R('lithuania', 'Lithuania Mounted Jäger', 197), R('sevsk', 'Seversk Mounted Jäger', 234), R('arzamas', 'Arzamas Mounted Jäger', 149),
    ]),
    F('cossacks', 'Light troops (Cossacks)', undefined, [
      R('1ukr', '1st Ukrainian Cossacks', 473), R('3ukr', '3rd Ukrainian Cossacks', 610), R('kut8', 'Kuteinikov 8th Cossacks', 297),
      R('seliv2', 'Selivanov 2nd Don Cossacks', 231), R('grekov21', 'Grekov 21st Don Cossacks', 317), R('gzov2', 'Gzov 2nd Don Cossacks', 194),
      R('stavropol', 'Stavropol Kalmyk Regiment', 298),
    ], { uni: 'cossack' }),
  ], { arm: 'cavalry', uni: 'ru-dragoon' }),
  ruBat('art', 'Army artillery (Position Batteries Nr. 2, 15, 32, 39; Light Nr. 29, 33; Horse Nr. 8; Don Cossack Nr. 2)', 86, 1517),
], { refs: [JJY, JIB, MIL] });

const sacken = F('sacken', 'XI Infantry Corps (Sacken)', 'GL Osten-Sacken', [
  F('10div', '10th Division', 'GM Lieven', [
    F('1bde', 'Brigade (Yaroslavl Infantry)', undefined, [R('yaroslavl', 'Yaroslavl Infantry Regiment', 745)]),
    F('sass', 'Brigade Sass', 'Col. Sass', [R('crimea', 'Crimea Infantry Regiment', 463), R('belozersk', 'Belozersk Infantry Regiment', 848)]),
    F('achlestyshev', 'Brigade Achlestyshev', 'Col. Achlestyshev', [RJ('8j', '8th Jäger Regiment', 620), RJ('39j', '39th Jäger Regiment', 583)]),
  ]),
  F('27div', '27th Division', 'GM Neverovsky', [
    F('stawicki', 'Brigade Stavitsky', 'Col. Stavitsky', [R('vilna', 'Vilna Infantry Regiment', 576), R('simbirsk', 'Simbirsk Infantry Regiment', 516)]),
    F('alexeev', 'Brigade Alexeev (Odessa Infantry; Tarnopol detached to Halle)', 'Col. Alexeev', [R('odessa', 'Odessa Infantry Regiment', 503)]),
    F('kollogribov', 'Brigade Kollogribov', 'Col. Kollogribov', [RJ('49j', '49th Jäger Regiment', 623), RJ('50j', '50th Jäger Regiment', 445)]),
  ]),
  F('16div', '16th Division', 'GM Repninsky', [
    F('rachmanov', 'Brigade Rakhmanov', 'Col. Rakhmanov', [R('okhotsk', 'Okhotsk Infantry Regiment', 372), R('kamchatka', 'Kamchatka Infantry Regiment', 415)]),
  ]),
  ruBat('art', 'Corps artillery (Position Nr. 10, 13; Light Nr. 24, 35; Horse Nr. 18)', 60, 985),
  F('cav', 'Corps Cavalry', 'GL Vasilchikov', [
    F('ushakov', 'Brigade Ushakov', 'GM Ushakov', [R('smolensk', 'Smolensk Dragoons', 233), R('courland', 'Courland Dragoons', 268)], { uni: 'ru-dragoon' }),
    F('yurkovsky', 'Brigade Yurkovsky', 'GM Yurkovsky', [R('whiterussia', 'White Russia Hussars', 565), R('akhtyrka', 'Akhtyrka Hussars', 786)], { uni: 'ru-hussar' }),
    F('vasilchikov', 'Brigade Vasilchikov', 'Col. Vasilchikov', [R('mariupol', 'Mariupol Hussars', 638), R('alexandria', 'Alexandria Hussars', 648)], { uni: 'ru-hussar' }),
    F('karpov', 'Cossacks', 'GM Karpov II', [
      R('karpov2', 'Karpov 2nd Cossacks', 226), R('lukovkin', 'Lukovkin Cossacks', 233), R('kut4', 'Kuteinikov 4th Cossacks', 264),
      R('grekov', 'Grekov Cossacks', 284), R('semenchikov4', 'Semenchikov 4th Cossacks', 292), R('ilov9', 'Ilovaisky 9th Cossacks', 264),
      R('2bashkir', '2nd Bashkir Regiment', 295), R('2kalmyk', '2nd Kalmyk Regiment', 179), R('bode', 'Baron Bode St Petersburg Volunteers', 193),
      R('4ukr', '4th Ukrainian Cossacks', 219),
    ], { uni: 'cossack' }),
  ], { arm: 'cavalry' }),
], { refs: [JIB, MIL] });

const ruSilesia = root('ru', RUS, 'ru', [JIB, MIL, CHA], F('ru-silesia', 'Army of Silesia: Russian', 'GdK Blücher', [langeron, sacken]));

const ruNorth = root('ru', RUS, 'ru', [JIB, MIL], F('ru-north', 'Army of the North: Russian', 'Crown Prince Charles John of Sweden', [
  F('wintz', 'Corps Wintzingerode', 'GL Baron Wintzingerode', [
    F('advgd', 'Advanced Guard', 'GL Count Vorontsov', [
      F('kniper', 'Brigade Kniper', 'GM Kniper', [RJ('2j', '2nd Jäger Regiment', 487), RJ('13j', '13th Jäger Regiment', 751), RJ('14j', '14th Jäger Regiment', 1026)]),
      F('benckendorff', 'Cavalry Brigade Benckendorff', 'GM Benckendorff', [
        R('volhynia', 'Volhynia Uhlans', 495, 'ru-uhlan'), R('pavlograd', 'Pavlograd Hussars', 1002, 'ru-hussar'), R('dyachkin', 'Dyachkin Cossacks', 417, 'cossack'),
        ruBat('hb11', 'Horse Battery Nr. 11', 12, 220, { est: E_ART }),
      ], { arm: 'cavalry' }),
      F('cossacks', 'Cossack Brigades (Melnikov IV, Stael, Brändel)', undefined, [
        R('meln4', 'Melnikov 4th Cossacks', 368), R('meln5', 'Melnikov 5th Cossacks', 297), R('andr2', 'Andrianov 2nd Cossacks', 382),
        R('1bashkir', '1st Bashkir Regiment', 343), R('1bug', '1st Bug Cossacks', 455), R('3ural', '3rd Ural Cossacks', 275),
      ], { arm: 'cavalry', uni: 'cossack' }),
    ]),
    F('21div', '21st Division', 'GM Laptev', [
      F('rosen', 'Brigade Rosen', 'Col. Rosen', [R('petrovsk', 'Petrovsk Infantry Regiment', 812), R('podolsk', 'Podolsk Infantry Regiment', 693), R('lithuania', 'Lithuania Infantry Regiment', 728)]),
      F('rudinger', 'Brigade Rüdinger', 'Col. Rüdinger', [R('neva', 'Neva Infantry Regiment', 681), RJ('44j', '44th Jäger Regiment', 1135)]),
      ruBat('art', 'Light Battery Nr. 42, Position Battery Nr. 31', 24, 430, { est: E_ART }),
    ]),
    F('24div', '24th Division', 'GM Vuich', [
      F('zwarikin', 'Brigade Tsvilenev', 'Col. Tsvilenev', [R('shirvan', 'Shirvan Infantry Regiment', 940), R('ufa', 'Ufa Infantry Regiment', 860)]),
      F('maznev', 'Brigade Maznev', 'Col. Maznev', [R('butyrki', 'Butyrki Infantry Regiment', 841), RJ('19j', '19th Jäger Regiment', 886)]),
      F('bulinski', 'Brigade Bulinsky', 'Col. Bulinsky', [R('tomsk', 'Tomsk Infantry Regiment', 461), RJ('40j', '40th Jäger Regiment', 367)]),
      ruBat('art', 'Light Battery Nr. 46', 12, 180, { est: E_ART }),
    ]),
    F('harpe', 'Temporary Division', 'GM Harpe', [
      F('line', 'Brigade (Tula, Navaginsk Infantry)', undefined, [R('tula', 'Tula Infantry Regiment', 1230), R('navaginsk', 'Navaginsk Infantry Regiment', 1227)]),
      F('gren', 'Converged grenadiers (9th, 15th, 18th Divisions)', undefined, [
        R('9gren', 'Converged Grenadiers, 9th Division', 639), R('15gren', 'Converged Grenadiers, 15th Division', 692), R('18gren', 'Converged Grenadiers, 18th Division', 718),
      ]),
      ruBat('art', 'Position Batteries Nr. 21 (2 guns) and 26, Horse Battery Nr. 13', 24, 470, { est: E_ART }),
    ]),
    F('manteuffel', 'Cavalry Brigade Manteuffel', 'GM Manteuffel', [
      R('stpdr', 'St Petersburg Dragoons', 459, 'ru-dragoon'), R('elisav', 'Elisavetgrad Hussars', 900, 'ru-hussar'),
      R('yakhontov', 'Yakhontov Opolchenie Cavalry', 217, 'ru-opolchenie'), ruBat('hb4', 'Horse Battery Nr. 4', 8, 150, { est: E_ART }),
    ], { arm: 'cavalry' }),
    F('mpahlen', 'Cavalry Brigade M. Pahlen', 'GM Paul Pahlen', [
      R('riga', 'Riga Dragoons', 382, 'ru-dragoon'), R('finland', 'Finland Dragoons', 353, 'ru-dragoon'), R('izyum', 'Izyum Hussars', 547, 'ru-hussar'),
      ruBat('hb', 'Horse Batteries Nr. 1 and 5 (detachments)', 6, 110, { est: E_ART }),
    ], { arm: 'cavalry' }),
    F('zagryazhsky', 'Cavalry Brigade Zagryazhsky', 'GM Zagryazhsky', [R('nezhin', 'Nezhin Mounted Jäger', 221, 'ru-dragoon'), R('polishuhl', 'Polish Uhlans', 704, 'ru-uhlan')], { arm: 'cavalry' }),
    F('ilov4', 'Cossack Brigade', 'GM Ilovaisky IV', [
      R('ilov4', 'Ilovaisky 4th Cossacks', 455), R('grekov9', 'Grekov 9th Cossacks', 449), R('baraban2', 'Barabanshchikov 2nd Cossacks', 390), R('lochilin', 'Lochilin Cossacks', 454),
    ], { arm: 'cavalry', uni: 'cossack' }),
  ]),
  F('attbulow', 'Russian troops attached to Bülow', undefined, [
    ruBat('pb', 'Position Batteries Nr. 7 and 21', 22, 420, { est: E_ART }),
    U('cossacks', 'Ilovaisky 5th and Bykhalov 1st Cossacks', 840, { arm: 'cavalry', uni: 'cossack', est: 'Bykhalov 1st strength not in the return (Ilovaisky 5th: 440)' }),
  ]),
  F('attswe', 'Cossacks attached to the Swedish army', undefined, [
    U('kut6', 'Kuteinikov 6th Cossacks', 300, { est: E_NONE }), U('rebr', 'Rebrikov Don Cossacks', 362),
  ], { arm: 'cavalry', uni: 'cossack' }),
]));

const ruPoland = root('ru', RUS, 'ru', [JIB, MIL], F('ru-poland', 'Army of Poland: Russian', 'GdK Bennigsen', [
  F('stroganov', 'Advanced Guard Division', 'GL Count Stroganov', [
    F('glebov', 'Brigade Glebov', 'GM Glebov', [RJ('6j', '6th Jäger Regiment', 1724), RJ('41j', '41st Jäger Regiment', 1213), ruBat('art', 'Light Battery Nr. 26, Horse Battery Nr. 10 (detachment)', 14, 296)]),
    F('cav', 'Cavalry brigade', undefined, [R('1hus', '1st Combined Hussars', 857, 'ru-hussar'), R('1uhl', '1st Combined Uhlans', 716, 'ru-uhlan')], { arm: 'cavalry' }),
    F('cossacks', 'Cossacks', undefined, [
      R('platov5', 'Platov 5th Don Cossacks', 535), R('andr3', 'Andrianov 3rd Don Cossacks', 515), R('vlasov3', 'Vlasov 3rd Don Cossacks', 400),
      R('4ural', '4th Ural Cossacks', 241), R('bashkirs', 'Two Bashkir regiments', 681),
    ], { arm: 'cavalry', uni: 'cossack' }),
    F('tenishev', 'Brigade Tenishev', 'GM Tenishev', [R('simbirsk', 'Simbirsk Foot Cossacks', 513), R('penza', 'Penza Foot Cossacks', 459)], { uni: 'ru-opolchenie' }),
  ]),
  F('dokhturov', 'Main Body', 'GdI Dokhturov', [
    F('12div', '12th Division', 'GM Khovansky', [
      F('sanders', 'Brigade Sanders', 'GM Sanders', [R('smolensk', 'Smolensk Infantry Regiment', 1441), R('narva', 'Narva Infantry Regiment', 1483)]),
      F('sheltukhin', 'Brigade Sheltukhin', 'GM Sheltukhin', [R('alexopol', 'Alexopol Infantry Regiment', 1438), R('newingerm', 'New Ingermanland Infantry Regiment', 1430)]),
      ruBat('art', 'Position Battery Nr. 45, Light Battery Nr. 1', 24, 418),
    ]),
    F('26div', '26th Division', 'GM Paskevich', [
      F('savoini', 'Brigade Savoini', 'GM Savoini', [R('ladoga', 'Ladoga Infantry Regiment', 1402), R('poltava', 'Poltava Infantry Regiment', 1592)]),
      F('zhemchuzhnikov', 'Brigade Zhemchuzhnikov', 'Col. Zhemchuzhnikov', [R('nizhny', 'Nizhny Novgorod Infantry Regiment', 1512), R('orel', 'Orel Infantry Regiment', 1322)]),
      F('jager', 'Jäger brigade', undefined, [RJ('5j', '5th Jäger Regiment', 1506), RJ('42j', '42nd Jäger Regiment', 1261)]),
      ruBat('art', 'Position Battery Nr. 26, Light Battery Nr. 47', 24, 424),
    ]),
    F('13div', '13th Division', 'GM Lindfors', [
      F('rossi', 'Brigade Rossi', 'GM Rossi', [R('velluki', 'Velikie Luki Infantry Regiment', 2204), R('galich', 'Galich Infantry Regiment', 1013)]),
      F('ivanov', 'Brigade Ivanov', 'GM Ivanov', [R('saratov', 'Saratov Infantry Regiment', 2082), R('penza', 'Penza Infantry Regiment', 1412)]),
    ]),
  ]),
  F('chaplits', 'Cavalry Division', 'GL Chaplits', [
    F('1bde', 'Brigade (dragoons and mounted Jäger)', undefined, [
      R('combdr', 'Combined Dragoons', 773, 'ru-dragoon'), R('1ch', '1st Converged Mounted Jäger', 538, 'ru-dragoon'), R('2ch', '2nd Converged Mounted Jäger', 625, 'ru-dragoon'),
    ]),
    F('kreutz', 'Brigade Kreutz', 'GM Kreutz', [
      R('2uhl', '2nd Converged Uhlans', 567), R('taganrog', 'Taganrog Uhlans', 646), R('siberia', 'Siberia Uhlans', 194), R('zhitomir', 'Zhitomir Uhlans', 189),
    ], { uni: 'ru-uhlan' }),
    ruBat('hb2', 'Horse Battery Nr. 2', 12, 309),
    U('knorring', 'Brigade Knorring (Tatar Uhlans, Rodionov Cossacks, 4th Poltava Foot Cossacks, 14th Bashkirs)', 800, { cmd: 'GM Knorring', uni: 'cossack' }),
  ], { arm: 'cavalry', uni: 'ru-uhlan' }),
  ruBat('polart', 'Reserve Artillery (Position Nr. 22; Light Nr. 18, 48, 53; Horse Nr. 9)', 60, 1096, { cmd: 'Col. Kolotinsky' }),
]));

// =====================================================================================================
// Prussians (side pr)
// =====================================================================================================
const PRU = 'Prussia';
const prBat = (k: string, name: string, guns: number, men: number, o: Opt = {}) => A(k, name, men, guns, 'pr-artillery', o);
const P = (k: string, name: string, men: number, o: Opt = {}) => U(k, name, men, o);
const PL = (k: string, name: string, men: number) => U(k, name, men, { uni: 'pr-landwehr' });
const PC = (k: string, name: string, men: number, o: Opt = {}) => U(k, name, men, { arm: 'cavalry', uni: 'pr-cav', ...o });

/** A Kleist brigade: documented brigade total; battery and cavalry estimated; infantry split by battalion count. */
function kleistBde(k: string, name: string, cmd: string, total: number, bty: Spec, cav: Spec[], inf: [string, string, number, Opt?][]): Spec {
  const rest = total - (bty.men ?? 0) - cav.reduce((a, c) => a + (c.men ?? 0), 0);
  return F(k, name, cmd, [...shares(rest, 'brigade total less battery and cavalry, split by battalion count', inf), ...cav, bty]);
}

const kleist = F('ii', 'II Prussian Corps', 'GL von Kleist', [
  kleistBde('9bde', '9th Brigade', 'GM von Klüx', 5833, prBat('fb', '6pdr Horse Battery Nr. 10', 8, 130, { est: E_ART }),
    [PC('lwcav', '1st Silesian Landwehr Cavalry (1 sqn)', 120, { est: E_NONE })], [
      ['1wpr', '1st West Prussian Infantry Regiment (3 bns)', 3], ['6res', '6th Reserve Infantry Regiment (3 bns)', 3],
      ['schutzen', 'Silesian Schützen (2 coys)', 0.5], ['7lw', '7th Silesian Landwehr (2 bns)', 2, { uni: 'pr-landwehr' }],
    ]),
  kleistBde('10bde', '10th Brigade', 'GM von Pirch I', 4551, prBat('fb', '6pdr Foot Battery Nr. 8', 8, 150, { est: E_ART }),
    [PC('lwcav', 'Silesian Landwehr Cavalry (2 sqns)', 200, { est: E_NONE })], [
      ['2wpr', '2nd West Prussian Infantry Regiment (3 bns)', 3], ['7res', '7th Reserve Infantry Regiment (2 bns)', 2],
      ['9lw', '9th Silesian Landwehr (2 combined bns)', 2, { uni: 'pr-landwehr' }],
    ]),
  kleistBde('11bde', '11th Brigade', 'GM von Zieten', 5363, prBat('fb', '6pdr Foot Battery Nr. 11', 8, 150, { est: E_ART }),
    [PC('neumark', 'Neumark Dragoons (4 sqns)', 450, { est: E_NONE }), PC('lwcav', '1st Silesian Landwehr Cavalry (1 sqn)', 120, { est: E_NONE })], [
      ['1sil', '1st Silesian Infantry Regiment (3 bns)', 3], ['10res', '10th Reserve Infantry Regiment (2 bns)', 2],
      ['schutzen', 'Silesian Schützen (2 coys)', 0.5], ['8lw', '8th Silesian Landwehr (2 combined bns)', 2, { uni: 'pr-landwehr' }],
    ]),
  kleistBde('12bde', '12th Brigade', 'GM Prince August of Prussia', 5419, prBat('fb', '6pdr Foot Battery Nr. 13 (Held)', 8, 150, { est: E_ART }),
    [PC('uhlans', 'Silesian Uhlans (4 sqns)', 450, { est: E_NONE }), PC('lwcav', '1st Silesian Landwehr Cavalry (1 sqn)', 120, { est: E_NONE })], [
      ['2sil', '2nd Silesian Infantry Regiment (3 bns)', 3], ['11res', '11th Reserve Infantry Regiment (3 bns)', 3],
      ['10lw', '10th Silesian Landwehr (2 bns)', 2, { uni: 'pr-landwehr' }],
    ]),
  F('rescav', 'Reserve Cavalry', 'GM von Röder', [
    F('wrangel', 'Brigade Wrangel', 'Oberst von Wrangel', shares(1650, 'reserve cavalry total (2,350) split by squadron count', [
      ['epcu', 'East Prussian Cuirassiers', 4], ['silcu', 'Silesian Cuirassiers', 4], ['brcu', 'Brandenburg Cuirassiers', 4],
    ])),
    F('mutius', 'Brigade Mutius', 'Oberst von Mutius', shares(700, 'reserve cavalry total (2,350) split by squadron count', [
      ['7lwcav', '7th Silesian Landwehr Cavalry', 2], ['8lwcav', '8th Silesian Landwehr Cavalry', 2],
    ])),
    prBat('hb', 'Horse Batteries Nr. 7 and 8', 16, 260, { est: E_ART }),
  ], { arm: 'cavalry', uni: 'pr-cav' }),
  prBat('resart', 'Reserve Artillery (12pdr Nr. 3, 6; 6pdr Nr. 7, 14, 21; Howitzer Nr. 1; Horse Nr. 9)', 56, 735, { cmd: 'Oberst von Braun' }),
], { refs: [JIB, MIL] });

const prGuard = F('guard', 'Prussian Guard', 'Oberstleutnant von Alvensleben', [
  F('inf', 'Guard Infantry Brigade', 'Oberstleutnant von Alvensleben', [
    P('1-1gzf', '1/1st Garde zu Fuss', 727), P('2-1gzf', '2/1st Garde zu Fuss', 685), P('f-1gzf', 'Fus/1st Garde zu Fuss', 728), P('j-1gzf', 'Jäger detachment, 1st Garde zu Fuss', 398),
    P('1-2gzf', '1/2nd Garde zu Fuss', 690), P('2-2gzf', '2/2nd Garde zu Fuss', 652), P('f-2gzf', 'Fus/2nd Garde zu Fuss', 707), P('j-2gzf', 'Jäger detachment, 2nd Garde zu Fuss', 281),
    P('gdjager', 'Garde-Jäger Battalion', 425), prBat('fb4', 'Guard 6pdr Foot Battery Nr. 4', 8, 162),
  ]),
  F('cav', 'Guard Cavalry Brigade', 'Oberstleutnant de La Roche-Aymon', [
    PC('gdc', 'Garde du Corps (with Jäger)', 598), PC('gdltcav', 'Guard Light Cavalry Regiment (with Jäger)', 784), prBat('hb4', 'Guard Horse Battery Nr. 4', 8, 121),
  ], { arm: 'cavalry' }),
], { refs: [JIB, MIL] });

const prBohemia = root('pr', PRU, 'pr', [JIB, MIL, CHA], F('pr-bohemia', 'Army of Bohemia: Prussian', 'GL von Kleist', [kleist, prGuard]));

// Yorck's I Corps — battalion level (Möckern, 16 Oct).
const yorck = F('i', 'I Prussian Corps', 'GL von Yorck', [
  F('advgd', 'Advanced Guard', 'Oberst von Katzeler', [
    P('leibgren', 'Leib-Grenadier Battalion', 682), P('wprgren', 'West Prussian Grenadier Battalion', 582),
    P('epjager', 'East Prussian Jäger Battalion (2 coys)', 288), P('gdjager', '4/Guard Jäger Battalion (1 coy)', 70),
    P('f-2epr', 'Fus/2nd East Prussian Infantry', 377), P('1-brand', '1/Brandenburg Infantry', 530), P('2-12res', '2/12th Reserve Infantry', 530),
    PL('3-13lw', '3/13th Silesian Landwehr', 403), PL('2-14lw', '2/14th Silesian Landwehr', 299), PL('4-15lw', '4/15th Silesian Landwehr', 408),
    PC('2leibhus', '2nd Leib Hussars (1 sqn and Jäger)', 183), PC('brandhus', 'Brandenburg Hussars (2 sqns and Jäger)', 308),
    PC('branduhl', 'Brandenburg Uhlans', 342), PC('epnatcav', 'East Prussian National Cavalry', 421), PC('5lwcav', '5th Silesian Landwehr Cavalry', 201),
    prBat('fb12', '6pdr Foot Battery Nr. 12', 8, 110), prBat('hb2', 'Horse Battery Nr. 2', 8, 125),
  ]),
  F('1bde', '1st Brigade', 'Oberst von Steinmetz', [
    P('1epgren', '1st East Prussian Grenadier Battalion', 364), P('silgren', 'Silesian Grenadier Battalion', 650),
    PL('5lw', '5th Silesian Landwehr (3 bns)', 960), PL('13lw', '13th Silesian Landwehr (3 bns)', 996),
    PC('2leibhus', '2nd Leib Hussars (3 sqns)', 375), prBat('fb2', '6pdr Foot Battery Nr. 2', 8, 117),
  ]),
  F('2bde', '2nd Brigade', 'GM Prince Karl of Mecklenburg-Strelitz', [
    P('1epr', '1st East Prussian Infantry (3 bns)', 1840), P('2epr', '2nd East Prussian Infantry (combined 1st and 2nd bns)', 614),
    PL('2-6lw', '2/6th Silesian Landwehr', 680), PC('mecklhus', 'Mecklenburg-Strelitz Hussars', 321, { nat: 'Mecklenburg-Strelitz' }),
    prBat('fb1', '6pdr Foot Battery Nr. 1', 8, 107),
  ]),
  F('7bde', '7th Brigade', 'GM von Horn', [
    P('leib', 'Leib Infantry Regiment (3 bns)', 1597), P('thuring', 'Thuringian Battalion', 368, { nat: 'Thuringian states' }),
    PL('4lw', '4th Silesian Landwehr (3 bns)', 925), PL('15lw', '15th Silesian Landwehr (2 bns)', 772),
    PC('3lwcav', '3rd Silesian Landwehr Cavalry (2 sqns)', 94), PC('10lwcav', '10th Silesian Landwehr Cavalry', 132),
    prBat('fb3', '6pdr Foot Battery Nr. 3', 8, 102),
  ]),
  F('8bde', '8th Brigade', 'GM von Hünerbein', [
    P('brand', 'Brandenburg Infantry (2nd and Fusilier bns)', 1433), P('12res', '12th Reserve Infantry (2 bns)', 1004),
    PL('4-14lw', '4/14th Silesian Landwehr', 646), PC('brandhus', 'Brandenburg Hussars (2 sqns)', 190),
    prBat('fb15', '6pdr Foot Battery Nr. 15', 8, 109),
  ]),
  F('rescav', 'Reserve Cavalry', 'GM von Jürgass', [
    PC('1wprdr', '1st West Prussian Dragoons', 294), PC('lithdr', 'Lithuanian Dragoons', 439), PC('1nmlwcav', '1st Neumark Landwehr Cavalry', 219),
    prBat('hb', 'Horse Batteries Nr. 1 and 3', 16, 250),
  ], { arm: 'cavalry', uni: 'pr-cav' }),
  prBat('resart', 'Reserve Artillery (12pdr Nr. 1, 2; 6pdr Nr. 24; 3pdr Nr. 1; Horse Nr. 12)', 40, 683, { cmd: 'Oberstleutnant Schmidt' }),
], { refs: [JIB, MIL] });

const prSilesia = root('pr', PRU, 'pr', [JIB, MIL, CHA], F('pr-silesia', 'Army of Silesia: Prussian', 'GdK Blücher', [yorck]));

const prNorth = root('pr', PRU, 'pr', [JIB, MIL], F('pr-north', 'Army of the North: Prussian', 'Crown Prince Charles John of Sweden', [
  F('iii', 'III Prussian Corps', 'GL von Bülow', [
    U('3bde', '3rd Brigade (2nd East Prussian Grenadiers, 3rd East Prussian, 4th Reserve, 4th East Prussian Landwehr, 1st Leib Hussars, Foot Battery Nr. 5)', 7168, {
      cmd: 'GM Prince Ludwig of Hessen-Homburg', guns: 8,
    }),
    U('5bde', '5th Brigade (Pomeranian Grenadiers, 1st Pomeranian, 2nd Reserve, 2nd Kurmark Landwehr; Hobe\'s Pomeranian Hussars and East Prussian Uhlans; Foot Battery Nr. 10)', 7767, {
      cmd: 'Oberstleutnant von Schoon', guns: 8,
    }),
    U('6bde', '6th Brigade (Colberg, 9th Reserve, 1st Neumark Landwehr, 1st Pomeranian Landwehr Cavalry, Foot Battery Nr. 16)', 6000, {
      cmd: 'GM von Krafft', guns: 8, est: 'no return; ten battalions, three squadrons and a battery, pro rata to the 3rd Brigade',
    }),
    F('rescav', 'Reserve Cavalry', 'GM von Oppen', [
      U('treskow', 'Brigade Treskow (Königin, Brandenburg, 2nd West Prussian Dragoons)', 1500, { cmd: 'Oberst von Treskow', est: E_NONE }),
      U('sydow', 'Brigade Sydow (2nd, 4th Kurmark Landwehr Cavalry; 2nd Pomeranian Landwehr Cavalry)', 900, { cmd: 'Oberstleutnant von Sydow', est: E_NONE }),
      prBat('hb', 'Horse Batteries Nr. 5 and 6', 16, 260, { est: E_ART }),
    ], { arm: 'cavalry', uni: 'pr-cav' }),
    prBat('resart', 'Reserve Artillery (12pdr Nr. 4, 5; 6pdr Foot Nr. 19; Horse Nr. 11)', 32, 753, { cmd: 'Oberstleutnant von Holtzendorff' }),
  ]),
]));

// =====================================================================================================
// Swedes (side sw)
// =====================================================================================================
const SWE = 'Sweden';
const swedes = root('sw', SWE, 'swe', [JIB, MIL], F('sw-north', 'Army of the North: Swedish', 'FM Count Stedingk', [
  F('1div', '1st Division', 'GL Posse (Skjöldebrand)', [
    ...shares(6557, 'division total (1st and 2nd Brigades) split by battalion count', [
      ['schultzenheim', 'Brigade Schulzenheim (Svea Life Guard, 2nd Life Guard, Life Guard Grenadiers, Life Grenadiers)', 5],
      ['lagerbring', 'Brigade Lagerbring (Uppland, Södermanland, North Scania; Pomeranian Legion)', 6],
    ]),
    U('cav', 'Divisional cavalry (Guard Dragoons, Pomeranian Horse Legion)', 548, { arm: 'cavalry', est: 'Guard Dragoons (5 sqns) not in the return; Pomeranian Horse Legion 48' }),
    A('art', 'Gotha Artillery Division (two 6pdr foot batteries)', 276, 14, 'swe'),
  ]),
  F('2div', '2nd Division', 'GL Sandels', [
    ...shares(9060, 'division total (3rd, 4th and 6th Brigades) split by battalion count', [
      ['brandstrom', 'Brigade Brandström (West Gothland, Västmanland, Närke)', 6],
      ['reuterskiold', 'Brigade Reuterskiöld (Skaraborg, Älvsborg, Värmland Jäger)', 5],
      ['boije', 'Brigade Boije (Kronoberg, Kalmar)', 2],
    ]),
    A('art', 'Two 6pdr foot batteries and a horse battery', 350, 20, 'swe', { cmd: 'Major Geist', est: 'horse battery 79 men; foot batteries not in the return' }),
  ]),
  U('cavbde', 'Cavalry Brigade (Guard Cuirassiers, Scanian Hussars, Mörner Hussars)', 1753, { cmd: 'GL Skjöldebrand', arm: 'cavalry' }),
  A('resart', 'Reserve Artillery (12pdr and 6pdr foot batteries, horse battery)', 247, 20, 'swe', { cmd: 'Col. Cardell' }),
  A('rockets', 'British Rocket Troop', 151, 0, 'br-artillery', { nat: 'Britain', cmd: 'Capt. Bogue' }),
]));

// =====================================================================================================
const oob: OobNode[] = [french, austriansBohemia, ruBohemia, prBohemia, prSilesia, ruSilesia, prNorth, ruNorth, swedes, ruPoland, austriansPoland];

// check every sourceRef against battle.json
const battlePath = resolve('public/battles/leipzig/battle.json');
const battle = JSON.parse(readFileSync(battlePath, 'utf8')) as { sources: { id: string }[]; belligerents: { id: string; name: string }[] };
const known = new Set(battle.sources.map((s) => s.id));
const walk = (n: OobNode, f: (n: OobNode) => void) => { f(n); n.children?.forEach((c) => walk(c, f)); };
for (const r of oob) walk(r, (n) => n.sourceRefs.forEach((s) => { if (!known.has(s)) throw new Error(`${n.id}: unknown source ${s}`); }));

writeFileSync(resolve('public/battles/leipzig/oob.json'), JSON.stringify(oob, null, 2) + '\n');

// ---------- report ----------
const fmt = (n: number) => n.toLocaleString('en-GB');
// Brigade-level (validator sense: a leaf, or every child a leaf) and not inside another brigade-level node:
// the formations Task 10 must track.
const isBrigade = (n: OobNode) => !n.children?.length || n.children.every((c) => !c.children?.length);
let leaves = 0, brigades = 0;
const count = (n: OobNode, inBrigade: boolean) => {
  if (!n.children?.length) leaves++;
  if (isBrigade(n) && !inBrigade) brigades++;
  n.children?.forEach((c) => count(c, inBrigade || isBrigade(n)));
};
oob.forEach((r) => count(r, false));
console.log(`wrote ${oob.length} roots, ${IDS.size} nodes, ${leaves} leaves, ${brigades} brigade-level formations`);
for (const r of oob) console.log(`  ${r.side}  ${r.name.padEnd(48)} ${fmt(r.men).padStart(8)} men ${String(r.guns ?? 0).padStart(5)} guns`);
for (const b of battle.belligerents) {
  const roots = oob.filter((r) => r.side === b.id);
  console.log(`${b.id} ${b.name}: ${fmt(roots.reduce((a, r) => a + r.men, 0))} men, ${roots.reduce((a, r) => a + (r.guns ?? 0), 0)} guns`);
}
if (process.argv.includes('--estimated')) {
  console.log(`\nestimated strengths (${ESTIMATED.length}):`);
  ESTIMATED.forEach((e) => console.log(`  ${e}`));
} else console.log(`${ESTIMATED.length} leaves with estimated strengths (--estimated to list)`);
