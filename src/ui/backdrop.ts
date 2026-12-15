/**
 * Full-screen painting backdrop (title, battle select, loading screen): the pixel-art painting scaled up
 * with crisp pixels, slowly panned and zoomed (CSS, alternating direction per painting), with pixel smoke
 * drifting over it, darkened by a vignette so text on top stays readable, and a small credit line.
 * `show` cross-fades to another painting; `play` runs a slideshow that `show` interrupts until `resume`.
 */
import { createSmoke } from './smoke';
import { h } from './dom';
import { paintingUrl, type Painting } from './paintings';

/** Seconds each painting stays up in a slideshow. */
export const SLIDE_MS = 9000;

export interface Backdrop {
  el: HTMLElement;
  /** The painting shown (or fading in). */
  readonly current: Painting;
  show(p: Painting): void;
  /** Slideshow over `list`, starting after the current painting (or at it when it is not in the list). */
  play(list: readonly Painting[]): void;
  /** Back to the slideshow's painting after a `show`, and keep cycling. */
  resume(): void;
  /** Stop the slideshow and the smoke (the element is being removed). */
  dispose(): void;
}

function creditText(p: Painting): string {
  return `${p.title}, ${p.painter} (${p.year}). ${p.collection}`;
}

export function createBackdrop(root: string, initial: Painting): Backdrop {
  let flip = false;
  /** restart the pan on a layer, alternating its direction so consecutive paintings move differently */
  const pan = (img: HTMLImageElement): void => {
    flip = !flip;
    img.classList.remove('pan-a', 'pan-b');
    void img.offsetWidth; // restart the CSS animation
    img.classList.add(flip ? 'pan-a' : 'pan-b');
  };
  const layer = (p: Painting, on: boolean): HTMLImageElement => {
    const img = h('img', { class: `backdrop-img${on ? ' on' : ''}`, src: paintingUrl(root, p), alt: '', 'aria-hidden': 'true' });
    img.style.objectPosition = p.focus;
    return img;
  };
  let front = layer(initial, true);
  let back = layer(initial, false);
  pan(front);
  const smoke = createSmoke();
  const link = h('a', { href: initial.commons, target: '_blank', rel: 'noopener noreferrer' }, creditText(initial));
  const credit = h('div', { class: 'backdrop-credit' }, link);
  const el = h('div', { class: 'backdrop' }, back, front, smoke.el, h('div', { class: 'backdrop-shade' }), credit);
  let current = initial;
  let list: readonly Painting[] = [];
  let slide = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const show = (p: Painting): void => {
    if (p.id === current.id) return;
    current = p;
    // load into the hidden layer, then swap which layer is on top
    back.src = paintingUrl(root, p);
    back.style.objectPosition = p.focus;
    pan(back);
    back.classList.add('on');
    front.classList.remove('on');
    [front, back] = [back, front];
    link.href = p.commons;
    link.textContent = creditText(p);
  };
  const tick = (): void => {
    if (!list.length) return;
    slide = (slide + 1) % list.length;
    show(list[slide]!);
  };
  const start = (): void => {
    clearInterval(timer);
    if (list.length > 1) timer = setInterval(tick, SLIDE_MS);
  };
  return {
    el,
    get current() {
      return current;
    },
    show(p: Painting) {
      clearInterval(timer);
      timer = undefined;
      show(p);
    },
    play(ps: readonly Painting[]) {
      list = ps;
      const i = ps.findIndex((p) => p.id === current.id);
      slide = i < 0 ? 0 : i;
      if (i < 0 && ps.length) show(ps[0]!);
      start();
    },
    resume() {
      if (!list.length) return;
      show(list[slide]!);
      start();
    },
    dispose() {
      clearInterval(timer);
      smoke.dispose();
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
      bd.dispose();
      el.classList.add('out');
      setTimeout(() => el.remove(), 400);
    },
  };
}
