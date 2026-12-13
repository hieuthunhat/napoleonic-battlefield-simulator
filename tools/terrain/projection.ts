import proj4 from 'proj4';

export type LonLat = [number, number];
export type Metres = [number, number];

export interface BattleExtent {
  utmZone: number;
  /** [lat, lon] of the map's north-west corner */
  originLatLon: [number, number];
}

export interface BattleProjection {
  /** [lon, lat] (WGS84) -> battle metres: x east, y south of the NW origin. */
  project(ll: LonLat): Metres;
  /** battle metres -> [lon, lat] */
  inverse(p: Metres): LonLat;
}

/**
 * The one projection used by the terrain bake and the track generators: WGS84 -> UTM (the battle's
 * zone), offset so the NW origin is (0, 0) and y grows southward.
 */
export function battleProjection(extent: BattleExtent): BattleProjection {
  const utm = proj4('WGS84', `+proj=utm +zone=${extent.utmZone} +datum=WGS84 +units=m +no_defs`);
  const [lat0, lon0] = extent.originLatLon;
  const [e0, n0] = utm.forward([lon0, lat0]);
  return {
    project([lon, lat]) {
      const [e, n] = utm.forward([lon, lat]);
      return [e - e0, n0 - n];
    },
    inverse([x, y]) {
      return utm.inverse([e0 + x, n0 - y]) as LonLat;
    },
  };
}
