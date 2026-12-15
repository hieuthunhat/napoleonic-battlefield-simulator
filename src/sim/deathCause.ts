import type { OobNode, UnitState } from '../data/schema';
import { hash2, hashString } from './hash';
import { meleeEnemy } from './melee';
import type { UnitSnapshot } from './snapshot';

export type DeathCause = 'musket' | 'bayonet' | 'sabre' | 'roundshot' | 'shell' | 'canister';
export interface Shooter {
  id: string;
  pos: [number, number];
}

export const MUSKET_RANGE = 250;
export const GUN_RANGE = 1500;
export const CANISTER_RANGE = 350;
export const SHELL_P = 0.2;

const FIRING: ReadonlySet<UnitState> = new Set(['engaged', 'melee', 'wavering']);
const INFANTRY_WEIGHT = 3;
const GUN_WEIGHT = 1;

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Pure: how a figure of `victim` fell, from the snapshots at the moment of death. Seeded by the victim's
 * unit id and figure idx, so the same death always gets the same cause. Melee decides sabre/bayonet;
 * otherwise a weighted pick among enemy units that are firing (infantry within 250 m x3, artillery
 * within 1500 m x1). Nothing in range, or no battery on the field, falls back to `musket`.
 */
export function deathCause(
  victim: UnitSnapshot,
  idx: number,
  snaps: ReadonlyMap<string, UnitSnapshot>,
  nodes: ReadonlyMap<string, OobNode>,
  leafOf: ReadonlyMap<string, readonly string[]>,
): { cause: DeathCause; from?: Shooter } {
  const mine = nodes.get(victim.id);
  const seed = hashString(victim.id);

  if (victim.meleeWith.length > 0) {
    const enemy = meleeEnemy(victim.meleeWith, leafOf, (id) => snaps.get(id));
    if (enemy) {
      const arm = nodes.get(enemy.id)?.arm;
      return { cause: arm === 'cavalry' ? 'sabre' : 'bayonet', from: { id: enemy.id, pos: enemy.pos } };
    }
  }
  if (!mine) return { cause: 'musket' };

  const infantry: { id: string; pos: [number, number] }[] = [];
  const guns: { id: string; pos: [number, number]; d: number }[] = [];
  for (const s of snaps.values()) {
    if (s.id === victim.id || !FIRING.has(s.state)) continue;
    const n = nodes.get(s.id);
    if (!n || n.side === mine.side || n.children?.length) continue;
    const d = Math.hypot(s.pos[0] - victim.pos[0], s.pos[1] - victim.pos[1]);
    if (n.arm === 'infantry' && d <= MUSKET_RANGE) infantry.push({ id: s.id, pos: s.pos });
    else if (n.arm === 'artillery' && d <= GUN_RANGE) guns.push({ id: s.id, pos: s.pos, d });
  }
  infantry.sort(byId);
  guns.sort((a, b) => a.d - b.d || byId(a, b));

  const total = infantry.length * INFANTRY_WEIGHT + guns.length * GUN_WEIGHT;
  if (total === 0) return { cause: 'musket' };
  const pick = hash2(idx, seed + 991) * total;
  if (pick < infantry.length * INFANTRY_WEIGHT) {
    const s = infantry[Math.min(infantry.length - 1, Math.floor(pick / INFANTRY_WEIGHT))]!;
    return { cause: 'musket', from: { id: s.id, pos: s.pos } };
  }
  const gun = guns[0]!; // the nearest enemy battery
  const from: Shooter = { id: gun.id, pos: gun.pos };
  if (gun.d <= CANISTER_RANGE) return { cause: 'canister', from };
  return { cause: hash2(idx, seed + 1993) < SHELL_P ? 'shell' : 'roundshot', from };
}
