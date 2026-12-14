/**
 * Borodino order of battle generator (Task 6). Writes public/battles/borodino/oob.json.
 *
 *   npx tsx tools/data/borodino/oob.ts
 *
 * Structure follows Mikaberidze (Russian army) and Mikaberidze & Vovsi (Grande Armée) on the
 * Napoleon Series, cross-checked against Nafziger 812ICA / 812ICB. Those lists give corps and army
 * totals but few strengths below corps level. So:
 *
 * - `men` on a spec is a documented strength and is kept as is.
 * - `target` on a spec is a documented total for that subtree. The estimated leaves inside it
 *   (`w`, a weight in men: battalions x a battalion weight, squadrons x a squadron weight, guns x
 *   crew per gun) are scaled so the subtree sums exactly to the target.
 * - A leaf with `w` and no enclosing target keeps `w` as its strength.
 *
 * Parent men and guns are always the sum of their children (as in Waterloo's oob.json).
 * Run prints the per-side totals and the list of leaves whose strength is estimated.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Arm, OobNode } from '../../../src/data/schema';

interface Spec {
  id: string;
  name: string;
  commander?: string;
  nation?: string;
  arm?: Arm;
  uniform?: string;
  /** documented strength */
  men?: number;
  /** estimate weight in men, scaled to the nearest enclosing `target` */
  w?: number;
  guns?: number;
  /** documented total for this subtree */
  target?: number;
  refs?: string[];
  children?: Spec[];
}

type Opt = Partial<Omit<Spec, 'id' | 'name' | 'children'>>;

// ---------- weights (men) ----------
const FR_BTN = 420; // French/allied line battalion after the march to Moscow
const FR_OG_BTN = 560; // Old Guard battalion
const FR_SQ = 100; // squadron
const FR_GUN = 20; // crew and train per gun
const RU_BTN = 450; // Russian line battalion (two-battalion regiments in the field)
const RU_GD_BTN = 600; // Russian Guard battalion
const RU_SQ = 120;
const RU_GUN = 18;
const SOTNIA = 80;

// ---------- sources ----------
const FR_REFS = ['mikaberidze-vovsi-ns', 'nafziger-812ica'];
const RU_REFS = ['mikaberidze-ns', 'nafziger-812icb'];

// ---------- builders ----------
const grp = (id: string, name: string, commander: string | undefined, children: Spec[], o: Opt = {}): Spec => ({
  id,
  name,
  ...(commander ? { commander } : {}),
  ...o,
  children,
});

/** French infantry leaf: battalions, regimental guns. */
const fi = (id: string, name: string, btns: number, o: Opt = {}): Spec => ({
  id,
  name,
  arm: 'infantry',
  w: btns * FR_BTN + (o.guns ?? 0) * FR_GUN,
  ...o,
});
/** French cavalry leaf: squadrons. */
const fc = (id: string, name: string, sq: number, uniform: string, o: Opt = {}): Spec => ({
  id,
  name,
  arm: 'cavalry',
  uniform,
  w: sq * FR_SQ,
  ...o,
});
const fa = (id: string, name: string, guns: number, o: Opt = {}): Spec => ({
  id,
  name,
  arm: 'artillery',
  uniform: 'fr-artillery',
  guns,
  w: guns * FR_GUN,
  ...o,
});
/** A French regiment broken down to battalions (flashpoints), with its regimental gun company. */
const frRegt = (id: string, name: string, commander: string | undefined, btns: number, guns: number, o: Opt = {}): Spec =>
  grp(
    id,
    name,
    commander,
    [
      ...Array.from({ length: btns }, (_, i) => fi(`${id}-${i + 1}`, `${i + 1}/${name}`, 1)),
      ...(guns > 0 ? [fa(`${id}-art`, `${name} regimental artillery`, guns)] : []),
    ],
    { arm: 'infantry', ...o },
  );

const ri = (id: string, name: string, btns: number, o: Opt = {}): Spec => ({
  id,
  name,
  arm: 'infantry',
  w: btns * (o.uniform === 'ru-guard' ? RU_GD_BTN : RU_BTN),
  ...o,
});
const rc = (id: string, name: string, sq: number, uniform: string, o: Opt = {}): Spec => ({
  id,
  name,
  arm: 'cavalry',
  uniform,
  w: sq * RU_SQ,
  ...o,
});
const ra = (id: string, name: string, guns: number, o: Opt = {}): Spec => ({
  id,
  name,
  arm: 'artillery',
  uniform: 'ru-artillery',
  guns,
  w: guns * RU_GUN,
  ...o,
});
/** A Russian two-battalion regiment broken down to its 1st and 3rd battalions (flashpoints). */
const ruRegt = (id: string, name: string, commander: string | undefined, o: Opt = {}): Spec =>
  grp(id, name, commander, [ri(`${id}-1`, `1st Battalion, ${name}`, 1, o), ri(`${id}-3`, `3rd Battalion, ${name}`, 1, o)], {
    arm: 'infantry',
    ...o,
  });

// =====================================================================================
// Grande Armée
// =====================================================================================

const frHq = grp('fr-hq', 'Imperial Headquarters escort', 'Marshal Berthier (chief of staff)', [
  fi('fr-hq-baden', '1/2nd Baden Line Regiment', 1, { nation: 'Baden', uniform: 'fr-line' }),
  fc('fr-hq-cav', 'Headquarters cavalry (2 sqns 28e Chasseurs à cheval, 1 sqn Saxon Prinz Albrecht Chevau-légers)', 3, 'fr-light-cav'),
]);

const frGuard = grp(
  'fr-guard',
  'Imperial Guard (in reserve)',
  'Marshals Lefebvre (Old Guard), Mortier (Young Guard) and Bessières (cavalry)',
  [
    fi('fr-guard-berthezene', "Berthezène's Brigade, Delaborde's Division (4e Voltigeurs, 4e Tirailleurs, 5e Voltigeurs)", 6, {
      commander: 'GdB Berthezène',
      uniform: 'fr-guard',
    }),
    grp('fr-guard-2div', '2nd Guard Division (Young Guard)', 'GdD Roguet', [
      fi('fr-guard-2div-1bde', '1st Brigade (1er Tirailleurs, 1er Voltigeurs)', 4, { commander: 'GdB Lanabère' }),
      fi('fr-guard-2div-2bde', '2nd Brigade (Fusiliers-Chasseurs, Fusiliers-Grenadiers)', 4, { commander: 'GdB Boyeldieu' }),
      fa('fr-guard-2div-art', '3rd Young Guard Foot Artillery', 8, { commander: 'Col. Villeneuve' }),
    ], { uniform: 'fr-guard' }),
    grp('fr-guard-vistula', 'Vistula Legion', 'GdD Claparède', [
      fi('fr-guard-vistula-1bde', '1st Brigade (1st and 2nd Vistula Regiments)', 4, { commander: 'GdB Chłopicki', guns: 4 }),
      fi('fr-guard-vistula-2bde', '2nd Brigade (3rd Vistula Regiment)', 2, { guns: 2 }),
      fa('fr-guard-vistula-art', '13/8e Foot Artillery', 6, { commander: 'Capt. Fradiel' }),
    ], { nation: 'Poland (Vistula Legion)', uniform: 'pl' }),
    grp('fr-guard-3div', '3rd Guard Division (Old Guard)', 'GdD Curial', [
      { ...fi('fr-guard-3div-1bde', '1st Brigade (1er, 2e Chasseurs à pied)', 4, { commander: 'GdB Boyer' }), w: 4 * FR_OG_BTN },
      { ...fi('fr-guard-3div-2bde', '2nd Brigade (1er, 2e, 3e Grenadiers à pied)', 6, { commander: 'GdB Michel' }), w: 6 * FR_OG_BTN },
      fa('fr-guard-3div-art', 'Divisional artillery (1/ and 2/Old Guard Foot, 1/ and 2/Young Guard Foot)', 32, { commander: 'Chef de bataillon Cotten' }),
    ], { uniform: 'fr-guard' }),
    grp('fr-guard-art', 'Guard Reserve Artillery', 'GdD Sorbier', [
      fa('fr-guard-art-foot', 'Guard foot artillery (3/, 4/, 5/, 6/Old Guard Foot)', 33, { commander: 'Col. Drouot' }),
      fa('fr-guard-art-horse', 'Guard horse artillery (3/, 4/Old Guard Horse)', 12, { commander: 'GdB Devaux de Saint-Maurice' }),
    ]),
    grp('fr-guard-cav', 'Guard Cavalry Division', 'GdD Walther (Marshal Bessières)', [
      fc('fr-guard-cav-chass', 'Chasseurs à cheval de la Garde and Mamelukes', 5.8, 'fr-light-cav', { commander: 'GdD Lefebvre-Desnoëttes' }),
      fc('fr-guard-cav-drag', 'Dragons de l’Impératrice', 5, 'fr-guard-cav', { commander: 'GdD Saint-Sulpice' }),
      fc('fr-guard-cav-gren', 'Grenadiers à cheval de la Garde', 5, 'fr-guard-cav', { commander: 'GdB Lepic' }),
      fc('fr-guard-cav-1cll', '1er Chevau-légers lanciers de la Garde (Polish)', 4, 'pl-cav', { commander: 'GdB Krasiński', nation: 'Poland' }),
      fc('fr-guard-cav-2cll', '2e Chevau-légers lanciers de la Garde (Dutch)', 4, 'fr-lancer', { commander: 'GdB Colbert' }),
      fc('fr-guard-cav-gend', 'Gendarmerie d’élite', 2, 'fr-guard-cav', { commander: 'GdD Durosnel' }),
      fa('fr-guard-cav-art', '1/ and 2/Old Guard Horse Artillery', 12),
    ]),
  ],
  { target: 19000, uniform: 'fr-guard', refs: [...FR_REFS, 'wp-borodino'] },
);

const frI = grp(
  'fr-i-corps',
  'I Corps',
  'Marshal Davout, Prince d’Eckmühl',
  [
    grp('fr-i-1div', '1st Division (attached to IV Corps for the battle)', 'GdD Morand', [
      fi('fr-i-1div-1bde', '1st Brigade (13e Léger)', 5, { commander: 'GdB d’Alton', guns: 4 }),
      fi('fr-i-1div-2bde', '2nd Brigade (17e Ligne)', 5, { commander: 'GdB Gratien', guns: 4 }),
      grp('fr-i-1div-3bde', '3rd Brigade (30e Ligne)', 'GdB Bonamy', [
        frRegt('fr-30e', '30e Ligne', 'Col. Buquet', 5, 4),
      ]),
      fa('fr-i-1div-art', 'Divisional artillery (1/7e Foot, 7/1er Horse)', 14, { commander: 'Capt. Beroville' }),
    ]),
    grp('fr-i-2div', '2nd Division', 'GdD Friant', [
      fi('fr-i-2div-1bde', '1st Brigade (15e Léger)', 5, { commander: 'GdB Dufour', guns: 4 }),
      grp('fr-i-2div-2bde', '2nd Brigade (33e Ligne)', 'GdB van Dedem van de Gelder', [frRegt('fr-33e', '33e Ligne', undefined, 5, 4)], { arm: 'infantry' }),
      grp('fr-i-2div-3bde', '3rd Brigade (48e Ligne)', 'Col. Groisne', [frRegt('fr-48e', '48e Ligne', undefined, 5, 4)], { arm: 'infantry' }),
      fi('fr-i-2div-jn', '2/ and 3/Joseph Napoléon Regiment (Spanish)', 2, {
        commander: 'Col. de Tschudy',
        nation: 'Spain (Joseph Napoléon Regiment)',
        uniform: 'westph',
      }),
      fa('fr-i-2div-art', 'Divisional artillery (2/7e Foot, 5/3e Horse)', 14, { commander: 'Chef de bataillon Cabrié' }),
    ]),
    grp('fr-i-3div', '3rd Division (attached to IV Corps for the battle)', 'GdD Gérard', [
      fi('fr-i-3div-1bde', '1st Brigade (7e Léger)', 5, { commander: 'GdB Leclerc des Essarts', guns: 4 }),
      fi('fr-i-3div-2bde', '2nd Brigade (12e Ligne)', 5, { commander: 'Col. Baudinot', guns: 4 }),
      fi('fr-i-3div-3bde', '3rd Brigade (21e Ligne)', 5, { commander: 'Col. Teullé', guns: 4 }),
      fa('fr-i-3div-art', 'Divisional artillery (3/7e Foot, 4/3e Horse)', 14, { commander: 'Col. Pelgrin' }),
    ]),
    grp('fr-i-4div', '4th Division', 'GdD Dessaix', [
      grp('fr-i-4div-1bde', '1st Brigade (85e Ligne)', 'GdB Friederichs', [frRegt('fr-85e', '85e Ligne', 'Col. Piat', 5, 4)]),
      grp('fr-i-4div-2bde', '2nd Brigade (108e Ligne)', 'GdB Leguay', [frRegt('fr-108e', '108e Ligne', 'Col. Achard', 5, 4)]),
      fa('fr-i-4div-art', 'Divisional artillery (9/7e Foot, 2/5e Horse)', 14, { commander: 'Chef de bataillon Thévenot' }),
    ]),
    grp('fr-i-5div', '5th Division', 'GdD Compans', [
      grp('fr-i-5div-1bde', '1st Brigade (25e Ligne)', 'GdB Duppelin', [frRegt('fr-25e', '25e Ligne', 'Col. Dunesme', 5, 4)]),
      grp('fr-i-5div-2bde', '2nd Brigade (57e Ligne)', 'GdB Teste', [frRegt('fr-57e', '57e Ligne', 'Col. Charrière', 5, 4)]),
      grp('fr-i-5div-3bde', '3rd Brigade (61e Ligne)', 'GdB Guyardet', [frRegt('fr-61e', '61e Ligne', 'Col. Bouge', 5, 4)]),
      // Mikaberidze & Vovsi: the 111e lost all four guns at Shevardino and fought in three battalions.
      grp('fr-i-5div-4bde', '4th Brigade (111e Ligne)', 'GdB Lonchamp', [frRegt('fr-111e', '111e Ligne', 'Col. Juillet', 3, 0)]),
      fa('fr-i-5div-art', 'Divisional artillery (16/7e Foot, 2/6e Horse)', 14, { commander: 'Chef de bataillon Klié' }),
    ]),
    fa('fr-i-art', 'Corps reserve artillery (3/ and 17/1er Foot, 6/7e Foot)', 24, { commander: 'Col. Bode' }),
    fc('fr-i-lc1', '1st Light Cavalry Brigade (2e Chasseurs, 9th Polish Uhlans; attached to I Cavalry Corps)', 8, 'fr-light-cav', {
      commander: 'GdB Girardin d’Ermenonville',
      men: 624,
      w: undefined,
    }),
    fc('fr-i-lc2', '2nd Light Cavalry Brigade (1er, 3e Chasseurs; attached to I Cavalry Corps)', 8, 'fr-light-cav', {
      commander: 'GdB Bordesoulle',
      men: 454,
      w: undefined,
    }),
  ],
  // "~35-37,000 men": the low end, because the 127e Ligne and the Mecklenburg and Hessian
  // battalions escorted the parks and are left out.
  { target: 35500 },
);

const frIII = grp(
  'fr-iii-corps',
  'III Corps',
  'Marshal Ney, Duke of Elchingen',
  [
    grp('fr-iii-10div', '10th Division', 'GdD Ledru', [
      grp('fr-iii-10div-1bde', '1st Brigade (24e Léger, 1st Portuguese Line)', 'GdB Gengoult', [
        fi('fr-iii-10div-1bde-24l', '24e Léger', 2),
        fi('fr-iii-10div-1bde-port', '1st Portuguese Legion Line', 1, { nation: 'Portugal (Portuguese Legion)', uniform: 'au-grenz' }),
      ]),
      fi('fr-iii-10div-2bde', '2nd Brigade (46e Ligne)', 4, { commander: 'GdB Marion' }),
      fi('fr-iii-10div-3bde', '3rd Brigade (72e Ligne)', 4, { commander: 'GdB Bruny' }),
      fa('fr-iii-10div-art', 'Divisional artillery (12/5e Foot, 5/6e Horse)', 14),
    ]),
    grp('fr-iii-11div', '11th Division', 'GdD Razout', [
      fi('fr-iii-11div-1bde', '1st Brigade (2nd Portuguese Legion Line)', 1, {
        commander: 'GdB Compère',
        nation: 'Portugal (Portuguese Legion)',
        uniform: 'au-grenz',
      }),
      fi('fr-iii-11div-2bde', '2nd Brigade (4e, 18e Ligne)', 8, { commander: 'GdB Joubert' }),
      fi('fr-iii-11div-3bde', '3rd Brigade (93e Ligne)', 4, { commander: 'GdB d’Hénin' }),
      fa('fr-iii-11div-art', 'Divisional artillery (18/5e Foot, 6/5e Horse)', 14),
    ]),
    grp('fr-iii-25div', '25th (Württemberg) Division', 'GdD Marchand', [
      fi('fr-iii-25div-inf', 'Temporary Württemberg Infantry Regiment', 3, { commander: 'GM von Hügel' }),
      fa('fr-iii-25div-art', 'Württemberg artillery (1st, 2nd Foot, 1st Horse)', 16, { commander: 'Obstlt. von Brandt', uniform: 'wurt' }),
    ], { nation: 'Württemberg', uniform: 'wurt' }),
    fc('fr-iii-lc9', '9th Light Cavalry Brigade (11e Hussards, 6e Chevau-légers lanciers, 4th Württemberg Chasseurs)', 11, 'fr-light-cav', {
      commander: 'GdB Mourier',
      men: 767,
      w: undefined,
    }),
    fc('fr-iii-lc14', '14th Light Cavalry Brigade (4e, 28e Chasseurs, 1st and 2nd Württemberg Chevau-légers)', 14, 'fr-light-cav', {
      commander: 'GdB Beurmann',
      men: 1136,
      w: undefined,
    }),
    fa('fr-iii-lc-art', '2nd Württemberg Horse Artillery', 6, { nation: 'Württemberg', uniform: 'wurt' }),
    fa('fr-iii-art', 'Corps reserve artillery (16/1er Foot; Württemberg reserve battery and regimental guns)', 25, { commander: 'Col. Verrier' }),
  ],
  // "~12,000-15,000 men": the midpoint.
  { target: 13500 },
);

const frIV = grp(
  'fr-iv-corps',
  'IV Corps',
  'Prince Eugène de Beauharnais, Viceroy of Italy',
  [
    grp('fr-iv-13div', '13th Division', 'GdD Delzons', [
      grp('fr-iv-13div-1bde', '1st Brigade', 'GdB Huard de Saint-Aubin', [
        grp('fr-iv-13div-1bde-fr', '8e Léger, 84e Ligne', undefined, [
          fi('fr-8leger', '8e Léger (2 battalions)', 2, { guns: 2 }),
          frRegt('fr-84e', '84e Ligne', undefined, 4, 2),
        ], { arm: 'infantry' }),
        fi('fr-iv-13div-1bde-cro', '1st Provisional Croatian Regiment', 2, { nation: 'Illyria (Croatia)', uniform: 'au-grenz' }),
      ]),
      grp('fr-iv-13div-2bde', '2nd Brigade (92e, 106e Ligne)', 'GdB Plauzonne', [
        fi('fr-iv-13div-2bde-92e', '92e Ligne', 4, { commander: 'Major Tissot', guns: 2 }),
        frRegt('fr-106e', '106e Ligne', 'Col. Bertrand', 4, 2),
      ]),
      fa('fr-iv-13div-art', 'Divisional artillery (9/2e Foot, 2/4e Horse)', 14, { commander: 'Chef de bataillon Demay' }),
    ]),
    grp('fr-iv-14div', '14th Division', 'GdD Broussier', [
      grp('fr-iv-14div-1bde', '1st Brigade', 'GdB Bertrand de Sivray', [
        fi('fr-iv-14div-1bde-fr', '18e Léger, 53e Ligne', 6, { guns: 4 }),
        fi('fr-iv-14div-1bde-jn', '1/ and 4/Joseph Napoléon Regiment (Spanish)', 2, {
          nation: 'Spain (Joseph Napoléon Regiment)',
          uniform: 'westph',
        }),
      ]),
      grp('fr-iv-14div-2bde', '2nd Brigade (9e, 35e Ligne)', 'GdB Alméras', [
        frRegt('fr-9e', '9e Ligne', undefined, 4, 2),
        frRegt('fr-35e', '35e Ligne', undefined, 4, 2),
      ], { arm: 'infantry' }),
      fa('fr-iv-14div-art', 'Divisional artillery (7/2e Foot, 3/4e Horse)', 14, { commander: 'Chef de bataillon Hermann' }),
    ]),
    grp('fr-iv-itg', 'Italian Royal Guard', 'GdB Lechi', [
      fi('fr-iv-itg-inf', 'Guard Infantry Brigade (Royal Vélites, Guard Infantry, Guard Conscripts)', 6, { men: 2491, w: undefined }),
      fc('fr-iv-itg-cav', 'Guard Cavalry Brigade (Gardes d’honneur, Guard Dragoons, Queen’s Dragoons)', 6, 'fr-dragoon', {
        commander: 'GdB Triaire',
        men: 938,
        w: undefined,
      }),
      fa('fr-iv-itg-art', 'Guard artillery (1st, 2nd Italian Foot, 1st Italian Horse)', 18, { commander: 'Chef de bataillon Clément' }),
    ], { nation: 'Kingdom of Italy', uniform: 'it' }),
    grp('fr-iv-cav', 'Corps light cavalry', 'GdD Ornano', [
      fc('fr-iv-cav-12bde', '12th Light Cavalry Brigade (9e, 19e Chasseurs)', 6, 'fr-light-cav', { commander: 'GdB Guyon', men: 800, w: undefined }),
      fc('fr-iv-cav-13bde', '13th Light Cavalry Brigade (2nd, 3rd Italian Chasseurs)', 8, 'fr-light-cav', {
        commander: 'GdB Villata',
        nation: 'Kingdom of Italy',
        men: 949,
        w: undefined,
      }),
    ]),
    grp('fr-iv-bav', 'Bavarian Cavalry Division (VI Corps cavalry)', 'GM von Preysing-Moos', [
      fc('fr-iv-bav-21bde', '21st Light Cavalry Brigade (3rd, 6th Bavarian Chevau-légers)', 8, 'fr-light-cav', { commander: 'GM von Seydewitz' }),
      fc('fr-iv-bav-22bde', '22nd Light Cavalry Brigade (4th, 5th Bavarian Chevau-légers)', 8, 'fr-light-cav', { commander: 'GM von Preysing-Moos' }),
      fa('fr-iv-bav-art', '1st Bavarian Horse Artillery', 6, { commander: 'Capt. Widemann' }),
    ], { nation: 'Bavaria' }),
    fa('fr-iv-art', 'Corps reserve artillery (5/, 12/2e Foot; 2/, 7/1st Italian Foot)', 20, { commander: 'Col. Mongenet' }),
  ],
  { target: 24000 },
);

const frV = grp(
  'fr-v-corps',
  'V (Polish) Corps',
  'GdD Prince Poniatowski',
  [
    grp('fr-v-16div', '16th Division', 'GdD Krasiński', [
      fi('fr-v-16div-1bde', '1st Brigade (3rd, 15th Line)', 6, { guns: 4, commander: 'Col. Blumer' }),
      fi('fr-v-16div-2bde', '2nd Brigade (16th Line)', 3, { guns: 2, commander: 'GdB Paszkowski' }),
      fa('fr-v-16div-art', '3rd and 12th Polish Foot Artillery', 12, { commander: 'Chef de bataillon Sowiński' }),
    ]),
    grp('fr-v-18div', '18th Division', 'GdD Kniaziewicz', [
      // by battalion for phase 5 (the last attack on the Utitsa kurgan), with the brigade's three regimental guns
      grp('fr-v-18div-1bde', '1st Brigade (2nd, 8th Line)', 'GdB Biegański', [
        ...[1, 2, 3].map((n) => fi(`fr-pl2-${n}`, `${n}/2nd Polish Line Infantry`, 1)),
        ...[1, 2, 3].map((n) => fi(`fr-pl8-${n}`, `${n}/8th Polish Line Infantry`, 1)),
        fa('fr-v-18div-1bde-art', 'Regimental artillery of the 2nd and 8th Polish Line', 3),
      ], { arm: 'infantry' }),
      fi('fr-v-18div-2bde', '2nd Brigade (12th Line)', 3, { guns: 2, commander: 'GdB Potocki' }),
      fa('fr-v-18div-art', '4th and 5th Polish Foot Artillery', 12),
    ]),
    grp('fr-v-cav', 'Corps cavalry', 'GdD Kamieński', [
      fc('fr-v-cav-18bde', '18th Light Cavalry Brigade (4th Chasseurs)', 4, 'pl-cav', { commander: 'GdB Niemojewski' }),
      fc('fr-v-cav-19bde', '19th Light Cavalry Brigade (1st Chasseurs, 12th Uhlans)', 5, 'pl-cav', { commander: 'GdB Tyszkiewicz' }),
      fc('fr-v-cav-20bde', '20th Light Cavalry Brigade (5th Chasseurs, 13th Hussars)', 8, 'pl-cav', { commander: 'GdB Prince Sułkowski' }),
    ]),
    fa('fr-v-art', 'Corps reserve artillery (2nd Polish Horse, 14th Polish Foot, regimental guns)', 15, { commander: 'Col. Górski' }),
  ],
  { target: 10000, nation: 'Poland', uniform: 'pl' },
);

const frVIII = grp(
  'fr-viii-corps',
  'VIII (Westphalian) Corps',
  'GdD Junot, Duke of Abrantès',
  [
    grp('fr-viii-23div', '23rd Division', 'GdD Tharreau', [
      fi('fr-viii-23div-1bde', '1st Brigade (3rd Light Battalion, 2nd and 6th Line)', 5, { commander: 'GdB Damas', guns: 4 }),
      fi('fr-viii-23div-2bde', '2nd Brigade (2nd Light Battalion, 3rd and 7th Line)', 6, { commander: 'GdB von Borstel', guns: 4 }),
      fa('fr-viii-23div-art', '1st Westphalian Foot Battery', 8, { commander: 'Maj. Fröde' }),
    ]),
    grp('fr-viii-24div', '24th Division', 'GdD von Ochs', [
      fi('fr-viii-24div-bde', 'Brigade (Guard Grenadiers, Chasseurs-Carabiniers, Guard Chasseurs, 1st Light Battalion)', 4, { commander: 'GdB Legras' }),
      fa('fr-viii-24div-art', '2nd Westphalian Foot Battery, two companies of the Guard Horse Battery', 12, { commander: 'Capt. Volmar' }),
    ]),
    fc('fr-viii-24cav', '24th Light Cavalry Brigade (1st, 2nd Westphalian Hussars)', 8, 'fr-light-cav', { commander: 'GdB von Hammerstein' }),
    fc('fr-viii-gdcav', 'Guard Cavalry Brigade (Westphalian Guard Chevau-légers)', 4, 'fr-light-cav', { commander: 'GdB Wolff' }),
    fa('fr-viii-art', 'Westphalian Guard Horse Artillery (two guns)', 2),
  ],
  { target: 8900, nation: 'Westphalia', uniform: 'westph' },
);

const frICav = grp('fr-icav', 'I Reserve Cavalry Corps', 'GdD Nansouty', [
  grp('fr-icav-1lc', '1st Light Cavalry Division', 'GdD Bruyère', [
    fc('fr-icav-1lc-3bde', '3rd Light Cavalry Brigade (7e Hussards, 9e Chevau-légers lanciers)', 8, 'fr-light-cav', { commander: 'GdB Jacquinot' }),
    fc('fr-icav-1lc-4bde', '4th Light Cavalry Brigade (16e Chasseurs, 8e Hussards)', 8, 'fr-light-cav', { commander: 'GdB Piré' }),
    fc('fr-icav-1lc-15bde', '15th Light Cavalry Brigade (6th, 8th Polish Uhlans, 2nd Prussian Combined Hussars)', 12, 'pl-cav', {
      commander: 'GdB Niemojewski',
      nation: 'Poland and Prussia',
    }),
    fa('fr-icav-1lc-art', '7/6e Horse Artillery', 6),
  ]),
  grp('fr-icav-1cuir', '1st Cuirassier Division', 'GdD Saint-Germain', [
    fc('fr-icav-1cuir-1bde', '1st Brigade (2e Cuirassiers)', 4, 'fr-cuirassier', { commander: 'GdB Bruno' }),
    fc('fr-icav-1cuir-2bde', '2nd Brigade (3e Cuirassiers)', 4, 'fr-cuirassier', { commander: 'GdB Bessières' }),
    fc('fr-icav-1cuir-3bde', '3rd Brigade (9e Cuirassiers, one company 1er Chevau-légers lanciers)', 4.5, 'fr-cuirassier', { commander: 'GdB Quenot' }),
    fa('fr-icav-1cuir-art', '1/ and 3/5e Horse Artillery', 12),
  ]),
  grp('fr-icav-5cuir', '5th Cuirassier Division', 'GdD Valence', [
    fc('fr-icav-5cuir-1bde', '1st Brigade (6e Cuirassiers)', 4, 'fr-cuirassier', { commander: 'GdB Reynaud' }),
    fc('fr-icav-5cuir-2bde', '2nd Brigade (11e Cuirassiers)', 4, 'fr-cuirassier', { commander: 'GdB Dejean' }),
    fc('fr-icav-5cuir-3bde', '3rd Brigade (12e Cuirassiers, one company 5e Chevau-légers lanciers)', 4.5, 'fr-cuirassier', { commander: 'GdB de Lagrange' }),
    fa('fr-icav-5cuir-art', '4/ and 5/5e Horse Artillery', 12),
  ]),
], { arm: 'cavalry', uniform: 'fr-cuirassier' });

const frIICav = grp('fr-iicav', 'II Reserve Cavalry Corps', 'GdD Montbrun (killed); then GdD Auguste de Caulaincourt (killed)', [
  grp('fr-iicav-2lc', '2nd Light Cavalry Division', 'GdD Pajol', [
    fc('fr-iicav-2lc-7bde', '7th Light Cavalry Brigade (11e, 12e Chasseurs)', 6, 'fr-light-cav', { commander: 'Col. Désirat' }),
    fc('fr-iicav-2lc-8bde', '8th Light Cavalry Brigade (5e, 9e Hussards)', 8, 'fr-light-cav', { commander: 'GdB Burthe' }),
    fc('fr-iicav-2lc-16bde', '16th Light Cavalry Brigade (3rd Württemberg Jäger zu Pferd, 1st Prussian Uhlans, 10th Polish Hussars)', 12, 'pr-cav', {
      commander: 'GdB Subervie',
      nation: 'Württemberg, Prussia and Poland',
    }),
    fa('fr-iicav-2lc-art', '1/4e Horse Artillery', 6),
  ]),
  grp('fr-iicav-2cuir', '2nd Cuirassier Division', 'GdD Watier de Saint-Alphonse', [
    fc('fr-iicav-2cuir-1bde', '1st Brigade (5e Cuirassiers)', 4, 'fr-cuirassier', { commander: 'GdB de Beaumont' }),
    fc('fr-iicav-2cuir-2bde', '2nd Brigade (8e Cuirassiers)', 4, 'fr-cuirassier', { commander: 'GdB Richter' }),
    fc('fr-iicav-2cuir-3bde', '3rd Brigade (10e Cuirassiers, one company 2e Chevau-légers lanciers)', 4.5, 'fr-cuirassier', { commander: 'GdB Dornès' }),
    fa('fr-iicav-2cuir-art', '1/ and 4/2e Horse Artillery', 12),
  ]),
  grp('fr-iicav-4cuir', '4th Cuirassier Division', 'GdD Defrance', [
    fc('fr-iicav-4cuir-1bde', '1st Brigade (1er Carabiniers)', 4, 'fr-carabinier', { commander: 'GdB Chouard' }),
    fc('fr-iicav-4cuir-2bde', '2nd Brigade (2e Carabiniers)', 4, 'fr-carabinier', { commander: 'GdB Paultre de Lamotte' }),
    fc('fr-iicav-4cuir-3bde', '3rd Brigade (1er Cuirassiers, one company 4e Chevau-légers lanciers)', 4.5, 'fr-cuirassier', { commander: 'GdB Bouvier des Éclaz' }),
    fa('fr-iicav-4cuir-art', '3/ and 4/1er Horse Artillery', 12),
  ]),
], { arm: 'cavalry', uniform: 'fr-cuirassier' });

const frIIICav = grp('fr-iiicav', 'III Reserve Cavalry Corps', 'GdD Grouchy', [
  grp('fr-iiicav-3lc', '3rd Light Cavalry Division', 'GdD Chastel', [
    fc('fr-iiicav-3lc-11bde', '11th Light Cavalry Brigade (6e Hussards, 8e Chasseurs)', 6, 'fr-light-cav', { commander: 'GdB Gauthrin' }),
    fc('fr-iiicav-3lc-10bde', '10th Light Cavalry Brigade (6e, 25e Chasseurs)', 6, 'fr-light-cav', { commander: 'GdB Gérard' }),
    fc('fr-iiicav-3lc-17bde', '17th Light Cavalry Brigade (1st, 2nd Bavarian Chevau-légers, Saxon Prinz Albrecht Chevau-légers)', 12, 'fr-light-cav', {
      commander: 'GdB Dommanget',
      nation: 'Bavaria and Saxony',
    }),
    fa('fr-iiicav-3lc-art', '6/6e Horse Artillery', 6),
  ]),
  grp('fr-iiicav-6hv', '6th Heavy Cavalry Division', 'GdD Lahoussaye', [
    fc('fr-iiicav-6hv-1bde', '1st Brigade (7e, 23e Dragons)', 6, 'fr-dragoon', { commander: 'GdB Thiry' }),
    fc('fr-iiicav-6hv-2bde', '2nd Brigade (28e, 30e Dragons)', 6, 'fr-dragoon', { commander: 'GdB Séron' }),
    fa('fr-iiicav-6hv-art', '4/ and 5/6e Horse Artillery', 12),
  ]),
], { arm: 'cavalry', uniform: 'fr-light-cav' });

const frIVCav = grp('fr-ivcav', 'IV Reserve Cavalry Corps', 'GdD Latour-Maubourg', [
  grp('fr-ivcav-4lc', '4th Light Cavalry Division', 'GdD Rożniecki', [
    fc('fr-ivcav-4lc-29bde', '29th Light Cavalry Brigade (3rd, 15th, 16th Polish Uhlans)', 9, 'pl-cav', { commander: 'GdB Turno' }),
    fa('fr-ivcav-4lc-art', '3rd and 4th Polish Horse Artillery', 12),
  ], { nation: 'Poland', uniform: 'pl-cav' }),
  grp('fr-ivcav-7cuir', '7th Cuirassier Division', 'GdD Lorge', [
    grp('fr-ivcav-7cuir-1bde', '1st Brigade (Saxon Garde du Corps, Zastrow Cuirassiers, 14th Polish Cuirassiers)', 'GM von Thielmann', [
      fc('fr-saxon-gdc', 'Saxon Garde du Corps', 4, 'saxon-cav', { commander: 'Col. von Leyser', nation: 'Saxony' }),
      fc('fr-saxon-zastrow', 'Zastrow Cuirassiers', 4, 'saxon-cav', { commander: 'Col. von Trützschler', nation: 'Saxony' }),
      fc('fr-pl-14cuir', '14th Polish Cuirassiers', 2, 'saxon-cav', { commander: 'Col. Małachowski', nation: 'Poland' }),
    ], { arm: 'cavalry', nation: 'Saxony' }),
    fc('fr-ivcav-7cuir-2bde', '2nd Brigade (1st, 2nd Westphalian Cuirassiers)', 8, 'saxon-cav', { commander: 'GdB von Lepel', nation: 'Westphalia' }),
    fa('fr-ivcav-7cuir-art', '2nd Westphalian Horse Battery, 2nd Saxon Horse Battery (von Hiller)', 12, { nation: 'Westphalia and Saxony' }),
  ]),
], { arm: 'cavalry', uniform: 'pl-cav' });

const frArmy = grp(
  'fr-army',
  'Grande Armée (main army)',
  'Emperor Napoleon I',
  [
    frHq,
    frGuard,
    frI,
    frIII,
    frIV,
    frV,
    frVIII,
    grp('fr-cavres', 'Cavalry Reserve', 'Marshal Murat, King of Naples', [frICav, frIICav, frIIICav, frIVCav], { arm: 'cavalry', uniform: 'fr-cuirassier' }),
  ],
  { nation: 'France', arm: 'infantry', uniform: 'fr-line', refs: [...FR_REFS, 'napoleonistyka-oob', 'wp-borodino'] },
);

// =====================================================================================
// Russian army
// =====================================================================================

const J = { uniform: 'ru-jager' };
const G = { uniform: 'ru-guard' };

const ruII = grp('ru-ii-corps', 'II Infantry Corps', 'LG Karl Baggovut', [
  grp('ru-ii-4div', '4th Division', 'MG Prince Eugen of Württemberg', [
    ri('ru-ii-4div-1bde', '1st Brigade (Tobolsk, Volhynia)', 4, { commander: 'MG Ignatii Rossi' }),
    ri('ru-ii-4div-2bde', '2nd Brigade (Kremenchug, Minsk)', 4, { commander: 'Col. Dmitry Pyshnitsky' }),
    ri('ru-ii-4div-3bde', '3rd Brigade (4th, 34th Jäger)', 4, { commander: 'Col. Yegor Pillar', ...J }),
    ra('ru-ii-4div-art', '4th Artillery Brigade (4th Battery, 7th and 8th Light Companies)', 36, { commander: 'Col. Aleksey Voyeikov' }),
  ]),
  grp('ru-ii-17div', '17th Division', 'LG Zakhar Olsufiev III', [
    ri('ru-ii-17div-1bde', '1st Brigade (Ryazan, Brest)', 4, { commander: 'MG Peter Ivelich IV' }),
    ri('ru-ii-17div-2bde', '2nd Brigade (Belozersk, Willmanstrand)', 4, { commander: 'MG Yakov Vadkovsky' }),
    ri('ru-ii-17div-3bde', '3rd Brigade (30th, 48th Jäger)', 4, { commander: 'Col. Yakov Potemkin', ...J }),
    ra('ru-ii-17div-art', '17th Artillery Brigade (17th Battery, 32nd and 33rd Light Companies)', 36, { commander: 'Col. Ivan Ditterix II' }),
  ]),
], { target: 11450 });

const ruIII = grp('ru-iii-corps', 'III Infantry Corps', 'LG Nikolay Tuchkov I', [
  grp('ru-iii-1grdiv', '1st Grenadier Division', 'MG Count Pavel Stroganov', [
    ri('ru-iii-1grdiv-1bde', '1st Brigade (Leib Grenadier, Count Arakcheyev Grenadiers)', 4, { commander: 'Col. Peter Zheltukhin II' }),
    // by battalion for phase 5 (Baggovut's withdrawal from the Utitsa kurgan): the 1st and 3rd field battalions
    grp('ru-iii-1grdiv-2bde', '2nd Brigade (Pavlovsk, Yekaterinoslav Grenadiers)', 'MG Alexander Tsvilenev', [
      ri('ru-pavlovsk-1', '1st Battalion, Pavlovsk Grenadier Regiment', 1),
      ri('ru-pavlovsk-3', '3rd Battalion, Pavlovsk Grenadier Regiment', 1),
      ri('ru-yekaterinoslav-1', '1st Battalion, Yekaterinoslav Grenadier Regiment', 1),
      ri('ru-yekaterinoslav-3', '3rd Battalion, Yekaterinoslav Grenadier Regiment', 1),
    ], { arm: 'infantry' }),
    ri('ru-iii-1grdiv-3bde', '3rd Brigade (St Petersburg, Tavrida Grenadiers)', 4, { commander: 'MG Boris Foch I' }),
  ]),
  grp('ru-iii-3div', '3rd Division', 'LG Peter Konovnitsyn', [
    ri('ru-iii-3div-1bde', '1st Brigade (Murom, Reval, 1st Combined Grenadier Battalion)', 4.5, { commander: 'MG Alexander Tuchkov IV' }),
    ri('ru-iii-3div-2bde', '2nd Brigade (Chernigov, 1/Selenginsk, 2nd Combined Grenadier Battalion)', 3.5, { commander: 'Col. Demid Mesheryakov' }),
    ri('ru-iii-3div-3bde', '3rd Brigade (20th, 21st Jäger)', 4, { commander: 'MG Prince Ivan Shakhovsky', ...J }),
    ra('ru-iii-3div-art', '3rd Artillery Brigade (half 1st Battery Company, 6th Light Company)', 18, { commander: 'Col. Vasily Glukhov' }),
  ]),
], { target: 10800 });

const ruIV = grp('ru-iv-corps', 'IV Infantry Corps', 'LG Count Alexander Osterman-Tolstoy', [
  grp('ru-iv-11div', '11th Division', 'MG Nikolay Bakhmetyev I', [
    ri('ru-iv-11div-1bde', '1st Brigade (Kexholm, Pernau)', 4, { commander: 'MG Pavel Choglokov' }),
    ri('ru-iv-11div-2bde', '2nd Brigade (Polotsk, Yeletsk)', 4, { commander: 'MG Vasily Laptev' }),
    ri('ru-iv-11div-3bde', '3rd Brigade (1st, 33rd Jäger)', 4, { commander: 'Col. Adam Bistrom II', ...J }),
    ra('ru-iv-11div-art', '11th Artillery Brigade (2nd Battery, 3rd Light, half 4th Light Company)', 30, { commander: 'Lt.Col. Alexander Maleyev I' }),
  ]),
  grp('ru-iv-23div', '23rd Division', 'MG Aleksey Bakhmetyev III', [
    ri('ru-iv-23div-1bde', '1st Brigade (Ekaterinburg, Rylsk)', 4, { commander: 'MG Prince Ivan Gurielov' }),
    ri('ru-iv-23div-2bde', '2nd Brigade (Kopor, 18th Jäger)', 4, { commander: 'MG Fedor Aleksopol' }),
    ra('ru-iv-23div-art', '44th Light Company, 23rd Artillery Brigade', 12, { commander: 'Capt. Berg' }),
  ]),
  ri('ru-iv-2cgbde', '2nd Combined Grenadier Brigade (converged grenadiers of the 11th, 17th and 23rd Divisions)', 2, {
    commander: 'Col. Sergey Ostrovsky',
  }),
], { target: 12000 });

const ruV = grp('ru-v-corps', 'V (Guard) Corps', 'LG Nikolay Lavrov', [
  grp('ru-v-gddiv', 'Guard Infantry Division', 'LG Nikolay Lavrov', [
    ri('ru-v-gddiv-1bde', '1st Brigade (Life Guard Preobrazhensky, Life Guard Semenovsky)', 6, { commander: 'MG Baron Grigory Rosen I', ...G }),
    grp('ru-v-gddiv-2bde', '2nd Brigade (Life Guard Izmailovsky, Life Guard Lithuanian)', 'Col. Matvey Khrapovitsky', [
      grp('ru-lg-izmailovsky', 'Life Guard Izmailovsky Regiment', 'Col. Matvey Khrapovitsky', [1, 2, 3].map((n) => ri(`ru-lg-izmailovsky-${n}`, `${n === 1 ? '1st' : n === 2 ? '2nd' : '3rd'} Battalion, Life Guard Izmailovsky`, 1, G)), { arm: 'infantry', ...G }),
      grp('ru-lg-lithuanian', 'Life Guard Lithuanian Regiment', 'Col. Ivan Udom II', [1, 2, 3].map((n) => ri(`ru-lg-lithuanian-${n}`, `${n === 1 ? '1st' : n === 2 ? '2nd' : '3rd'} Battalion, Life Guard Lithuanian`, 1, G)), { arm: 'infantry', ...G }),
    ], { arm: 'infantry', ...G }),
    grp('ru-v-gddiv-3bde', '3rd Brigade (Life Guard Jäger, Life Guard Finland)', 'Col. Karl Bistrom I', [
      grp('ru-lg-jager', 'Life Guard Jäger Regiment', 'Col. Karl Bistrom I', [
        ri('ru-lg-jager-1', '1st Battalion, Life Guard Jäger', 1, G),
        ri('ru-lg-jager-2', '2nd Battalion, Life Guard Jäger', 1, G),
        ri('ru-lg-jager-3', '3rd Battalion, Life Guard Jäger', 1, G),
      ], { arm: 'infantry', uniform: 'ru-jager' }),
      ri('ru-lg-finland', 'Life Guard Finland Regiment', 3, { commander: 'Col. Maxim Kryzhanovsky', ...G }),
    ], { arm: 'infantry', uniform: 'ru-guard' }),
    ra('ru-v-gddiv-art', 'Life Guard Artillery Brigade (1st, 2nd Battery, 1st, 2nd Light Companies, Guard Equipage guns)', 50, { commander: 'Col. Alexander Eyler' }),
  ]),
  ri('ru-v-1cgbde', '1st Combined Grenadier Brigade (converged grenadiers of the 1st Grenadier and 4th Divisions)', 4, {
    commander: 'Col. Prince Grigory Kantakuzen',
  }),
  grp('ru-v-1cuir', '1st Cuirassier Division', 'MG Nikolay Borozdin II', [
    rc('ru-v-1cuir-1bde', '1st Brigade (Chevalier Guard, Life Guard Horse)', 8, 'ru-cuirassier', { commander: 'MG Ivan Shevich' }),
    rc('ru-v-1cuir-2bde', '2nd Brigade (His Majesty’s, Her Majesty’s Leib-Cuirassiers, Astrakhan Cuirassiers)', 12, 'ru-cuirassier', {
      commander: 'MG Nikolay Borozdin II',
    }),
    ra('ru-v-1cuir-art', 'Life Guard Horse Artillery (1st, 2nd Horse Batteries)', 16, { commander: 'Col. Peter Kozen' }),
  ], { arm: 'cavalry', uniform: 'ru-cuirassier' }),
], { target: 17250, uniform: 'ru-guard' });

const ruVI = grp('ru-vi-corps', 'VI Infantry Corps', 'General Dmitry Dokhturov', [
  grp('ru-vi-7div', '7th Division', 'LG Peter Kaptsevich', [
    ri('ru-vi-7div-1bde', '1st Brigade (Moscow, Pskov)', 4, { commander: 'Col. Dmitry Lyapunov IV' }),
    ri('ru-vi-7div-2bde', '2nd Brigade (Libau, Sofia)', 4, { commander: 'Col. Aleksey Aigustov' }),
    ri('ru-vi-7div-3bde', '3rd Brigade (11th, 36th Jäger)', 4, { commander: 'Lt.Col. Nikanor Kashirinov', ...J }),
    ra('ru-vi-7div-art', '7th Artillery Brigade (7th Position, 12th and 13th Light Batteries)', 36, { commander: 'Lt.Col. Danil Devel' }),
  ]),
  grp('ru-vi-24div', '24th Division', 'MG Peter Likhachev I', [
    // the Kurgan battery's last garrison, by battalion for phase 4 (the 1st and 3rd field battalions of each regiment)
    grp('ru-vi-24div-1bde', '1st Brigade (Ufa, Shirvan)', 'MG Ivan Tsybulsky', [
      ri('ru-ufa-1', '1st Battalion, Ufa Infantry Regiment', 1),
      ri('ru-ufa-3', '3rd Battalion, Ufa Infantry Regiment', 1),
      ri('ru-shirvan-1', '1st Battalion, Shirvan Infantry Regiment', 1),
      ri('ru-shirvan-3', '3rd Battalion, Shirvan Infantry Regiment', 1),
    ], { arm: 'infantry' }),
    ri('ru-vi-24div-2bde', '2nd Brigade (Butyrsk, Tomsk)', 4, { commander: 'Col. Peter Denisyev' }),
    ri('ru-vi-24div-3bde', '3rd Brigade (19th, 40th Jäger)', 4, { commander: 'Col. Nikolay Vuich', ...J }),
    ra('ru-vi-24div-art', '24th Artillery Brigade (24th Battery, 45th and 46th Light Batteries)', 36, { commander: 'Lt.Col. Ivan Yefremov' }),
  ]),
], { target: 12500 });

const ru1Cav = grp('ru-1cav', 'I Reserve Cavalry Corps', 'LG Fedor Uvarov', [
  rc('ru-1cav-1bde', '1st Brigade (Life Guard Dragoons, Life Guard Uhlans)', 7, 'ru-dragoon', { commander: 'MG Anton Chalikov' }),
  {
    ...rc('ru-1cav-2bde', '2nd Brigade (Life Guard Hussars, Life Guard Cossacks, Black Sea Guard Cossack Sotnya)', 8, 'ru-hussar', {
      commander: 'MG Vasily Orlov-Denisov',
    }),
    w: 8 * RU_SQ + SOTNIA,
  },
  rc('ru-1cav-3bde', '3rd Brigade (Elisavetgrad Hussars, Nezhin Dragoons)', 12, 'ru-hussar', { commander: 'MG Aleksey Vsevolozhsky I' }),
  ra('ru-1cav-art', '2nd Horse Company, 1st Reserve Artillery Brigade', 12, { commander: 'Lt.Col. Peter Göring' }),
], { arm: 'cavalry', uniform: 'ru-dragoon' });

const ru2Cav = grp('ru-2cav', 'II Reserve Cavalry Corps', 'MG Baron Fedor Korf', [
  rc('ru-2cav-1bde', '1st Brigade (Moscow, Pskov Dragoons)', 8, 'ru-dragoon', { commander: 'Col. Nikolay Davydov' }),
  rc('ru-2cav-2bde', '2nd Brigade (Izyum Hussars, Polish Uhlans)', 16, 'ru-uhlan', { commander: 'MG Semen Panchulidzev II' }),
  ra('ru-2cav-art', '6th Horse Company, 2nd Reserve Artillery Brigade', 12, { commander: 'Lt.Col. Yakov Zakharzhevsky' }),
], { arm: 'cavalry', uniform: 'ru-dragoon' });

const ru3Cav = grp('ru-3cav', 'III Reserve Cavalry Corps', 'Col. Baron Cyprian Creitz (for Count Pahlen III, sick)', [
  rc('ru-3cav-1bde', '1st Brigade (Courland, Orenburg Dragoons)', 8, 'ru-dragoon', { commander: 'MG Stepan Dyatkov' }),
  rc('ru-3cav-2bde', '2nd Brigade (Irkutsk, Siberia Dragoons)', 8, 'ru-dragoon', { commander: 'Col. Baron Cyprian Creitz' }),
  rc('ru-3cav-3bde', '3rd Brigade (Mariupol, Sumy Hussars)', 16, 'ru-hussar', { commander: 'MG Ivan Dorokhov' }),
  ra('ru-3cav-art', '7th Horse Company, 3rd Reserve Artillery Brigade', 12, { commander: 'Col. Aleksey Nikitin' }),
], { arm: 'cavalry', uniform: 'ru-dragoon' });

const cos = (id: string, name: string, sotnias: number, o: Opt = {}): Spec => ({
  id,
  name,
  arm: 'cavalry',
  uniform: 'cossack',
  w: sotnias * SOTNIA,
  ...o,
});

const ruPlatov = grp('ru-platov', 'Cossack Corps', 'General of Cavalry Matvei Platov', [
  cos('ru-platov-sep', 'Separate regiments (Ataman, 1st Bug, 1st Bashkir, 1st Teptyar)', 22),
  cos('ru-platov-1bde', '1st Brigade (Andrianov II, Chernozubov VIII, Vlasov III, Perekop Tatar)', 20, { commander: 'Lt.Col. Maxim Vlasov III' }),
  cos('ru-platov-2bde', '2nd Brigade (Ilovaisky V, Grekov XVIII)', 10, { commander: 'MG Nikolay Ilovaisky V' }),
  cos('ru-platov-3bde', '3rd Brigade (Denisov VII, Zhirov)', 10, { commander: 'MG Vasily Denisov VII' }),
  cos('ru-platov-5bde', '5th Brigade (Kharitonov VII, Simferopol Tatar)', 10, { commander: 'MG Dmitri Kuteinikov II' }),
  ra('ru-platov-art', '2nd Don Cossack Horse Artillery', 12, { commander: 'Host starshina Peter Suvorov II', uniform: 'cossack' }),
], { target: 5600, arm: 'cavalry', uniform: 'cossack' });

const ru1Art = grp('ru-1wa-art', 'Reserve Artillery, 1st Western Army', 'MG Count Alexander Kutaisov', [
  ra('ru-1wa-art-1', '1st Artillery Brigade (1st, 2nd Light Companies)', 24),
  ra('ru-1wa-art-3', '3rd Artillery Brigade (5th Light Company)', 12),
  ra('ru-1wa-art-2res', '2nd Reserve Artillery Brigade (4th, 5th Horse, 29th, 30th Battery Companies)', 48),
  ra('ru-1wa-art-3res', '3rd Reserve Artillery Brigade (9th, 10th Horse Companies)', 24),
  ra('ru-1wa-art-4rep', '4th Replacement Artillery Brigade (22nd Horse Company)', 12),
], { arm: 'artillery', uniform: 'ru-artillery' });

const ru1WA = grp('ru-1wa', '1st Western Army', 'General Mikhail Barclay de Tolly', [ruII, ruIII, ruIV, ruV, ruVI, ru1Cav, ru2Cav, ru3Cav, ruPlatov, ru1Art], {
  target: 82400,
});

const ruVII = grp('ru-vii-corps', 'VII Infantry Corps', 'LG Nikolay Raevsky', [
  grp('ru-vii-12div', '12th Division', 'MG Illarion Vasilchikov I', [
    ri('ru-vii-12div-1bde', '1st Brigade (Narva, Smolensk)', 4, { commander: 'Lt.Col. Andrey Bogdanovsky' }),
    ri('ru-vii-12div-2bde', '2nd Brigade (New Ingermanland, Aleksopol)', 4, { commander: 'Col. Karl Pantzerbiter' }),
    ri('ru-vii-12div-3bde', '3rd Brigade (6th, 41st Jäger)', 4, { commander: 'Col. Andrey Glebov', ...J }),
  ]),
  grp('ru-vii-26div', '26th Division', 'MG Ivan Paskevich', [
    ri('ru-vii-26div-1bde', '1st Brigade (Nizhni Novgorod, Orel)', 4, { commander: 'Lt.Col. Nikolay Kadyshev' }),
    ri('ru-vii-26div-2bde', '2nd Brigade (Ladoga, Poltava)', 4, { commander: 'Col. Yeremei Savoini' }),
    ri('ru-vii-26div-3bde', '3rd Brigade (5th, 42nd Jäger)', 4, { commander: 'Col. Fedor Gogel I', ...J }),
    ra('ru-vii-26div-art', '26th Artillery Brigade (26th Battery, 47th Light Company)', 24, { commander: 'Lt.Col. Gustav Shulman II' }),
  ]),
], { target: 12500 });

const ruVIII = grp('ru-viii-corps', 'VIII Infantry Corps', 'LG Mikhail Borozdin I', [
  grp('ru-viii-2grdiv', '2nd Grenadier Division', 'MG Prince Karl of Mecklenburg-Schwerin', [
    ri('ru-viii-2grdiv-1bde', '1st Brigade (Kiev, Moscow Grenadiers)', 4, { commander: 'Col. Ivan Shatilov' }),
    ri('ru-viii-2grdiv-2bde', '2nd Brigade (Astrakhan, Fanagoria Grenadiers)', 4, { commander: 'Col. Ivan Buxhöwden' }),
    ri('ru-viii-2grdiv-3bde', '3rd Brigade (Siberia, Malorossia Grenadiers)', 4, { commander: 'Col. Dmitry Levin' }),
    ra('ru-viii-2grdiv-art', '2nd Artillery Brigade (11th Battery Company, 4 guns of the 21st Light Company)', 16, {
      commander: 'Col. Alexander Boguslavsky',
    }),
  ]),
  grp('ru-viii-27div', '27th Division', 'MG Dmitry Neverovsky', [
    grp('ru-viii-27div-1bde', '1st Brigade (Odessa, Tarnopol)', 'Col. Maxim Stavitsky II', [
      ruRegt('ru-odessa', 'Odessa Infantry Regiment', 'Lt.Col. Vasily Alekseyev'),
      ruRegt('ru-tarnopol', 'Tarnopol Infantry Regiment', 'Col. Adam Titov'),
    ], { arm: 'infantry' }),
    grp('ru-viii-27div-2bde', '2nd Brigade (Vilna, Simbirsk)', 'Col. Alexander Knyazhnin I', [
      ruRegt('ru-vilna', 'Vilna Infantry Regiment', 'Col. Alexander Guberti I'),
      ruRegt('ru-simbirsk', 'Simbirsk Infantry Regiment', 'Col. Pavel Lashkarev'),
    ], { arm: 'infantry' }),
    grp('ru-viii-27div-3bde', '3rd Brigade (49th, 50th Jäger)', 'Col. Alexey Voyeikov', [
      ruRegt('ru-49j', '49th Jäger Regiment', 'Col. Alexey Kologrivov', J),
      ruRegt('ru-50j', '50th Jäger Regiment', 'Col. Nikolay Nazimov', J),
    ], { arm: 'infantry', uniform: 'ru-jager' }),
    ra('ru-viii-27div-art', '32nd Battery Company, 3rd Reserve Artillery Brigade', 12, { commander: 'Lt.Col. Fedor Bellinshausen' }),
  ]),
  grp('ru-viii-2cgdiv', '2nd Combined Grenadier Division', 'MG Count Mikhail Vorontsov', [
    grp('ru-viii-2cgdiv-1bde', '1st Brigade (converged grenadiers of the 7th and 24th Divisions)', undefined, [
      ri('ru-cg-7-1', '1st Combined Grenadier Battalion, 7th Division', 1, { commander: 'Maj. Andrey Diedrich' }),
      ri('ru-cg-7-2', '2nd Combined Grenadier Battalion, 7th Division', 1, { commander: 'Maj. Ulyan Probst' }),
      ri('ru-cg-24-1', '1st Combined Grenadier Battalion, 24th Division', 1, { commander: 'Maj. Pavel Prigara II' }),
      ri('ru-cg-24-2', '2nd Combined Grenadier Battalion, 24th Division', 1, { commander: 'Maj. Anton Gebel' }),
    ], { arm: 'infantry' }),
    grp('ru-viii-2cgdiv-2bde', '2nd Brigade (converged grenadiers of the 2nd Grenadier, 12th, 26th and 27th Divisions)', undefined, [
      ri('ru-cg-2g-1', '1st Combined Grenadier Battalion, 2nd Grenadier Division', 1, { commander: 'Maj. Friberg' }),
      ri('ru-cg-2g-2', '2nd Combined Grenadier Battalion, 2nd Grenadier Division', 1, { commander: 'Maj. Isidor Manyukin II' }),
      ri('ru-cg-12-1', '1st Combined Grenadier Battalion, 12th Division', 1, { commander: 'Maj. Migai I' }),
      ri('ru-cg-12-2', '2nd Combined Grenadier Battalion, 12th Division', 1, { commander: 'Maj. Stepan Vrangel' }),
      ri('ru-cg-26-2', '2nd Combined Grenadier Battalion, 26th Division', 1, { commander: 'Maj. Ignatius Trubcheninov IV' }),
      ri('ru-cg-27-1', '1st Combined Grenadier Battalion, 27th Division', 1, { commander: 'Maj. Mikhail Karpov' }),
      ri('ru-cg-27-2', '2nd Combined Grenadier Battalion, 27th Division', 1, { commander: 'Maj. Grigori Fedorov I' }),
    ], { arm: 'infantry' }),
    ra('ru-viii-2cgdiv-art', '1st Don Horse Company', 12, { commander: 'Host starshina Peter Tatsyn IV' }),
  ]),
  ra('ru-viii-art', 'Artillery attached to VIII Corps (3rd and half 1st Battery Companies, 31st Battery Company)', 30, {
    commander: 'Lt.Col. Karl Taube',
  }),
], { target: 17000 });

const ru2Cuir = grp('ru-2cuir', '2nd Cuirassier Division', 'MG Ilya Duka II', [
  rc('ru-2cuir-1bde', '1st Brigade (Ekaterinoslav, Military Order Cuirassiers)', 8, 'ru-cuirassier', { commander: 'MG Nikolay Kretov' }),
  rc('ru-2cuir-2bde', '2nd Brigade (Glukhov, Malorossia, Novgorod Cuirassiers)', 12, 'ru-cuirassier', { commander: 'Col. Mikhail Tolbuzin I' }),
], { arm: 'cavalry', uniform: 'ru-cuirassier' });

const ru4Cav = grp('ru-4cav', 'IV Reserve Cavalry Corps', 'MG Count Karl Sievers I', [
  rc('ru-4cav-1bde', '1st Brigade (Kharkov, Chernigov Dragoons)', 8, 'ru-dragoon', { commander: 'MG Ivan Panchulidzev I' }),
  rc('ru-4cav-2bde', '2nd Brigade (Kiev, Novorossia Dragoons)', 8, 'ru-dragoon', { commander: 'Col. Yegor Emmanuel' }),
  rc('ru-4cav-3bde', '3rd Brigade (Akhtyrka Hussars, Lithuanian Uhlans)', 16, 'ru-hussar', { commander: 'Col. Dmitry Vasilchikov II' }),
  ra('ru-4cav-art', '8th Horse Company, 3rd Reserve Artillery Brigade', 12, { commander: 'Lt.Col. Zakhar Shusherin' }),
], { target: 4300, arm: 'cavalry', uniform: 'ru-dragoon' });

const ru2Art = grp('ru-2wa-art', 'Artillery Reserve, 2nd Western Army', 'MG Baron Karl Löwenstern', [
  ra('ru-2wa-art-12', '12th Artillery Brigade (12th Battery, 22nd and 23rd Light Companies)', 36, { commander: 'Lt.Col. Yakov Sablin' }),
  ra('ru-2wa-art-2', '2nd Artillery Brigade (20th Light, 21st Light Companies)', 20),
  ra('ru-2wa-art-23', '23rd Battery Company, 23rd Artillery Brigade', 12, { commander: 'Lt.Col. Lavr Gulevich' }),
  ra('ru-2wa-art-26', '48th Light Company, 26th Artillery Brigade', 12, { commander: 'Lt.Col. Peter Eriks' }),
], { arm: 'artillery', uniform: 'ru-artillery' });

const ru2WA = grp('ru-2wa', '2nd Western Army', 'General Prince Peter Bagration', [
  ruVII,
  ruVIII,
  ru2Cuir,
  ru4Cav,
  cos('ru-karpov', 'Cossacks of the 2nd Western Army (eight Don regiments)', 40, { commander: 'MG Akim Karpov II', men: 3000, w: undefined }),
  ru2Art,
], { target: 41000 });

const ruMoscow = grp('ru-opol-moscow', 'Moscow Opolchenie', 'LG Count Irakly Morkov', [
  ri('ru-opol-moscow-1div', '1st Division (1st Jäger, 4th and 6th Dismounted Cossack Regiments)', 12),
  ri('ru-opol-moscow-2div', '2nd Division (7th Dismounted Cossack Regiment)', 4),
  ri('ru-opol-moscow-3div', '3rd Division (2nd, 3rd Jäger, 1st and 3rd Dismounted Cossack Regiments)', 16, { commander: 'MG Fedor Talyzin I' }),
  ri('ru-opol-moscow-uezd', 'Militia of the Vereya and Volokolamsk uezds', 2, { men: 946, w: undefined }),
], { target: 21694 + 946, uniform: 'ru-opolchenie' });

const ruArmy = grp(
  'ru-army',
  'Russian Army (1st and 2nd Western Armies)',
  'General Mikhail Golenishchev-Kutuzov',
  [
    ru1WA,
    ru2WA,
    ruMoscow,
    // 12,530 on the rolls, of whom up to 2,000 were left near Mozhaisk.
    ri('ru-opol-smolensk', 'Smolensk Opolchenie (eleven uezd contingents)', 23, {
      commander: 'LG Nikolay Lebedev',
      uniform: 'ru-opolchenie',
      w: 12530 - 2000,
    }),
  ],
  { nation: 'Russia', arm: 'infantry', uniform: 'ru', refs: [...RU_REFS, 'mikaberidze', 'wp-borodino'] },
);

// =====================================================================================
// Resolution
// =====================================================================================

const estimated: { side: string; id: string; men: number }[] = [];

function freeLeaves(s: Spec, fixed: { n: number }, out: Spec[]): void {
  for (const c of s.children ?? []) {
    if (c.target != null) fixed.n += c.target;
    else if (c.children) freeLeaves(c, fixed, out);
    else if (c.men != null) fixed.n += c.men;
    else if (c.w != null) out.push(c);
    else throw new Error(`${c.id}: leaf has neither men nor w`);
  }
}

/** Post-order: scale estimated leaves under each `target` so the subtree sums to it. */
function applyTargets(s: Spec): void {
  for (const c of s.children ?? []) applyTargets(c);
  if (s.target == null) return;
  if (!s.children) throw new Error(`${s.id}: target on a leaf`);
  const fixed = { n: 0 };
  const free: Spec[] = [];
  freeLeaves(s, fixed, free);
  const left = s.target - fixed.n;
  if (free.length === 0) {
    if (left !== 0) throw new Error(`${s.id}: documented children ${fixed.n} != target ${s.target}`);
    return;
  }
  if (left <= 0) throw new Error(`${s.id}: documented children ${fixed.n} exceed target ${s.target}`);
  const W = free.reduce((a, c) => a + (c.w ?? 0), 0);
  for (const c of free) c.men = Math.max(5, Math.round(((c.w ?? 0) * left) / W / 5) * 5);
  const diff = left - free.reduce((a, c) => a + (c.men ?? 0), 0);
  const big = free.reduce((a, c) => ((c.men ?? 0) > (a.men ?? 0) ? c : a));
  big.men = (big.men ?? 0) + diff;
  for (const c of free) c.w = undefined; // mark resolved
  for (const c of free) (c as Spec & { est?: boolean }).est = true;
}

interface Inherit {
  nation: string;
  side: string;
  arm: Arm;
  uniform: string;
  refs: string[];
}

function emit(s: Spec, p: Inherit): OobNode {
  const nation = s.nation ?? p.nation;
  const arm = s.arm ?? p.arm;
  const uniform = s.uniform ?? p.uniform;
  const refs = s.refs ?? p.refs;
  const ctx: Inherit = { nation, side: p.side, arm, uniform, refs };
  const node: OobNode = { id: s.id, name: s.name, nation, side: p.side, arm, uniform, men: 0, sourceRefs: refs };
  if (s.commander) node.commander = s.commander;
  if (s.children) {
    const kids = s.children.map((c) => emit(c, ctx));
    node.men = kids.reduce((a, k) => a + k.men, 0);
    const guns = kids.reduce((a, k) => a + (k.guns ?? 0), 0);
    if (guns > 0) node.guns = guns;
    if (s.target != null && node.men !== s.target) throw new Error(`${s.id}: sum ${node.men} != target ${s.target}`);
    node.children = kids;
  } else {
    const est = (s as Spec & { est?: boolean }).est || (s.men == null && s.w != null);
    node.men = s.men ?? Math.round(s.w ?? 0);
    if (s.guns) node.guns = s.guns;
    if (est) estimated.push({ side: p.side, id: s.id, men: node.men });
  }
  // Key order as in Waterloo's oob.json.
  const { id, name, commander, side, men, guns, sourceRefs, children } = node;
  return {
    id,
    name,
    ...(commander ? { commander } : {}),
    nation: node.nation,
    side,
    arm: node.arm,
    uniform: node.uniform,
    men,
    ...(guns ? { guns } : {}),
    sourceRefs,
    ...(children ? { children } : {}),
  };
}

applyTargets(frArmy);
applyTargets(ruArmy);
const oob: OobNode[] = [
  emit(frArmy, { nation: 'France', side: 'fr', arm: 'infantry', uniform: 'fr-line', refs: FR_REFS }),
  emit(ruArmy, { nation: 'Russia', side: 'ru', arm: 'infantry', uniform: 'ru', refs: RU_REFS }),
];

const out = join(import.meta.dirname, '..', '..', '..', 'public', 'battles', 'borodino', 'oob.json');
writeFileSync(out, JSON.stringify(oob, null, 2) + '\n');

for (const root of oob) {
  console.log(`${root.side}: ${root.men} men, ${root.guns ?? 0} guns`);
  for (const c of root.children ?? []) console.log(`  ${c.id.padEnd(18)} ${String(c.men).padStart(6)} men ${String(c.guns ?? 0).padStart(4)} guns`);
}
console.log(`\n${estimated.length} leaves with estimated strength:`);
for (const e of estimated) console.log(`  ${e.side} ${e.id} ${e.men}`);
console.log(`wrote ${out}`);
