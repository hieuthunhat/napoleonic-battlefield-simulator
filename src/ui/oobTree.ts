import type { BattleMeta, OobNode } from '../data/schema';
import { h } from './dom';

/**
 * Collapsible order-of-battle tree of every army (spec §5.1). Clicking a name selects the unit; the
 * caret only expands or collapses. Armies and corps start expanded.
 */
export class OobTree {
  readonly el: HTMLElement;
  private rows = new Map<string, HTMLElement>();
  private parents = new Map<string, string | null>();
  private selected: string | null = null;
  private tree: HTMLElement;

  constructor(meta: BattleMeta, oob: OobNode[], onSelect: (id: string) => void) {
    const tree = (this.tree = h('ul', { class: 'oob-tree' }));
    const build = (n: OobNode, parent: string | null, depth: number): HTMLElement => {
      this.parents.set(n.id, parent);
      const kids = n.children ?? [];
      const side = meta.belligerents.find((b) => b.id === n.side);
      const caret = h('button', { class: 'oob-caret', 'aria-label': 'Expand' }, kids.length ? '▸' : '');
      if (!kids.length) caret.disabled = true;
      const name = h(
        'span',
        { class: 'oob-name', 'data-id': n.id, title: n.commander ? `${n.name} (${n.commander})` : n.name },
        depth === 0 ? h('span', { class: 'swatch', style: `background:${side?.colour ?? '#888'}` }) : '',
        n.name,
      );
      const row = h('div', { class: 'oob-row' }, caret, name, h('span', { class: 'oob-men' }, n.men.toLocaleString('en-GB')));
      const li = h('li', {}, row);
      this.rows.set(n.id, li);
      if (kids.length) {
        const ul = h('ul', {});
        for (const k of kids) ul.append(build(k, n.id, depth + 1));
        li.append(ul);
        this.setOpen(li, depth < 2);
      }
      return li;
    };
    for (const root of oob) tree.append(build(root, null, 0));
    tree.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const caret = t.closest('.oob-caret');
      if (caret) {
        const li = caret.closest('li')!;
        this.setOpen(li, !li.classList.contains('open'));
        return;
      }
      const name = t.closest<HTMLElement>('.oob-name');
      if (name?.dataset.id) onSelect(name.dataset.id);
    });
    this.el = h('div', { class: 'panel oob' }, h('div', { class: 'panel-head' }, 'Order of battle'), tree);
  }

  private setOpen(li: HTMLElement, open: boolean): void {
    li.classList.toggle('open', open);
    const caret = li.querySelector(':scope > .oob-row > .oob-caret');
    if (caret && li.querySelector(':scope > ul')) caret.textContent = open ? '▾' : '▸';
  }

  /** Highlights the unit, expands its ancestors and scrolls it into view. */
  setSelected(id: string | null): void {
    if (id === this.selected) return;
    if (this.selected) this.rows.get(this.selected)?.classList.remove('selected');
    this.selected = id;
    const li = id ? this.rows.get(id) : undefined;
    if (!li) return;
    li.classList.add('selected');
    for (let p = this.parents.get(id!) ?? null; p; p = this.parents.get(p) ?? null) {
      const pl = this.rows.get(p);
      if (pl) this.setOpen(pl, true);
    }
    // Scroll inside the tree only (scrollIntoView would also scroll the side column).
    const row = li.querySelector<HTMLElement>('.oob-row');
    const tree = this.tree;
    if (!row) return;
    const top = row.getBoundingClientRect().top - tree.getBoundingClientRect().top + tree.scrollTop;
    if (top < tree.scrollTop) tree.scrollTop = top;
    else if (top + row.offsetHeight > tree.scrollTop + tree.clientHeight) tree.scrollTop = top + row.offsetHeight - tree.clientHeight;
  }
}
