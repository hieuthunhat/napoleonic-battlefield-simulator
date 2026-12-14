/**
 * Which marches play for a battle: the music nations of the armies present, the tunes of those nations
 * that existed by the battle's year, shuffled and repeated without playing the same tune twice in a row.
 */
import type { OobNode } from '../data/schema';
import type { MusicNation, Tune } from './tunes';

/** A unit's own music nation: a major nation, 'none' (no march of its own, e.g. Sweden), or null (a minor
 *  contingent that marches to its side's music). */
export type UnitMusic = MusicNation | 'none' | null;

/** Contingents that share the music of a major nation. Order matters: first match wins. */
const NATION_RULES: [RegExp, UnitMusic][] = [
  [/swed/i, 'none'],
  [/king's german legion|\bkgl\b|hanover|brunswick|netherland|dutch|belgi|nassau|brit|england|english|scot|irish|anglo/i, 'britain'],
  [/prussia/i, 'prussia'],
  [/russia/i, 'russia'],
  [/austria/i, 'austria'],
  [/france|french/i, 'france'],
];

/** Uniform-key prefixes, used only when the nation name says nothing. */
const UNIFORM_RULES: [RegExp, UnitMusic][] = [
  [/^swe/, 'none'],
  [/^(br|kgl|nl|nassau|brunswick)/, 'britain'],
  [/^pr/, 'prussia'],
  [/^(ru|cossack)/, 'russia'],
  [/^au/, 'austria'],
  [/^fr/, 'france'],
];

export function unitMusic(nation: string, uniform: string): UnitMusic {
  for (const [re, m] of NATION_RULES) if (re.test(nation)) return m;
  if (nation.trim()) return null; // a named minor nation (Saxony, Poland, Italy, Westphalia, ...)
  for (const [re, m] of UNIFORM_RULES) if (re.test(uniform)) return m;
  return null;
}

/** A major nation that is not its side's lead still gets its music when it has this share of the side. */
const SECOND_NATION_SHARE = 0.25;

/**
 * Music nations of a battle. Each side marches to its lead nation (the one with most men; minor
 * contingents count for nobody and so follow their side, e.g. Saxons or Poles with France). A side led by
 * 'none' (Sweden) adds nothing. Another major nation on the same side is added only with ≥ 25 % of its men.
 */
export function battleNations(oob: OobNode[]): MusicNation[] {
  const sides = new Map<string, Map<UnitMusic, number>>();
  const walk = (n: OobNode): void => {
    if (n.children?.length) {
      for (const c of n.children) walk(c);
      return;
    }
    const m = unitMusic(n.nation, n.uniform);
    const side = sides.get(n.side) ?? new Map<UnitMusic, number>();
    sides.set(n.side, side);
    side.set(m, (side.get(m) ?? 0) + Math.max(n.men, 1));
  };
  for (const n of oob) walk(n);
  const out = new Set<MusicNation>();
  for (const side of sides.values()) {
    let total = 0;
    let lead: UnitMusic = null;
    let leadMen = -1;
    for (const [m, men] of side) {
      total += men;
      if (m !== null && men > leadMen) {
        lead = m;
        leadMen = men;
      }
    }
    if (lead && lead !== 'none') out.add(lead);
    for (const [m, men] of side) {
      if (m && m !== 'none' && m !== lead && men >= SECOND_NATION_SHARE * total) out.add(m);
    }
  }
  const order: MusicNation[] = ['france', 'britain', 'prussia', 'russia', 'austria'];
  return order.filter((n) => out.has(n));
}

/**
 * The tunes for these nations that are not later than the battle year. A nation whose every tune is later
 * keeps them all (better a late march than silence).
 */
export function playlistFor(tunes: Tune[], nations: MusicNation[], year?: number): Tune[] {
  const out: Tune[] = [];
  for (const n of nations) {
    const mine = tunes.filter((t) => t.nation === n);
    const inPeriod = year === undefined ? mine : mine.filter((t) => t.year === undefined || t.year <= year);
    out.push(...(inPeriod.length ? inPeriod : mine));
  }
  return out;
}

/** Endless shuffle: plays every tune once per round in random order, never the same tune twice in a row. */
export class Shuffle {
  private bag: Tune[] = [];
  private last: Tune | null = null;

  constructor(
    private readonly tunes: Tune[],
    private readonly rand: () => number = Math.random,
  ) {}

  next(): Tune | null {
    if (!this.tunes.length) return null;
    if (!this.bag.length) {
      this.bag = shuffled(this.tunes, this.rand);
      // the round's first tune must not repeat the previous round's last one
      if (this.bag.length > 1 && this.bag[this.bag.length - 1] === this.last) {
        const j = Math.floor(this.rand() * (this.bag.length - 1));
        [this.bag[j], this.bag[this.bag.length - 1]] = [this.bag[this.bag.length - 1]!, this.bag[j]!];
      }
    }
    this.last = this.bag.pop()!;
    return this.last;
  }
}

function shuffled<T>(xs: T[], rand: () => number): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
