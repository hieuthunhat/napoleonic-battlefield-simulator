import { describe, expect, it } from 'vitest';
import { GENERALS, generalSprite, genericGeneralKey, lyingHorse, rearingHorseman, riderlessHorse } from '../../src/render/generalArt';

const has = (s: { px: (string | null)[] }, c: string) => s.px.includes(c);
const count = (s: { px: (string | null)[] }) => s.px.filter((c) => c !== null).length;

describe('generalArt', () => {
  it('Napoleon: grey coat, grey horse, no sabre', () => {
    const s = generalSprite(GENERALS.napoleon, 'stand');
    expect(has(s, '#8e8c84')).toBe(true);
    expect(has(s, '#d8d6d0')).toBe(true);
    expect(has(s, '#b4bac2')).toBe(false);
  });
  it('every general renders in three poses', () => {
    for (const [id, g] of Object.entries(GENERALS)) for (const pose of ['stand', 'walk0', 'walk1'] as const) {
      const s = generalSprite(g, pose);
      expect(s.w, `${id} ${pose}`).toBeGreaterThanOrEqual(18);
      expect(s.h, `${id} ${pose}`).toBeGreaterThanOrEqual(18);
    }
  });
  it('has the required keys', () => {
    for (const k of ['fr-general', 'br-general', 'pr-general', 'ru-general', 'au-general', 'pr-adc', 'ru-adc', 'au-adc', 'barclay', 'bagration', 'bernadotte']) expect(GENERALS[k]).toBeTruthy();
  });
  it('riderless horse has no rider skin', () => {
    expect(has(riderlessHorse('#5a3a1e', 'stand'), '#e9bf98')).toBe(false);
  });
  it('lying horse is at most half the standing height', () => {
    expect(lyingHorse('#5a3a1e').h).toBeLessThanOrEqual(riderlessHorse('#5a3a1e', 'stand').h * 0.5 + 2);
  });
  it('maps uniforms to generic generals', () => {
    expect(genericGeneralKey('kgl-light')).toBe('br-general');
    expect(genericGeneralKey('fr-line')).toBe('fr-general');
    expect(genericGeneralKey('pr-landwehr')).toBe('pr-general');
    expect(genericGeneralKey('ru-jager')).toBe('ru-general');
    expect(genericGeneralKey('au-line')).toBe('au-general');
    expect(genericGeneralKey('weird')).toBe('fr-general');
  });
  it('rearing rotation keeps pixel count', () => {
    const s = generalSprite(GENERALS.ney, 'stand');
    const r = rearingHorseman(s, 4, -0.5);
    expect(count(r)).toBeGreaterThan(count(s) * 0.85);
    expect(count(r)).toBeLessThan(count(s) * 1.15);
  });
});
