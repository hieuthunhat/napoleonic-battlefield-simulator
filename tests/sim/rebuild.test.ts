import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BattleDataSchema, type BattleData } from '../../src/data/schema';
import { upsertKeyframe } from '../../src/editor/io';
import { Casualties } from '../../src/sim/casualties';
import { TrackSource } from '../../src/sim/track';

const load = (id: string): BattleData => {
  const j = (f: string) => JSON.parse(readFileSync(resolve(`public/battles/${id}/${f}.json`), 'utf8'));
  return BattleDataSchema.parse({ meta: j('battle'), oob: j('oob'), tracks: j('tracks'), events: j('events') });
};
const waterloo = load('waterloo');
const TIMES = [0, 95.5, 210, 330, 420.25, 525, 600];

describe('TrackSource.unitAt (Task 18)', () => {
  it('equals at(m).get(id) for every unit, tracked or inherited', () => {
    const tr = new TrackSource(waterloo);
    const ids = new Set(TIMES.flatMap((m) => [...tr.at(m).keys()])); // every unit present at any sampled time
    for (const m of TIMES) {
      const all = tr.at(m);
      for (const id of ids) expect(tr.unitAt(id, m)).toEqual(all.get(id));
    }
    expect(tr.unitAt('no-such-unit', 300)).toBeUndefined();
  });
});

describe('rebuilds after an editor change reuse unchanged units (Task 18)', () => {
  /** A unit that is a melee opponent at some point, so enemy-dependent body positions are exercised. */
  const meleeUnits = new Set(Object.values(waterloo.tracks).flatMap((kfs) => kfs.flatMap((k) => k.meleeWith ?? [])));
  const edited = [...meleeUnits].find((id) => waterloo.tracks[id]?.length) ?? Object.keys(waterloo.tracks)[0]!;

  it('a rebuilt TrackSource reuses unchanged tracks and still reflects the edit', () => {
    const kfs = waterloo.tracks[edited]!;
    const moved = { ...kfs[1]!, pos: [kfs[1]!.pos[0] + 100, kfs[1]!.pos[1]] as [number, number] };
    const d2 = { ...waterloo, tracks: upsertKeyframe(waterloo.tracks, edited, moved) };
    const fresh = new TrackSource(JSON.parse(JSON.stringify(d2)) as BattleData); // no shared arrays: no reuse
    const rebuilt = (new TrackSource(waterloo), new TrackSource(d2));
    for (const m of TIMES) expect(rebuilt.at(m)).toEqual(fresh.at(m));
    expect(rebuilt.sourceKeyframes(edited)).toBe(d2.tracks[edited]);
  });

  it('Casualties built with `prev` match a fresh build, body positions included', () => {
    const tr1 = new TrackSource(waterloo);
    const c1 = new Casualties(waterloo, tr1);
    for (const m of TIMES) c1.bodiesAt(m); // fill the position caches
    const kfs = waterloo.tracks[edited]!;
    const moved = kfs.map((k) => ({ ...k, pos: [k.pos[0] + 40, k.pos[1] - 25] as [number, number] }));
    const d2: BattleData = { ...waterloo, tracks: { ...waterloo.tracks, [edited]: moved } };
    const tr2 = new TrackSource(d2);
    const reused = new Casualties(d2, tr2, c1);
    const fresh = new Casualties(d2, tr2);
    for (const m of TIMES) expect(reused.bodiesAt(m)).toEqual(fresh.bodiesAt(m));
  });
});
