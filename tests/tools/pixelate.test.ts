import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { buildPalette, downscale, encodeIndexedPng, pixelate, type Rgb } from '../../tools/paintings/pixelate';

/** A smooth synthetic "painting": horizontal hue ramp, vertical brightness ramp. */
function gradient(w: number, h: number): Rgb {
  const data = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      data[i] = Math.round((x / (w - 1)) * 255);
      data[i + 1] = Math.round((y / (h - 1)) * 255);
      data[i + 2] = 128;
    }
  }
  return { width: w, height: h, data };
}

describe('pixelate', () => {
  it('downscale averages the covered area', () => {
    const src: Rgb = { width: 2, height: 1, data: new Uint8Array([0, 0, 0, 200, 100, 50]) };
    expect([...downscale(src, 1, 1).data]).toEqual([100, 50, 25]);
  });

  it('builds at most N palette colours', () => {
    const pal = buildPalette(gradient(64, 48), 16);
    expect(pal.length).toBeLessThanOrEqual(16);
    expect(new Set(pal.map((c) => c.join())).size).toBeGreaterThan(8);
  });

  it('writes a valid indexed PNG with the target size and palette', () => {
    const r = pixelate(gradient(800, 400), { width: 200, colours: 24, dither: 0.5 });
    expect([r.width, r.height]).toEqual([200, 100]);
    const png = PNG.sync.read(r.png);
    expect([png.width, png.height]).toEqual([200, 100]);
    const colours = new Set<number>();
    for (let i = 0; i < png.data.length; i += 4) colours.add((png.data[i]! << 16) | (png.data[i + 1]! << 8) | png.data[i + 2]!);
    expect(colours.size).toBeLessThanOrEqual(24);
    // colour type 3 (palette) in IHDR
    expect(r.png[25]).toBe(3);
  });

  it('encodes palette indices exactly', () => {
    const buf = encodeIndexedPng(2, 1, new Uint8Array([1, 0]), [[10, 20, 30], [200, 100, 0]]);
    expect([...PNG.sync.read(buf).data]).toEqual([200, 100, 0, 255, 10, 20, 30, 255]);
  });
});
