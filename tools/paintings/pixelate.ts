/**
 * Painting → pixel-art background: downscale, quantise to a small palette, ordered (Bayer) dither,
 * write an 8-bit indexed PNG. Used for public/paintings/<id>.png (metadata in src/ui/paintings.ts).
 *
 *   npm run paintings -- --src <dir> [--fetch] [--only <id>] [--width 320] [--colours 32] [--dither 0.5]
 *
 * <dir> holds the Commons scans as <id>.jpg / <id>.png (keep it outside the repo; the originals are not
 * committed). With --fetch, missing scans are downloaded from Wikimedia Commons first (a 1920-px
 * thumbnail, or the original when smaller). The pixel functions do no file I/O, so tests can call them.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { PAINTINGS, type Painting } from '../../src/ui/paintings';

export interface Rgb {
  width: number;
  height: number;
  /** RGB, 3 bytes per pixel */
  data: Uint8Array;
}

export interface PixelateOptions {
  /** Output width in pixels (height keeps the aspect ratio). */
  width: number;
  /** Palette size, at most 256. */
  colours: number;
  /** Ordered-dither strength, 0 (none) to 1 (± half a typical palette step). */
  dither: number;
}

export const DEFAULTS: PixelateOptions = { width: 320, colours: 32, dither: 0.5 };

/** Box-filter (area-average) downscale to `w` × `h`. */
export function downscale(src: Rgb, w: number, h: number): Rgb {
  const out = new Uint8Array(w * h * 3);
  const sx = src.width / w;
  const sy = src.height / h;
  for (let y = 0; y < h; y++) {
    const y0 = y * sy;
    const y1 = y0 + sy;
    for (let x = 0; x < w; x++) {
      const x0 = x * sx;
      const x1 = x0 + sx;
      let r = 0, g = 0, b = 0, wt = 0;
      for (let yy = Math.floor(y0); yy < Math.min(src.height, Math.ceil(y1)); yy++) {
        const fy = Math.min(yy + 1, y1) - Math.max(yy, y0);
        for (let xx = Math.floor(x0); xx < Math.min(src.width, Math.ceil(x1)); xx++) {
          const f = fy * (Math.min(xx + 1, x1) - Math.max(xx, x0));
          const i = (yy * src.width + xx) * 3;
          r += src.data[i]! * f;
          g += src.data[i + 1]! * f;
          b += src.data[i + 2]! * f;
          wt += f;
        }
      }
      const o = (y * w + x) * 3;
      out[o] = Math.round(r / wt);
      out[o + 1] = Math.round(g / wt);
      out[o + 2] = Math.round(b / wt);
    }
  }
  return { width: w, height: h, data: out };
}

type Px = [number, number, number];

/** Median-cut palette of at most `n` colours, refined by a few k-means passes. Deterministic. */
export function buildPalette(img: Rgb, n: number): Px[] {
  const px: Px[] = [];
  for (let i = 0; i < img.data.length; i += 3) px.push([img.data[i]!, img.data[i + 1]!, img.data[i + 2]!]);
  // median cut: split the box with the widest channel range (weighted by population) until n boxes
  let boxes: Px[][] = [px];
  while (boxes.length < n) {
    let best = -1, bestScore = 0, bestCh = 0;
    boxes.forEach((b, bi) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const p of b) { if (p[c]! < lo) lo = p[c]!; if (p[c]! > hi) hi = p[c]!; }
        const score = (hi - lo) * Math.sqrt(b.length);
        if (score > bestScore) { bestScore = score; best = bi; bestCh = c; }
      }
    });
    if (best < 0) break;
    const b = boxes[best]!.slice().sort((p, q) => p[bestCh]! - q[bestCh]!);
    const mid = b.length >> 1;
    boxes = [...boxes.slice(0, best), b.slice(0, mid), b.slice(mid), ...boxes.slice(best + 1)];
  }
  let pal: Px[] = boxes.map((b) => mean(b));
  // k-means refinement
  for (let it = 0; it < 6; it++) {
    const sums = pal.map(() => [0, 0, 0, 0]);
    for (const p of px) {
      const s = sums[nearest(pal, p[0], p[1], p[2])]!;
      s[0]! += p[0]; s[1]! += p[1]; s[2]! += p[2]; s[3]! += 1;
    }
    pal = pal.map((c, i) => {
      const s = sums[i]!;
      return s[3]! ? [Math.round(s[0]! / s[3]!), Math.round(s[1]! / s[3]!), Math.round(s[2]! / s[3]!)] : c;
    });
  }
  return pal;
}

function mean(b: Px[]): Px {
  let r = 0, g = 0, bl = 0;
  for (const p of b) { r += p[0]; g += p[1]; bl += p[2]; }
  return [Math.round(r / b.length), Math.round(g / b.length), Math.round(bl / b.length)];
}

/** Index of the nearest palette colour (weighted RGB distance, closer to perceived difference). */
export function nearest(pal: Px[], r: number, g: number, b: number): number {
  let best = 0, bd = Infinity;
  for (let i = 0; i < pal.length; i++) {
    const c = pal[i]!;
    const dr = r - c[0], dg = g - c[1], db = b - c[2];
    const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Map every pixel to the palette with a 4×4 ordered dither; returns one palette index per pixel. */
export function ditherToPalette(img: Rgb, pal: Px[], strength: number): Uint8Array {
  // dither amplitude: a fraction of the mean nearest-neighbour spacing of the palette
  let spacing = 0;
  for (const c of pal) {
    let bd = Infinity;
    for (const d of pal) {
      if (d === c) continue;
      bd = Math.min(bd, Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]));
    }
    spacing += Number.isFinite(bd) ? bd : 0;
  }
  const amp = (spacing / Math.max(1, pal.length)) * strength;
  const out = new Uint8Array(img.width * img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const t = (BAYER4[(y & 3) * 4 + (x & 3)]! + 0.5) / 16 - 0.5;
      const i = (y * img.width + x) * 3;
      const o = t * amp;
      out[y * img.width + x] = nearest(pal, img.data[i]! + o, img.data[i + 1]! + o, img.data[i + 2]! + o);
    }
  }
  return out;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Encode an 8-bit indexed (palette) PNG: much smaller than RGB for a 32-colour image. */
export function encodeIndexedPng(w: number, h: number, idx: Uint8Array, pal: Px[]): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // colour type: palette
  const plte = Buffer.from(pal.flat());
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w + 1)] = 0; // filter: none (palette data compresses best unfiltered)
    raw.set(idx.subarray(y * w, (y + 1) * w), y * (w + 1) + 1);
  }
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('PLTE', plte), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))]);
}

/** The whole conversion: scan → indexed PNG bytes. */
export function pixelate(src: Rgb, opt: PixelateOptions = DEFAULTS): { png: Buffer; width: number; height: number; colours: number } {
  const w = Math.min(opt.width, src.width);
  const h = Math.max(1, Math.round((src.height / src.width) * w));
  const small = downscale(src, w, h);
  const pal = buildPalette(small, Math.min(256, opt.colours));
  const idx = ditherToPalette(small, pal, opt.dither);
  return { png: encodeIndexedPng(w, h, idx, pal), width: w, height: h, colours: pal.length };
}

/** Decode a JPEG or PNG file to RGB. */
export function decodeImage(bytes: Buffer): Rgb {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    const png = PNG.sync.read(bytes);
    const data = new Uint8Array(png.width * png.height * 3);
    for (let i = 0, j = 0; i < png.data.length; i += 4, j += 3) {
      data[j] = png.data[i]!; data[j + 1] = png.data[i + 1]!; data[j + 2] = png.data[i + 2]!;
    }
    return { width: png.width, height: png.height, data };
  }
  const img = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: false, maxMemoryUsageInMB: 1024 });
  return { width: img.width, height: img.height, data: img.data };
}

const UA = 'pixel-painting-converter/1.0 (static-site asset build)';

async function fetchScan(p: Painting, dir: string): Promise<string> {
  const api = new URL('https://commons.wikimedia.org/w/api.php');
  for (const [k, v] of Object.entries({ action: 'query', titles: `File:${p.commonsFile}`, prop: 'imageinfo', iiprop: 'url', iiurlwidth: '1920', format: 'json' })) {
    api.searchParams.set(k, v);
  }
  const info = (await (await fetch(api, { headers: { 'User-Agent': UA } })).json()) as {
    query: { pages: Record<string, { imageinfo?: { thumburl?: string; url: string }[] }> };
  };
  const ii = Object.values(info.query.pages)[0]?.imageinfo?.[0];
  if (!ii) throw new Error(`No Commons file "${p.commonsFile}"`);
  const url = (ii.thumburl ?? ii.url).split('?')[0]!;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const file = join(dir, `${p.id}.${bytes[0] === 0x89 ? 'png' : 'jpg'}`);
  writeFileSync(file, bytes);
  return file;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const src = arg('src');
  if (!src) throw new Error('usage: npm run paintings -- --src <dir> [--fetch] [--only <id>] [--width N] [--colours N] [--dither F] [--out dir]');
  mkdirSync(src, { recursive: true });
  const out = resolve(arg('out') ?? 'public/paintings');
  mkdirSync(out, { recursive: true });
  const opt: PixelateOptions = {
    width: Number(arg('width') ?? DEFAULTS.width),
    colours: Number(arg('colours') ?? DEFAULTS.colours),
    dither: Number(arg('dither') ?? DEFAULTS.dither),
  };
  const only = arg('only');
  for (const p of PAINTINGS) {
    if (only && p.id !== only) continue;
    let file = [`${p.id}.jpg`, `${p.id}.png`].map((f) => join(src, f)).find((f) => existsSync(f));
    if (!file && process.argv.includes('--fetch')) file = await fetchScan(p, src);
    if (!file) throw new Error(`Missing scan for "${p.id}" in ${src} (use --fetch)`);
    const r = pixelate(decodeImage(readFileSync(file)), opt);
    writeFileSync(join(out, `${p.id}.png`), r.png);
    console.log(`${p.id}: ${r.width}×${r.height}, ${r.colours} colours, ${(r.png.length / 1024).toFixed(1)} KB`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
