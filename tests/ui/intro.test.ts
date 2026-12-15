// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { introSlides, renderIntro, shouldShowIntro } from '../../src/ui/intro';
import { PAINTINGS } from '../../src/ui/paintings';

const store = (v: string | null) => ({ getItem: () => v });

describe('title screen', () => {
  it('shows once per session, or when forced with ?intro', () => {
    expect(shouldShowIntro('', store(null))).toBe(true);
    expect(shouldShowIntro('', store('1'))).toBe(false);
    expect(shouldShowIntro('?intro', store('1'))).toBe(true);
    expect(shouldShowIntro('', null)).toBe(true);
  });

  it('runs the slideshow over every painting, battle paintings first', () => {
    const s = introSlides();
    expect(s).toHaveLength(PAINTINGS.length);
    expect(s[0]!.battle).toBeDefined();
    expect(s.at(-1)!.battle).toBeUndefined();
  });

  it('lists battles by date and starts once on a key press, then removes itself', () => {
    vi.useFakeTimers();
    const onStart = vi.fn();
    const el = renderIntro('.', [{ name: 'Waterloo', date: '1815-06-18' }, { name: 'Austerlitz', date: '1805-12-02' }], onStart);
    document.body.append(el);
    expect(el.querySelector('.intro-battles')!.textContent).toBe('Austerlitz 1805 · Waterloo 1815');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    el.click();
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('intro.seen')).toBe('1');
    vi.advanceTimersByTime(1000);
    expect(document.body.contains(el)).toBe(false);
    vi.clearAllTimers();
    vi.useRealTimers();
  });
});
