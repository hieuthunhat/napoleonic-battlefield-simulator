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
