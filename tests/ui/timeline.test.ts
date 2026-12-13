// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { BattleMeta } from '../../src/data/schema';
import { buildTimeline } from '../../src/sim/time';
import { TimelineBar } from '../../src/ui/timeline';

// Two days: 10:00-12:00 on the 16th, 08:00-10:00 on the 18th (playable length 240).
const meta = {
  id: 't', name: 'T', date: '1813-10-16', belligerents: [],
  start: '1813-10-16T10:00', end: '1813-10-18T10:00',
  segments: [
    { start: '1813-10-16T10:00', end: '1813-10-16T12:00' },
    { start: '1813-10-18T08:00', end: '1813-10-18T10:00' },
  ],
  extent: { widthM: 1000, heightM: 1000, utmZone: 33, originLatLon: [51, 12] },
  outcome: '', sources: [],
} as BattleMeta;
const tl = buildTimeline(meta);
const DAY2 = 46 * 60; // battle-minute of 18 Oct 08:00

let bar: TimelineBar | undefined;
afterEach(() => bar?.destroy());

function mk(events = [5, 10, 25, DAY2 + 30]) {
  bar = new TimelineBar(meta, tl, events);
  document.body.replaceChildren(bar.el);
  return bar;
}
const key = (code: string, k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true }));

describe('TimelineBar', () => {
  it('Space toggles play', () => {
    const b = mk();
    expect(b.playing).toBe(false);
    key('Space', ' ');
    expect(b.playing).toBe(true);
    expect(b.el.querySelector('[data-role="play"]')!.textContent).toBe('⏸');
    key('Space', ' ');
    expect(b.playing).toBe(false);
    expect(b.el.querySelector('[data-role="play"]')!.textContent).toBe('▶');
  });

  it('Space is ignored while typing in a text input', () => {
    const b = mk();
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    expect(b.playing).toBe(false);
  });

  it('Space is ignored while a dialog is open', () => {
    const b = mk();
    const dlg = document.createElement('dialog');
    dlg.setAttribute('open', '');
    document.body.append(dlg);
    const e = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    window.dispatchEvent(e);
    expect(b.playing).toBe(false);
    expect(e.defaultPrevented).toBe(false);
  });

  it('a normal Space press calls preventDefault', () => {
    const b = mk();
    const e = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    window.dispatchEvent(e);
    expect(b.playing).toBe(true);
    expect(e.defaultPrevented).toBe(true);
  });

  it('next event jumps to the first event after now', () => {
    const b = mk();
    b.seek(10);
    b.scrubbed = false;
    (b.el.querySelector('[data-role="next"]') as HTMLButtonElement).click();
    expect(b.m).toBe(25);
    expect(b.scrubbed).toBe(true);
    key('KeyN', 'n');
    expect(b.m).toBe(DAY2 + 30);
    key('KeyN', 'n'); // no later event: stays put
    expect(b.m).toBe(DAY2 + 30);
  });

  it('the scrubber value maps through Timeline.toBattle', () => {
    const b = mk();
    const scrub = b.el.querySelector('input[type="range"]') as HTMLInputElement;
    expect(Number(scrub.max)).toBe(tl.length);
    scrub.value = '150';
    scrub.dispatchEvent(new Event('input', { bubbles: true }));
    expect(b.m).toBe(tl.toBattle(150));
    expect(b.m).toBe(DAY2 + 30);
    expect(b.scrubbed).toBe(true);
    expect(b.el.textContent).toContain('18 Oct 08:30');
  });

  it('plays at the chosen speed in playable minutes, across the night gap', () => {
    const b = mk();
    b.seek(115);
    const speed = b.el.querySelector('select') as HTMLSelectElement;
    expect(speed.value).toBe('1');
    speed.value = '4';
    speed.dispatchEvent(new Event('change'));
    b.togglePlay();
    b.tick(2.5); // 10 playable minutes: 5 before the gap, 5 after
    expect(b.m).toBe(DAY2 + 5);
  });
});
