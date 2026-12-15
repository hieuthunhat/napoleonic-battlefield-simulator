import { paintingCredits } from './about';
import { createBackdrop, preloadPaintings } from './backdrop';
import { h } from './dom';
import { introSlides, renderIntro, shouldShowIntro } from './intro';
import { createMusic, type MusicControl } from './music';
import { DEFAULT_PAINTING, PAINTINGS, paintingFor } from './paintings';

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

/**
 * Battle cards (spec §5.1): thumbnail, date, belligerents with strengths, outcome; over a painting backdrop
 * that follows the hovered / focused card, and otherwise runs a slideshow of all the paintings starting on
 * the general one. `music`: the menu's march player, shown top right.
 */
export function renderBattleSelect(
  entries: BattleIndexEntry[],
  root: string,
  onChoose: (id: string) => void,
  music?: MusicControl,
): HTMLElement {
  const backdrop = createBackdrop(root, DEFAULT_PAINTING);
  backdrop.play([DEFAULT_PAINTING, ...introSlides().filter((p) => p !== DEFAULT_PAINTING)]);
  const grid = h('div', { class: 'bs-grid' });
  let revert: ReturnType<typeof setTimeout> | undefined;
  const showFor = (id: string | null): void => {
    clearTimeout(revert);
    if (id) backdrop.show(paintingFor(id));
    // short delay so moving between cards does not flash the slideshow's painting
    else revert = setTimeout(() => backdrop.resume(), 250);
  };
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
    card.addEventListener('pointerenter', () => showFor(e.id));
    card.addEventListener('focus', () => showFor(e.id));
    card.addEventListener('pointerleave', () => showFor(document.activeElement instanceof HTMLElement ? (document.activeElement.dataset.id ?? null) : null));
    card.addEventListener('blur', () => showFor(null));
    grid.append(card);
  }
  const dialog = h('dialog', { class: 'about' }, h('h3', {}, 'Picture credits'), ...paintingCredits(root));
  const close = h('button', { class: 'about-close' }, 'Close');
  close.addEventListener('click', () => dialog.close());
  dialog.append(close);
  const credits = h('button', { class: 'bs-credits' }, 'Picture credits');
  credits.addEventListener('click', () => {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  });
  return h(
    'div',
    { class: 'battle-select-screen' },
    backdrop.el,
    h(
      'div',
      { class: 'battle-select' },
      h('div', { class: 'bs-top' }, h('h1', {}, 'Napoleonic Battle Replay'), music ? music.el : ''),
      h('p', { class: 'muted' }, 'Choose a battle to replay.'),
      entries.length ? grid : h('p', {}, 'No battles available.'),
      h('p', { class: 'bs-foot' }, credits),
    ),
    dialog,
  );
}

/** Landing screen (ruling R21): loads index.json; choosing a battle sets ?battle=<id> and reloads. */
export async function showBattleSelect(parent: HTMLElement, root: string): Promise<void> {
  const res = await fetch(`${root}/battles/index.json`);
  if (!res.ok) throw new Error(`Cannot load the battle list (${res.status})`);
  const entries = listedBattles((await res.json()) as BattleIndexEntry[], import.meta.env.PROD);
  preloadPaintings(root, PAINTINGS);
  // the menu plays every march; on in the battle only if the user leaves it on
  const music = createMusic([], undefined, true);
  parent.replaceChildren(
    renderBattleSelect(
      entries,
      root,
      (id) => {
        music.stop();
        const url = new URL(location.href);
        url.search = `?battle=${encodeURIComponent(id)}`;
        location.assign(url.toString());
      },
      music,
    ),
  );
  let storage: Storage | null = null;
  try {
    storage = sessionStorage;
  } catch {
    /* blocked storage: always show the title */
  }
  if (shouldShowIntro(location.search, storage)) document.body.append(renderIntro(root, entries.filter((e) => !e.dev), () => music.start()));
}
