import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BattleDataSchema, type BattleData, type OobNode } from '../../src/data/schema';
import { stressBattle, stressTarget } from '../../src/data/stress';
import { flattenOob, validateBattle } from '../../src/data/validate';

const load = (id: string): BattleData => {
  const j = (f: string) => JSON.parse(readFileSync(resolve(`public/battles/${id}/${f}.json`), 'utf8'));
  return BattleDataSchema.parse({ meta: j('battle'), oob: j('oob'), tracks: j('tracks'), events: j('events') });
};
const figures = (oob: OobNode[]): number => {
  let n = 0;
  for (const [, e] of flattenOob(oob)) if (!e.node.children?.length) n += Math.round(e.node.men / 25);
  return n;
};

describe('stress (?battle=test&stress=N, Task 18)', () => {
  it('only the fixture battle reads the flag', () => {
    expect(stressTarget('test', '?battle=test&stress=20000')).toBe(20000);
    expect(stressTarget('waterloo', '?battle=waterloo&stress=20000')).toBe(0);
    expect(stressTarget('test', '?battle=test')).toBe(0);
    expect(stressTarget('test', '?stress=abc')).toBe(0);
    const w = load('waterloo');
    expect(stressBattle(w, 20000)).toBe(w);
  });

  it('clones the fixture up to about N figures with unique ids, remapped melee and valid data', () => {
    const base = load('test');
    const d = stressBattle(base, 20000);
    const n = figures(d.oob);
    expect(n).toBeGreaterThanOrEqual(20000);
    expect(n).toBeLessThan(20000 + figures(base.oob));
    const flat = flattenOob(d.oob);
    for (const [id, kfs] of Object.entries(d.tracks)) {
      expect(flat.has(id)).toBe(true);
      const k = id.includes('~') ? id.slice(id.indexOf('~')) : '';
      for (const kf of kfs) for (const e of kf.meleeWith ?? []) expect(e.endsWith(k) && flat.has(e)).toBe(true);
    }
    expect(() => BattleDataSchema.parse(d)).not.toThrow();
    expect(validateBattle(d).filter((i) => i.level === 'error')).toEqual([]); // incl. duplicate OOB ids
    expect(base.oob[0]!.children!.length).toBe(load('test').oob[0]!.children!.length); // input untouched
  });
});
