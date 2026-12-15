import type { BattleMeta } from '../data/schema';
import { TUNES } from '../audio/tunes';
import { h } from './dom';
import { PAINTINGS, paintingUrl, type Painting } from './paintings';

const ext = (href: string, text: string): HTMLAnchorElement => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

/** Credits for the background paintings: thumbnail, title, painter, year, collection, licence, Commons link. */
export function paintingCredits(root: string, first?: string): HTMLElement[] {
  const order: Painting[] = [...PAINTINGS].sort((a, b) => Number(b.battle === first) - Number(a.battle === first));
  const list = h('ul', { class: 'about-paintings' });
  for (const p of order) {
    list.append(
      h(
        'li',
        { 'data-painting': p.id },
        h('img', { class: 'about-thumb', src: paintingUrl(root, p), alt: p.titleEn ?? p.title, loading: 'lazy' }),
        h(
          'div',
          {},
          h('b', {}, p.title),
          p.titleEn ? h('div', { class: 'muted' }, p.titleEn) : '',
          h('div', {}, `${p.painter} (${p.painterLife}), ${p.year}`),
          h('div', {}, p.collection),
          h('div', { class: 'muted' }, `${p.license} · `, ext(p.commons, 'Wikimedia Commons')),
        ),
      ),
    );
  }
  return [
    h('h4', {}, 'Paintings'),
    h('p', { class: 'muted' }, 'Backgrounds are pixel-art conversions (downscaled, 32 colours, dithered) of these public-domain paintings.'),
    list,
  ];
}

/** Credits for the march melodies (shown when the replay has music). */
function musicCredits(): HTMLElement[] {
  const list = h('ul', {});
  for (const t of TUNES) {
    const from = t.source.includes('mutopiaproject') ? 'Mutopia Project' : 'flutetunes.com';
    list.append(h('li', {}, `${t.name} (${t.credit}): melody from `, ext(t.source, from)));
  }
  return [
    h('h4', {}, 'Music'),
    h('p', { class: 'muted' }, 'Period marches, public domain, played live as chiptune. Melodies are taken from public-domain MIDI files; chords, bass and drums are generated.'),
    list,
  ];
}

/** "About" button + dialog listing the battle's sources (meta.sources), the music and the painting credits. */
export function createAbout(
  meta: BattleMeta,
  opts: { music?: boolean; root?: string } = {},
): { button: HTMLButtonElement; dialog: HTMLDialogElement } {
  const list = h('ol', {});
  for (const s of meta.sources) {
    const li = h('li', {}, s.citation);
    if (s.url && /^https?:\/\//.test(s.url)) {
      li.append(' ', ext(s.url, 'link'));
    }
    list.append(li);
  }
  const close = h('button', { class: 'about-close' }, 'Close');
  const dialog = h(
    'dialog',
    { class: 'about' },
    h('h3', {}, meta.name),
    h('p', {}, `${meta.date} · ${meta.outcome}`),
    h('p', { class: 'muted' }, 'Positions, strengths and states are reconstructed from these sources. Each keyframe and event names its sources and a confidence: documented, reconstructed or estimated.'),
    h('h4', {}, 'Sources'),
    meta.sources.length ? list : h('p', {}, 'None listed.'),
    ...(opts.music ? musicCredits() : []),
    ...(opts.root !== undefined ? paintingCredits(opts.root, meta.id) : []),
    close,
  );
  close.addEventListener('click', () => dialog.close());
  const button = h('button', { class: 'about-btn' }, 'About');
  button.addEventListener('click', () => {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    button.blur();
  });
  return { button, dialog };
}
