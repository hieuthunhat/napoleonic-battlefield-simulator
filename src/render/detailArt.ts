import { blank, fromRows, mirror, overlay, overlayAt, set, shade, luma, trim, type Key, type Sprite } from './pixelArt';
import type { Headgear, Uniform } from './palette';

/**
 * Pixel art of the detailed atlas (0.5 m per texel). A foot soldier is ~8 x 15 texels, a horse and rider
 * ~20 x 17, a gun ~16 x 8. Templates are character grids (see `keyOf` for the letters); views: front (the
 * figure faces south, towards the viewer), back (north) and side (east; west is the mirror).
 *
 * Anchors are the centre of the body, so a sprite sits centred on its formation slot.
 */

export type View = 'front' | 'back' | 'side';
export type FootPose = 'stand' | 'walk0' | 'walk1' | 'fire' | 'hands' | 'fallen';
export type HorsePose = 'stand' | 'walk0' | 'walk1' | 'hands' | 'fallen';

const SKIN = '#e9bf98';
const SKIN_SH = '#c4936c';
const HAIR = '#4a3020';
const BELT = '#efece2';
const BLACK = '#18181a';
const WOOD = '#7a4a22';
const STEEL = '#b4bac2';
const PACK = '#5e4630';
const ROLL = '#a19c8e';
const BRASS = '#d9b44a';
const FLASH = '#fff2a0';
const SMOKE = '#f2f0ea';
const SMOKE_SH = '#c8c5bc';
const RED = '#c42a24';
const WHITE = '#f2f0ea';
const OUTLINE = '#10120c80';

/** Letters used by all templates. */
export function keyOf(u: Uniform): Key {
  const lightCoat = luma(u.coat) > 0.7;
  return {
    C: u.coat,
    c: shade(u.coat, lightCoat ? 0.82 : 0.72),
    F: u.facing,
    f: shade(u.facing, 0.75),
    W: lightCoat ? '#c9c5b8' : BELT,
    T: u.pants,
    t: shade(u.pants, 0.78),
    B: BLACK,
    S: SKIN,
    s: SKIN_SH,
    N: HAIR,
    M: WOOD,
    m: STEEL,
    K: PACK,
    R: ROLL,
    G: BRASS,
    Y: FLASH,
    X: SMOKE,
    x: SMOKE_SH,
    Q: u.cuirass ?? u.coat,
    q: shade(u.cuirass ?? u.coat, 0.72),
    H: u.hat,
    h: shade(u.hat, 0.7),
    r: RED,
    w: WHITE,
  };
}

// ---------------------------------------------------------------- foot soldier

interface Body {
  rows: string[];
  /** head: left column and top row of the 3-wide face */
  hx: number;
  hy: number;
  /** anchor (body centre) */
  ax: number;
  ay: number;
}

const LEGS = {
  stand: ['.TT.TT..', '.TT.TT..', '.BB.BB..'],
  walk0: ['.TT.TT..', '.TT.BB..', '.BB.....'],
  walk1: ['.TT.TT..', '.BB.TT..', '....BB..'],
};
const LEGS_BACK = {
  stand: ['..TT.TT.', '..TT.TT.', '..BB.BB.'],
  walk0: ['..TT.TT.', '..TT.BB.', '..BB....'],
  walk1: ['..TT.TT.', '..BB.TT.', '.....BB.'],
};
const LEGS_SIDE = {
  stand: ['..TT....', '..TT....', '..BBB...'],
  walk0: ['.TT.T...', '.T...T..', 'BB...BB.'],
  walk1: ['..TT....', '..TTT...', '..BBBB..'],
};

function footBody(view: View, pose: FootPose): Body {
  const step = pose === 'walk0' || pose === 'walk1' ? pose : 'stand';
  if (view === 'front') {
    if (pose === 'hands') {
      return {
        rows: [
          'S.....S.', 'C.SSS.C.', 'C.SSS.C.', 'CCFFFCC.', '.WCCCW..', '.CWCWC..', '.CCWCC..', '.CWCWC..', '.WCCCW..',
          '.TTTTT..', ...LEGS.stand,
        ],
        hx: 2, hy: 1, ax: 3.5, ay: 8,
      };
    }
    if (pose === 'fire') {
      return {
        rows: [
          '........', '..SSS...', '..SSS...', '.CFFFCS.', 'CWCCCWMm', 'CCWCWCMm', 'CCCWCCXY', 'SCWCWXxX', '.WCCCXXx',
          '.TTTTT..', ...LEGS.stand,
        ],
        hx: 2, hy: 1, ax: 3.5, ay: 8,
      };
    }
    return {
      rows: [
        '.......m', '.......m', '..SSS..m', '..SSS..m', '.CFFFC.M', 'CWCCCWCM', 'CCWCWCSM', 'CCCWCCCM', 'CCWCWCC.',
        'SWCCCWS.', '.TTTTT..', ...LEGS[step],
      ],
      hx: 2, hy: 2, ax: 3.5, ay: 9,
    };
  }
  if (view === 'back') {
    if (pose === 'fire') {
      return {
        rows: [
          '.....xXx', '....XXXX', '...NNNYm', '...NNNMm', '..CFRCM.', '.CWKKKWC', '.CWKKKWC', '.CCKKKCC', '.CCCCCCC',
          '.SFCCCFS', '..FTTTF.', ...LEGS_BACK.stand,
        ],
        hx: 3, hy: 2, ax: 4.5, ay: 8,
      };
    }
    return {
      rows: [
        'm.......', 'm.......', 'm..NNN..', 'M..NNN..', 'M.CFRRC.', 'MCWKKKWC', '.CWKKKWC', '.CCKKKCC', '.CCCCCCC',
        '.SFCCCFS', '..FTTTF.', ...LEGS_BACK[step],
      ],
      hx: 3, hy: 2, ax: 4.5, ay: 8,
    };
  }
  // side, facing east
  if (pose === 'fire') {
    return {
      rows: [
        '..............', '..NSS.........', '..NSS.....xXx.', '.KCFCSMmmmYXXX', '.KCCCS....XXx.', '.KWCC.........',
        '.KCWC.........', '..CCF.........', ...LEGS_SIDE.stand,
      ],
      hx: 2, hy: 1, ax: 3.5, ay: 6,
    };
  }
  return {
    rows: [
      '......m.', '......m.', '..NSS.m.', '..NSS.m.', '.KCFC.M.', '.KCCCSM.', '.KWCC.M.', '.KCWC...', '..CCF...',
      ...LEGS_SIDE[step],
    ],
    hx: 2, hy: 2, ax: 3.5, ay: 7,
  };
}

/** Hat templates per view; dx is relative to the face's left column, the last row sits on the face row - 1 + sink. */
interface Hat {
  rows: string[];
  dx: number;
  sink?: number;
}
type HatSet = Record<View, Hat>;

function hatOf(head: Headgear): HatSet {
  switch (head) {
    case 'bicorne':
      return {
        front: { rows: ['..H..', '.HHH.', 'HHPHH'], dx: -1 },
        back: { rows: ['..H..', '.HHH.', 'HHHHH'], dx: -1 },
        side: { rows: ['.H.', 'HHH', 'HPH'], dx: 0 },
      };
    case 'bearskin':
      return {
        front: { rows: ['.HHH.', 'HHHHH', 'HHHHH', 'HHHHH', 'HHGHH'], dx: -1, sink: 1 },
        back: { rows: ['.HHH.', 'HHHHH', 'HHHHH', 'HHrHH', 'HHHHH'], dx: -1, sink: 1 },
        side: { rows: ['.HHH', 'HHHH', 'HHHHr', 'HHHH', 'HHHH'], dx: -1, sink: 1 },
      };
    case 'stovepipe':
      return {
        front: { rows: ['.P.', 'HHH', 'HHH', 'HGH', 'HHH'], dx: 0 },
        back: { rows: ['.P.', 'HHH', 'HHH', 'HHH', 'HHH'], dx: 0 },
        side: { rows: ['.P.', 'HHH', 'HHH', 'HHH', 'HHHH'], dx: 0 },
      };
    case 'belgic':
      return {
        front: { rows: ['p...', 'pHHH', '.HHH', '.HGH', '.hhh'], dx: -1 },
        back: { rows: ['...p', 'HHHp', 'hHH.', 'HHH.', 'hhh.'], dx: 0 },
        side: { rows: ['p...', 'pHH.', 'HHH.', 'HHH.', 'HHHH'], dx: -1 },
      };
    case 'kiwer':
      return {
        front: { rows: ['H.H', 'HHH', 'HGH', 'HHH'], dx: 0 },
        back: { rows: ['H.H', 'HHH', 'HHH', 'HHH'], dx: 0 },
        side: { rows: ['P..', 'HH.', 'HHH', 'HHHH'], dx: 0 },
      };
    case 'kasket':
      return {
        front: { rows: ['.G.', 'GGG', 'HGH', 'HHH'], dx: 0 },
        back: { rows: ['.G.', 'HHH', 'HHH', 'HHH'], dx: 0 },
        side: { rows: ['..G', 'HHG', 'HHG', 'HHHH'], dx: 0 },
      };
    case 'helmet':
      return {
        front: { rows: ['.N.', 'HNH', 'HHH', 'GHG'], dx: 0 },
        back: { rows: ['.N.', 'NNN', 'HNH', 'NNN'], dx: 0 },
        side: { rows: ['.NN..', 'NHHH.', 'NHHHH', 'N....'], dx: -1, sink: 1 },
      };
    case 'czapka':
      return {
        front: { rows: ['PHHHH', '.HHH.', '..G..', '.HHH.'], dx: -1 },
        back: { rows: ['HHHH.', '.HHH.', '..H..', '.HHH.'], dx: -1 },
        side: { rows: ['PHHH', '.HH.', '.H..', 'HHHH'], dx: -1 },
      };
    case 'colback':
      return {
        front: { rows: ['.P.', 'HHH', 'HHH', 'HHH'], dx: 0 },
        back: { rows: ['FF.', 'HFH', 'HHH', 'HHH'], dx: 0 },
        side: { rows: ['.P.', 'FHH', 'FHH', 'HHH'], dx: 0 },
      };
    case 'cap':
      return {
        front: { rows: ['HHHH', 'FFFF'], dx: -0.5 as number, sink: 0 },
        back: { rows: ['HHHH', 'FFFF'], dx: -0.5 as number },
        side: { rows: ['HHH.', 'FFFB'], dx: 0 },
      };
    case 'cossack':
      return {
        front: { rows: ['.r.', 'HHH', 'HHH', 'HHH'], dx: 0 },
        back: { rows: ['rr.', 'HHH', 'HHH', 'HHH'], dx: 0 },
        side: { rows: ['rr.', 'HHH', 'HHH', 'HHH'], dx: 0 },
      };
    default: // shako
      return {
        front: { rows: ['.P.', 'HGH', 'hhh'], dx: 0 },
        back: { rows: ['.P.', 'HHH', 'hhh'], dx: 0 },
        side: { rows: ['.P.', 'HHH', 'hhhh'], dx: 0 },
      };
  }
}

/** Plume / pompon colours (P, p) per headgear. */
function plumeKey(head: Headgear, u: Uniform): Key {
  switch (head) {
    case 'belgic':
      return { P: WHITE, p: u.facing === RED ? WHITE : RED };
    case 'bicorne':
      return { P: RED };
    case 'czapka':
      return { P: WHITE };
    default:
      return { P: u.facing, p: u.facing };
  }
}

function withHat(body: Sprite, b: Body, hat: Hat, key: Key, mirrored = false): Sprite {
  let hs = fromRows(hat.rows, key);
  if (mirrored) hs = mirror(hs);
  const dx = Math.floor(b.hx + (mirrored ? 3 - hs.w - hat.dx : hat.dx));
  const dy = b.hy - hs.h + (hat.sink ?? 0);
  return overlay(body, hs, dx, dy);
}

/** Dark, half-transparent 1-texel outline so figures read on grass. */
export function outline(s: Sprite, colour = OUTLINE): Sprite {
  const out = overlay(blank(s.w + 2, s.h + 2, s.ax + 1, s.ay + 1), s, 1, 1);
  const src = out.px.slice();
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      if (src[y * out.w + x]) continue;
      const n = (dx: number, dy: number) => {
        const xx = x + dx, yy = y + dy;
        return xx >= 0 && yy >= 0 && xx < out.w && yy < out.h && !!src[yy * out.w + xx] && src[yy * out.w + xx] !== colour;
      };
      if (n(1, 0) || n(-1, 0) || n(0, 1) || n(0, -1)) out.px[y * out.w + x] = colour;
    }
  }
  return trim(out);
}

/** A foot figure (infantry or gun crew). `side` view faces east; mirror it for west. */
export function soldier(u: Uniform, head: Headgear, view: View, pose: FootPose): Sprite {
  const key = { ...keyOf(u), ...plumeKey(head, u) };
  if (pose === 'fallen') return outline(fallenSoldier(head, key));
  const v: View = pose === 'hands' ? 'front' : view;
  const b = footBody(v, pose);
  const body = fromRows(b.rows, key, b.ax, b.ay);
  return outline(withHat(body, b, hatOf(head)[v], key));
}

function fallenSoldier(head: Headgear, key: Key): Sprite {
  const s = fromRows(['.......mmmmM..', 'SSCWCCCCTTTBB.', 'SSCCWCCCTTTBB.', '.........M....'], key, 7, 2);
  // the hat lies by the head
  const hat = head === 'cap' ? ['HH'] : head === 'bicorne' ? ['HHH'] : ['HH', 'HH'];
  return overlay(s, fromRows(hat, key), 0, -hat.length + 1 - 0);
}

// ---------------------------------------------------------------- horse and rider

const HORSE_STAND = [
  '................N...',
  '...............NHH..',
  '..............NHHHHH',
  '.............NHHH.Hh',
  '............NHHH....',
  '..NN.HHHHHHHHHHH....',
  '.NNHHHHHHHHHHHHH....',
  '.N..HHHHHHHHHHHH....',
  '.N..HHHHHHHHHHH.....',
  '....HHh......hHH....',
  '....H.h......h.H....',
  '....H.h......h.H....',
  '....k.k......k.k....',
];
const HORSE_GALLOP0 = [
  '................N...',
  '...............NHH..',
  '..............NHHHHH',
  '.............NHHH.Hh',
  '............NHHH....',
  '.NNN.HHHHHHHHHHH....',
  'NN.HHHHHHHHHHHHH....',
  '...HHHHHHHHHHHHHH...',
  '...HHHHHHHHHHHHHHH..',
  '..hHH.........hHHH..',
  '.hH.............h.HH',
  'hH...............h..',
  'k.................kk',
];
const HORSE_GALLOP1 = [
  '................N...',
  '...............NHH..',
  '..............NHHHHH',
  '.............NHHH.Hh',
  '............NHHH....',
  '.NN..HHHHHHHHHHH....',
  'NNNHHHHHHHHHHHHH....',
  '...HHHHHHHHHHHHH....',
  '....HHHHHHHHHHHH....',
  '.....hH....hH.H.....',
  '......Hh..hH.H......',
  '.....kH...H..k......',
  '......k...k.........',
];
const PONY_STAND = [
  '..............N..',
  '.............NHH.',
  '............NHHHH',
  '...........NHH.Hh',
  '..NN.HHHHHHHHH...',
  '.NNHHHHHHHHHHH...',
  '.N..HHHHHHHHHH...',
  '....HHh....hHH...',
  '....H.h....h.H...',
  '....k.k....k.k...',
];
const PONY_GALLOP0 = [
  '..............N..',
  '.............NHH.',
  '............NHHHH',
  '...........NHH.Hh',
  '.NNN.HHHHHHHHH...',
  'NN.HHHHHHHHHHHH..',
  '...HHHHHHHHHHHHH.',
  '..hHH.......hHHH.',
  '.hH...........h.H',
  'k..............kk',
];
const PONY_GALLOP1 = [
  '..............N..',
  '.............NHH.',
  '............NHHHH',
  '...........NHH.Hh',
  '.NN..HHHHHHHHH...',
  'NNNHHHHHHHHHHH...',
  '....HHHHHHHHHH...',
  '.....hH..hH.H....',
  '.....kH..H..k....',
  '......k..k.......',
];

/** Rider, facing east; (hx, hy) = the face's left column and top row. */
function rider(u: Uniform, key: Key, pose: HorsePose, cossack: boolean): { s: Sprite; hx: number; hy: number } {
  const torso = u.cuirass ? 'Q' : 'C';
  const coatTail = cossack ? 'C' : 'F';
  const rows =
    pose === 'hands'
      ? ['S...S', 'C.NSSC', 'C.NSSC', `CC${torso}${torso}C`, `.${torso}${torso}${torso}.`, `.${coatTail}TTT`, '..TTB', '...B.']
      : ['.....', '..NSS', '..NSS', `..C${torso}F`, `.${torso}${torso}CS`, `.${torso}${torso}${torso}.`, `.${coatTail}TTT`, '..TTB', '...B.'];
  const s = fromRows(rows, key);
  return { s, hx: 2, hy: 1 };
}

/** Horse key: H coat, h far-side shade, N mane/tail, k hoof, plus the uniform letters. */
function horseKey(u: Uniform, key: Key): Key {
  const horse = u.horse ?? '#5a3a1e';
  return { ...key, H: horse, h: shade(horse, 0.7), N: shade(horse, 0.45), k: '#201810' };
}

/** Mounted figure facing east (mirror for west). */
export function horseman(
  u: Uniform,
  head: Headgear,
  pose: HorsePose,
  opts: { cossack?: boolean; lance?: boolean },
  view: View = 'side',
): Sprite {
  const cossack = !!opts.cossack;
  const key = { ...keyOf(u), ...plumeKey(head, u) };
  const hk = horseKey(u, key);
  if (pose === 'fallen') return outline(fallenHorse(head, key, hk));
  if (view !== 'side') return horsemanEnd(u, head, pose, opts, view === 'front', key, hk);
  const tpl = cossack
    ? pose === 'walk0' ? PONY_GALLOP0 : pose === 'walk1' ? PONY_GALLOP1 : PONY_STAND
    : pose === 'walk0' ? HORSE_GALLOP0 : pose === 'walk1' ? HORSE_GALLOP1 : HORSE_STAND;
  const backRow = cossack ? 4 : 5;
  let s = fromRows(tpl, hk, 10, backRow + 2);
  // saddle-cloth (shabraque) in the facing colour, edged; none for Cossacks
  if (!cossack) {
    for (let x = 6; x <= 11; x++) for (let y = backRow; y <= backRow + 2; y++) set(s, x, y, y === backRow + 2 || x === 6 ? key.f! : key.F!);
  }
  // rider: hip on the horse's back
  const r = rider(u, key, pose, cossack);
  const rx = cossack ? 6 : 7;
  const ry = backRow - (r.s.h - 3);
  const rHat = hatOf(head).side;
  let rs = r.s;
  rs = overlay(rs, fromRows(rHat.rows, key), Math.floor(r.hx + rHat.dx), r.hy - rHat.rows.length + (rHat.sink ?? 0));
  const dyHat = Math.min(0, r.hy - rHat.rows.length + (rHat.sink ?? 0));
  s = overlay(s, rs, rx, ry + dyHat);
  // weapon
  if (pose !== 'hands') {
    const handX = rx + 4, handY = ry + dyHat + 4 - dyHat; // rider's hand row (the 'S' in the 5th row)
    if (opts.lance) s = lance(s, handX, handY, pose, cossack, u);
    else s = sabre(s, handX, handY, pose);
  }
  return outline(s);
}

/** Rider rows for the end-on views (11 wide); Q = cuirass or coat. */
const RIDER_FRONT = ['....SSS....', '...CFFFC...', '..SCQWQCS..'];
const RIDER_BACK = ['....NNN....', '...CFFFC...', '..CCQQQCC..', '...CQQQC...'];
const RIDER_HANDS = ['..S.SSS.S..', '..CCFFFCC..', '...CQWQC...'];
const LEGS_END = {
  stand: ['..HH...HH..', '..HH...HH..', '..kk...kk..'],
  walk0: ['..HH...HH..', '..HH...kk..', '..kk.......'],
  walk1: ['..HH...HH..', '..kk...HH..', '.......kk..'],
};

/** Horse and rider seen from the front (facing south) or from behind (north). */
function horsemanEnd(u: Uniform, head: Headgear, pose: HorsePose, opts: { cossack?: boolean; lance?: boolean }, front: boolean, key: Key, hk: Key): Sprite {
  const cossack = !!opts.cossack;
  const cloth = cossack ? 'H' : 'F';
  const legs = LEGS_END[pose === 'walk0' || pose === 'walk1' ? pose : 'stand'];
  const c = cloth;
  const horse = front
    ? [
        `..T${c}NHN${c}T..`, // ears in front of the rider's waist, saddle-cloth behind
        '.BhhHHHhhB.', // the neck and shoulders behind the head, shaded
        '.BhhHwHhhB.', // blaze
        '..hhHwHhh..',
        '..HHHhHHH..', // muzzle against the chest
        '..hHHHHHh..',
        ...(cossack ? [] : ['..hHH.HHh..']),
        ...legs,
      ]
    : [
        `..T${c}${c}${c}${c}${c}T..`,
        '.BHHHHHHHB.',
        '.BHHHNHHHB.',
        '.HHHHNHHHH.',
        '..HHHNHHH..',
        ...(cossack ? [] : ['..HHhNhHH..']),
        ...legs,
      ];
  const rider = pose === 'hands' ? RIDER_HANDS : front ? RIDER_FRONT : RIDER_BACK;
  const q = u.cuirass ? 'Q' : 'C';
  const rows = [...rider, ...horse].map((r) => r.replace(/Q/g, q));
  const k = { ...hk, Q: key.Q, C: key.C, F: key.F, S: key.S, w: '#ece6da' };
  let s = fromRows(rows, { ...k }, 5.5, 6);
  // the horse's mane/tail stays horse-dark; the rider's hair (row 0) is hair
  if (!front) for (let x = 4; x <= 6; x++) set(s, x, 0, key.N!);
  const hat = hatOf(head)[front ? 'front' : 'back'];
  const b: Body = { rows, hx: 4, hy: 0, ax: 5.5, ay: 6 };
  s = withHat(s, b, hat, key);
  if (pose !== 'hands') {
    // weapon held upright in the right hand (viewer's left from behind, right from the front)
    const len = opts.lance ? 15 : 6;
    const shaft = opts.lance ? (cossack ? '#3a2a18' : '#6b4423') : STEEL;
    const w = blank(4, len, 0, len);
    const col = front ? 0 : 3;
    for (let y = 0; y < len; y++) set(w, col, y, opts.lance && y < 2 ? STEEL : shaft);
    if (opts.lance && !cossack) {
      const [t, bt] = pennonColours(u);
      const dir = front ? 1 : -1;
      set(w, col + dir, 2, t);
      set(w, col + 2 * dir, 2, t);
      set(w, col + dir, 3, bt);
      set(w, col + 2 * dir, 3, bt);
      set(w, col + 3 * dir, 3, bt);
    }
    w.ax = col;
    const hx = s.ax + (front ? 2.5 : -3.5);
    s = overlayAt(s, w, hx, s.ay - 4);
  }
  return outline(s);
}

function sabre(s: Sprite, hx: number, hy: number, pose: HorsePose): Sprite {
  const pts: [number, number][] = [];
  if (pose === 'stand') for (let i = 1; i <= 5; i++) pts.push([hx - Math.floor(i / 2), hy - i]); // sloped on the shoulder
  else for (let i = 1; i <= 6; i++) pts.push([hx + Math.ceil(i * 0.7), hy - i]); // raised forward
  let out = s;
  for (const [x, y] of pts) out = overlay(out, fromRows(['m'], { m: STEEL }), x, y);
  return out;
}

function lance(s: Sprite, hx: number, hy: number, pose: HorsePose, cossack: boolean, u: Uniform): Sprite {
  const shaft = cossack ? '#3a2a18' : '#6b4423';
  let out = s;
  const pts: [number, number][] = [];
  if (pose === 'stand') for (let i = -3; i <= 13; i++) pts.push([hx, hy - i]);
  else for (let i = -4; i <= 14; i++) pts.push([hx + Math.round(i * 0.75), hy - Math.round(i * 0.75)]);
  pts.forEach(([x, y], i) => {
    out = overlay(out, fromRows(['m'], { m: i >= pts.length - 2 ? STEEL : shaft }), x, y);
  });
  if (!cossack) {
    // pennon just below the point, streaming back (west)
    const [tx, ty] = pts[pts.length - 3];
    const top = u.pennon ? pennonColours(u)[0] : RED;
    const bot = pennonColours(u)[1];
    out = overlay(out, fromRows(['TT.', 'BBB'], { T: top, B: bot }), tx - 3, ty);
  }
  return out;
}

/** Lance pennon, upper over lower half. Regimental and squadron variations are not modelled. */
function pennonColours(u: Uniform): [string, string] {
  switch (u.colours) {
    case 'fr':
      return [RED, WHITE];
    case 'pl':
      return ['#a3203a', WHITE];
    case 'au':
      return ['#ecc83a', '#141414'];
    default:
      return [u.facing, WHITE];
  }
}

function fallenHorse(head: Headgear, key: Key, hk: Key): Sprite {
  const s = fromRows(
    [
      '..........N.........',
      '...h.h...NHH........',
      '..NHHHHHHHHHHHHH....',
      '.NNHHHHHHHHHHHHHHH..',
      '..HHHHHHHHHHHHHHHHh.',
      '...h.h......h.h.....',
    ],
    hk,
    10,
    4,
  );
  return overlay(s, fallenSoldier(head, key), 2, 5);
}

// ---------------------------------------------------------------- gun

/** Carriage colours by nation. */
export const CARRIAGE: Record<string, string> = {
  fr: '#5c6a3a', // olive green
  br: '#7c8894', // blue-grey
  ru: '#4a6e3c', // green
  au: '#c9a03c', // ochre yellow
  pr: '#5a6a7c', // blue-grey
};
const BRONZE = '#b8903e';

/** Field gun: q = 0 N (seen from behind), 1 E, 2 S (seen from the front), 3 W. */
export function gun(carriage: string, q: 0 | 1 | 2 | 3): Sprite {
  const key: Key = {
    L: shade(BRONZE, 1.25), b: BRONZE, d: shade(BRONZE, 0.7), c: carriage, e: shade(carriage, 0.6), k: '#241c14', O: '#120e0a',
  };
  if (q === 1 || q === 3) {
    // trail to the ground behind, the near wheel over the carriage, the barrel over the wheel
    let s = fromRows(['', '', '....ccc', '..ccc', '.cc', 'cc', 'e'], key, 8, 4);
    s = overlay(s, fromRows(['..kkk..', '.kcecK.', 'kcceccK', 'keeOeeK', 'kcceccK', '.kcecK.', '..kkk..'], { ...key, K: '#241c14' }, 5, 0), 5, 0);
    s = overlay(s, fromRows(['..........L', 'dLLLLLLLLLL', 'dbbbbbbbbbL'], key), 6, -1);
    return outline(q === 1 ? s : mirror(s));
  }
  // front (S, muzzle towards the viewer, trail behind) and rear (N) three-quarter views
  const front = [
    '.....ee.....',
    '.....cc.....',
    '.kk..cc..kk.',
    'kcck.dd.kcck',
    'kcek.bb.keck',
    'keccbbbbccek', // axle
    'kcek.bb.keck',
    'kcckLbbLkcck',
    '.kk.LOOL.kk.', // the muzzle, bore towards the viewer
    '.....LL.....',
  ];
  const s = q === 2 ? fromRows(front, key, 6, 6) : fromRows([...front].reverse().map((r) => r.replace(/O/g, 'L')), key, 6, 4);
  return outline(s);
}

// ---------------------------------------------------------------- marker

export function marker(colour: string): Sprite {
  return outline(fromRows(['.CC.', 'CCCC', 'CCCC', '.CC.', '.CC.', '.CC.', '....', '.CC.', '.CC.'], { C: colour }, 2, 0), '#000000');
}


// ---------------------------------------------------------------- gun crew

/** Crew poses: drill actions round the gun (sim/crew.ts). `walk` uses walk frames. */
export type GunnerPose = 'stand' | 'walk0' | 'walk1' | 'ram0' | 'ram1' | 'load' | 'aim' | 'match' | 'linstock';
export const GUNNER_POSES: readonly GunnerPose[] = ['stand', 'walk0', 'walk1', 'ram0', 'ram1', 'load', 'aim', 'match', 'linstock'];

/** Unit-right and forward as screen steps per facing quadrant (0 N, 1 E, 2 S, 3 W; screen y points south). */
const RIGHT: readonly [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const FORWARD: readonly [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const SPONGE_HEAD = '#3b342c';
const MATCH = '#ff7a2a';

/** Gunner's bodies without musket or pack (they carried neither at the piece). */
function gunnerBody(view: View, step: 'stand' | 'walk0' | 'walk1' | 'kneel'): Body {
  const kneel = step === 'kneel';
  if (view === 'front') {
    const legs = kneel ? ['.TT.TT..', '.BB.BB..'] : LEGS[step as 'stand'];
    return {
      rows: ['..SSS...', '..SSS...', '.CFFFC..', 'CWCCCWC.', 'CCWCWCC.', 'CCCWCCC.', 'CCWCWCC.', 'SWCCCWS.', '.TTTTT..', ...legs],
      hx: 2, hy: 0, ax: 3.5, ay: kneel ? 5 : 7,
    };
  }
  if (view === 'back') {
    const legs = kneel ? ['..TT.TT.', '..BB.BB.'] : LEGS_BACK[step as 'stand'];
    return {
      rows: ['...NNN..', '...NNN..', '..CFFFC.', '.CWCCCWC', '.CWCCCWC', '.CCWCWCC', '.CCCCCCC', '.SFCCCFS', '..FTTTF.', ...legs],
      hx: 3, hy: 0, ax: 4.5, ay: kneel ? 5 : 7,
    };
  }
  const legs = kneel ? ['.TTTT...', 'BB.BB...'] : LEGS_SIDE[step as 'stand'];
  return {
    rows: ['..NSS...', '..NSS...', '..CFC...', '..CCCS..', '..WCC...', '..CWC...', '..CCF...', ...legs],
    hx: 2, hy: 0, ax: 3.5, ay: kneel ? 3 : 5,
  };
}

/** A straight 1-texel line of `len` texels from (x, y) in steps of (dx, dy) (each -1, 0 or 1). */
function line(s: Sprite, x: number, y: number, dx: number, dy: number, len: number, c: string): void {
  for (let i = 0; i < len; i++) set(s, x + i * dx, y + i * dy, c);
}

/**
 * A gun-crew man facing quadrant q, built for that quadrant (tools point at the gun, which stands to his
 * unit-left for the sponger and the ventsman and to his unit-right for the loader; see sim/crew.ts).
 */
export function gunner(u: Uniform, head: Headgear, q: 0 | 1 | 2 | 3, pose: GunnerPose): Sprite {
  const key = { ...keyOf(u), ...plumeKey(head, u) };
  const view: View = q === 0 ? 'back' : q === 2 ? 'front' : 'side';
  const step = pose === 'walk0' || pose === 'walk1' ? pose : pose === 'aim' ? 'kneel' : 'stand';
  const b = gunnerBody(view, step);
  let s = withHat(fromRows(b.rows, key, b.ax, b.ay), b, hatOf(head)[view], key);
  if (q === 3) s = mirror(s);
  const M = 14;
  s = overlay(blank(s.w + 2 * M, s.h + 2 * M, s.ax + M, s.ay + M), s, M, M);
  const [rx, ry] = RIGHT[q]!;
  const [fx, fy] = FORWARD[q]!;
  const side = view === 'side';
  const cx = Math.floor(s.ax), cy = Math.floor(s.ay);
  // hand at chest height on the edge of the body towards (dx, dy), or in front of him in the side views
  const hand = (dx: number, dy: number, drop = 2): [number, number] =>
    side ? [cx + 2 * fx + dx, cy - drop + dy] : [cx + 4 * dx, cy - drop];
  const wood = key.M!;
  switch (pose) {
    case 'ram0':
    case 'ram1': {
      // sponge-and-rammer staff into the bore, towards the gun (unit-left). He stands ahead of the muzzle, so in
      // the side views (gun up or down the screen) the staff slopes back into the bore, one texel per two.
      const dx = -rx, dy = -ry;
      const [hx, hy] = side ? [cx + 2 * fx, cy - 2] : [cx + 4 * dx, cy - 2];
      set(s, hx, hy, key.S!);
      const back = pose === 'ram1' ? 2 : 0;
      const at = (i: number): [number, number] =>
        side ? [hx - Math.round((i * fx) / 2), hy + i * dy] : [hx + i * dx, hy];
      for (let i = 1 - back; i <= 8 - back; i++) set(s, ...at(i), wood);
      // a 2 x 2 sheepskin sponge head
      const [ex, ey] = at(9 - back);
      const hx2 = side ? -fx : dx, hy2 = side ? dy : -1;
      for (const [ox, oy] of [[0, 0], [hx2, 0], [0, hy2], [hx2, hy2]]) set(s, ex + ox!, ey + oy!, SPONGE_HEAD);
      break;
    }
    case 'load': {
      // the cartridge held out to the muzzle (unit-right of the loader), low
      const dx = side ? rx + fx : rx, dy = side ? ry : 0;
      const [hx, hy] = side ? [cx + fx * 2, cy + Math.max(0, dy)] : [cx + 4 * rx, cy];
      set(s, hx, hy, key.S!);
      const wx = hx + (dx > 0 ? 1 : dx < 0 ? -2 : 0), wy = hy + (side ? (dy > 0 ? 1 : -1) : -1);
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) set(s, wx + x, wy + y, key.w!);
      break;
    }
    case 'aim': {
      // laying: both hands on the handspike across the trail
      const y = cy - 1;
      if (side) {
        set(s, cx + 2 * fx, y, key.S!);
        line(s, cx + 3 * fx, y + 1, fx, 1, 3, wood);
      } else {
        set(s, cx - 3, y, key.S!);
        set(s, cx + 4, y, key.S!);
        line(s, cx - 5, y + 1, 1, 0, 11, wood);
      }
      break;
    }
    case 'match': {
      // linstock held upright with the slow match smouldering at the top
      const hx = side ? cx + 2 * fx : cx + 4 * -rx, hy = cy - 1;
      set(s, hx, hy, key.S!);
      line(s, hx, hy - 9, 0, 1, 11, wood);
      set(s, hx, hy - 10, MATCH);
      break;
    }
    case 'linstock': {
      // reaching the match down to the vent: towards the gun (unit-left)
      // (in the side views forward and across to the breech: he stands behind the axle)
      const [hx, hy] = hand(-rx, 0, 3);
      set(s, hx, hy, key.S!);
      const n = side ? 5 : 6;
      const sx = side ? fx : -rx, sy = side ? -ry : 0;
      for (let i = 1; i <= n; i++) set(s, hx + i * sx, hy + (side ? i * sy : Math.floor(i / 2)), wood);
      const tx = hx + (n + 1) * sx, ty = hy + (side ? (n + 1) * sy : Math.floor((n + 1) / 2));
      set(s, tx, ty, MATCH);
      set(s, tx + sx, ty + (side ? sy : 1), FLASH);
      break;
    }
    case 'walk0':
    case 'walk1': {
      // arms out to the wheel spokes as they run the gun up
      const [hx, hy] = side ? [cx + 2 * fx, cy - 1] : [cx + 4 * rx, cy - 1];
      set(s, hx, hy, key.S!);
      if (!side) set(s, cx - 4 * rx, hy, key.S!);
      break;
    }
    default:
      break;
  }
  return outline(s);
}
