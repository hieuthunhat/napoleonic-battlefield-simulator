import { Container, type Texture } from 'pixi.js';
import type { HqRider } from '../sim/hq';
import { quadrantOf, type Atlas, type Quadrant } from './atlas';
import type { Camera } from './camera';
import { DETAIL_MPP } from './detailAtlas';
import { Pool } from './figureLayer';
import { GENERALS } from './generalArt';

/** The star floats this far (metres) above a general's position. */
export const STAR_ABOVE_COARSE = 30;
export const STAR_ABOVE_DETAIL = 14;
/** Walk/gallop frames alternate at this rate (Hz of real animation time). */
export const GAIT_HZ = 7;

interface PoolPair {
  riders: Pool;
  stars: Pool;
}

/**
 * Commanders, staff and escorts on horseback, drawn y-sorted with a gold star above each named general.
 * One pair of ParticleContainers per atlas (a ParticleContainer draws from one texture source); only
 * the atlas in use is filled.
 */
export class HqLayer {
  /** riders and stars drawn by the last draw(), for tests */
  ridersDrawn = 0;
  starsDrawn = 0;
  private sets = new Map<Atlas, PoolPair>();
  private order: number[] = [];
  private active: PoolPair | null = null;

  constructor(private figures: Container) {}

  set alpha(a: number) {
    for (const s of this.sets.values()) {
      s.riders.pc.alpha = s.stars.pc.alpha = a;
      s.riders.pc.visible = s.stars.pc.visible = a > 0;
    }
  }

  private setFor(atlas: Atlas): PoolPair {
    let s = this.sets.get(atlas);
    if (!s) {
      s = { riders: new Pool(atlas.texture, atlas.metresPerTexel), stars: new Pool(atlas.texture, atlas.metresPerTexel) };
      this.figures.addChild(s.riders.pc, s.stars.pc);
      this.sets.set(atlas, s);
    }
    return s;
  }

  clear(): void {
    for (const s of this.sets.values()) {
      s.riders.begin();
      s.riders.end();
      s.stars.begin();
      s.stars.end();
    }
    this.ridersDrawn = this.starsDrawn = 0;
  }

  draw(riders: readonly HqRider[], atlas: Atlas, cam: Camera, animTime: number, showStar: boolean): void {
    const set = this.setFor(atlas);
    if (this.active && this.active !== set) {
      this.active.riders.begin();
      this.active.riders.end();
      this.active.stars.begin();
      this.active.stars.end();
    }
    this.active = set;
    const texel = atlas.metresPerTexel;
    const snap = (v: number): number => Math.round(v / texel) * texel;
    const above = cam.metresPerPixel <= DETAIL_MPP ? STAR_ABOVE_DETAIL : STAR_ABOVE_COARSE;
    const frame = (Math.floor(animTime * GAIT_HZ) & 1) as 0 | 1;
    const order = this.order;
    order.length = riders.length;
    for (let i = 0; i < riders.length; i++) order[i] = i;
    order.sort((a, b) => riders[a]!.y - riders[b]!.y);
    set.riders.begin();
    set.stars.begin();
    let stars = 0;
    for (const i of order) {
      const r = riders[i]!;
      const q = quadrantOf(r.facing);
      const tex = this.texture(atlas, r, q, frame);
      set.riders.add(tex, snap(r.x), snap(r.y));
      if (showStar && r.general) {
        set.stars.add(atlas.sub(atlas.marker('star')), snap(r.x), snap(r.y - above));
        stars++;
      }
    }
    set.riders.end();
    set.stars.end();
    this.ridersDrawn = riders.length;
    this.starsDrawn = stars;
  }

  private texture(atlas: Atlas, r: HqRider, q: Quadrant, frame: 0 | 1): Texture {
    if (r.art in GENERALS) {
      const pose = r.moving ? (frame === 0 ? 'walk0' : 'walk1') : 'stand';
      return atlas.sub(atlas.general(r.art, pose, q));
    }
    // an escort trooper: an ordinary cavalry uniform
    return atlas.sub(atlas.frame(r.art, 'cavalry', r.moving ? 'walk' : 'stand', frame, q));
  }
}
