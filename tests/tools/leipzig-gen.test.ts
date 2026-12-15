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

  it('has the concentric assault of the 18th to noon: Dölitz, Probstheida, Paunsdorf, Bennigsen at 10 A.M.', () => {
    const on = (iso: string, word: string) => one.events.some((e) => e.t === iso && e.text.includes(word));
    expect(on('1813-10-18T07:00', 'smaller circle')).toBe(true);
    expect(on('1813-10-18T08:50', 'Dölitz')).toBe(true);
    expect(on('1813-10-18T10:00', 'Zuckelhausen')).toBe(true);
    expect(on('1813-10-18T10:00', 'Probstheida')).toBe(true);
    expect(on('1813-10-18T10:45', 'Paunsdorf')).toBe(true);
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const at = (iso: string) => src.at(one.w.b.minutes(iso));
    // Dölitz: stormed by Bianchi, retaken by the Poles, taken again (melee on both sides)
    expect(at('1813-10-18T08:55').get('au-res-bianchi-phhomburg-hiller')?.meleeWith).toContain('fr-viii-26div-grabowski-1-12');
    expect(at('1813-10-18T09:50').get('fr-viii-26div-grabowski-1-14')?.meleeWith).toContain('au-res-bianchi-phhomburg-hcolloredo');
    expect(at('1813-10-18T10:50').get('au-res-bianchi-haugwitz-hhomburg')?.state).toBe('melee');
    // Probstheida and Paunsdorf are held by battalions among the houses; Barclay stands before Probstheida, not in it
    const noon = at('1813-10-18T11:55');
    expect(noon.get('fr-ii-5div-estko-1-26l')?.formation).toBe('garrison');
    expect(noon.get('fr-vii-24div-brause-lecoq')?.formation).toBe('garrison');
    const k = noon.get('pr-ii-12bde-2sil')!;
    expect(Math.hypot(k.pos[0] - 9093, k.pos[1] - 10191)).toBeGreaterThan(700);
    // no melee at Probstheida or Paunsdorf before noon (the sources have them stormed after 2 P.M. and at noon)
    for (const [id, list] of Object.entries(one.tracks)) {
      if (!id.startsWith('fr-ii-5div-estko') && !id.startsWith('fr-vii-24div')) continue;
      for (const kf of list) if (kf.t.startsWith('1813-10-18T0') || kf.t.startsWith('1813-10-18T11')) expect(kf.state).not.toBe('melee');
    }
  });

  it('has the afternoon of the 18th: Schönefeld, the defections near Paunsdorf, Bülow, Probstheida', () => {
    const on = (iso: string, word: string) => one.events.some((e) => e.t === iso && e.text.includes(word));
    expect(on('1813-10-18T13:25', 'Normann')).toBe(true);
    expect(on('1813-10-18T15:05', 'Bogue')).toBe(true);
    expect(on('1813-10-18T16:20', 'Saxon')).toBe(true);
    expect(on('1813-10-18T17:00', 'Schönefeld')).toBe(true);
    expect(on('1813-10-18T18:00', 'Night')).toBe(true);
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const at = (iso: string) => src.at(one.w.b.minutes(iso));
    // Schönefeld: taken to the centre by Langeron, retaken by the French, taken again, retaken by Ney's reserve
    // (melee named on both sides)
    expect(at('1813-10-18T14:35').get('ru-langeron-x-22div-1bde-vyatka')?.meleeWith).toContain('fr-vi-21div-buquet-3-2m');
    expect(at('1813-10-18T14:35').get('fr-vi-21div-buquet-3-2m')?.meleeWith).toContain('ru-langeron-x-22div-1bde-vyatka');
    expect(at('1813-10-18T16:05').get('ru-langeron-viii-11div-1bde-yelets')?.state).toBe('melee');
    expect(at('1813-10-18T17:10').get('ru-langeron-x-8div-1bde-oldingerm')?.state).toBe('melee');
    // Paunsdorf stormed by the Prussians; Probstheida entered twice and Eugen driven off
    expect(at('1813-10-18T15:10').get('pr-iii-3bde')?.meleeWith).toContain('fr-vii-32div-jarry-fr');
    expect(at('1813-10-18T14:15').get('pr-ii-12bde-2sil')?.state).toBe('melee');
    expect(at('1813-10-18T15:20').get('pr-ii-12bde-11res')?.state).toBe('melee');
    expect(at('1813-10-18T17:15').get('ru-witt-ii-3div-1bde-revel')?.state).toBe('melee');
    // the units that went over keep side 'fr' (side never changes), say so in their notes, and stand by the east edge
    const night = at('1813-10-18T18:00');
    for (const g of ['fr-vi-25lcb', 'fr-vii-26lcb', 'fr-vii-24div-brause', 'fr-vii-24div-ryssel']) {
      const ids = [...night.keys()].filter((id) => id.startsWith(`${g}-`));
      expect(ids.length, g).toBeGreaterThan(0);
      for (const id of ids) {
        const u = night.get(id)!;
        expect(u.pos[0], id).toBeGreaterThan(15500);
        expect(one.w.b.node(id).side).toBe('fr');
        const notes = one.tracks[id]!.filter((k) => k.t >= '1813-10-18T12:00' && k.note).map((k) => k.note!);
        expect(notes.some((n) => n.includes('went over to the Allies')), id).toBe(true);
      }
    }
  });
  it('has the storming of the 19th: the gates, the Parthe bridge, the bridge blown, the surrender', () => {
    const on = (iso: string, word: string) => one.events.some((e) => e.t === iso && e.text.includes(word));
    expect(on('1813-10-19T07:00', 'causeway')).toBe(true);
    expect(on('1813-10-19T10:30', 'recommences')).toBe(true);
    expect(on('1813-10-19T11:25', 'Grimma Gate')).toBe(true);
    expect(on('1813-10-19T12:30', 'Hessians')).toBe(true);
    expect(on('1813-10-19T12:55', 'blown')).toBe(true);
    expect(on('1813-10-19T13:00', 'Poniatowski')).toBe(true);
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    const at = (iso: string) => src.at(one.w.b.minutes(iso));
    // the flashpoints: melee named on both sides
    expect(at('1813-10-19T10:50').get('au-i-wimpffen-giffing-froon')?.meleeWith).toContain('fr-viii-26div-sierawski-1-1');
    expect(at('1813-10-19T11:30').get('pr-iii-3bde')?.meleeWith).toContain('fr-vi-21div-jamin-1-jn');
    expect(at('1813-10-19T12:20').get('fr-xi-39div-emil-leibgd')?.meleeWith).toContain('pr-iii-3bde');
    expect(at('1813-10-19T11:55').get('fr-vii-32div-devaux')?.meleeWith).toContain('ru-langeron-x-22div-2bde-29j');
    expect(at('1813-10-19T12:20').get('ru-sacken-10div-achlestyshev-8j')?.meleeWith).toContain('fr-27div-zoltowski');
    // the Hessians surrender about 12.30; everything French left east of the Elster by 1 P.M.
    expect(at('1813-10-19T12:35').get('fr-xi-39div-emil-leibgd')?.state).toBe('surrendered');
    const after = at('1813-10-19T13:30');
    for (const id of ['fr-viii-26div-sierawski-1-1', 'fr-vii-32div-jarry-fr', 'fr-xi-31div-fressinet-5', 'fr-27div-zoltowski', 'fr-guard-og2-rottembourg-saxgd']) {
      expect(after.get(id)?.state, id).toBe('surrendered');
    }
    // the army that went over in the night stands west of the Elster, on the road to Lützen; Yorck by the north-west edge
    for (const id of ['fr-guard-og1-michel', 'fr-ii-4div-brun-1-37', 'fr-v-10div-bachelet-1-139', 'fr-guard-art']) {
      const u = after.get(id);
      if (!u) continue;
      expect(u.pos[0], id).toBeLessThan(2700);
      expect(u.state, id).not.toBe('surrendered');
    }
    expect(after.get('pr-i-1bde-1epgren')!.pos[1]).toBeLessThan(2100);
    // no French unit of the rearguard is in melee after the bridge is blown
    for (const [id, list] of Object.entries(one.tracks)) {
      if (!id.startsWith('fr-')) continue;
      for (const k of list) if (k.t > '1813-10-19T12:55') expect(k.state, `${id} ${k.t}`).not.toBe('melee');
    }
  });

  it('drives the rearguard from the suburbs by 11.30: none left east of the Grimma Gate, behind Bülow', () => {
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    for (const iso of ['1813-10-19T11:30', '1813-10-19T12:20']) {
      for (const [id, u] of src.at(one.w.b.minutes(iso))) {
        if (!id.startsWith('fr-') || one.w.b.node(id).children?.length || u.state === 'surrendered') continue;
        // the ground either side of the Grimma road east of the gate, where Hessen-Homburg's brigade comes on (a
        // battalion cut off there has laid down its arms)
        const behind = u.pos[0] > 6450 && u.pos[1] > 5900 && u.pos[1] < 6700;
        expect(behind, `${id} at ${iso}: ${u.pos.map(Math.round)}`).toBe(false);
      }
    }
  });

  it('keeps the Allies off the French who went over in the night (07:00-14:00 on the 19th)', () => {
    const src = new TrackSource({ meta: inp.meta, oob: inp.oob, tracks: one.tracks, events: one.events });
    for (let m = one.w.b.minutes('1813-10-19T07:00'); m <= one.w.b.minutes('1813-10-19T14:00'); m += 30) {
      const snaps = [...src.at(m).values()];
      const park = snaps.filter((u) => u.id.startsWith('fr-') && u.pos[0] < 2700 && u.pos[1] > 6300 && u.pos[1] < 8800);
      for (const a of snaps) {
        if (a.id.startsWith('fr-') || one.w.b.node(a.id).children?.length) continue;
        for (const p of park) expect(Math.hypot(a.pos[0] - p.pos[0], a.pos[1] - p.pos[1]), `${a.id} / ${p.id}`).toBeGreaterThan(1000);
      }
    }
  });

  it("never raises a leaf's strength on the 19th", () => {
    for (const [id, list] of Object.entries(one.tracks)) {
      if (one.w.b.node(id).children?.length) continue;
      const day = list.filter((k) => k.t >= '1813-10-19T07:00');
      for (let i = 1; i < day.length; i++) expect(day[i]!.men, `${id} ${day[i]!.t}`).toBeLessThanOrEqual(day[i - 1]!.men);
    }
  });
});
