/**
 * Chiptune player (Web Audio): plays one arranged tune at a time with a look-ahead scheduler — every
 * TICK_MS it schedules the events that start within LOOKAHEAD_S of the audio clock. Sound design from the
 * approved spike: 25 % pulse lead, square harmony, triangle bass, noise snare and a pitched kick.
 * Graph: voice gains → tune bus (faded out on stop/skip) → master (volume) → destination.
 * The audio context is suspended while the tab is hidden.
 */
import { arrange, LOOKAHEAD_S, midiToHz, takeDue, TICK_MS, tuneSeconds, type Arrangement, type Cursor, type SynthEvent, type VoiceName } from './arrange';
import type { Tune } from './tunes';

/** Master level at volume 1 (the spike's level). */
const MASTER_LEVEL = 0.35;
const FADE_S = 0.4;
const START_DELAY_S = 0.1;
const VOICES: VoiceName[] = ['lead', 'harmony', 'bass', 'drums'];

interface Playing {
  tune: Tune;
  arr: Arrangement;
  t0: number;
  end: number;
  cursor: Cursor;
  done: boolean;
  bus: GainNode;
  voices: Record<VoiceName, GainNode>;
}

export class Chiptune {
  /** Called when a tune has played through all its loops. */
  onEnded: (() => void) | null = null;
  /** Sounds scheduled so far (diagnostics). */
  scheduled = 0;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private pulse: PeriodicWave | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private cur: Playing | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private volume = 0.7;
  private readonly arrangements = new Map<string, Arrangement>();
  private readonly onVisibility = (): void => {
    if (!this.ctx || !this.cur) return;
    if (document.hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  };

  constructor(private readonly makeContext: () => AudioContext = () => new AudioContext()) {
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  get tune(): Tune | null {
    return this.cur?.tune ?? null;
  }

  /** Volume 0..1. */
  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.volume * MASTER_LEVEL, this.ctx.currentTime, 0.03);
  }

  /** Start a tune (fading out the current one). Call from a user gesture the first time. */
  play(tune: Tune): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
    this.fadeOutCurrent();
    let arr = this.arrangements.get(tune.id);
    if (!arr) {
      arr = arrange(tune);
      this.arrangements.set(tune.id, arr);
    }
    const bus = ctx.createGain();
    bus.connect(this.master!);
    const voices = {} as Record<VoiceName, GainNode>;
    for (const v of VOICES) {
      voices[v] = ctx.createGain();
      voices[v].connect(bus);
    }
    const t0 = ctx.currentTime + START_DELAY_S;
    this.cur = { tune, arr, t0, end: t0 + tuneSeconds(arr, tune.tempo, tune.loops), cursor: { loop: 0, i: 0 }, done: false, bus, voices };
    this.tick();
    if (this.timer === null) this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  /** Fade out and stop. */
  stop(): void {
    this.fadeOutCurrent();
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  dispose(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    void this.ctx?.close();
    this.ctx = null;
  }

  private ensureContext(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = this.makeContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume * MASTER_LEVEL;
    this.master.connect(ctx.destination);
    // 25 % duty pulse from its Fourier series
    const n = 32;
    const re = new Float32Array(n);
    const im = new Float32Array(n);
    for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
    this.pulse = ctx.createPeriodicWave(re, im);
    this.noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
    return ctx;
  }

  private fadeOutCurrent(): void {
    const p = this.cur;
    this.cur = null;
    if (!p || !this.ctx) return;
    const now = this.ctx.currentTime;
    p.bus.gain.cancelScheduledValues(now);
    p.bus.gain.setValueAtTime(p.bus.gain.value, now);
    p.bus.gain.linearRampToValueAtTime(0, now + FADE_S);
    setTimeout(() => p.bus.disconnect(), FADE_S * 1000 + 100);
  }

  private tick(): void {
    const p = this.cur;
    const ctx = this.ctx;
    if (!p || !ctx) return;
    if (!p.done) {
      const r = takeDue(p.arr, p.tune.tempo, p.tune.loops, p.t0, p.cursor, ctx.currentTime + LOOKAHEAD_S);
      p.cursor = r.cursor;
      p.done = r.done;
      const q = 60 / p.tune.tempo;
      this.scheduled += r.due.length;
      for (const { time, ev } of r.due) this.sound(ev, Math.max(time, ctx.currentTime), q, p.voices[ev.voice]);
    }
    if (p.done && ctx.currentTime > p.end + 0.3) {
      this.fadeOutCurrent();
      this.onEnded?.();
    }
  }

  private sound(ev: SynthEvent, t: number, q: number, out: GainNode): void {
    const ctx = this.ctx!;
    if (ev.kind === 'kick') {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(ev.vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (ev.secs ?? 0.15));
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.16);
      return;
    }
    if (ev.kind === 'noise') {
      const dur = ev.secs ?? 0.1;
      const s = ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      const fl = ctx.createBiquadFilter();
      fl.type = 'highpass';
      fl.frequency.value = ev.hp ?? 1500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(ev.vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(fl).connect(g).connect(out);
      s.start(t);
      s.stop(t + dur);
      return;
    }
    const dur = (ev.beats ?? 1) * q;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    if (ev.kind === 'pulse') o.setPeriodicWave(this.pulse!);
    else o.type = ev.kind;
    o.frequency.value = midiToHz(ev.midi ?? 69);
    g.gain.setValueAtTime(ev.vol, t);
    g.gain.setValueAtTime(ev.vol, t + dur * 0.78);
    g.gain.linearRampToValueAtTime(0, t + dur * 0.97);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur);
  }
}
