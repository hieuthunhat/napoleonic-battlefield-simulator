import { describe, it, expect } from 'vitest';
import { validateBattle, flattenOob } from '../../src/data/validate';
import type { BattleData } from '../../src/data/schema';
import { minimal } from './fixture';

const T = (hm: string) => `1815-06-18T${hm}`;
const base = () => minimal() as unknown as BattleData;
const msgs = (d: BattleData, level: 'error' | 'warn') =>
  validateBattle(d).filter((i) => i.level === level);

function withTwoUnits(): BattleData {
  const d = base();
  d.oob[0].children!.push({ ...d.oob[0].children![0], id: 'bde-2', name: '2nd' });
  const proto = d.tracks['bde-1'][0];
  const mk = (t: string, state: any, meleeWith?: string[]) => ({
    ...proto, t: T(t), state, ...(meleeWith ? { meleeWith } : {}),
  });
  d.tracks['bde-1'] = [mk('11:00', 'melee', ['bde-2']), mk('11:20', 'holding')];
  d.tracks['bde-2'] = [mk('11:02', 'melee', ['bde-1']), mk('11:20', 'holding')];
  return d;
}

describe('validateBattle', () => {
  it('ok: minimal battle -> []', () => {
    expect(validateBattle(base())).toEqual([]);
  });

  it('error: keyframe t outside every segment', () => {
    const d = base();
    d.tracks['bde-1'][1].t = T('23:00');
    expect(msgs(d, 'error').some((i) => i.path === 'tracks.bde-1[1].t')).toBe(true);
  });

  it('error: tracks key not in OOB', () => {
    const d = base();
    d.tracks['ghost'] = d.tracks['bde-1'];
    expect(msgs(d, 'error').some((i) => i.path === 'tracks.ghost')).toBe(true);
  });

  it('error: meleeWith id not in OOB', () => {
    const d = base();
    Object.assign(d.tracks['bde-1'][0], { state: 'melee', meleeWith: ['nobody'] });
    expect(msgs(d, 'error').some((i) => i.path === 'tracks.bde-1[0].meleeWith' && /OOB/.test(i.message))).toBe(true);
  });

  it('error: meleeWith unit not in melee at that t (must be reciprocal within ±5 min)', () => {
    const d = withTwoUnits();
    expect(msgs(d, 'error')).toEqual([]);
    d.tracks['bde-2'][0].t = T('11:10');
    expect(msgs(d, 'error').some((i) => i.path === 'tracks.bde-1[0].meleeWith')).toBe(true);
  });

  it('error: sourceRef not in meta.sources', () => {
    const d = base();
    d.tracks['bde-1'][0].sourceRefs = ['nope'];
    expect(msgs(d, 'error').some((i) => i.path.startsWith('tracks.bde-1[0].sourceRefs'))).toBe(true);
  });

  it('error: event unit id not in OOB', () => {
    const d = base();
    d.events[0].units = ['bde-1', 'ghost'];
    const e = msgs(d, 'error');
    expect(e.map((i) => i.path)).toEqual(['events[0].units[1]']);
    expect(e[0].message).toMatch(/ghost/);
  });

  it('error: event t outside the battle span', () => {
    const d = base();
    d.events.push({ ...d.events[0], t: T('23:30') }, { ...d.events[0], t: '1815-06-17T23:00' });
    expect(msgs(d, 'error').map((i) => i.path)).toEqual(['events[1].t', 'events[2].t']);
    d.events = [{ ...d.events[0], t: d.meta.start }, { ...d.events[0], t: d.meta.end }];
    expect(msgs(d, 'error')).toEqual([]);
  });

  it('error: keyframes not sorted by t', () => {
    const d = base();
    d.tracks['bde-1'].reverse();
    expect(msgs(d, 'error').some((i) => i.path === 'tracks.bde-1' && /sorted/.test(i.message))).toBe(true);
  });

  it('warn: keyframe men > OOB men', () => {
    const d = base();
    d.tracks['bde-1'][0].men = 900;
    expect(msgs(d, 'warn').some((i) => i.path === 'tracks.bde-1[0].men')).toBe(true);
  });

  it('warn: gap > 30 battle-minutes between keyframes of a brigade-level unit', () => {
    const d = base();
    d.tracks['bde-1'][1].t = T('11:31');
    expect(msgs(d, 'warn').some((i) => /gap/.test(i.message))).toBe(true);
  });

  it("warn: children's men sum > parent men by > 10%", () => {
    const d = base();
    d.oob[0].men = 700;
    expect(msgs(d, 'warn').some((i) => i.path === 'oob.army-fr.men')).toBe(true);
  });
});

describe('flattenOob', () => {
  it('maps ids to node, parent and depth', () => {
    const m = flattenOob(base().oob);
    expect(m.get('army-fr')).toMatchObject({ parentId: null, depth: 0 });
    expect(m.get('bde-1')).toMatchObject({ parentId: 'army-fr', depth: 1 });
  });
});

describe('duplicate OOB ids', () => {
  it('error: duplicate id', () => {
    const d = base();
    d.oob[0].children!.push({ ...d.oob[0].children![0] });
    expect(msgs(d, 'error').some((i) => /duplicate/.test(i.message))).toBe(true);
  });
});

describe('uniform keys', () => {
  it('error: unknown uniform key, naming the node id', () => {
    const d = base();
    d.oob[0].children![0].uniform = 'ru-gaurd';
    const e = msgs(d, 'error').filter((i) => /uniform/.test(i.message));
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe('oob.bde-1.uniform');
    expect(e[0].message).toMatch(/bde-1/);
    expect(e[0].message).toMatch(/ru-gaurd/);
  });
});

describe('off-map positions', () => {
  it('warn (not error): keyframe pos outside the extent', () => {
    const d = base();
    d.tracks['bde-1'][0].pos = [-500, 100];
    expect(msgs(d, 'error')).toEqual([]);
    const w = msgs(d, 'warn').filter((i) => i.path === 'tracks.bde-1[0].pos');
    expect(w).toHaveLength(1);
    expect(w[0].message).toMatch(/outside the map/);
  });

  it('positions on the edge are fine', () => {
    const d = base();
    d.tracks['bde-1'][0].pos = [0, 0];
    d.tracks['bde-1'][1].pos = [d.meta.extent.widthM, d.meta.extent.heightM];
    expect(validateBattle(d)).toEqual([]);
  });
});

describe('validateBattle: hq', () => {
  const cmd = (over: Record<string, unknown> = {}) => ({
    id: 'nap', name: 'Napoleon', art: 'napoleon', side: 'fr', rank: 'army', commands: 'army-fr',
    keyframes: [
      { t: T('11:00'), pos: [100, 100], confidence: 'documented', sourceRefs: ['s1'] },
      { t: T('12:00'), pos: [200, 100], confidence: 'documented', sourceRefs: ['s1'] },
    ],
    ...over,
  });
  const withHq = (...c: any[]) => {
    const d = base();
    d.hq = c;
    return d;
  };
  const errPaths = (d: BattleData) => msgs(d, 'error').map((i) => i.path);

  it('ok: valid commander -> no issues', () => {
    expect(validateBattle(withHq(cmd()))).toEqual([]);
  });
  it('error: unknown art', () => {
    expect(errPaths(withHq(cmd({ art: 'nobody' })))).toContain('hq[0].art');
  });
  it('error: unknown side', () => {
    expect(errPaths(withHq(cmd({ side: 'xx' })))).toContain('hq[0].side');
  });
  it('error: unknown commands id', () => {
    expect(errPaths(withHq(cmd({ commands: 'ghost' })))).toContain('hq[0].commands');
  });
  it('error: fromCorps without commands', () => {
    expect(errPaths(withHq(cmd({ fromCorps: true, commands: undefined })))).toContain('hq[0].fromCorps');
  });
  it('error: keyframe times not strictly increasing', () => {
    const c = cmd();
    c.keyframes[1].t = c.keyframes[0].t;
    expect(errPaths(withHq(c))).toContain('hq[0].keyframes[1].t');
  });
  it('error: sourceRef not in meta.sources', () => {
    const c = cmd();
    c.keyframes[0].sourceRefs = ['nope'];
    expect(errPaths(withHq(c))).toContain('hq[0].keyframes[0].sourceRefs[0]');
  });
  it('error: pos outside the extent', () => {
    const c = cmd();
    c.keyframes[1].pos = [99999, 100];
    expect(errPaths(withHq(c))).toContain('hq[0].keyframes[1].pos');
  });
  it('error: duplicate commander ids', () => {
    expect(errPaths(withHq(cmd(), cmd()))).toContain('hq[1].id');
  });
});
