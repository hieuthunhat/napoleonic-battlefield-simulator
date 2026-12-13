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
}

const FR_FLAG: [string, string, string] = ['#2b4fa8', '#f2f2f2', '#d23a2a'];
const BR_FLAG: [string, string, string] = ['#c2241f', '#1b2f6e', '#f2f2f2'];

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
  /** Line chevau-légers lanciers: green coat (the Guard's red lancers keep `fr-lancer`). */
  'fr-line-lancer': {
    coat: '#2f5a34', facing: '#d23a2a', pants: '#2f5a34', hat: '#151515', horse: '#4a2f18', pennon: 1,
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
  'br-heavy-cav': {
    coat: '#c2241f', facing: '#1b2f6e', pants: '#e6e6e6', hat: '#151515', horse: '#4a2f18',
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
};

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
