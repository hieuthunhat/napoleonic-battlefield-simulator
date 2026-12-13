import { readFileSync } from 'node:fs';
import type { BattleData, BattleMeta, OobNode } from '../../../src/data/schema';
import { flattenOob } from '../../../src/data/validate';
import { TrackSource } from '../../../src/sim/track';
import { clockText } from '../../../src/sim/time';
import { battleProjection } from '../../terrain/projection';

export type Poly = [number, number][];

export interface Wood {
  id: string;
  ring: Poly;
  box: readonly [number, number, number, number];
}

/** The battle's wood polygons (features.geojson, kind 'wood', outer rings) in battle metres. */
export function loadWoods(meta: BattleMeta, featuresPath: string): Wood[] {
  const fc = JSON.parse(readFileSync(featuresPath, 'utf8')) as {
    features: { properties: { kind?: string; id?: string }; geometry: { type: string; coordinates: number[][][] } }[];
  };
  const proj = battleProjection(meta.extent);
  return fc.features
    .filter((f) => f.properties.kind === 'wood' && f.geometry.type === 'Polygon')
    .map((f) => {
      const ring = f.geometry.coordinates[0]!.map(([lon, lat]) => proj.project([lon!, lat!]) as [number, number]);
      const xs = ring.map((p) => p[0]);
      const ys = ring.map((p) => p[1]);
      return { id: f.properties.id ?? '?', ring, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const };
    });
}

function inPoly(pts: Poly, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function inWood(woods: Wood[], x: number, y: number): Wood | undefined {
  return woods.find((w) => x >= w.box[0] && x <= w.box[2] && y >= w.box[1] && y <= w.box[3] && inPoly(w.ring, x, y));
}

/** Units authored inside a wood up to a time (an advance through a wood, a march on a forest road). */
export interface WoodAllowance {
  match: RegExp | string;
  /** 'HH:MM' */
  until: string;
  why: string;
}

export interface WoodIssue {
  kind: 'in-wood';
  a: string;
  wood: string;
  first: string;
  samples: number;
}

/**
 * Formed troops (anything but open order and garrisons) whose centre stands inside a wood polygon, sampled every
 * `stepM` battle-minutes over [fromM, toM]. `allow(id, m)` exempts authored cases (e.g. a march along a forest road).
 */
export function woodCheck(
  data: BattleData, woods: Wood[], fromM: number, toM: number, stepM = 1,
  allow: (id: string, m: number) => boolean = () => false,
): WoodIssue[] {
  const flat = flattenOob(data.oob);
  const leaves = new Set([...flat].filter(([, e]) => !(e.node as OobNode).children?.length).map(([id]) => id));
  const src = new TrackSource(data);
  const issues = new Map<string, WoodIssue>();
  for (let m = fromM; m <= toM + 1e-9; m += stepM) {
    for (const [id, s] of src.at(m)) {
      if (!leaves.has(id) || s.men <= 0) continue;
      if (s.formation === 'open-order' || s.formation === 'garrison') continue;
      const w = inWood(woods, s.pos[0], s.pos[1]);
      if (!w || allow(id, m)) continue;
      const it = issues.get(id);
      if (it) it.samples++;
      else issues.set(id, { kind: 'in-wood', a: id, wood: w.id, first: clockText(data.meta, m), samples: 1 });
    }
  }
  return [...issues.values()];
}
