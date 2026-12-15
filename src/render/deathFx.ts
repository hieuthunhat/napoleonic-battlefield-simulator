import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Arm, OobNode } from '../data/schema';
import type { Body } from '../sim/casualties';
import { deathCause, type DeathCause } from '../sim/deathCause';
import { hash2, hashString } from '../sim/hash';
import type { UnitSnapshot } from '../sim/snapshot';
import { quadrantOf, type Atlas, type Quadrant } from './atlas';
import type { Camera } from './camera';
import {
  ANIM_MAX_SECONDS, animKind, horseFallsAt, knockAt, riderlessAt, toppleAt, type AnimFrame, type AnimKind,
} from './deathAnim';

/** Most live death animations at once; further deaths show the plain body at once. */
export const ANIM_CAP = 400;
/** Deaths are animated within the view plus this many metres. */
const VIEW_MARGIN = 50;
/** Knocked figures are pushed at this speed (knockAt caps the drift to 1 m). */
const KNOCK_SPEED = 8;
/** A rider thrown off a falling horse starts when the horse goes down on its side (horseFallsAt). */
const RIDER_THROWN_AT = 0.6;
const DUST_LIFE = 0.5;
const DUST = 0xcdb98a;
const MUSKET = 0x7a4a22;
const MUSKET_DROP = 0.32;
const MUSKET_LEN = 1.4;
const RIDERLESS_END = 2.0;
const WALK_FRAME_S = 0.12;

/** Bodies whose death falls in (mPrev, m]: the deaths of one playing frame. */
export function newDeaths(bodies: readonly Body[], mPrev: number, m: number): Body[] {
  const out: Body[] = [];
  if (!(m > mPrev)) return out;
  for (const b of bodies) if (b.t > mPrev && b.t <= m) out.push(b);
  return out;
}

interface Anim {
  body: Body;
  kind: AnimKind;
  cause: DeathCause;
  age: number;
  q: Quadrant;
  dirX: 1 | -1;
  forward: boolean;
  /** knock push (m/s), vertical speed, spin */
  v: [number, number];
  vz: number;
  spin: number;
  /** unit vector away from the enemy (riderless horse, thrown rider) */
  away: [number, number];
  /** the static body is shown again (the figure has landed) */
  bodyDone: boolean;
  /** age at landing, for the dust puff */
  landedAt: number;
}

const unit = (x: number, y: number): [number, number] => {
  const d = Math.hypot(x, y);
  return d > 1e-6 ? [x / d, y / d] : [1, 0];
};

/**
 * Death animations during playback (real seconds), drawn over the figures from pooled Sprites, with a
 * dust puff on landing and a dropped musket in one Graphics in the fx layer. Causes are worked out once
 * at spawn (sim/deathCause.ts); timelines come from deathAnim.ts, whose finished frames equal the static
 * body, so the hand-over to the body layer (hides() turning false) has no jump.
 */
export class DeathFx {
  private anims: Anim[] = [];
  private byUnit = new Map<string, Map<number, Anim>>();
  private layer = new Container();
  private sprites: Sprite[] = [];
  private used = 0;
  private g = new Graphics();
  private drawn = false;
  private unitKey = new Map<string, number>();

  constructor(
    figures: Container,
    fx: Container,
    private nodes: ReadonlyMap<string, OobNode>,
    private leafOf: ReadonlyMap<string, readonly string[]>,
  ) {
    figures.addChild(this.layer);
    fx.addChild(this.g);
  }

  get live(): number {
    return this.anims.length;
  }

  set alpha(a: number) {
    this.layer.alpha = this.g.alpha = a;
    this.layer.visible = this.g.visible = a > 0;
  }

  /** While true the figure is animating and its static body must not be drawn. */
  hides(b: Body): boolean {
    if (this.anims.length === 0) return false;
    const a = this.byUnit.get(b.unitId)?.get(b.idx);
    return !!a && !a.bodyDone;
  }

  private key(id: string): number {
    let k = this.unitKey.get(id);
    if (k === undefined) {
      if (this.unitKey.size > 4096) this.unitKey.clear();
      this.unitKey.set(id, (k = hashString(id)));
    }
    return k;
  }

  spawn(bodies: readonly Body[], snaps: ReadonlyMap<string, UnitSnapshot>, cam: Camera): void {
    if (bodies.length === 0) return;
    const [x0, y0] = cam.screenToWorld(0, 0);
    const [x1, y1] = cam.screenToWorld(cam.viewW, cam.viewH);
    for (const b of bodies) {
      if (this.anims.length >= ANIM_CAP) return;
      if (b.x < x0 - VIEW_MARGIN || b.x > x1 + VIEW_MARGIN || b.y < y0 - VIEW_MARGIN || b.y > y1 + VIEW_MARGIN) continue;
      let u = this.byUnit.get(b.unitId);
      if (u?.has(b.idx)) continue;
      const victim = snaps.get(b.unitId);
      const { cause, from } = victim ? deathCause(victim, b.idx, snaps, this.nodes, this.leafOf) : { cause: 'musket' as const, from: undefined };
      const facing = victim?.facing ?? Math.PI / 2;
      // toward the enemy: the shooter, else the way the unit faces (0 = north, clockwise)
      const toward = from ? unit(from.pos[0] - b.x, from.pos[1] - b.y) : unit(Math.sin(facing), -Math.cos(facing));
      const away: [number, number] = [-toward[0], -toward[1]];
      const dirX: 1 | -1 = (from ? from.pos[0] - b.x : Math.sin(facing)) >= 0 ? 1 : -1;
      const k = this.key(b.unitId);
      const h = (salt: number) => hash2(b.idx, k + salt);
      const kind = animKind(cause, b.arm, b.idx, b.unitId);
      let v: [number, number];
      if (cause === 'shell') {
        const ang = h(17) * Math.PI * 2; // radially from a burst somewhere beside him
        v = [Math.cos(ang) * KNOCK_SPEED, Math.sin(ang) * KNOCK_SPEED];
      } else if (kind === 'horse-falls') v = [toward[0] * KNOCK_SPEED, toward[1] * KNOCK_SPEED]; // rider thrown forward
      else v = [away[0] * KNOCK_SPEED, away[1] * KNOCK_SPEED]; // ball's direction / away from the enemy
      const a: Anim = {
        body: b,
        kind,
        cause,
        age: 0,
        q: quadrantOf(facing),
        dirX,
        forward: h(23) < 0.5,
        v,
        // a rider thrown off a horse already on its side has little height to fall
        vz: kind === 'horse-falls' ? 4 + h(29) * 1.5 : 7 + h(29) * 5,
        spin: (h(31) < 0.5 ? -1 : 1) * (6 + h(37) * 6),
        away,
        bodyDone: false,
        landedAt: -1,
      };
      this.anims.push(a);
      if (!u) this.byUnit.set(b.unitId, (u = new Map()));
      u.set(b.idx, a);
    }
  }

  /** The figure itself: the soldier, the horse (and rider) or, for `rider-falls`, the rider. */
  private main(a: Anim): AnimFrame {
    switch (a.kind) {
      case 'topple': return toppleAt(a.age, a.dirX, a.forward);
      case 'knock': return knockAt(a.age, a.v, a.vz, a.spin);
      case 'horse-falls': return horseFallsAt(a.age, a.dirX);
      case 'rider-falls': return knockAt(a.age, a.v, a.vz, a.spin);
    }
  }

  step(dtSeconds: number): void {
    const list = this.anims;
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      a.age += dtSeconds;
      if (!a.bodyDone && this.main(a).done) {
        a.bodyDone = true;
        a.landedAt = a.age;
      }
      const tail = a.bodyDone ? a.landedAt + DUST_LIFE : Infinity;
      const end = a.kind === 'rider-falls' ? Math.max(tail, RIDERLESS_END) : tail;
      if (a.age >= end || a.age >= ANIM_MAX_SECONDS) this.remove(i);
    }
  }

  private remove(i: number): void {
    const a = this.anims[i];
    const last = this.anims.pop()!;
    if (last !== a) this.anims[i] = last;
    const u = this.byUnit.get(a.body.unitId);
    u?.delete(a.body.idx);
    if (u && u.size === 0) this.byUnit.delete(a.body.unitId);
  }

  clear(): void {
    this.anims.length = 0;
    this.byUnit.clear();
    this.hideAll();
  }

  private hideAll(): void {
    for (let i = 0; i < this.used; i++) this.sprites[i].visible = false;
    this.used = 0;
    if (this.drawn) this.g.clear();
    this.drawn = false;
  }

  /**
   * A sprite with its anchor (the feet) at (x, y), rotated and squashed about the bottom centre of its
   * frame, so at rot 0 / scaleY 1 it lands exactly where the static figure layer draws the same frame.
   */
  private put(tex: Texture, texel: number, x: number, y: number, rot: number, scaleY: number, alpha: number): void {
    let s = this.sprites[this.used];
    if (!s) {
      s = new Sprite();
      this.sprites.push(s);
      this.layer.addChild(s);
    }
    this.used++;
    const ax = tex.defaultAnchor?.x ?? 0, ay = tex.defaultAnchor?.y ?? 0;
    const w = tex.frame.width, h = tex.frame.height;
    const px = w * (0.5 - ax), py = h * (1 - ay);
    s.texture = tex;
    s.anchor.set(ax, ay);
    s.pivot.set(px, py);
    s.scale.set(texel, texel * scaleY);
    s.rotation = rot;
    s.alpha = alpha;
    s.position.set(x + px * texel, y + py * texel);
    s.visible = true;
  }

  draw(atlas: Atlas, cam: Camera): void {
    const prevUsed = this.used;
    this.used = 0;
    const g = this.g;
    if (this.drawn) g.clear();
    this.drawn = false;
    const texel = atlas.metresPerTexel;
    const snap = (v: number) => Math.round(v / texel) * texel;
    const [x0, y0] = cam.screenToWorld(0, 0);
    const [x1, y1] = cam.screenToWorld(cam.viewW, cam.viewH);
    const coarse = 'origin' in atlas; // the coarse atlas: no end-on horses, no riderless horse art
    for (const a of this.anims) {
      const b = a.body;
      if (b.x < x0 - VIEW_MARGIN * 2 || b.x > x1 + VIEW_MARGIN * 2 || b.y < y0 - VIEW_MARGIN * 2 || b.y > y1 + VIEW_MARGIN * 2) continue;
      let q = a.q;
      if (coarse && b.arm === 'cavalry' && (q === 0 || q === 2)) q = b.idx % 2 === 1 ? 3 : 1;
      const tex = (sprite: AnimFrame['sprite'], arm: Arm): Texture | null => {
        switch (sprite) {
          case 'stand': return atlas.sub(atlas.frame(b.uniform, arm, 'stand', 0, q));
          case 'fallen': return atlas.sub(atlas.frame(b.uniform, arm, 'fallen', 0, 0));
          case 'lying': return atlas.sub(atlas.lyingHorse(b.uniform));
          case 'rider-foot': return atlas.sub(atlas.frame(b.uniform, 'infantry', 'stand', 0, q));
          case 'riderless': return null;
        }
      };
      const fig = (f: AnimFrame, arm: Arm) => {
        const t = tex(f.sprite, arm);
        if (t) this.put(t, texel, snap(b.x + f.dx), snap(b.y + f.dy - f.dz), f.rot, f.scaleY, f.alpha);
      };

      if (a.kind === 'rider-falls') {
        // the horse first (the rider is thrown backward off it), then the rider in his foot figure
        const hf = riderlessAt(a.age, a.away);
        const hq: Quadrant = a.away[0] < 0 ? 3 : 1;
        const pose = a.age < 0.45 ? 'stand' : Math.floor(a.age / WALK_FRAME_S) % 2 === 0 ? 'walk0' : 'walk1';
        const r = atlas.riderless(b.uniform, pose, hq);
        if (!hf.done && r !== atlas.lyingHorse(b.uniform)) {
          this.put(atlas.sub(r), texel, snap(b.x + hf.dx), snap(b.y + hf.dy), 0, 1, hf.alpha);
        }
        if (!a.bodyDone) fig(this.main(a), 'infantry');
      } else if (!a.bodyDone) {
        const f = this.main(a);
        fig(f, b.arm);
        if (a.kind === 'horse-falls' && a.age >= RIDER_THROWN_AT) {
          const r = knockAt(a.age - RIDER_THROWN_AT, a.v, a.vz, a.spin);
          if (r.done) this.put(atlas.sub(atlas.frame(b.uniform, 'infantry', 'fallen', 0, 0)), texel, snap(b.x + a.v[0] / KNOCK_SPEED), snap(b.y + a.v[1] / KNOCK_SPEED), 0, 1, 1);
          else fig({ ...r, sprite: 'rider-foot' }, 'infantry');
        }
      }
      this.drawExtras(a);
    }
    for (let i = this.used; i < prevUsed; i++) this.sprites[i].visible = false;
  }

  /** Musket dropping beside a toppled man; a dust puff where a figure lands. */
  private drawExtras(a: Anim): void {
    const g = this.g;
    const b = a.body;
    const fade = a.bodyDone ? Math.max(0, 1 - (a.age - a.landedAt) / DUST_LIFE) : 1;
    if (a.kind === 'topple' && a.age >= MUSKET_DROP && fade > 0) {
      const fall = (a.forward ? 1 : -1) * a.dirX;
      const p = Math.min(1, (a.age - MUSKET_DROP) / 0.25);
      const ang = -Math.PI / 2 + fall * p * (Math.PI / 2); // upright in his hands -> flat on the ground
      const mx = b.x + fall * (0.6 + p * 0.6), my = b.y + 0.3 - (1 - p) * 1.0;
      g.moveTo(mx, my).lineTo(mx + Math.cos(ang) * MUSKET_LEN, my + Math.sin(ang) * MUSKET_LEN)
        .stroke({ width: 0.25, color: MUSKET, alpha: fade });
      this.drawn = true;
    }
    if (a.bodyDone && fade > 0) {
      const p = 1 - fade;
      const n = a.kind === 'knock' || a.kind === 'horse-falls' ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const ox = (i - (n - 1) / 2) * 0.7 * (1 + p);
        g.circle(b.x + ox, b.y - p * 0.6 - (i % 2) * 0.2, 0.4 + p * 0.8).fill({ color: DUST, alpha: 0.45 * fade });
      }
      this.drawn = true;
    }
  }
}
