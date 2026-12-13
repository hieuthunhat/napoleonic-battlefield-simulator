import { battleProjection, type BattleExtent, type BattleProjection } from '../../terrain/projection';

/** Battle metres: x east, y south of the map's NW origin. */
export type Vec = [number, number];

const RAD = Math.PI / 180;

/** Compass bearing in degrees (0 = north, clockwise) from a to b. */
export function bearing(a: Vec, b: Vec): number {
  const d = Math.atan2(b[0] - a[0], -(b[1] - a[1])) / RAD;
  return (d + 360) % 360;
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

export function lerp(a: Vec, b: Vec, f: number): Vec {
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

/** Unit vector pointing along `facing` (degrees). */
export function forward(facing: number): Vec {
  return [Math.sin(facing * RAD), -Math.cos(facing * RAD)];
}

/** Unit vector to the unit's right when facing `facing` (the axis track.ts spreads children along). */
export function right(facing: number): Vec {
  return [Math.cos(facing * RAD), Math.sin(facing * RAD)];
}

/** Point offset in a unit's own frame: `r` metres to its right, `back` metres behind it. */
export function local(anchor: Vec, facing: number, r: number, back: number): Vec {
  const R = right(facing);
  const F = forward(facing);
  return [anchor[0] + R[0] * r - F[0] * back, anchor[1] + R[1] * r - F[1] * back];
}

/** Offset in map directions: metres east and metres north. */
export function rel(p: Vec, east: number, north: number): Vec {
  return [p[0] + east, p[1] - north];
}

export function polyLength(pts: Vec[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1]!, pts[i]!);
  return s;
}

/** Point at arc length `s` along a polyline (clamped), with the local direction as a bearing. */
export function along(pts: Vec[], s: number): { p: Vec; dir: number } {
  let rest = Math.max(0, s);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const l = dist(a, b);
    if (rest <= l || i === pts.length - 1) {
      const f = l > 0 ? Math.min(1, rest / l) : 0;
      return { p: lerp(a, b, f), dir: bearing(a, b) };
    }
    rest -= l;
  }
  return { p: pts[0]!, dir: 0 };
}

/** Named places plus lat/lon projection, sharing the terrain bake's transform. */
export class Geo {
  readonly proj: BattleProjection;
  private places = new Map<string, Vec>();

  constructor(extent: BattleExtent, places: { name: string; x: number; y: number }[] = []) {
    this.proj = battleProjection(extent);
    for (const p of places) this.places.set(p.name, [p.x, p.y]);
  }

  /** Battle metres of a WGS84 position. */
  ll(lat: number, lon: number): Vec {
    return this.proj.project([lon, lat]);
  }

  define(name: string, p: Vec): Vec {
    this.places.set(name, p);
    return p;
  }

  at(name: string): Vec {
    const p = this.places.get(name);
    if (!p) throw new Error(`unknown place '${name}'`);
    return [p[0], p[1]];
  }
}
