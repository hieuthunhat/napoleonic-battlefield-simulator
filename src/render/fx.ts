import { Container, Graphics } from 'pixi.js';
import type { OobNode } from '../data/schema';
import type { Figure } from '../sim/figures';
import { servesGuns, shotsBetween } from '../sim/crew';
import { GUN_SPACING } from '../sim/formation';
import { hashString } from '../sim/hash';
import type { UnitSnapshot } from '../sim/snapshot';
import type { Camera } from './camera';

/** Hard cap on live particles; new ones are dropped when full. */
export const POOL_MAX = 4000;
/** Wind drift, metres per battle-minute (x east, y south, so negative y is north). */
const WIND_X = 3.5;
const WIND_Y = -1;
/** Prototype radii are in pixels; ~2.5 m per pixel at the finest zoom. */
const M_PER_PX = 2.5;
/** Cull margin, metres. */
const CULL = 40;

// Spawn rates, per figure per battle-minute. Guns fire on their drill cycle instead (sim/crew.ts).
const RATE_INF = 0.13;
const RATE_INF_COLUMN = 0.04;
/** Muzzle ahead of the gun centre, metres. */
export const MUZZLE = 5;
const RATE_CAV_ENGAGED = 0.12;
const RATE_DUST_INF = 0.05;
const RATE_DUST_CAV = 0.12;

const SMOKE_GUN = 0xf0f0f0;
const SMOKE_INF = 0xececec;
const DUST_CAV = 0xcdb98a;
const DUST_MARCH = 0xd2bf92;
const FLASH = 0xfff3a0;
const FLASH_LIFE = 0.03;
/** Sabre glint: a white 1-texel (0.5 m) flash on a horseman in melee, per figure per battle-minute. */
export const GLINT = 0xf4f6f8;
const GLINT_LIFE = 0.02;
const RATE_GLINT = 0.25;
/** Glint size in prototype px (M_PER_PX): one detailed texel, 0.5 m. */
const GLINT_PX = 0.5 / M_PER_PX;
/** Sabre height above a horseman's feet, metres. */
const SABRE_Z = 2.6;

export interface FxSample {
  x: number;
  y: number;
  age: number;
  life: number;
}

/**
 * Smoke, dust and muzzle-flash particles in world metres. Struct-of-arrays pool, one Graphics.
 * Particles live in battle-minutes, so they follow the playback clock and freeze while paused.
 */
export class Fx {
  private g = new Graphics();
  private n = 0;
  private x = new Float32Array(POOL_MAX);
  private y = new Float32Array(POOL_MAX);
  private vx = new Float32Array(POOL_MAX);
  private vy = new Float32Array(POOL_MAX);
  private r0 = new Float32Array(POOL_MAX);
  private r1 = new Float32Array(POOL_MAX);
  private life = new Float32Array(POOL_MAX);
  private age = new Float32Array(POOL_MAX);
  private alpha0 = new Float32Array(POOL_MAX);
  private col = new Uint32Array(POOL_MAX);
  /** 1 = flash square, 0 = round puff */
  private flash = new Uint8Array(POOL_MAX);
  /** particles changed since the last redraw of the Graphics */
  private dirty = false;
  /** world-space cull rect of the last redraw */
  private drawnView: [number, number, number, number] = [NaN, NaN, NaN, NaN];
  private redrawCount = 0;
  private unitKey = new Map<string, number>();

  constructor(
    container: Container,
    private nodes: ReadonlyMap<string, OobNode>,
    private rng: () => number = Math.random,
  ) {
    container.addChild(this.g);
  }

  get count(): number {
    return this.n;
  }

  /** Graphics rebuilds so far (for tests: paused, unmoved or hidden frames skip the rebuild). */
  get redraws(): number {
    return this.redrawCount;
  }

  set alpha(a: number) {
    this.g.alpha = a;
    this.g.visible = a > 0;
  }

  clear(): void {
    if (this.n === 0) return;
    this.n = 0;
    this.dirty = true;
  }

  /** Live particles of one colour, for tests. */
  countOf(col: number): number {
    let k = 0;
    for (let i = 0; i < this.n; i++) if (this.col[i] === col) k++;
    return k;
  }

  /** First live particle, for tests. */
  sample(): FxSample | undefined {
    return this.n ? { x: this.x[0], y: this.y[0], age: this.age[0], life: this.life[0] } : undefined;
  }

  /**
   * Advance the particles, then spawn new ones. dtMinutes <= 0 (paused) does nothing. m: the battle minute
   * now; a gun fires when its drill cycle passes the shot in (m - dt, m].
   */
  step(dtMinutes: number, snaps: ReadonlyMap<string, UnitSnapshot>, figs: readonly Figure[], m = 0): void {
    if (!(dtMinutes > 0)) return;
    this.dirty = true;
    this.advance(dtMinutes);
    this.spawn(dtMinutes, snaps, figs, m);
  }

  private advance(dt: number): void {
    for (let i = 0; i < this.n; ) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this.remove(i);
        continue;
      }
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      i++;
    }
  }

  private remove(i: number): void {
    const l = --this.n;
    if (i === l) return;
    this.x[i] = this.x[l]; this.y[i] = this.y[l];
    this.vx[i] = this.vx[l]; this.vy[i] = this.vy[l];
    this.r0[i] = this.r0[l]; this.r1[i] = this.r1[l];
    this.life[i] = this.life[l]; this.age[i] = this.age[l];
    this.alpha0[i] = this.alpha0[l]; this.col[i] = this.col[l]; this.flash[i] = this.flash[l];
  }

  private add(x: number, y: number, r0: number, r1: number, life: number, col: number, a: number, flash: boolean): void {
    const i = this.n;
    if (i >= POOL_MAX) return;
    this.n++;
    this.x[i] = x; this.y[i] = y;
    this.vx[i] = flash ? 0 : WIND_X + (this.rng() - 0.5) * 1.2;
    this.vy[i] = flash ? 0 : WIND_Y + (this.rng() - 0.5) * 0.8;
    this.r0[i] = r0 * M_PER_PX; this.r1[i] = r1 * M_PER_PX;
    this.life[i] = life; this.age[i] = 0;
    this.alpha0[i] = a; this.col[i] = col; this.flash[i] = flash ? 1 : 0;
  }

  /** Number of events from an expected count `n` (fractional part by chance). */
  private events(n: number): number {
    let k = 0;
    while (n > 0) {
      if (this.rng() < n) k++;
      n -= 1;
    }
    return k;
  }

  private spawn(dt: number, snaps: ReadonlyMap<string, UnitSnapshot>, figs: readonly Figure[], m: number): void {
    let id = '';
    let snap: UnitSnapshot | undefined;
    let arm: string | undefined;
    let fx = 0, fy = 0; // forward unit vector
    let skip = true;
    let first = 0; // start of this unit's figures (figures are grouped by unit)
    for (let i = 0; i <= figs.length; i++) {
      const f = figs[i];
      if (i === figs.length || f.unitId !== id) {
        if (snap && arm === 'artillery' && !skip) this.fireGuns(dt, m, snap, first, i);
        if (i === figs.length) break;
        id = f.unitId;
        first = i;
        snap = snaps.get(id);
        arm = this.nodes.get(id)?.arm;
        skip = !snap || !arm;
        if (snap) { fx = Math.sin(snap.facing); fy = -Math.cos(snap.facing); }
      }
      if (skip || !snap || arm === 'artillery') continue;
      const st = snap.state;
      const engaged = st === 'engaged' || st === 'melee' || (st === 'wavering' && arm !== 'cavalry');
      if (engaged) {
        if (arm === 'cavalry') {
          for (let k = this.events(dt * RATE_CAV_ENGAGED); k > 0; k--) {
            this.add(f.x + fx * 4, f.y + fy * 4, 1, 3, 1.2, DUST_CAV, 0.45, false);
            this.add(f.x, f.y, 1, 1, FLASH_LIFE, FLASH, 1, true);
          }
          if (st === 'melee') {
            for (let k = this.events(dt * RATE_GLINT); k > 0; k--) {
              const ox = (this.rng() - 0.5) * 2;
              this.add(f.x + ox, f.y - SABRE_Z + (this.rng() - 0.5), GLINT_PX, GLINT_PX, GLINT_LIFE, GLINT, 1, true);
            }
          }
        } else {
          const rate = (snap.formation === 'column' ? RATE_INF_COLUMN : RATE_INF) * (st === 'wavering' ? 0.5 : 1);
          for (let k = this.events(dt * rate); k > 0; k--) {
            const x = f.x + fx * 3, y = f.y + fy * 3;
            this.add(x, y, 1, 4, 3.5, SMOKE_INF, 0.55, false);
            this.add(x, y, 1, 1, FLASH_LIFE, FLASH, 1, true);
          }
        }
      } else if (st === 'marching' || st === 'routed') {
        const rate = arm === 'cavalry' ? RATE_DUST_CAV : RATE_DUST_INF;
        for (let k = this.events(dt * rate); k > 0; k--) this.add(f.x - fx * 3, f.y - fy * 3, 1, 2, 1.2, DUST_MARCH, 0.4, false);
      }
    }
  }

  /** Muzzle flash and a bank of smoke from each gun whose drill cycle reached its shot during the step. */
  private fireGuns(dt: number, m: number, s: UnitSnapshot, from: number, to: number): void {
    if (!servesGuns(s.state)) return;
    const node = this.nodes.get(s.id);
    const guns = node?.guns ?? Math.max(1, Math.ceil((to - from) / 2));
    let uk = this.unitKey.get(s.id);
    if (uk === undefined) {
      if (this.unitKey.size > 4096) this.unitKey.clear();
      this.unitKey.set(s.id, (uk = hashString(s.id)));
    }
    const rx = Math.cos(s.facing), ry = Math.sin(s.facing);
    const fx = Math.sin(s.facing), fy = -Math.cos(s.facing);
    for (let g = 0; g < guns; g++) {
      // a long step (a stall) fires each gun at most twice
      const shots = Math.min(2, shotsBetween(m - dt, m, uk, g));
      if (shots <= 0) continue;
      const lx = (g - (guns - 1) / 2) * GUN_SPACING;
      const x = s.pos[0] + rx * lx + fx * MUZZLE, y = s.pos[1] + ry * lx + fy * MUZZLE;
      for (let k = 0; k < shots; k++) {
        this.add(x + fx * 3, y + fy * 3, 2, 8, 5, SMOKE_GUN, 0.75, false);
        this.add(x + fx * 7, y + fy * 7, 1.5, 6, 4, SMOKE_GUN, 0.6, false);
        this.add(x, y, 2, 5, 3, SMOKE_GUN, 0.5, false);
        this.add(x + fx * 2, y + fy * 2, 3, 3, FLASH_LIFE * 2, FLASH, 1, true);
      }
    }
  }

  /**
   * Rebuild the Graphics, only when it is visible and the particles or the culled view changed since the
   * last rebuild: paused or hidden frames cost nothing.
   */
  draw(cam: Camera): void {
    if (!this.g.visible) return;
    const [x0, y0] = cam.screenToWorld(0, 0);
    const [x1, y1] = cam.screenToWorld(cam.viewW, cam.viewH);
    const v = this.drawnView;
    if (!this.dirty && v[0] === x0 && v[1] === y0 && v[2] === x1 && v[3] === y1) return;
    v[0] = x0; v[1] = y0; v[2] = x1; v[3] = y1;
    this.dirty = false;
    this.redrawCount++;
    const g = this.g;
    g.clear();
    if (this.n === 0) return;
    for (let i = 0; i < this.n; i++) {
      const x = this.x[i], y = this.y[i];
      if (x < x0 - CULL || x > x1 + CULL || y < y0 - CULL || y > y1 + CULL) continue;
      const k = this.age[i] / this.life[i];
      const a = this.alpha0[i] * (1 - k);
      if (this.flash[i]) {
        const r = this.r0[i];
        g.rect(x - r / 2, y - r / 2, r, r).fill({ color: this.col[i], alpha: a });
      } else {
        g.circle(x, y, this.r0[i] + (this.r1[i] - this.r0[i]) * k).fill({ color: this.col[i], alpha: a });
      }
    }
  }
}
