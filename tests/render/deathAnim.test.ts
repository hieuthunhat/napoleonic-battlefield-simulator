import { describe, expect, it } from 'vitest';
import { ANIM_MAX_SECONDS, animKind, horseFallsAt, knockAt, riderlessAt, toppleAt } from '../../src/render/deathAnim';

describe('deathAnim', () => {
  it('topple: flinch, crouch, fall, lie', () => {
    expect(toppleAt(0.05, 1, true).dx).toBeCloseTo(-0.5, 2);
    expect(toppleAt(0.2, 1, true).scaleY).toBeCloseTo(0.85, 2);
    expect(toppleAt(0.46, 1, true).rot).toBeCloseTo(0.25 * Math.PI / 2, 2);
    expect(toppleAt(0.46, 1, false).rot).toBeLessThan(0);
    const f = toppleAt(0.7, 1, true);
    expect(f.sprite).toBe('fallen');
    expect(f.done).toBe(true);
    expect(toppleAt(0.4, 1, true).done).toBe(false);
  });
  it('knock: ballistic arc lands before 1.2 s', () => {
    expect(knockAt(0.1, [10, 0], 12, 8).dz).toBeGreaterThan(0);
    const l = knockAt(1.2, [10, 2], 12, 8);
    expect(l.dz).toBeLessThanOrEqual(0);
    expect(l.done).toBe(true);
    expect(l.sprite).toBe('fallen');
    expect(knockAt(0.2, [10, 0], 12, 8).done).toBe(false);
  });
  it('horse falls and riderless horse fades', () => {
    expect(horseFallsAt(0.175, 1).rot).toBeCloseTo(-0.55 * Math.sin(Math.PI / 4), 2);
    expect(horseFallsAt(1, 1).done).toBe(true);
    expect(riderlessAt(2.0, [1, 0]).alpha).toBeCloseTo(0, 2);
    expect(riderlessAt(0.2, [1, 0]).alpha).toBe(1);
    expect(riderlessAt(1.5, [1, 0]).dx).toBeGreaterThan(0);
  });
  it('animKind', () => {
    expect(['horse-falls', 'rider-falls']).toContain(animKind('musket', 'cavalry', 3, 'u1'));
    expect(animKind('musket', 'infantry', 3, 'u1')).toBe('topple');
    expect(animKind('bayonet', 'infantry', 3, 'u1')).toBe('topple');
    expect(animKind('roundshot', 'infantry', 3, 'u1')).toBe('knock');
    expect(animKind('canister', 'artillery', 3, 'u1')).toBe('knock');
    expect(animKind('sabre', 'cavalry', 3, 'u1')).toBe(animKind('sabre', 'cavalry', 3, 'u1'));
  });
  it('done frames equal the static body', () => {
    const body = { dx: 0, dy: 0, dz: 0, rot: 0, scaleY: 1, sprite: 'fallen', alpha: 1, done: true };
    for (const d of [1, -1] as const) {
      for (const fw of [true, false]) expect(toppleAt(ANIM_MAX_SECONDS, d, fw)).toEqual(body);
      expect(horseFallsAt(ANIM_MAX_SECONDS, d)).toEqual(body);
    }
    for (const [v, vz] of [[[10, 2], 12], [[-30, 20], 8], [[0, 0], 15], [[5, 5], 0]] as [[number, number], number][]) {
      expect(knockAt(ANIM_MAX_SECONDS, v, vz, 7)).toEqual(body);
      for (let t = 0; t < 1.5; t += 0.01) expect(Math.hypot(knockAt(t, v, vz, 7).dx, knockAt(t, v, vz, 7).dy)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
  it('riderless never moves toward the enemy', () => {
    for (let t = 0; t <= 2.5; t += 0.01) {
      const f = riderlessAt(t, [1, 0]);
      expect(f.dx).toBeGreaterThanOrEqual(0);
      if (t <= 0.45) expect(f.dx).toBe(0);
    }
  });
  it('all frames finite', () => {
    for (let t = 0; t <= ANIM_MAX_SECONDS; t += 0.01) {
      for (const f of [toppleAt(t, -1, false), knockAt(t, [5, -3], 12, -9), horseFallsAt(t, -1), riderlessAt(t, [0, -1])]) {
        for (const k of ['dx', 'dy', 'dz', 'rot', 'scaleY', 'alpha'] as const) expect(Number.isFinite(f[k])).toBe(true);
      }
    }
  });
});
