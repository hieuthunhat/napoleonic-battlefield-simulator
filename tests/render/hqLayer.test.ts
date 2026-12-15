// @vitest-environment jsdom
import { Container, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { buildAtlas, type AtlasCanvas } from '../../src/render/atlas';
import { Camera } from '../../src/render/camera';
import { buildDetailAtlas } from '../../src/render/detailAtlas';
import { HqLayer } from '../../src/render/hqLayer';
import type { HqRider } from '../../src/sim/hq';

function stubCanvas(): AtlasCanvas {
  const ctx = { fillStyle: '' as string, fillRect() {}, clearRect() {} };
  return { width: 0, height: 0, getContext: () => ctx } as unknown as AtlasCanvas;
}
const coarse = buildAtlas({ createCanvas: stubCanvas, makeTexture: () => Texture.EMPTY });
const detail = buildDetailAtlas({ createCanvas: stubCanvas, makeTexture: () => Texture.EMPTY });
const cam = new Camera(1000, 800, 8000, 6000);

/** an army group: the general, 3 staff, 4 escorts */
function group(): HqRider[] {
  const r: HqRider[] = [{ key: 'g', art: 'fr-general', x: 100, y: 100, facing: 1, moving: true, general: { name: 'Napoleon', id: 'nap' } }];
  for (let i = 0; i < 3; i++) r.push({ key: `s${i}`, art: 'fr-adc', x: 90 + i * 5, y: 110 + i, facing: 1, moving: false });
  for (let i = 0; i < 4; i++) r.push({ key: `e${i}`, art: 'fr-guard-cav', x: 120, y: 90 + i * 4, facing: 1, moving: false });
  return r;
}
const pcs = (c: Container) => c.children.map((ch) => (ch as unknown as { particleChildren: unknown[] }).particleChildren.length);

describe('HqLayer', () => {
  it('draws 8 riders and 1 star for an army group', () => {
    const c = new Container();
    const l = new HqLayer(c);
    l.draw(group(), coarse, cam, 0, true);
    expect(l.ridersDrawn).toBe(8);
    expect(l.starsDrawn).toBe(1);
    expect(pcs(c)).toEqual([8, 1]);
  });

  it('draws no star when showStar is false', () => {
    const c = new Container();
    const l = new HqLayer(c);
    l.draw(group(), detail, cam, 0, false);
    expect(pcs(c)).toEqual([8, 0]);
  });

  it('empties the previous atlas when the atlas switches', () => {
    const c = new Container();
    const l = new HqLayer(c);
    l.draw(group(), coarse, cam, 0, true);
    l.draw(group(), detail, cam, 0, true);
    expect(pcs(c)).toEqual([0, 0, 8, 1]);
  });
});

describe('Scene commanders toggle', () => {
  it('showCommanders=false draws no riders; true draws them', async () => {
    const { Scene } = await import('../../src/render/scene');
    const { Casualties } = await import('../../src/sim/casualties');
    const { TrackSource } = await import('../../src/sim/track');
    const { minimal } = await import('../data/fixture');
    const d = minimal() as never;
    const track = new TrackSource(d);
    const c = new Camera(1000, 800, 8000, 6000);
    c.metresPerPixel = 0.5;
    c.x = 100;
    c.y = 100;
    const layers = { terrain: new Container(), bodies: new Container(), figures: new Container(), fx: new Container(), blocks: new Container(), overlay: new Container() };
    const hq = { at: () => group() } as never;
    const s = new Scene(layers, d, track, new Casualties(d, track), { rects: [], polys: [] }, coarse, c, detail, hq);
    s.update(0, 0, false, true, 0);
    expect(s.hqRiders.length).toBe(8);
    expect(s.hqLayer.ridersDrawn).toBe(8);
    expect(s.hqLayer.starsDrawn).toBe(1);
    s.showCommanders = false;
    s.update(0, 0, false, false, 0);
    expect(s.hqRiders.length).toBe(0);
    expect(s.hqLayer.ridersDrawn).toBe(0);
    s.showCommanders = true;
    s.update(0, 0, false, false, 0);
    expect(s.hqLayer.ridersDrawn).toBe(8);
  });
});
