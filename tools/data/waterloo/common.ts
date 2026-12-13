import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BattleMetaSchema, OobNodeSchema, type BattleMeta, type Formation, type OobNode, type UnitState, type Confidence } from '../../../src/data/schema';
import type { Obstacles } from '../../../src/sim/overlap';
import { TrackBuilder } from '../lib/builder';
import { Geo, type Vec } from '../lib/geo';
import { row, type RowItem } from '../lib/layout';

export const BATTLE_DIR = join(import.meta.dirname, '..', '..', '..', 'public', 'battles', 'waterloo');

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
  siborne: ['siborne'],
  sibAdkin: ['siborne', 'adkin'],
  adkin: ['adkin'],
  sibCraan: ['siborne', 'craan'],
  sibHof: ['siborne', 'hofschroer'],
} as const satisfies Record<string, readonly string[]>;
export const src = (k: keyof typeof SRC): string[] => [...SRC[k]];

/**
 * Landmarks in battle metres. Farm and village positions come from the baked places (the terrain's OSM and
 * Craan anchors, Task 15); the rest are read off features.geojson (Hougoumont's compound, garden wall,
 * orchards and wood; La Haye Sainte; the roads).
 */
export function waterlooGeo(inp: Inputs): Geo {
  const g = new Geo(inp.meta.extent, inp.places);
  g.define('crossroads', g.ll(50.6803, 4.4117)); // Charleroi chaussée x Ohain road (task-15 report)
  g.define('hg-north-gate', [1271, 2743]); // mid north side of the Hougoumont farm compound
  g.define('hg-house', [1300, 2770]); // the great yard and château: a garrison here stays clear of the buildings
  g.define('hg-garden', [1426, 2770]); // inside the walled great garden
  g.define('hg-great-orchard', [1565, 2670]);
  g.define('hg-orchard-front', [1598, 2735]); // just inside the orchard's south (front) hedge
  g.define('hg-hollow-way', [1495, 2550]); // the hollow way in rear of the great orchard
  g.define('hg-little-orchard', [1370, 2660]);
  g.define('hg-wood', [1470, 2960]);
  g.define('hg-west-lane', [1222, 2828]); // lane between the buildings and the kitchen garden, west side
  g.define('lhs-yard', [2510, 1955]);
  return g;
}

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

export class Waterloo {
  readonly b: TrackBuilder;
  readonly g: Geo;

  constructor(readonly inp: Inputs) {
    this.b = new TrackBuilder(inp.meta, inp.oob);
    this.g = waterlooGeo(inp);
  }

  /** Keyframe at `hhmm` for each deployment entry (defaults: holding, reconstructed, Siborne). */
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
        src: d.src ?? src('siborne'),
        note: d.note,
      });
    }
  }

  row(anchor: Vec, facing: number, items: RowItem[], gap: number): Map<string, Vec> {
    return row((id) => this.b.node(id), anchor, facing, items, gap);
  }
}
