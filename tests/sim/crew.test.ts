import { describe, expect, it } from 'vitest';
import {
  CREW_FULL, crewAtGuns, crewMan, crewPerGun, CYCLE_MIN, FIRE_AT, gunOffset, gunPhase, RECOIL_M, recoilAt, servesGuns,
  shotsBetween, taskAt, type CrewMan,
} from '../../src/sim/crew';
import { GUN_SPACING } from '../../src/sim/formation';

const man = (): CrewMan => ({ x: 0, y: 0, pose: 'stand', frame: 0 });

describe('crew per gun', () => {
  it('shrinks 4 -> 3 -> 2 -> 1 with the battery strength, never 0 while anyone is left', () => {
    expect(crewPerGun(1)).toBe(CREW_FULL);
    expect(crewPerGun(0.75)).toBe(4);
    expect(crewPerGun(0.74)).toBe(3);
    expect(crewPerGun(0.5)).toBe(3);
    expect(crewPerGun(0.49)).toBe(2);
    expect(crewPerGun(0.25)).toBe(2);
    expect(crewPerGun(0.24)).toBe(1);
    expect(crewPerGun(0.01)).toBe(1);
    expect(crewPerGun(0)).toBe(0);
    expect(crewPerGun(NaN)).toBe(0);
    // monotone
    let prev = 0;
    for (let s = 0.001; s <= 1; s += 0.01) {
      expect(crewPerGun(s)).toBeGreaterThanOrEqual(prev);
      prev = crewPerGun(s);
    }
  });

  it('crew are drawn unless the battery is marching, routed or surrendered; guns are served when engaged/melee/wavering', () => {
    expect(crewAtGuns('holding')).toBe(true);
    expect(crewAtGuns('engaged')).toBe(true);
    expect(crewAtGuns('marching')).toBe(false);
    expect(crewAtGuns('routed')).toBe(false);
    expect(crewAtGuns('surrendered')).toBe(false);
    expect(servesGuns('engaged')).toBe(true);
    expect(servesGuns('melee')).toBe(true);
    expect(servesGuns('wavering')).toBe(true);
    expect(servesGuns('holding')).toBe(false);
  });
});

describe('drill cycle', () => {
  it('phase is a pure function of the battle minute, periodic in CYCLE_MIN', () => {
    for (const m of [0, 1.3, 47.25, 600.9]) {
      const p = gunPhase(m, 12345, 3);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
      expect(gunPhase(m, 12345, 3)).toBe(p);
      expect(gunPhase(m + CYCLE_MIN, 12345, 3)).toBeCloseTo(p, 9);
    }
  });

  it('guns of a battery are staggered: no two of 8 guns share a phase, neighbours far apart', () => {
    const offs = Array.from({ length: 8 }, (_, g) => gunOffset(999, g));
    const sorted = [...offs].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThan(0.05);
    for (let g = 1; g < 8; g++) {
      const d = Math.abs(offs[g]! - offs[g - 1]!);
      expect(Math.min(d, 1 - d)).toBeGreaterThan(0.3);
    }
    // a different battery is turned differently
    expect(gunOffset(1000, 0)).not.toBe(gunOffset(999, 0));
  });

  it('each gun fires exactly once per cycle, at FIRE_AT, and steps add up', () => {
    const uk = 4242;
    for (let g = 0; g < 6; g++) {
      expect(shotsBetween(0, CYCLE_MIN * 10, uk, g)).toBe(10);
      let sum = 0;
      for (let m = 0; m < CYCLE_MIN * 10; m += 0.0625) sum += shotsBetween(m, m + 0.0625, uk, g);
      expect(sum).toBe(10);
      // the shot falls where the phase crosses FIRE_AT
      for (let m = 0; m < CYCLE_MIN * 3; m += 0.01) {
        if (shotsBetween(m, m + 0.01, uk, g) === 1) {
          const p0 = gunPhase(m, uk, g), p1 = gunPhase(m + 0.01, uk, g);
          expect(p0 < FIRE_AT + 1e-9 && (p1 >= FIRE_AT - 1e-9 || p1 < p0)).toBe(true);
        }
      }
    }
    expect(shotsBetween(5, 5, uk, 0)).toBe(0);
    expect(shotsBetween(5, 4, uk, 0)).toBe(0);
  });

  it('runs sponge, load, ram, aim, fire, run-up, ready in order', () => {
    const seen: string[] = [];
    for (let p = 0; p < 1; p += 0.005) if (seen[seen.length - 1] !== taskAt(p)) seen.push(taskAt(p));
    expect(seen).toEqual(['sponge', 'load', 'ram', 'aim', 'fire', 'runup', 'ready']);
    expect(taskAt(FIRE_AT)).toBe('fire');
  });

  it('recoil: none before the shot, back RECOIL_M after it, run up to 0 before the cycle ends', () => {
    expect(recoilAt(0)).toBe(0);
    expect(recoilAt(FIRE_AT - 0.001)).toBe(0);
    expect(recoilAt(0.68)).toBe(RECOIL_M);
    expect(recoilAt(0.78)).toBeGreaterThan(0);
    expect(recoilAt(0.78)).toBeLessThan(RECOIL_M);
    expect(recoilAt(0.9)).toBe(0);
    expect(RECOIL_M).toBeGreaterThanOrEqual(1);
    expect(RECOIL_M).toBeLessThanOrEqual(2);
  });
});

describe('crew positions and poses', () => {
  const at = (i: number, n: number, p: number, served = true) => ({ ...crewMan(i, n, p, served, man()) });

  it('full crew in period places: sponger right of the muzzle, loader left, layer at the trail, ventsman by the vent', () => {
    const sponge = at(0, 4, 0.1), load = at(1, 4, 0.24), aim = at(2, 4, 0.5), fire = at(3, 4, FIRE_AT);
    expect(sponge.pose).toBe('ram');
    expect(sponge.x).toBeGreaterThan(0);
    expect(sponge.y).toBeLessThan(0); // forward, at the muzzle
    expect(load.pose).toBe('load');
    expect(load.x).toBeLessThan(0);
    expect(load.y).toBeLessThan(0);
    expect(aim.pose).toBe('aim');
    expect(Math.abs(aim.x)).toBeLessThan(1);
    expect(aim.y).toBeGreaterThan(3); // behind, at the trail
    expect(fire.pose).toBe('linstock');
    expect(fire.x).toBeGreaterThan(0);
    expect(at(0, 4, 0.35).pose).toBe('ram');
  });

  it('the crew stand clear at the shot and run the gun up after it', () => {
    expect(at(0, 4, FIRE_AT).pose).toBe('stand');
    expect(at(1, 4, FIRE_AT).pose).toBe('stand');
    expect(at(0, 4, 0.75).pose).toBe('walk');
    expect(at(1, 4, 0.75).pose).toBe('walk');
  });

  it('stand-by (not served): everyone stands still at his place', () => {
    for (let n = 1; n <= 4; n++) {
      for (let i = 0; i < n; i++) {
        const a = at(i, n, 0.1, false), b = at(i, n, 0.7, false);
        expect(a).toEqual(b);
        expect(['stand', 'match']).toContain(a.pose);
      }
    }
  });

  it('short crews double up: one man does every duty; every task is covered for n = 1..4', () => {
    const poses = (n: number, p: number) => Array.from({ length: n }, (_, i) => at(i, n, p).pose);
    for (let n = 1; n <= 4; n++) {
      expect(poses(n, 0.1)).toContain('ram');
      expect(poses(n, 0.25)).toContain('load');
      expect(poses(n, 0.4)).toContain('ram');
      expect(poses(n, 0.52)).toContain('aim');
      expect(poses(n, FIRE_AT)).toContain('linstock');
    }
  });

  it('men of one gun stay within its interval and do not share a spot', () => {
    for (let n = 1; n <= 4; n++) {
      for (let p = 0; p < 1; p += 0.01) {
        const men = Array.from({ length: n }, (_, i) => at(i, n, p));
        for (const a of men) if (!(Math.abs(a.x) < GUN_SPACING / 2 - 2)) throw new Error(`outside at ${p}`);
        for (let i = 0; i < n; i++)
          for (let j = i + 1; j < n; j++)
            if (!(Math.hypot(men[i]!.x - men[j]!.x, men[i]!.y - men[j]!.y) > 2)) throw new Error(`n=${n} men ${i},${j} meet at ${p}`);
      }
    }
  });

  it('moves are continuous: no jump bigger than a stride between close phases', () => {
    for (let n = 1; n <= 4; n++) {
      for (let i = 0; i < n; i++) {
        let prev = at(i, n, 0);
        for (let p = 0.001; p < 1; p += 0.001) {
          const cur = at(i, n, p);
          if (!(Math.hypot(cur.x - prev.x, cur.y - prev.y) < 1)) throw new Error(`n=${n} man ${i} jumps at ${p}`);
          prev = cur;
        }
      }
    }
  });
});
