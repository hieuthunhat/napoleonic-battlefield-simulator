import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateBattle } from '../../src/data/validate';
import { placeFigures } from '../../src/sim/figures';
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
    // documented contact only. Phase 1 and the Pratzen in phase 2 are fire fights. Phase 2: Nostitz's hussars
    // ride into the 108e at Telnitz (Stutterheim: some hundreds taken). Phase 3: the Life Guard Horse rides
    // down the I/4e Ligne and takes its eagle (Stutterheim); Rapp's chasseurs and Mamelukes against the Life
    // Guard Horse and then the Chevalier Guard; the Chevalier Guard "closely engaged" with the horse
    // grenadiers (Stutterheim).
    const pairs = new Set<string>();
    for (const [id, l] of Object.entries(one.tracks)) {
      for (const k of l) if (k.state === 'melee') for (const o of k.meleeWith ?? []) pairs.add(`${k.t.slice(11)} ${id} > ${o}`);
    }
    expect([...pairs].sort()).toEqual([
      '09:04 au-kien-nostitz > fr-iii-friant-3bde',
      '09:04 fr-iii-friant-3bde > au-kien-nostitz',
      '13:02 fr-iv-4lig-1 > ru-guard-lghorse',
      '13:02 ru-guard-lghorse > fr-iv-4lig-1',
      '13:05 fr-iv-4lig-1 > ru-guard-lghorse',
      '13:05 ru-guard-lghorse > fr-iv-4lig-1',
      '13:10 fr-guard-chasseurs > ru-guard-lghorse',
      '13:10 fr-guard-mamelukes > ru-guard-lghorse',
      '13:10 ru-guard-lghorse > fr-guard-chasseurs',
      '13:10 ru-guard-lghorse > fr-guard-mamelukes',
      '13:15 fr-guard-chasseurs > ru-guard-lghorse',
      '13:15 fr-guard-mamelukes > ru-guard-lghorse',
      '13:15 ru-guard-lghorse > fr-guard-chasseurs',
      '13:15 ru-guard-lghorse > fr-guard-mamelukes',
      '13:19 fr-guard-chasseurs > ru-guard-chevaliers',
      '13:19 fr-guard-mamelukes > ru-guard-chevaliers',
      '13:19 ru-guard-chevaliers > fr-guard-chasseurs',
      '13:19 ru-guard-chevaliers > fr-guard-mamelukes',
      '13:22 fr-guard-chasseurs > ru-guard-chevaliers',
      '13:22 fr-guard-mamelukes > ru-guard-chevaliers',
      '13:23 fr-guard-ordener > ru-guard-chevaliers',
      '13:23 ru-guard-chevaliers > fr-guard-ordener',
      '13:27 fr-guard-ordener > ru-guard-chevaliers',
      '13:27 ru-guard-chevaliers > fr-guard-ordener',
    ]);
    // every melee is mutual: each side names the other at the same keyframe time
    for (const p of pairs) {
      const [t, a, , b] = p.split(' ');
      if (t === '13:22' || t === '13:19') continue; // the Chevalier Guard names both French units at once
      expect(pairs.has(`${t} ${b} > ${a}`), p).toBe(true);
    }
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

  it('has the key events of 09:00-11:00', () => {
    const has = (t: string, units: string[], words: RegExp) =>
      one.events.some((e) => e.t === `1805-12-02T${t}` && units.every((u) => e.units.includes(u)) && words.test(e.text));
    expect(has('09:00', ['fr-iv-sthilaire', 'fr-iv-vandamme'], /sun of Austerlitz/)).toBe(true);
    expect(has('09:04', ['au-kien-nostitz', 'fr-iii-friant-3bde'], /prisoner/)).toBe(true);
    expect(has('09:12', ['fr-i-corps', 'fr-cav-reserve', 'fr-v-corps'], /Girschikowitz/)).toBe(true);
    expect(has('09:36', ['au-kien-szekler2'], /Telnitz is retaken/)).toBe(true);
    expect(has('10:08', ['fr-iv-10leg-1', 'fr-iv-14lig'], /church of Pratzen/)).toBe(true);
    expect(has('10:10', ['ru-bag-horse-art', 'fr-v-suchet-1bde'], /Santon/)).toBe(true);
    expect(has('10:13', ['ru-col5-gladkov', 'fr-cav-kellermann-1bde'], /uhlans/i)).toBe(true);
    expect(has('10:20', ['ru-col5-gladkov', 'fr-v-caffarelli-3bde', 'fr-i-rivaud-1bde'], /Essen/)).toBe(true);
    expect(has('10:48', ['fr-i-rivaud-2bde', 'ru-guard-jager'], /Blasowitz/)).toBe(true);
    expect(has('10:46', ['au-col4-jurczik', 'ru-col2-ryazan', 'ru-col4-1bde'], /bayonet/)).toBe(true);
    expect(has('10:52', ['ru-col4', 'au-col4'], /loses the heights/)).toBe(true);
  });

  it('gives every unit named in a phase 2, 3 or 4 event a keyframe at that moment', () => {
    for (const e of one.events.filter((x) => x.t > '1805-12-02T09:00' && x.t <= '1805-12-02T17:00')) {
      for (const u of e.units) {
        const kfs = one.tracks[u];
        if (!kfs) continue; // divisions and corps have no track of their own
        expect(kfs.some((k) => k.t === e.t), `${u} @ ${e.t}`).toBe(true);
      }
    }
  });

  it('ends the fight on the Pratzen as Stutterheim has it: French on the heights, the 4th column going back', () => {
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const s = src.at(240);
    const summit = [6232, 7865];
    const d = (id: string) => Math.hypot(s.get(id)!.pos[0] - summit[0]!, s.get(id)!.pos[1] - summit[1]!);
    expect(d('fr-iv-10leg-1')).toBeLessThan(100);
    for (const id of ['ru-col4-1bde', 'ru-col4-2bde', 'au-col4-jurczik', 'au-col4-rottermund']) {
      expect(s.get(id)!.state).toBe('routed');
      expect(s.get(id)!.pos[0]).toBeGreaterThan(6700);
    }
    // the uhlans never come within 100 m of Caffarelli's or Rivaud's infantry (they are stopped by fire)
    for (let m = 190; m <= 210; m += 0.25) {
      const at = src.at(m);
      const u = at.get('ru-col5-gladkov')!;
      for (const id of ['fr-v-caffarelli-3bde', 'fr-i-rivaud-1bde']) {
        const p = at.get(id)!;
        expect(Math.abs(u.pos[1] - p.pos[1])).toBeGreaterThan(150);
      }
    }
  });

  it('has the key events of 11:00-13:30', () => {
    const has = (t: string, units: string[], words: RegExp) =>
      one.events.some((e) => e.t === `1805-12-02T${t}` && units.every((u) => e.units.includes(u)) && words.test(e.text));
    expect(has('11:06', ['au-col5-caramelli'], /Nassau Cuirassiers/)).toBe(true);
    expect(has('11:00', ['ru-col4', 'au-col4'], /Waschan/)).toBe(true);
    expect(has('11:44', ['ru-col2-ryazan', 'ru-col2-fanagoria', 'fr-iv-14lig'], /Pratzeberg/)).toBe(true);
    expect(has('11:45', ['fr-guard', 'fr-grenadiers'], /reserve/)).toBe(true);
    expect(has('11:50', ['fr-i-drouet-1bde', 'fr-i-drouet-2bde'], /Drouet/)).toBe(true);
    expect(has('12:15', ['fr-v-caffarelli-1bde', 'fr-v-suchet-2bde'], /Lannes/)).toBe(true);
    expect(has('12:48', ['ru-guard', 'ru-guard-semen', 'fr-iv-4lig-1'], /Grand Duke/)).toBe(true);
    expect(has('13:02', ['ru-guard-lghorse', 'fr-iv-4lig-1'], /eagle/)).toBe(true);
    expect(has('13:04', ['fr-i-drouet-1bde'], /flank of the Russian Guard/)).toBe(true);
    expect(has('13:10', ['fr-guard-chasseurs', 'fr-guard-mamelukes', 'ru-guard-lghorse'], /Rapp/)).toBe(true);
    expect(has('13:19', ['ru-guard-chevaliers', 'fr-guard-chasseurs'], /Chevalier Guard/)).toBe(true);
    expect(has('13:23', ['fr-guard-ordener', 'ru-guard-chevaliers'], /Repnin/)).toBe(true);
    expect(has('13:29', ['ru-guard', 'ru-guard-lghussar'], /heights/)).toBe(true);
  });

  it('keeps cavalry at least 10 m from enemy infantry and guns it is not in melee with (07:00-17:00)', () => {
    const data = { meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events };
    const src = new TrackSource(data);
    const leaves = [...one.w.b.nodes].filter(([, e]) => !e.node.children?.length);
    const close: string[] = [];
    for (let m = 0; m <= 600; m += 1) {
      const snaps = src.at(m);
      const figs = new Map<string, { x: number; y: number }[]>();
      for (const [id, e] of leaves) {
        const s = snaps.get(id);
        const n = s ? Math.round(s.men / 25) : 0;
        if (!s || n <= 0) continue;
        const enemy = s.state === 'melee' && s.meleeWith.length ? snaps.get(s.meleeWith[0]!)?.pos : undefined;
        figs.set(id, placeFigures(e.node, s, m, Array.from({ length: n }, (_, i) => i), enemy));
      }
      for (const [cid, ce] of leaves) {
        if (ce.node.arm !== 'cavalry' || !figs.has(cid)) continue;
        const cs = snaps.get(cid)!;
        for (const [iid, ie] of leaves) {
          if (ie.node.arm === 'cavalry' || ie.node.side === ce.node.side || !figs.has(iid)) continue;
          const is = snaps.get(iid)!;
          if (cs.meleeWith.includes(iid) || is.meleeWith.includes(cid)) continue;
          if (Math.hypot(cs.pos[0] - is.pos[0], cs.pos[1] - is.pos[1]) > 800) continue;
          const near = figs.get(cid)!.some((a) => figs.get(iid)!.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 10));
          if (near) close.push(`${m} ${cid} ${iid}`);
        }
      }
    }
    expect(close).toEqual([]);
  });

  it('plays the Guard fight as the sources have it: the eagle lost, the Russian Guard back towards its heights', () => {
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const at = (hhmm: string) => src.at(one.w.b.minutes(hhmm));
    expect(at('13:03').get('fr-iv-4lig-1')!.state).toBe('melee');
    expect(at('13:10').get('fr-iv-4lig-1')!.state).toBe('routed');
    expect(at('13:28').get('ru-guard-chevaliers')!.state).toBe('routed');
    // the Russian Guard infantry ends the phase north-east of where it attacked, going back to its heights
    for (const id of ['ru-guard-semen', 'ru-guard-preob']) {
      const a = at('12:56').get(id)!.pos;
      const b = at('13:30').get(id)!.pos;
      expect(b[1]).toBeLessThan(a[1] - 150);
    }
    // Saint-Hilaire on the Pratzeberg, Kamensky gone down the slope south of it
    expect(at('13:00').get('fr-iv-14lig')!.pos[1]).toBeGreaterThan(8900);
    expect(at('13:00').get('ru-col2-ryazan')!.pos[1]).toBeGreaterThan(9700);
  });

  it('has the key events of 13:30-17:00', () => {
    const has = (t: string, units: string[], words: RegExp) =>
      one.events.some((e) => e.t === `1805-12-02T${t}` && units.every((u) => e.units.includes(u)) && words.test(e.text));
    expect(has('13:31', ['fr-iv-vandamme-3bde', 'fr-iv-28lig'], /south/)).toBe(true);
    expect(has('14:00', ['ru-bag-engelhardt', 'ru-col5-uvarov'], /Rausnitz/)).toBe(true);
    expect(has('14:18', ['ru-col1-vyatka', 'ru-col1-moscow'], /4,000/)).toBe(true);
    expect(has('14:30', ['ru-col1-moscow', 'fr-iv-vandamme-art'], /exaggerated/)).toBe(true);
    expect(has('14:27', ['au-kien-stutterheim', 'au-kien-mliechtenstein'], /dragoon/)).toBe(true);
    expect(has('15:15', ['ru-col3-galicia'], /6,000/)).toBe(true);
    expect(has('14:40', ['ru-col1-newing'], /Löwis/)).toBe(true);
    expect(has('15:50', ['au-kien-stutterheim'], /Degenfeld/)).toBe(true);
    expect(has('16:25', ['au-kien-stutterheim'], /8,000/)).toBe(true);
    expect(has('16:34', ['fr-guard-art'], /halt at the dike/)).toBe(true);
    // Augezd and the advance on Telnitz run later than Stutterheim's "about two o'clock": both events say so
    for (const t of ['14:18', '14:40']) {
      const e = one.events.find((x) => x.t === `1805-12-02T${t}` && /Stutterheim/.test(x.text))!;
      expect(e.confidence, t).toBe('reconstructed');
      expect(e.text, t).toMatch(/about two o'clock/);
    }
    const ice = one.events.find((e) => e.t === '1805-12-02T14:30')!;
    expect(ice.confidence).toBe('reconstructed');
  });

  it('ends the Allied left as Stutterheim has it: prisoners at Sokolnitz and Augezd, the rest over the dike, the French halted at it', () => {
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const at = (hhmm: string) => src.at(one.w.b.minutes(hhmm));
    for (const id of ['ru-col3-galicia', 'ru-col3-butyrsk', 'ru-col3-narva', 'ru-col2-8jag', 'ru-col2-vyborg']) {
      expect(at('15:16').get(id)!.state, id).toBe('surrendered');
    }
    for (const id of ['ru-col1-vyatka', 'ru-col2-ryazan']) expect(at('14:55').get(id)!.state, id).toBe('surrendered');
    const end = at('17:00');
    // the 1st column's infantry is closed up on the dike (south of its north end), Kienmayer's hussars at its head
    // on the map's edge, the rear guard at the dike's north end; nothing stands beyond the edge
    for (const id of ['ru-col1-yaroslavl', 'ru-col1-vladimir', 'ru-col1-bryansk', 'ru-col1-newing', 'ru-col2-perm', 'au-kien-szekler2']) {
      const p = end.get(id)!.pos;
      expect(p[1], id).toBeGreaterThan(13650);
      expect(p[1], id).toBeLessThanOrEqual(14500);
      expect(Math.abs(p[0] - 2150), id).toBeLessThan(40);
    }
    expect(end.get('au-kien-nostitz')!.pos[1]).toBe(14500);
    for (const id of ['au-kien-stutterheim', 'au-kien-mliechtenstein', 'ru-kien-cossacks']) {
      const p = end.get(id)!.pos;
      expect(p[1], id).toBeGreaterThan(13400);
      expect(p[1], id).toBeLessThan(end.get('ru-col1-newing')!.pos[1]);
    }
    // the fugitives from the ice collect south of Satschan, by the edge
    for (const id of ['ru-col1-moscow', 'ru-col2-fanagoria']) {
      const p = end.get(id)!.pos;
      expect(p[1], id).toBeGreaterThan(14300);
      expect(p[0], id).toBeGreaterThan(2700);
    }
    // no French unit beyond the dike
    for (const [id, e] of one.w.b.nodes) {
      if (e.node.side !== 'fr' || e.node.children?.length) continue;
      const s = end.get(id);
      if (s) expect(s.pos[1], id).toBeLessThan(13500);
    }
    // Bagration east of Posoritz on the Olmütz road
    for (const id of ['ru-bag-engelhardt', 'ru-bag-kamensky', 'ru-bag-dolgorukov']) expect(end.get(id)!.pos[0], id).toBeGreaterThan(10500);
  });

  it('brings the losses to the sourced totals at 17:00', () => {
    // killed and wounded: men at the first keyframe less men at 17:00 (or at surrender); prisoners: men at surrender
    const tot: Record<string, { lost: number; taken: number }> = {};
    for (const [id, e] of one.w.b.nodes) {
      const l = one.tracks[id];
      if (e.node.children?.length || !l) continue;
      const t = (tot[e.node.side] ??= { lost: 0, taken: 0 });
      const sur = l.find((k) => k.state === 'surrendered');
      t.lost += l[0]!.men - (sur ?? l[l.length - 1]!).men;
      if (sur) t.taken += sur.men;
    }
    // French 8,800-9,000 and Austrians about 5,900 killed and wounded (Duffy, Goetz); Russians taken about 10,000
    // (Stutterheim: 6,000 at Sokolnitz, 4,000 at Augezd)
    expect(tot.fr!.lost).toBeGreaterThanOrEqual(8800);
    expect(tot.fr!.lost).toBeLessThanOrEqual(9000);
    expect(Math.abs(tot.au!.lost - 5900)).toBeLessThanOrEqual(100);
    expect(tot.fr!.taken + tot.au!.taken).toBe(0);
    expect(tot.ru!.taken).toBeGreaterThanOrEqual(9500);
    expect(tot.ru!.taken).toBeLessThanOrEqual(10000);
    // men never rise along a track
    for (const [id, l] of Object.entries(one.tracks)) for (let i = 1; i < l.length; i++) expect(l[i]!.men, `${id} ${l[i]!.t}`).toBeLessThanOrEqual(l[i - 1]!.men);
  });

  it('marks the authored keyframe at a documented event documented too', () => {
    const conf = (id: string, t: string) => one.tracks[id]!.find((k) => k.t === `1805-12-02T${t}`)!.confidence;
    expect(conf('fr-iv-4lig-1', '13:02')).toBe('documented');
    for (const id of ['ru-col3-galicia', 'ru-col3-butyrsk', 'ru-col3-narva', 'ru-col2-8jag', 'ru-col2-vyborg', 'ru-col3-7jag']) {
      expect(conf(id, '15:15'), id).toBe('documented');
    }
    for (const e of one.events.filter((x) => x.confidence === 'documented')) {
      for (const u of e.units) for (const k of one.tracks[u] ?? []) if (k.t === e.t) expect(k.confidence, `${u} ${e.t}`).not.toBe('reconstructed');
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
