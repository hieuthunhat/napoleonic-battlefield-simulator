// @vitest-environment jsdom
import { Container, Sprite, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { BattleData, Keyframe, OobNode } from '../../src/data/schema';
import { buildAtlas, type AtlasCanvas } from '../../src/render/atlas';
import { lodAlphas } from '../../src/render/blockModel';
import { Camera } from '../../src/render/camera';
import { animKind } from '../../src/render/deathAnim';
import { ANIM_CAP, DeathFx, newDeaths } from '../../src/render/deathFx';
import { buildDetailAtlas } from '../../src/render/detailAtlas';
import { Scene } from '../../src/render/scene';
import { Casualties, type Body } from '../../src/sim/casualties';
import { deathCause, type DeathCause } from '../../src/sim/deathCause';
import { farThreshold } from '../../src/sim/lod';
import type { UnitSnapshot } from '../../src/sim/snapshot';
import { TrackSource } from '../../src/sim/track';
import { minimal } from '../data/fixture';

function stubCanvas(): AtlasCanvas {
  const ctx = { fillStyle: '' as string, fillRect() {}, clearRect() {} };
  return { width: 0, height: 0, getContext: () => ctx } as unknown as AtlasCanvas;
}
const coarse = () => buildAtlas({ createCanvas: stubCanvas, makeTexture: () => Texture.EMPTY });
const detail = () => buildDetailAtlas({ createCanvas: stubCanvas, makeTexture: () => Texture.EMPTY });

const node = (id: string, arm: string, side = 'fr', uniform = arm === 'cavalry' ? 'fr-cuirassier' : 'fr-line') =>
  ({ id, arm, side, uniform, men: 800 }) as unknown as OobNode;
const snap = (id: string, x = 100, y = 100): UnitSnapshot =>
  ({ id, pos: [x, y], facing: Math.PI / 2, formation: 'line', state: 'holding', men: 500, moving: false, heading: 0, meleeWith: [] }) as unknown as UnitSnapshot;
const body = (idx: number, x = 100, y = 100, unitId = 'u', arm: 'infantry' | 'cavalry' = 'infantry', t = 300): Body =>
  ({ x, y, uniform: arm === 'cavalry' ? 'fr-cuirassier' : 'fr-line', arm, unitId, idx, t }) as Body;

function cam(): Camera {
  const c = new Camera(1000, 800, 8000, 6000);
  c.metresPerPixel = 0.5; // view 500 m x 400 m
  c.x = 100;
  c.y = 100;
  return c;
}

function mk(nodes: OobNode[] = [node('u', 'infantry'), node('c', 'cavalry')]) {
  const figures = new Container();
  const fx = new Container();
  const d = new DeathFx(figures, fx, new Map(nodes.map((n) => [n.id, n])), new Map(nodes.map((n) => [n.id, [n.id]])));
  return { d, figures, fx };
}
const snaps = new Map([['u', snap('u')], ['c', snap('c')]]);
const visibleSprites = (c: Container) => c.children[0]!.children.filter((s) => s.visible) as Sprite[];

describe('DeathFx', () => {
  it('spawns, hides the bodies while animating, and ends within 3 s', () => {
    const { d } = mk();
    const bs = [body(0), body(1, 110), body(2, 120)];
    d.spawn(bs, snaps, cam());
    expect(d.live).toBe(3);
    for (const b of bs) expect(d.hides(b)).toBe(true);
    expect(d.hides(body(3))).toBe(false);
    d.step(3);
    expect(d.live).toBe(0);
    for (const b of bs) expect(d.hides(b)).toBe(false);
  });

  it('caps live animations at 400; overflow bodies stay plain', () => {
    const { d } = mk();
    const bs = Array.from({ length: 1000 }, (_, i) => body(i, 50 + (i % 100), 50 + Math.floor(i / 100)));
    d.spawn(bs, snaps, cam());
    expect(ANIM_CAP).toBe(400);
    expect(d.live).toBe(400);
    expect(bs.filter((b) => d.hides(b))).toHaveLength(400);
    // still capped on the next frame's deaths
    d.step(0.016);
    d.spawn(Array.from({ length: 50 }, (_, i) => body(2000 + i)), snaps, cam());
    expect(d.live).toBe(400);
    d.clear();
    expect(d.live).toBe(0);
    expect(bs.some((b) => d.hides(b))).toBe(false);
  });

  it('does not spawn bodies outside the view + 50 m', () => {
    const { d } = mk();
    const c = cam(); // view x in [-150, 350], y in [-100, 300]
    d.spawn([body(0, 401, 100), body(1, 100, 351), body(2, 345, 100), body(3, 100, -149)], snaps, c);
    expect(d.live).toBe(2);
    expect(d.hides(body(0, 401, 100))).toBe(false);
    expect(d.hides(body(2, 345, 100))).toBe(true);
  });

  it('does not restart a figure already animating', () => {
    const { d } = mk();
    d.spawn([body(0)], snaps, cam());
    d.step(0.3);
    d.spawn([body(0)], snaps, cam());
    expect(d.live).toBe(1);
  });

  it('a unit with no snapshot still falls (musket fallback), never throws', () => {
    const { d } = mk();
    d.spawn([body(0)], new Map(), cam());
    expect(d.live).toBe(1);
  });

  it('a musket death adds a small pale puff at the victim that clears within a second', () => {
    const figures = new Container();
    const fx = new Container();
    const nodes = [node('u', 'infantry')];
    const musket = () => ({ cause: 'musket' as const, from: undefined });
    const d = new DeathFx(figures, fx, new Map(nodes.map((n) => [n.id, n])), new Map([['u', ['u']]]), musket);
    expect(d.particles).toBe(0);
    d.spawn([body(0, 120, 110)], snaps, cam());
    expect(d.particles).toBeGreaterThan(0);
    expect(d.particles).toBeLessThanOrEqual(3);
    // it is drawn (fx Graphics filled) and gone by 1 s, long before the fall ends
    d.draw(coarse(), cam());
    d.step(1);
    expect(d.particles).toBe(0);
    expect(d.live).toBe(1);
    // and every musket death gets one
    d.spawn([body(1, 130, 110), body(2, 140, 110)], snaps, cam());
    expect(d.particles).toBeGreaterThanOrEqual(2);
  });

  it('draws pooled sprites from the given atlas and empties when done', () => {
    const { d, figures, fx } = mk();
    const c = cam();
    const atlas = detail();
    d.spawn([body(0), body(1, 110)], snaps, c);
    d.step(0.05);
    d.draw(atlas, c);
    const vis = visibleSprites(figures);
    expect(vis).toHaveLength(2);
    expect(vis[0]!.scale.x).toBeCloseTo(atlas.metresPerTexel);
    const pool = figures.children[0]!.children.length;
    d.step(3);
    d.draw(atlas, c);
    expect(visibleSprites(figures)).toHaveLength(0);
    expect(fx.children).toHaveLength(1);
    // pooled: a second wave reuses the sprites
    d.spawn([body(5), body(6, 110)], snaps, c);
    d.step(0.05);
    d.draw(coarse(), c);
    expect(figures.children[0]!.children.length).toBe(pool);
  });

  it('a sprite at rot 0 puts its anchor (the feet) where the static figure would stand', () => {
    const { d, figures } = mk([node('u', 'infantry')]);
    const c = cam();
    const atlas = detail();
    d.spawn([body(0, 120, 80)], new Map([['u', snap('u', 120, 80)]]), c);
    d.step(0.05); // flinch: dx = -0.5 * dirX, no rotation
    d.draw(atlas, c);
    const s = visibleSprites(figures)[0]!;
    expect(s.rotation).toBe(0);
    const p = s.toGlobal({ x: 0, y: 0 });
    expect(Math.abs(p.x - 120)).toBeCloseTo(0.5);
    expect(p.y).toBeCloseTo(80);
  });

  it('rider falls: the body shows once the rider lands while the riderless horse runs off and fades', () => {
    const idx = Array.from({ length: 50 }, (_, i) => i).find((i) => animKind('musket', 'cavalry', i, 'c') === 'rider-falls')!;
    const { d, figures } = mk();
    const b = body(idx, 100, 100, 'c', 'cavalry');
    const c = cam();
    d.spawn([b], snaps, c);
    expect(d.hides(b)).toBe(true);
    d.step(0.05);
    d.draw(detail(), c);
    expect(visibleSprites(figures)).toHaveLength(2); // horse + rider
    d.step(0.6);
    expect(d.hides(b)).toBe(false);
    expect(d.live).toBe(1);
    d.draw(detail(), c);
    expect(visibleSprites(figures)).toHaveLength(1); // the horse
    d.step(1.5);
    expect(d.live).toBe(0);
  });
});

describe('newDeaths', () => {
  const bs = [99, 150, 300, 300.2, 300.5, 300.6].map((t, i) => body(i, 100, 100, 'u', 'infantry', t));
  it('keeps only deaths in (mPrev, m]', () => {
    expect(newDeaths(bs, 300, 300.5).map((b) => b.t)).toEqual([300.2, 300.5]);
  });
  it('a seek 100 -> 300 then a playing frame 300 -> 300.5 yields only (300, 300.5]', () => {
    // the seek frame itself is scrubbed: Scene never asks; the next playing frame starts at mPrev = 300
    expect(newDeaths(bs, 300, 300.5).every((b) => b.t > 300 && b.t <= 300.5)).toBe(true);
    expect(newDeaths(bs, 300.5, 300.5)).toEqual([]);
    expect(newDeaths(bs, 300.5, 300)).toEqual([]); // backwards
  });
});

describe('Scene + DeathFx', () => {
  const kf = (min: number, men: number): Keyframe => ({
    t: `1815-06-18T${String(11 + Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`,
    pos: [100, 100], facing: 90, formation: 'line', state: 'holding', men, morale: 80,
    confidence: 'documented', sourceRefs: ['s1'],
  });
  function scene() {
    const d = minimal() as unknown as BattleData;
    // 32 figures die between minute 120 and 360, steadily
    d.tracks = { 'bde-1': [kf(0, 800), kf(120, 800), kf(360, 0)] };
    const track = new TrackSource(d);
    const cas = new Casualties(d, track);
    const c = cam();
    const layers = { terrain: new Container(), bodies: new Container(), figures: new Container(), fx: new Container(), blocks: new Container(), overlay: new Container() };
    const s = new Scene(layers, d, track, cas, { rects: [], polys: [] }, coarse(), c, detail());
    return { s, cas, c };
  }
  const between = (cas: Casualties, lo: number, hi: number) => cas.bodiesAt(hi + 1e-9).filter((b) => b.t > lo && b.t <= hi);
  /** playing frames of `step` battle-minutes (4x speed x 0.25 s = 1 at most) from `from` to `to` */
  const play = (s: Scene, from: number, to: number, step = 0.5) => {
    for (let m = from + step; m <= to + 1e-9; m += step) s.update(m, step, true, false, 0.001);
  };

  it('a seek then play spawns only deaths of the playing frame (no burst)', () => {
    const { s, cas } = scene();
    s.update(100, 0, false, true, 0);
    s.update(300, 0, true, true, 0); // seek while playing: scrubbed
    expect(s.deaths.live).toBe(0);
    expect(cas.bodiesAt(300).filter((b) => b.t > 100).length).toBeGreaterThan(10); // would-be burst
    play(s, 300, 310);
    const want = between(cas, 300, 310).length;
    expect(want).toBeGreaterThan(0);
    expect(s.deaths.live).toBe(want);
  });

  it('a big jump without the scrubbed flag only spawns the last dtMinutes', () => {
    const { s, cas } = scene();
    s.update(150, 0, true, true, 0);
    s.update(330, 1, true, false, 1 / 60);
    expect(s.deaths.live).toBe(between(cas, 329, 330).length);
  });

  it('playing across a night gap (dtMinutes > 1, more than any real frame) is a scrub: no overnight burst', () => {
    const { s, cas } = scene();
    s.update(130, 0, true, true, 0);
    // Leipzig: the timeline skips the night, so one playing frame moves m (and dtMinutes) by hours
    expect(cas.bodiesAt(350).filter((b) => b.t > 130).length).toBeGreaterThan(20); // would-be burst
    s.update(350, 220, true, false, 1 / 60);
    expect(s.deaths.live).toBe(0);
    // and the next ordinary frames animate their own deaths only
    play(s, 350, 358);
    expect(s.deaths.live).toBe(between(cas, 350, 358).length);
    expect(s.deaths.live).toBeGreaterThan(0);
  });

  it('pause spawns nothing; zooming out clears, zooming back does not replay', () => {
    const { s, cas, c } = scene();
    s.update(200, 0, true, true, 0);
    play(s, 200, 220);
    expect(s.deaths.live).toBeGreaterThan(0);
    s.update(240, 0, false, false, 0); // paused at a later minute: no spawn, the window moves on
    const live = s.deaths.live;
    s.update(240, 0, false, false, 0);
    expect(s.deaths.live).toBe(live);
    // zoom out to far: near alpha 0
    c.metresPerPixel = c.fitMpp;
    expect(lodAlphas(c.metresPerPixel, farThreshold(c.fitMpp)).near).toBe(0);
    play(s, 240, 260);
    expect(s.deaths.live).toBe(0);
    play(s, 260, 270);
    expect(s.deaths.live).toBe(0);
    // zoom back in: only the new frame's deaths, none of the ones that happened while far
    c.metresPerPixel = 0.5;
    c.x = 100;
    c.y = 100;
    play(s, 270, 280);
    expect(s.deaths.live).toBe(between(cas, 270, 280).length);
  });
});

describe('DeathFx projectiles', () => {
  // victim unit 'u' (fr) at (100, 100); an allied battery 'g' straight south at distance `dist`
  const gunNodes = [node('u', 'infantry'), { ...node('g', 'artillery', 'al', 'br-artillery'), guns: 4 } as OobNode];
  const gunSnaps = (dist: number) =>
    new Map([['u', snap('u')], ['g', { ...snap('g', 100, 100 + dist), facing: 0, state: 'engaged' } as UnitSnapshot]]);
  const leaf = new Map(gunNodes.map((n) => [n.id, [n.id]]));
  const nodeMap = new Map(gunNodes.map((n) => [n.id, n]));
  const idxsWith = (cause: DeathCause, s: ReadonlyMap<string, UnitSnapshot>, n = 3) => {
    const out: number[] = [];
    for (let i = 0; out.length < n && i < 500; i++) if (deathCause(s.get('u')!, i, s, nodeMap, leaf).cause === cause) out.push(i);
    return out;
  };
  const mkGun = (cause?: (...a: Parameters<typeof deathCause>) => ReturnType<typeof deathCause>) => {
    const figures = new Container();
    const fx = new Container();
    return { d: new DeathFx(figures, fx, nodeMap, leaf, cause), figures, fx };
  };
  /** step in small slices; the time at which every animation had started */
  const allStartedAt = (d: DeathFx, n: number, until = 3, dt = 0.01) => {
    for (let t = 0; t < until; t += dt) {
      if (d.startedCount === n) return t;
      d.step(dt);
    }
    return Infinity;
  };

  it('roundshot: a cluster shares one ball; none animates before it arrives, all by 0.6 s', () => {
    const s = gunSnaps(600);
    const ids = idxsWith('roundshot', s);
    // spread along the line of fire (the ball comes from the south)
    const bs = ids.map((i, k) => body(i, 100 + k, 100 + k * 3));
    const { d } = mkGun();
    d.spawn(bs, s, cam());
    expect(d.live).toBe(3);
    expect(d.projectiles).toBe(1);
    expect(d.startedCount).toBe(0);
    for (const b of bs) expect(d.hides(b)).toBe(true);
    for (let t = 0; t < 0.4; t += 0.05) d.step(0.05);
    expect(d.startedCount).toBe(0); // the ball has only grazed, 30 m short
    for (const b of bs) expect(d.hides(b)).toBe(true);
    for (let t = 0.4; t < 0.6; t += 0.05) d.step(0.05);
    expect(d.startedCount).toBe(3);
  });

  it('deaths more than 15 m apart get their own projectile', () => {
    const s = gunSnaps(600);
    const ids = idxsWith('roundshot', s);
    const { d } = mkGun();
    d.spawn([body(ids[0]!, 100, 100), body(ids[1]!, 105, 100), body(ids[2]!, 140, 100)], s, cam());
    expect(d.projectiles).toBe(2);
  });

  it('shell: every victim starts at the burst, 0.8 s flight + 0.6 s fuse', () => {
    const s = gunSnaps(600);
    const ids = idxsWith('shell', s);
    const { d } = mkGun();
    d.spawn(ids.map((i, k) => body(i, 100 + k * 2, 100 - k)), s, cam());
    expect(d.projectiles).toBe(1);
    const t = allStartedAt(d, 3);
    expect(t).toBeGreaterThan(1.4 - 0.05);
    expect(t).toBeLessThan(1.4 + 0.05);
  });

  it('canister: victims start by range / 420 + 0.1 s', () => {
    const s = gunSnaps(200);
    const ids = idxsWith('canister', s);
    const bs = ids.map((i, k) => body(i, 100 + k * 2, 100));
    const range = (b: Body) => Math.hypot(b.x - 100, b.y - 300);
    const { d } = mkGun();
    d.spawn(bs, s, cam());
    d.step(Math.min(...bs.map(range)) / 420 - 0.02);
    expect(d.startedCount).toBe(0);
    const t = allStartedAt(d, 3);
    expect(t).toBeLessThanOrEqual(Math.max(...bs.map(range)) / 420 + 0.1);
  });

  it('an artillery cause with no battery degrades to a topple (no throw), at once', () => {
    const { d, figures } = mkGun(() => ({ cause: 'roundshot' }));
    const c = cam();
    d.spawn([body(0)], new Map([['u', snap('u')]]), c);
    expect(d.projectiles).toBe(0);
    expect(d.startedCount).toBe(1);
    d.step(0.05);
    d.draw(detail(), c);
    const sp = visibleSprites(figures)[0]!;
    expect(sp.rotation).toBe(0); // topple flinch; a knock would already spin
    expect(sp.toGlobal({ x: 0, y: 0 }).y).toBeCloseTo(100); // and is not in the air
  });

  it('a waiting victim keeps standing and still counts toward the cap', () => {
    const s = gunSnaps(600);
    const ids = idxsWith('roundshot', s, 1);
    const { d, figures } = mkGun();
    const c = cam();
    d.spawn([body(ids[0]!)], s, c);
    d.step(0.1);
    d.draw(detail(), c);
    const sp = visibleSprites(figures)[0]!;
    expect(sp.rotation).toBe(0);
    expect(d.live).toBe(1);
  });

  it('projectiles and their debris are dropped on clear', () => {
    const s = gunSnaps(600);
    const { d } = mkGun();
    d.spawn(idxsWith('shell', s, 1).map((i) => body(i)), s, cam());
    d.step(1.5);
    expect(d.particles).toBeGreaterThan(0);
    d.clear();
    expect(d.projectiles).toBe(0);
    expect(d.particles).toBe(0);
  });
});

describe('DeathFx riders', () => {
  it('a rider thrown off a falling horse lands on the body (no pop at hand-over)', () => {
    const idx = Array.from({ length: 50 }, (_, i) => i).find((i) => animKind('sabre', 'cavalry', i, 'c') === 'horse-falls')!;
    const { d, figures } = mk();
    const c = cam();
    const b = body(idx, 100, 100, 'c', 'cavalry');
    d.spawn([b], snaps, c);
    d.step(0.84); // horse lying, rider down
    d.draw(detail(), c);
    for (const s of visibleSprites(figures)) {
      const p = s.toGlobal({ x: 0, y: 0 });
      if (s.rotation === 0) expect(Math.abs(p.x - 100)).toBeLessThan(0.3);
    }
  });
});
