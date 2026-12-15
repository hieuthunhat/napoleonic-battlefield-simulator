/**
 * Pixel art for commanders on horseback and for riderless / fallen / rearing horses. Everything faces east;
 * mirror() for west. Built on the app's own horse so generals share scale and gait with the cavalry.
 */
import { horseman, outline, soldier, type HorsePose } from './detailArt';
import { UNIFORMS, headgearOf, type Uniform } from './palette';
import { blank, fromRows, mapColours, overlay, set, shade, type Key, type Sprite } from './pixelArt';

/**
 * A commander on horseback: the app's horse, a plain rider (no sabre) with gold epaulettes, sash and the
 * headgear that identifies him. Letters: O coat, o coat shade, F collar, G epaulette, R sash, T breeches,
 * B boots, S skin, N hair, H hat, P plume/trim, W cap, r cap band, k visor.
 */
export interface Gen {
  name: string; who: string; coat: string; collar: string; gold?: string; sash?: string; breeches: string;
  hair: string; hat: 'bataille' | 'colonne' | 'cap'; plume?: string; capCol?: string; band?: string;
  horse: string; cloth: string; edge?: string; note?: string;
}

const GOLD = '#d9b44a';
const RED = '#c2241f';
const WHITE = '#f2f2f2';

/** A nation's unnamed general; ADCs reuse it without sash/gold flourishes. */
const FR_GENERAL: Gen = {
  name: 'tướng Pháp', who: 'Pháp', coat: '#1e3577', collar: '#1e3577', gold: GOLD, sash: '#f0ead8', breeches: '#ece8dc', hair: '#3a2a1e',
  hat: 'colonne', plume: WHITE, horse: '#6b3a1e', cloth: '#1e3577', edge: GOLD,
};
const BR_GENERAL: Gen = {
  name: 'tướng Anh', who: 'Anh', coat: RED, collar: '#1b2f6e', gold: GOLD, sash: '#f0ead8', breeches: '#ece8dc', hair: '#3a2a1e',
  hat: 'colonne', plume: WHITE, horse: '#6b3a1e', cloth: '#1b2f6e', edge: GOLD,
};
const PR_GENERAL: Gen = {
  name: 'tướng Phổ', who: 'Phổ', coat: '#1e2a4a', collar: RED, gold: GOLD, sash: '#c9c9c9', breeches: '#7a7d84', hair: '#3a2a1e',
  hat: 'colonne', plume: WHITE, horse: '#3a2618', cloth: '#1e2a4a', edge: RED,
};
const RU_GENERAL: Gen = {
  name: 'tướng Nga', who: 'Nga', coat: '#1d3624', collar: RED, gold: GOLD, sash: '#e6a23a', breeches: '#ece8dc', hair: '#3a2a1e',
  hat: 'colonne', plume: WHITE, horse: '#6b4a2e', cloth: '#1d3624', edge: GOLD,
};
const AU_GENERAL: Gen = {
  name: 'tướng Áo', who: 'Áo', coat: '#ecebe4', collar: RED, gold: GOLD, sash: GOLD, breeches: '#ecebe4', hair: '#3a2a1e',
  hat: 'colonne', plume: '#2f8a3a', horse: '#3a2618', cloth: RED, edge: GOLD,
};
const SWE_GENERAL: Gen = {
  name: 'tướng Thụy Điển', who: 'Thụy Điển', coat: '#1e3a6e', collar: '#e3c34a', gold: GOLD, breeches: '#ece8dc', hair: '#3a2a1e',
  hat: 'colonne', plume: WHITE, horse: '#6b3a1e', cloth: '#1e3a6e', edge: '#e3c34a',
};
const adc = (g: Gen): Gen => ({ ...g, name: 'sĩ quan tùy tùng', sash: undefined, horse: '#5a3a1e' });

export const GENERALS: Record<string, Gen> = {
  napoleon: {
    name: 'Napoléon', who: 'Pháp · 1805–1815', coat: '#8e8c84', collar: '#2f5a34', breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'bataille', horse: '#d8d6d0', cloth: '#8a1f2a', edge: GOLD,
    note: 'Áo khoác xám (redingote grise) ngoài quân phục xanh lá kỵ binh Cận vệ, mũ hai sừng đội ngang, không lông chim; ngựa xám trắng.',
  },
  ney: {
    name: 'Ney', who: 'Thống chế Pháp', coat: '#1e3577', collar: '#1e3577', gold: GOLD, sash: '#f0ead8', breeches: '#ece8dc', hair: '#b8542a',
    hat: 'colonne', plume: WHITE, horse: '#6b3a1e', cloth: '#1e3577', edge: GOLD,
    note: 'Quân phục thống chế xanh thẫm thêu vàng, mũ viền lông trắng, tóc đỏ.',
  },
  soult: {
    name: 'Soult', who: 'Tham mưu trưởng Pháp 1815', coat: '#1e3577', collar: '#1e3577', gold: GOLD, sash: '#f0ead8', breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'colonne', plume: WHITE, horse: '#3a2618', cloth: '#1e3577', edge: GOLD,
  },
  wellington: {
    name: 'Wellington', who: 'Anh · 1815', coat: '#1c2333', collar: '#1c2333', breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'colonne', horse: '#8a4a22', cloth: '#1c2333',
    note: 'Áo khoác xanh thẫm giản dị, không quân hàm nổi, mũ hai sừng đội dọc không lông chim; ngựa hạt dẻ Copenhagen.',
  },
  blucher: {
    name: 'Blücher', who: 'Phổ · 1813–1815', coat: '#1e2a4a', collar: RED, gold: GOLD, sash: '#c9c9c9', breeches: '#7a7d84', hair: '#e6e6e6',
    hat: 'colonne', plume: WHITE, horse: '#3a2618', cloth: '#1e2a4a', edge: RED,
    note: 'Quân phục tướng Phổ xanh thẫm, cổ đỏ, tóc bạc. (Chi tiết mũ/ngựa chưa chắc chắn.)',
  },
  kutuzov: {
    name: 'Kutuzov', who: 'Nga · 1805, 1812', coat: '#24402c', collar: '#24402c', breeches: '#24402c', hair: '#cfcfcf',
    hat: 'cap', capCol: '#f2f0ea', band: RED, horse: '#6b4a2e', cloth: '#24402c',
    note: 'Áo choàng xanh lá giản dị, mũ lưỡi trai trắng viền đỏ (Borodino), không đeo quân hàm.',
  },
  alexander: {
    name: 'Alexander I', who: 'Nga · 1805, 1813', coat: '#1d3624', collar: RED, gold: GOLD, sash: '#e6a23a', breeches: '#ece8dc', hair: '#c9a46a',
    hat: 'colonne', plume: WHITE, horse: '#e2ded4', cloth: '#1d3624', edge: GOLD,
  },
  schwarzenberg: {
    name: 'Schwarzenberg', who: 'Áo · 1813', coat: '#ecebe4', collar: RED, gold: GOLD, sash: GOLD, breeches: RED, hair: '#3a2a1e',
    hat: 'colonne', plume: '#2f8a3a', horse: '#3a2618', cloth: RED, edge: GOLD,
  },
  'fr-adc': {
    name: 'sĩ quan tùy tùng', who: 'Pháp', coat: '#2b4fa8', collar: '#2b4fa8', gold: GOLD, breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'colonne', horse: '#5a3a1e', cloth: '#2b4fa8',
  },
  'br-adc': {
    name: 'sĩ quan tùy tùng', who: 'Anh', coat: RED, collar: '#1b2f6e', gold: GOLD, breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'colonne', plume: WHITE, horse: '#5a3a1e', cloth: '#1b2f6e',
  },
  // unnamed generals (Ney's colours without the red hair) and per-nation aides
  'fr-general': FR_GENERAL,
  'br-general': BR_GENERAL,
  'pr-general': PR_GENERAL,
  'ru-general': RU_GENERAL,
  'au-general': AU_GENERAL,
  'pr-adc': adc(PR_GENERAL),
  'ru-adc': adc(RU_GENERAL),
  'au-adc': adc(AU_GENERAL),
  barclay: { ...RU_GENERAL, name: 'Barclay de Tolly', who: 'Nga · 1812', gold: undefined, sash: undefined, plume: undefined, hair: '#8a7a66' },
  bagration: { ...RU_GENERAL, name: 'Bagration', who: 'Nga · 1805, 1812', hair: '#1a1410' },
  bernadotte: {
    name: 'Bernadotte', who: 'Thụy Điển · 1813', coat: '#1e3a6e', collar: '#e3c34a', gold: GOLD, sash: '#e3c34a', breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'colonne', plume: WHITE, horse: '#5a3a1e', cloth: '#1e3a6e', edge: '#e3c34a',
  },
  // Bernadotte's Swedish colours without his sash: unnamed Swedish generals and aides, not him
  'swe-general': SWE_GENERAL,
  'swe-adc': adc(SWE_GENERAL),
};

const SENT = '#ff00ff';
export function generalSprite(g: Gen, pose: HorsePose): Sprite {
  // the app's horse, with sentinel colours on everything but the horse so the rider can be cut away
  const u: Uniform = { ...UNIFORMS['fr-line'], coat: '#fe00fe', facing: SENT, pants: '#fe01fe', hat: '#fe02fe', horse: g.horse };
  const base = horseman(u, 'shako', pose, {});
  const keep = new Set([g.horse, shade(g.horse, 0.7), shade(g.horse, 0.45), '#201810']);
  let x0 = 99, y0 = 99, x1 = -1;
  for (let y = 0; y < base.h; y++) for (let x = 0; x < base.w; x++) {
    const c = base.px[y * base.w + x];
    if (c === SENT || c === shade(SENT, 0.75)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); }
  }
  let s = mapColours(base, (c) => (keep.has(c) ? c : null));
  // shabraque, laced
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y0 + 2; y++) set(s, x, y, g.edge && (y === y0 + 2 || x === x0) ? g.edge : g.cloth);
  const key: Key = {
    O: g.coat, o: shade(g.coat, 0.75), F: g.collar, G: g.gold ?? g.coat, R: g.sash ?? g.coat, T: g.breeches,
    B: '#18181a', S: '#e9bf98', N: g.hair, H: '#151515', P: g.plume ?? '#151515', W: g.capCol ?? '#f2f0ea', r: g.band ?? '#c2241f', k: '#18181a',
  };
  const rider = ['..NSS.', '..NSS.', '.GFOO.', '.OOOOS', '.ORRO.', '.oOTTT', '..TTB.', '...BB.'];
  const hat = g.hat === 'cap' ? ['.WWW.', '.rrrkk'] : g.hat === 'bataille' ? ['..H..', '.HHH.', '.HHH.'] : g.plume ? ['.PPPP.', 'HHHHHH'] : ['.HHHH.', 'HHHHHH'];
  const rx = x0 + 1, ry = y0 - (rider.length - 3);
  s = overlay(s, fromRows(rider, key), rx, ry);
  s = overlay(s, fromRows(hat, key), rx + (g.hat === 'colonne' ? 0 : 1), ry - hat.length + 1);
  return outline(s);
}

/** Strip the rider: keep only colours the foot figure of the same uniform doesn't use. */
export function horseOnly(u: Uniform, s: Sprite): Sprite {
  const rider = new Set<string>();
  for (const p of ['stand', 'fire', 'walk0', 'fallen'] as const) for (const c of soldier(u, headgearOf(u, 1815), 'side', p).px) if (c) rider.add(c);
  const o = s.px.find((c) => c && c.length === 9) ?? '';
  const kept = mapColours(s, (c) => (rider.has(c) || c === o ? null : c));
  return outline(kept);
}

/** A saddled horse with no rider, in the given coat colour. */
export function riderlessHorse(horse: string, pose: HorsePose): Sprite {
  const u: Uniform = { ...UNIFORMS['fr-line'], horse };
  return horseOnly(u, horseman(u, 'bicorne', pose, {}));
}

/** The riderless standing horse squashed to 40 % height (nearest sampling), outlined: a horse down on its side. */
export function lyingHorse(horse: string): Sprite {
  const s = riderlessHorse(horse, 'stand');
  const h = Math.max(1, Math.round(s.h * 0.4));
  const o = blank(s.w, h, s.ax, s.ay * (h / s.h));
  for (let y = 0; y < h; y++) {
    const sy = Math.min(s.h - 1, Math.floor(((y + 0.5) * s.h) / h));
    for (let x = 0; x < s.w; x++) o.px[y * s.w + x] = s.px[sy * s.w + x];
  }
  return outline(o);
}

/**
 * Nearest-neighbour rotation of a sprite about (hindX, bottom row), for pre-rendered `rear` frames. Positive
 * angles turn clockwise on screen. The output grows to fit and the anchor moves with the pixels.
 */
export function rearingHorseman(s: Sprite, hindX: number, angle: number): Sprite {
  const px = hindX + 0.5, py = s.h - 0.5;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const fwd = (x: number, y: number) => ({ x: px + cos * (x - px) - sin * (y - py), y: py + sin * (x - px) + cos * (y - py) });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [cx, cy] of [[0, 0], [s.w, 0], [0, s.h], [s.w, s.h]]) {
    const p = fwd(cx, cy);
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  const ox = Math.floor(x0 + 1e-9), oy = Math.floor(y0 + 1e-9);
  const w = Math.ceil(x1 - 1e-9) - ox, h = Math.ceil(y1 - 1e-9) - oy;
  const a = fwd(s.ax, s.ay);
  const o = blank(w, h, a.x - ox, a.y - oy);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = i + ox + 0.5 - px, dy = j + oy + 0.5 - py;
    const sx = Math.floor(px + cos * dx + sin * dy), sy = Math.floor(py - sin * dx + cos * dy);
    if (sx >= 0 && sy >= 0 && sx < s.w && sy < s.h) o.px[j * w + i] = s.px[sy * s.w + sx];
  }
  return o;
}

const NATION_RE = /^(fr|br|kgl|nl|brunswick|nassau|pr|ru|au|swe)(-|$)/;

/**
 * The nation whose generic general and aide (`${nation}-general`, `${nation}-adc`) draw a uniform id, bare
 * ('pr', the army roots) or prefixed ('pr-landwehr'): fr, br (incl. KGL, Dutch-Belgians, Brunswick,
 * Nassau), pr, ru, au, swe. Undefined for uniforms with no art of their own (Poles, Italians, Saxons,
 * Cossacks, …): the caller falls back to the side's nation, never to France by default.
 */
export function nationOfUniform(uniform: string): string | undefined {
  const m = NATION_RE.exec(uniform);
  if (!m) return undefined;
  const n = m[1]!;
  return n === 'kgl' || n === 'nl' || n === 'brunswick' || n === 'nassau' ? 'br' : n;
}

/** Which unnamed general represents a uniform id (e.g. 'kgl-light' -> 'br-general'); undefined if none. */
export function genericGeneralKey(uniform: string): string | undefined {
  const n = nationOfUniform(uniform);
  return n && `${n}-general`;
}
