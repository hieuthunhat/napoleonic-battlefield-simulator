import { describe, expect, it } from 'vitest';
import { lodFor } from '../../src/sim/lod';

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
