import type { BattleEvent, BattleMeta } from '../data/schema';
import { clockText, toMinutes } from '../sim/time';
import { h } from './dom';

/** Time-ordered narrative with sources; click a row to jump to it (spec §5.1). */
export class EventsPanel {
  readonly el: HTMLElement;
  /** sorted by time */
  readonly events: { m: number; ev: BattleEvent }[];
  private rows: HTMLElement[] = [];
  private list: HTMLElement;
  private past = -1;

  constructor(meta: BattleMeta, events: BattleEvent[], onPick: (ev: BattleEvent, m: number) => void) {
    this.events = events.map((ev) => ({ m: toMinutes(meta, ev.t), ev })).sort((a, b) => a.m - b.m);
    const list = (this.list = h('div', { class: 'events-list' }));
    this.events.forEach(({ m, ev }, i) => {
      const cites = ev.sourceRefs.map((r) => meta.sources.find((s) => s.id === r)?.citation ?? r).join('; ');
      const row = h(
        'div',
        { class: 'event', 'data-i': String(i), title: cites },
        h('b', {}, clockText(meta, m)),
        ' ',
        ev.text,
        h('div', { class: 'event-src' }, h('span', { class: `conf conf-${ev.confidence}` }, ev.confidence), ' ', cites),
      );
      this.rows.push(row);
      list.append(row);
    });
    list.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
      if (!row) return;
      const it = this.events[Number(row.dataset.i)];
      if (it) onPick(it.ev, it.m);
    });
    this.el = h(
      'div',
      { class: 'panel events' },
      h('div', { class: 'panel-head' }, 'Events: click to jump'),
      this.events.length ? list : h('div', { class: 'muted pad' }, 'No events recorded'),
    );
  }

  /**
   * Marks events at or before `m` as past and the latest of them as current, scrolled to the top of
   * the list (so opening at ?t= or scrubbing shows the event in play); touches the DOM only when
   * that count changes, so the reader can scroll freely in between.
   */
  update(m: number): void {
    let n = 0;
    while (n < this.events.length && this.events[n]!.m <= m + 1e-6) n++;
    if (n === this.past) return;
    this.past = n;
    this.rows.forEach((r, i) => {
      r.classList.toggle('past', i < n);
      r.classList.toggle('current', i === n - 1);
    });
    const cur = this.rows[Math.max(n - 1, 0)];
    if (cur) this.list.scrollTop += cur.getBoundingClientRect().top - this.list.getBoundingClientRect().top;
  }
}
