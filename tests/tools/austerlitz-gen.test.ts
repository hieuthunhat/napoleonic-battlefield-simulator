import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateBattle } from '../../src/data/validate';
import { TrackSource } from '../../src/sim/track';
import { BATTLE_DIR, loadInputs, subPath } from '../../tools/data/austerlitz/common';
import { checkGenerated, generate, PHASES } from '../../tools/data/austerlitz/generate';
import { battleProjection } from '../../tools/terrain/projection';

const inp = loadInputs();

describe('Austerlitz landmarks', () => {
  it('places from the bake match features.geojson through the shared projection', () => {
    const fc = JSON.parse(readFileSync(join(BATTLE_DIR, 'features.geojson'), 'utf8')) as {
      features: { properties: { name?: string }; geometry: { type: string; coordinates: number[][][] } }[];
    };
    const proj = battleProjection(inp.meta.extent);
    let checked = 0;
    for (const name of ['Telnitz', 'Sokolnitz castle', 'Santon', 'Pratzen']) {
      const f = fc.features.find((x) => x.properties.name === name && x.geometry.type === 'Polygon');
      const place = inp.places.find((p) => p.name === name);
      if (!f || !place) continue;
      const pts = f.geometry.coordinates.flat().map(([lon, lat]) => proj.project([lon!, lat!]));
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(place.x, 6);
      expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(place.y, 6);
      checked++;
    }
    expect(checked).toBe(4);
  });

  it('subPath cuts a polyline by arc length, extending the first segment backwards', () => {
    const p: [number, number][] = [[0, 0], [100, 0], [100, 100]];
    expect(subPath(p, 50, 150)).toEqual([[50, 0], [100, 0], [100, 50]]);
    expect(subPath(p, -40, 20)).toEqual([[-40, 0], [0, 0], [20, 0]]);
  });
});

describe('Austerlitz generator', () => {
  const one = generate(inp);
  const end = one.w.b.minutes(PHASES[PHASES.length - 1]!.end);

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

  it('puts every leaf on the map and keeps melee to documented contact', () => {
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const seen = new Set<string>();
    for (let m = 0; m <= end; m += 30) for (const id of src.at(m).keys()) seen.add(id);
    const leaves = [...one.w.b.nodes].filter(([, e]) => !e.node.children?.length).map(([id]) => id);
    expect(leaves.filter((id) => !seen.has(id))).toEqual([]);
    // phase 1 has no documented hand-to-hand fighting: Telnitz changes hands by fire and manoeuvre
    const melee = Object.values(one.tracks).flat().filter((k) => k.state === 'melee');
    expect(melee).toEqual([]);
  });

  it('has the key events of 07:00-09:00', () => {
    const has = (t: string, units: string[], words: RegExp) =>
      one.events.some((e) => e.t === `1805-12-02T${t}` && units.every((u) => e.units.includes(u)) && words.test(e.text));
    expect(has('07:00', ['ru-col1', 'ru-col2', 'ru-col3', 'au-kienmayer'], /Pratzen/)).toBe(true);
    expect(has('07:05', ['ru-col5', 'ru-col2'], /Liechtenstein/)).toBe(true);
    expect(has('07:10', ['au-kien-szekler1'], /knoll/)).toBe(true);
    expect(has('08:00', ['fr-iv-sthilaire', 'fr-iv-vandamme'], /Goldbach/)).toBe(true);
    expect(has('08:30', ['ru-col1-7jag', 'au-kien-szekler1', 'fr-iv-3lig-1'], /carry Telnitz/)).toBe(true);
    expect(has('08:45', ['fr-iii-friant'], /Friant/)).toBe(true);
    expect(has('08:50', ['fr-iii-friant-3bde'], /retakes Telnitz/)).toBe(true);
    for (const e of one.events) {
      expect(e.sourceRefs.length).toBeGreaterThan(0);
      for (const r of e.sourceRefs) expect(inp.meta.sources.some((s) => s.id === r)).toBe(true);
    }
  });

  it('holds Telnitz as the story says: French at 07:00, Allied at 08:45, French again at 09:00', () => {
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const sq = [2230, 12170];
    const near = (m: number, id: string) => {
      const s = src.at(m).get(id);
      return !!s && Math.hypot(s.pos[0] - sq[0]!, s.pos[1] - sq[1]!) < 60;
    };
    expect(near(0, 'fr-iv-3lig-1')).toBe(true);
    expect(near(105, 'ru-col1-7jag')).toBe(true);
    expect(near(105, 'fr-iv-3lig-1')).toBe(false);
    expect(near(115, 'fr-iii-friant-3bde')).toBe(true);
  });
});
