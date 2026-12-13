import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import proj4 from 'proj4';
import { describe, expect, it } from 'vitest';
import type { BattleMeta, OobNode } from '../../src/data/schema';
import { validateBattle } from '../../src/data/validate';
import { TrackSource } from '../../src/sim/track';
import { ESTIMATED, splitPath, TrackBuilder } from '../../tools/data/lib/builder';
import { CAVALRY_CLEARANCE, sanityCheck, type SharedMeleeExemption } from '../../tools/data/lib/check';
import { Geo } from '../../tools/data/lib/geo';
import { BATTLE_DIR, loadInputs } from '../../tools/data/waterloo/common';
import { checkGenerated, generate } from '../../tools/data/waterloo/generate';
import { battleProjection } from '../../tools/terrain/projection';

const inp = loadInputs();

describe('projection', () => {
  it('matches the bake: a feature projected by the generator lands on the baked place', () => {
    const fc = JSON.parse(readFileSync(join(BATTLE_DIR, 'features.geojson'), 'utf8')) as {
      features: { properties: { name?: string }; geometry: { type: string; coordinates: number[][][] } }[];
    };
    const places = JSON.parse(readFileSync(join(BATTLE_DIR, 'terrain/places.json'), 'utf8')) as { name: string; x: number; y: number }[];
    const proj = battleProjection(inp.meta.extent);
    let checked = 0;
    for (const name of ['Hougoumont', 'La Haye Sainte', 'Papelotte']) {
      const f = fc.features.find((x) => x.properties.name === name && x.geometry.type === 'Polygon');
      const place = places.find((p) => p.name === name);
      if (!f || !place) continue;
      const pts = f.geometry.coordinates.flat().map(([lon, lat]) => proj.project([lon!, lat!]));
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(place.x, 6);
      expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(place.y, 6);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('is UTM easting/northing offset from the NW origin, y south', () => {
    const { utmZone, originLatLon } = inp.meta.extent;
    const utm = proj4('WGS84', `+proj=utm +zone=${utmZone} +datum=WGS84 +units=m +no_defs`);
    const [e0, n0] = utm.forward([originLatLon[1], originLatLon[0]]);
    const [e, n] = utm.forward([4.4117, 50.6803]);
    const g = new Geo(inp.meta.extent, inp.places);
    const [x, y] = g.ll(50.6803, 4.4117);
    expect(x).toBeCloseTo(e - e0, 9);
    expect(y).toBeCloseTo(n0 - n, 9);
    const back = battleProjection(inp.meta.extent).inverse([x, y]);
    expect(back[0]).toBeCloseTo(4.4117, 9);
    expect(back[1]).toBeCloseTo(50.6803, 9);
  });
});

const meta: BattleMeta = {
  ...inp.meta,
  start: '1815-06-18T11:00',
  end: '1815-06-18T14:00',
  segments: [{ start: '1815-06-18T11:00', end: '1815-06-18T14:00' }],
};
const SRC = [inp.meta.sources[0]!.id];
const oob: OobNode[] = [
  {
    id: 'a', name: 'A', side: 'fr', nation: 'France', uniform: 'fr-line', arm: 'infantry', men: 1000, sourceRefs: SRC,
    children: [
      { id: 'a1', name: 'A1', side: 'fr', nation: 'France', uniform: 'fr-line', arm: 'infantry', men: 500, sourceRefs: SRC },
      { id: 'a2', name: 'A2', side: 'fr', nation: 'France', uniform: 'fr-line', arm: 'infantry', men: 500, sourceRefs: SRC },
    ],
  },
  { id: 'b', name: 'B', side: 'al', nation: 'Britain', uniform: 'br-line', arm: 'infantry', men: 500, sourceRefs: SRC },
];

describe('splitPath', () => {
  it('splits by arc length through waypoints', () => {
    const r = splitPath([0, 0], [100, 100], [[100, 0]], 0.25);
    expect(r.p[0]).toBeCloseTo(50);
    expect(r.p[1]).toBeCloseTo(0);
    expect(r.before).toEqual([]);
    expect(r.after).toEqual([[100, 0]]);
    const s = splitPath([0, 0], [100, 100], [[100, 0]], 0.75);
    expect(s.p).toEqual([100, 50]);
    expect(s.before).toEqual([[100, 0]]);
    expect(s.after).toEqual([]);
  });
});

describe('TrackBuilder', () => {
  it('fillGaps inserts estimated keyframes no more than 30 min apart, exactly on the played path', () => {
    const b = new TrackBuilder(meta, oob);
    b.kf('a', '11:00', { pos: [0, 0], facing: 0, formation: 'column', state: 'holding', src: SRC });
    b.kf('a', '12:40', { pos: [1000, 1000], facing: 90, state: 'marching', men: 900, waypoints: [[1000, 0]], src: SRC });
    const before = new TrackSource({ meta, oob, tracks: b.build().tracks, events: [] });
    b.fillGaps();
    const { tracks } = b.build();
    const ts = tracks.a!.map((k) => k.t.slice(11));
    expect(ts).toEqual(['11:00', '11:30', '12:00', '12:30', '12:40']);
    expect(tracks.a!.slice(1, 4).every((k) => k.confidence === ESTIMATED)).toBe(true);
    const after = new TrackSource({ meta, oob, tracks, events: [] });
    for (const m of [0, 15, 30, 47, 60, 75, 90, 95, 100]) {
      const p = before.at(m).get('a')!.pos;
      const q = after.at(m).get('a')!.pos;
      expect(q[0]).toBeCloseTo(p[0], 0);
      expect(q[1]).toBeCloseTo(p[1], 0);
    }
    expect(validateBattle({ meta, oob, tracks, events: [] }).filter((i) => i.message.includes('gap'))).toEqual([]);
  });

  it('carries fields over, requires sources on the first keyframe and rejects duplicate times', () => {
    const b = new TrackBuilder(meta, oob);
    expect(() => b.kf('a', '11:00', { pos: [0, 0] })).toThrow();
    b.kf('a', '11:00', { pos: [0, 0], facing: 10, formation: 'line', state: 'holding', src: SRC });
    b.kf('a', '11:10', { state: 'engaged' });
    const k = b.last('a')!;
    expect(k.formation).toBe('line');
    expect(k.facing).toBe(10);
    expect(k.men).toBe(1000);
    expect(k.sourceRefs).toEqual(SRC);
    expect(() => b.kf('a', '11:10', {})).toThrow();
    b.kf('a', '11:20', { meleeWith: ['b'] });
    expect(b.last('a')!.state).toBe('melee');
  });

  it('lose inserts a keyframe on the played path and carries the loss through every later keyframe', () => {
    const b = new TrackBuilder(meta, oob);
    b.kf('a', '11:00', { pos: [0, 0], facing: 0, formation: 'column', state: 'marching', men: 1000, src: SRC });
    b.kf('a', '11:20', { pos: [200, 0], men: 900 });
    b.kf('a', '11:40', { pos: [200, 200], men: 850, waypoints: [[200, 100]] });
    const before = new TrackSource({ meta, oob, tracks: b.build().tracks, events: [] });
    b.lose('a', '11:10', 100, { note: 'test loss', confidence: ESTIMATED, src: SRC });
    const { tracks } = b.build();
    expect(tracks.a!.map((k) => [k.t.slice(11), k.men])).toEqual([['11:00', 1000], ['11:10', 850], ['11:20', 800], ['11:40', 750]]);
    expect(tracks.a![1]!.note).toBe('test loss');
    expect(tracks.a![1]!.confidence).toBe(ESTIMATED);
    const after = new TrackSource({ meta, oob, tracks, events: [] });
    for (const m of [5, 10, 15, 30]) {
      expect(after.at(m).get('a')!.pos[0]).toBeCloseTo(before.at(m).get('a')!.pos[0], 0);
      expect(after.at(m).get('a')!.pos[1]).toBeCloseTo(before.at(m).get('a')!.pos[1], 0);
    }
    expect(() => b.lose('a', '11:30', 800, { src: SRC })).toThrow();
  });

  it('never carries confidence over: kf defaults to reconstructed, hold to estimated', () => {
    const b = new TrackBuilder(meta, oob);
    b.kf('a', '11:00', { pos: [0, 0], facing: 0, formation: 'line', state: 'holding', confidence: 'documented', src: SRC });
    b.kf('a', '11:10', { pos: [10, 0] });
    expect(b.last('a')!.confidence).toBe('reconstructed');
    b.hold('a', '11:20');
    expect(b.last('a')!.confidence).toBe(ESTIMATED);
    b.kf('a', '11:30', { pos: [20, 0] });
    expect(b.last('a')!.confidence).toBe('reconstructed');
    b.kf('a', '11:40', { pos: [30, 0], confidence: 'documented' });
    b.kf('a', '11:50', { men: 900 });
    expect(b.last('a')!.confidence).toBe('reconstructed');
  });

  it('accepts HH:MM, +Nd HH:MM and full ISO local times', () => {
    const b = new TrackBuilder(meta, oob);
    expect(b.iso('13:05')).toBe('1815-06-18T13:05');
    expect(b.iso('+1d 06:00')).toBe('1815-06-19T06:00');
    expect(b.iso('+14d 06:00')).toBe('1815-07-02T06:00');
    expect(b.iso('1815-06-18T12:00')).toBe('1815-06-18T12:00');
    expect(b.minutes('+1d 11:00')).toBe(24 * 60);
    expect(() => b.iso('1pm')).toThrow();
    b.kf('a', '1815-06-18T11:00', { pos: [0, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    b.kf('a', '11:30', { pos: [5, 0] });
    expect(b.keyframes('a').map((k) => k.t)).toEqual(['1815-06-18T11:00', '1815-06-18T11:30']);
  });

  it('detach keeps a child visible from the start; rollUp derives the parent', () => {
    const b = new TrackBuilder(meta, oob);
    b.kf('a', '11:00', { pos: [0, 0], facing: 90, formation: 'line', state: 'holding', src: SRC });
    b.kf('a', '11:30', { pos: [0, 0], src: SRC });
    const inherited = new TrackSource(b.data()).at(0).get('a1')!.pos;
    b.detach('a1', '11:20');
    b.kf('a1', '11:40', { pos: [500, 0], state: 'marching', src: SRC });
    const s = new TrackSource(b.data());
    expect(s.at(0).get('a1')!.pos[0]).toBeCloseTo(inherited[0]);
    expect(s.at(0).get('a1')!.pos[1]).toBeCloseTo(inherited[1]);

    const c = new TrackBuilder(meta, oob);
    c.kf('a1', '11:00', { pos: [0, 0], facing: 0, formation: 'line', state: 'holding', men: 400, src: SRC });
    c.kf('a2', '11:00', { pos: [100, 0], facing: 0, formation: 'line', state: 'engaged', men: 100, src: SRC });
    c.rollUp('a');
    const p = c.last('a')!;
    expect(p.pos[0]).toBeCloseTo(20);
    expect(p.men).toBe(500);
    expect(p.state).toBe('holding');
  });
});

describe('sanityCheck', () => {
  const noObstacles = { rects: [], polys: [] };
  const overlapping = (melee: boolean) => {
    const b = new TrackBuilder(meta, oob);
    b.kf('a1', '11:00', { pos: [0, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    b.kf('a2', '11:00', { pos: [10, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    b.kf('b', '11:00', { pos: [0, -40], facing: 180, formation: 'line', state: 'holding', src: SRC });
    if (melee) {
      b.kf('a1', '11:10', { meleeWith: ['b'] });
      b.kf('a2', '11:10', { meleeWith: ['b'] });
      b.kf('b', '11:10', { meleeWith: ['a1', 'a2'] });
    }
    return sanityCheck(b.data(), noObstacles, 10, 10, 1);
  };
  it('flags friends on top of each other, unless both are in melee with a common enemy', () => {
    expect(overlapping(false).some((i) => i.kind === 'friendly-overlap')).toBe(true);
    const exempted: SharedMeleeExemption[] = [];
    const b = new TrackBuilder(meta, oob);
    b.kf('a1', '11:00', { pos: [0, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    b.kf('a2', '11:00', { pos: [10, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    b.kf('b', '11:00', { pos: [0, -40], facing: 180, formation: 'line', state: 'holding', src: SRC });
    b.kf('a1', '11:10', { meleeWith: ['b'] });
    b.kf('a2', '11:10', { meleeWith: ['b'] });
    b.kf('b', '11:10', { meleeWith: ['a1', 'a2'] });
    expect(sanityCheck(b.data(), noObstacles, 10, 10, 1, { exempted }).filter((i) => i.kind === 'friendly-overlap')).toEqual([]);
    expect(exempted.map((e) => [e.a, e.b, e.enemy].sort())).toEqual([['a1', 'a2', 'b']]);
  });

  it('lets two routed friends mingle, but not a routed leaf and a formed friend, nor a routed leaf and an enemy', () => {
    const run = (a2: 'routed' | 'holding', bPos: [number, number]) => {
      const b = new TrackBuilder(meta, oob);
      b.kf('a1', '11:00', { pos: [0, 0], facing: 180, formation: 'column', state: 'routed', src: SRC });
      b.kf('a2', '11:00', { pos: [10, 0], facing: 180, formation: 'column', state: a2, src: SRC });
      b.kf('b', '11:00', { pos: bPos, facing: 0, formation: 'column', state: 'holding', src: SRC });
      const routedExempt = new Set<string>();
      return { issues: sanityCheck(b.data(), noObstacles, 10, 10, 1, { routedExempt }), routedExempt };
    };
    const both = run('routed', [0, -2000]);
    expect(both.issues).toEqual([]);
    expect([...both.routedExempt]).toEqual(['a1|a2']);
    expect(run('holding', [0, -2000]).issues.some((i) => i.kind === 'friendly-overlap')).toBe(true);
    expect(run('routed', [0, 0]).issues.some((i) => i.kind === 'enemy-overlap')).toBe(true);
  });

  it('flags keyframe positions and waypoints outside the map extent, not those on its edge', () => {
    const { widthM, heightM } = meta.extent;
    const b = new TrackBuilder(meta, oob);
    b.kf('a1', '11:00', { pos: [100, heightM], facing: 180, formation: 'column', state: 'routed', src: SRC });
    b.kf('a1', '11:10', { pos: [100, heightM + 450], waypoints: [[100, heightM + 20]], src: SRC });
    b.kf('a2', '11:00', { pos: [widthM, 100], facing: 90, formation: 'column', state: 'marching', src: SRC });
    b.kf('b', '11:00', { pos: [-5, 1000], facing: 90, formation: 'column', state: 'marching', src: SRC });
    const out = sanityCheck(b.data(), noObstacles, 0, 20, 1).filter((i) => i.kind === 'out-of-bounds');
    expect(out.map((i) => [i.a, i.samples, i.worst])).toEqual([['a1', 2, 450], ['b', 1, 5]]);
    // only keyframes inside the checked span count
    expect(sanityCheck(b.data(), noObstacles, 5, 20, 1).filter((i) => i.kind === 'out-of-bounds').map((i) => i.a)).toEqual(['a1']);
  });

  const oob3: OobNode[] = [...oob, { id: 'c', name: 'C', side: 'al', nation: 'Britain', uniform: 'br-line', arm: 'infantry', men: 500, sourceRefs: SRC }];
  it('still flags friends in melee with different enemies', () => {
    const b = new TrackBuilder(meta, oob3);
    b.kf('a1', '11:00', { pos: [0, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    b.kf('a2', '11:00', { pos: [10, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    b.kf('b', '11:00', { pos: [0, -40], facing: 180, formation: 'line', state: 'holding', src: SRC });
    b.kf('c', '11:00', { pos: [10, -40], facing: 180, formation: 'line', state: 'holding', src: SRC });
    b.kf('a1', '11:10', { meleeWith: ['b'] });
    b.kf('a2', '11:10', { meleeWith: ['c'] });
    b.kf('b', '11:10', { meleeWith: ['a1'] });
    b.kf('c', '11:10', { meleeWith: ['a2'] });
    const issues = sanityCheck(b.data(), noObstacles, 10, 10, 1);
    expect(issues.some((i) => i.kind === 'friendly-overlap' && [i.a, i.b].sort().join() === 'a1,a2')).toBe(true);
  });

  it('still flags friends sharing an enemy that is out of reach of them', () => {
    const b = new TrackBuilder(meta, oob);
    b.kf('a1', '11:00', { pos: [0, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    b.kf('a2', '11:00', { pos: [10, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    // 'b' stands formed 600 m off (not reciprocal: a data error validate would catch, but the check must not hide it)
    b.kf('b', '11:00', { pos: [0, -600], facing: 180, formation: 'line', state: 'holding', src: SRC });
    b.kf('a1', '11:10', { meleeWith: ['b'] });
    b.kf('a2', '11:10', { meleeWith: ['b'] });
    const issues = sanityCheck(b.data(), noObstacles, 10, 10, 1);
    expect(issues.some((i) => i.kind === 'friendly-overlap' && [i.a, i.b].sort().join() === 'a1,a2')).toBe(true);
  });

  it('samples sub-minute only while cavalry is active, and only for pairs with that cavalry', () => {
    const oobCav: OobNode[] = [
      ...oob,
      { id: 'k', name: 'K', side: 'al', nation: 'Britain', uniform: 'br-line', arm: 'cavalry', men: 500, sourceRefs: SRC },
    ];
    const b = new TrackBuilder(meta, oobCav);
    // the cavalry passes through 'a1' between two whole-minute samples
    b.kf('a1', '11:00', { pos: [0, 0], facing: 0, formation: 'line', state: 'holding', src: SRC });
    b.kf('k', '11:00', { pos: [-400, 0], facing: 90, formation: 'column', state: 'marching', src: SRC });
    b.kf('k', '11:01', { pos: [400, 0], src: SRC });
    const coarse = sanityCheck(b.data(), noObstacles, 0, 1, 1, { cavalryStepM: 1 });
    const fine = sanityCheck(b.data(), noObstacles, 0, 1, 1);
    expect(coarse.filter((i) => i.kind === 'enemy-overlap')).toEqual([]);
    expect(fine.some((i) => i.kind === 'enemy-overlap')).toBe(true);
  });
});

describe('sanityCheck clearance', () => {
  const noObstacles = { rects: [], polys: [] };
  const oobK: OobNode[] = [
    ...oob,
    { id: 'k', name: 'K', side: 'al', nation: 'Britain', uniform: 'br-line', arm: 'cavalry', men: 500, sourceRefs: SRC },
  ];
  /** cavalry 'k' (allied) in line facing south, its front `gap` metres north of French square 'a1' */
  const run = (gap: number, melee = false) => {
    const b = new TrackBuilder(meta, oobK);
    b.kf('a1', '11:00', { pos: [0, 0], facing: 0, formation: 'square', state: 'holding', src: SRC });
    // a1: 20 figures, side 37.5 m => north face at y = -18.75; k's line is 2 ranks deep (12.5 m)
    b.kf('k', '11:00', { pos: [0, -18.75 - gap], facing: 180, formation: 'line', state: 'holding', src: SRC });
    if (melee) {
      b.kf('k', '11:10', { meleeWith: ['a1'] });
      b.kf('a1', '11:10', { meleeWith: ['k'] });
    }
    return sanityCheck(b.data(), noObstacles, 10, 10, 1).filter((i) => i.kind === 'clearance');
  };
  it('flags cavalry figures within CAVALRY_CLEARANCE of enemy infantry, not farther off', () => {
    expect(run(CAVALRY_CLEARANCE / 2).map((i) => [i.a, i.b])).toEqual([['k', 'a1']]);
    expect(run(CAVALRY_CLEARANCE + 2)).toEqual([]);
  });
  it('does not flag a melee pair', () => {
    expect(run(CAVALRY_CLEARANCE / 2, true)).toEqual([]);
  });
});

describe('Waterloo generator', () => {
  const one = generate(inp);
  it('is deterministic', () => {
    const two = generate(loadInputs());
    expect(JSON.stringify(two.tracks)).toBe(JSON.stringify(one.tracks));
    expect(JSON.stringify(two.events)).toBe(JSON.stringify(one.events));
  });

  it('validates with no errors and no gap warnings', () => {
    const issues = validateBattle({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(issues.filter((i) => i.message.includes('gap'))).toEqual([]);
  });

  it('matches the committed output (tracks.json and events.json, byte for byte)', () => {
    const text = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;
    expect(readFileSync(join(BATTLE_DIR, 'tracks.json'), 'utf8')).toBe(text(one.tracks));
    expect(readFileSync(join(BATTLE_DIR, 'events.json'), 'utf8')).toBe(text(one.events));
  });

  it('has no overlap or obstacle issues at 1-minute sampling', () => {
    expect(checkGenerated(inp, one)).toEqual([]);
  });
});
