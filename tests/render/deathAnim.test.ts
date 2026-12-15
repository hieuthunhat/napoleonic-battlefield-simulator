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
  it('all frames finite', () => {
    for (let t = 0; t <= ANIM_MAX_SECONDS; t += 0.01) {
      for (const f of [toppleAt(t, -1, false), knockAt(t, [5, -3], 12, -9), horseFallsAt(t, -1), riderlessAt(t, [0, -1])]) {
        for (const k of ['dx', 'dy', 'dz', 'rot', 'scaleY', 'alpha'] as const) expect(Number.isFinite(f[k])).toBe(true);
      }
    }
  });
});
