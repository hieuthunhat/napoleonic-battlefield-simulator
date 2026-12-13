import type { Confidence, Formation, UnitState } from '../data/schema';

export interface UnitSnapshot {
  id: string;
  /** metres, x east, y south */
  pos: [number, number];
  /** radians, 0 = north, clockwise */
  facing: number;
  formation: Formation;
  state: UnitState;
  /** battle-minute at which the current run of identical states began */
  stateSince: number;
  men: number;
  morale: number;
  meleeWith: string[];
  note: string | null;
  confidence: Confidence;
  sourceRefs: string[];
  /** true only while travelling along a path of non-zero length */
  moving: boolean;
  /** radians of travel (0 = north, clockwise); equals facing when not moving */
  heading: number;
}

/** Units absent from the map are not on the field. */
export interface SnapshotSource {
  at(m: number): Map<string, UnitSnapshot>;
}
