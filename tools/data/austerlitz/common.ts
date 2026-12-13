import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BattleMetaSchema, OobNodeSchema, type BattleMeta, type Confidence, type Formation, type OobNode, type UnitState } from '../../../src/data/schema';
import type { Obstacles } from '../../../src/sim/overlap';
import { TrackBuilder, type Time } from '../lib/builder';
import { dist, Geo, type Vec } from '../lib/geo';
import { row, type RowItem } from '../lib/layout';

export const BATTLE_DIR = join(import.meta.dirname, '..', '..', '..', 'public', 'battles', 'austerlitz');

const readJson = (f: string): unknown => JSON.parse(readFileSync(join(BATTLE_DIR, f), 'utf8'));

export interface Inputs {
  meta: BattleMeta;
  oob: OobNode[];
  places: { name: string; x: number; y: number }[];
  obstacles: Obstacles;
  features: { features: { properties: { kind?: string; id?: string; name?: string }; geometry: { type: string; coordinates: unknown } }[] };
}

/** battle.json, oob.json, features.geojson and the baked places/obstacles. Never reads tracks.json or events.json. */
export function loadInputs(): Inputs {
  return {
    meta: BattleMetaSchema.parse(readJson('battle.json')),
    oob: OobNodeSchema.array().parse(readJson('oob.json')),
    places: readJson('terrain/places.json') as Inputs['places'],
    obstacles: readJson('terrain/obstacles.json') as Obstacles,
    features: readJson('features.geojson') as Inputs['features'],
  };
}

/** Source-id sets used on keyframes and events (all resolve to battle.json sources). */
export const SRC = {
  stut: ['stutterheim'],
  stutDuffy: ['stutterheim', 'duffy'],
  duffy: ['duffy'],
  duffyGoetz: ['duffy', 'goetz'],
  stutGoetz: ['stutterheim', 'goetz'],
} as const satisfies Record<string, readonly string[]>;
export const src = (k: keyof typeof SRC): string[] => [...SRC[k]];

/** Centre of the bounding box of a features.geojson polygon, in battle metres (the bake's own rule for places). */
function featureCentre(g: Geo, inp: Inputs, id: string): Vec {
  const f = inp.features.features.find((x) => x.properties.id === id);
  if (!f || f.geometry.type !== 'Polygon') throw new Error(`features.geojson: no polygon '${id}'`);
  const pts = (f.geometry.coordinates as [number, number][][]).flat().map(([lon, lat]) => g.ll(lat, lon));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/**
 * Landmarks in battle metres. Villages, the Žuráň, the Santon and the Sokolnitz castle come from the baked
 * places (features.geojson through the shared projection); the vineyard knoll east of Telnitz is the centre
 * of its features.geojson polygon. The garrison spots are open ground inside the village outlines (yards and
 * the church square), found clear of the baked building footprints.
 */
export function austerlitzGeo(inp: Inputs): Geo {
  const g = new Geo(inp.meta.extent, inp.places);
  g.define('telnitz-knoll', featureCentre(g, inp, 'telnitz-vineyards-knoll'));
  g.define('telnitz-square', [2230, 12170]); // church square of Telnitz, east of the Goldbach
  g.define('sokolnitz-yard', [2290, 10865]); // farm yards west of the Sokolnitz street
  g.define('sokolnitz-castle-yard', [2730, 10320]); // the castle court south of the castle building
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

/** Polyline cut between arc lengths a and b (a may be negative: the first segment extended backwards). */
export function subPath(path: Vec[], a: number, b: number): Vec[] {
  const at = (s: number): { p: Vec; i: number } => {
    if (s <= 0) {
      const d = dist(path[0]!, path[1]!);
      const u: Vec = [(path[1]![0] - path[0]![0]) / d, (path[1]![1] - path[0]![1]) / d];
      return { p: [path[0]![0] + u[0] * s, path[0]![1] + u[1] * s], i: -1 };
    }
    let rest = s;
    for (let i = 1; i < path.length; i++) {
      const l = dist(path[i - 1]!, path[i]!);
      if (rest <= l || i === path.length - 1) {
        const f = l > 0 ? Math.min(1, rest / l) : 0;
        return { p: [path[i - 1]![0] + (path[i]![0] - path[i - 1]![0]) * f, path[i - 1]![1] + (path[i]![1] - path[i - 1]![1]) * f], i: i - 1 };
      }
      rest -= l;
    }
    return { p: path[path.length - 1]!, i: path.length - 2 };
  };
  const A = at(a);
  const B = at(b);
  const mid = path.slice(A.i + 1, B.i + 1).filter((p) => dist(p, A.p) > 1 && dist(p, B.p) > 1);
  return [A.p, ...mid, B.p];
}

export class Austerlitz {
  readonly b: TrackBuilder;
  readonly g: Geo;

  constructor(readonly inp: Inputs) {
    this.b = new TrackBuilder(inp.meta, inp.oob);
    this.g = austerlitzGeo(inp);
  }

  /** Keyframe at `t` for each deployment entry (defaults: holding, reconstructed). */
  deploy(t: Time, deps: Dep[], defaults: { src: string[]; confidence?: Confidence; morale?: number }): void {
    for (const d of deps) {
      this.b.kf(d.id, t, {
        pos: d.pos,
        facing: d.facing,
        formation: d.formation,
        state: d.state ?? 'holding',
        morale: d.morale ?? defaults.morale,
        men: d.men,
        confidence: d.confidence ?? defaults.confidence ?? 'reconstructed',
        src: d.src ?? defaults.src,
        note: d.note,
      });
    }
  }

  row(anchor: Vec, facing: number, items: RowItem[], gap: number): Map<string, Vec> {
    return row((id) => this.b.node(id), anchor, facing, items, gap);
  }
}
