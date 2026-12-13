/**
 * Writes the synthetic "test" battle under public/battles/test: terrain bake, battle.json, and a small
 * oob/tracks/events vignette (11:00-13:00) that exercises the renderer: column -> line advance, a square
 * charged by cuirassier waves, waver -> rout -> rally, a firing battery, a short melee, a farm garrison
 * and a surrender. Everything cites the single "fixture" source with confidence 'estimated'.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bakeTerrain, M_PER_PX, type MetreFeature } from '../terrain/bake';

const W = 300, H = 200; // px -> 750 x 500 m
const elev = new Float32Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const ridge = 40 * Math.exp(-(((y - 60) / 25) ** 2)); // E-W ridge in the north
    const valley = -25 * Math.exp(-(((y - 150) / 20) ** 2)); // valley in the south
    elev[y * W + x] = 100 + ridge + valley + 0.05 * x;
  }
}

const rect = (x0: number, y0: number, x1: number, y1: number) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]] as [number, number][][];
const features: MetreFeature[] = [
  { kind: 'field', geom: 'polygon', parts: rect(60, 260, 260, 400), props: { crop: 'rye' } },
  { kind: 'road', geom: 'line', parts: [[[0, 220], [250, 230], [500, 200], [750, 240]]], props: {} },
  { kind: 'wood', geom: 'polygon', parts: rect(520, 40, 680, 150), props: { name: 'Bois du Test' } },
  { kind: 'building', geom: 'polygon', parts: rect(300, 120, 318, 132), props: {} },
  { kind: 'walled-farm', geom: 'polygon', parts: rect(380, 300, 450, 350), props: { name: 'Ferme du Test' } },
];

const outDir = resolve('public/battles/test');
const SRC = 'fixture';
const meta = bakeTerrain({ elev, w: W, h: H, features, outDir: resolve(outDir, 'terrain') });
mkdirSync(outDir, { recursive: true });
const battle = {
  id: 'test',
  name: 'Synthetic test battle',
  date: '1815-06-18',
  belligerents: [
    { id: 'fr', name: 'French', colour: '#2244aa' },
    { id: 'al', name: 'Allied', colour: '#aa2222' },
  ],
  start: '1815-06-18T11:00',
  end: '1815-06-18T13:00',
  segments: [{ start: '1815-06-18T11:00', end: '1815-06-18T13:00' }],
  extent: { widthM: W * M_PER_PX, heightM: H * M_PER_PX, utmZone: 31, originLatLon: [50.7, 4.4] },
  outcome: 'Synthetic fixture',
  sources: [{ id: SRC, citation: 'Synthetic fixture (tools/fixtures/makeTestBattle.ts)' }],
};
writeFileSync(resolve(outDir, 'battle.json'), JSON.stringify(battle, null, 2) + '\n');

// ---------- vignette ----------
type Arm = 'infantry' | 'cavalry' | 'artillery';
interface Node {
  id: string; name: string; nation: string; side: string; arm: Arm; uniform: string; men: number;
  guns?: number; sourceRefs: string[]; children?: Node[];
}
const fr = (id: string, name: string, men: number, uniform = 'fr-line', arm: Arm = 'infantry', children?: Node[], guns?: number): Node =>
  ({ id, name, nation: 'France', side: 'fr', arm, uniform, men, ...(guns ? { guns } : {}), sourceRefs: [SRC], ...(children ? { children } : {}) });
const al = (id: string, name: string, men: number, uniform = 'br-line', arm: Arm = 'infantry', children?: Node[]): Node =>
  ({ id, name, nation: 'Britain', side: 'al', arm, uniform, men, sourceRefs: [SRC], ...(children ? { children } : {}) });

// army(0) › corps(1) › division(2) › brigade(3) › battalion(4)
const oob: Node[] = [
  fr('army-fr', 'Armée du Nord', 2610, 'fr-line', 'infantry', [
    fr('corps-fr-1', 'I Corps', 2110, 'fr-line', 'infantry', [
      fr('div-fr-1', '1st Division', 2110, 'fr-line', 'infantry', [
        fr('bde-fr-1', '1st Brigade', 1100, 'fr-line', 'infantry', [
          fr('bn-fr-54', '1/54e Ligne', 550),
          fr('bn-fr-55', '1/55e Ligne', 550),
        ]),
        fr('bde-fr-2', '2nd Brigade', 900, 'fr-line', 'infantry', [
          fr('bn-fr-28', '1/28e Ligne', 600),
          fr('bn-fr-105', '3/105e Ligne', 300),
        ]),
        fr('bty-fr-1', 'Foot Battery 6/1', 110, 'fr-line', 'artillery', undefined, 4),
      ]),
    ]),
    fr('corps-fr-4c', 'IV Cavalry Corps', 500, 'fr-cuirassier', 'cavalry', [
      fr('div-fr-14c', '14th Cavalry Division', 500, 'fr-cuirassier', 'cavalry', [
        fr('bde-fr-cui', '1st Cuirassier Brigade', 500, 'fr-cuirassier', 'cavalry', [
          fr('reg-fr-5cui', '5e Cuirassiers', 500, 'fr-cuirassier', 'cavalry'),
        ]),
      ]),
    ]),
  ]),
  al('army-al', 'Allied Army', 2000, 'br-line', 'infantry', [
    al('corps-al-1', 'I Corps', 2000, 'br-line', 'infantry', [
      al('div-al-3', '3rd Division', 2000, 'br-line', 'infantry', [
        al('bde-al-5', '5th Brigade', 1100, 'br-line', 'infantry', [
          al('bn-al-30', '2/30th Foot', 600),
          al('bn-al-73', '2/73rd Foot', 500),
        ]),
        al('bde-al-kgl', '2nd KGL Brigade', 900, 'kgl', 'infantry', [
          al('bn-al-kgl2', '2nd Light Bn KGL', 400, 'kgl-light'),
          al('bn-al-kgl5', '5th Line Bn KGL', 500, 'kgl'),
        ]),
      ]),
    ]),
  ]),
];

type State = 'forming-up' | 'marching' | 'holding' | 'engaged' | 'melee' | 'wavering' | 'routed' | 'rallying' | 'surrendered';
type Form = 'line' | 'column' | 'square' | 'open-order' | 'garrison' | 'battery';
/** [hh:mm, x, y, facingDeg, formation, state, men, morale, extra?] */
type K = [string, number, number, number, Form, State, number, number, { note?: string; meleeWith?: string[]; waypoints?: [number, number][] }?];
const track = (ks: K[]) =>
  ks.map(([hm, x, y, facing, formation, state, men, morale, extra]) => ({
    t: `1815-06-18T${hm}`, pos: [x, y], facing, formation, state, men, morale, ...(extra ?? {}),
    confidence: 'estimated', sourceRefs: [SRC],
  }));

const tracks = {
  // French brigade, tracked at brigade level (battalions inherit): column advance, deploy to line, fire.
  'bde-fr-1': track([
    ['11:00', 530, 470, 0, 'column', 'forming-up', 1100, 85],
    ['11:05', 530, 470, 0, 'column', 'marching', 1100, 85, { note: 'The French brigade advances in column' }],
    ['11:30', 520, 280, 0, 'column', 'marching', 1100, 85],
    ['11:35', 520, 255, 0, 'line', 'holding', 1100, 85, { note: 'Deploys into line' }],
    ['11:40', 520, 255, 0, 'line', 'engaged', 1100, 80, { note: 'Opens fire on the ridge' }],
    ['12:10', 520, 255, 0, 'line', 'engaged', 960, 65],
    ['12:40', 520, 250, 0, 'line', 'engaged', 900, 60],
    ['13:00', 520, 250, 0, 'line', 'engaged', 860, 55],
  ]),
  // Square charged by cuirassiers.
  'bn-al-30': track([
    ['11:00', 230, 165, 180, 'line', 'holding', 600, 80],
    ['11:10', 230, 165, 180, 'square', 'holding', 600, 80, { note: 'Forms square as the cavalry approaches' }],
    ['11:25', 230, 165, 180, 'square', 'engaged', 600, 80],
    ['11:55', 230, 165, 180, 'square', 'engaged', 550, 70],
    ['12:20', 230, 165, 180, 'square', 'holding', 530, 70],
    ['12:50', 230, 165, 180, 'square', 'holding', 530, 72],
    ['13:00', 230, 165, 180, 'line', 'holding', 530, 72],
  ]),
  'reg-fr-5cui': track([
    ['11:00', 180, 470, 0, 'column', 'forming-up', 500, 85],
    ['11:10', 200, 400, 0, 'column', 'marching', 500, 85, { note: 'Cuirassiers move up' }],
    ['11:20', 225, 300, 0, 'line', 'marching', 500, 85],
    ['11:25', 230, 245, 0, 'line', 'engaged', 490, 85, { note: 'Cuirassiers charge the square in waves' }],
    ['11:50', 230, 245, 0, 'line', 'engaged', 430, 65],
    ['12:05', 230, 248, 0, 'line', 'wavering', 400, 35],
    ['12:10', 225, 255, 0, 'line', 'routed', 390, 20, { note: 'The cuirassiers break and stream back' }],
    ['12:25', 210, 420, 0, 'line', 'routed', 375, 15],
    ['12:35', 210, 430, 0, 'column', 'rallying', 375, 30],
    ['12:50', 210, 430, 0, 'column', 'holding', 375, 45],
    ['13:00', 210, 430, 0, 'column', 'holding', 375, 45],
  ]),
  // Wavers, routs, rallies, returns.
  'bn-al-73': track([
    ['11:00', 520, 170, 180, 'line', 'holding', 500, 75],
    ['11:20', 520, 170, 180, 'line', 'holding', 500, 75],
    ['11:40', 520, 170, 180, 'line', 'engaged', 500, 70],
    ['12:00', 520, 170, 180, 'line', 'wavering', 430, 40, { note: 'The 73rd wavers under fire' }],
    ['12:10', 520, 172, 180, 'line', 'routed', 410, 15, { note: 'The 73rd breaks' }],
    ['12:25', 500, 70, 180, 'line', 'routed', 400, 15],
    ['12:30', 500, 70, 180, 'column', 'rallying', 400, 30, { note: 'Officers rally the 73rd behind the ridge' }],
    ['12:40', 500, 75, 180, 'column', 'holding', 400, 45],
    ['12:45', 500, 75, 180, 'column', 'marching', 400, 50],
    ['12:55', 520, 165, 180, 'line', 'engaged', 400, 50],
    ['13:00', 520, 165, 180, 'line', 'engaged', 395, 50],
  ]),
  'bty-fr-1': track([
    ['11:00', 410, 410, 0, 'battery', 'holding', 110, 85],
    ['11:10', 410, 410, 0, 'battery', 'engaged', 110, 85, { note: 'The battery opens fire' }],
    ['11:40', 410, 410, 0, 'battery', 'engaged', 105, 85],
    ['12:10', 410, 410, 0, 'battery', 'engaged', 100, 85],
    ['12:40', 410, 410, 0, 'battery', 'engaged', 100, 85],
    ['13:00', 410, 410, 0, 'battery', 'engaged', 95, 85],
  ]),
  // Short documented melee.
  'bn-fr-28': track([
    ['11:00', 700, 470, 0, 'column', 'forming-up', 600, 80],
    ['11:05', 700, 470, 0, 'column', 'marching', 600, 80],
    ['11:35', 690, 260, 0, 'column', 'marching', 600, 80],
    ['11:45', 690, 230, 0, 'column', 'engaged', 590, 75],
    ['12:00', 690, 205, 0, 'column', 'melee', 560, 60, { meleeWith: ['bn-al-kgl5'], note: 'Hand-to-hand fighting with the KGL' }],
    ['12:10', 690, 205, 0, 'column', 'melee', 500, 45, { meleeWith: ['bn-al-kgl5'] }],
    ['12:12', 690, 230, 0, 'column', 'wavering', 495, 35],
    ['12:25', 695, 290, 0, 'column', 'holding', 490, 45],
    ['12:55', 695, 290, 0, 'column', 'holding', 490, 50],
    ['13:00', 695, 290, 0, 'column', 'holding', 490, 50],
  ]),
  'bn-al-kgl5': track([
    ['11:00', 690, 175, 180, 'line', 'holding', 500, 80],
    ['11:25', 690, 175, 180, 'line', 'holding', 500, 80],
    ['11:45', 690, 175, 180, 'line', 'engaged', 495, 75],
    ['12:00', 690, 190, 180, 'line', 'melee', 470, 60, { meleeWith: ['bn-fr-28'], note: 'The KGL meet the French with the bayonet' }],
    ['12:10', 690, 190, 180, 'line', 'melee', 440, 55, { meleeWith: ['bn-fr-28'] }],
    ['12:12', 690, 178, 180, 'line', 'holding', 440, 60],
    ['12:40', 690, 175, 180, 'line', 'holding', 440, 62],
    ['13:00', 690, 175, 180, 'line', 'holding', 440, 62],
  ]),
  // Farm garrison.
  'bn-al-kgl2': track([
    ['11:00', 415, 325, 180, 'garrison', 'holding', 400, 80, { note: 'The KGL light battalion holds the walled farm' }],
    ['11:30', 415, 325, 180, 'garrison', 'engaged', 395, 75],
    ['12:00', 415, 325, 180, 'garrison', 'engaged', 370, 70],
    ['12:30', 415, 325, 180, 'garrison', 'engaged', 350, 65],
    ['13:00', 415, 325, 180, 'garrison', 'engaged', 330, 60],
  ]),
  // Surrenders near the end.
  'bn-fr-105': track([
    ['11:00', 330, 470, 0, 'column', 'forming-up', 300, 70],
    ['11:20', 330, 470, 0, 'column', 'marching', 300, 70],
    ['11:50', 330, 240, 0, 'line', 'engaged', 295, 65],
    ['12:20', 330, 240, 0, 'line', 'engaged', 260, 45],
    ['12:30', 330, 242, 0, 'line', 'wavering', 240, 25, { note: 'Cut off, the 3/105e wavers' }],
    ['12:45', 330, 245, 0, 'line', 'surrendered', 230, 0, { note: 'The 3/105e lays down its arms' }],
    ['13:00', 330, 245, 0, 'line', 'surrendered', 230, 0],
  ]),
};

const ev = (hm: string, text: string, units: string[]) =>
  ({ t: `1815-06-18T${hm}`, text, units, confidence: 'estimated', sourceRefs: [SRC] });
const events = [
  ev('11:05', 'The French 1st Brigade advances in column', ['bde-fr-1']),
  ev('11:10', 'The French battery opens fire; the 2/30th forms square', ['bty-fr-1', 'bn-al-30']),
  ev('11:25', 'The 5e Cuirassiers charge the square', ['reg-fr-5cui', 'bn-al-30']),
  ev('11:35', 'The French brigade deploys into line', ['bde-fr-1']),
  ev('12:00', 'Melee between the 1/28e and the 5th Line Bn KGL', ['bn-fr-28', 'bn-al-kgl5']),
  ev('12:10', 'The 73rd breaks; the cuirassiers are driven off', ['bn-al-73', 'reg-fr-5cui']),
  ev('12:30', 'The 73rd rallies behind the ridge', ['bn-al-73']),
  ev('12:45', 'The 3/105e surrenders', ['bn-fr-105']),
];

const write = (name: string, v: unknown) => writeFileSync(resolve(outDir, `${name}.json`), JSON.stringify(v, null, 2) + '\n');
write('oob', oob);
write('tracks', tracks);
write('events', events);
// Battle-select index (ruling R21): replace this battle's entry, keep any others.
const indexPath = resolve('public/battles/index.json');
const strength = (side: string) => oob.filter((n) => n.side === side).reduce((a, n) => a + n.men, 0);
const entry = {
  id: battle.id,
  name: battle.name,
  date: battle.date,
  thumbnail: `battles/${battle.id}/terrain/thumbnail.png`,
  belligerents: battle.belligerents.map((b) => b.name),
  strengths: battle.belligerents.map((b) => strength(b.id)),
  outcome: battle.outcome,
  // Fixture: listed on the dev server only; ?battle=test still loads it directly (stress test).
  dev: true,
};
const index = (existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : []) as { id: string }[];
const at = index.findIndex((e) => e.id === entry.id);
if (at >= 0) index[at] = entry;
else index.push(entry);
writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n');

console.log(`test battle written: maxZoom=${meta.maxZoom}, ${W * M_PER_PX}x${H * M_PER_PX} m`);
