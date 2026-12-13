/** Editor side panels: the keyframe form and the live validation list. Plain DOM, no framework. */
import { CONFIDENCES, FORMATIONS, UNIT_STATES, type BattleMeta, type Keyframe } from '../data/schema';
import type { FlatOobEntry, ValidationIssue } from '../data/validate';
import { h, setText } from '../ui/dom';

export interface KeyframeRow {
  t: string;
  label: string;
  current: boolean;
}

/** What the form shows for the selected unit at the current minute. */
export interface PanelState {
  unitId: string;
  unitName: string;
  clock: string;
  /** values to show: the keyframe at this minute, or the values the unit has here; null = not on the map */
  kf: Keyframe | null;
  /** a keyframe exists at this minute */
  exists: boolean;
  /** extra line under the header (inheritance, hints) */
  hint: string;
  rows: KeyframeRow[];
  canCopyForward: boolean;
}

export interface PanelActions {
  /** Change fields of the keyframe at this minute (created from the shown values if missing). */
  patch(p: Partial<Keyframe>): void;
  create(): void;
  place(): void;
  remove(): void;
  copyForward(): void;
  clearWaypoints(): void;
  seek(t: string): void;
}

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function select(name: string, values: readonly string[]): HTMLSelectElement {
  const s = h('select', { name });
  for (const v of values) s.append(h('option', { value: v }, v));
  return s;
}

const row = (label: string, ...c: (Node | string)[]): HTMLElement => h('label', { class: 'ed-field' }, h('span', {}, label), ...c);

/** Set a control's value unless the user is in it (so a refresh never fights typing). */
function setValue(el: Field, v: string): void {
  if (document.activeElement !== el && el.value !== v) el.value = v;
}

export class KeyframePanel {
  readonly el: HTMLElement;
  private head = h('div', { class: 'ed-head' });
  private hint = h('div', { class: 'ed-hint' });
  private form: HTMLElement;
  private absent: HTMLElement;
  private formation = select('formation', FORMATIONS);
  private state = select('state', UNIT_STATES);
  private men = h('input', { type: 'number', name: 'men', min: '0', step: '1' });
  private morale = h('input', { type: 'number', name: 'morale', min: '0', max: '100', step: '1' });
  private facing = h('input', { type: 'number', name: 'facing', step: '1', title: 'Degrees, 0 = north, clockwise (R / Shift-R ±15°)' });
  private confidence = select('confidence', CONFIDENCES);
  private note = h('textarea', { name: 'note', rows: '2' });
  private meleeInput = h('input', { type: 'text', name: 'meleeWith', list: 'ed-units', placeholder: 'add unit id…' });
  private meleeChips = h('div', { class: 'ed-chips' });
  private sources = h('div', { class: 'ed-sources' });
  private sourceBoxes = new Map<string, HTMLInputElement>();
  private list = h('div', { class: 'ed-kfs' });
  private btnCreate = h('button', { type: 'button' }, 'Create keyframe here');
  private btnCopy = h('button', { type: 'button', title: 'Copy the previous keyframe to this minute' }, 'Copy previous forward');
  private btnDelete = h('button', { type: 'button' }, 'Delete keyframe');
  private btnClearWps = h('button', { type: 'button', title: 'Remove the waypoints of the path ending here' }, 'Clear waypoints');
  private st: PanelState | null = null;

  constructor(meta: BattleMeta, nodes: ReadonlyMap<string, FlatOobEntry>, private act: PanelActions) {
    const units = h('datalist', { id: 'ed-units' });
    for (const [id, e] of nodes) units.append(h('option', { value: id }, e.node.name));
    for (const s of meta.sources) {
      const box = h('input', { type: 'checkbox', value: s.id });
      this.sourceBoxes.set(s.id, box);
      this.sources.append(h('label', { title: s.citation }, box, ` ${s.id}`, h('span', { class: 'muted' }, ` ${s.citation}`)));
    }
    if (!meta.sources.length) this.sources.append(h('span', { class: 'muted' }, 'No sources in battle.json'));

    this.form = h(
      'div',
      { class: 'ed-form' },
      row('formation', this.formation),
      row('state', this.state),
      row('men', this.men),
      row('morale', this.morale),
      row('facing °', this.facing),
      row('melee with', h('div', { class: 'ed-melee' }, this.meleeChips, this.meleeInput)),
      row('confidence', this.confidence),
      row('note', this.note),
      h('div', { class: 'ed-field' }, h('span', {}, 'sources'), this.sources),
      h('div', { class: 'ed-buttons' }, this.btnCreate, this.btnCopy, this.btnDelete, this.btnClearWps),
    );
    const btnPlace = h('button', { type: 'button' }, 'Place at view centre');
    this.absent = h('div', { class: 'ed-absent' }, h('div', {}, 'Not on the map at this time.'), btnPlace, this.btnCopy.cloneNode(true));
    this.el = h(
      'div',
      { class: 'panel editor' },
      h('div', { class: 'panel-head' }, 'Keyframe'),
      h('div', { class: 'pad' }, this.head, this.hint, this.form, this.absent, h('div', { class: 'ed-sub' }, 'Keyframes'), this.list),
      units,
    );

    const num = (el: HTMLInputElement, key: 'men' | 'morale' | 'facing') =>
      el.addEventListener('change', () => {
        const v = Number(el.value);
        if (el.value === '' || !Number.isFinite(v)) return this.refresh();
        act.patch({ [key]: key === 'facing' ? ((Math.round(v) % 360) + 360) % 360 : Math.round(v) });
      });
    num(this.men, 'men');
    num(this.morale, 'morale');
    num(this.facing, 'facing');
    this.formation.addEventListener('change', () => act.patch({ formation: this.formation.value as Keyframe['formation'] }));
    this.confidence.addEventListener('change', () => act.patch({ confidence: this.confidence.value as Keyframe['confidence'] }));
    this.state.addEventListener('change', () => {
      const state = this.state.value as Keyframe['state'];
      // meleeWith is only valid in melee: drop it when leaving that state.
      act.patch(state === 'melee' ? { state } : { state, meleeWith: undefined });
    });
    this.note.addEventListener('change', () => act.patch({ note: this.note.value.trim() || undefined }));
    this.meleeInput.addEventListener('change', () => {
      const id = this.meleeInput.value.trim();
      this.meleeInput.value = '';
      const cur = this.st?.kf?.meleeWith ?? [];
      if (id && nodes.has(id) && !cur.includes(id) && id !== this.st?.unitId) act.patch({ meleeWith: [...cur, id] });
    });
    this.meleeChips.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id;
      const cur = this.st?.kf?.meleeWith ?? [];
      if (id) act.patch({ meleeWith: cur.filter((x) => x !== id).length ? cur.filter((x) => x !== id) : undefined });
    });
    this.sources.addEventListener('change', () => {
      act.patch({ sourceRefs: [...this.sourceBoxes].filter(([, b]) => b.checked).map(([id]) => id) });
    });
    this.btnCreate.addEventListener('click', () => act.create());
    this.btnDelete.addEventListener('click', () => act.remove());
    this.btnClearWps.addEventListener('click', () => act.clearWaypoints());
    btnPlace.addEventListener('click', () => act.place());
    for (const b of [this.btnCopy, this.absent.lastElementChild!]) b.addEventListener('click', () => act.copyForward());
    this.list.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-t]')?.dataset.t;
      if (t) act.seek(t);
    });
    // Buttons must not keep focus, or Space (play/pause) would also press them.
    this.el.addEventListener('pointerup', (e) => {
      if (e.target instanceof HTMLButtonElement) queueMicrotask(() => (e.target as HTMLElement).blur());
    });
    this.update(null);
  }

  update(st: PanelState | null): void {
    this.st = st;
    this.refresh();
  }

  private refresh(): void {
    const st = this.st;
    this.el.classList.toggle('empty', !st);
    if (!st) {
      setText(this.head, 'Select a unit in the order of battle or on the map.');
      setText(this.hint, '');
      this.form.hidden = true;
      this.absent.hidden = true;
      this.list.replaceChildren();
      return;
    }
    this.head.replaceChildren(h('b', {}, st.unitName), ` @ ${st.clock} `, h('span', { class: st.exists ? 'ed-on' : 'ed-off' }, st.exists ? '● keyframe' : '○ interpolated'));
    setText(this.hint, st.hint);
    const kf = st.kf;
    this.form.hidden = !kf;
    this.absent.hidden = !!kf;
    (this.absent.lastElementChild as HTMLButtonElement).disabled = !st.canCopyForward;
    if (kf) {
      setValue(this.formation, kf.formation);
      setValue(this.state, kf.state);
      setValue(this.men, String(kf.men));
      setValue(this.morale, String(kf.morale));
      setValue(this.facing, String(kf.facing));
      setValue(this.confidence, kf.confidence);
      setValue(this.note, st.exists ? (kf.note ?? '') : '');
      this.meleeChips.replaceChildren(
        ...(kf.meleeWith ?? []).map((id) => h('span', { class: 'ed-chip', 'data-id': id, title: 'Remove' }, `${id} ×`)),
      );
      this.meleeInput.disabled = kf.state !== 'melee';
      for (const [id, b] of this.sourceBoxes) b.checked = kf.sourceRefs.includes(id);
      this.btnCreate.disabled = st.exists;
      this.btnDelete.disabled = !st.exists;
      this.btnCopy.disabled = !st.canCopyForward;
      this.btnClearWps.disabled = !st.exists || !kf.waypoints?.length;
    }
    this.list.replaceChildren(
      ...(st.rows.length
        ? st.rows.map((r) => h('div', { class: `ed-kf${r.current ? ' current' : ''}`, 'data-t': r.t }, r.label))
        : [h('div', { class: 'muted' }, 'No keyframes of its own.')]),
    );
  }
}

/** Live validation issues; clicking one reports it. */
export class IssueList {
  readonly el: HTMLElement;
  private head = h('div', { class: 'panel-head' }, 'Validation');
  private list = h('div', { class: 'ed-issues' });
  private issues: ValidationIssue[] = [];

  constructor(onPick: (issue: ValidationIssue) => void) {
    this.el = h('div', { class: 'panel' }, this.head, this.list);
    this.list.addEventListener('click', (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i;
      const issue = i === undefined ? undefined : this.issues[Number(i)];
      if (issue) onPick(issue);
    });
  }

  get errors(): number {
    return this.issues.filter((i) => i.level === 'error').length;
  }

  update(issues: ValidationIssue[]): void {
    this.issues = issues;
    const errs = this.errors;
    setText(this.head, `Validation: ${errs} error${errs === 1 ? '' : 's'}, ${issues.length - errs} warning${issues.length - errs === 1 ? '' : 's'}`);
    this.list.replaceChildren(
      ...(issues.length
        ? issues.map((iss, i) =>
            h('div', { class: `ed-issue ${iss.level}`, 'data-i': String(i), title: 'Jump to it' }, h('b', {}, iss.level === 'error' ? '✖ ' : '⚠ '), h('code', {}, iss.path), ` ${iss.message}`),
          )
        : [h('div', { class: 'pad muted' }, 'No issues.')]),
    );
  }
}
