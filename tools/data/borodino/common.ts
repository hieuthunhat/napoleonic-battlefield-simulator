import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BattleMetaSchema, OobNodeSchema, type BattleMeta, type Confidence, type Formation, type OobNode, type UnitState } from '../../../src/data/schema';
import type { Obstacles } from '../../../src/sim/overlap';
import { TrackBuilder, type KfIn } from '../lib/builder';
import { along, Geo, type Vec } from '../lib/geo';
import { row, type RowItem } from '../lib/layout';

export const BATTLE_DIR = join(import.meta.dirname, '..', '..', '..', 'public', 'battles', 'borodino');

const readJson = (f: string): unknown => JSON.parse(readFileSync(join(BATTLE_DIR, f), 'utf8'));

export interface Inputs {
  meta: BattleMeta;
  oob: OobNode[];
  places: { name: string; x: number; y: number }[];
  obstacles: Obstacles;
}

/** battle.json, oob.json and the baked places/obstacles. Never reads tracks.json or events.json. */
export function loadInputs(): Inputs {
  return {
    meta: BattleMetaSchema.parse(readJson('battle.json')),
    oob: OobNodeSchema.array().parse(readJson('oob.json')),
    places: readJson('terrain/places.json') as Inputs['places'],
    obstacles: readJson('terrain/obstacles.json') as Obstacles,
  };
}

/** Source-id sets used on keyframes and events (all resolve to battle.json sources). */
export const SRC = {
  /** Mikaberidze 2007: narrative, times and the positions on his maps */
  mik: ['mikaberidze'],
  /** Mikaberidze plus Labaume (an eyewitness on Eugène's staff) for Borodino village and the bridge */
  mikLab: ['mikaberidze', 'labaume'],
  /** Mikaberidze plus Yermolov's memoirs for the counter-attack on the Kurgan battery */
  mikYer: ['mikaberidze', 'yermolov'],
  /** Mikaberidze, Labaume and Yermolov for Bonamy's storm of the Kurgan battery and its recapture */
  mikLabYer: ['mikaberidze', 'labaume', 'yermolov'],
  /** Mikaberidze plus Foord (1914), who gives the times of Uvarov's raid and the Guard squares at Semyonovskoye */
  mikFoord: ['mikaberidze', 'foord'],
  /** positions of rear units: Mikaberidze's maps for the corps' sectors, the orders of battle for what stood there */
  mikOobFr: ['mikaberidze', 'mikaberidze-vovsi-ns'],
  mikOobRu: ['mikaberidze', 'mikaberidze-ns'],
} as const satisfies Record<string, readonly string[]>;
export const src = (k: keyof typeof SRC): string[] => [...SRC[k]];

/**
 * Landmarks in battle metres. Villages come from the baked places; the earthworks, the Borodino bridge and the
 * stream crossings are read off features.geojson (WGS84) and projected with the terrain bake's transform.
 */
export function borodinoGeo(inp: Inputs): Geo {
  const g = new Geo(inp.meta.extent, inp.places);
  // earthwork-* centroids
  g.define('raevsky', g.ll(55.5188, 35.82727));
  g.define('fleche-n', g.ll(55.50523, 35.82796));
  g.define('fleche-m', g.ll(55.50435, 35.83006));
  g.define('fleche-s', g.ll(55.50196, 35.82804));
  g.define('shevardino-redoubt', g.ll(55.49926, 35.79665));
  g.define('utitsa-kurgan', g.ll(55.48995, 35.85237));
  // road-new-smolensk x stream-kolocha: the Borodino bridge on the road to Gorki
  g.define('borodino-bridge', g.ll(55.52785, 35.8266));
  // road-new-smolensk x stream-voina, just west of the village
  g.define('voina-ford', g.ll(55.52497, 35.81606));
  // two crossings of the Kolocha below Borodino (stream-kolocha), where Eugène's bridges carried Morand over
  g.define('kolocha-bridge-w', g.ll(55.52129, 35.81363));
  g.define('kolocha-bridge-e', g.ll(55.52155, 35.81619));
  // lane-shevardino-semyonovskoye x stream-kamenka
  g.define('kamenka-lane', g.ll(55.50518, 35.81731));
  return g;
}

/**
 * The Old Smolensk road from Yelnya to Utitsa (road-old-smolensk-west, battle metres), Poniatowski's line of march.
 */
export const OLD_SMOLENSK_ROAD: Vec[] = [
  [1423, 10183], [2282, 9658], [3209, 9119], [4137, 8581], [5184, 8114], [5282, 8228], [5458, 8248], [5648, 8259], [5854, 8246],
];

export interface Dep {
  id: string;
  pos: Vec;
  facing: number;
  formation: Formation;
  state?: UnitState;
  morale?: number;
  men?: number;
  confidence?: Confidence;
  src?: string[];
  note?: string;
}

export class Borodino {
  readonly b: TrackBuilder;
  readonly g: Geo;

  constructor(readonly inp: Inputs) {
    this.b = new TrackBuilder(inp.meta, inp.oob);
    this.g = borodinoGeo(inp);
  }

  /** Keyframe at `hhmm` for each deployment entry (defaults: holding, reconstructed, Mikaberidze). */
  deploy(hhmm: string, deps: Dep[]): void {
    for (const d of deps) {
      this.b.kf(d.id, hhmm, {
        pos: d.pos,
        facing: d.facing,
        formation: d.formation,
        state: d.state ?? 'holding',
        morale: d.morale,
        men: d.men,
        confidence: d.confidence ?? 'reconstructed',
        src: d.src ?? src('mik'),
        note: d.note,
      });
    }
  }

  row(anchor: Vec, facing: number, items: RowItem[], gap: number): Map<string, Vec> {
    return row((id) => this.b.node(id), anchor, facing, items, gap);
  }

  /**
   * Move several units the same distance along one road in the same time, so a column keeps its spacing:
   * `heads` gives each unit's arc length (metres along `road`) at `start`; all advance `dist` metres by `end`.
   */
  columnMarch(road: Vec[], start: string, end: string, heads: [string, number][], dist: number, arrive: Omit<KfIn, 'facing'> = {}, move: KfIn = {}): void {
    for (const [id, s0] of heads) {
      const pts: Vec[] = [];
      // the road's vertices strictly between s0 and s0 + dist, then the destination
      let acc = 0;
      for (let i = 1; i < road.length; i++) {
        acc += Math.hypot(road[i]![0] - road[i - 1]![0], road[i]![1] - road[i - 1]![1]);
        if (acc > s0 + 1 && acc < s0 + dist - 1) pts.push(road[i]!);
      }
      const dest = along(road, s0 + dist);
      pts.push(dest.p);
      const arty = this.b.node(id).arm === 'artillery';
      this.b.march(id, start, end, pts, { state: 'marching', ...arrive, facing: arty ? (dest.dir + 90) % 360 : dest.dir }, move);
    }
  }
}

/** Point at arc length `s` along `road`, with the facing of a unit marching along it (artillery: guns along the road). */
export function onRoad(road: Vec[], s: number, arty = false): { p: Vec; f: number } {
  const { p, dir } = along(road, s);
  return { p, f: arty ? (dir + 90) % 360 : dir };
}
