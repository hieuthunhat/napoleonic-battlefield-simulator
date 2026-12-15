// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Texture, type Rectangle } from 'pixi.js';
import { ARMS } from '../../src/data/schema';
import { POSES, type AtlasCanvas } from '../../src/render/atlas';
import { buildDetailAtlas, DETAIL_METRES_PER_TEXEL } from '../../src/render/detailAtlas';
import { UNIFORMS } from '../../src/render/palette';
import { CAV_SPACING, GUN_SPACING, INF_SPACING } from '../../src/sim/formation';

interface Rect { x: number; y: number; w: number; h: number; style: string }

/** jsdom has no 2D canvas: record fillRect calls instead of drawing pixels. */
function build(year?: number) {
  const rects: Rect[] = [];
  const ctx = {
    fillStyle: '' as string,
    fillRect(x: number, y: number, w: number, h: number) { rects.push({ x, y, w, h, style: this.fillStyle }); },
    clearRect() {},
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as AtlasCanvas;
  const atlas = buildDetailAtlas({ createCanvas: () => canvas, makeTexture: () => Texture.EMPTY, year });
  return { atlas, rects, canvas };
}

const inside = (r: Rect, f: Rectangle) => r.x >= f.x && r.y >= f.y && r.x + r.w <= f.x + f.width && r.y + r.h <= f.y + f.height;
/** Painted pixels of a frame, relative to the frame, as a comparable string. */
const look = (rects: Rect[], f: Rectangle) =>
  rects.filter((r) => inside(r, f)).map((r) => `${r.x - f.x},${r.y - f.y},${r.w},${r.style}`).sort().join(';');
const colours = (rects: Rect[], f: Rectangle) => new Set(rects.filter((r) => inside(r, f)).map((r) => r.style));

describe('buildDetailAtlas', () => {
  const { atlas, rects, canvas } = build(1815);

  it('is 0.5 m per texel and fits one texture', () => {
    expect(atlas.metresPerTexel).toBe(DETAIL_METRES_PER_TEXEL);
    expect(canvas.width).toBeLessThanOrEqual(2048);
    expect(canvas.height).toBeLessThanOrEqual(2048);
  });

  it('has a painted frame with an anchor inside it for every uniform × arm × pose × frame × facing', () => {
    for (const uniform of Object.keys(UNIFORMS)) {
      for (const arm of ARMS) {
        for (const pose of POSES) {
          for (const fr of [0, 1] as const) {
            for (const q of [0, 1, 2, 3] as const) {
              const f = atlas.frame(uniform, arm, pose, fr, q);
              const id = `${uniform}/${arm}/${pose}/${fr}/${q}`;
              expect(f.x + f.width, id).toBeLessThanOrEqual(canvas.width);
              expect(f.y + f.height, id).toBeLessThanOrEqual(canvas.height);
              expect(rects.some((r) => inside(r, f)), `${id} painted`).toBe(true);
              const [ax, ay] = atlas.anchor(f);
              expect(ax, id).toBeGreaterThan(0);
              expect(ax, id).toBeLessThan(1);
              expect(ay, id).toBeGreaterThan(0);
              expect(ay, id).toBeLessThan(1);
              expect(atlas.sub(f).defaultAnchor).toEqual({ x: ax, y: ay });
            }
          }
        }
      }
    }
  });

  it('every fillRect lands inside exactly one frame (no bleed between frames)', () => {
    const frames = atlas.allFrames();
    for (const r of rects) expect(frames.filter((f) => inside(r, f)).length, JSON.stringify(r)).toBe(1);
  });

  it('figures fit their formation slot across the front (true ground scale reads)', () => {
    const m = DETAIL_METRES_PER_TEXEL;
    for (const uniform of Object.keys(UNIFORMS)) {
      for (const pose of POSES) {
        for (const q of [0, 1, 2, 3] as const) {
          const foot = atlas.frame(uniform, 'infantry', pose, 0, q);
          if (pose !== 'fallen') expect(foot.width * m, `${uniform}/${pose}/${q}`).toBeLessThanOrEqual(INF_SPACING);
          if (pose !== 'fallen') expect(foot.height * m, `${uniform}/${pose}/${q}`).toBeLessThanOrEqual(9.5);
        }
        // the horse itself; lances and sabres may reach over the next file
        if (pose !== 'fallen' && pose !== 'rear' && !UNIFORMS[uniform].pennon) { // a rearing horse is wider by design
          expect(atlas.frame(uniform, 'cavalry', pose, 0, 1).width * m, `${uniform}/${pose}`).toBeLessThanOrEqual(CAV_SPACING);
        }
      }
    }
    for (const q of [0, 1, 2, 3] as const) expect(atlas.gun(q, 'fr-artillery').width * m).toBeLessThanOrEqual(GUN_SPACING / 2);
  });

  it('views differ by facing; west mirrors east; walk frames differ', () => {
    const f = (q: 0 | 1 | 2 | 3, pose: 'stand' | 'walk' = 'stand', fr: 0 | 1 = 0) => atlas.frame('br-line', 'infantry', pose, fr, q);
    const looks = [0, 1, 2, 3].map((q) => look(rects, f(q as 0)));
    expect(new Set(looks).size).toBe(4);
    expect(f(1).width).toBe(f(3).width);
    expect(look(rects, f(2, 'walk', 0))).not.toBe(look(rects, f(2, 'walk', 1)));
    const east = atlas.frame('fr-cuirassier', 'cavalry', 'stand', 0, 1);
    const west = atlas.frame('fr-cuirassier', 'cavalry', 'stand', 0, 3);
    expect(east).not.toBe(west);
    expect(east.width).toBe(west.width);
    expect(look(rects, atlas.frame('fr-cuirassier', 'cavalry', 'walk', 0, 1))).not.toBe(look(rects, atlas.frame('fr-cuirassier', 'cavalry', 'walk', 1, 1)));
    // a cuirassier shows the cuirass colour, a Cossack is drawn differently from a hussar in the same colours
    expect(colours(rects, east).has(UNIFORMS['fr-cuirassier'].cuirass!)).toBe(true);
    expect(look(rects, atlas.frame('cossack', 'cavalry', 'stand', 0, 1))).not.toBe(look(rects, atlas.frame('ru-uhlan', 'cavalry', 'stand', 0, 1)));
  });

  it('gun crews: a frame per uniform × drill pose × facing; ram strokes differ; tools point at the gun', () => {
    const poses = ['stand', 'walk', 'ram', 'load', 'aim', 'match', 'linstock'] as const;
    for (const uniform of Object.keys(UNIFORMS)) {
      for (const pose of poses) {
        for (const q of [0, 1, 2, 3] as const) {
          const r = atlas.crew(uniform, pose, 0, q);
          expect(r.width * DETAIL_METRES_PER_TEXEL, `${uniform}/${pose}/${q}`).toBeLessThanOrEqual(GUN_SPACING / 2);
          const [ax, ay] = atlas.anchor(r);
          expect(ax).toBeGreaterThan(0);
          expect(ay).toBeGreaterThan(0);
        }
      }
    }
    expect(look(rects, atlas.crew('fr-artillery', 'ram', 0, 0))).not.toBe(look(rects, atlas.crew('fr-artillery', 'ram', 1, 0)));
    expect(look(rects, atlas.crew('fr-artillery', 'aim', 0, 2))).not.toBe(look(rects, atlas.crew('fr-artillery', 'stand', 0, 2)));
    // facing north the sponger stands right of the muzzle: his staff reaches left, past his body's anchor
    const ram = atlas.crew('fr-artillery', 'ram', 0, 0);
    expect(atlas.anchor(ram)[0]).toBeGreaterThan(0.5);
    const ramS = atlas.crew('fr-artillery', 'ram', 0, 2);
    expect(atlas.anchor(ramS)[0]).toBeLessThan(0.5);
    expect(atlas.crew('no-such', 'load', 0, 1).width).toBeGreaterThan(0);
  });

  it('guns take the carriage colour of their nation', () => {
    expect(atlas.gun(1, 'au-artillery')).not.toBe(atlas.gun(1, 'fr-artillery'));
    expect(atlas.gun(1, 'ru-artillery')).not.toBe(atlas.gun(3, 'ru-artillery'));
    expect(atlas.gun(1, 'no-such').width).toBeGreaterThan(0);
  });

  it('flags: white flag for all; none for rifles; eagles for Russia, Austria, Prussia', () => {
    for (const uniform of Object.keys(UNIFORMS)) {
      for (const mounted of [false, true]) {
        for (const wave of [0, 1] as const) {
          expect(atlas.flag(uniform, wave, true, mounted)).not.toBeNull();
          const r = atlas.flag(uniform, wave, false, mounted);
          if (UNIFORMS[uniform].colours === 'none') expect(r, uniform).toBeNull();
          else expect(r, `${uniform}/${mounted}/${wave}`).not.toBeNull();
        }
      }
    }
    expect(atlas.flag('br-rifles', 0, false, false)).toBeNull();
    expect(atlas.flag('fr-line', 0, true, false)).toBe(atlas.flag('br-line', 0, true, false));
    expect(atlas.flag('fr-line', 0, false, false)).not.toEqual(atlas.flag('fr-line', 1, false, false));
    const black = '#141414';
    for (const u of ['ru', 'au', 'pr']) expect(colours(rects, atlas.flag(u, 0, false, false)!).has(black), u).toBe(true);
    expect(colours(rects, atlas.flag('au', 0, false, false)!).has('#ecc83a')).toBe(true); // yellow Ordinärfahne
    expect(colours(rects, atlas.flag('ru', 0, false, false)!).has('#e8a22c')).toBe(true); // orange medallion
  });

  it('French colours follow the year: 1804 lozenge up to 1812, tricolour from 1813', () => {
    const at = (year: number) => {
      const b = build(year);
      return look(b.rects, b.atlas.flag('fr-line', 0, false, false)!);
    };
    expect(at(1805)).toBe(at(1812));
    expect(at(1813)).toBe(at(1815));
    expect(at(1812)).not.toBe(at(1813));
    // Austria does not change between Austerlitz and Leipzig
    const au = (year: number) => {
      const b = build(year);
      return look(b.rects, b.atlas.flag('au', 0, false, false)!);
    };
    expect(au(1805)).toBe(au(1813));
  });

  it('headgear follows the year (French line: bicorne in 1805, shako later)', () => {
    const fr = (year: number) => {
      const b = build(year);
      return look(b.rects, b.atlas.frame('fr-line', 'infantry', 'stand', 0, 2));
    };
    expect(fr(1805)).not.toBe(fr(1812));
    expect(fr(1812)).toBe(fr(1815));
  });

  it('unknown uniform falls back instead of throwing', () => {
    expect(atlas.frame('no-such', 'infantry', 'stand', 0, 0).width).toBeGreaterThan(0);
    expect(atlas.flag('no-such', 0, false, false)).not.toBeNull();
  });

  it('has rear, general, riderless, lying and star frames', () => {
    const rear = atlas.frame('fr-cuirassier', 'cavalry', 'rear', 0, 1);
    const stand = atlas.frame('fr-cuirassier', 'cavalry', 'stand', 0, 1);
    expect(look(rects, rear)).not.toBe(look(rects, stand));
    const e = atlas.general('napoleon', 'stand', 1);
    const w = atlas.general('napoleon', 'stand', 3);
    expect(e).not.toBe(w);
    expect([e.x, e.y]).not.toEqual([w.x, w.y]);
    expect([e.width, e.height]).toEqual([w.width, w.height]);
    expect(atlas.general('napoleon', 'walk1', 0).width).toBeGreaterThan(0);
    expect(atlas.marker('star').width).toBe(7);
    expect(atlas.marker('star').height).toBe(7);
    expect(atlas.riderless('br-heavy-cav', 'walk0', 1).width).toBeGreaterThan(0);
    expect(atlas.lyingHorse('br-heavy-cav').width).toBeGreaterThan(0);
    expect(atlas.riderless('no-such', 'stand', 2).width).toBeGreaterThan(0);
  });

  it('atlas stays 1024 wide and at most 4096 tall', () => {
    expect(canvas.width).toBe(1024);
    expect(canvas.height).toBeLessThanOrEqual(4096);
  });
});
