/**
 * Pure arranging and scheduling math for the chiptune marches (no Web Audio here, so it is unit-tested).
 * The arrangement is the one approved in docs/superpowers/specs/2026-12-15-marches-spike.html: pulse lead,
 * a square harmony a diatonic third below, triangle bass on root/fifth of a guessed chord (I/V/IV/ii/vi),
 * noise snare + pitched kick, and a small roll on the last beat of each bar.
 */
import type { Note, TimeSig, Tune } from './tunes';

export type Chord = 'I' | 'V' | 'IV' | 'ii' | 'vi';
/** Chord tones as semitones above the tonic: root, third, fifth. */
export const CHORD_TONES: Record<Chord, [number, number, number]> = {
  I: [0, 4, 7],
  V: [7, 11, 2],
  IV: [5, 9, 0],
  ii: [2, 5, 9],
  vi: [9, 0, 4],
};
const CHORDS: Chord[] = ['I', 'V', 'IV', 'ii', 'vi'];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const EPS = 1e-6;

export interface Beat {
  /** Start, in quarter notes from the tune start. */
  t: number;
  /** Length in quarter notes (1.5 for compound metres like 6/8). */
  len: number;
  /** Index of the beat within its bar. */
  inBar: number;
  perBar: number;
}

export const midiToHz = (n: number): number => 440 * 2 ** ((n - 69) / 12);

/** Tune length in quarter notes: the end of the last note, rounded up to a whole beat. */
export function tuneEnd(notes: Note[]): number {
  let end = 0;
  for (const [s, d] of notes) end = Math.max(end, s + d);
  return Math.ceil(end);
}

/** Beat grid from the time signatures (compound metres beat in dotted quarters). */
export function beatGrid(sigs: TimeSig[], end: number): Beat[] {
  const beats: Beat[] = [];
  const list: TimeSig[] = sigs.length ? sigs : [[0, 4, 4]];
  for (let i = 0; i < list.length; i++) {
    const [s, num, den] = list[i]!;
    const e = i + 1 < list.length ? list[i + 1]![0] : end;
    const compound = den === 8 && num % 3 === 0;
    const bl = compound ? 1.5 : 4 / den;
    const bar = (num * 4) / den;
    for (let t = s; t < e - EPS; t += bl) {
      beats.push({ t, len: bl, inBar: Math.round(((t - s) % bar) / bl), perBar: Math.round(bar / bl) });
    }
  }
  return beats;
}

/**
 * Guess the chord under one beat: each candidate scores the duration of melody notes sounding in the beat
 * that are chord tones (double weight for a note struck on the beat); ties go to I.
 */
export function guessChord(tonic: number, notes: Note[], beat: Beat): Chord {
  let best: Chord = 'I';
  let bestScore = -1;
  for (const k of CHORDS) {
    let score = k === 'I' ? 0.01 : 0;
    for (const [st, d, n] of notes) {
      if (!(st < beat.t + beat.len && st + d > beat.t)) continue;
      if (CHORD_TONES[k].some((c) => (tonic + c) % 12 === n % 12)) score += d * (Math.abs(st - beat.t) < EPS ? 2 : 1);
    }
    if (score > bestScore) {
      bestScore = score;
      best = k;
    }
  }
  return best;
}

/** The diatonic note a third below `n` in the major key of `tonic`, or null when `n` is not in the scale. */
export function thirdBelow(tonic: number, n: number): number | null {
  const scale = MAJOR.map((x) => (tonic + x) % 12);
  const i = scale.indexOf(n % 12);
  if (i < 0) return null;
  const target = scale[(i + 5) % 7]!;
  let m = n - 1;
  while (m % 12 !== target) m--;
  return m;
}

/** Bass note (MIDI 36–47) for a chord's root, or its fifth. */
export function bassNote(tonic: number, chord: Chord, fifth: boolean): number {
  const r = (tonic + CHORD_TONES[chord][fifth ? 2 : 0]) % 12;
  return 36 + ((((r - 36) % 12) + 12) % 12);
}

export type SynthKind = 'pulse' | 'square' | 'triangle' | 'kick' | 'noise';
export type VoiceName = 'lead' | 'harmony' | 'bass' | 'drums';

/** One sound of the arrangement. `at`/`beats` are in quarter notes; drum lengths are in seconds. */
export interface SynthEvent {
  at: number;
  voice: VoiceName;
  kind: SynthKind;
  vol: number;
  midi?: number;
  beats?: number;
  secs?: number;
  /** high-pass cutoff for noise, Hz */
  hp?: number;
}

export interface Arrangement {
  /** One pass of the tune, sorted by `at`. */
  events: SynthEvent[];
  /** Length of one pass in quarter notes. */
  loopBeats: number;
}

/** Full arrangement of one pass of the tune (lead, harmony, bass, drums), sorted by start. */
export function arrange(tune: Tune): Arrangement {
  const loopBeats = tuneEnd(tune.notes);
  const ev: SynthEvent[] = [];
  for (const [s, d, n] of tune.notes) {
    ev.push({ at: s, voice: 'lead', kind: 'pulse', midi: n, beats: d, vol: 0.22 });
    if (d >= 0.5) {
      const h = thirdBelow(tune.tonic, n);
      if (h !== null) ev.push({ at: s, voice: 'harmony', kind: 'square', midi: h, beats: d, vol: 0.06 });
    }
  }
  for (const b of beatGrid(tune.sigs, loopBeats)) {
    const ch = guessChord(tune.tonic, tune.notes, b);
    const bl = b.len;
    if (bl > 1) {
      ev.push({ at: b.t, voice: 'bass', kind: 'triangle', midi: bassNote(tune.tonic, ch, false), beats: bl * 0.6, vol: 0.35 });
      ev.push({ at: b.t + (bl * 2) / 3, voice: 'bass', kind: 'triangle', midi: bassNote(tune.tonic, ch, true), beats: bl / 3, vol: 0.3 });
    } else {
      ev.push({ at: b.t, voice: 'bass', kind: 'triangle', midi: bassNote(tune.tonic, ch, b.inBar % 2 === 1), beats: bl * 0.9, vol: 0.35 });
    }
    if (b.inBar === 0) ev.push({ at: b.t, voice: 'drums', kind: 'kick', vol: 0.5, secs: 0.15 });
    else ev.push({ at: b.t, voice: 'drums', kind: 'noise', secs: 0.12, vol: 0.35, hp: 1500 });
    if (bl > 1) ev.push({ at: b.t + (bl * 2) / 3, voice: 'drums', kind: 'noise', secs: 0.06, vol: 0.18, hp: 2500 });
    if (b.inBar === b.perBar - 1) {
      ev.push({ at: b.t + bl * 0.5, voice: 'drums', kind: 'noise', secs: 0.06, vol: 0.18, hp: 2500 });
      ev.push({ at: b.t + bl * 0.75, voice: 'drums', kind: 'noise', secs: 0.06, vol: 0.22, hp: 2500 });
    }
  }
  ev.sort((a, b) => a.at - b.at);
  return { events: ev, loopBeats };
}

// ---------- look-ahead scheduler math ----------

/** Seconds of audio scheduled ahead of the clock. */
export const LOOKAHEAD_S = 0.5;
/** How often the scheduler wakes, ms. */
export const TICK_MS = 100;

/** Position of the scheduler: pass number and index of the next event in that pass. */
export interface Cursor {
  loop: number;
  i: number;
}

/** Seconds per quarter note. */
export const secondsPerBeat = (tempo: number): number => 60 / tempo;

/** Length of the whole tune (all passes), seconds. */
export const tuneSeconds = (a: Arrangement, tempo: number, loops: number): number => loops * a.loopBeats * secondsPerBeat(tempo);

/**
 * The events to schedule now: every event not yet scheduled that starts before `until` (seconds on the audio
 * clock), the tune having started at `t0`. Returns each with its start time, the advanced cursor, and
 * whether the tune has no events left.
 */
export function takeDue(
  a: Arrangement,
  tempo: number,
  loops: number,
  t0: number,
  cursor: Cursor,
  until: number,
): { due: { time: number; ev: SynthEvent }[]; cursor: Cursor; done: boolean } {
  const q = secondsPerBeat(tempo);
  const due: { time: number; ev: SynthEvent }[] = [];
  let { loop, i } = cursor;
  while (loop < loops) {
    if (i >= a.events.length) {
      loop++;
      i = 0;
      continue;
    }
    const ev = a.events[i]!;
    const time = t0 + (loop * a.loopBeats + ev.at) * q;
    if (time >= until) break;
    due.push({ time, ev });
    i++;
  }
  return { due, cursor: { loop, i }, done: loop >= loops };
}
