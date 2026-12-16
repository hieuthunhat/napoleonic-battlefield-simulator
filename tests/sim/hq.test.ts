import { describe, expect, it } from 'vitest';
import type { BattleData, BattleMeta, Commander, OobNode } from '../../src/data/schema';
import { ADC_PERIOD, ADC_SPEED, ADC_WAIT, adcPhase, CORPS_HQ_BEHIND, HQ_CLEAR, HqSource, segBoxDist2 } from '../../src/sim/hq';
import type { UnitSnapshot } from '../../src/sim/snapshot';

const meta = { start: '1815-06-18T10:00', end: '1815-06-18T18:00', segments: [{ start: '1815-06-18T10:00', end: '1815-06-18T18:00' }] } as unknown as BattleMeta;
const node = (id: string, extra: Partial<OobNode>, children?: OobNode[]): OobNode =>
  ({ id, name: id, nation: 'France', side: 'fr', arm: 'infantry', uniform: 'fr-line', men: 100, sourceRefs: [], children, ...extra }) as OobNode;
const oob = (cmd = true): OobNode[] => [
  node('army', cmd ? { commander: 'Nap' } : {}, [
    node('corps1', cmd ? { commander: 'Drouet' } : {}, [node('b1', {}), node('b2', {})]),
    node('corps2', cmd ? { commander: 'Reille' } : {}, [node('b3', {})]),
  ]),
  node('bat', { side: 'br', uniform: 'br-line', nation: 'Britain' }, [node('b9', { side: 'br', uniform: 'br-line' })]),
];
const snap = (id: string, x: number, y: number, facing = 0, extra: Partial<UnitSnapshot> = {}) =>
  ({ id, pos: [x, y], facing, moving: false, ...extra }) as unknown as UnitSnapshot;
/** a standing enemy battalion in line: 500 men, 20 figures, ~79 m wide */
const foe = (id: string, x: number, y: number, extra: Partial<UnitSnapshot> = {}) =>
  snap(id, x, y, Math.PI, { men: 500, formation: 'line', state: 'holding', ...extra });
const snaps = (...s: UnitSnapshot[]) => new Map(s.map((u) => [u.id, u]));
const data = (hq: Commander[] | undefined, cmd = true) => ({ meta, oob: oob(cmd), tracks: {}, events: [], hq }) as unknown as BattleData;
const army = (extra: Partial<Commander> = {}): Commander => ({
  id: 'nap', name: 'Napoléon', art: 'napoleon', side: 'fr', rank: 'army',
  keyframes: [
    { t: '1815-06-18T10:00', pos: [0, 0], confidence: 'reconstructed', sourceRefs: [] },
    { t: '1815-06-18T11:00', pos: [600, 0], confidence: 'reconstructed', sourceRefs: [] },
  ],
  ...extra,
}) as Commander;

/** HqSource.at(5, …) for the golden test below, recorded from the implementation before c79ed92 (rounded to mm). */
const GOLDEN = [
  { key: 'nap', art: 'napoleon', x: 50, y: 0, facing: 0, moving: true, general: { name: 'Napoléon', id: 'nap' } },
  { key: 'nap:staff0', art: 'fr-adc', x: 43, y: 9, facing: 0, moving: true },
  { key: 'nap:staff1', art: 'fr-adc', x: 57, y: 9, facing: 0, moving: true },
  { key: 'nap:staff2', art: 'fr-adc', x: 50, y: 16, facing: 0, moving: true },
  { key: 'nap:escort0', art: 'fr-guard-cav', x: 42, y: 30, facing: 0, moving: true },
  { key: 'nap:escort1', art: 'fr-guard-cav', x: 58, y: 30, facing: 0, moving: true },
  { key: 'nap:escort2', art: 'fr-guard-cav', x: 47, y: 38, facing: 0, moving: true },
  { key: 'nap:escort3', art: 'fr-guard-cav', x: 53, y: 38, facing: 0, moving: true },
  { key: 'corps1', art: 'fr-general', x: 0, y: 4300, facing: 0, moving: false, general: { name: 'Drouet', id: 'corps1' } },
  { key: 'corps1:staff0', art: 'fr-adc', x: -7, y: 4309, facing: 0, moving: false },
  { key: 'corps1:staff1', art: 'fr-adc', x: 7, y: 4309, facing: 0, moving: false },
  { key: 'corps2', art: 'fr-general', x: 1000, y: 4300, facing: 0, moving: false, general: { name: 'Reille', id: 'corps2' } },
  { key: 'corps2:staff0', art: 'fr-adc', x: 993, y: 4309, facing: 0, moving: false },
  { key: 'corps2:staff1', art: 'fr-adc', x: 1007, y: 4309, facing: 0, moving: false },
  { key: 'nap:adc:corps2', art: 'fr-adc', x: 891.293, y: 3807.957, facing: 2.924, moving: true },
];

describe('HqSource', () => {
  const field = snaps(snap('b1', 1000, 1000), snap('b2', 1000, 1000), snap('b3', 3000, 1000));
  it('interpolates sourced keyframes; absent before the first and after until', () => {
    const h = new HqSource(data([army({ until: '1815-06-18T10:45' })]), meta);
    expect(h.at(-1, field).filter((r) => r.general?.id === 'nap')).toHaveLength(0);
    const g = h.at(30, field).find((r) => r.general?.id === 'nap')!;
    expect(g.x).toBeCloseTo(300);
    expect(g.general).toEqual({ name: 'Napoléon', id: 'nap' });
    expect(h.at(46, field).filter((r) => r.general && r.general.id === 'nap')).toHaveLength(0);
  });
  it('corps HQ sits 300 m behind the centroid, opposite facing', () => {
    const h = new HqSource(data([]), meta);
    const g = h.at(0, snaps(snap('b1', 1000, 1000, 0), snap('b2', 1000, 1000, 0))).find((r) => r.general?.id === 'corps1')!;
    expect(g.x).toBeCloseTo(1000);
    expect(g.y).toBeCloseTo(1000 + CORPS_HQ_BEHIND);
    expect(g.art).toBe('fr-general');
  });
  it('no leaves on the field gives no corps HQ; no commander gives none', () => {
    expect(new HqSource(data([]), meta).at(0, snaps())).toEqual([]);
    expect(new HqSource(data([], false), meta).at(0, field)).toEqual([]);
    expect(new HqSource(data(undefined, false), meta).at(0, field)).toEqual([]);
  });
  it('a sourced commander commanding a node suppresses its automatic HQ', () => {
    const w = army({ id: 'drouet', rank: 'wing', commands: 'corps1' });
    const gens = new HqSource(data([w]), meta).at(30, field).filter((r) => r.general).map((r) => r.general!.id);
    expect(gens).toContain('drouet');
    expect(gens).toContain('corps2');
    expect(gens.filter((g) => g === 'corps1')).toHaveLength(0);
  });
  it('fromCorps: the automatic corps HQ until the first keyframe, then the keyframes, then gone after until', () => {
    const w = army({
      id: 'poniatowski', name: 'Poniatowski', art: 'fr-general', rank: 'wing', commands: 'corps1', fromCorps: true, until: '1815-06-18T11:00',
      keyframes: [
        { t: '1815-06-18T10:30', pos: [0, 0], confidence: 'estimated', sourceRefs: [] },
        { t: '1815-06-18T10:50', pos: [200, 0], confidence: 'estimated', sourceRefs: [] },
      ],
    });
    const h = new HqSource(data([w]), meta);
    const gen = (m: number) => h.at(m, field).filter((r) => r.general).map((r) => ({ id: r.general!.id, x: r.x, y: r.y }));
    // before 10:30 the corps HQ rides with its troops under its own key
    expect(gen(10).find((g) => g.id === 'corps1')).toMatchObject({ x: 1000, y: 1000 + CORPS_HQ_BEHIND });
    expect(gen(10).find((g) => g.id === 'poniatowski')).toBeUndefined();
    // from 10:30 the sourced keyframes take over and the automatic HQ is gone
    expect(gen(40).find((g) => g.id === 'corps1')).toBeUndefined();
    expect(gen(40).find((g) => g.id === 'poniatowski')!.x).toBeCloseTo(100);
    // after until (11:00) neither is drawn
    expect(gen(61).filter((g) => g.id === 'corps1' || g.id === 'poniatowski')).toHaveLength(0);
    expect(gen(61).find((g) => g.id === 'corps2')).toBeDefined();
  });
  it('army group has 8 riders incl. exactly one general; corps group has 3', () => {
    const rs = new HqSource(data([army()]), meta).at(0, snaps(snap('b1', 1000, 1000), snap('b9', 5000, -3000)));
    const own = rs.filter((r) => r.key.startsWith('nap'));
    expect(own).toHaveLength(8);
    expect(own.filter((r) => r.general)).toHaveLength(1);
    expect(own.filter((r) => r.art === 'fr-guard-cav')).toHaveLength(4);
    expect(rs.filter((r) => r.key.startsWith('corps1') && !r.key.includes('adc'))).toHaveLength(3);
  });
  it('ADC leaves the army HQ, reaches the corps HQ, waits and returns', () => {
    const h = new HqSource(data([army({ keyframes: [{ t: '1815-06-18T10:00', pos: [0, 4000], confidence: 'reconstructed', sourceRefs: [] }] })]), meta);
    const s = snaps(snap('b1', 0, 0), snap('b2', 0, 0)); // corps1 HQ at (0,300); distance 3700
    const adc = (m: number) => h.at(m, s).find((r) => r.key === 'nap:adc:corps1');
    const d = 3700;
    const t0 = adcPhase('corps1') + ADC_PERIOD * 3;
    expect(adc(t0)!.y).toBeCloseTo(4000);
    expect(adc(t0 + d / ADC_SPEED)!.y).toBeCloseTo(300);
    expect(adc(t0 + d / ADC_SPEED + 1)!.moving).toBe(false);
    const back = t0 + (2 * d) / ADC_SPEED + ADC_WAIT;
    expect(adc(back)!.y).toBeCloseTo(4000);
    expect(adc(back + 0.5)).toBeUndefined();
  });
  it('is pure', () => {
    const h = new HqSource(data([army()]), meta);
    expect(h.at(37, field)).toEqual(h.at(37, field));
  });
  it('golden: full rider list of a small army at m = 5', () => {
    const h = new HqSource(data([army()]), meta);
    const s = snaps(snap('b1', 0, 4000, 0), snap('b2', 0, 4000, 0), snap('b3', 1000, 4000, 0), snap('b9', 5000, -3000, Math.PI));
    const r = (n: number) => Math.round(n * 1000) / 1000;
    expect(h.at(5, s).map((x) => ({ ...x, x: r(x.x), y: r(x.y), facing: r(x.facing) }))).toStrictEqual(GOLDEN);
  });
});

/** Least distance (m) from (x, y) to a foe() footprint centred at (cx, cy), facing south (PI). */
const toFoe = (x: number, y: number, cx: number, cy: number) => Math.sqrt(segBoxDist2(x - cx, y - cy, x - cx, y - cy, 40, 15));

describe('HqSource clearance (cavalry never rides over standing enemy troops)', () => {
  const nap = (pos: [number, number]) =>
    army({ keyframes: [{ t: '1815-06-18T10:00', pos, confidence: 'reconstructed', sourceRefs: [] }] });
  const own = [snap('b1', 0, 0), snap('b2', 0, 0)]; // corps1 HQ at (0, 300); corps2 (b3) not on the field

  it('an aide whose ride passes within HQ_CLEAR of a standing enemy unit is not sent that cycle', () => {
    const h = new HqSource(data([nap([0, 4000])]), meta);
    const t0 = adcPhase('corps1') + ADC_PERIOD * 3;
    const ts = [t0, t0 + 2, t0 + 3700 / ADC_SPEED + 1, t0 + 10];
    const adcs = (foes: UnitSnapshot[]) => ts.map((m) => h.at(m, snaps(...own, ...foes)).find((r) => r.key === 'nap:adc:corps1'));
    expect(adcs([]).every((a) => a)).toBe(true);
    // a battalion astride the ride: no aide at any point of the cycle
    expect(adcs([foe('b9', 0, 2000)]).every((a) => a === undefined)).toBe(true);
    // 30 m off the ride: still too near
    expect(adcs([foe('b9', 40 + 30, 2000)]).every((a) => a === undefined)).toBe(true);
    // 80 m off the ride (beyond HQ_CLEAR): the aide rides
    expect(adcs([foe('b9', 40 + 80, 2000)]).every((a) => a)).toBe(true);
    // a routed or surrendered unit does not stop him
    expect(adcs([foe('b9', 0, 2000, { state: 'routed' })]).every((a) => a)).toBe(true);
    // nor does a friendly one
    expect(adcs([snap('b3', 0, 2000, 0, { men: 500, formation: 'line', state: 'holding' })]).every((a) => a)).toBe(true);
  });

  it('a corps HQ that would sit on an enemy unit steps back to its own rear, every rider clear', () => {
    const h = new HqSource(data([]), meta);
    const rs = h.at(0, snaps(...own, foe('b9', 0, 300)));
    const g = rs.find((r) => r.key === 'corps1')!;
    expect(g.x).toBeCloseTo(0);
    expect(g.y).toBeGreaterThan(300); // facing north: the rear is south (+y)
    for (const r of rs.filter((r) => r.key.startsWith('corps1'))) expect(toFoe(r.x, r.y, 0, 300)).toBeGreaterThanOrEqual(HQ_CLEAR);
  });

  it('a group that cannot get clear within the pull-back is not drawn; a routed enemy does not move it', () => {
    const h = new HqSource(data([]), meta);
    const wall = Array.from({ length: 14 }, (_, i) => foe(`w${i}`, 0, 300 + i * 60));
    const d = data([]);
    d.oob.push(node('foes', { side: 'br', uniform: 'br-line' }, wall.map((w) => node(w.id, { side: 'br', uniform: 'br-line' }))));
    const hw = new HqSource(d, meta);
    expect(hw.at(0, snaps(...own, ...wall)).filter((r) => r.key.startsWith('corps1'))).toEqual([]);
    expect(h.at(0, snaps(...own, foe('b9', 0, 300, { state: 'routed' }))).find((r) => r.key === 'corps1')!.y).toBeCloseTo(300);
  });

  it('a sourced army HQ near the enemy steps back the same way', () => {
    const h = new HqSource(data([nap([0, 0])]), meta);
    const rs = h.at(0, snaps(snap('b1', 0, -2000), foe('b9', 0, -20)));
    for (const r of rs.filter((r) => r.key.startsWith('nap'))) expect(toFoe(r.x, r.y, 0, -20)).toBeGreaterThanOrEqual(HQ_CLEAR);
  });
});

describe('HqSource aides: one sender per side', () => {
  const at = (pos: [number, number], extra: Partial<Commander> = {}) =>
    army({ keyframes: [{ t: '1815-06-18T10:00', pos, confidence: 'reconstructed', sourceRefs: [] }], ...extra });
  const s = snaps(snap('b1', 0, 0), snap('b2', 0, 0), snap('b3', 1000, 0));
  const senders = (h: HqSource) => {
    const out = new Set<string>();
    for (let m = 0; m < ADC_PERIOD * 2; m += 0.25) for (const r of h.at(m, s)) if (r.key.includes(':adc:')) out.add(r.key.split(':')[0]);
    return out;
  };
  it('only the first army-rank HQ of a side (hq.json order) sends aides', () => {
    const h = new HqSource(data([at([0, 3000]), at([500, 3000], { id: 'alex', name: 'Alexander', art: 'alexander' })]), meta);
    expect(senders(h)).toEqual(new Set(['nap']));
  });
  it('the next army HQ takes over once the first has left the map', () => {
    const h = new HqSource(data([at([0, 3000], { until: '1815-06-18T09:00' }), at([500, 3000], { id: 'alex', name: 'Alexander', art: 'alexander' })]), meta);
    expect(senders(h)).toEqual(new Set(['alex']));
  });
});

describe('HqSource nations', () => {
  const side = (sideId: string, uniform: string, cav?: string): OobNode =>
    node(`${sideId}-army`, { side: sideId, uniform, commander: 'C' }, [
      node(`${sideId}-c1`, { side: sideId, uniform, commander: 'K' }, [node(`${sideId}-l1`, { side: sideId, uniform })]),
      ...(cav ? [node(`${sideId}-cav`, { side: sideId, uniform: cav, arm: 'cavalry' }, [node(`${sideId}-l2`, { side: sideId, uniform: cav, arm: 'cavalry' })])] : []),
    ]);
  const cmd = (id: string, sideId: string, art: string): Commander =>
    ({ ...army({ id, side: sideId, art }), keyframes: [{ t: '1815-06-18T10:00', pos: [0, 0], confidence: 'reconstructed', sourceRefs: [] }] }) as Commander;
  const ridersOf = (root: OobNode, c: Commander) => {
    const d = { meta, oob: [root], tracks: {}, events: [], hq: [c] } as unknown as BattleData;
    return new HqSource(d, meta).at(0, snaps(snap(`${root.side}-l1`, 0, -2000)));
  };
  for (const [sideId, uni, art, nat, escort] of [
    ['pr', 'pr', 'blucher', 'pr', 'pr-cav'],
    ['ru', 'ru', 'kutuzov', 'ru', 'ru-cuirassier'],
    ['au', 'au', 'schwarzenberg', 'au', 'au-cuirassier'],
  ] as const) {
    it(`a bare '${uni}' army root draws ${nat} staff, aides, escort and corps generals`, () => {
      const rs = ridersOf(side(sideId, uni), cmd('boss', sideId, art));
      expect(rs.find((r) => r.key === 'boss')!.art).toBe(art);
      expect(rs.filter((r) => r.key.startsWith('boss:staff')).map((r) => r.art)).toEqual([`${nat}-adc`, `${nat}-adc`, `${nat}-adc`]);
      expect(rs.filter((r) => r.key.startsWith('boss:escort')).every((r) => r.art === escort)).toBe(true);
      expect(rs.find((r) => r.key === `${sideId}-c1`)!.art).toBe(`${nat}-general`);
      expect(rs.filter((r) => r.art.startsWith('fr-'))).toEqual([]);
    });
  }
  it('Sweden: Swedish generic art, and the side\'s own cavalry as escort', () => {
    const rs = ridersOf(side('sw', 'swe', 'swe'), cmd('bern', 'sw', 'bernadotte'));
    expect(rs.find((r) => r.key === 'bern')!.art).toBe('bernadotte');
    expect(rs.find((r) => r.key === 'sw-c1')!.art).toBe('swe-general');
    expect(new Set(rs.filter((r) => r.key.includes(':staff')).map((r) => r.art))).toEqual(new Set(['swe-adc']));
    expect(new Set(rs.filter((r) => r.key.includes(':escort')).map((r) => r.art))).toEqual(new Set(['swe']));
  });
  it('a side with no generic art falls back to its own general and cavalry, never to France', () => {
    const rs = ridersOf(side('xx', 'pl', 'pl-cav'), cmd('boss', 'xx', 'bernadotte'));
    expect(rs.find((r) => r.key === 'xx-c1')!.art).toBe('bernadotte');
    expect(new Set(rs.filter((r) => r.key.includes(':staff')).map((r) => r.art))).toEqual(new Set(['bernadotte']));
    expect(new Set(rs.filter((r) => r.key.includes(':escort')).map((r) => r.art))).toEqual(new Set(['pl-cav']));
  });
});
