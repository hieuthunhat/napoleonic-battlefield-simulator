// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { Camera } from '../../src/render/camera';
import { TerrainLayer } from '../../src/render/terrainLayer';

const meta = { maxZoom: 1, metresPerPixelAtMax: 2.5, widthPx: 300, heightPx: 200 };
const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => vi.restoreAllMocks());

describe('TerrainLayer', () => {
  it('404 tile → fallback graphics, single console.warn', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const container = new Container();
    const layer = new TerrainLayer(container, './t', meta, () => Promise.reject(new Error('404')));
    const cam = new Camera(100, 100, 750, 500);
    cam.frame([10, 10, 60, 60]);
    layer.update(cam);
    await flush();
    layer.update(cam);
    await flush();
    expect(container.children.length).toBe(1);
    expect(container.children[0]).toBeInstanceOf(Graphics);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('places loaded tiles in world metres at the chosen zoom', async () => {
    const urls: string[] = [];
    const container = new Container();
    const layer = new TerrainLayer(container, './t', meta, async (u) => { urls.push(u); return Texture.EMPTY; });
    const cam = new Camera(100, 100, 750, 500);
    cam.frame([0, 0, 750, 500]); // coarse: whole map
    layer.update(cam);
    await flush();
    expect(urls.every((u) => u.startsWith('./t/z0/'))).toBe(true);
    const s = container.children[0] as Sprite;
    expect(s).toBeInstanceOf(Sprite);
    expect(s.width).toBeCloseTo(256 * 2.5 * 2); // z0 tile = 1280 m
  });

  it('never throws and evicts beyond the LRU cap', async () => {
    const container = new Container();
    const layer = new TerrainLayer(container, './t', meta, async () => Texture.EMPTY, 2);
    const cam = new Camera(100, 100, 750, 500);
    cam.frame([0, 0, 200, 200]);
    expect(() => layer.update(cam)).not.toThrow();
    await flush();
    layer.update(cam);
    expect(container.children.length).toBeLessThanOrEqual(2);
  });
});
