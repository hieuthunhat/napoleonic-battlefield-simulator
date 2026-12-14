import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flattenOob, validateBattle } from '../../src/data/validate';
import { TrackSource } from '../../src/sim/track';
import { BATTLE_DIR, borodinoGeo, loadInputs } from '../../tools/data/borodino/common';
import { checkGenerated, checkWoods, generate } from '../../tools/data/borodino/generate';
import { battleProjection } from '../../tools/terrain/projection';

const inp = loadInputs();

describe('Borodino projection', () => {
  it('matches the bake: village polygons projected by the generator land on the baked places', () => {
    const fc = JSON.parse(readFileSync(join(BATTLE_DIR, 'features.geojson'), 'utf8')) as {
      features: { properties: { name?: string }; geometry: { type: string; coordinates: number[][][] } }[];
    };
    const proj = battleProjection(inp.meta.extent);
    let checked = 0;
    for (const name of ['Borodino', 'Gorki', 'Semyonovskoye']) {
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
    expect(checked).toBeGreaterThan(0);
  });

  it('puts the earthworks where the battlefield has them', () => {
    const g = borodinoGeo(inp);
    const [rx, ry] = g.at('raevsky');
    const [fx, fy] = g.at('fleche-n');
    // the Raevsky redoubt is about 1.5 km north of the flèches, the flèches west of Semyonovskoye
    expect(fy - ry).toBeGreaterThan(1200);
    expect(fy - ry).toBeLessThan(1800);
    expect(Math.abs(fx - rx)).toBeLessThan(300);
    const sem = inp.places.find((p) => p.name === 'Semyonovskoye')!;
    expect(fx).toBeLessThan(sem.x);
  });
});

describe('Borodino generator', () => {
  const one = generate(inp);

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

  it('keeps formed troops out of the woods except where a phase allows it', () => {
    expect(checkWoods(inp, one)).toEqual([]);
  });

  it('puts every leaf on the map from the start', () => {
    const tracked = new Set(Object.keys(one.tracks));
    const flat = flattenOob(inp.oob);
    const missing = [...flat.values()]
      .filter((e) => !e.node.children?.length)
      .filter((e) => {
        for (let id: string | null | undefined = e.node.id; id; id = flat.get(id)?.parentId) if (tracked.has(id)) return false;
        return true;
      })
      .map((e) => e.node.id);
    expect(missing).toEqual([]);
  });

  it('has the key events of 05:30-08:00 with melee on both sides', () => {
    const text = one.events.map((e) => e.text).join('\n');
    for (const s of ['great batteries', 'Borodino', 'Plauzonne', 'bridge', 'Compans', 'Neverovsky', 'Poniatowski', 'Utitsa', 'Morand']) {
      expect(text).toContain(s);
    }
    const melee = (id: string) => one.tracks[id]!.some((k) => k.state === 'melee' && (k.meleeWith?.length ?? 0) > 0);
    // the bridge at Borodino, the counter-attack on the Gorki bank, both flèche assaults, Neverovsky's counter-attack
    for (const id of ['fr-106e-2', 'ru-lg-jager-2', 'fr-106e-1', 'ru-iv-11div-3bde', 'fr-57e-1', 'ru-cg-12-1', 'fr-iii-10div-3bde', 'ru-cg-7-1', 'ru-odessa-1', 'ru-vilna-1']) {
      expect(melee(id), id).toBe(true);
    }
  });

  it('has the key events of 11:00-14:00: Semyonovskoye, the Guard squares, the raid and Utitsa', () => {
    const text = one.events.map((e) => e.text).join('\n');
    for (const s of ['Friant', 'Semyonovskoye is lost', 'squares', 'Uvarov', 'Platov', 'Broussier', 'Tuchkov', 'Borozdin']) {
      expect(text).toContain(s);
    }
    const meleeWith = (id: string, other: string) => one.tracks[id]!.some((k) => k.state === 'melee' && (k.meleeWith ?? []).includes(other));
    // documented contact only, named on both sides
    const pairs: [string, string][] = [
      ['fr-33e-2', 'ru-viii-2grdiv-1bde'],
      ['fr-48e-2', 'ru-viii-2grdiv-2bde'],
      ['fr-48e-1', 'ru-viii-2grdiv-3bde'],
      ['fr-v-16div-1bde', 'ru-iii-1grdiv-2bde'],
      ['ru-v-1cuir-2bde', 'fr-saxon-gdc'],
      ['ru-v-1cuir-2bde', 'fr-saxon-zastrow'],
    ];
    for (const [a, b] of pairs) {
      expect(meleeWith(a, b), `${a} -> ${b}`).toBe(true);
      expect(meleeWith(b, a), `${b} -> ${a}`).toBe(true);
    }
    // the cavalry charges on the squares never close: no melee for the squares or the Russian horse at the Voina
    for (const id of ['ru-lg-izmailovsky-1', 'ru-lg-izmailovsky-2', 'ru-1cav-2bde', 'ru-1cav-3bde', 'fr-84e-1', 'fr-iv-itg-inf']) {
      expect(one.tracks[id]!.some((k) => k.state === 'melee'), id).toBe(false);
    }
  });
  it('has the key events of 16:00-19:00: the Gorki line, the Guard kept back, the cannonade and the Utitsa kurgan', () => {
    const text = one.events.map((e) => e.text).join('\n');
    for (const s of ['Gorki', 'Guard', 'artillery duel', 'Utitsa kurgan', 'Baggovut', 'Dusk']) expect(text).toContain(s);
    const late = one.events.filter((e) => e.t >= '1812-09-07T16:00');
    // every unit named in a late event has a keyframe at the event's time
    for (const e of late) for (const u of e.units) expect(one.tracks[u]!.some((k) => k.t === e.t), `${u} @${e.t}`).toBe(true);
    // the Guard infantry stays where it stood: no move after 16:00
    for (const id of ['fr-guard-3div-1bde', 'fr-guard-3div-2bde', 'fr-guard-2div-1bde', 'fr-guard-berthezene']) {
      const ks = one.tracks[id]!.filter((k) => k.t >= '1812-09-07T16:00');
      expect(new Set(ks.map((k) => k.pos.join(','))).size, id).toBe(1);
    }
    // no melee after 16:00: the Utitsa kurgan changes hands without recorded contact
    for (const [id, ks] of Object.entries(one.tracks)) {
      expect(ks.some((k) => k.t > '1812-09-07T16:00' && k.state === 'melee'), id).toBe(false);
    }
    // the battalions drawn at Utitsa end on the kurgan (Poles) and on the new line north-east of it (Russians)
    const at = (id: string) => one.tracks[id]![one.tracks[id]!.length - 1]!.pos;
    const kurgan = borodinoGeo(inp).at('utitsa-kurgan');
    for (const id of ['fr-pl2-1', 'fr-pl8-1']) expect(Math.hypot(at(id)[0] - kurgan[0], at(id)[1] - kurgan[1]), id).toBeLessThan(200);
    for (const id of ['ru-pavlovsk-1', 'ru-yekaterinoslav-3']) expect(kurgan[1] - at(id)[1], id).toBeGreaterThan(200);
  });

  it('brings the losses to the sourced totals at 19:00', () => {
    // men on the field per side as the forces bar counts them: the sum over the leaves (inherited children carry
    // their share), at 05:30 and at 19:00
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const s0 = src.at(0);
    const s1 = src.at(one.w.b.minutes('19:00'));
    const lost: Record<string, number> = {};
    for (const [id, e] of flattenOob(inp.oob)) {
      if (e.node.children?.length) continue;
      lost[e.node.side] = (lost[e.node.side] ?? 0) + (s0.get(id)?.men ?? 0) - (s1.get(id)?.men ?? 0);
    }
    // French about 30,000 (Denniée's return 28,086; others to 35,000), Russians about 45,000 (Mikaberidze 2007)
    expect(lost.fr!).toBeGreaterThanOrEqual(29000);
    expect(lost.fr!).toBeLessThanOrEqual(31000);
    expect(lost.ru!).toBeGreaterThanOrEqual(44000);
    expect(lost.ru!).toBeLessThanOrEqual(46000);
    // men never rise along a track
    for (const [id, l] of Object.entries(one.tracks)) for (let i = 1; i < l.length; i++) expect(l[i]!.men, `${id} ${l[i]!.t}`).toBeLessThanOrEqual(l[i - 1]!.men);
  });
});
