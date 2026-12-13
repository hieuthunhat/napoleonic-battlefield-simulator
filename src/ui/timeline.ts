import type { BattleMeta } from '../data/schema';
import { clockText, type Timeline } from '../sim/time';
import { h, isTypingTarget, setText } from './dom';

export const SPEEDS = [0.5, 1, 2, 4] as const;
const SPEED_NAMES: Record<number, string> = { 0.5: 'slow', 1: 'normal', 2: 'fast', 4: 'very fast' };

/**
 * Timeline bar and the replay clock: play/pause (Space), speed in battle-minutes per real second,
 * "next event" (N), ←/→ ±5 min, and a scrubber in playable minutes (nights collapsed) with event ticks
 * and night-gap markers. `m` is battle-minutes; any jump sets `scrubbed` (the renderer snaps and clears
 * effects on it, then the caller resets it).
 */
export class TimelineBar {
  readonly el: HTMLElement;
  m: number;
  playing = false;
  speed = 1;
  scrubbed = true;
  private events: number[];
  private scrub: HTMLInputElement;
  private play: HTMLButtonElement;
  private clock: HTMLElement;
  private onKey = (e: KeyboardEvent): void => this.key(e);
  /** true while the scrubber thumb is held: don't fight the pointer */
  private dragging = false;
  private onRelease = (): void => { this.dragging = false; };

  constructor(
    private meta: BattleMeta,
    private tl: Timeline,
    /** event times, battle-minutes */
    events: number[],
    startM = 0,
    private keyTarget: Window | HTMLElement = window,
  ) {
    this.events = [...events].sort((a, b) => a - b);
    this.m = this.normalise(startM);

    this.play = h('button', { class: 'tl-play', 'data-role': 'play', title: 'Play / pause (Space)' }, '▶');
    this.clock = h('span', { class: 'tl-clock', 'data-role': 'clock' });
    const next = h('button', { class: 'tl-next', 'data-role': 'next', title: 'Jump to the next event (N)' }, 'next ⏭');
    this.scrub = h('input', { type: 'range', name: 'time', min: '0', max: String(tl.length), step: 'any', 'aria-label': 'Time' });
    const speed = h('select', { name: 'speed', 'aria-label': 'Speed' });
    for (const s of SPEEDS) {
      const o = h('option', { value: String(s) }, SPEED_NAMES[s]!);
      if (s === this.speed) o.selected = true;
      speed.append(o);
    }
    const marks = h('div', { class: 'tl-marks' });
    const pct = (m: number): string => `${(tl.length > 0 ? (tl.toPlayable(m) / tl.length) * 100 : 0).toFixed(3)}%`;
    for (const e of this.events) {
      marks.append(h('span', { class: 'tl-tick', style: `left:${pct(e)}`, title: clockText(meta, e) }));
    }
    for (const g of tl.gaps) {
      const left = `${((g.at / tl.length) * 100).toFixed(3)}%`;
      marks.append(h('span', { class: 'tl-gap', style: `left:${left}`, title: g.label }, '☾'));
    }
    const track = h('div', { class: 'tl-track' }, this.scrub, marks);

    this.el = h(
      'div',
      { class: 'timeline' },
      this.play,
      this.clock,
      next,
      track,
      h('label', {}, 'speed ', speed),
    );

    this.play.addEventListener('click', () => this.togglePlay());
    next.addEventListener('click', () => this.nextEvent());
    this.scrub.addEventListener('input', () => this.seek(tl.toBattle(Number(this.scrub.value))));
    this.scrub.addEventListener('pointerdown', () => (this.dragging = true));
    window.addEventListener('pointerup', this.onRelease);
    this.scrub.addEventListener('change', () => (this.dragging = false));
    speed.addEventListener('change', () => {
      const v = Number(speed.value);
      if (SPEEDS.includes(v as (typeof SPEEDS)[number])) this.speed = v;
    });
    // Buttons and the select must not keep focus, or Space would also "click" them.
    for (const c of [this.play, next, this.scrub]) c.addEventListener('pointerup', () => queueMicrotask(() => c.blur()));
    speed.addEventListener('change', () => speed.blur());
    keyTarget.addEventListener('keydown', this.onKey as EventListener);
    this.sync();
  }

  destroy(): void {
    this.keyTarget.removeEventListener('keydown', this.onKey as EventListener);
    window.removeEventListener('pointerup', this.onRelease);
  }

  private normalise(m: number): number {
    return this.tl.toBattle(this.tl.toPlayable(Number.isFinite(m) ? m : 0));
  }

  /** Advance by real seconds; returns battle-minutes elapsed. */
  tick(dtSeconds: number): number {
    if (!this.playing) return 0;
    const p = this.tl.toPlayable(this.m);
    const next = Math.min(this.tl.length, p + dtSeconds * this.speed);
    const before = this.m;
    this.m = this.tl.toBattle(next);
    if (next >= this.tl.length) this.setPlaying(false);
    return this.m - before;
  }

  seek(m: number): void {
    this.m = this.normalise(m);
    this.scrubbed = true;
    this.sync();
  }

  togglePlay(): void {
    // At the end, play restarts from the beginning (as in the prototype).
    if (!this.playing && this.tl.toPlayable(this.m) >= this.tl.length) this.seek(this.tl.toBattle(0));
    this.setPlaying(!this.playing);
  }

  /** Jump to the first event strictly after now; returns false when there is none. */
  nextEvent(): boolean {
    const e = this.events.find((t) => t > this.m + 1e-6);
    if (e === undefined) return false;
    this.seek(e);
    return true;
  }

  private setPlaying(p: boolean): void {
    this.playing = p;
    this.sync();
  }

  /** Refresh the DOM from the clock; cheap enough to call every frame. */
  sync(): void {
    setText(this.play, this.playing ? '⏸' : '▶');
    setText(this.clock, clockText(this.meta, this.m));
    const v = String(this.tl.toPlayable(this.m));
    if (!this.dragging && this.scrub.value !== v) this.scrub.value = v;
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
    if (document.querySelector('dialog[open]')) return; // e.g. About: no playback changes behind a modal
    if (e.code === 'Space') this.togglePlay();
    else if (e.code === 'KeyN') this.nextEvent();
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      const p = this.tl.toPlayable(this.m) + (e.code === 'ArrowLeft' ? -5 : 5);
      this.seek(this.tl.toBattle(p));
    } else return;
    e.preventDefault();
  }
}
