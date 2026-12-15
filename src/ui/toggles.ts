import { h } from './dom';

export interface ToggleState {
  /** unit-name labels on the map */
  names: boolean;
  /** place-name labels */
  places: boolean;
  /** the selected unit's path over the last 60 battle-minutes */
  trails: boolean;
  /** dotted outline around units whose current keyframe is `estimated` */
  estimated: boolean;
  /** generals and their staff on the map, with a star and name */
  commanders: boolean;
}

const LABELS: [keyof ToggleState, string][] = [
  ['names', 'unit names'],
  ['places', 'place names'],
  ['trails', 'movement trail'],
  ['estimated', 'show estimated positions'],
  ['commanders', 'commanders'],
];

/** Map overlay switches. `state` is read by the overlay renderer each frame. */
export class Toggles {
  readonly el: HTMLElement;
  readonly state: ToggleState;

  constructor(initial: Partial<ToggleState> = {}) {
    this.state = { names: true, places: true, trails: true, estimated: false, commanders: true, ...initial };
    this.el = h('div', { class: 'panel toggles' }, h('div', { class: 'panel-head' }, 'Map'));
    const body = h('div', { class: 'pad' });
    for (const [k, label] of LABELS) {
      const box = h('input', { type: 'checkbox', name: k, 'data-toggle': k });
      box.checked = this.state[k];
      box.addEventListener('change', () => {
        this.state[k] = box.checked;
        box.blur(); // keep Space for play/pause
      });
      body.append(h('label', {}, box, ` ${label}`));
    }
    this.el.append(body);
  }
}
