import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateBattle } from '../../src/data/validate';
import { TrackSource } from '../../src/sim/track';
import { Geo } from '../../tools/data/lib/geo';
import { BATTLE_DIR, loadInputs } from '../../tools/data/leipzig/common';
import { checkGenerated, generate, meleePartnerIssues, speedIssues } from '../../tools/data/leipzig/generate';
import { battleProjection } from '../../tools/terrain/projection';

const inp = loadInputs();
const SLOW = 240_000;
// the overlap check samples every minute, and every quarter-minute for active cavalry
const SLOWER = 1_200_000;

describe('Leipzig projection', () => {
  it('matches the bake: a village projected by the generator lands on the baked place', () => {
    const fc = JSON.parse(readFileSync(join(BATTLE_DIR, 'features.geojson'), 'utf8')) as {
      features: { properties: { name?: string; kind?: string }; geometry: { type: string; coordinates: number[][][] } }[];
    };
    const proj = battleProjection(inp.meta.extent);
    const g = new Geo(inp.meta.extent, inp.places);
    let checked = 0;
    for (const name of ['Wachau', 'Liebertwolkwitz', 'Markkleeberg', 'Möckern', 'Lindenau']) {
      const f = fc.features.find((x) => x.properties.name === name && x.properties.kind === 'place' && x.geometry.type === 'Polygon');
      const place = inp.places.find((p) => p.name === name);
      if (!f || !place) continue;
      const pts = f.geometry.coordinates.flat().map(([lon, lat]) => proj.project([lon!, lat!]));
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(place.x, 6);
      expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(place.y, 6);
      expect(g.at(name)).toEqual([place.x, place.y]);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('Leipzig generator', () => {
  const one = generate(inp);

  it('is deterministic', () => {
    const two = generate(loadInputs());
    expect(JSON.stringify(two.tracks)).toBe(JSON.stringify(one.tracks));
    expect(JSON.stringify(two.events)).toBe(JSON.stringify(one.events));
  }, SLOW);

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

  it('has no overlap, obstacle or clearance issues (every minute, every 15 s for active cavalry)', () => {
    expect(checkGenerated(inp, one)).toEqual([]);
  }, SLOWER);

  it('moves no leaf faster than its arm can, from phase 2 on (xmarch bridge bursts aside)', () => {
    expect(speedIssues(one)).toEqual([]);
  });

  it('has every melee partner in melee with the unit and within 150 m, every 15 s from phase 2 on', () => {
    expect(meleePartnerIssues(inp, one)).toEqual([]);
  }, SLOW);

  it('cites only sources listed in battle.json, with honest confidence values', () => {
    const ids = new Set(inp.meta.sources.map((s) => s.id));
    for (const list of Object.values(one.tracks)) {
      for (const k of list) {
        expect(k.sourceRefs.length).toBeGreaterThan(0);
        for (const r of k.sourceRefs) expect(ids.has(r)).toBe(true);
        expect(['documented', 'reconstructed', 'estimated']).toContain(k.confidence);
      }
    }
    for (const e of one.events) for (const r of e.sourceRefs) expect(ids.has(r)).toBe(true);
  });

  it('names melee partners on both sides', () => {
    for (const [id, list] of Object.entries(one.tracks)) {
      for (const k of list) {
        if (k.state !== 'melee' || !k.meleeWith?.length) continue;
        for (const other of k.meleeWith) {
          const theirs = one.tracks[other]?.find((o) => o.t === k.t);
          expect(theirs?.meleeWith ?? [], `${other} at ${k.t}`).toContain(id);
        }
      }
    }
  });

  it('has the key events of the morning', () => {
    const at = (hhmm: string, word: string) => one.events.some((e) => e.t.endsWith(`T${hhmm}`) && e.text.includes(word));
    expect(at('09:15', 'Markkleeberg')).toBe(true);
    expect(at('09:30', 'Wachau')).toBe(true);
    expect(at('10:30', 'Möckern')).toBe(true);
    expect(at('10:40', 'Kolmberg')).toBe(true);
    expect(at('10:50', 'Liebertwolkwitz')).toBe(true);
    expect(at('11:00', 'Wachau is finally recaptured')).toBe(true);
    expect(at('11:10', 'Klein Zschocher')).toBe(true);
  });

  it('shows the village fights as melees at their documented times', () => {
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const m = (hhmm: string) => one.w.b.minutes(hhmm);
    const inMelee = (t: string, id: string) => src.at(m(t)).get(id)?.state === 'melee';
    expect(inMelee('09:20', 'pr-ii-12bde-2sil')).toBe(true); // Markkleeberg
    expect(inMelee('09:35', 'pr-ii-9bde-1wpr')).toBe(true); // Wachau
    expect(inMelee('10:55', 'fr-v-16div-mandeville-1-152')).toBe(true); // Liebertwolkwitz
    expect(inMelee('11:15', 'au-iii-phhomburg-csollich-kottulinsky')).toBe(true); // Klein Zschocher
  });
  it('has the lull of 17 October: the council of war, Reynier at Paunsdorf, Sacken before Gohlis', () => {
    const on = (iso: string, word: string) => one.events.some((e) => e.t === iso && e.text.includes(word));
    expect(on('1813-10-17T14:00', 'council of war')).toBe(true);
    expect(on('1813-10-17T13:00', 'Parthe')).toBe(true);
    expect(on('1813-10-17T15:00', 'Paunsdorf')).toBe(true);
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const at13 = src.at(one.w.b.minutes('1813-10-17T13:00'));
    const at17 = src.at(one.w.b.minutes('1813-10-17T17:00'));
    expect(at13.get('ru-sacken-10div-sass-crimea')).toBeDefined();
    // the Saxon division stands at Paunsdorf, Durutte and the Saxons fronting the Allies to the north-east and east
    // (not back towards Schönefeld and the French lines)
    const saxons = [...at17.values()].filter((u) => u.id.startsWith('fr-vii-24div-'));
    const cx = saxons.reduce((a, u) => a + u.pos[0], 0) / saxons.length;
    const cy = saxons.reduce((a, u) => a + u.pos[1], 0) / saxons.length;
    expect(Math.hypot(cx - 10839, cy - 5733)).toBeLessThan(700);
    for (const id of ['fr-vii-24div-brause-lecoq', 'fr-vii-32div-devaux']) {
      const f = (at17.get(id)!.facing * 180) / Math.PI; // the snapshot's facing is in radians
      expect(f >= 15 && f <= 95).toBe(true);
    }
    // Quinette's dragoons with Bertrand at Lindenau, on open ground west of the village (not in the Auwald)
    const q = at17.get('fr-iv-quinette-21dr')!;
    expect(q.pos[0]).toBeLessThan(2600);
    expect(Math.hypot(q.pos[0] - 2855, q.pos[1] - 6540)).toBeLessThan(900);
    // no keyframe of the 17th is in melee: the sources record no contact that afternoon
    for (const list of Object.values(one.tracks)) for (const k of list) if (k.t.startsWith('1813-10-17')) expect(k.state).not.toBe('melee');
  });
});
