import { describe, expect, it } from 'vitest';
import { generalLabelRiders, labelFontSize, labelKindShown, placeLabels, shortName, TextSizeCache, type LabelCandidate, type LabelKind } from '../../src/render/labels';

const c = (key: string, kind: LabelKind, men: number, x0: number, y0: number, w = 40, h = 12): LabelCandidate =>
  ({ key, kind, men, x0, y0, x1: x0 + w, y1: y0 + h });

describe('labels', () => {
  it('shortName strips a trailing parenthesised part only', () => {
    expect(shortName('1st Brigade (1er, 2e Chevau-légers lanciers)')).toBe('1st Brigade');
    expect(shortName('1st (Household) Brigade (1st & 2nd Life Guards, Royal Horse Guards)')).toBe('1st (Household) Brigade');
    expect(shortName('V (Polish) Corps')).toBe('V (Polish) Corps');
    expect(shortName('Hougoumont garrison')).toBe('Hougoumont garrison');
    expect(shortName('(unnamed)')).toBe('(unnamed)');
  });

  it('font size follows the short side of the view, clamped to 10..13', () => {
    expect(labelFontSize(1920, 1080)).toBe(13);
    expect(labelFontSize(800, 770)).toBe(11);
    expect(labelFontSize(400, 300)).toBe(10);
  });

  it('rejects a label that overlaps (with padding) one already placed', () => {
    const placed = placeLabels([
      c('a', 'leaf', 500, 0, 0),
      c('b', 'leaf', 400, 20, 5), // overlaps a
      c('c', 'leaf', 300, 41, 0), // 1 px gap: inside the 2 px padding
      c('d', 'leaf', 200, 43, 0), // 3 px gap: clear
    ]);
    expect([...placed].sort()).toEqual(['a', 'd']);
  });

  it('respects priority: place > division > brigade > leaf, then more men', () => {
    const at = (key: string, kind: LabelKind, men: number) => c(key, kind, men, 0, 0);
    expect([...placeLabels([at('leaf', 'leaf', 9000), at('bde', 'brigade', 10), at('div', 'division', 5)])]).toEqual(['div']);
    expect([...placeLabels([at('bde', 'brigade', 10), at('place', 'place', 0), at('div', 'division', 5)])]).toEqual(['place']);
    expect([...placeLabels([at('small', 'brigade', 100), at('big', 'brigade', 3000)])]).toEqual(['big']);
    expect([...placeLabels([at('first', 'leaf', 100), at('second', 'leaf', 100)])]).toEqual(['first']);
  });

  it('always shows the selection, which then blocks lower priorities', () => {
    const placed = placeLabels([c('place', 'place', 0, 0, 0), c('div', 'division', 9000, 10, 0), c('sel', 'selected', 1, 5, 2)]);
    expect(placed.has('sel')).toBe(true);
    expect(placed.has('place')).toBe(false);
    expect(placed.has('div')).toBe(false);
  });

  it('ranks a general above a division but below the selection', () => {
    const at = (key: string, kind: LabelKind, men: number) => c(key, kind, men, 0, 0);
    expect([...placeLabels([at('div', 'division', 9000), at('gen', 'general', 0)])]).toEqual(['gen']);
    expect([...placeLabels([at('gen', 'general', 0), at('sel', 'selected', 1)])]).toEqual(['sel']);
  });

  it('caches text sizes per (text, font size)', () => {
    let calls = 0;
    const cache = new TextSizeCache((t, fs) => (calls++, { w: t.length * fs, h: fs }));
    expect(cache.get('abc', 10)).toEqual({ w: 30, h: 10 });
    cache.get('abc', 10);
    expect(calls).toBe(1);
    expect(cache.get('abc', 12).w).toBe(36);
    expect(calls).toBe(2);
  });

  it('labels only named generals, and none when commanders is off or the riders are hidden', () => {
    const rs = [{ general: { name: 'A', id: 'a' } }, {}, { general: { name: 'B', id: 'b' } }];
    expect(generalLabelRiders(rs, true, 1).map((g) => g.general.id)).toEqual(['a', 'b']);
    expect(generalLabelRiders(rs, undefined, 0.2).length).toBe(2);
    expect(generalLabelRiders(rs, false, 1)).toEqual([]);
    expect(generalLabelRiders(rs, true, 0)).toEqual([]);
  });
});

describe('labelKindShown', () => {
  it('"unit names" off hides block labels as well as leaf names; the selection always shows', () => {
    const off = { names: false, places: true };
    expect((['division', 'brigade', 'leaf'] as const).map((k) => labelKindShown(k, off))).toEqual([false, false, false]);
    expect(labelKindShown('selected', off)).toBe(true);
    expect(labelKindShown('place', off)).toBe(true);
    expect(labelKindShown('division', { names: true, places: false })).toBe(true);
    expect(labelKindShown('place', { names: true, places: false })).toBe(false);
    expect(labelKindShown('selected', { names: false, places: false })).toBe(true);
  });
});
