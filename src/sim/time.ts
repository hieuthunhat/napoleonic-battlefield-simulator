import type { BattleMeta } from '../data/schema';
import { parseLocalIso } from '../data/isoTime';

const MIN = 60000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface Timeline {
  /** Playable minutes, nights removed. */
  length: number;
  /** Playable position -> battle-minutes since meta.start (clamped). */
  toBattle(p: number): number;
  /** Battle-minutes -> playable position (night minutes clamp to next segment start). */
  toPlayable(m: number): number;
  gaps: { at: number; label: string }[];
}

/** Minutes since meta.start (may be fractional or negative). */
export function toMinutes(meta: BattleMeta, iso: string): number {
  return (parseLocalIso(iso) - parseLocalIso(meta.start)) / MIN;
}

const pad = (n: number) => String(n).padStart(2, '0');

const multiDay = (meta: BattleMeta): boolean =>
  new Set(meta.segments.flatMap((s) => [s.start, s.end].map((t) => new Date(parseLocalIso(t)).toISOString().slice(0, 10))))
    .size > 1;

/** Wall-clock text for a battle-minute. Multi-day battles include the date. */
export function clockText(meta: BattleMeta, m: number): string {
  const d = new Date(parseLocalIso(meta.start) + Math.floor(m) * MIN);
  const hm = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  if (!multiDay(meta)) return hm;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${hm}`;
}

/** The top bar's date: the day of battle-minute m for multi-day battles, else meta.date. */
export function dateText(meta: BattleMeta, m: number): string {
  if (!multiDay(meta)) return meta.date;
  return new Date(parseLocalIso(meta.start) + Math.floor(m) * MIN).toISOString().slice(0, 10);
}

export function buildTimeline(meta: BattleMeta): Timeline {
  let acc = 0;
  const segs = meta.segments.map((s) => {
    const bStart = toMinutes(meta, s.start);
    const dur = toMinutes(meta, s.end) - bStart;
    const seg = { bStart, dur, pStart: acc };
    acc += dur;
    return seg;
  });
  const length = acc;

  const gaps = meta.segments.slice(1).map((s, i) => {
    const prev = new Date(parseLocalIso(meta.segments[i]!.end));
    const next = new Date(parseLocalIso(s.start));
    return {
      at: segs[i + 1]!.pStart,
      label: `Night ${prev.getUTCDate()}–${next.getUTCDate()} ${MONTHS[next.getUTCMonth()]}`,
    };
  });

  return {
    length,
    gaps,
    toBattle(p) {
      const c = Math.min(Math.max(p, 0), length);
      let i = segs.length - 1;
      while (i > 0 && c < segs[i]!.pStart) i--;
      const s = segs[i]!;
      return s.bStart + (c - s.pStart);
    },
    toPlayable(m) {
      for (const s of segs) {
        if (m < s.bStart) return s.pStart; // before first segment, or in a night gap
        if (m <= s.bStart + s.dur) return s.pStart + (m - s.bStart);
      }
      return length;
    },
  };
}
