import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BattleDataSchema, type BattleData } from '../../src/data/schema';
import { flattenOob } from '../../src/data/validate';
import { frontage } from '../../src/sim/formation';
import { HQ_CLEAR, HqSource, type HqRider } from '../../src/sim/hq';
import { toMinutes } from '../../src/sim/time';
import { TrackSource } from '../../src/sim/track';

const BATTLES = ['waterloo', 'austerlitz', 'borodino', 'leipzig', 'test'];

const load = (id: string): BattleData => {
  const p = (f: string) => resolve(`public/battles/${id}/${f}.json`);
  const j = (f: string) => JSON.parse(readFileSync(p(f), 'utf8'));
  return BattleDataSchema.parse({ meta: j('battle'), oob: j('oob'), tracks: j('tracks'), events: j('events'), hq: existsSync(p('hq')) ? j('hq') : [] });
};

/** Battle-minutes every `step` within the battle's segments (Leipzig's nights are skipped). */
const minutes = (d: BattleData, step: number): number[] => {
  const out: number[] = [];
  const segs = d.meta.segments?.length ? d.meta.segments : [{ start: d.meta.start, end: d.meta.end }];
  for (const s of segs) for (let m = toMinutes(d.meta, s.start); m <= toMinutes(d.meta, s.end); m += step) out.push(m);
  return out;
};

/** The HQ id a rider belongs to (`hq-blucher:adc:pr-i-corps` -> `hq-blucher`). */
const hqOf = (r: HqRider) => r.key.split(':')[0]!;

describe('HQ riders over the real battles', () => {
  const all = BATTLES.map((id) => {
    const d = load(id);
    const flat = flattenOob(d.oob);
    const sideOf = (hq: string) => d.hq?.find((c) => c.id === hq)?.side ?? flat.get(hq)?.node.side;
    return { id, d, flat, sideOf, track: new TrackSource(d), hq: new HqSource(d, d.meta) };
  });

  it('a non-French side never draws a French general, aide or escort', () => {
    let checked = 0;
    for (const { id, d, sideOf, track, hq } of all) {
      for (const m of minutes(d, 15)) {
        for (const r of hq.at(m, track.at(m))) {
          if (sideOf(hqOf(r)) === 'fr') continue;
          checked++;
          expect(r.art.startsWith('fr-'), `${id} m=${m} ${r.key} ${r.art}`).toBe(false);
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('Blücher at Waterloo: his own art, Prussian staff and escort; Prussian corps HQs in Prussian art', () => {
    const { d, track, hq } = all[0]!;
    const m = toMinutes(d.meta, '1815-06-18T16:30');
    const rs = hq.at(m, track.at(m));
    const g = rs.filter((r) => hqOf(r) === 'hq-blucher' && !r.key.includes(':adc:'));
    expect(g.find((r) => r.general)!.art).toBe('blucher');
    expect(new Set(g.filter((r) => r.key.includes(':staff')).map((r) => r.art))).toEqual(new Set(['pr-adc']));
    expect(new Set(g.filter((r) => r.key.includes(':escort')).map((r) => r.art))).toEqual(new Set(['pr-cav']));
    const corps = rs.filter((r) => r.general && r.key.startsWith('pr-'));
    expect(corps.length).toBeGreaterThan(0);
    for (const c of corps) expect(c.art).toBe('pr-general');
  });

  it(`no HQ rider comes within ${HQ_CLEAR} m of a standing enemy unit (every 5 battle-minutes, plus the reviewed cases)`, () => {
    // the reviewer's cases: fr-5cavdiv HQ in pr-iv-16bde (Waterloo m 423), Blücher's aide through
    // fr-i-1cavdiv-1bde (m 512), Napoléon's aide through ru-col3-pion (Austerlitz m 430), Kutuzov's aide by
    // St-Hilaire's 3rd brigade (m 315)
    const extra: Record<string, number[]> = { waterloo: [423, 512], austerlitz: [315, 430] };
    let riders = 0;
    const worst: string[] = [];
    for (const { id, d, flat, sideOf, track, hq } of all) {
      for (const m of [...minutes(d, 5), ...(extra[id] ?? [])]) {
        const snaps = track.at(m);
        const rs = hq.at(m, snaps);
        riders += rs.length;
        for (const r of rs) {
          const own = sideOf(hqOf(r)) === 'fr';
          for (const s of snaps.values()) {
            const n = flat.get(s.id)?.node;
            if (!n || n.children?.length || (n.side === 'fr') === own) continue;
            if (s.state === 'routed' || s.state === 'surrendered') continue;
            // footprint: frontage wide, 15 m either side of the line
            const half = frontage(n.arm, s.formation, Math.round(s.men / 25)) / 2;
            const vx = r.x - s.pos[0];
            const vy = r.y - s.pos[1];
            const lat = Math.max(0, Math.abs(vx * Math.cos(s.facing) + vy * Math.sin(s.facing)) - half);
            const fwd = Math.max(0, Math.abs(vx * Math.sin(s.facing) - vy * Math.cos(s.facing)) - 15);
            const dist = Math.hypot(lat, fwd);
            if (dist < HQ_CLEAR) worst.push(`${id} m=${m} ${r.key} ${Math.round(dist)} m from ${s.id} (${s.state})`);
          }
        }
      }
    }
    expect(riders).toBeGreaterThan(10000);
    expect(worst).toEqual([]);
  }, 60_000);
});
