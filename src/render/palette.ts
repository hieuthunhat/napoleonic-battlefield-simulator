/**
 * Shared palettes (renderer + offline terrain bake). Colours come from the approved
 * prototype (docs/prototype/waterloo-replay-prototype.html); new entries are
 * period-plausible picks in the same style. All colours are '#rrggbb' (shadow: '#rrggbbaa').
 */

export const TERRAIN = {
  /** 7 elevation/hillshade bands, dark (low / shaded) → light (high / lit). Prototype `bake()`. */
  grass: ['#557f35', '#5f8b3d', '#6a9745', '#76a34e', '#82af57', '#8fba60', '#9cc46a'],
  /** Shown when a terrain tile fails to load: the middle grass band. */
  fallback: '#76a34e',
  hedge: '#3c6427',
  hedgeDark: '#2f5320',
  road: '#cdb98c',
  roadEdge: '#a8916a',
  lane: '#c4ae80',
  laneEdge: '#9c8660',
  /** Sunken lane: lane surface with deep shadowed banks. */
  sunkenEdge: '#6f5d40',
  water: '#4f7fa0',
  waterLight: '#6a98b6',
  waterEdge: '#3e6a86',
  marsh: ['#5d7f4a', '#557a4a', '#4f7158'],
  marshWater: '#5d8796',
  treeShadow: '#24381a',
  treeDark: '#2a4f1e',
  tree: '#2f5a22',
  treeMid: '#3d7029',
  treeHi: '#5a8f3c',
  treeSpeck: '#4a8033',
  wall: '#a89c84',
  courtyard: '#b9b09a',
  /** Garden/orchard ground inside walls. */
  garden: '#7aa356',
  roofTile: ['#a2412c', '#8f3524'],
  roofTileRidge: '#c05a3e',
  roofSlate: ['#6c7480', '#5d6570'],
  roofSlateRidge: '#8a929c',
  eave: '#5a2016',
  /** Earthwork (redoubt, flèche): lit parapet face, inner slope, ditch. */
  earthBank: '#c9ae7c',
  earthBankHi: '#d8c08e',
  earthSlope: '#9a7f55',
  earthDitch: '#5a4630',
  shadow: '#00000040',
} as const;

/** Field crops: [base, furrow, speck] as in the prototype's `crops`. */
export const CROPS = {
  wheat: ['#d4c271', '#bfac5c', '#c9b766'],
  rye: ['#a3b55c', '#8ea04c', '#9aac55'],
  plowed: ['#8c6c47', '#76593a', '#806240'],
  clover: ['#82aa5c', '#6f9550', '#7aa156'],
  pasture: ['#6f9a48', '#628c3f', '#7ba552'],
} as const;
export type Crop = keyof typeof CROPS;

/** Prototype `NAT` fields plus `facing` (cuffs/lapels/trim) and `cuirass` for armoured cavalry. */
export interface Uniform {
  coat: string;
  facing: string;
  pants: string;
  hat: string;
  /** cavalry mount */
  horse?: string;
  /** steel cuirass colour */
  cuirass?: string;
  /** lance pennon */
  pennon?: 1;
  flag: [string, string, string];
  side: string;
  /** Detailed atlas: headgear (default shako) and an earlier one worn up to and including `until`. */
  head?: Headgear;
  headUntil?: { year: number; head: Headgear };
  /** Detailed atlas: the period colour drawn on the bearer (see flags.ts); default from `side`. */
  colours?: ColourPattern;
}

export type Headgear =
  | 'shako' | 'belgic' | 'stovepipe' | 'kiwer' | 'bicorne' | 'bearskin' | 'kasket' | 'helmet' | 'czapka'
  | 'colback' | 'cap' | 'cossack';

/** Period colour patterns (flags.ts). 'none': the unit carried no colours (rifles, light battalions). */
export type ColourPattern =
  | 'fr' | 'br' | 'ru' | 'cossack' | 'au' | 'pr' | 'saxon' | 'pl' | 'swe' | 'nl' | 'brunswick' | 'nassau' | 'kgl'
  | 'it' | 'westph' | 'wurt' | 'none';

/** Headgear worn in `year`. */
export function headgearOf(u: Uniform, year: number): Headgear {
  if (u.headUntil && year <= u.headUntil.year) return u.headUntil.head;
  return u.head ?? 'shako';
}

const FR_FLAG: [string, string, string] = ['#2b4fa8', '#f2f2f2', '#d23a2a'];
const BR_FLAG: [string, string, string] = ['#c2241f', '#1b2f6e', '#f2f2f2'];
const RU_FLAG: [string, string, string] = ['#f2f2f2', '#2b4fa8', '#c2241f'];
const AU_FLAG: [string, string, string] = ['#e3c34a', '#151515', '#e3c34a'];
const PR_FLAG: [string, string, string] = ['#f2f2f2', '#151515', '#f2f2f2'];
const SAXON_FLAG: [string, string, string] = ['#f2f2f2', '#2f8a3a', '#f2f2f2'];
const PL_FLAG: [string, string, string] = ['#f2f2f2', '#a3243f', '#f2f2f2'];

/** Keys match the OOB `uniform` field. */
export const UNIFORMS: Record<string, Uniform> = {
  'fr-line': { coat: '#2b4fa8', facing: '#d23a2a', pants: '#e6e6e6', hat: '#151515', flag: FR_FLAG, side: 'French' },
  'fr-guard': { coat: '#1e3577', facing: '#d23a2a', pants: '#e6e6e6', hat: '#0a0a0a', flag: FR_FLAG, side: 'French' },
  'fr-cuirassier': {
    coat: '#2b4fa8', facing: '#d23a2a', pants: '#e6e6e6', hat: '#d7dbe0', horse: '#5a3a1e', cuirass: '#c9ced6',
    flag: FR_FLAG, side: 'French',
  },
  'fr-lancer': {
    coat: '#c8323a', facing: '#2b4fa8', pants: '#2b4fa8', hat: '#c8323a', horse: '#3f2815', pennon: 1,
    flag: FR_FLAG, side: 'French',
  },
  /** Chasseurs à cheval and hussars (Waterloo OOB): dark green coat, red facings, colback/shako. */
  'fr-light-cav': {
    coat: '#2f5a34', facing: '#d23a2a', pants: '#2f5a34', hat: '#151515', horse: '#5a3a1e',
    flag: FR_FLAG, side: 'French',
  },
  /** Line chevau-légers lanciers: green coat, brass helmet (the Guard's red lancers keep `fr-lancer`). */
  'fr-line-lancer': {
    coat: '#2f5a34', facing: '#d23a2a', pants: '#2f5a34', hat: '#c9a646', horse: '#4a2f18', pennon: 1,
    flag: FR_FLAG, side: 'French',
  },
  /** Dragoons: green coat, brass helmet. */
  'fr-dragoon': {
    coat: '#2f5a34', facing: '#d23a2a', pants: '#e6e6e6', hat: '#c9a646', horse: '#4a2f18',
    flag: FR_FLAG, side: 'French',
  },
  /** Guard heavy cavalry (Grenadiers à cheval): dark blue, bearskin, black horse. */
  'fr-guard-cav': {
    coat: '#1e3577', facing: '#e6e6e6', pants: '#e6e6e6', hat: '#0a0a0a', horse: '#1e1a16',
    flag: FR_FLAG, side: 'French',
  },
  /** Foot and horse artillery: dark blue coat and trousers, red facings. */
  'fr-artillery': {
    coat: '#1e3577', facing: '#d23a2a', pants: '#1e3577', hat: '#151515', horse: '#5a3a1e',
    flag: FR_FLAG, side: 'French',
  },
  'br-line': { coat: '#c2241f', facing: '#e3c34a', pants: '#4f5560', hat: '#151515', flag: BR_FLAG, side: 'Allied' },
  'br-rifles': { coat: '#23402a', facing: '#151515', pants: '#23402a', hat: '#151515', flag: BR_FLAG, side: 'Allied' },
  /** Household and Union brigades: red coat, brass-fitted helmet with black crest. */
  'br-heavy-cav': {
    coat: '#c2241f', facing: '#1b2f6e', pants: '#e6e6e6', hat: '#c9a646', horse: '#4a2f18',
    flag: BR_FLAG, side: 'Allied',
  },
  'br-light-cav': {
    coat: '#2a3a6e', facing: '#e6e6e6', pants: '#8a8f99', hat: '#151515', horse: '#5a3a1e',
    flag: BR_FLAG, side: 'Allied',
  },
  /** Royal Artillery / RHA and KGL / Hanoverian batteries: dark blue coat, red facings, grey trousers. */
  'br-artillery': {
    coat: '#1b2f6e', facing: '#c2241f', pants: '#4f5560', hat: '#151515', horse: '#4a2f18',
    flag: BR_FLAG, side: 'Allied',
  },
  kgl: { coat: '#c2241f', facing: '#1b2f6e', pants: '#4f5560', hat: '#151515', flag: ['#f2f2f2', '#26472e', '#e3c34a'], side: 'Allied' },
  /** KGL light battalions (e.g. 2nd Light Bn at La Haye Sainte): rifle green, prototype `kgl`. */
  'kgl-light': { coat: '#26472e', facing: '#151515', pants: '#3a3a3a', hat: '#151515', flag: ['#f2f2f2', '#26472e', '#e3c34a'], side: 'Allied' },
  brunswick: { coat: '#1c1c1c', facing: '#6aa0d0', pants: '#2a2a2a', hat: '#0a0a0a', flag: ['#1c1c1c', '#e3c34a', '#1c1c1c'], side: 'Allied' },
  nl: { coat: '#34467a', facing: '#e07a1a', pants: '#e0e0e0', hat: '#151515', horse: '#3a2614', flag: ['#d23a2a', '#f2f2f2', '#2b4fa8'], side: 'Allied' },
  nassau: { coat: '#2f4a2a', facing: '#e3c34a', pants: '#2f4a2a', hat: '#151515', flag: ['#e07a1a', '#1b2f6e', '#e07a1a'], side: 'Allied' },
  pr: { coat: '#2c3448', facing: '#c2241f', pants: '#5a5e66', hat: '#151515', flag: ['#f2f2f2', '#151515', '#f2f2f2'], side: 'Prussian' },
  ru: { coat: '#24402c', facing: '#c2241f', pants: '#e6e6e6', hat: '#151515', flag: ['#f2f2f2', '#2b4fa8', '#c2241f'], side: 'Russian' },
  au: { coat: '#ecebe4', facing: '#a3242a', pants: '#e6e6e6', hat: '#151515', flag: ['#e3c34a', '#151515', '#e3c34a'], side: 'Austrian' },

  // ---------- Austerlitz, Borodino, Leipzig ----------

  /** Russian Imperial Guard foot. */
  'ru-guard': { coat: '#1d3624', facing: '#c2241f', pants: '#e6e6e6', hat: '#0a0a0a', flag: RU_FLAG, side: 'Russian' },
  /** Jäger regiments: green facings and green trousers. */
  'ru-jager': { coat: '#24402c', facing: '#2f5a34', pants: '#24402c', hat: '#151515', flag: RU_FLAG, side: 'Russian' },
  /** Moscow militia (opolchenie), Borodino: grey kaftan and cap. */
  'ru-opolchenie': { coat: '#7d7a70', facing: '#6e6b62', pants: '#7d7a70', hat: '#5e5b54', flag: RU_FLAG, side: 'Russian' },
  /** Cuirassiers and Chevaliers Gardes: white coat, black helmet and cuirass, black-maned horse. */
  'ru-cuirassier': {
    coat: '#ecebe4', facing: '#c2241f', pants: '#e6e6e6', hat: '#151515', horse: '#2a1e14', cuirass: '#1c1c1c',
    flag: RU_FLAG, side: 'Russian',
  },
  'ru-dragoon': {
    coat: '#24402c', facing: '#c2241f', pants: '#e6e6e6', hat: '#151515', horse: '#4a2f18',
    flag: RU_FLAG, side: 'Russian',
  },
  /** Hussar regiments varied; one representative dress. */
  'ru-hussar': {
    coat: '#1b2f6e', facing: '#c2241f', pants: '#c2241f', hat: '#151515', horse: '#5a3a1e',
    flag: RU_FLAG, side: 'Russian',
  },
  'ru-uhlan': {
    coat: '#1b2f6e', facing: '#c2241f', pants: '#1b2f6e', hat: '#1b2f6e', horse: '#4a2f18', pennon: 1,
    flag: RU_FLAG, side: 'Russian',
  },
  /** Cossack polks: small dark horses, lances. */
  cossack: {
    coat: '#1b2f6e', facing: '#c2241f', pants: '#1b2f6e', hat: '#151515', horse: '#3a2614', pennon: 1,
    flag: RU_FLAG, side: 'Russian',
  },
  'ru-artillery': {
    coat: '#24402c', facing: '#151515', pants: '#e6e6e6', hat: '#151515', horse: '#4a2f18',
    flag: RU_FLAG, side: 'Russian',
  },
  'au-grenadier': { coat: '#ecebe4', facing: '#c2241f', pants: '#e6e6e6', hat: '#0a0a0a', flag: AU_FLAG, side: 'Austrian' },
  /** Grenzer: brown coat, light blue Hungarian trousers. */
  'au-grenz': { coat: '#6b4a2e', facing: '#c2241f', pants: '#7fa6c9', hat: '#151515', flag: AU_FLAG, side: 'Austrian' },
  'au-cuirassier': {
    coat: '#ecebe4', facing: '#c2241f', pants: '#e6e6e6', hat: '#151515', horse: '#4a2f18', cuirass: '#1c1c1c',
    flag: AU_FLAG, side: 'Austrian',
  },
  /** Chevaulegers 1805 and 1813. */
  'au-chevauleger': {
    coat: '#2f5a34', facing: '#c2241f', pants: '#e6e6e6', hat: '#151515', horse: '#5a3a1e',
    flag: AU_FLAG, side: 'Austrian',
  },
  'au-hussar': {
    coat: '#7fa6c9', facing: '#e3c34a', pants: '#c2241f', hat: '#151515', horse: '#5a3a1e',
    flag: AU_FLAG, side: 'Austrian',
  },
  'au-uhlan': {
    coat: '#2f5a34', facing: '#c2241f', pants: '#c2241f', hat: '#e3c34a', horse: '#4a2f18', pennon: 1,
    flag: AU_FLAG, side: 'Austrian',
  },
  'au-artillery': {
    coat: '#6b4a2e', facing: '#c2241f', pants: '#7fa6c9', hat: '#151515', horse: '#4a2f18',
    flag: AU_FLAG, side: 'Austrian',
  },
  /** 1813 Landwehr: dark blue litewka, grey trousers, dark blue cap. */
  'pr-landwehr': { coat: '#2c3448', facing: '#c2241f', pants: '#5a5e66', hat: '#2c3448', flag: PR_FLAG, side: 'Prussian' },
  /** Prussian dragoons, uhlans and hussars 1813. */
  'pr-cav': {
    coat: '#2c3448', facing: '#c2241f', pants: '#5a5e66', hat: '#151515', horse: '#4a2f18',
    flag: PR_FLAG, side: 'Prussian',
  },
  'pr-artillery': {
    coat: '#2c3448', facing: '#151515', pants: '#5a5e66', hat: '#151515', horse: '#4a2f18',
    flag: PR_FLAG, side: 'Prussian',
  },
  /** Swedish army, Leipzig. */
  swe: { coat: '#1b2f6e', facing: '#e3c34a', pants: '#e6e6e6', hat: '#151515', flag: ['#1b5aa8', '#e3c34a', '#1b5aa8'], side: 'Swedish' },
  /** Saxon infantry 1813. */
  saxon: { coat: '#ecebe4', facing: '#c2241f', pants: '#e6e6e6', hat: '#151515', flag: SAXON_FLAG, side: 'Saxon' },
  /** Saxon Garde du Corps and Zastrow cuirassiers, Borodino. */
  'saxon-cav': {
    coat: '#ecebe4', facing: '#c2241f', pants: '#e6e6e6', hat: '#151515', horse: '#3a2614', cuirass: '#1c1c1c',
    flag: SAXON_FLAG, side: 'Saxon',
  },
  /** Duchy of Warsaw infantry: dark blue, crimson facings, czapka. */
  pl: { coat: '#1b2f6e', facing: '#a3243f', pants: '#1b2f6e', hat: '#151515', flag: PL_FLAG, side: 'Polish' },
  /** Polish uhlans: crimson czapka, pennons. */
  'pl-cav': {
    coat: '#1b2f6e', facing: '#a3243f', pants: '#1b2f6e', hat: '#a3243f', horse: '#5a3a1e', pennon: 1,
    flag: PL_FLAG, side: 'Polish',
  },
  /** Kingdom of Italy (Eugène's IV Corps), Borodino. */
  it: { coat: '#2f5a34', facing: '#d23a2a', pants: '#e6e6e6', hat: '#151515', flag: ['#2f8a3a', '#f2f2f2', '#d23a2a'], side: 'Italian' },
  /** Westphalian VIII Corps, Borodino. */
  westph: { coat: '#ecebe4', facing: '#1b2f6e', pants: '#e6e6e6', hat: '#151515', flag: ['#f2f2f2', '#1b2f6e', '#f2f2f2'], side: 'Westphalian' },
  /** Württemberg: dark blue with black facings. */
  wurt: { coat: '#1b2f6e', facing: '#151515', pants: '#1b2f6e', hat: '#151515', flag: ['#151515', '#c2241f', '#e3c34a'], side: 'Württemberg' },
  /** Carabiniers à cheval 1812: white coat, light blue facings, brass helmet and cuirass. */
  'fr-carabinier': {
    coat: '#ecebe4', facing: '#6aa0d0', pants: '#e6e6e6', hat: '#c9a646', horse: '#4a2f18', cuirass: '#c9a646',
    flag: FR_FLAG, side: 'French',
  },
};

/**
 * Headgear and colours for the detailed atlas, by uniform key (merged into UNIFORMS below). Period picks:
 * French line wore the bicorne until the 1806 shako; British line the stovepipe shako until the 1812
 * "Belgic"; Russian line the 1812 kiwer (concave top) and before it the tall 1803 shako; Austrian German
 * infantry the leather Kasket until the shako (general by 1809-1811).
 */
const DRESS: Record<string, Pick<Uniform, 'head' | 'headUntil' | 'colours'>> = {
  'fr-line': { head: 'shako', headUntil: { year: 1806, head: 'bicorne' }, colours: 'fr' },
  'fr-guard': { head: 'bearskin', colours: 'fr' },
  'fr-cuirassier': { head: 'helmet', colours: 'fr' },
  'fr-lancer': { head: 'czapka', colours: 'fr' },
  'fr-light-cav': { head: 'shako', colours: 'fr' },
  'fr-line-lancer': { head: 'helmet', colours: 'fr' },
  'fr-dragoon': { head: 'helmet', colours: 'fr' },
  'fr-guard-cav': { head: 'bearskin', colours: 'fr' },
  'fr-artillery': { head: 'shako', headUntil: { year: 1806, head: 'bicorne' }, colours: 'fr' },
  'fr-carabinier': { head: 'helmet', colours: 'fr' },
  'br-line': { head: 'belgic', headUntil: { year: 1811, head: 'stovepipe' }, colours: 'br' },
  'br-rifles': { head: 'belgic', headUntil: { year: 1811, head: 'stovepipe' }, colours: 'none' },
  'br-heavy-cav': { head: 'helmet', colours: 'br' },
  'br-light-cav': { head: 'shako', colours: 'br' },
  'br-artillery': { head: 'belgic', headUntil: { year: 1811, head: 'stovepipe' }, colours: 'br' },
  kgl: { head: 'belgic', headUntil: { year: 1811, head: 'stovepipe' }, colours: 'kgl' },
  'kgl-light': { head: 'stovepipe', colours: 'none' },
  brunswick: { head: 'shako', colours: 'brunswick' },
  nl: { head: 'shako', colours: 'nl' },
  nassau: { head: 'shako', colours: 'nassau' },
  pr: { head: 'shako', colours: 'pr' },
  'pr-landwehr': { head: 'cap', colours: 'pr' },
  'pr-cav': { head: 'shako', colours: 'pr' },
  'pr-artillery': { head: 'shako', colours: 'pr' },
  ru: { head: 'kiwer', headUntil: { year: 1811, head: 'stovepipe' }, colours: 'ru' },
  'ru-guard': { head: 'kiwer', headUntil: { year: 1811, head: 'stovepipe' }, colours: 'ru' },
  'ru-jager': { head: 'kiwer', headUntil: { year: 1811, head: 'stovepipe' }, colours: 'ru' },
  'ru-opolchenie': { head: 'cap', colours: 'ru' },
  'ru-cuirassier': { head: 'helmet', colours: 'ru' },
  'ru-dragoon': { head: 'helmet', colours: 'ru' },
  'ru-hussar': { head: 'shako', colours: 'ru' },
  'ru-uhlan': { head: 'czapka', colours: 'ru' },
  cossack: { head: 'cossack', colours: 'cossack' },
  'ru-artillery': { head: 'kiwer', headUntil: { year: 1811, head: 'stovepipe' }, colours: 'ru' },
  au: { head: 'shako', headUntil: { year: 1808, head: 'kasket' }, colours: 'au' },
  'au-grenadier': { head: 'bearskin', colours: 'au' },
  'au-grenz': { head: 'shako', colours: 'au' },
  'au-cuirassier': { head: 'helmet', colours: 'au' },
  'au-chevauleger': { head: 'helmet', colours: 'au' },
  'au-hussar': { head: 'shako', colours: 'au' },
  'au-uhlan': { head: 'czapka', colours: 'au' },
  'au-artillery': { head: 'bicorne', colours: 'au' },
  swe: { head: 'shako', colours: 'swe' },
  saxon: { head: 'shako', colours: 'saxon' },
  'saxon-cav': { head: 'helmet', colours: 'saxon' },
  pl: { head: 'czapka', colours: 'pl' },
  'pl-cav': { head: 'czapka', colours: 'pl' },
  it: { head: 'shako', colours: 'it' },
  westph: { head: 'shako', colours: 'westph' },
  wurt: { head: 'shako', colours: 'wurt' },
};
for (const [k, d] of Object.entries(DRESS)) Object.assign(UNIFORMS[k], d);

/** State colours for block icons. Prototype `STCOL`; `melee` is new (darker than engaged). */
export const STATE_COLOURS: Record<string, string> = {
  holding: '#2e7d32',
  'forming-up': '#1565c0',
  marching: '#1565c0',
  engaged: '#b71c1c',
  melee: '#7f0000',
  wavering: '#b8860b',
  routed: '#d00000',
  rallying: '#6a1b9a',
  surrendered: '#666666',
};
