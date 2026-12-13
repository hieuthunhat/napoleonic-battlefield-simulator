import { describe, expect, it } from 'vitest';
import { farThreshold, lodFor } from '../../src/sim/lod';

describe('lodFor', () => {
  it('thresholds and hysteresis', () => {
    expect(lodFor(20)).toBe('far');
    expect(lodFor(12.01)).toBe('far');
    expect(lodFor(12)).toBe('mid');
    expect(lodFor(4)).toBe('mid');
    expect(lodFor(3.99)).toBe('near');
    // leaving near needs > 4.4
    expect(lodFor(4.3, 'near')).toBe('near');
    expect(lodFor(4.5, 'near')).toBe('mid');
    // leaving mid for near needs < 3.6
    expect(lodFor(3.8, 'mid')).toBe('mid');
    expect(lodFor(3.5, 'mid')).toBe('near');
    // mid <-> far at 12: leave mid for far > 13.2, far for mid < 10.8
    expect(lodFor(12.5, 'mid')).toBe('mid');
    expect(lodFor(13.3, 'mid')).toBe('far');
    expect(lodFor(11.5, 'far')).toBe('far');
    expect(lodFor(10.7, 'far')).toBe('mid');
    // big jumps still resolve
    expect(lodFor(1, 'far')).toBe('near');
    expect(lodFor(30, 'near')).toBe('far');
  });
});

describe('farThreshold (R36: derived from the whole-map fit scale)', () => {
  it('fit / 1.25, clamped to [6, 12]; absent fit → 12', () => {
    expect(farThreshold()).toBe(12);
    expect(farThreshold(7.5)).toBe(6);
    expect(farThreshold(10)).toBe(8);
    expect(farThreshold(100)).toBe(12);
    expect(farThreshold(1.25)).toBe(6);
  });

  it('Waterloo-sized fit (7.54 m/px): the fit view is the division tier, near stays at 4', () => {
    const fit = 7.54;
    const far = farThreshold(fit);
    expect(lodFor(fit, undefined, far)).toBe('far');
    for (const prev of ['near', 'mid', 'far'] as const) expect(lodFor(fit, prev, far)).toBe('far');
    expect(lodFor(5, 'mid', far)).toBe('mid');
    expect(lodFor(3.5, 'mid', far)).toBe('near');
    expect(lodFor(4.3, 'near', far)).toBe('near');
  });

  it('large maps keep the absolute 12 m/px threshold', () => {
    const far = farThreshold(40);
    expect(lodFor(12.5, 'mid', far)).toBe('mid');
    expect(lodFor(13.3, 'mid', far)).toBe('far');
  });
});
