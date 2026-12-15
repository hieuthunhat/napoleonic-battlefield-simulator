import { describe, expect, it } from 'vitest';
import type { BattleMeta } from '../../src/data/schema';
import { buildTimeline, clockText, dateText, toMinutes } from '../../src/sim/time';

const mk = (segments: { start: string; end: string }[]) =>
  ({
    start: segments[0]!.start,
    end: segments[segments.length - 1]!.end,
    segments,
  }) as BattleMeta;

const single = mk([{ start: '1815-06-18T11:00', end: '1815-06-18T20:00' }]);
const multi = mk([
  { start: '1813-10-16T08:00', end: '1813-10-16T18:00' },
  { start: '1813-10-17T08:00', end: '1813-10-17T12:00' },
  { start: '1813-10-18T08:00', end: '1813-10-18T20:00' },
]);

describe('time model', () => {
  it('toMinutes is minutes since start', () => {
    expect(toMinutes(single, '1815-06-18T12:30')).toBe(90);
    expect(toMinutes(single, '1815-06-18T10:00')).toBe(-60);
  });

  it('single segment: toBattle is identity, length = end-start', () => {
    const tl = buildTimeline(single);
    expect(tl.length).toBe(540);
    expect(tl.toBattle(100)).toBe(100);
    expect(tl.toBattle(-5)).toBe(0);
    expect(tl.toBattle(9999)).toBe(540);
    expect(tl.gaps).toEqual([]);
  });

  it('two segments with a night: toBattle skips the gap, one marker', () => {
    const meta = mk([
      { start: '1813-10-16T08:00', end: '1813-10-16T18:00' },
      { start: '1813-10-17T08:00', end: '1813-10-17T12:00' },
    ]);
    const tl = buildTimeline(meta);
    expect(tl.length).toBe(600 + 240);
    expect(tl.toBattle(599)).toBe(599);
    expect(tl.toBattle(600)).toBe(1440); // start of day 2
    expect(tl.toBattle(660)).toBe(1500);
    expect(tl.gaps).toHaveLength(1);
    expect(tl.gaps[0]!.at).toBe(600);
    expect(tl.gaps[0]!.label).toBe('Night 16–17 Oct');
    expect(tl.toPlayable(tl.toBattle(700))).toBe(700);
  });

  it('toPlayable(minute inside a gap) clamps to the start of the next segment', () => {
    const tl = buildTimeline(multi);
    expect(tl.toPlayable(700)).toBe(600); // 19:40 on day 1 (night)
    expect(tl.toPlayable(-10)).toBe(0);
    expect(tl.toPlayable(1e9)).toBe(tl.length);
    expect(tl.gaps.map((g) => g.at)).toEqual([600, 840]);
  });

  it('clockText single-day omits the date, multi-day includes it', () => {
    expect(clockText(single, 330)).toBe('16:30');
    expect(clockText(single, 0)).toBe('11:00');
    expect(clockText(single, 330.9)).toBe('16:30');
    expect(clockText(multi, toMinutes(multi, '1813-10-18T16:30'))).toBe('18 Oct 16:30');
  });

  it('dateText follows the playback day on multi-day battles, else is meta.date', () => {
    expect(dateText({ ...single, date: '1815-06-18' }, 330)).toBe('1815-06-18');
    const m = { ...multi, date: '1813-10-16' };
    expect(dateText(m, 0)).toBe('1813-10-16');
    expect(dateText(m, toMinutes(m, '1813-10-16T23:59'))).toBe('1813-10-16');
    expect(dateText(m, toMinutes(m, '1813-10-17T00:00'))).toBe('1813-10-17');
    expect(dateText(m, toMinutes(m, '1813-10-18T16:30'))).toBe('1813-10-18');
  });

  it('Leipzig: four segments with 6-hour nights; a 17→18 night minute clamps to the 18 Oct start', () => {
    const leipzig = mk([
      { start: '1813-10-16T07:00', end: '1813-10-16T23:00' },
      { start: '1813-10-17T05:00', end: '1813-10-17T23:00' },
      { start: '1813-10-18T05:00', end: '1813-10-18T23:00' },
      { start: '1813-10-19T05:00', end: '1813-10-19T14:00' },
    ]);
    const tl = buildTimeline(leipzig);
    expect(tl.length).toBe(960 + 1080 + 1080 + 540);
    expect(tl.gaps.map((g) => g.label)).toEqual(['Night 16–17 Oct', 'Night 17–18 Oct', 'Night 18–19 Oct']);
    const night = toMinutes(leipzig, '1813-10-18T02:00');
    const day3 = toMinutes(leipzig, '1813-10-18T05:00');
    const p = tl.toPlayable(night);
    expect(p).toBe(960 + 1080);
    expect(p).toBe(tl.gaps[1]!.at);
    expect(tl.toBattle(p)).toBe(day3);
    expect(clockText(leipzig, tl.toBattle(p))).toBe('18 Oct 05:00');
    // late on the 17th, before midnight, also lands on the 18th
    expect(clockText(leipzig, tl.toBattle(tl.toPlayable(toMinutes(leipzig, '1813-10-17T23:30'))))).toBe('18 Oct 05:00');
  });
});
