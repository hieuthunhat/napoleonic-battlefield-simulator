import { describe, it, expect } from 'vitest';
import { BattleDataSchema } from '../../src/data/schema';

function minimal() {
  const kf = (t: string, x: number) => ({
    t,
    pos: [x, 100],
    facing: 90,
    formation: 'line',
    state: 'holding',
    men: 800,
    morale: 80,
    confidence: 'documented',
    sourceRefs: ['s1'],
  });
  return {
    meta: {
      id: 'test',
      name: 'Test',
      date: '1815-06-18',
      belligerents: [
        { id: 'fr', name: 'French', colour: '#2244aa' },
        { id: 'al', name: 'Allied', colour: '#aa2222' },
      ],
      start: '1815-06-18T11:00:00',
      end: '1815-06-18T20:00:00',
      segments: [{ start: '1815-06-18T11:00:00', end: '1815-06-18T20:00:00' }],
      extent: { widthM: 8000, heightM: 6000, utmZone: 31, originLatLon: [50.7, 4.4] },
      outcome: 'Allied victory',
      sources: [{ id: 's1', citation: 'Some book' }],
    },
    oob: [
      {
        id: 'army-fr',
        name: 'Army',
        nation: 'France',
        side: 'fr',
        arm: 'infantry',
        uniform: 'french-line',
        men: 800,
        sourceRefs: ['s1'],
        children: [
          {
            id: 'bde-1',
            name: '1st Brigade',
            nation: 'France',
            side: 'fr',
            arm: 'infantry',
            uniform: 'french-line',
            men: 800,
            sourceRefs: ['s1'],
          },
        ],
      },
    ],
    tracks: { 'bde-1': [kf('0', 100), kf('30', 200)] },
    events: [{ t: '15', text: 'Advance', units: ['bde-1'], sourceRefs: ['s1'] }],
  };
}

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
