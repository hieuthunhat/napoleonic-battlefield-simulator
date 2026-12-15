import { describe, expect, it } from 'vitest';
import type { BattleData, Keyframe } from '../../src/data/schema';
import { Casualties } from '../../src/sim/casualties';
import { placeFigures } from '../../src/sim/figures';
import { TrackSource } from '../../src/sim/track';
import { minimal } from '../data/fixture';

const kf = (min: number, men: number, x = 100): Keyframe => ({
  t: `1815-06-18T${String(11 + Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`,
  pos: [x, 100], facing: 90, formation: 'line', state: 'holding', men, morale: 80,
  confidence: 'documented', sourceRefs: ['s1'],
});
function make(kfs: Keyframe[]) {
  const d = minimal() as unknown as BattleData;
  d.tracks = { 'bde-1': kfs };
  const track = new TrackSource(d);
  return { d, track, c: new Casualties(d, track) };
}
const curve = [kf(0, 800), kf(30, 400, 200), kf(60, 0, 300)];

describe('Casualties', () => {
  it('alive count = round(men/25) and shrinks', () => {
    const { c, track } = make(curve);
    let prev = Infinity;
    for (const m of [0, 7, 15, 22.5, 30, 45, 59, 60, 90]) {
      const n = c.aliveAt('bde-1', m).length;
      expect(n).toBe(Math.round(track.menAt('bde-1', m) / 25));
      expect(n).toBeLessThanOrEqual(prev);
      prev = n;
    }
    expect(c.aliveAt('bde-1', 0)).toHaveLength(32);
    expect(c.aliveAt('bde-1', 5)).toEqual([...c.aliveAt('bde-1', 5)].sort((a, b) => a - b));
  });
  it('absent before first keyframe', () => {
    const { c } = make([kf(10, 800), kf(20, 800)]);
    expect(c.aliveAt('bde-1', 5)).toEqual([]);
    expect(c.bodiesAt(5)).toEqual([]);
  });
  it('bodiesAt(m2) is a superset of bodiesAt(m1) for m2>m1', () => {
    const { c } = make(curve);
    const key = (b: { unitId: string; idx: number }) => `${b.unitId}:${b.idx}`;
    const b1 = c.bodiesAt(20);
    const b2 = c.bodiesAt(40);
    expect(b1.length).toBeGreaterThan(0);
    expect(b2.length).toBeGreaterThan(b1.length);
    const k2 = new Map(b2.map((b) => [key(b), b]));
    for (const b of b1) expect(k2.get(key(b))).toEqual(b);
    expect(b1.length + c.aliveAt('bde-1', 20).length).toBe(32);
  });
  it('bodies stay where the figure stood at death time', () => {
    const { c } = make(curve);
    const a = c.bodiesAt(31);
    const b = c.bodiesAt(50);
    for (const x of a) expect(b.find((y) => y.idx === x.idx)).toMatchObject({ x: x.x, y: x.y });
  });
  it('scrubbing back and forth equals a fresh instance', () => {
    const { d, track, c } = make(curve);
    for (const m of [55, 10, 70, 0, 33, 61, 12]) c.bodiesAt(m);
    const fresh = new Casualties(d, track);
    for (const m of [0, 12, 33.3, 47, 60, 80]) {
      expect(c.bodiesAt(m)).toEqual(fresh.bodiesAt(m));
      expect(c.aliveAt('bde-1', m)).toEqual(fresh.aliveAt('bde-1', m));
    }
  });
  it('men=0 → alive empty, bodies = all figures', () => {
    const { c } = make(curve);
    expect(c.aliveAt('bde-1', 60)).toEqual([]);
    const b = c.bodiesAt(61);
    expect(b).toHaveLength(32);
    expect(new Set(b.map((x) => x.idx)).size).toBe(32);
    expect(b.every((x) => Number.isFinite(x.x) && Number.isFinite(x.y))).toBe(true);
  });
  it('reinforcement revives figures; no duplicate bodies', () => {
    const { c } = make([kf(0, 800), kf(20, 200), kf(40, 800), kf(60, 800)]);
    const low = c.bodiesAt(20);
    expect(low).toHaveLength(24);
    const mid = c.bodiesAt(30);
    expect(mid.length).toBeLessThan(low.length);
    expect(mid.length + c.aliveAt('bde-1', 30).length).toBe(32);
    expect(c.bodiesAt(45)).toEqual([]);
    for (const m of [5, 20, 30, 39, 50]) {
      const ids = c.bodiesAt(m).map((b) => b.idx);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  it('parents (non-leaf) produce no bodies; ordered by unit then idx', () => {
    const { c } = make(curve);
    const b = c.bodiesAt(61);
    expect(b.every((x) => x.unitId === 'bde-1')).toBe(true);
    expect(b.map((x) => x.idx)).toEqual([...b.map((x) => x.idx)].sort((p, q) => p - q));
    expect(c.aliveAt('army-fr', 0)).toEqual([]);
  });
  it('inherited children lose figures with their parent', () => {
    const d = minimal() as unknown as BattleData;
    const kid = (id: string, men: number) => ({ id, name: id, nation: 'France', side: 'fr', arm: 'infantry' as const, uniform: 'fr-line', men, sourceRefs: ['s1'] });
    d.oob[0]!.children = [kid('b1', 400), kid('b2', 400)] as never;
    d.tracks = { 'army-fr': [kf(0, 800), kf(30, 400)] };
    const c = new Casualties(d, new TrackSource(d));
    expect(c.aliveAt('b1', 0)).toHaveLength(16);
    expect(c.aliveAt('b1', 30)).toHaveLength(8);
    expect(c.bodiesAt(30).filter((b) => b.unitId === 'b1')).toHaveLength(8);
    expect(c.bodiesAt(30).filter((b) => b.unitId === 'army-fr')).toHaveLength(0);
  });

  it('unit first appearing depleted: no bodies at arrival, bodies only from later drops', () => {
    const { c } = make([kf(10, 400), kf(20, 400), kf(30, 200)]);
    expect(c.aliveAt('bde-1', 10)).toHaveLength(16);
    expect(c.bodiesAt(10)).toEqual([]);
    expect(c.bodiesAt(20)).toEqual([]);
    expect(c.bodiesAt(30)).toHaveLength(8);
    expect(c.bodiesAt(30).length + c.aliveAt('bde-1', 30).length).toBe(16);
  });
  it('first keyframe 0 men shows nothing; reinforcement revives without bodies', () => {
    const { c } = make([kf(0, 0), kf(10, 0), kf(20, 400)]);
    expect(c.bodiesAt(5)).toEqual([]);
    expect(c.aliveAt('bde-1', 5)).toEqual([]);
    expect(c.bodiesAt(20)).toEqual([]);
    expect(c.aliveAt('bde-1', 20)).toHaveLength(16);
  });
  it('death uses the alive set just before it (dying figure included)', () => {
    const { d, track, c } = make([kf(0, 800), kf(30, 400)]);
    const r = 20; // men=(20.5)*25=512.5 → t = 30*(800-512.5)/400
    const t = (30 * (800 - 512.5)) / 400;
    const before = c.aliveAt('bde-1', t - 0.01);
    const after = c.aliveAt('bde-1', t + 0.01);
    expect(before).toHaveLength(r + 1);
    const dying = before.filter((i) => !after.includes(i));
    expect(dying).toHaveLength(1);
    const body = c.bodiesAt(t + 0.01).find((b) => b.idx === dying[0])!;
    const node = d.oob[0]!.children![0]!;
    const fig = placeFigures(node, track.at(t).get('bde-1')!, t, before).find((f) => f.idx === dying[0])!;
    expect(body.x).toBeCloseTo(fig.x, 6);
    expect(body.y).toBeCloseTo(fig.y, 6);
  });
  it('death in melee lies in the contact zone ellipse about the midpoint', () => {
    const d = minimal() as unknown as BattleData;
    const sib = { ...(d.oob[0]!.children![0]!), id: 'bde-2', side: 'al' };
    d.oob[0]!.children!.push(sib as never);
    const a = (min: number, men: number): Keyframe => ({ ...kf(min, men, 0), pos: [0, 100], state: 'melee', meleeWith: ['bde-2'] });
    const b = (min: number): Keyframe => ({ ...kf(min, 800, 0), pos: [40, 100], state: 'melee', meleeWith: ['bde-1'] });
    d.tracks = { 'bde-1': [a(0, 800), a(30, 400)], 'bde-2': [b(0), b(30)] };
    const c = new Casualties(d, new TrackSource(d));
    const bodies = c.bodiesAt(31).filter((x) => x.unitId === 'bde-1');
    expect(bodies).toHaveLength(16);
    for (const x of bodies) expect(((x.x - 20) / 30) ** 2 + ((x.y - 100) / 20) ** 2).toBeLessThanOrEqual(1 + 1e-9);
  });
  it('melee with an untracked parent: bodies close on its first tracked leaf, as the renderer does', () => {
    const d = minimal() as unknown as BattleData;
    const leaf = { ...(d.oob[0]!.children![0]!), id: 'bn-a', side: 'al' };
    d.oob.push({ ...(d.oob[0]!), id: 'army-al', side: 'al', children: [{ ...leaf, id: 'div-al', children: [leaf] }] } as never);
    const a = (min: number, men: number): Keyframe => ({ ...kf(min, men, 0), pos: [0, 100], state: 'melee', meleeWith: ['div-al'] });
    const b = (min: number): Keyframe => ({ ...kf(min, 800, 0), pos: [40, 100], state: 'melee', meleeWith: ['bde-1'] });
    d.tracks = { 'bde-1': [a(0, 800), a(30, 400)], 'bn-a': [b(0), b(30)] };
    const track = new TrackSource(d);
    expect(track.unitAt('div-al', 10)).toBeUndefined();
    const c = new Casualties(d, track);
    const bodies = c.bodiesAt(31).filter((x) => x.unitId === 'bde-1');
    expect(bodies).toHaveLength(16);
    for (const x of bodies) expect(((x.x - 20) / 30) ** 2 + ((x.y - 100) / 20) ** 2).toBeLessThanOrEqual(1 + 1e-9);
    // deterministic: a fresh instance scrubbed elsewhere first agrees
    const fresh = new Casualties(d, track);
    fresh.bodiesAt(5);
    expect(fresh.bodiesAt(31)).toEqual(c.bodiesAt(31));
  });
  it('equal-t keyframes and flat segments give no NaN and no spurious deaths', () => {
    const { c } = make([kf(0, 800), kf(10, 800), kf(10, 800), kf(20, 800), kf(30, 800)]);
    for (const m of [0, 10, 15, 30, 50]) {
      expect(c.bodiesAt(m)).toEqual([]);
      expect(c.aliveAt('bde-1', m)).toHaveLength(32);
    }
    const f = make([kf(0, 800), kf(10, 400), kf(10, 400), kf(20, 400)]).c;
    const bs = f.bodiesAt(25);
    expect(bs).toHaveLength(16);
    expect(bs.every((x) => Number.isFinite(x.x) && Number.isFinite(x.y))).toBe(true);
  });
  it('bodies carry their death time t < m, bracketed by the keyframes where the figure dies', () => {
    const { c } = make(curve);
    const bodies = c.bodiesAt(45);
    expect(bodies.length).toBeGreaterThan(0);
    for (const b of bodies) {
      expect(b.t).toBeLessThan(45);
      expect(b.t).toBeGreaterThan(0);
      expect(c.bodiesAt(b.t - 1e-6).some((o) => o.idx === b.idx)).toBe(false);
      expect(c.bodiesAt(b.t + 1e-6).some((o) => o.idx === b.idx && o.t === b.t)).toBe(true);
    }
  });
});
