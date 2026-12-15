// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { BattleEvent, BattleMeta, OobNode } from '../../src/data/schema';
import type { UnitSnapshot } from '../../src/sim/snapshot';
import { listedBattles, renderBattleSelect, type BattleIndexEntry } from '../../src/ui/battleSelect';
import { EventsPanel } from '../../src/ui/events';
import { forceTotals, ForcesBar } from '../../src/ui/forces';
import { OobTree } from '../../src/ui/oobTree';

const meta = {
  id: 't', name: 'T', date: '1815-06-18',
  belligerents: [{ id: 'fr', name: 'French', colour: '#2244aa' }, { id: 'al', name: 'Allied', colour: '#aa2222' }],
  start: '1815-06-18T11:00', end: '1815-06-18T13:00',
  segments: [{ start: '1815-06-18T11:00', end: '1815-06-18T13:00' }],
  extent: { widthM: 1000, heightM: 1000, utmZone: 31, originLatLon: [50, 4] },
  outcome: '', sources: [{ id: 's1', citation: 'Hofschröer 1998' }],
} as BattleMeta;
const n = (id: string, side: string, men: number, children?: OobNode[]): OobNode =>
  ({ id, name: `N ${id}`, nation: 'x', side, arm: 'infantry', uniform: 'fr-line', men, sourceRefs: ['s1'], ...(children ? { children } : {}) });
const oob = [n('fa', 'fr', 1000, [n('f1', 'fr', 600), n('f2', 'fr', 400)]), n('aa', 'al', 800, [n('a1', 'al', 800)])];
const snap = (id: string, men: number, state = 'holding') => ({ id, men, state }) as UnitSnapshot;
const ev = (t: string, units: string[]): BattleEvent => ({ t: `1815-06-18T${t}`, text: `ev ${t}`, units, confidence: 'documented', sourceRefs: ['s1'] });

describe('EventsPanel', () => {
  it('lists events in time order with sources, marks past ones, and reports clicks', () => {
    const pick = vi.fn();
    const p = new EventsPanel(meta, [ev('12:00', ['a1']), ev('11:10', ['f1'])], pick);
    const rows = p.el.querySelectorAll<HTMLElement>('.event');
    expect([...rows].map((r) => r.querySelector('b')!.textContent)).toEqual(['11:10', '12:00']);
    expect(rows[0]!.textContent).toContain('Hofschröer 1998');
    p.update(30);
    expect([...rows].map((r) => r.classList.contains('past'))).toEqual([true, false]);
    rows[1]!.click();
    expect(pick).toHaveBeenCalledWith(expect.objectContaining({ units: ['a1'] }), 60);
  });

  it('marks the latest past event current and scrolls the list to it', () => {
    const p = new EventsPanel(meta, [ev('11:10', []), ev('12:00', []), ev('13:00', [])], vi.fn());
    const list = p.el.querySelector<HTMLElement>('.events-list')!;
    const rows = [...p.el.querySelectorAll<HTMLElement>('.event')];
    // rows 40px tall, list top at 100, not scrolled
    list.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
    rows.forEach((r, i) => (r.getBoundingClientRect = () => ({ top: 100 + 40 * i - list.scrollTop }) as DOMRect));
    p.update(90); // 12:30, as when opening with ?t=90
    expect(rows.map((r) => r.classList.contains('current'))).toEqual([false, true, false]);
    expect(list.scrollTop).toBe(40);
    p.update(0); // before 11:10: no current event, back to the top
    expect(rows.some((r) => r.classList.contains('current'))).toBe(false);
    expect(list.scrollTop).toBe(0);
  });
});

describe('OobTree', () => {
  it('selects on name click, toggles on caret click, and highlights + expands on setSelected', () => {
    const sel = vi.fn();
    const t = new OobTree(meta, oob, sel);
    (t.el.querySelector('[data-id="f2"]') as HTMLElement).click();
    expect(sel).toHaveBeenCalledWith('f2');
    const fa = t.el.querySelector('[data-id="fa"]')!.closest('li')!;
    expect(fa.classList.contains('open')).toBe(true);
    (fa.querySelector('.oob-caret') as HTMLElement).click();
    expect(fa.classList.contains('open')).toBe(false);
    t.setSelected('f1');
    expect(fa.classList.contains('open')).toBe(true);
    expect(t.el.querySelector('li.selected [data-id]')!.getAttribute('data-id')).toBe('f1');
  });
});

describe('forces', () => {
  it('sums leaf men per side and shows them against the start strength', () => {
    const snaps = new Map([['f1', snap('f1', 500)], ['f2', snap('f2', 300)], ['a1', snap('a1', 700)], ['fa', snap('fa', 999)]]);
    const leaves = new Map([['f1', 'fr'], ['f2', 'fr'], ['a1', 'al']]);
    expect(forceTotals(leaves, snaps)).toEqual(new Map([['fr', 800], ['al', 700]]));
    const bar = new ForcesBar(meta, oob);
    bar.update(snaps);
    expect(bar.el.textContent).toBe('On the field: French 800 / 1,000 · Allied 700 / 800');
  });

  it('does not count surrendered units as on the field', () => {
    const snaps = new Map([['f1', snap('f1', 500, 'surrendered')], ['f2', snap('f2', 300, 'routed')], ['a1', snap('a1', 700)]]);
    const leaves = new Map([['f1', 'fr'], ['f2', 'fr'], ['a1', 'al']]);
    expect(forceTotals(leaves, snaps)).toEqual(new Map([['fr', 300], ['al', 700]]));
  });
});

describe('listedBattles', () => {
  it('hides dev/test fixtures in production only', () => {
    const es = [
      { id: 'test', name: 'Synthetic test battle', date: '1815-06-18', thumbnail: 'x', dev: true },
      { id: 'waterloo', name: 'Waterloo', date: '1815-06-18', thumbnail: 'y' },
    ];
    expect(listedBattles(es, true).map((e) => e.id)).toEqual(['waterloo']);
    expect(listedBattles(es, false).map((e) => e.id)).toEqual(['test', 'waterloo']);
  });

  it('the shipped index marks the synthetic battle as dev', async () => {
    const { readFileSync } = await import('node:fs');
    const idx = JSON.parse(readFileSync('public/battles/index.json', 'utf8')) as BattleIndexEntry[];
    expect(listedBattles(idx, true).map((e) => e.id)).toEqual(['waterloo', 'austerlitz', 'borodino', 'leipzig']);
  });
});

describe('renderBattleSelect', () => {
  it('shows date, belligerents with strengths and outcome, and reports the chosen battle', () => {
    const choose = vi.fn();
    const el = renderBattleSelect(
      [{ id: 'waterloo', name: 'Waterloo', date: '1815-06-18', thumbnail: 'battles/waterloo/terrain/thumbnail.png', belligerents: ['French', 'Allied'], strengths: [73000, 68000], outcome: 'Allied victory' }],
      '.',
      choose,
    );
    const card = el.querySelector<HTMLElement>('.bs-card')!;
    expect(card.textContent).toContain('18 June 1815');
    expect(card.textContent).toContain('French 73,000 vs Allied 68,000');
    expect(card.textContent).toContain('Allied victory');
    expect(card.querySelector('img')!.getAttribute('src')).toBe('./battles/waterloo/terrain/thumbnail.png');
    card.click();
    expect(choose).toHaveBeenCalledWith('waterloo');
  });
});
