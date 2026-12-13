import { describe, expect, it } from 'vitest';
import { BattleDataSchema, type BattleData, type Keyframe, type Tracks } from '../../src/data/schema';
import { validateBattle } from '../../src/data/validate';
import {
  collectIssues,
  copyForward,
  defaultKeyframe,
  DirtyTracker,
  deleteKeyframe,
  keyframeFromSnapshot,
  normDeg,
  insertWaypoint,
  isoAtMinutes,
  issueTarget,
  keyframeIndexAt,
  schemaIssues,
  toJsonText,
  upsertKeyframe,
} from '../../src/editor/io';
import type { UnitSnapshot } from '../../src/sim/snapshot';
import { minimal } from '../data/fixture';

const T = (hm: string) => `1815-06-18T${hm}`;
const kf = (t: string, x: number, extra: Partial<Keyframe> = {}): Keyframe => ({
  t: T(t), pos: [x, 100], facing: 90, formation: 'line', state: 'holding', men: 800, morale: 80,
  confidence: 'documented', sourceRefs: ['s1'], ...extra,
});
const times = (tr: Tracks, id: string) => tr[id]!.map((k) => k.t.slice(11));
const data = () => minimal() as unknown as BattleData;

describe('upsertKeyframe', () => {
  it('upsert inserts in order', () => {
    const tracks: Tracks = { u: [kf('11:00', 0), kf('11:30', 30)] };
    const a = upsertKeyframe(tracks, 'u', kf('11:10', 10));
    expect(times(a, 'u')).toEqual(['11:00', '11:10', '11:30']);
    const b = upsertKeyframe(a, 'u', kf('10:50', -10));
    expect(times(b, 'u')).toEqual(['10:50', '11:00', '11:10', '11:30']);
    const c = upsertKeyframe(b, 'u', kf('12:00', 60));
    expect(times(c, 'u')).toEqual(['10:50', '11:00', '11:10', '11:30', '12:00']);
    // a new unit gets its own track; the input is never mutated
    const d = upsertKeyframe(c, 'v', kf('11:05', 5));
    expect(times(d, 'v')).toEqual(['11:05']);
    expect(times(tracks, 'u')).toEqual(['11:00', '11:30']);
    expect(tracks.v).toBeUndefined();
  });

  it('upsert replaces within 0.5 min', () => {
    const tracks: Tracks = { u: [kf('11:00', 0), kf('11:30', 30)] };
    const a = upsertKeyframe(tracks, 'u', kf('11:30:20', 99));
    expect(a.u!.map((k) => k.pos[0])).toEqual([0, 99]);
    expect(a.u![1]!.t).toBe(T('11:30:20'));
    const b = upsertKeyframe(tracks, 'u', kf('10:59:30', 7));
    expect(b.u!.map((k) => k.pos[0])).toEqual([7, 30]);
    // just outside the window: inserted, not replaced
    const c = upsertKeyframe(tracks, 'u', kf('11:00:31', 1));
    expect(times(c, 'u')).toEqual(['11:00', '11:00:31', '11:30']);
  });
});

describe('deleteKeyframe', () => {
  it('delete removes only that kf', () => {
    const tracks: Tracks = { u: [kf('11:00', 0), kf('11:10', 10), kf('11:30', 30)], v: [kf('11:10', 5)] };
    const a = deleteKeyframe(tracks, 'u', T('11:10'));
    expect(times(a, 'u')).toEqual(['11:00', '11:30']);
    expect(times(a, 'v')).toEqual(['11:10']);
    expect(times(tracks, 'u')).toEqual(['11:00', '11:10', '11:30']);
    // no exact match: unchanged
    expect(deleteKeyframe(tracks, 'u', T('11:11'))).toBe(tracks);
    // the last keyframe drops the unit's key so the file stays clean
    expect('v' in deleteKeyframe(tracks, 'v', T('11:10'))).toBe(false);
  });
});

describe('round trip', () => {
  it('round-trip through JSON keeps the schema valid', () => {
    const d = data();
    d.tracks = upsertKeyframe(d.tracks, 'bde-1', kf('11:15', 150, { waypoints: [[120, 80]], note: 'n' }));
    d.tracks = deleteKeyframe(d.tracks, 'bde-1', T('11:00'));
    d.tracks = copyForward(d.tracks, 'bde-1', T('11:45'));
    const text = toJsonText(d.tracks);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text).toContain('\n  "bde-1": [\n');
    const back = BattleDataSchema.parse({ ...d, tracks: JSON.parse(text) });
    expect(back.tracks).toEqual(d.tracks);
    expect(validateBattle(back).filter((i) => i.level === 'error')).toEqual([]);
    expect(schemaIssues(back)).toEqual([]);
  });
});

describe('helpers', () => {
  it('copyForward copies the previous keyframe to t without its path or note', () => {
    const tracks: Tracks = { u: [kf('11:00', 0), kf('11:20', 20, { waypoints: [[1, 1]], note: 'x', state: 'engaged' })] };
    const a = copyForward(tracks, 'u', T('11:40'));
    expect(a.u![2]).toEqual({ ...kf('11:40', 20, { state: 'engaged' }) });
    // the previous keyframe is the last one strictly before t (outside the replace window)
    const b = copyForward(tracks, 'u', T('11:10'));
    expect(b.u![1]!.pos[0]).toBe(0);
    expect(copyForward(tracks, 'u', T('10:00'))).toBe(tracks);
    expect(copyForward(tracks, 'nobody', T('11:40'))).toBe(tracks);
  });

  it('keyframeIndexAt finds a keyframe within 0.5 min', () => {
    const kfs = [kf('11:00', 0), kf('11:30', 30)];
    expect(keyframeIndexAt(kfs, T('11:30:29'))).toBe(1);
    expect(keyframeIndexAt(kfs, T('11:15'))).toBe(-1);
    expect(keyframeIndexAt(undefined, T('11:15'))).toBe(-1);
  });

  it('isoAtMinutes formats battle-minutes as local ISO', () => {
    const meta = data().meta;
    expect(isoAtMinutes(meta, 0)).toBe(T('11:00'));
    expect(isoAtMinutes(meta, 75)).toBe(T('12:15'));
    expect(isoAtMinutes(meta, 75.5)).toBe(T('12:15:30'));
    expect(isoAtMinutes(meta, 24 * 60)).toBe('1815-06-19T11:00');
  });

  it('insertWaypoint adds the point where it lengthens the path least', () => {
    expect(insertWaypoint([0, 0], [], [100, 0], [50, 10])).toEqual([[50, 10]]);
    const wps: [number, number][] = [[30, 0], [70, 0]];
    expect(insertWaypoint([0, 0], wps, [100, 0], [50, 5])).toEqual([[30, 0], [50, 5], [70, 0]]);
    expect(insertWaypoint([0, 0], wps, [100, 0], [10, 5])).toEqual([[10, 5], [30, 0], [70, 0]]);
    expect(insertWaypoint([0, 0], wps, [100, 0], [90, -5])).toEqual([[30, 0], [70, 0], [90, -5]]);
  });

  it('issueTarget maps validation paths to units and keyframes', () => {
    expect(issueTarget('tracks.bde-1[2].meleeWith')).toEqual({ unit: 'bde-1', index: 2 });
    expect(issueTarget('tracks.bde-1[0]')).toEqual({ unit: 'bde-1', index: 0 });
    expect(issueTarget('tracks.bde-1')).toEqual({ unit: 'bde-1' });
    expect(issueTarget('oob.bde-1.men')).toEqual({ unit: 'bde-1' });
    expect(issueTarget('events[3].sourceRefs[0]')).toEqual({ event: 3 });
    expect(issueTarget('meta.sources')).toEqual({});
  });

  it('schemaIssues reports schema errors with a path', () => {
    const d = data();
    (d.tracks['bde-1']![0] as { sourceRefs: string[] }).sourceRefs = [];
    expect(schemaIssues(d)).toEqual([
      { level: 'error', path: 'tracks.bde-1[0].sourceRefs', message: expect.stringContaining('at least 1') },
    ]);
  });

  it('keyframeFromSnapshot rounds to clean JSON values and converts facing to degrees', () => {
    const snap = {
      id: 'u', pos: [10.26, 20.74], facing: -Math.PI / 2, formation: 'column', state: 'melee', stateSince: 0,
      men: 799.6, morale: 70.4, meleeWith: ['x'], note: 'carried', confidence: 'reconstructed', sourceRefs: ['s1'],
      moving: true, heading: 0,
    } as UnitSnapshot;
    expect(keyframeFromSnapshot(snap, T('11:40'))).toEqual({
      t: T('11:40'), pos: [10.3, 20.7], facing: 270, formation: 'column', state: 'melee', men: 800, morale: 70,
      meleeWith: ['x'], confidence: 'reconstructed', sourceRefs: ['s1'],
    });
    const calm = keyframeFromSnapshot({ ...snap, state: 'holding', meleeWith: [] }, T('11:40'));
    expect('meleeWith' in calm).toBe(false);
    expect(normDeg(-15)).toBe(345);
    expect(normDeg(375)).toBe(15);
  });

  it('defaultKeyframe places a new unit with its OOB strength and first source', () => {
    const d = data();
    const node = d.oob[0]!.children![0]!;
    expect(defaultKeyframe(node, d.meta, T('11:40'), [5.04, 6])).toEqual({
      t: T('11:40'), pos: [5, 6], facing: 0, formation: 'column', state: 'holding', men: 800, morale: 80,
      confidence: 'estimated', sourceRefs: ['s1'],
    });
    expect(defaultKeyframe({ ...node, arm: 'artillery', sourceRefs: [] }, d.meta, T('11:40'), [0, 0]))
      .toMatchObject({ formation: 'battery', sourceRefs: ['s1'] });
  });

  it('copyForward onto an existing keyframe keeps its waypoints and note', () => {
    const tracks: Tracks = {
      u: [kf('11:00', 0, { state: 'engaged' }), kf('11:20', 20, { waypoints: [[5, 5]], note: 'keep me', state: 'marching' })],
    };
    const a = copyForward(tracks, 'u', T('11:20'));
    expect(a.u).toHaveLength(2);
    expect(a.u![1]).toEqual(kf('11:20', 0, { state: 'engaged', waypoints: [[5, 5]], note: 'keep me' }));
    // the existing keyframe's exact time is kept too
    const b = copyForward({ u: [kf('11:00', 0), kf('11:20:20', 20, { note: 'n' })] }, 'u', T('11:20'));
    expect(b.u![1]!.t).toBe(T('11:20:20'));
    expect(b.u![1]!.note).toBe('n');
  });

  it('collectIssues skips validateBattle on schema-invalid data instead of throwing', () => {
    const d = data();
    (d.tracks['bde-1']![0] as { t: string }).t = 'not a time'; // validateBattle would throw parsing it
    let found: ReturnType<typeof collectIssues> = [];
    expect(() => (found = collectIssues(d))).not.toThrow();
    expect(found.map((i) => i.path)).toEqual(['tracks.bde-1[0].t']);
    // schema-valid data gets the semantic checks
    const e = data();
    e.tracks['bde-1']![0]!.sourceRefs = ['nope'];
    expect(collectIssues(e).map((i) => i.path)).toEqual(['tracks.bde-1[0].sourceRefs[0]']);
    // a crash in the semantic checks becomes an issue, never an exception
    expect(collectIssues(e, () => { throw new Error('boom'); })).toEqual([
      { level: 'error', path: '', message: 'validation failed: boom' },
    ]);
  });
});

describe('DirtyTracker (save keeps edits made during the request)', () => {
  it('clears only when nothing changed since the save began', () => {
    const d = new DirtyTracker();
    expect(d.dirty).toBe(false);
    d.mark();
    const t1 = d.beginSave();
    d.saved(t1);
    expect(d.dirty).toBe(false);
    d.mark();
    const t2 = d.beginSave();
    d.mark(); // edit while the POST is in flight
    d.saved(t2);
    expect(d.dirty).toBe(true);
    d.saved(d.beginSave());
    expect(d.dirty).toBe(false);
  });
});
