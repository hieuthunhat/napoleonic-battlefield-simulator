import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Arm, OobNode } from '../data/schema';
import type { Body } from '../sim/casualties';
import { deathCause, type DeathCause, type Shooter } from '../sim/deathCause';
import { gunPositions } from '../sim/formation';
import { hash2, hashString, mulberry32 } from '../sim/hash';
import type { UnitSnapshot } from '../sim/snapshot';
import { quadrantOf, type Atlas, type Quadrant } from './atlas';
import type { Camera } from './camera';
import {
  ANIM_MAX_SECONDS, animKind, horseFallsAt, knockAt, riderlessAt, toppleAt, type AnimFrame, type AnimKind,
} from './deathAnim';
import { MUZZLE } from './fx';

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

// Projectiles (real seconds, metres; the approved preview's texels x 0.5).
/** Deaths of one unit, same cause, same frame, within this many metres share one projectile. */
const CLUSTER_M = 15;
const GRAVITY = 60;
/** Physics substep, seconds (the ball moves ~2 m per substep). */
const SUBSTEP = 1 / 120;
/** Roundshot: flat flight to the first graze, this many metres short of the first victim. */
const BALL_SPEED = 240;
const GRAZE_T = 0.35;
const GRAZE_SHORT = 30;
const BALL_Z0 = 1.5;
const BALL_R = 0.5; // a 1 m ball
const BOUNCE_VZ = -0.42;
const BOUNCE_VX = 0.82;
/** A ball hitting the ground faster than this (downwards) grazes and bounces; slower, it rolls. */
const GRAZE_VZ = -7;
const ROLL_FRICTION = 1.6;
const ROLL_STOP = 1.5;
/** A ball at rest lingers (fading) this long. */
const BALL_REST = 1.5;
/** Roundshot knock push: this fraction of the ball's speed (knockAt caps the drift). */
const BALL_PUSH = 0.2;
/** Shell: high arc to the ground among the victims, then the fuse burns. */
const SHELL_T = 0.8;
const SHELL_SPEED = 40;
const SHELL_Z0 = 15;
const SHELL_FUSE = 0.6;
const BURST_R = 2.5;
const BURST_PUFFS = 16;
const BURST_CLODS = 34;
const SCORCH_LIFE = 20;
const SCORCH_R = 2.5;
/** Canister: balls travel at this speed (m/s); dirt puffs over the victims' front. */
const CANISTER_SPEED = 420;
const CANISTER_PUFFS = 36;
/** Spread of canister victims' start, seconds (all within range / 420 + 0.1 s). */
const CANISTER_JITTER = 0.08;
/** A victim never waits on a projectile longer than this (safety). */
const WAIT_MAX = 4;
const PROJ_MAX_SECONDS = 6;
const PART_MAX = 3000;

const BALL = 0x1a1a1c;
const FUSE = 0xffd040;
const SCORCH = 0x3a3020;
const DIRT = [0x6b4f2c, 0x5a4226, 0x7d6038, 0x4a5a2a];
const FLASH_IN = 0xfff2a0;
const FLASH_OUT = 0xff9a2a;
const SPARKS = [0xffd040, 0xff7a20];
const SMOKE = [0xf2f0ea, 0xd6d3ca];
const BURST_SMOKE = [0xc8c2b4, 0x8f897c];
const GROUND_DUST = [0xb8a684, 0x9c8c6c];
/** Musket death: a small pale puff at the victim (powder smoke of the shot), short-lived. */
const MUSKET_PUFF = [0xf4f2ec, 0xe2dfd6];
const MUSKET_PUFF_LIFE = 0.6;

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
  /** seconds until the animation starts: 0 started, Infinity until its projectile arrives */
  wait: number;
  /** seconds spent waiting on a projectile (safety release at WAIT_MAX) */
  waited: number;
}

type ProjKind = 'roundshot' | 'shell' | 'canister';

/** One shot shared by a cluster of deaths. Ball position = (ox, oy) + dir * s, height z. */
interface Proj {
  kind: ProjKind;
  age: number;
  /** victims still waiting on this projectile (null once started) */
  victims: (Anim | null)[];
  pending: number;
  /** roundshot: each victim's coordinate along the line of fire */
  sv: number[];
  ox: number;
  oy: number;
  dir: [number, number];
  s: number;
  z: number;
  vs: number;
  vz: number;
  /** shell on the ground, fuse burning */
  landed: boolean;
  fuse: number;
  /** age when the ball came to rest, -1 while moving */
  stoppedAt: number;
  /** canister dirt puffs: x, y, arrival age; sorted by arrival */
  puffs: [number, number, number][];
  nextPuff: number;
  done: boolean;
}

type PK = 'smoke' | 'flash' | 'clod' | 'spark' | 'scorch';

/** A debris particle in world metres; z up. Pooled (objects are reused). */
interface Part {
  kind: PK;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  col: number;
  r: number;
  grow: number;
  drag: number;
  grav: number;
  stick: boolean;
}

interface Cluster {
  unitId: string;
  cause: DeathCause;
  x: number;
  y: number;
  from: Shooter;
  victims: Anim[];
}

type CauseFn = typeof deathCause;
const isArtillery = (c: DeathCause): c is ProjKind => c === 'roundshot' || c === 'shell' || c === 'canister';

const unit = (x: number, y: number): [number, number] => {
  const d = Math.hypot(x, y);
  return d > 1e-6 ? [x / d, y / d] : [1, 0];
};

/**
 * Death animations during playback (real seconds), drawn over the figures from pooled Sprites, with a
 * dust puff on landing and a dropped musket in one Graphics in the fx layer. Causes are worked out once
 * at spawn (sim/deathCause.ts); timelines come from deathAnim.ts, whose finished frames equal the static
 * body, so the hand-over to the body layer (hides() turning false) has no jump.
 *
 * Artillery deaths wait for their shot: a cluster (one unit, one cause, one frame, within 15 m) shares one
 * projectile (roundshot grazing and bouncing through them, a shell bursting among them, canister puffs
 * arriving at range / 420 s), and each victim stands, body hidden, until it arrives. Projectiles and
 * their debris share the fx Graphics.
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
  private projs: Proj[] = [];
  private parts: Part[] = [];
  private nParts = 0;
  private rnd = mulberry32(0x5eed);

  constructor(
    figures: Container,
    fx: Container,
    private nodes: ReadonlyMap<string, OobNode>,
    private leafOf: ReadonlyMap<string, readonly string[]>,
    private causeOf: CauseFn = deathCause,
  ) {
    figures.addChild(this.layer);
    fx.addChild(this.g);
  }

  get live(): number {
    return this.anims.length;
  }

  /** Live animations that have started moving (the rest wait, standing, for their projectile). */
  get startedCount(): number {
    let k = 0;
    for (const a of this.anims) if (a.wait === 0) k++;
    return k;
  }

  /** Projectiles in flight (or at rest, fading). */
  get projectiles(): number {
    return this.projs.length;
  }

  /** Live debris particles (smoke, flashes, clods, sparks, scorch marks). */
  get particles(): number {
    return this.nParts;
  }

  set alpha(a: number) {
    this.layer.alpha = this.g.alpha = a;
    this.layer.visible = this.g.visible = a > 0;
  }

  /** While true the figure is animating (or waiting for its shot) and its static body must not be drawn. */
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
    let clusters: Cluster[] | undefined;
    for (const b of bodies) {
      if (this.anims.length >= ANIM_CAP) break;
      if (b.x < x0 - VIEW_MARGIN || b.x > x1 + VIEW_MARGIN || b.y < y0 - VIEW_MARGIN || b.y > y1 + VIEW_MARGIN) continue;
      let u = this.byUnit.get(b.unitId);
      if (u?.has(b.idx)) continue;
      const victim = snaps.get(b.unitId);
      const { cause, from } = victim ? this.causeOf(victim, b.idx, snaps, this.nodes, this.leafOf) : { cause: 'musket' as const, from: undefined };
      // an artillery death needs its battery; without one it falls like a musket death (no throw)
      const shot = isArtillery(cause) && !!from;
      const animCause: DeathCause = isArtillery(cause) && !from ? 'musket' : cause;
      const facing = victim?.facing ?? Math.PI / 2;
      // toward the enemy: the shooter, else the way the unit faces (0 = north, clockwise)
      const toward = from ? unit(from.pos[0] - b.x, from.pos[1] - b.y) : unit(Math.sin(facing), -Math.cos(facing));
      const away: [number, number] = [-toward[0], -toward[1]];
      const dirX: 1 | -1 = (from ? from.pos[0] - b.x : Math.sin(facing)) >= 0 ? 1 : -1;
      const k = this.key(b.unitId);
      const h = (salt: number) => hash2(b.idx, k + salt);
      const kind = animKind(animCause, b.arm, b.idx, b.unitId);
      // riders fall where their body will lie (no drift, so no pop when the static body takes over);
      // roundshot and shell victims get their push when the ball passes / the shell bursts
      const v: [number, number] = b.arm === 'cavalry' ? [0, 0] : [away[0] * KNOCK_SPEED, away[1] * KNOCK_SPEED];
      const a: Anim = {
        body: b,
        kind,
        cause: animCause,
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
        wait: 0,
        waited: 0,
      };
      this.anims.push(a);
      if (!u) this.byUnit.set(b.unitId, (u = new Map()));
      u.set(b.idx, a);
      if (animCause === 'musket') this.musketPuff(b.x, b.y);
      if (shot) {
        a.wait = Infinity;
        clusters ??= [];
        let c = clusters.find((c) => c.unitId === b.unitId && c.cause === cause && Math.hypot(b.x - c.x, b.y - c.y) <= CLUSTER_M);
        if (!c) clusters.push((c = { unitId: b.unitId, cause, x: b.x, y: b.y, from: from!, victims: [] }));
        c.victims.push(a);
      }
    }
    if (clusters) for (const c of clusters) this.launch(c, snaps);
  }

  /** The muzzle of the battery's gun nearest the aim point (formation gunPositions), else the battery. */
  private muzzle(from: Shooter, snaps: ReadonlyMap<string, UnitSnapshot>, ax: number, ay: number): [number, number] {
    const bat = snaps.get(from.id);
    if (!bat) return [from.pos[0], from.pos[1]];
    const f = bat.facing;
    const rx = Math.cos(f), ry = Math.sin(f), fx = Math.sin(f), fy = -Math.cos(f);
    let best: [number, number] = [bat.pos[0], bat.pos[1]];
    let bd = Infinity;
    for (const [lx] of gunPositions(Math.max(1, this.nodes.get(from.id)?.guns ?? 1))) {
      const x = bat.pos[0] + rx * lx + fx * MUZZLE, y = bat.pos[1] + ry * lx + fy * MUZZLE;
      const d = Math.hypot(x - ax, y - ay);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    return best;
  }

  private launch(c: Cluster, snaps: ReadonlyMap<string, UnitSnapshot>): void {
    const kind = c.cause as ProjKind;
    let ax = 0, ay = 0;
    for (const a of c.victims) { ax += a.body.x; ay += a.body.y; }
    ax /= c.victims.length;
    ay /= c.victims.length;
    const [mx, my] = this.muzzle(c.from, snaps, ax, ay);
    const dir = unit(ax - mx, ay - my);
    const p: Proj = {
      kind, age: 0, victims: c.victims.slice(), pending: c.victims.length, sv: [], ox: ax, oy: ay, dir,
      s: 0, z: 0, vs: 0, vz: 0, landed: false, fuse: SHELL_FUSE, stoppedAt: -1, puffs: [], nextPuff: 0, done: false,
    };
    const rnd = this.rnd;
    if (kind === 'roundshot') {
      this.gunFire(mx, my, dir, 1.5, 10, 8);
      let smin = Infinity;
      for (const a of c.victims) {
        const sv = (a.body.x - ax) * dir[0] + (a.body.y - ay) * dir[1];
        p.sv.push(sv);
        smin = Math.min(smin, sv);
      }
      // flat flight that grazes GRAZE_SHORT metres short of the first victim at GRAZE_T
      const sMuzzle = (mx - ax) * dir[0] + (my - ay) * dir[1];
      p.s = Math.max(sMuzzle, smin - GRAZE_SHORT - BALL_SPEED * GRAZE_T);
      p.vs = BALL_SPEED;
      p.z = BALL_Z0;
      p.vz = (0.5 * GRAVITY * GRAZE_T * GRAZE_T - BALL_Z0) / GRAZE_T;
    } else if (kind === 'shell') {
      this.gunFire(mx, my, dir, 1.5, 8, 6);
      // lands among the victims, dropping in on the end of a high arc
      p.ox = ax + (rnd() - 0.5) * 3;
      p.oy = ay + (rnd() - 0.5) * 3;
      p.s = -SHELL_SPEED * SHELL_T;
      p.vs = SHELL_SPEED;
      p.z = SHELL_Z0;
      p.vz = (0.5 * GRAVITY * SHELL_T * SHELL_T - SHELL_Z0) / SHELL_T;
    } else {
      this.gunFire(mx, my, dir, 2, 14, 11);
      p.ox = mx;
      p.oy = my;
      const range = Math.hypot(ax - mx, ay - my);
      const spread = Math.min(25, Math.max(6, range * 0.16));
      for (let i = 0; i < CANISTER_PUFFS; i++) {
        const r = Math.max(5, range - 12 + rnd() * 24);
        const lat = (rnd() - 0.5) * 2 * spread * (r / Math.max(r, range));
        p.puffs.push([mx + dir[0] * r - dir[1] * lat, my + dir[1] * r + dir[0] * lat, r / CANISTER_SPEED]);
      }
      p.puffs.sort((a, b) => a[2] - b[2]);
      // canister victims start on their own clock: range / 420 plus a little
      const k = this.key(c.unitId);
      for (const a of c.victims) {
        const b = a.body;
        a.wait = Math.hypot(b.x - mx, b.y - my) / CANISTER_SPEED + hash2(b.idx, k + 41) * CANISTER_JITTER;
      }
      p.victims.length = 0;
      p.pending = 0;
    }
    this.projs.push(p);
  }

  /** Start a victim now, `into` seconds into this step (the step's own dt is added afterwards). */
  private start(p: Proj, i: number, into: number, v?: [number, number]): void {
    const a = p.victims[i];
    if (!a) return;
    p.victims[i] = null;
    p.pending--;
    if (a.wait === 0) return; // already released (cleared or safety)
    a.wait = 0;
    a.age = -into;
    if (v && a.body.arm !== 'cavalry') a.v = v;
  }

  private releaseAll(p: Proj, into: number): void {
    for (let i = 0; i < p.victims.length && p.pending > 0; i++) this.start(p, i, into);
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
    if (this.projs.length) this.stepProjectiles(dtSeconds);
    if (this.nParts) this.stepParticles(dtSeconds);
    const list = this.anims;
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      if (a.wait > 0) {
        if (a.wait === Infinity) {
          a.waited += dtSeconds;
          if (a.waited < WAIT_MAX) continue;
          a.wait = 0; // its projectile never came: fall anyway
        } else {
          a.wait -= dtSeconds;
          if (a.wait > 0) continue;
          a.age = -(dtSeconds + a.wait); // started a.wait seconds before the end of this step
          a.wait = 0;
        }
      }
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

  private stepProjectiles(dt: number): void {
    const n = Math.max(1, Math.ceil(dt / SUBSTEP));
    const h = dt / n;
    const list = this.projs;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      for (let k = 1; k <= n && !p.done; k++) {
        const into = k * h;
        if (p.kind === 'roundshot') this.subRoundshot(p, h, into);
        else if (p.kind === 'shell') this.subShell(p, h, into);
        else this.subCanister(p, into);
      }
      p.age += dt;
      if (p.age >= PROJ_MAX_SECONDS) p.done = true;
      if (p.done) {
        this.releaseAll(p, dt);
        const last = list.pop()!;
        if (last !== p) list[i] = last;
      }
    }
  }

  private subRoundshot(p: Proj, h: number, into: number): void {
    if (p.stoppedAt >= 0) {
      if (p.age + into - p.stoppedAt >= BALL_REST) p.done = true;
      return;
    }
    p.vz -= GRAVITY * h;
    p.s += p.vs * h;
    p.z += p.vz * h;
    if (p.z <= 0) {
      p.z = 0;
      const x = p.ox + p.dir[0] * p.s, y = p.oy + p.dir[1] * p.s;
      if (p.vz < GRAZE_VZ) {
        // grazes: a spray of dirt, and it bounces on
        this.spray(x, y, 10, Math.min(20, -p.vz * 0.8), p.dir, 0.5, true);
        p.vz *= BOUNCE_VZ;
        p.vs *= BOUNCE_VX;
      } else {
        p.vz = 0;
        p.vs *= Math.exp(-ROLL_FRICTION * h);
        if (this.rnd() < 18 * h) this.dust(x, y, 1, 1);
        if (p.vs < ROLL_STOP) {
          p.vs = 0;
          p.stoppedAt = p.age + into;
        }
      }
    }
    // the ball passes through the victims: each starts as it goes by
    if (p.pending > 0) {
      const v: [number, number] = [p.dir[0] * p.vs * BALL_PUSH, p.dir[1] * p.vs * BALL_PUSH];
      for (let i = 0; i < p.victims.length; i++) if (p.victims[i] && p.s >= p.sv[i]) this.start(p, i, into, v);
      if (p.stoppedAt >= 0) this.releaseAll(p, into);
    }
  }

  private subShell(p: Proj, h: number, into: number): void {
    if (!p.landed) {
      p.vz -= GRAVITY * h;
      p.s += p.vs * h;
      p.z += p.vz * h;
      if (p.z <= 0) {
        p.z = 0;
        p.landed = true;
        p.vs *= 0.15;
        p.vz = 0;
        this.spray(p.ox + p.dir[0] * p.s, p.oy + p.dir[1] * p.s, 8, 9, p.dir, 0.3, true);
      }
      return;
    }
    p.vs *= Math.exp(-6 * h);
    p.s += p.vs * h;
    p.fuse -= h;
    const x = p.ox + p.dir[0] * p.s, y = p.oy + p.dir[1] * p.s;
    const rnd = this.rnd;
    if (rnd() < 42 * h) {
      // fuse sparks
      this.add('spark', x, y, 1.25, (rnd() - 0.5) * 8, (rnd() - 0.5) * 4, 4 + rnd() * 5, 0.3,
        SPARKS[rnd() < 0.5 ? 0 : 1], 0.5, 0, 0, GRAVITY * 0.6, false);
    }
    if (p.fuse <= 0) {
      p.done = true;
      this.burst(x, y);
      for (let i = 0; i < p.victims.length; i++) {
        const a = p.victims[i];
        if (!a) continue;
        const d = unit(a.body.x - x, a.body.y - y);
        this.start(p, i, into, [d[0] * KNOCK_SPEED, d[1] * KNOCK_SPEED]);
      }
    }
  }

  private subCanister(p: Proj, into: number): void {
    const t = p.age + into;
    while (p.nextPuff < p.puffs.length && p.puffs[p.nextPuff][2] <= t) {
      const [x, y] = p.puffs[p.nextPuff++];
      this.spray(x, y, 3, 7, p.dir, 0.6, true, 0.8);
    }
    if (p.nextPuff >= p.puffs.length) p.done = true;
  }

  // ---------------------------------------------------------------- particles (preview x 0.5)

  private add(kind: PK, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number,
    col: number, r: number, grow: number, drag: number, grav: number, stick: boolean): void {
    if (this.nParts >= PART_MAX) return;
    let q = this.parts[this.nParts];
    if (!q) this.parts.push((q = {} as Part));
    this.nParts++;
    q.kind = kind; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.age = 0; q.life = life;
    q.col = col; q.r = r; q.grow = grow; q.drag = drag; q.grav = grav; q.stick = stick;
  }

  /** Flash and a bank of smoke at a gun's muzzle, blown along the line of fire. */
  private gunFire(x: number, y: number, dir: [number, number], r: number, n: number, speed: number): void {
    this.flash(x, y, 1.5, r);
    const rnd = this.rnd;
    for (let i = 0; i < n; i++) {
      const s = speed * (0.4 + rnd());
      this.add('smoke', x + (rnd() - 0.5) * 3, y + (rnd() - 0.5) * 2, 1.5 + (rnd() - 0.5), dir[0] * s, dir[1] * s,
        0.75 + rnd(), 3.6 + rnd() * 2.2, SMOKE[rnd() < 0.5 ? 0 : 1], (0.75 + rnd() * 0.75) * 1.4, 0.8 * 1.4, 1.8, 0, false);
    }
  }

  private flash(x: number, y: number, z: number, r: number): void {
    this.add('flash', x, y, z, 0, 0, 0, 0.07, FLASH_IN, r, 0, 0, 0, false);
    this.add('flash', x, y, z, 0, 0, 0, 0.12, FLASH_OUT, r + 0.5, 0, 0, 0, false);
  }

  /** Clods of dirt thrown up (and along `dir` by `along`), sticking where they land. */
  private spray(x: number, y: number, n: number, speed: number, dir: [number, number], along: number, stick: boolean, up = 1): void {
    const rnd = this.rnd;
    for (let i = 0; i < n; i++) {
      const ang = rnd() * Math.PI * 2;
      const rad = speed * 0.6 * rnd(), fwd = along * speed * (0.3 + rnd() * 0.7);
      this.add('clod', x, y, 0.25, Math.cos(ang) * rad + dir[0] * fwd, Math.sin(ang) * rad * 0.5 + dir[1] * fwd,
        speed * up * (0.4 + rnd() * 0.8), stick ? 3 + rnd() * 2 : 0.6 + rnd() * 0.5, DIRT[(rnd() * DIRT.length) | 0],
        rnd() < 0.25 ? 1 : 0.5, 0, 0, GRAVITY, stick);
    }
  }

  /** Two small pale puffs at chest height over a musket-shot victim, drifting up and gone in ~0.6 s. */
  private musketPuff(x: number, y: number): void {
    const rnd = this.rnd;
    for (let i = 0; i < 2; i++) {
      this.add('smoke', x + (rnd() - 0.5) * 0.8, y + (rnd() - 0.5) * 0.3, 1.2 + rnd() * 0.4, (rnd() - 0.5) * 0.8, 0,
        0.6 + rnd() * 0.4, MUSKET_PUFF_LIFE * (0.7 + rnd() * 0.3), MUSKET_PUFF[i], 0.3 + rnd() * 0.15, 0.5, 2, 0, false);
    }
  }

  private dust(x: number, y: number, n: number, w: number): void {
    const rnd = this.rnd;
    for (let i = 0; i < n; i++) {
      this.add('smoke', x + (rnd() - 0.5) * w, y + (rnd() - 0.5) * 0.5, 0.25, (rnd() - 0.5) * 3, 0, 1 + rnd(),
        0.6 + rnd() * 0.5, GROUND_DUST[rnd() < 0.5 ? 0 : 1], 0.5 + rnd() * 0.5, 0.75, 3, 0, false);
    }
  }

  /** Shell burst: flash, a ring of smoke puffs, clods, a smoke cloud and a scorch mark. */
  private burst(x: number, y: number): void {
    const rnd = this.rnd;
    this.flash(x, y, 1.5, BURST_R);
    this.spray(x, y, BURST_CLODS, 25, [0, 0], 0, true, 1.1);
    for (let i = 0; i < BURST_PUFFS; i++) {
      const ang = (i / BURST_PUFFS) * Math.PI * 2;
      this.add('smoke', x, y, 1, Math.cos(ang) * 15, Math.sin(ang) * 15 * 0.5, 2 + rnd() * 3, 2.2 + rnd(),
        BURST_SMOKE[rnd() < 0.5 ? 0 : 1], 1, 1.1, 3.5, 0, false);
    }
    for (let i = 0; i < 6; i++) {
      this.add('smoke', x + (rnd() - 0.5) * 2, y + (rnd() - 0.5), 2 + (rnd() - 0.5), 0.5 * (0.4 + rnd()), (rnd() - 0.5) * 0.75,
        0.75 + rnd(), (2.6 + rnd() * 1.6) * 1.4, SMOKE[rnd() < 0.5 ? 0 : 1], (0.75 + rnd() * 0.75) * 1.4, 0.8 * 1.4, 1.8, 0, false);
    }
    this.add('scorch', x, y, 0, 0, 0, 0, SCORCH_LIFE, SCORCH, SCORCH_R, 0, 0, 0, false);
  }

  private stepParticles(dt: number): void {
    const ps = this.parts;
    for (let i = 0; i < this.nParts; ) {
      const q = ps[i];
      q.age += dt;
      if (q.age >= q.life) {
        // swap-remove, keeping the dead object for reuse
        const l = --this.nParts;
        ps[i] = ps[l];
        ps[l] = q;
        continue;
      }
      i++;
      if (q.kind === 'flash' || q.kind === 'scorch') continue;
      if (q.drag) {
        const k = Math.exp(-q.drag * dt);
        q.vx *= k; q.vy *= k; q.vz *= k;
      }
      if (q.grav) q.vz -= q.grav * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.grow) q.r += q.grow * dt;
      if (q.grav && q.z <= 0) {
        q.z = 0;
        if (q.stick) { q.vx = q.vy = q.vz = 0; q.grav = 0; } else q.age = q.life;
      }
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
    this.projs.length = 0;
    this.nParts = 0;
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

  private snap(v: number, texel: number): number {
    return Math.round(v / texel) * texel;
  }

  /** Texture of an animation frame's sprite for this body; null when the atlas has no art for it. */
  private tex(atlas: Atlas, b: Body, q: Quadrant, sprite: AnimFrame['sprite'], arm: Arm): Texture | null {
    switch (sprite) {
      case 'stand': return atlas.sub(atlas.frame(b.uniform, arm, 'stand', 0, q));
      case 'fallen': return atlas.sub(atlas.frame(b.uniform, arm, 'fallen', 0, 0));
      case 'lying': return atlas.sub(atlas.lyingHorse(b.uniform));
      case 'rider-foot': return atlas.sub(atlas.frame(b.uniform, 'infantry', 'stand', 0, q));
      case 'riderless': return null;
    }
  }

  /** One animation frame of body b, offset from its feet. */
  private fig(atlas: Atlas, b: Body, q: Quadrant, f: AnimFrame, arm: Arm): void {
    const t = this.tex(atlas, b, q, f.sprite, arm);
    const texel = atlas.metresPerTexel;
    if (t) this.put(t, texel, this.snap(b.x + f.dx, texel), this.snap(b.y + f.dy - f.dz, texel), f.rot, f.scaleY, f.alpha);
  }

  draw(atlas: Atlas, cam: Camera): void {
    const prevUsed = this.used;
    this.used = 0;
    const g = this.g;
    if (this.drawn) g.clear();
    this.drawn = false;
    const texel = atlas.metresPerTexel;
    const [x0, y0] = cam.screenToWorld(0, 0);
    const [x1, y1] = cam.screenToWorld(cam.viewW, cam.viewH);
    const coarse = atlas.kind === 'coarse'; // no end-on horses, no riderless horse art
    if (this.nParts || this.projs.length) this.drawProjectiles(x0 - VIEW_MARGIN, y0 - VIEW_MARGIN, x1 + VIEW_MARGIN, y1 + VIEW_MARGIN);
    for (const a of this.anims) {
      const b = a.body;
      if (b.x < x0 - VIEW_MARGIN * 2 || b.x > x1 + VIEW_MARGIN * 2 || b.y < y0 - VIEW_MARGIN * 2 || b.y > y1 + VIEW_MARGIN * 2) continue;
      let q = a.q;
      if (coarse && b.arm === 'cavalry' && (q === 0 || q === 2)) q = b.idx % 2 === 1 ? 3 : 1;
      if (a.wait > 0) {
        // still standing: the shot has not arrived yet
        this.put(atlas.sub(atlas.frame(b.uniform, b.arm, 'stand', 0, q)), texel, this.snap(b.x, texel), this.snap(b.y, texel), 0, 1, 1);
        continue;
      }
      if (a.kind === 'rider-falls') {
        // the riderless horse first (it runs off, away from the enemy), then the rider in his foot figure,
        // who drops where he sat: his body lies there (no drift, so no pop at the hand-over)
        const hf = riderlessAt(a.age, a.away);
        const hq: Quadrant = a.away[0] < 0 ? 3 : 1;
        const pose = a.age < 0.45 ? 'stand' : Math.floor(a.age / WALK_FRAME_S) % 2 === 0 ? 'walk0' : 'walk1';
        const r = atlas.riderless(b.uniform, pose, hq);
        if (!hf.done && r !== atlas.lyingHorse(b.uniform)) {
          this.put(atlas.sub(r), texel, this.snap(b.x + hf.dx, texel), this.snap(b.y + hf.dy, texel), 0, 1, hf.alpha);
        }
        if (!a.bodyDone) this.fig(atlas, b, q, this.main(a), 'infantry');
      } else if (!a.bodyDone) {
        this.fig(atlas, b, q, this.main(a), b.arm);
        if (a.kind === 'horse-falls' && a.age >= RIDER_THROWN_AT) {
          // thrown straight up off the falling horse: he lands where the body lies (no drift, no pop)
          const r = knockAt(a.age - RIDER_THROWN_AT, a.v, a.vz, a.spin);
          if (r.done) this.put(atlas.sub(atlas.frame(b.uniform, 'infantry', 'fallen', 0, 0)), texel, this.snap(b.x, texel), this.snap(b.y, texel), 0, 1, 1);
          else this.fig(atlas, b, q, { ...r, sprite: 'rider-foot' }, 'infantry');
        }
      }
      this.drawExtras(a);
    }
    for (let i = this.used; i < prevUsed; i++) this.sprites[i].visible = false;
  }

  /** Balls, shadows and debris: ground marks first, then balls, airborne bits, smoke and flashes on top. */
  private drawProjectiles(x0: number, y0: number, x1: number, y1: number): void {
    const g = this.g;
    const ps = this.parts;
    const n = this.nParts;
    const inView = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n; i++) {
        const q = ps[i];
        if (!inView(q.x, q.y)) continue;
        const fade = 1 - q.age / q.life;
        if (pass === 0 && q.kind === 'scorch') {
          g.ellipse(q.x, q.y, q.r, q.r * 0.5).fill({ color: q.col, alpha: 0.5 * fade });
        } else if (pass === 0 && q.kind === 'clod' && q.z <= 0) {
          g.rect(q.x - q.r / 2, q.y - 0.25, q.r, 0.5).fill({ color: q.col, alpha: Math.min(1, fade * 3) });
        } else if (pass === 1 && (q.kind === 'clod' || q.kind === 'spark') && q.z > 0) {
          g.rect(q.x - q.r / 2, q.y - q.z - 0.25, q.r, 0.5).fill({ color: q.col, alpha: q.kind === 'spark' ? fade : 1 });
        } else if (pass === 2 && q.kind === 'smoke') {
          g.circle(q.x, q.y - q.z, q.r).fill({ color: q.col, alpha: fade * 0.85 });
        } else if (pass === 2 && q.kind === 'flash') {
          g.circle(q.x, q.y - q.z, q.r).fill({ color: q.col });
        }
      }
      if (pass === 0) {
        // the balls and their shadows, over the ground marks and under the airborne bits
        for (const p of this.projs) {
          if (p.kind === 'canister') continue;
          const x = p.ox + p.dir[0] * p.s, y = p.oy + p.dir[1] * p.s;
          if (!inView(x, y)) continue;
          const alpha = p.stoppedAt >= 0 ? Math.max(0, 1 - (p.age - p.stoppedAt) / BALL_REST) : 1;
          g.rect(x - 0.75, y - 0.25, 1.5, 0.5).fill({ color: 0x000000, alpha: 0.33 * alpha });
          g.circle(x, y - p.z - BALL_R, BALL_R).fill({ color: BALL, alpha });
          if (p.kind === 'shell') g.rect(x - 0.25, y - p.z - 2 * BALL_R - 0.5, 0.5, 0.5).fill({ color: FUSE });
        }
      }
    }
    this.drawn = true;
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
