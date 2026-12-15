/**
 * Full-screen painting backdrop (battle select, loading screen): the pixel-art painting scaled up with
 * crisp pixels, darkened by a vignette so text on top stays readable, with a small credit line.
 * `show` cross-fades to another painting.
 */
import { h } from './dom';
import { paintingUrl, type Painting } from './paintings';

export interface Backdrop {
  el: HTMLElement;
  /** The painting shown (or fading in). */
  readonly current: Painting;
  show(p: Painting): void;
}

function creditText(p: Painting): string {
  return `${p.title}, ${p.painter} (${p.year}). ${p.collection}`;
}

export function createBackdrop(root: string, initial: Painting): Backdrop {
  const layer = (p: Painting, on: boolean): HTMLImageElement => {
    const img = h('img', { class: `backdrop-img${on ? ' on' : ''}`, src: paintingUrl(root, p), alt: '', 'aria-hidden': 'true' });
    img.style.objectPosition = p.focus;
    return img;
  };
  let front = layer(initial, true);
  let back = layer(initial, false);
  const link = h('a', { href: initial.commons, target: '_blank', rel: 'noopener noreferrer' }, creditText(initial));
  const credit = h('div', { class: 'backdrop-credit' }, link);
  const el = h('div', { class: 'backdrop' }, back, front, h('div', { class: 'backdrop-shade' }), credit);
  let current = initial;
  return {
    el,
    get current() {
      return current;
    },
    show(p: Painting) {
      if (p.id === current.id) return;
      current = p;
      // load into the hidden layer, then swap which layer is on top
      back.src = paintingUrl(root, p);
      back.style.objectPosition = p.focus;
      back.classList.add('on');
      front.classList.remove('on');
      [front, back] = [back, front];
      link.href = p.commons;
      link.textContent = creditText(p);
    },
  };
}

/** Warm the browser cache so cross-fades do not wait on the network (the PNGs are ~20 KB each). */
export function preloadPaintings(root: string, ps: readonly Painting[]): void {
  for (const p of ps) {
    const img = new Image();
    img.src = paintingUrl(root, p);
  }
}

/**
 * Loading screen over the page while a battle's data and renderer are prepared. `done()` fades it out
 * and removes it.
 */
export function showLoading(root: string, painting: Painting, title: string): { el: HTMLElement; setTitle(t: string): void; done(): void } {
  const bd = createBackdrop(root, painting);
  const name = h('div', { class: 'loading-title' }, title);
  const el = h(
    'div',
    { class: 'loading', role: 'status', 'aria-live': 'polite' },
    bd.el,
    h('div', { class: 'loading-box' }, name, h('div', { class: 'loading-msg' }, 'Loading battle', h('span', { class: 'loading-dots' }))),
  );
  document.body.append(el);
  return {
    el,
    setTitle(t: string) {
      name.textContent = t;
    },
    done() {
      el.classList.add('out');
      setTimeout(() => el.remove(), 400);
    },
  };
}
