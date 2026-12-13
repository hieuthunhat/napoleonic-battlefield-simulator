import { Assets, Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { TerrainMeta } from '../../tools/terrain/bake';
import type { Camera } from './camera';
import { TERRAIN } from './palette';

const TILE = 256;
export const MAX_LOADED_TILES = 256;

type Loader = (url: string) => Promise<Texture>;
interface Entry {
  display: Container | null;
  visible: boolean;
  /** drawn above the rest: a tile of the current view (vs. a previous one kept underneath) */
  top: boolean;
}

/**
 * Streams baked terrain tiles (z{n}/{tx}_{ty}.png) as world-metre sprites.
 *
 * No blank frames on a zoom-level switch (or a pan onto unloaded tiles): the tiles of the last fully
 * loaded view stay visible underneath (zIndex 0) until every wanted tile has loaded (zIndex 1), and only
 * then are hidden.
 */
export class TerrainLayer {
  private entries = new Map<string, Entry>(); // insertion order = LRU order
  private warned = new Set<string>();
  private destroyed = false;
  /** the tiles of the last view whose wanted tiles had all loaded */
  private settled = new Set<string>();

  constructor(
    private container: Container,
    private baseUrl: string,
    private meta: TerrainMeta,
    private loadTexture: Loader = (url) => Assets.load(url),
    private maxTiles = MAX_LOADED_TILES,
  ) {
    container.sortableChildren = true;
  }

  /** Coarsest zoom level whose m/px <= camera m/px. */
  zoomFor(mpp: number): number {
    const { maxZoom, metresPerPixelAtMax } = this.meta;
    const z = Math.ceil(maxZoom - Math.log2(mpp / metresPerPixelAtMax) - 1e-9);
    return Math.max(0, Math.min(maxZoom, z));
  }

  update(cam: Camera): void {
    if (this.destroyed) return;
    try {
      const { maxZoom, metresPerPixelAtMax, widthPx, heightPx } = this.meta;
      const z = this.zoomFor(cam.metresPerPixel);
      const scale = 2 ** (maxZoom - z);
      const tileM = TILE * metresPerPixelAtMax * scale;
      const cols = Math.ceil(Math.ceil(widthPx / scale) / TILE);
      const rows = Math.ceil(Math.ceil(heightPx / scale) / TILE);
      const [wx0, wy0] = cam.screenToWorld(0, 0);
      const [wx1, wy1] = cam.screenToWorld(cam.viewW, cam.viewH);
      const tx0 = Math.max(0, Math.floor(wx0 / tileM)), tx1 = Math.min(cols - 1, Math.floor(wx1 / tileM));
      const ty0 = Math.max(0, Math.floor(wy0 / tileM)), ty1 = Math.min(rows - 1, Math.floor(wy1 / tileM));

      const want = new Set<string>();
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const url = `${this.baseUrl}/z${z}/${tx}_${ty}.png`;
          want.add(url);
          const e = this.entries.get(url);
          if (e) {
            this.entries.delete(url); // touch
            this.entries.set(url, e);
          } else {
            this.entries.set(url, { display: null, visible: true, top: true });
            this.load(url, tx * tileM, ty * tileM, tileM);
          }
        }
      }
      let ready = true;
      for (const url of want) if (!this.entries.get(url)!.display) ready = false;
      if (ready) this.settled = want;
      for (const [url, e] of this.entries) {
        const top = want.has(url);
        e.visible = top || this.settled.has(url);
        e.top = top;
        if (e.display) {
          e.display.visible = e.visible;
          e.display.zIndex = top ? 1 : 0;
        }
      }
      this.evict();
    } catch (err) {
      console.warn('TerrainLayer.update failed', err);
    }
  }

  private load(url: string, x: number, y: number, size: number): void {
    const attach = (d: Container): void => {
      const e = this.entries.get(url);
      if (!e || this.destroyed) {
        d.destroy();
        return;
      }
      d.position.set(x, y);
      d.visible = e.visible;
      d.zIndex = e.top ? 1 : 0;
      e.display = d;
      this.container.addChild(d);
      this.evict();
    };
    this.loadTexture(url).then(
      (tex) => {
        const s = new Sprite(tex);
        s.width = size;
        s.height = size;
        attach(s);
      },
      () => {
        if (!this.warned.has(url)) {
          this.warned.add(url);
          console.warn(`Terrain tile failed to load: ${url}`);
        }
        const g = new Graphics().rect(0, 0, size, size).fill(TERRAIN.fallback);
        attach(g);
      },
    );
  }

  private evict(): void {
    let loaded = 0;
    for (const e of this.entries.values()) if (e.display) loaded++;
    if (loaded <= this.maxTiles) return;
    for (const [url, e] of this.entries) {
      if (loaded <= this.maxTiles) break;
      if (!e.display || e.visible) continue;
      e.display.destroy();
      this.entries.delete(url);
      loaded--;
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.entries.clear();
    this.settled.clear();
  }
}
