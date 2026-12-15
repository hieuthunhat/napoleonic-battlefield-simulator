/**
 * Tiny pixel-art toolkit for the detailed atlas: sprites are colour grids with a continuous anchor (the
 * point that lands on the world position), built from character templates, composed by overlay, mirrored
 * for the opposite facing, and painted as horizontal runs of fillRect.
 */

export interface Sprite {
  w: number;
  h: number;
  /** row-major, null = transparent */
  px: (string | null)[];
  /** anchor in sprite pixels (continuous: pixel (i, j) covers [i, i+1] x [j, j+1]) */
  ax: number;
  ay: number;
}

export type Key = Record<string, string | null | undefined>;

export function blank(w: number, h: number, ax = 0, ay = 0): Sprite {
  return { w, h, px: new Array<string | null>(w * h).fill(null), ax, ay };
}

/**
 * Template rows -> sprite. '.' and ' ' are transparent; any other char is looked up in `key` (a missing or
 * null entry is transparent too, so optional parts such as a plume can be switched off by the key).
 */
export function fromRows(rows: readonly string[], key: Key, ax = 0, ay = 0): Sprite {
  const w = Math.max(...rows.map((r) => r.length));
  const s = blank(w, rows.length, ax, ay);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const c = key[ch];
      if (c) s.px[y * w + x] = c;
    }
  });
  return s;
}

export const get = (s: Sprite, x: number, y: number): string | null =>
  x < 0 || y < 0 || x >= s.w || y >= s.h ? null : s.px[y * s.w + x];

export function set(s: Sprite, x: number, y: number, c: string | null): void {
  if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
  s.px[y * s.w + x] = c;
}

/**
 * Draw `top` over `base` with top's pixel (0, 0) at base pixel (dx, dy). The result grows as needed to hold
 * both (the base anchor is kept on the same base pixel). Returns a new sprite.
 */
export function overlay(base: Sprite, top: Sprite, dx: number, dy: number): Sprite {
  const x0 = Math.min(0, dx), y0 = Math.min(0, dy);
  const x1 = Math.max(base.w, dx + top.w), y1 = Math.max(base.h, dy + top.h);
  const out = blank(x1 - x0, y1 - y0, base.ax - x0, base.ay - y0);
  for (let y = 0; y < base.h; y++) for (let x = 0; x < base.w; x++) out.px[(y - y0) * out.w + (x - x0)] = base.px[y * base.w + x];
  for (let y = 0; y < top.h; y++) {
    for (let x = 0; x < top.w; x++) {
      const c = top.px[y * top.w + x];
      if (c) out.px[(y + dy - y0) * out.w + (x + dx - x0)] = c;
    }
  }
  return out;
}

/** Overlay with top's anchor placed on base's pixel (bx, by) (anchor-to-point placement). */
export const overlayAt = (base: Sprite, top: Sprite, bx: number, by: number): Sprite =>
  overlay(base, top, Math.round(bx - top.ax), Math.round(by - top.ay));

/** Left-right mirror (the anchor mirrors too). */
export function mirror(s: Sprite): Sprite {
  const out = blank(s.w, s.h, s.w - s.ax, s.ay);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) out.px[y * s.w + (s.w - 1 - x)] = s.px[y * s.w + x];
  return out;
}

/** Recolour: every pixel through f (null stays null). */
export function mapColours(s: Sprite, f: (c: string, x: number, y: number) => string | null): Sprite {
  const out = { ...s, px: s.px.slice() };
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const c = s.px[y * s.w + x];
      if (c) out.px[y * s.w + x] = f(c, x, y);
    }
  }
  return out;
}

/** Scale a '#rrggbb' colour's channels by k (< 1 darkens, > 1 lightens, clamped). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

/** Perceived luminance 0..1 of '#rrggbb'. */
export function luma(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** Bounding box of the opaque pixels, or null when empty. */
export function bounds(s: Sprite): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      if (!s.px[y * s.w + x]) continue;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** Crop to the opaque pixels (anchor kept on the same pixel). */
export function trim(s: Sprite): Sprite {
  const b = bounds(s);
  if (!b) return blank(1, 1, s.ax, s.ay);
  const out = blank(b.x1 - b.x0, b.y1 - b.y0, s.ax - b.x0, s.ay - b.y0);
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) out.px[y * out.w + x] = s.px[(y + b.y0) * s.w + x + b.x0];
  return out;
}

/** Paint as horizontal runs of equal colour; (ox, oy) = where the sprite's pixel (0, 0) goes. */
export function paint(
  s: Sprite,
  fill: (c: string, x: number, y: number, w: number, h: number) => void,
  ox: number,
  oy: number,
): void {
  for (let y = 0; y < s.h; y++) {
    let x = 0;
    while (x < s.w) {
      const c = s.px[y * s.w + x];
      if (!c) {
        x++;
        continue;
      }
      let e = x + 1;
      while (e < s.w && s.px[y * s.w + e] === c) e++;
      fill(c, ox + x, oy + y, e - x, 1);
      x = e;
    }
  }
}
