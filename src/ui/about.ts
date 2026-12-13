import type { BattleMeta } from '../data/schema';
import { h } from './dom';

/** "About" button + dialog listing the battle's sources (meta.sources). */
export function createAbout(meta: BattleMeta): { button: HTMLButtonElement; dialog: HTMLDialogElement } {
  const list = h('ol', {});
  for (const s of meta.sources) {
    const li = h('li', {}, s.citation);
    if (s.url && /^https?:\/\//.test(s.url)) {
      li.append(' ', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, 'link'));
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
