/**
 * Austerlitz order of battle generator.
 *
 *   npx tsx tools/data/austerlitz/oob.ts
 *
 * Writes public/battles/austerlitz/oob.json and prints the totals per belligerent and the list of
 * nodes whose strength is estimated. Parent men and guns are the sums of their children.
 *
 * Sources (ids in battle.json):
 * - nafziger-805lci: French regimental strengths (after Alombert & Colin) and the brigading of
 *   I, III, IV (Legrand) and the reserve cavalry.
 * - nafziger-805lcj: Allied regimental strengths where given, and the brigading of columns 1–3.
 * - wp-austerlitz-oob: formation totals after Duffy (1977) and Smith (1998); brigading of
 *   Saint-Hilaire, Vandamme, Suchet, Caffarelli and the Allied 4th and 5th columns; Austrian
 *   battalion strengths of the 4th column and Kienmayer's corps; artillery batteries.
 * - stutterheim: the column organisation on 2 December (battalion counts, Cossacks with columns 1–2).
 * - millar-ns: the range of Allied totals (73,200–85,400 men, 278–334 guns), used as a check only.
 *
 * Structure:
 * - Brigade level everywhere (Russian and Austrian brigades; the Russian Guard by regiment).
 * - Battalion or regiment level at the flashpoints: Telnitz and Sokolnitz (3e Ligne, 26e Léger,
 *   Tirailleurs du Pô, Tirailleurs corses; the Russian regiments of columns 1–3; Kienmayer's Grenzer),
 *   the Pratzen (4e Ligne, 10e Léger, 36e Ligne) and the Guard cavalry clash (Chevaliers Gardes,
 *   Life Guard Horse; Chasseurs à cheval and Mamelukes of the Guard).
 * - The Allied columns were mixed Russian and Austrian. A unit's `side` is its nation, and the
 *   forces bar sums top-level nodes per side, so the Allies are two top-level armies: the Russian
 *   army (Guard, Bagration, columns 1–3, the Russian halves of columns 4 and 5, the Cossacks with
 *   Kienmayer) and the Austrian army (Kienmayer, the Austrian halves of columns 4 and 5, the horse
 *   battery with Bagration). Node names say which column each belongs to.
 * - Artillery crews are estimated at 20 men a gun (10 a gun for Russian and Austrian battalion guns)
 *   where the sources give guns but no men.
 *
 * Uniform keys without an exact match: Mamelukes → fr-light-cav; Gendarmes d'élite and the 1805
 * carabiniers (blue coat, bearskin, no cuirass) → fr-guard-cav; Tirailleurs du Pô and corses →
 * fr-line; Archduke John dragoons (white coat, no cuirass) → au-cuirassier; Vienna Jäger → au;
 * Russian grenadier regiments → ru; Russian Guard cavalry (white kolet) → ru-cuirassier.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Arm, OobNode } from '../../../src/data/schema';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');
const OUT = resolve(ROOT, 'public/battles/austerlitz/oob.json');

interface Opts {
  commander?: string;
  nation?: string;
  arm?: Arm;
  uniform?: string;
  men?: number;
  guns?: number;
  refs?: string[];
  /** Why the strength is estimated; listed in the generator's report. */
  est?: string;
}

interface SideDefaults {
  side: string;
  nation: string;
  arm: Arm;
  uniform: string;
  refs: string[];
}

const estimated: string[] = [];

function sideFactory(d: SideDefaults) {
  return (id: string, name: string, o: Opts, kids?: OobNode[]): OobNode => {
    const men = o.men ?? (kids ?? []).reduce((a, c) => a + c.men, 0);
    const kidGuns = (kids ?? []).reduce((a, c) => a + (c.guns ?? 0), 0);
    const guns = o.guns ?? (kidGuns > 0 ? kidGuns : undefined);
    if (!kids?.length && o.men === undefined) throw new Error(`${id}: leaf without men`);
    if (o.est) estimated.push(`${id} (${men}): ${o.est}`);
    const node: OobNode = {
      id,
      name,
      ...(o.commander ? { commander: o.commander } : {}),
      nation: o.nation ?? d.nation,
      side: d.side,
      arm: o.arm ?? d.arm,
      uniform: o.uniform ?? d.uniform,
      men,
      ...(guns !== undefined ? { guns } : {}),
      sourceRefs: o.refs ?? d.refs,
      ...(kids?.length ? { children: kids } : {}),
    };
    return node;
  };
}

const NF = 'nafziger-805lci';
const NA = 'nafziger-805lcj';
const WP = 'wp-austerlitz-oob';
const ST = 'stutterheim';

// ---------------------------------------------------------------- French

const F = sideFactory({ side: 'fr', nation: 'France', arm: 'infantry', uniform: 'fr-line', refs: [NF, WP] });
const fCav = (id: string, name: string, o: Opts, kids?: OobNode[]) =>
  F(id, name, { arm: 'cavalry', uniform: 'fr-light-cav', ...o }, kids);
const fArt = (id: string, name: string, o: Opts) => F(id, name, { arm: 'artillery', uniform: 'fr-artillery', ...o });
/** Two field battalions of a regiment, the regiment's strength split evenly (estimated split). */
const fBns = (pre: string, reg: string, men: number, uniform = 'fr-line') => {
  const half = Math.round(men / 2);
  return [
    F(`${pre}-1`, `I/${reg}`, { men: half, uniform, refs: [NF], est: `half of ${reg} (${men}, Nafziger)` }),
    F(`${pre}-2`, `II/${reg}`, { men: men - half, uniform, refs: [NF], est: `half of ${reg} (${men}, Nafziger)` }),
  ];
};

const frGuard = F('fr-guard', 'Imperial Guard', { commander: 'Maréchal Bessières', uniform: 'fr-guard', refs: [NF, WP] }, [
  F('fr-guard-hulin', 'Brigade Hulin (Grenadiers à pied, 2 bns)', {
    commander: 'GdB Hulin', uniform: 'fr-guard', men: 1650, est: 'Guard total 5,500 (WP) less the documented cavalry',
  }),
  F('fr-guard-soules', 'Brigade Soulès (Chasseurs à pied, 2 bns)', {
    commander: 'GdB Soulès', uniform: 'fr-guard', men: 1450, est: 'Guard total 5,500 (WP) less the documented cavalry',
  }),
  F('fr-guard-lecchi', 'Italian Royal Guard (Grenadiers and Vélites)', {
    commander: 'GdB Lecchi', nation: 'Italy', uniform: 'it', men: 800, est: 'no strength in the sources',
  }),
  fCav('fr-guard-ordener', 'Grenadiers à cheval de la Garde', { commander: 'GdB Ordener', uniform: 'fr-guard-cav', men: 600, refs: [NF] }),
  fCav('fr-guard-morland', 'Chasseurs à cheval and Mamelukes of the Guard', { commander: 'Col. Morland (charge led by GdB Rapp)', refs: [NF, WP] }, [
    fCav('fr-guard-chasseurs', 'Chasseurs à cheval de la Garde', { commander: 'Col. Morland', men: 376, refs: [NF] }),
    fCav('fr-guard-mamelukes', 'Mamelukes de la Garde', { men: 50, refs: [NF, WP], est: 'one company; no strength in the sources' }),
  ]),
  fCav('fr-guard-gendarmes', "Gendarmes d'élite", { commander: 'GdB Savary', uniform: 'fr-guard-cav', men: 150, est: 'no strength in the sources' }),
  fArt('fr-guard-art', 'Guard foot and horse artillery', { guns: 24, men: 400, refs: [NF, WP], est: 'crews at ~17 a gun' }),
]);

const frI = F('fr-i-corps', 'I Corps', { commander: 'Maréchal Bernadotte', refs: [NF, WP] }, [
  F('fr-i-rivaud', '1st Division', { commander: 'GdD Rivaud de la Raffinière' }, [
    F('fr-i-rivaud-1bde', 'Brigade Dumoulin (8e, 45e Ligne)', { commander: 'GdB Dumoulin', men: 1858 + 1603, refs: [NF] }),
    F('fr-i-rivaud-2bde', 'Brigade Pacthod (54e Ligne)', { commander: 'GdB Pacthod', men: 1614, refs: [NF] }),
    fArt('fr-i-rivaud-art', '1st Division artillery and train', { men: 111 + 80, guns: 8, refs: [NF], est: 'guns: I Corps 24 guns (WP) split 8/8/8' }),
  ]),
  F('fr-i-drouet', '2nd Division', { commander: "GdD Drouet d'Erlon" }, [
    F('fr-i-drouet-1bde', 'Brigade Werlé (27e Léger)', { commander: 'GdB Werlé', men: 2069, refs: [NF] }),
    F('fr-i-drouet-2bde', 'Brigade Frère (94e, 95e Ligne)', { commander: 'GdB Frère', men: 1814 + 1903, refs: [NF] }),
    fArt('fr-i-drouet-art', '2nd Division artillery and train', { men: 118 + 111, guns: 8, refs: [NF], est: 'guns: I Corps 24 guns (WP) split 8/8/8' }),
  ]),
  fArt('fr-i-art', 'I Corps artillery reserve (8e Foot, 3e Horse)', { men: 160, guns: 8, est: 'I Corps 24 guns (WP) less the divisional companies; crews at 20 a gun' }),
]);

/** Friant's division after the march from Vienna: III Corps 4,300 incl. 830 cavalry (WP). */
const FRIANT_SCALE = 0.5;
const friant = (men: number) => Math.round(men * FRIANT_SCALE);
const FRIANT_EST = "Nafziger's return halved to WP's 3,470 present after the forced march";
const frIII = F('fr-iii-corps', 'III Corps (Friant and Bourcier)', { commander: 'Maréchal Davout', refs: [NF, WP] }, [
  F('fr-iii-friant', '2nd Division', { commander: 'GdD Friant' }, [
    F('fr-iii-friant-1bde', 'Brigade Kister (15e Léger, 33e Ligne)', { commander: 'GdB Kister', men: friant(754 + 1214), est: FRIANT_EST }),
    F('fr-iii-friant-2bde', 'Brigade Lochet (48e, 111e Ligne)', { commander: 'GdB Lochet', men: friant(1365 + 1440), est: FRIANT_EST }),
    F('fr-iii-friant-3bde', 'Brigade Heudelet (108e Ligne)', { commander: 'GdB Heudelet', men: friant(1637), est: FRIANT_EST }),
    fArt('fr-iii-friant-art', '2nd Division artillery and train', { men: 161 + 101, guns: 9, refs: [NF] }),
  ]),
  fCav('fr-iii-bourcier', '4th Dragoon Division', { commander: 'GdD Bourcier', uniform: 'fr-dragoon' }, [
    fCav('fr-iii-bourcier-1bde', 'Brigade Laplanche (15e, 17e, 18e Dragons)', { commander: 'GdB Laplanche', uniform: 'fr-dragoon', men: 385 + 474 + 553, refs: [NF] }),
    fCav('fr-iii-bourcier-2bde', 'Brigade Sahuc (19e, 25e, 28e Dragons)', { commander: 'GdB Sahuc', uniform: 'fr-dragoon', men: 408 + 396 + 365, refs: [NF] }),
    fArt('fr-iii-bourcier-art', '4th Dragoon Division horse artillery', { men: 81, guns: 3, refs: [NF], est: 'guns: III Corps 12 guns (WP) less Friant 9' }),
  ]),
]);

const frIV = F('fr-iv-corps', 'IV Corps', { commander: 'Maréchal Soult', refs: [NF, WP] }, [
  F('fr-iv-sthilaire', '1st Division', { commander: 'GdD Saint-Hilaire' }, [
    F('fr-iv-sthilaire-1bde', 'Brigade Morand (10e Léger)', { commander: 'GdB Morand', refs: [NF, WP] }, fBns('fr-iv-10leg', '10e Léger', 1488)),
    F('fr-iv-sthilaire-2bde', 'Brigade Thiébault (14e, 36e Ligne)', { commander: 'GdB Thiébault', refs: [NF, WP] }, [
      F('fr-iv-14lig', '14e Ligne', { men: 1551, refs: [NF] }),
      ...fBns('fr-iv-36lig', '36e Ligne', 1486),
    ]),
    F('fr-iv-sthilaire-3bde', 'Brigade Varé (43e, 55e Ligne)', { commander: 'GdB Varé', men: 1598 + 1709 }),
    fArt('fr-iv-sthilaire-art', '1st Division artillery and train', { men: 120 + 108, guns: 6, refs: [NF] }),
  ]),
  F('fr-iv-vandamme', '2nd Division', { commander: 'GdD Vandamme' }, [
    F('fr-iv-vandamme-1bde', 'Brigade Schiner (24e Léger)', { commander: 'GdB Schiner', men: 1291 }),
    F('fr-iv-vandamme-2bde', 'Brigade Ferey (4e, 28e Ligne)', { commander: 'GdB Ferey', refs: [NF, WP] }, [
      ...fBns('fr-iv-4lig', '4e Ligne', 1658),
      F('fr-iv-28lig', '28e Ligne', { men: 1599, refs: [NF] }),
    ]),
    F('fr-iv-vandamme-3bde', 'Brigade Candras (46e, 57e Ligne)', { commander: 'GdB Candras', men: 1350 + 1743 }),
    fArt('fr-iv-vandamme-art', '2nd Division artillery and train', { men: 117 + 132, guns: 8, refs: [NF], est: 'guns: IV Corps 35 guns (WP) split' }),
  ]),
  F('fr-iv-legrand', '3rd Division', { commander: 'GdD Legrand', refs: [NF, WP] }, [
    F('fr-iv-legrand-1bde', 'Brigade Merle (26e Léger, Tirailleurs corses)', { commander: 'GdB Merle', refs: [NF] }, [
      ...fBns('fr-iv-26leg', '26e Léger', 1564),
      F('fr-iv-tir-corses', 'Tirailleurs corses', { men: 519, refs: [NF, WP] }),
    ]),
    F('fr-iv-legrand-2bde', 'Brigade Féry (Tirailleurs du Pô, 3e Ligne)', { commander: 'GdB Féry', refs: [NF] }, [
      F('fr-iv-tir-po', 'Tirailleurs du Pô', { men: 308, refs: [NF, WP] }),
      ...fBns('fr-iv-3lig', '3e Ligne', 1644),
    ]),
    F('fr-iv-legrand-3bde', 'Brigade Levasseur (18e, 75e Ligne)', { commander: 'GdB Levasseur', men: 1402 + 1688, refs: [NF] }),
    fArt('fr-iv-legrand-art', '3rd Division artillery and train', { men: 220, guns: 6, refs: [NF], est: 'guns: IV Corps 35 guns (WP) split' }),
  ]),
  fCav('fr-iv-margaron', 'Light Cavalry Brigade (8e Hussards, 11e, 26e Chasseurs à cheval)', { commander: 'GdB Margaron', men: 308 + 256 + 341 }),
  fArt('fr-iv-art', 'IV Corps artillery reserve (5e Foot, 4/5e Horse)', { men: 300, guns: 15, est: 'IV Corps 35 guns (WP) less the divisional companies; crews at 20 a gun' }),
]);

const frV = F('fr-v-corps', 'V Corps', { commander: 'Maréchal Lannes', refs: [NF, WP] }, [
  F('fr-v-suchet', '3rd Division', { commander: 'GdD Suchet' }, [
    F('fr-v-suchet-1bde', 'Brigade Claparède (17e Léger)', { commander: 'GdB Claparède', men: 1412 }),
    F('fr-v-suchet-2bde', 'Brigade Beker (34e, 40e Ligne)', { commander: 'GdB Beker', men: 1812 + 1428 }),
    F('fr-v-suchet-3bde', 'Brigade Valhubert (64e, 88e Ligne)', { commander: 'GdB Valhubert', men: 1140 + 1596 }),
    fArt('fr-v-suchet-art', '3rd Division artillery and train', { men: 121 + 134, guns: 8, refs: [NF], est: 'guns: V Corps 20 guns (WP) split' }),
  ]),
  F('fr-v-caffarelli', '1st Division (from III Corps)', { commander: 'GdD Caffarelli' }, [
    F('fr-v-caffarelli-1bde', 'Brigade Eppler (13e Léger)', { commander: 'GdB Eppler', men: 1407 }),
    F('fr-v-caffarelli-2bde', 'Brigade Demont (17e, 30e Ligne)', { commander: 'GdB Demont', men: 1661 + 1372 }),
    F('fr-v-caffarelli-3bde', 'Brigade Debilly (51e, 61e Ligne)', { commander: 'GdB Debilly', men: 1278 + 1206 }),
    fArt('fr-v-caffarelli-art', '1st Division artillery and train', { men: 89 + 102, guns: 6, refs: [NF], est: 'guns: V Corps 20 guns (WP) split' }),
  ]),
  fCav('fr-v-treilhard', 'Light Cavalry Brigade (9e, 10e Hussards)', { commander: 'GdB Treilhard', men: 227 + 179, refs: [NF] }),
  fArt('fr-v-art', 'V Corps artillery reserve (1er Foot, 4/6e Horse)', { men: 120, guns: 6, est: 'V Corps 20 guns (WP) less the divisional companies; crews at 20 a gun' }),
]);

const GREN_EST = "division 5,700 (WP) split by regiments (two 2-bn regiments a brigade, one in Ruffin's)";
const frGren = F('fr-grenadiers', 'Grenadier Division (Oudinot)', { commander: 'GdD Duroc (Oudinot convalescent)', refs: [WP, NF] }, [
  F('fr-gren-1bde', 'Brigade Laplanche-Morthières (1st, 2nd Grenadier Regiments)', { commander: 'GdB Laplanche-Morthières', men: 2280, est: GREN_EST }),
  F('fr-gren-2bde', 'Brigade Dupas (3rd, 4th Grenadier Regiments)', { commander: 'GdB Dupas', men: 2280, est: GREN_EST }),
  F('fr-gren-3bde', 'Brigade Ruffin (5th Grenadier Regiment)', { commander: 'GdB Ruffin', men: 1140, est: GREN_EST }),
]);

const CAV_ART_EST = 'reserve cavalry 24 guns: 6 a division; crews at ~14 a gun';
const frCav = fCav('fr-cav-reserve', 'Cavalry Reserve', { commander: 'Maréchal Murat', uniform: 'fr-cuirassier', refs: [NF, WP] }, [
  fCav('fr-cav-nansouty', '1st Heavy Cavalry Division', { commander: 'GdD Nansouty', uniform: 'fr-cuirassier' }, [
    fCav('fr-cav-nansouty-1bde', 'Brigade Piston (1er, 2e Carabiniers)', { commander: 'GdB Piston', uniform: 'fr-guard-cav', men: 205 + 181, refs: [NF, WP] }),
    fCav('fr-cav-nansouty-2bde', 'Brigade La Houssaye (2e, 9e Cuirassiers)', { commander: 'GdB La Houssaye', uniform: 'fr-cuirassier', men: 304 + 280, refs: [NF, WP] }),
    fCav('fr-cav-nansouty-3bde', 'Brigade Saint-Germain (3e, 12e Cuirassiers)', { commander: 'GdB Saint-Germain', uniform: 'fr-cuirassier', men: 333 + 277, refs: [NF, WP] }),
    fArt('fr-cav-nansouty-art', '1st Heavy Division horse artillery', { men: 92, guns: 6, refs: [NF, WP], est: CAV_ART_EST }),
  ]),
  fCav('fr-cav-hautpoul', '2nd Heavy Cavalry Division', { commander: "GdD d'Hautpoul", uniform: 'fr-cuirassier' }, [
    fCav('fr-cav-hautpoul-1bde', 'Brigade Noirot (1er, 5e Cuirassiers)', { commander: 'Col. Noirot', uniform: 'fr-cuirassier', men: 388 + 375, refs: [NF, WP] }),
    fCav('fr-cav-hautpoul-2bde', 'Brigade Saint-Sulpice (10e, 11e Cuirassiers)', { commander: 'GdB Saint-Sulpice', uniform: 'fr-cuirassier', men: 254 + 327, refs: [NF, WP] }),
    fArt('fr-cav-hautpoul-art', '2nd Heavy Division horse artillery and train', { men: 42 + 41, guns: 6, refs: [NF, WP], est: CAV_ART_EST }),
  ]),
  fCav('fr-cav-walther', '2nd Dragoon Division', { commander: 'GdD Walther', uniform: 'fr-dragoon' }, [
    fCav('fr-cav-walther-1bde', 'Brigade Sébastiani (3e, 6e Dragons)', { commander: 'GdB Sébastiani', uniform: 'fr-dragoon', men: 193 + 164 }),
    fCav('fr-cav-walther-2bde', 'Brigade Roget (10e, 11e Dragons)', { commander: 'GdB Roget', uniform: 'fr-dragoon', men: 246 + 214 }),
    fCav('fr-cav-walther-3bde', 'Brigade Boussart (13e, 22e Dragons)', { commander: 'GdB Boussart', uniform: 'fr-dragoon', men: 271 + 167 }),
    fArt('fr-cav-walther-art', '2nd Dragoon Division horse artillery', { men: 80, guns: 6, refs: [WP], est: CAV_ART_EST }),
  ]),
  fCav('fr-cav-beaumont', '3rd Dragoon Division', { commander: 'GdD Beaumont', uniform: 'fr-dragoon' }, [
    fCav('fr-cav-beaumont-1bde', 'Brigade Boyé (5e, 8e, 9e Dragons)', { commander: 'GdB Boyé', uniform: 'fr-dragoon', men: 264 + 295 + 292 }),
    fCav('fr-cav-beaumont-2bde', 'Brigade Scalfort (12e, 16e Dragons)', { commander: 'GdB Scalfort', uniform: 'fr-dragoon', men: 312 + 258 }),
    fArt('fr-cav-beaumont-art', '3rd Dragoon Division horse artillery', { men: 80, guns: 6, refs: [WP], est: CAV_ART_EST }),
  ]),
  fCav('fr-cav-kellermann', 'Light Cavalry Division (from I Corps)', { commander: 'GdD Kellermann' }, [
    fCav('fr-cav-kellermann-1bde', 'Brigade Marisy (2e, 5e Hussards)', { commander: 'GdB Marisy', men: 328 + 342 }),
    fCav('fr-cav-kellermann-2bde', 'Brigade Picard (4e Hussards, 5e Chasseurs à cheval)', { commander: 'GdB Picard', men: 280 + 317 }),
  ]),
  fCav('fr-cav-milhaud', 'Light Cavalry Brigade (16e, 22e Chasseurs à cheval)', { commander: 'GdB Milhaud', men: 320 + 234 }),
]);

const frArmy = F('fr-army', 'Grande Armée', { commander: 'Emperor Napoleon I', refs: [NF, WP] }, [
  frGuard, frI, frIII, frIV, frV, frGren, frCav,
]);

// ---------------------------------------------------------------- Russian

const R = sideFactory({ side: 'ru', nation: 'Russia', arm: 'infantry', uniform: 'ru', refs: [NA, WP] });
const rJ = (id: string, name: string, o: Opts) => R(id, name, { uniform: 'ru-jager', ...o });
const rCav = (id: string, name: string, o: Opts, kids?: OobNode[]) => R(id, name, { arm: 'cavalry', uniform: 'ru-dragoon', ...o }, kids);
const rArt = (id: string, name: string, o: Opts) => R(id, name, { arm: 'artillery', uniform: 'ru-artillery', ...o });
const PION = (id: string, men: number, refs = [NA]) => R(id, 'Pioneer company', { men, refs });

const ruGuard = R('ru-guard', 'Imperial Guard (Reserve)', { commander: 'Grand Duke Constantine', uniform: 'ru-guard', refs: [NA, WP, ST] }, [
  R('ru-guard-inf', 'Guard Infantry', { commander: 'Lt-Gen Maliutin; Maj-Gen Depreradovich I', uniform: 'ru-guard' }, [
    R('ru-guard-preob', 'Preobrazhensky Life Guard Regiment (2 bns)', { uniform: 'ru-guard', men: 1500 }),
    R('ru-guard-semen', 'Semenovsky Life Guard Regiment (2 bns)', { uniform: 'ru-guard', men: 1400 }),
    R('ru-guard-izmail', 'Izmailovsky Life Guard Regiment (2 bns)', {
      uniform: 'ru-guard', men: 1130, est: "Nafziger 1,000, raised so the Guard infantry is WP's 6,730",
    }),
    rJ('ru-guard-jager', 'Life Guard Jäger Battalion', { men: 300 }),
    R('ru-guard-leibgren', 'Leib-Grenadier Regiment (3 bns)', { commander: 'Maj-Gen Lobanov', men: 2300 }),
    PION('ru-guard-pion', 100, [NA, WP]),
  ]),
  rCav('ru-guard-cav', 'Guard Cavalry', { commander: 'Lt-Gen Kologrivov', uniform: 'ru-cuirassier' }, [
    rCav('ru-guard-cav-1bde', 'Brigade Jankovich (Chevaliers Gardes, Life Guard Horse)', { commander: 'Maj-Gen Jankovich', uniform: 'ru-cuirassier' }, [
      rCav('ru-guard-chevaliers', 'Chevalier Guard Regiment (5 sqns)', { commander: 'Prince Repnin-Volkonsky (charge)', uniform: 'ru-cuirassier', men: 800 }),
      rCav('ru-guard-lghorse', 'Life Guard Horse Regiment (5 sqns)', { uniform: 'ru-cuirassier', men: 1000 }),
    ]),
    rCav('ru-guard-cav-2bde', 'Brigade Depreradovich II (Life Guard Hussars, Life Guard Cossacks)', { commander: 'Maj-Gen Depreradovich II', uniform: 'ru-hussar' }, [
      rCav('ru-guard-lghussar', 'Life Guard Hussar Regiment (5 sqns)', { uniform: 'ru-hussar', men: 800 }),
      rCav('ru-guard-lgcossack', 'Life Guard Cossack Regiment', { uniform: 'cossack', men: 300, refs: [WP], est: 'not in Nafziger; WP gives no strength' }),
    ]),
  ]),
  rArt('ru-guard-art', 'Guard artillery (heavy bty No. 1, two light btys, horse bty No. 1)', { men: 800, guns: 40, refs: [WP], est: 'crews at 20 a gun' }),
]);

const ruBag = R('ru-bagration', "Advance Guard (Bagration's corps)", { commander: 'Lt-Gen Prince Bagration', refs: [NA, WP, ST] }, [
  rJ('ru-bag-dolgorukov', 'Brigade Dolgorukov (5th, 6th Jäger)', { commander: 'Maj-Gen Dolgorukov', men: 3200, est: "WP's 9,200 infantry less the Nafziger musketeer regiments" }),
  R('ru-bag-kamensky', 'Brigade Kamensky II (Arkhangelgorod Musketeers)', { commander: 'Maj-Gen Kamensky II', men: 2000 }),
  R('ru-bag-engelhardt', 'Brigade Engelhardt (Old Ingermanland, Pskov Musketeers)', { commander: 'Maj-Gen Engelhardt', men: 4000, est: 'Pskov 2,000 (Nafziger); Old Ingermanland taken as equal' }),
  rCav('ru-bag-wittgenstein', 'Brigade Wittgenstein (Pavlograd, Mariupol Hussars)', { commander: 'Maj-Gen Wittgenstein', uniform: 'ru-hussar', men: 2000 }),
  rCav('ru-bag-voropaitzky', 'Brigade Voropaitzky (Empress Cuirassiers, Tver and St Petersburg Dragoons)', {
    commander: 'Maj-Gen Voropaitzky', uniform: 'ru-cuirassier', men: 1000, est: "WP's 4,500 cavalry less the hussars and Cossacks",
  }),
  rCav('ru-bag-chaplitz', 'Cossack Brigade (Kiselev, Malakhov, Khanzhenkov)', { commander: 'Maj-Gen Chaplitz', uniform: 'cossack', men: 1500 }),
  rArt('ru-bag-foot-art', 'Two foot artillery companies', { men: 400, guns: 20, refs: [WP], est: 'crews at 20 a gun' }),
  rArt('ru-bag-horse-art', 'Horse batteries No. 1 and No. 4', { men: 360, guns: 18, refs: [WP], est: 'crews at 20 a gun' }),
]);

const ruCol1 = R('ru-col1', '1st Column', { commander: 'Lt-Gen Dokhturov', refs: [NA, WP, ST] }, [
  R('ru-col1-1bde', 'Brigade Löwis (7th Jäger, New Ingermanland)', { commander: 'Maj-Gen Löwis', refs: [NA, WP] }, [
    rJ('ru-col1-7jag', '7th Jäger Regiment (1 bn)', { men: 450, est: "a third of Nafziger's 1,300 for the 7th Jäger (2 bns in the 3rd Column)" }),
    R('ru-col1-newing', 'New Ingermanland Musketeer Regiment (3 bns)', { men: 2000 }),
  ]),
  R('ru-col1-2bde', 'Brigade Urusov (Yaroslavl, Vladimir, Bryansk)', { commander: 'Maj-Gen Urusov', refs: [NA, WP] }, [
    R('ru-col1-yaroslavl', 'Yaroslavl Musketeer Regiment', { men: 2000 }),
    R('ru-col1-vladimir', 'Vladimir Musketeer Regiment (3 bns)', { men: 2000 }),
    R('ru-col1-bryansk', 'Bryansk Musketeer Regiment (3 bns)', { commander: 'Lt-Col Rubanov', men: 2000 }),
  ]),
  R('ru-col1-3bde', 'Brigade Lieders (Vyatka, Moscow, Kiev Grenadiers)', { commander: 'Maj-Gen Lieders', refs: [NA, WP] }, [
    R('ru-col1-vyatka', 'Vyatka Musketeer Regiment (3 bns)', { men: 2000 }),
    R('ru-col1-moscow', 'Moscow Musketeer Regiment (3 bns)', { men: 1500, est: 'Nafziger 1,400, raised so the column is WP\'s 13,240 infantry' }),
    R('ru-col1-kiev', 'Kiev Grenadier Regiment (3 bns)', { men: 1140, est: 'Nafziger 1,000, raised so the column is WP\'s 13,240 infantry' }),
  ]),
  PION('ru-col1-pion', 150),
  rCav('ru-col1-denisov', 'Denisov Cossack Regiment', { uniform: 'cossack', men: 250, refs: [WP, ST] }),
  rArt('ru-col1-art', '1st Column artillery (position btys No. 1 and 2, battalion guns)', {
    men: 880, guns: 64, est: 'crews at 20 a battery gun and 10 a battalion gun',
  }),
]);

const ruCol2 = R('ru-col2', '2nd Column', { commander: 'Lt-Gen Langeron', refs: [NA, WP, ST] }, [
  R('ru-col2-1bde', 'Brigade Olsufiev (8th Jäger, Vyborg, Perm, Kursk)', { commander: 'Maj-Gen Olsufiev', refs: [NA, WP] }, [
    rJ('ru-col2-8jag', '8th Jäger Regiment (2 bns)', { men: 1250, est: "Nafziger's figures scaled to WP's 11,250 infantry" }),
    R('ru-col2-vyborg', 'Vyborg Musketeer Regiment (3 bns)', { men: 1950, est: "Nafziger's figures scaled to WP's 11,250 infantry" }),
    R('ru-col2-perm', 'Perm Musketeer Regiment (3 bns)', { men: 1950, est: "Nafziger's figures scaled to WP's 11,250 infantry" }),
    R('ru-col2-kursk', 'Kursk Musketeer Regiment (3 bns)', { men: 1950, est: "Nafziger's figures scaled to WP's 11,250 infantry" }),
  ]),
  R('ru-col2-2bde', 'Brigade Kamensky I (Ryazan, Fanagoria Grenadiers)', { commander: 'Maj-Gen Kamensky I', refs: [NA, WP] }, [
    R('ru-col2-ryazan', 'Ryazan Musketeer Regiment (3 bns)', { men: 1990, est: "Nafziger's figures scaled to WP's 11,250 infantry" }),
    R('ru-col2-fanagoria', 'Fanagoria Grenadier Regiment (3 bns)', { men: 1990, est: "Nafziger's figures scaled to WP's 11,250 infantry" }),
  ]),
  PION('ru-col2-pion', 170),
  rCav('ru-col2-isayev', 'Isayev Cossack Regiment (2½ sqns)', { uniform: 'cossack', men: 300, refs: [WP, ST] }),
  rArt('ru-col2-art', '2nd Column battalion guns', { men: 300, guns: 30, est: 'crews at 10 a battalion gun' }),
]);

const ruCol3 = R('ru-col3', '3rd Column', { commander: 'Lt-Gen Przybyszewski', refs: [NA, WP, ST] }, [
  R('ru-col3-1bde', 'Brigade Müller III (7th Jäger, Galicia, Butyrsk)', { commander: 'Maj-Gen Müller III', refs: [NA, WP] }, [
    rJ('ru-col3-7jag', '7th Jäger Regiment (2 bns)', { men: 870, est: "two thirds of Nafziger's 1,300 for the 7th Jäger" }),
    R('ru-col3-galicia', 'Galicia Musketeer Regiment (3 bns)', { men: 1530, est: "no strength in Nafziger; the rest of WP's 7,700 infantry" }),
    R('ru-col3-butyrsk', 'Butyrsk Musketeer Regiment (3 bns)', { commander: 'Lt-Col Lvov', men: 1530, est: "no strength in Nafziger; the rest of WP's 7,700 infantry" }),
    PION('ru-col3-pion', 170),
  ]),
  R('ru-col3-2bde', 'Brigade Strik (Narva, Azov, Podolsk)', { commander: 'Maj-Gen Strik (Selekhov)', refs: [NA, WP] }, [
    R('ru-col3-narva', 'Narva Musketeer Regiment (3 bns)', { men: 2000 }),
    R('ru-col3-azov', 'Azov Musketeer Regiment (1 bn)', { men: 800 }),
    R('ru-col3-podolsk', 'Podolsk Musketeer Regiment (1 bn)', { men: 800 }),
  ]),
  rArt('ru-col3-art', '3rd Column battalion guns', { men: 300, guns: 30, est: 'crews at 10 a battalion gun' }),
]);

const COL4_EST = "WP's 13,900 column infantry less the Austrian battalions, split by Nafziger's ratios";
const ruCol4 = R('ru-col4', '4th Column, Russian division', { commander: 'Lt-Gen Miloradovich (column under Kutuzov)', refs: [NA, WP, ST] }, [
  R('ru-col4-advgd', 'Advance guard (I/Novgorod, I/Apsheron)', { commander: 'Lt-Col Monakhtin', men: 760, est: COL4_EST }),
  R('ru-col4-1bde', 'Brigade Berg (Little Russia Grenadiers, Smolensk)', { commander: 'Maj-Gen Berg', men: 2000, est: COL4_EST }),
  R('ru-col4-2bde', 'Brigade Repnin (Novgorod, Apsheron, 2 bns each)', { commander: 'Maj-Gen Prince Repnin', men: 1700, est: COL4_EST }),
  rArt('ru-col4-art', '4th Column Russian artillery (heavy bty No. 3, two light btys)', {
    men: 440, guns: 32, refs: [WP], est: 'crews at 20 a battery gun and 10 a battalion gun',
  }),
]);

const ruCol5 = rCav('ru-col5', '5th Column, Russian cavalry', { commander: 'Lt-Gen Essen II; Lt-Gen Uvarov', uniform: 'ru-uhlan', refs: [NA, WP, ST] }, [
  rCav('ru-col5-gladkov', 'Brigade Gladkov (Grand Duke Constantine Uhlans, Gordeev Cossacks)', {
    commander: 'Maj-Gen Gladkov', uniform: 'ru-uhlan', men: 1400, est: 'uhlans 1,000 (Nafziger); Gordeev Cossacks ~400',
  }),
  rCav('ru-col5-uvarov', 'Brigade Uvarov (Chernigov, Kharkov Dragoons, Elisavetgrad Hussars)', { commander: 'Lt-Gen Uvarov', uniform: 'ru-dragoon', men: 2000 }),
  rArt('ru-col5-art', 'Horse batteries No. 2 and No. 3 (1½ btys)', { men: 400, guns: 16, refs: [NA], est: 'crews at 25 a horse gun' }),
]);

const ruKienCossacks = rCav('ru-kien-cossacks', "Cossacks with Kienmayer's advance guard (Sysoev, Melentev)", {
  uniform: 'cossack', men: 1000, refs: [WP], est: "WP's 3,440 cavalry of Kienmayer less the Austrian regiments",
});

const ruArmy = R('ru-army', 'Russian Army', { commander: 'Gen. Kutuzov (Tsar Alexander I present)', refs: [NA, WP, ST, 'millar-ns'] }, [
  ruGuard, ruBag, ruCol1, ruCol2, ruCol3, ruCol4, ruCol5, ruKienCossacks,
]);

// ---------------------------------------------------------------- Austrian

const A = sideFactory({ side: 'au', nation: 'Austria', arm: 'infantry', uniform: 'au', refs: [WP, NA] });
const aCav = (id: string, name: string, o: Opts, kids?: OobNode[]) => A(id, name, { arm: 'cavalry', ...o }, kids);
const aArt = (id: string, name: string, o: Opts) => A(id, name, { arm: 'artillery', uniform: 'au-artillery', ...o });

const auKien = A('au-kienmayer', 'Advance Guard of the 1st Column (Kienmayer)', { commander: 'FML Kienmayer', uniform: 'au-grenz', refs: [WP, NA, ST] }, [
  A('au-kien-carneville', 'Brigade Carneville (Grenzer)', { commander: 'GM Carneville', uniform: 'au-grenz' }, [
    A('au-kien-brod', 'Brod Grenz Infantry Regiment No. 7 (1 bn)', { uniform: 'au-grenz', men: 500 }),
    A('au-kien-szekler1', '1st Szekler Grenz Infantry Regiment No. 14 (2 bns)', { uniform: 'au-grenz', men: 1300 }),
    A('au-kien-szekler2', '2nd Szekler Grenz Infantry Regiment No. 15 (2 bns)', { uniform: 'au-grenz', men: 1300 }),
    A('au-kien-pion', 'Pioneers (3 coys)', { uniform: 'au-grenz', men: 340, refs: [WP] }),
  ]),
  aCav('au-kien-stutterheim', "Brigade Stutterheim (O'Reilly Chevaulegers, Merveldt Uhlans)", { commander: 'GM Stutterheim', uniform: 'au-chevauleger', men: 900 + 40 }),
  aCav('au-kien-nostitz', 'Brigade Nostitz (Hessen-Homburg Hussars, Schwarzenberg Uhlans)', { commander: 'GM Nostitz', uniform: 'au-hussar', men: 600 + 100 }),
  aCav('au-kien-mliechtenstein', 'Brigade Moritz Liechtenstein (Szekler Hussars No. 11)', { commander: 'GM Prince Moritz Liechtenstein', uniform: 'au-hussar', men: 800, refs: [WP] }),
  aArt('au-kien-art', 'Horse batteries No. 1 and No. 2', { men: 240, guns: 12, refs: [WP], est: 'crews at 20 a gun' }),
]);

const auCol4 = A('au-col4', '4th Column, Austrian division', { commander: 'FML Kollowrat', refs: [WP, NA, ST] }, [
  aCav('au-col4-advgd-drag', 'Archduke John Dragoons No. 1 (2 sqns, advance guard)', { uniform: 'au-cuirassier', men: 125, refs: [NA, WP] }),
  A('au-col4-rottermund', 'Brigade Rottermund (Kaunitz, Salzburg, Auersperg)', { commander: 'GM Rottermund', men: 900 + 3000 + 600, refs: [WP] }),
  A('au-col4-jurczik', 'Brigade Jurczik (seven line battalions, Vienna Jäger)', {
    commander: 'GM Jurczik', men: 1000 + 600 + 400 + 500 + 700 + 600 + 500 + 300, refs: [WP],
  }),
  A('au-col4-pion', 'Pioneers (2 coys)', { men: 340, refs: [WP] }),
  aArt('au-col4-art', '4th Column Austrian artillery (battalion guns, position btys No. 1 and 2)', {
    men: 480, guns: 36, refs: [NA, WP], est: 'crews at 20 a battery gun and 10 a battalion gun',
  }),
]);

const auCol5 = aCav('au-col5', '5th Column, Austrian cavalry', { commander: 'FML Prince Hohenlohe (column under Prince Johann Liechtenstein)', uniform: 'au-cuirassier', refs: [WP, NA, ST] }, [
  aCav('au-col5-caramelli', 'Brigade Caramelli (Nassau, Lorraine Cuirassiers)', { commander: 'GM Caramelli', uniform: 'au-cuirassier', men: 300 + 300 }),
  aCav('au-col5-weber', 'Brigade Weber (Kaiser Cuirassiers No. 1)', { commander: 'GM Weber', uniform: 'au-cuirassier', men: 500, refs: [WP] }),
  aArt('au-col5-art', 'Cavalry battery (8 × 6-pdr)', { men: 160, guns: 8, refs: [NA], est: 'crews at 20 a gun' }),
]);

const auBagBty = aArt('au-bag-hbty', 'Horse battery No. 5 (with Bagration)', { men: 120, guns: 6, refs: [WP], est: 'crews at 20 a gun' });

const auArmy = A('au-army', 'Austrian Army', { commander: 'FML Prince Johann Liechtenstein (Emperor Francis II present)', refs: [WP, NA, ST, 'millar-ns'] }, [
  auKien, auCol4, auCol5, auBagBty,
]);

// ---------------------------------------------------------------- output

const oob = [frArmy, ruArmy, auArmy];
writeFileSync(OUT, JSON.stringify(oob, null, 2) + '\n');

for (const top of oob) console.log(`${top.side}: ${top.men} men, ${top.guns ?? 0} guns`);
const allied = ruArmy.men + auArmy.men;
console.log(`allied: ${allied} men, ${(ruArmy.guns ?? 0) + (auArmy.guns ?? 0)} guns`);
console.log(`\nestimated strengths (${estimated.length}):`);
for (const e of estimated) console.log(`  ${e}`);
