import { describe, it, expect } from 'vitest';
import { BattleDataSchema } from '../../src/data/schema';
import { minimal } from './fixture';

describe('BattleDataSchema', () => {
  it('accepts a minimal valid battle', () => {
    expect(BattleDataSchema.safeParse(minimal()).success).toBe(true);
  });

  it('rejects keyframe without sourceRefs', () => {
    const d = minimal();
    d.tracks['bde-1'][0].sourceRefs = [];
    expect(BattleDataSchema.safeParse(d).success).toBe(false);
    delete (d.tracks['bde-1'][0] as any).sourceRefs;
    expect(BattleDataSchema.safeParse(d).success).toBe(false);
  });

  it('rejects meleeWith on a non-melee state', () => {
    const d = minimal();
    (d.tracks['bde-1'][0] as any).meleeWith = ['other'];
    expect(BattleDataSchema.safeParse(d).success).toBe(false);
    (d.tracks['bde-1'][0] as any).state = 'melee';
    expect(BattleDataSchema.safeParse(d).success).toBe(true);
  });

  it('rejects morale 120', () => {
    const d = minimal();
    d.tracks['bde-1'][0].morale = 120;
    expect(BattleDataSchema.safeParse(d).success).toBe(false);
  });

  it("rejects unknown formation 'wedge'", () => {
    const d = minimal();
    d.tracks['bde-1'][0].formation = 'wedge';
    expect(BattleDataSchema.safeParse(d).success).toBe(false);
  });
});

describe('ISO time validation', () => {
  it('rejects a malformed keyframe t with its path', () => {
    const d = minimal();
    d.tracks['bde-1'][0].t = '11:0';
    const r = BattleDataSchema.safeParse(d);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path.join('.') === 'tracks.bde-1.0.t')).toBe(true);
  });

  it('rejects a malformed meta.start and event t', () => {
    const d = minimal();
    d.meta.start = 'yesterday';
    d.events[0].t = '1815-13-45T99:00';
    const paths = (BattleDataSchema.safeParse(d) as any).error.issues.map((i: any) => i.path.join('.'));
    expect(paths).toContain('meta.start');
    expect(paths).toContain('events.0.t');
  });
});

describe('hq schema', () => {
  it('defaults hq to [] when absent', () => {
    expect(BattleDataSchema.parse(minimal()).hq).toEqual([]);
  });
  it('rejects a commander with no keyframes or bad rank', () => {
    const d: any = minimal();
    d.hq = [{ id: 'a', name: 'A', art: 'napoleon', side: 'fr', rank: 'corps', keyframes: [] }];
    const paths = (BattleDataSchema.safeParse(d) as any).error.issues.map((i: any) => i.path.join('.'));
    expect(paths).toContain('hq.0.rank');
    expect(paths).toContain('hq.0.keyframes');
  });
});
