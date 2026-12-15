import { blank, fromRows, overlay, set, shade, type Sprite } from './pixelArt';
import type { ColourPattern, Uniform } from './palette';

/**
 * Period colours for the detailed atlas, chosen by uniform and battle year. A colour is a field painted
 * by a per-pixel pattern plus stamped emblems (eagles), hung on a pole whose foot is the bearer's hand.
 *
 * Fields are drawn at one legible size (infantry 16 x 12 texels, cavalry 11 x 9) rather than to their true
 * relative sizes (a French 1804 colour was 80 cm square, a British one about 2 m): at 0.5 m per texel a
 * smaller field cannot show an eagle. That is within ~1.5x of the figures' own scale.
 */

const BLACK = '#141414';
const GOLD = '#e0b83c';
const WHITE = '#f4f2ea';
const RED = '#c8262a';
const BLUE = '#24489c';
const NAVY = '#1c2f6a';
const ORANGE = '#e8a22c';
const YELLOW = '#ecc83a';
const GREEN = '#2f8a3a';
const CRIMSON = '#a3203a';
const POLE = '#5a3a1e';

type Pat = (x: number, y: number, w: number, h: number) => string;

/** Normalised coordinates -1..1 of a pixel centre. */
const nrm = (x: number, y: number, w: number, h: number): [number, number] => [((x + 0.5) / w) * 2 - 1, ((y + 0.5) / h) * 2 - 1];

/** Crowned double-headed eagle (G = gold crown). */
const DOUBLE_EAGLE = ['...G.G...', 'BB..G..BB', 'B.B...B.B', '..BB.BB..', 'BBBBBBBBB', '.BBBBBBB.', 'B..BBB..B', '...B.B...'];
const DOUBLE_EAGLE_SMALL = ['BB...BB', 'B.B.B.B', 'BBBBBBB', '.BBBBB.', '..B.B..'];
/** Single-headed eagle, head to the viewer's left (heraldic right). */
const EAGLE = ['.BB....', 'BB..B.B', '..BBBBB', '.BBBBB.', '..BBB..', '.B...B.'];
const EAGLE_SMALL = ['BB...', '.BBBB', '.BBB.', '.B.B.'];

function stamp(s: Sprite, rows: string[], colour: string, cx: number, cy: number, extra: Record<string, string> = {}): Sprite {
  const e = fromRows(rows, { B: colour, G: GOLD, ...extra });
  return overlay(s, e, Math.round(cx - e.w / 2), Math.round(cy - e.h / 2));
}

function field(w: number, h: number, pat: Pat): Sprite {
  const s = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(s, x, y, pat(x, y, w, h));
  return s;
}

function disc(s: Sprite, cx: number, cy: number, rx: number, ry: number, colour: string, ring?: string): void {
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
      if (d <= 1) set(s, x, y, ring && d > 0.55 ? ring : colour);
    }
  }
}

const unionPat: Pat = (x, y, w, h) => {
  const [u, v] = nrm(x, y, w, h);
  if (Math.abs(u) < 0.12 || Math.abs(v) < 0.17) return RED;
  if (Math.abs(u) < 0.25 || Math.abs(v) < 0.34) return WHITE;
  const d = Math.min(Math.abs(u - v), Math.abs(u + v));
  if (d < 0.13 && (u * v > 0 ? y < h / 2 === x < w / 2 : true) && d < 0.13) return RED;
  if (d < 0.3) return WHITE;
  return NAVY;
};

/** King's colour: the 1801 Union flag. */
const kingsColour = (w: number, h: number): Sprite => field(w, h, unionPat);

/** Regimental colour: facing-colour field, Union canton, central badge. */
function regimentalColour(w: number, h: number, facing: string): Sprite {
  const cw = Math.ceil(w * 0.45), ch = Math.ceil(h * 0.45);
  const s = field(w, h, (x, y) => (x < cw && y < ch ? unionPat(x, y, cw, ch) : facing));
  disc(s, w * 0.62, h * 0.6, 2.2, 2.2, CRIMSON, GOLD);
  return s;
}

function frenchColour(w: number, h: number, year: number): Sprite {
  if (year >= 1813) {
    // 1812 pattern: vertical tricolour, gold fringe and lettering
    const s = field(w, h, (x, y) => {
      if (y === 0 || y === h - 1 || x === w - 1) return GOLD;
      return x < w / 3 ? BLUE : x < (2 * w) / 3 ? WHITE : RED;
    });
    for (let y = 3; y < h - 3; y += 2) for (let x = Math.ceil(w / 3) + 1; x < Math.floor((2 * w) / 3) - 1; x++) set(s, x, y, GOLD);
    return s;
  }
  // 1804 pattern: white lozenge, blue upper-hoist and lower-fly corners, red the other two
  const s = field(w, h, (x, y) => {
    const [u, v] = nrm(x, y, w, h);
    if (Math.abs(u) + Math.abs(v) <= 1) return WHITE;
    return u * v > 0 ? BLUE : RED;
  });
  for (let y = Math.round(h / 2) - 2; y <= Math.round(h / 2) + 1; y += 2) {
    for (let x = Math.round(w / 2) - 2; x <= Math.round(w / 2) + 1; x++) set(s, x, y, GOLD);
  }
  return s;
}

function russianColour(w: number, h: number, corner: string, small: boolean): Sprite {
  const s = field(w, h, (x, y) => {
    const [u, v] = nrm(x, y, w, h);
    // equal-armed cross widening towards the edges
    const arm = 0.16 + 0.12 * Math.max(Math.abs(u), Math.abs(v));
    return Math.abs(u) < arm || Math.abs(v) < arm * (w / h) ? WHITE : corner;
  });
  const cx = w / 2, cy = h / 2;
  disc(s, cx, cy, small ? 3.6 : 5, small ? 3.2 : 4.6, ORANGE);
  return stamp(s, DOUBLE_EAGLE_SMALL, BLACK, cx, cy);
}

function austrianColour(w: number, h: number, small: boolean): Sprite {
  const seq = [RED, WHITE, YELLOW, BLACK];
  const s = field(w, h, (x, y) => {
    const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
    if (edge === 0) {
      const i = Math.floor((x + y) / 1);
      return seq[i % 4];
    }
    return YELLOW;
  });
  return stamp(s, small ? DOUBLE_EAGLE_SMALL : DOUBLE_EAGLE, BLACK, w / 2, h / 2);
}

function prussianColour(w: number, h: number, small: boolean): Sprite {
  const s = field(w, h, (x, y) => {
    const [u, v] = nrm(x, y, w, h);
    // flames: wedges from the centre to the corners
    const d = Math.abs(Math.abs(u) - Math.abs(v));
    const r = Math.max(Math.abs(u), Math.abs(v));
    return r > 0.6 && d < 0.05 + 0.35 * (r - 0.6) ? BLACK : WHITE;
  });
  disc(s, w / 2, h / 2, small ? 3.4 : 5, small ? 3.2 : 4.6, ORANGE, small ? undefined : GOLD);
  return stamp(s, small ? EAGLE_SMALL : EAGLE, BLACK, w / 2, h / 2);
}

function plainStripes(cols: string[], vertical = false): Pat {
  return (x, y, w, h) => cols[Math.min(cols.length - 1, Math.floor(((vertical ? x : y) / (vertical ? w : h)) * cols.length))];
}

/** The colour's field (no pole), or null for units that carried none. */
export function colourField(u: Uniform, year: number, mounted: boolean): Sprite | null {
  const pat: ColourPattern | 'grey' = u.colours ?? 'grey';
  const w = mounted ? 11 : 16, h = mounted ? 9 : 12;
  switch (pat) {
    case 'none':
      return null;
    case 'fr':
      return frenchColour(w, h, year);
    case 'br':
    case 'kgl':
      if (mounted) return guidon(w, h);
      return kingsColour(13, 10);
    case 'ru':
      // corners in the regiment's coat green (ordinary colours varied by regiment and inspection)
      return russianColour(w, h, shade(u.coat, 1.5), mounted);
    case 'cossack':
      return field(w, h, (x, y) => (x === w - 1 || y === 0 || y === h - 1 ? shade(CRIMSON, 0.7) : CRIMSON));
    case 'au':
      return austrianColour(w, h, mounted);
    case 'pr':
      return prussianColour(w, h, mounted);
    case 'saxon': {
      const s = field(w, h, (x, y) => (Math.min(x, y, w - 1 - x, h - 1 - y) === 0 ? GREEN : WHITE));
      const shield = mounted ? ['BYB', 'YgY', 'BYB'] : ['BYBY', 'YgYB', 'BYgY', 'YBYB', '.BY.'];
      return stamp(s, shield, BLACK, w / 2, h / 2, { Y: YELLOW, g: GREEN });
    }
    case 'pl':
      return stamp(field(w, h, () => CRIMSON), mounted ? EAGLE_SMALL : EAGLE, WHITE, w / 2, h / 2);
    case 'swe':
      return field(w, h, (x, y) => (Math.abs(x + 0.5 - w * 0.38) < (mounted ? 1 : 1.5) || Math.abs(y + 0.5 - h / 2) < (mounted ? 1 : 1.5) ? YELLOW : '#1f5aa6'));
    case 'nl':
      return field(w, h, plainStripes([RED, WHITE, BLUE]));
    case 'brunswick':
      return field(w, h, plainStripes([YELLOW, '#1f4fa0']));
    case 'nassau':
      return field(w, h, plainStripes([ORANGE, NAVY, ORANGE]));
    case 'it': {
      return field(w, h, (x, y) => {
        const [u, v] = nrm(x, y, w, h);
        if (Math.abs(u) < 0.32 && Math.abs(v) < 0.4) return GREEN;
        return Math.abs(u) + Math.abs(v) <= 1 ? WHITE : RED;
      });
    }
    case 'westph':
      return field(w, h, (x, y) => {
        const [u, v] = nrm(x, y, w, h);
        return Math.abs(u) + Math.abs(v) <= 1 ? WHITE : '#2a4a9a';
      });
    case 'wurt': {
      const s = field(w, h, () => YELLOW);
      const antler = mounted ? ['BBBBB.', 'B.B.B.'] : ['BBBBBBB', 'B.B.B.B'];
      let out = s;
      for (let i = 0; i < 3; i++) out = stamp(out, antler, BLACK, w / 2, ((i + 0.6) / 3.2) * h + 0.5);
      return out;
    }
    default:
      return field(w, h, plainStripes(u.flag, true));
  }
}

function guidon(w: number, h: number): Sprite {
  const s = field(w, h, (x, y) => {
    const notch = x >= w - 3 && Math.abs(y + 0.5 - h / 2) < (x - (w - 4)) * 0.9;
    return notch ? '' : CRIMSON;
  });
  for (let i = 0; i < s.px.length; i++) if (s.px[i] === '') s.px[i] = null;
  disc(s, w * 0.4, h / 2, 2, 2, GOLD);
  return s;
}

/** Apply a 2-frame wave: columns drift up/down with distance from the pole, folds shaded. */
function waved(f: Sprite, wave: 0 | 1): Sprite {
  const out = blank(f.w, f.h + 2);
  for (let x = 0; x < f.w; x++) {
    const ph = x * 0.8 + (wave ? Math.PI : 0);
    const amp = Math.min(1, x / 4);
    const dy = Math.round(Math.sin(ph) * amp);
    const dark = Math.cos(ph) * amp < -0.5;
    for (let y = 0; y < f.h; y++) {
      const c = f.px[y * f.w + x];
      if (c) set(out, x, y + 1 + dy, dark ? shade(c, 0.8) : c);
    }
  }
  return out;
}

/** Pole with finial; `eagle` = French gilt eagle, else a gilt spear point. Pole foot at (0, len - 1). */
function pole(len: number, eagle: boolean): Sprite {
  const s = blank(3, len + (eagle ? 4 : 2), 1, 0);
  for (let y = eagle ? 4 : 2; y < s.h; y++) set(s, 1, y, POLE);
  if (eagle) {
    set(s, 0, 0, GOLD);
    set(s, 2, 0, GOLD);
    set(s, 0, 1, GOLD);
    set(s, 1, 1, GOLD);
    set(s, 2, 1, GOLD);
    set(s, 1, 2, GOLD);
    set(s, 1, 3, GOLD);
  } else {
    set(s, 1, 0, GOLD);
    set(s, 1, 1, GOLD);
  }
  return s;
}

/**
 * Colour on its pole, as a sprite whose anchor is the bearer's anchor: the pole stands at (px, py0..py1)
 * relative to the anchor. Returns null when the unit carried no colours.
 */
export function colourSprite(
  u: Uniform | null,
  year: number,
  wave: 0 | 1,
  white: boolean,
  mounted: boolean,
): Sprite | null {
  let f: Sprite | null;
  if (white) f = field(mounted ? 9 : 12, mounted ? 7 : 9, () => WHITE);
  else f = u ? colourField(u, year, mounted) : field(mounted ? 11 : 16, mounted ? 9 : 12, () => '#9a9a9a');
  if (!f) return null;
  const isFr = !white && u?.colours === 'fr';
  const len = mounted ? 22 : 24;
  const p = pole(len, isFr);
  const top = p.h - len; // first pole pixel row
  let s = overlay(p, waved(f, wave), 2, top - 1);
  // British infantry: the King's and the regimental colour side by side
  if (!white && !mounted && u && (u.colours === 'br' || u.colours === 'kgl')) {
    const p2 = pole(len - 2, false);
    const reg = overlay(p2, waved(regimentalColour(13, 10, u.facing), (1 - wave) as 0 | 1), 2, p2.h - (len - 2) - 1);
    s = overlay(reg, s, -14, -2);
  }
  // anchor: the front pole's foot is the bearer's hand
  const front = frontPoleX(s);
  const [hx, hy] = mounted ? MOUNTED_HAND : FOOT_HAND;
  s.ax = front + 0.5 - hx;
  s.ay = s.h - hy;
  return s;
}

/** Pole foot relative to the bearer's anchor (body centre), texels: foot soldier, horseman. */
export const FOOT_HAND: [number, number] = [3, 2];
export const MOUNTED_HAND: [number, number] = [1, -3];

/** Column of the front (leftmost) pole: the first column whose bottom pixel is pole. */
function frontPoleX(s: Sprite): number {
  for (let x = 0; x < s.w; x++) if (s.px[(s.h - 1) * s.w + x] === POLE) return x;
  return 1;
}
