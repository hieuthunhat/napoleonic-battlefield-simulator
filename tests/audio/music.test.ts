// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { arrange, bassNote, beatGrid, guessChord, LOOKAHEAD_S, takeDue, thirdBelow, tuneEnd, tuneSeconds } from '../../src/audio/arrange';
import { Chiptune } from '../../src/audio/chiptune';
import { battleNations, playlistFor, Shuffle, unitMusic } from '../../src/audio/playlist';
import { TUNES, type Tune } from '../../src/audio/tunes';
import type { OobNode } from '../../src/data/schema';

describe('tunes', () => {
  it('has the nine approved tunes with the tempos tuned by ear', () => {
    expect(TUNES.map((t) => [t.id, t.nation, t.tempo, t.loops])).toEqual([
      ['preobrazhensky', 'russia', 144, 1],
      ['russian-quick-step', 'russia', 132, 2],
      ['la-victoire', 'france', 180, 3],
      ['chanson-oignon', 'france', 168, 3],
      ['british-grenadiers', 'britain', 120, 4],
      ['hohenfriedberger', 'prussia', 132, 2],
      ['yorckscher', 'prussia', 210, 1],
      ['praesentiermarsch', 'prussia', 112, 1],
      ['kaiserhymne', 'austria', 150, 2],
    ]);
    for (const t of TUNES) {
      expect(t.source).toMatch(/^https:\/\/www\.(flutetunes\.com\/tunes\.php\?id=\d+|mutopiaproject\.org)/);
      expect(t.notes.length).toBeGreaterThan(20);
    }
  });
});

describe('beat grid', () => {
  it('beats in quarters for 4/4 and 2/4, halves for 2/2', () => {
    const g = beatGrid([[0, 4, 4]], 8);
    expect(g.map((b) => b.t)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(g.map((b) => b.inBar)).toEqual([0, 1, 2, 3, 0, 1, 2, 3]);
    expect(g[0]!.perBar).toBe(4);
    const h = beatGrid([[0, 2, 2]], 8);
    expect(h.map((b) => [b.t, b.len, b.inBar])).toEqual([[0, 2, 0], [2, 2, 1], [4, 2, 0], [6, 2, 1]]);
  });

  it('compound 6/8 beats in dotted quarters, two per bar', () => {
    const g = beatGrid([[0, 6, 8]], 6);
    expect(g.map((b) => [b.t, b.len, b.inBar, b.perBar])).toEqual([[0, 1.5, 0, 2], [1.5, 1.5, 1, 2], [3, 1.5, 0, 2], [4.5, 1.5, 1, 2]]);
  });

  it('follows a change of time signature (Chanson de l’Oignon: 6/8 then 2/4)', () => {
    const g = beatGrid([[0, 6, 8], [3, 2, 4]], 5);
    expect(g.map((b) => [b.t, b.len, b.inBar])).toEqual([[0, 1.5, 0], [1.5, 1.5, 1], [3, 1, 0], [4, 1, 1]]);
  });

  it('defaults to 4/4 and ends at the last note rounded up', () => {
    expect(beatGrid([], 2).length).toBe(2);
    expect(tuneEnd([[0, 1, 60], [3.5, 0.75, 62]])).toBe(5);
  });
});

describe('chords', () => {
  const C = 60;
  const beat = { t: 0, len: 1, inBar: 0, perBar: 4 };
  it('guesses I, V, IV, ii, vi from the melody', () => {
    expect(guessChord(C, [[0, 1, 64]], beat)).toBe('I'); // E: in I and vi, tie → I
    expect(guessChord(C, [[0, 1, 71]], beat)).toBe('V'); // B
    expect(guessChord(C, [[0, 0.5, 65], [0.5, 0.5, 69]], beat)).toBe('IV'); // F A (in IV and ii, IV first)
    expect(guessChord(C, [[0, 1, 62], [0.5, 0.5, 65]], beat)).toBe('ii'); // D on the beat + F: ii beats V (D only)
    expect(guessChord(C, [[0, 1, 69], [0.5, 0.5, 64]], beat)).toBe('vi'); // A E
  });
  it('defaults to I with no melody, and counts notes held into the beat', () => {
    expect(guessChord(C, [], beat)).toBe('I');
    expect(guessChord(C, [[-1, 2, 67 + 4]], beat)).toBe('V'); // B held over
  });
  it('harmony a diatonic third below; bass root/fifth in the low octave', () => {
    expect(thirdBelow(C, 64)).toBe(60); // E → C
    expect(thirdBelow(C, 60)).toBe(57); // C → A
    expect(thirdBelow(C, 65)).toBe(62); // F → D
    expect(thirdBelow(C, 61)).toBeNull(); // C# not in C major
    expect(bassNote(C, 'I', false)).toBe(36);
    expect(bassNote(C, 'I', true)).toBe(43);
    expect(bassNote(C, 'V', false)).toBe(43);
    expect(bassNote(62, 'IV', false)).toBe(43); // D major IV = G
  });
});

describe('arrangement and scheduler', () => {
  const tune: Tune = {
    id: 't', name: 'T', nation: 'france', credit: '', source: '', tonic: 60, tempo: 120, loops: 2,
    sigs: [[0, 4, 4]], notes: [[0, 1, 64], [1, 1, 65], [2, 2, 67]],
  };
  const a = arrange(tune);

  it('arranges lead, harmony, bass, drums with a roll on the last beat of the bar', () => {
    expect(a.loopBeats).toBe(4);
    const by = (v: string): number => a.events.filter((e) => e.voice === v).length;
    expect(by('lead')).toBe(3);
    expect(by('harmony')).toBe(3);
    expect(by('bass')).toBe(4);
    expect(a.events.filter((e) => e.kind === 'kick').map((e) => e.at)).toEqual([0]);
    expect(a.events.filter((e) => e.kind === 'noise').map((e) => e.at)).toEqual([1, 2, 3, 3.5, 3.75]);
    for (let i = 1; i < a.events.length; i++) expect(a.events[i]!.at).toBeGreaterThanOrEqual(a.events[i - 1]!.at);
  });

  it('takes only the events inside the look-ahead window, across loops, then reports done', () => {
    // 120 bpm → 0.5 s per beat; tune is 4 beats × 2 loops = 4 s
    expect(tuneSeconds(a, 120, 2)).toBe(4);
    const t0 = 10;
    let r = takeDue(a, 120, 2, t0, { loop: 0, i: 0 }, t0 + LOOKAHEAD_S);
    expect(r.due.every((d) => d.time < t0 + 0.5)).toBe(true);
    expect(r.due.map((d) => d.ev.at)).toEqual(a.events.filter((e) => e.at < 1).map((e) => e.at));
    expect(r.done).toBe(false);
    // nothing new until the window moves
    expect(takeDue(a, 120, 2, t0, r.cursor, t0 + LOOKAHEAD_S).due).toEqual([]);
    r = takeDue(a, 120, 2, t0, r.cursor, t0 + 2.1); // into the second loop
    expect(r.cursor.loop).toBe(1);
    expect(r.due.at(-1)!.time).toBeCloseTo(t0 + 2, 6);
    r = takeDue(a, 120, 2, t0, r.cursor, t0 + 100);
    expect(r.done).toBe(true);
    expect(r.due.at(-1)!.time).toBeLessThan(t0 + 4);
  });

  it('schedules every event exactly once whatever the tick spacing', () => {
    let cursor = { loop: 0, i: 0 };
    let n = 0;
    for (let now = 0; now < 6; now += 0.1) {
      const r = takeDue(a, 120, 2, 0, cursor, now + LOOKAHEAD_S);
      n += r.due.length;
      cursor = r.cursor;
    }
    expect(n).toBe(a.events.length * 2);
  });
});

describe('playlist', () => {
  const leaf = (side: string, nation: string, uniform: string, men: number): OobNode =>
    ({ id: `${side}-${nation}-${uniform}`, name: '', nation, side, arm: 'infantry', uniform, men, sourceRefs: [] });

  it('maps contingents to music nations', () => {
    for (const n of ["King's German Legion", 'Hanover', 'Brunswick', 'Netherlands', 'Nassau', 'Anglo-Allied', 'Britain']) {
      expect(unitMusic(n, 'x')).toBe('britain');
    }
    expect(unitMusic('Sweden', 'swe')).toBe('none');
    expect(unitMusic('Saxony', 'saxon')).toBeNull();
    expect(unitMusic('Portugal (Portuguese Legion)', 'au-grenz')).toBeNull(); // not Austrian despite the coat
    expect(unitMusic('', 'cossack')).toBe('russia');
  });

  it('minor allies follow their side; Sweden adds nothing; a small detachment does not add its nation', () => {
    const oob = [
      { ...leaf('fr', 'France', 'fr-line', 0), children: [leaf('fr', 'France', 'fr-line', 9000), leaf('fr', 'Saxony', 'saxon', 3000), leaf('fr', 'Württemberg, Prussia and Poland', 'pr-cav', 500)] },
      leaf('sw', 'Sweden', 'swe', 8000),
      leaf('sw', 'Britain', 'br-artillery', 200),
    ];
    expect(battleNations(oob)).toEqual(['france']);
  });

  it('a second major nation with a big share of its side is added', () => {
    expect(battleNations([leaf('co', 'Russia', 'ru', 6000), leaf('co', 'Prussia', 'pr', 4000)])).toEqual(['prussia', 'russia']);
  });

  const nationsOf = (battle: string): string[] =>
    battleNations(JSON.parse(readFileSync(resolve(__dirname, `../../public/battles/${battle}/oob.json`), 'utf8')) as OobNode[]);
  it('picks the nations of each battle', () => {
    expect(nationsOf('waterloo')).toEqual(['france', 'britain', 'prussia']);
    expect(nationsOf('austerlitz')).toEqual(['france', 'russia', 'austria']);
    expect(nationsOf('borodino')).toEqual(['france', 'russia']);
    expect(nationsOf('leipzig')).toEqual(['france', 'prussia', 'russia', 'austria']);
  });

  it('leaves out tunes later than the battle (but never leaves a nation silent)', () => {
    const ids = (ns: Parameters<typeof playlistFor>[1], y?: number): string[] => playlistFor(TUNES, ns, y).map((t) => t.id);
    expect(ids(['prussia'], 1815)).toEqual(['hohenfriedberger', 'yorckscher', 'praesentiermarsch']);
    expect(ids(['prussia'], 1805)).toEqual(['hohenfriedberger', 'praesentiermarsch']);
    expect(ids(['prussia'])).toEqual(['hohenfriedberger', 'yorckscher', 'praesentiermarsch']);
    expect(ids(['austria', 'britain'], 1805)).toEqual(['kaiserhymne', 'british-grenadiers']);
    const late = TUNES.filter((t) => t.id === 'praesentiermarsch');
    expect(playlistFor(late, ['prussia'], 1800).length).toBe(1);
  });

  it('shuffle plays each tune once per round and never repeats back to back', () => {
    let seed = 1;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const pool = TUNES.slice(0, 4);
    const s = new Shuffle(pool, rand);
    const seq = Array.from({ length: 400 }, () => s.next()!.id);
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
    for (let r = 0; r < 100; r++) expect(new Set(seq.slice(r * 4, r * 4 + 4)).size).toBe(4);
    const one = new Shuffle(TUNES.slice(0, 1), rand);
    expect([one.next()!.id, one.next()!.id]).toEqual(['preobrazhensky', 'preobrazhensky']);
    expect(new Shuffle([], rand).next()).toBeNull();
  });
});

describe('Chiptune with a stubbed AudioContext', () => {
  afterEach(() => vi.useRealTimers());

  function fakeContext() {
    const starts: number[] = [];
    const param = () => ({ value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
    const node = (): Record<string, unknown> => {
      const n: Record<string, unknown> = {
        gain: param(), frequency: param(), type: '', buffer: null,
        connect: (x: unknown) => x, disconnect: vi.fn(), setPeriodicWave: vi.fn(),
        start: (t: number) => starts.push(t), stop: vi.fn(),
      };
      return n;
    };
    const ctx = {
      currentTime: 0, state: 'running', sampleRate: 8000, destination: node(),
      createGain: node, createOscillator: node, createBufferSource: node, createBiquadFilter: node,
      createPeriodicWave: () => ({}),
      createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
      resume: vi.fn(async () => {}), suspend: vi.fn(async () => {}), close: vi.fn(async () => {}),
    };
    return { ctx, starts };
  }

  it('schedules ahead in small windows and ends after the last loop', () => {
    vi.useFakeTimers();
    const { ctx, starts } = fakeContext();
    const p = new Chiptune(() => ctx as unknown as AudioContext);
    const tune = TUNES.find((t) => t.id === 'british-grenadiers')!;
    const ended = vi.fn();
    p.onEnded = ended;
    p.play(tune);
    const first = starts.length;
    expect(first).toBeGreaterThan(0);
    expect(Math.max(...starts)).toBeLessThan(LOOKAHEAD_S + 1e-9);
    const total = arrange(tune).events.length * tune.loops;
    expect(first).toBeLessThan(total / 4);
    const dur = tuneSeconds(arrange(tune), tune.tempo, tune.loops);
    for (let t = 0; t < dur + 1; t += 0.1) {
      ctx.currentTime = t;
      vi.advanceTimersByTime(100);
    }
    expect(p.scheduled).toBe(total);
    expect(ended).toHaveBeenCalledTimes(1);
    p.dispose();
  });

  it('suspends while the tab is hidden', () => {
    const { ctx } = fakeContext();
    const p = new Chiptune(() => ctx as unknown as AudioContext);
    p.play(TUNES[0]!);
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.suspend).toHaveBeenCalled();
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.resume).toHaveBeenCalled();
    p.dispose();
  });
});
