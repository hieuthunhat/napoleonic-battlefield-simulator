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

  it('zoom-level switch: the previous level stays visible underneath until the new level has loaded', async () => {
    const pending = new Map<string, () => void>();
    const loader = (u: string) => new Promise<Texture>((ok) => pending.set(u, () => ok(Texture.EMPTY)));
    const release = async (pred: (u: string) => boolean) => {
      for (const [u, go] of [...pending]) if (pred(u)) { go(); pending.delete(u); }
      await flush();
    };
    const container = new Container();
    const layer = new TerrainLayer(container, './t', meta, loader);
    const shown = () => container.children.filter((c) => c.visible) as Sprite[];
    const cam = new Camera(100, 100, 750, 500);
    cam.frame([0, 0, 750, 500]); // z0
    layer.update(cam);
    await release(() => true);
    layer.update(cam);
    const z0 = shown();
    expect(z0.length).toBeGreaterThan(0);

    cam.frame([10, 10, 60, 60]); // finest: z1, tiles not loaded yet
    layer.update(cam);
    expect([...pending.keys()].every((u) => u.startsWith('./t/z1/'))).toBe(true);
    expect(shown()).toEqual(z0); // never blank while the new level loads

    await release((u) => u.includes('z1/'));
    layer.update(cam);
    const after = shown();
    expect(after.length).toBeGreaterThan(0);
    for (const c of after) expect(z0).not.toContain(c); // old level hidden once the new one is in
    for (const c of after) expect(c.zIndex).toBe(1);
    for (const c of z0) expect(c.zIndex).toBe(0);
    expect(container.sortableChildren).toBe(true);

    // mid-switch, the new level draws over the old one
    cam.frame([0, 0, 750, 500]);
    layer.update(cam); // z0 tiles are cached: settles at once
    expect(shown()).toEqual(z0);
  });

  it('partially loaded new level: old level stays underneath, new tiles on top', async () => {
    const pending = new Map<string, () => void>();
    const loader = (u: string) => new Promise<Texture>((ok) => pending.set(u, () => ok(Texture.EMPTY)));
    const container = new Container();
    const layer = new TerrainLayer(container, './t', meta, loader);
    const cam = new Camera(100, 100, 750, 500); // fit 7.5 m/px: z0
    cam.frame([0, 0, 750, 500]);
    layer.update(cam);
    for (const go of pending.values()) go();
    pending.clear();
    await flush();
    layer.update(cam);
    const z0 = container.children.filter((c) => c.visible);
    cam.frame([600, 100, 680, 180]); // z1, straddles the 640 m tile edge: two tiles
    layer.update(cam);
    const urls = [...pending.keys()];
    expect(urls.length).toBeGreaterThan(1);
    pending.get(urls[0]!)!();
    await flush();
    layer.update(cam);
    const vis = container.children.filter((c) => c.visible);
    for (const c of z0) expect(vis).toContain(c);
    const fresh = vis.filter((c) => !z0.includes(c));
    expect(fresh).toHaveLength(1);
    expect(fresh[0]!.zIndex).toBeGreaterThan(z0[0]!.zIndex);
  });
});
