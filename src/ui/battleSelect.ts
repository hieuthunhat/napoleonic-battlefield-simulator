import { h } from './dom';

/** One entry of public/battles/index.json. */
export interface BattleIndexEntry {
  id: string;
  name: string;
  date: string;
  /** path relative to the site root: "battles/<id>/terrain/thumbnail.png" */
  thumbnail: string;
  belligerents?: string[];
  /** men at the start, aligned with `belligerents` */
  strengths?: number[];
  outcome?: string;
  /** dev/test fixture: listed on the dev server only (still loadable directly with ?battle=<id>) */
  dev?: boolean;
}

/** The entries the landing screen lists: dev/test fixtures are hidden in a production build. */
export function listedBattles(entries: readonly BattleIndexEntry[], prod: boolean): BattleIndexEntry[] {
  return prod ? entries.filter((e) => !e.dev) : [...entries];
}

function fmtDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Battle cards (spec §5.1): thumbnail, date, belligerents with strengths, outcome. */
export function renderBattleSelect(entries: BattleIndexEntry[], root: string, onChoose: (id: string) => void): HTMLElement {
  const grid = h('div', { class: 'bs-grid' });
  for (const e of entries) {
    const sides = (e.belligerents ?? []).map((b, i) => {
      const n = e.strengths?.[i];
      return n !== undefined ? `${b} ${n.toLocaleString('en-GB')}` : b;
    });
    const img = h('img', { class: 'bs-thumb', alt: '', src: `${root}/${e.thumbnail}`, loading: 'lazy' });
    img.addEventListener('error', () => img.replaceWith(h('div', { class: 'bs-thumb bs-thumb-missing' })));
    const card = h(
      'button',
      { class: 'bs-card', 'data-id': e.id },
      img,
      h('div', { class: 'bs-name' }, e.name),
      h('div', { class: 'bs-date' }, fmtDate(e.date)),
      sides.length ? h('div', { class: 'bs-sides' }, sides.join(' vs ')) : '',
      e.outcome ? h('div', { class: 'bs-outcome' }, e.outcome) : '',
    );
    card.addEventListener('click', () => onChoose(e.id));
    grid.append(card);
  }
  return h(
    'div',
    { class: 'battle-select' },
    h('h1', {}, 'Napoleonic Battle Replay'),
    h('p', { class: 'muted' }, 'Choose a battle to replay.'),
    entries.length ? grid : h('p', {}, 'No battles available.'),
  );
}

/** Landing screen (ruling R21): loads index.json; choosing a battle sets ?battle=<id> and reloads. */
export async function showBattleSelect(parent: HTMLElement, root: string): Promise<void> {
  const res = await fetch(`${root}/battles/index.json`);
  if (!res.ok) throw new Error(`Cannot load the battle list (${res.status})`);
  const entries = listedBattles((await res.json()) as BattleIndexEntry[], import.meta.env.PROD);
  parent.replaceChildren(
    renderBattleSelect(entries, root, (id) => {
      const url = new URL(location.href);
      url.search = `?battle=${encodeURIComponent(id)}`;
      location.assign(url.toString());
    }),
  );
}
