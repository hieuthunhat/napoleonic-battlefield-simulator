/**
 * Title screen, game style: the paintings in a slow slideshow with pixel smoke, a big pixel title, the
 * battles' names and years, and a blinking "press any key". Any key, click or tap starts: the screen
 * flashes and fades to the battle select under it, and `onStart` runs inside that gesture so the march
 * music may start (browsers allow audio only from a user gesture).
 * Shown once per browser session (going back from a battle lands on the battle select).
 */
import { createBackdrop } from './backdrop';
import { h } from './dom';
import { PAINTINGS, type Painting } from './paintings';

const KEY_SEEN = 'intro.seen';

/** Whether to show the title screen: first visit in this session, or forced with ?intro. */
export function shouldShowIntro(search: string, storage: Pick<Storage, 'getItem'> | null): boolean {
  if (new URLSearchParams(search).has('intro')) return true;
  try {
    return storage?.getItem(KEY_SEEN) !== '1';
  } catch {
    return true;
  }
}

export interface IntroBattle {
  name: string;
  date: string;
}

/** Slideshow order: the battle paintings first, the general one last. */
export function introSlides(ps: readonly Painting[] = PAINTINGS): Painting[] {
  return [...ps.filter((p) => p.battle), ...ps.filter((p) => !p.battle)];
}

export function renderIntro(root: string, battles: readonly IntroBattle[], onStart: () => void): HTMLElement {
  const touch = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const slides = introSlides();
  const bd = createBackdrop(root, slides[0]!);
  bd.play(slides);
  const sorted = [...battles].sort((a, b) => a.date.localeCompare(b.date));
  const list = h('div', { class: 'intro-battles' });
  sorted.forEach((b, i) => {
    if (i) list.append(' · ');
    list.append(h('span', {}, `${b.name} ${b.date.slice(0, 4)}`));
  });
  const el = h(
    'div',
    { class: 'intro', role: 'button', tabindex: '0', 'aria-label': 'Start' },
    bd.el,
    h(
      'div',
      { class: 'intro-box' },
      h('div', { class: 'intro-eyebrow' }, '1805 — 1815'),
      h('h1', { class: 'intro-title' }, 'NAPOLEONIC'),
      h('div', { class: 'intro-sub' }, 'BATTLE REPLAY'),
      h('div', { class: 'intro-rule' }),
      list,
      h('div', { class: 'intro-press' }, touch ? '▶ TAP TO START ◀' : '▶ PRESS ANY KEY ◀'),
      touch ? '' : h('div', { class: 'intro-hint' }, 'or click to begin'),
    ),
  );
  let started = false;
  const start = (e: Event): void => {
    if (started) return;
    // a click on the painting credit opens the link instead
    if (e.target instanceof HTMLAnchorElement) return;
    if (e instanceof KeyboardEvent && (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab')) return;
    started = true;
    e.preventDefault();
    try {
      sessionStorage.setItem(KEY_SEEN, '1');
    } catch {
      /* storage unavailable: the title shows again next time */
    }
    window.removeEventListener('keydown', start);
    onStart();
    el.classList.add('out');
    setTimeout(() => {
      bd.dispose();
      el.remove();
    }, 750);
  };
  el.addEventListener('click', start);
  window.addEventListener('keydown', start);
  return el;
}
