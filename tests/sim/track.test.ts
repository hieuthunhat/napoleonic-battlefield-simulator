import { describe, expect, it } from 'vitest';
import type { BattleData, Keyframe } from '../../src/data/schema';
import { frontage } from '../../src/sim/formation';
import { TrackSource } from '../../src/sim/track';
import { minimal } from '../data/fixture';

type KfOver = Partial<Keyframe> & { t: string };
const kf = (o: KfOver): Keyframe => ({
  pos: [0, 0],
  facing: 0,
  formation: 'line',
  state: 'holding',
  men: 800,
  morale: 80,
  confidence: 'documented',
  sourceRefs: ['s1'],
  ...o,
});
const T = (min: number) => `1815-06-18T${String(11 + Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
// battle start is 11:00, so T(n) = minute n
function make(kfs: Keyframe[]): TrackSource {
  const d = minimal() as unknown as BattleData;
  d.tracks = { 'bde-1': kfs };
  return new TrackSource(d);
}

describe('TrackSource', () => {
  it('before first keyframe → absent', () => {
    const s = make([kf({ t: T(10) }), kf({ t: T(20) })]);
    expect(s.at(5).has('bde-1')).toBe(false);
    expect(s.at(10).has('bde-1')).toBe(true);
  });

  it('after last keyframe → last values, moving=false', () => {
    const s = make([kf({ t: T(10), pos: [0, 0] }), kf({ t: T(20), pos: [100, 0], men: 700 })]);
    const u = s.at(50).get('bde-1')!;
    expect(u.pos).toEqual([100, 0]);
    expect(u.men).toBe(700);
    expect(u.moving).toBe(false);
  });

  it('midway between two keyframes → pos/men/morale linearly interpolated; formation/state from the earlier kf', () => {
    const s = make([
      kf({ t: T(0), pos: [0, 0], men: 800, morale: 80, formation: 'column', state: 'marching' }),
      kf({ t: T(10), pos: [100, 0], men: 600, morale: 60, formation: 'line', state: 'holding' }),
    ]);
    const u = s.at(5).get('bde-1')!;
    expect(u.pos[0]).toBeCloseTo(50);
    expect(u.men).toBeCloseTo(700);
    expect(u.morale).toBeCloseTo(70);
    expect(u.formation).toBe('column');
    expect(u.state).toBe('marching');
    expect(u.moving).toBe(true);
    expect(u.heading).toBeCloseTo(Math.PI / 2); // due east
  });

  it('with waypoints → pos at 50% of time lies at 50% of the polyline\'s arc length', () => {
    // path (0,0)->(100,0)->(100,300): length 400, halfway = 200 → (100,100)
    const s = make([kf({ t: T(0), pos: [0, 0] }), kf({ t: T(10), pos: [100, 300], waypoints: [[100, 0]] })]);
    const u = s.at(5).get('bde-1')!;
    expect(u.pos[0]).toBeCloseTo(100);
    expect(u.pos[1]).toBeCloseTo(100);
    expect(u.heading).toBeCloseTo(Math.PI); // travelling south (y increasing)
  });

  it('two keyframes with equal t → the later one wins, no NaN', () => {
    const s = make([kf({ t: T(0), pos: [0, 0] }), kf({ t: T(10), pos: [10, 10] }), kf({ t: T(10), pos: [50, 60] })]);
    for (const m of [5, 10, 15]) {
      const u = s.at(m).get('bde-1')!;
      expect(Number.isNaN(u.pos[0] + u.pos[1] + u.men + u.heading)).toBe(false);
    }
    expect(s.at(10).get('bde-1')!.pos).toEqual([50, 60]);
    expect(s.at(5).get('bde-1')!.pos).toEqual([25, 30]);
  });

  it('single keyframe → constant from its t onward', () => {
    const s = make([kf({ t: T(10), pos: [7, 8] })]);
    expect(s.at(9).has('bde-1')).toBe(false);
    expect(s.at(10).get('bde-1')!.pos).toEqual([7, 8]);
    const late = s.at(500).get('bde-1')!;
    expect(late.pos).toEqual([7, 8]);
    expect(late.moving).toBe(false);
  });

  it('child without a track inherits the parent pos offset by its layout slot (children spread along parent\'s front, 1.2× child frontage apart), parent formation/state, and men scaled by the child\'s OOB share', () => {
    const d = minimal() as unknown as BattleData;
    const mk = (id: string, men: number) => ({
      id, name: id, nation: 'France', side: 'fr', arm: 'infantry' as const, uniform: 'u', men, sourceRefs: ['s1'],
    });
    d.oob = [{ ...mk('div', 1000), children: [mk('a', 600), mk('b', 400)] }];
    d.tracks = { div: [kf({ t: T(0), pos: [1000, 500], facing: 0, formation: 'line', state: 'engaged', men: 500 })] };
    const u = new TrackSource(d).at(3);
    const a = u.get('a')!;
    const b = u.get('b')!;
    expect(a.formation).toBe('line');
    expect(a.state).toBe('engaged');
    expect(a.men).toBeCloseTo(300);
    expect(b.men).toBeCloseTo(200);
    const fr = frontage('infantry', 'line', Math.round(300 / 25));
    // facing north → right vector is +x; a is left (west) of b
    expect(b.pos[0] - a.pos[0]).toBeCloseTo(1.2 * fr);
    expect((a.pos[0] + b.pos[0]) / 2).toBeCloseTo(1000);
    expect(a.pos[1]).toBeCloseTo(500);
    expect(u.has('div')).toBe(true);
  });

  it('stateSince = t of the earliest consecutive kf with the same state', () => {
    const s = make([
      kf({ t: T(0), state: 'marching' }),
      kf({ t: T(10), state: 'holding' }),
      kf({ t: T(20), state: 'holding' }),
      kf({ t: T(30), state: 'engaged' }),
      kf({ t: T(40), state: 'holding' }),
    ]);
    expect(s.at(25).get('bde-1')!.stateSince).toBe(10);
    expect(s.at(35).get('bde-1')!.stateSince).toBe(30);
    expect(s.at(45).get('bde-1')!.stateSince).toBe(40);
    expect(s.at(5).get('bde-1')!.stateSince).toBe(0);
  });

  it('note = latest non-empty note at or before t', () => {
    const s = make([
      kf({ t: T(0) }),
      kf({ t: T(10), note: 'first' }),
      kf({ t: T(20), note: '' }),
      kf({ t: T(30), note: 'second' }),
    ]);
    expect(s.at(5).get('bde-1')!.note).toBeNull();
    expect(s.at(25).get('bde-1')!.note).toBe('first');
    expect(s.at(30).get('bde-1')!.note).toBe('second');
  });
});
