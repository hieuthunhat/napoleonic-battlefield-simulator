/** Writes the synthetic "test" battle (terrain bake + battle.json) under public/battles/test. */
import { mkdirSync, writeFileSync } from 'node:fs';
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
  { kind: 'wood', geom: 'polygon', parts: rect(520, 40, 680, 150), props: {} },
  { kind: 'building', geom: 'polygon', parts: rect(300, 120, 318, 132), props: {} },
  { kind: 'walled-farm', geom: 'polygon', parts: rect(380, 300, 450, 350), props: {} },
];

const outDir = resolve('public/battles/test');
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
  sources: [{ id: 's1', citation: 'Synthetic fixture (tools/fixtures/makeTestBattle.ts)' }],
};
writeFileSync(resolve(outDir, 'battle.json'), JSON.stringify(battle, null, 2) + '\n');
console.log(`test battle written: maxZoom=${meta.maxZoom}, ${W * M_PER_PX}x${H * M_PER_PX} m`);
