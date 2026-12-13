// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { BattleMeta, OobNode } from '../../src/data/schema';
import { flattenOob } from '../../src/data/validate';
import type { UnitSnapshot } from '../../src/sim/snapshot';
import { UnitCard } from '../../src/ui/unitCard';

const meta = {
  id: 't', name: 'T', date: '1815-06-18',
  belligerents: [{ id: 'fr', name: 'French', colour: '#2244aa' }],
  start: '1815-06-18T11:00', end: '1815-06-18T21:00',
  segments: [{ start: '1815-06-18T11:00', end: '1815-06-18T21:00' }],
  extent: { widthM: 1000, heightM: 1000, utmZone: 31, originLatLon: [50, 4] },
  outcome: '',
  sources: [{ id: 's1', citation: 'Siborne, History of the War in France and Belgium (1848)' }],
} as BattleMeta;

const oob: OobNode[] = [{
  id: 'army', name: 'Armée du Nord', nation: 'France', side: 'fr', arm: 'infantry', uniform: 'fr-line', men: 600,
  commander: 'Napoleon', sourceRefs: ['s1'],
  children: [{ id: 'u', name: '1/54e Ligne', nation: 'France', side: 'fr', arm: 'infantry', uniform: 'fr-line', men: 600, sourceRefs: ['s1'] }],
}];

const snap = (over: Partial<UnitSnapshot> = {}): UnitSnapshot => ({
  id: 'u', pos: [0, 0], facing: 0, formation: 'line', state: 'holding', stateSince: 0, men: 550, morale: 70,
  meleeWith: [], note: 'Holds the ridge', confidence: 'reconstructed', sourceRefs: ['s1'], moving: false, heading: 0,
  ...over,
});

function mkCard() {
  const card = new UnitCard({ meta, nodes: flattenOob(oob), arrival: (id) => (id === 'u' ? 330 : undefined) });
  document.body.replaceChildren(card.el);
  return card;
}

describe('UnitCard', () => {
  it('before arrival shows "Not yet on the field (arrives 16:30)"', () => {
    const card = mkCard();
    card.update('u', 100, new Map());
    expect(card.el.textContent).toContain('Not yet on the field (arrives 16:30)');
    expect(card.el.textContent).toContain('1/54e Ligne');
    expect(card.el.textContent).toContain('Armée du Nord');
  });

  it('a formation tracked only through its subordinates shows the earliest subordinate arrival', () => {
    const card = mkCard();
    card.update('army', 100, new Map());
    expect(card.el.textContent).toContain('Not yet on the field (arrives 16:30)');
  });

  it('men 0 → "Destroyed"', () => {
    const card = mkCard();
    card.update('u', 400, new Map([['u', snap({ men: 0 })]]));
    expect(card.el.textContent).toContain('Destroyed');
  });

  it('shows confidence and source citations', () => {
    const card = mkCard();
    card.update('u', 400, new Map([['u', snap()]]));
    const text = card.el.textContent ?? '';
    expect(text).toContain('reconstructed');
    expect(text).toContain('Siborne, History of the War in France and Belgium (1848)');
    expect(text).toContain('550 / 600');
    expect(text).toContain('Holds the ridge');
    expect(text).not.toContain('Destroyed');
  });

  it('a tracked parent shows the sum of its leaves, not its own track men', () => {
    const card = mkCard();
    const snaps = new Map([
      ['army', snap({ id: 'army', men: 590 })],
      ['u', snap({ men: 420 })],
    ]);
    card.update('army', 400, snaps);
    expect(card.el.textContent).toContain('420 / 600');
    expect(card.el.textContent).not.toContain('590');
    card.update('army', 400, new Map([['army', snap({ id: 'army', men: 590 })], ['u', snap({ men: 0 })]]));
    expect(card.el.textContent).toContain('Destroyed');
  });

  it('shows a prompt when nothing is selected', () => {
    const card = mkCard();
    card.update(null, 0, new Map());
    expect(card.el.textContent).toContain('Click a unit');
  });
});
