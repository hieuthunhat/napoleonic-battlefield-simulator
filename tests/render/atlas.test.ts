// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import { ARMS } from '../../src/data/schema';
import { buildAtlas, POSES, type AtlasCanvas } from '../../src/render/atlas';
import { UNIFORMS } from '../../src/render/palette';

interface Rect { x: number; y: number; w: number; h: number; style: string }

/** jsdom has no 2D canvas: record fillRect calls instead of drawing pixels. */
function stubCanvas(): { canvas: AtlasCanvas; rects: Rect[]; size: () => [number, number] } {
  const rects: Rect[] = [];
  const ctx = {
    fillStyle: '' as string,
    fillRect(x: number, y: number, w: number, h: number) { rects.push({ x, y, w, h, style: this.fillStyle }); },
    clearRect() {},
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as AtlasCanvas;
  return { canvas, rects, size: () => [canvas.width, canvas.height] };
}

const build = () => {
  const s = stubCanvas();
  const atlas = buildAtlas({ createCanvas: () => s.canvas, makeTexture: () => Texture.EMPTY });
  return { atlas, ...s };
};

const inside = (r: Rect, f: { x: number; y: number; width: number; height: number }) =>
  r.x >= f.x && r.y >= f.y && r.x + r.w <= f.x + f.width && r.y + r.h <= f.y + f.height;

describe('buildAtlas', () => {
  it('atlas has a frame for every UNIFORMS key × arm × pose × frame', () => {
    const { atlas, rects, size } = build();
    const [W, H] = size();
    expect(W).toBeGreaterThan(0);
    expect(H).toBeGreaterThan(0);
    for (const uniform of Object.keys(UNIFORMS)) {
      for (const arm of ARMS) {
        for (const pose of POSES) {
          for (const fr of [0, 1] as const) {
            for (const q of [0, 1, 2, 3] as const) {
              const f = atlas.frame(uniform, arm, pose, fr, q);
              expect(f, `${uniform}/${arm}/${pose}/${fr}/${q}`).toBeDefined();
              expect(f.width).toBeGreaterThan(0);
              expect(f.x + f.width).toBeLessThanOrEqual(W);
              expect(f.y + f.height).toBeLessThanOrEqual(H);
              // something was painted inside the frame
              expect(rects.some((r) => inside(r, f)), `${uniform}/${arm}/${pose}/${fr} painted`).toBe(true);
            }
          }
        }
      }
    }
  });

  it('every fillRect lands inside exactly one cell (no bleed between frames)', () => {
    const { atlas, rects } = build();
    const frames = atlas.allFrames();
    for (const r of rects) expect(frames.filter((f) => inside(r, f)).length, JSON.stringify(r)).toBe(1);
  });

  it('infantry is 2x3 px in the uniform colours (prototype drawSoldier)', () => {
    const { atlas, rects } = build();
    const u = UNIFORMS['fr-line'];
    const f = atlas.frame('fr-line', 'infantry', 'stand', 0, 0);
    const mine = rects.filter((r) => inside(r, f));
    const ox = f.x + atlas.origin.figure[0] - 1, oy = f.y + atlas.origin.figure[1] - 1; // prototype X, Y
    expect(mine).toEqual([
      { x: ox, y: oy, w: 2, h: 1, style: u.hat },
      { x: ox, y: oy + 1, w: 2, h: 1, style: u.coat },
      { x: ox, y: oy + 2, w: 2, h: 1, style: u.pants },
    ]);
  });

  it('cavalry is 4x4 incl. rider and faces its head the way it rides', () => {
    const { atlas, rects } = build();
    const east = atlas.frame('fr-cuirassier', 'cavalry', 'stand', 0, 1);
    const west = atlas.frame('fr-cuirassier', 'cavalry', 'stand', 0, 3);
    expect(east).not.toEqual(west);
    const horse = UNIFORMS['fr-cuirassier'].horse;
    const body = rects.find((r) => inside(r, east) && r.style === horse && r.w === 4);
    expect(body).toMatchObject({ w: 4, h: 2 });
  });

  it('walk frames differ, stand frames do not', () => {
    const { atlas } = build();
    expect(atlas.frame('br-line', 'infantry', 'walk', 0, 0)).not.toEqual(atlas.frame('br-line', 'infantry', 'walk', 1, 0));
    expect(atlas.frame('br-line', 'infantry', 'stand', 0, 0)).toEqual(atlas.frame('br-line', 'infantry', 'stand', 1, 0));
  });

  it('flags, white flag, guns and markers exist', () => {
    const { atlas } = build();
    for (const uniform of Object.keys(UNIFORMS)) {
      for (const mounted of [false, true]) {
        for (const wave of [0, 1] as const) {
          expect(atlas.flag(uniform, wave, false, mounted)!.width).toBeGreaterThan(0);
          expect(atlas.flag(uniform, wave, true, mounted)!.width).toBeGreaterThan(0);
        }
      }
    }
    expect(atlas.flag('fr-line', 0, true, false)).toEqual(atlas.flag('br-line', 0, true, false));
    for (const q of [0, 1, 2, 3] as const) expect(atlas.gun(q).width).toBeGreaterThan(0);
    // gun crews fall back to the foot frames at this scale
    expect(atlas.crew('fr-artillery', 'ram', 0, 0)).toBe(atlas.frame('fr-artillery', 'artillery', 'stand', 0, 0));
    expect(atlas.crew('fr-artillery', 'walk', 1, 2)).toBe(atlas.frame('fr-artillery', 'artillery', 'walk', 1, 2));
    expect(atlas.marker('wavering')).not.toEqual(atlas.marker('routed'));
  });

  it('Austerlitz/Borodino/Leipzig keys build frames; every cavalry key has a horse', () => {
    const cavalry = [
      'ru-cuirassier', 'ru-dragoon', 'ru-hussar', 'ru-uhlan', 'cossack', 'au-cuirassier', 'au-chevauleger',
      'au-hussar', 'au-uhlan', 'pr-cav', 'saxon-cav', 'pl-cav', 'fr-carabinier',
    ];
    const foot = [
      'ru-guard', 'ru-jager', 'ru-opolchenie', 'ru-artillery', 'au-grenadier', 'au-grenz', 'au-artillery',
      'pr-landwehr', 'pr-artillery', 'swe', 'saxon', 'pl', 'it', 'westph', 'wurt',
    ];
    const { atlas, rects } = build();
    for (const key of [...cavalry, ...foot]) {
      expect(UNIFORMS[key], key).toBeDefined();
      for (const arm of ARMS) {
        const f = atlas.frame(key, arm, 'stand', 0, 1);
        expect(rects.some((r) => inside(r, f)), `${key}/${arm}`).toBe(true);
      }
    }
    for (const key of cavalry) expect(UNIFORMS[key].horse, key).toMatch(/^#[0-9a-f]{6}$/);
    for (const key of ['ru-uhlan', 'cossack', 'au-uhlan', 'pl-cav']) expect(UNIFORMS[key].pennon, key).toBe(1);
    for (const key of ['ru-cuirassier', 'au-cuirassier', 'saxon-cav', 'fr-carabinier']) {
      expect(UNIFORMS[key].cuirass, key).toMatch(/^#[0-9a-f]{6}$/);
    }
    // a new key is not drawn with the grey fallback
    const ru = atlas.frame('ru-guard', 'infantry', 'stand', 0, 0);
    expect(rects.filter((r) => inside(r, ru)).map((r) => r.style)).toContain(UNIFORMS['ru-guard'].coat);
  });

  it('unknown uniform falls back instead of throwing', () => {
    const { atlas } = build();
    expect(atlas.frame('no-such', 'infantry', 'stand', 0, 0).width).toBeGreaterThan(0);
  });

  it('coarse atlas has general, riderless, lying and star frames', () => {
    const { atlas } = build();
    expect(atlas.general('napoleon', 'stand', 1).width).toBeGreaterThan(0);
    expect(atlas.riderless('br-heavy-cav', 'walk0', 1).width).toBeGreaterThan(0);
    expect(atlas.lyingHorse('br-heavy-cav').width).toBeGreaterThan(0);
    expect(atlas.marker('star').width).toBeGreaterThan(0);
    expect(atlas.frame('fr-cuirassier', 'cavalry', 'rear', 0, 1)).toBe(atlas.frame('fr-cuirassier', 'cavalry', 'stand', 0, 1));
  });
});
