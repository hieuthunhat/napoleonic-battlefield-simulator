import type { BattleMeta, Formation, UnitState } from '../data/schema';
import type { FlatOobEntry } from '../data/validate';
import type { UnitSnapshot } from '../sim/snapshot';
import { clockText } from '../sim/time';
import { esc, fmtInt, h } from './dom';

/** State colours, from the prototype's STCOL (melee shares the engaged red). */
export const STCOL: Record<UnitState, string> = {
  holding: '#2e7d32',
  'forming-up': '#1565c0',
  marching: '#1565c0',
  engaged: '#b71c1c',
  melee: '#b71c1c',
  wavering: '#b8860b',
  routed: '#d00000',
  rallying: '#6a1b9a',
  surrendered: '#666',
};

const FORMNAME: Record<Formation, string> = {
  line: 'Line',
  column: 'Column',
  square: 'Square',
  'open-order': 'Open order',
  garrison: 'Holding buildings',
  battery: 'Battery',
};

export interface UnitCardDeps {
  meta: BattleMeta;
  nodes: ReadonlyMap<string, FlatOobEntry>;
  /**
   * battle-minute of the unit's first snapshot from its own or an ancestor's track; undefined if none.
   * The card falls back to its leaf descendants (see `arrivalOf`).
   */
  arrival(id: string): number | undefined;
}

/**
 * When a unit first appears: from its own or an ancestor's track, else (a formation tracked only
 * through its subordinates) the earliest arrival among its leaf descendants.
 */
export function arrivalOf(
  id: string,
  arrival: (id: string) => number | undefined,
  leaves: readonly string[],
): number | undefined {
  const own = arrival(id);
  if (own !== undefined) return own;
  let best: number | undefined;
  for (const l of leaves) {
    const a = arrival(l);
    if (a !== undefined && (best === undefined || a < best)) best = a;
  }
  return best;
}

const stateName = (s: UnitState): string => (s[0]!.toUpperCase() + s.slice(1)).replace('-', ' ');

function bar(pct: number, col: string): string {
  const w = Math.max(0, Math.min(100, pct)).toFixed(1);
  return `<div class="bar"><div style="width:${w}%;background:${col}"></div></div>`;
}

/**
 * Selected-unit card (spec §5.1): parent chain, commander, nation, formation, state, men now / at
 * start, morale, note, and the current keyframe's confidence and sources. Rebuilds its HTML only when
 * the rendered content changes.
 */
export class UnitCard {
  readonly el: HTMLElement;
  private html = '';
  private leaves = new Map<string, string[]>();

  constructor(private deps: UnitCardDeps) {
    this.el = h('div', { class: 'panel card' });
    const collect = (id: string): string[] => {
      const kids = deps.nodes.get(id)?.node.children ?? [];
      return kids.length ? kids.flatMap((k) => collect(k.id)) : [id];
    };
    for (const id of deps.nodes.keys()) this.leaves.set(id, collect(id));
  }

  update(id: string | null, m: number, snaps: ReadonlyMap<string, UnitSnapshot>): void {
    const html = this.render(id, m, snaps);
    if (html !== this.html) {
      this.html = html;
      this.el.innerHTML = html;
    }
  }

  private render(id: string | null, m: number, snaps: ReadonlyMap<string, UnitSnapshot>): string {
    const { meta, nodes } = this.deps;
    const entry = id ? nodes.get(id) : undefined;
    if (!id || !entry) return '<i>Click a unit on the map or in the order of battle</i>';
    const n = entry.node;
    const side = meta.belligerents.find((b) => b.id === n.side);
    const chain: string[] = [];
    for (let p = entry.parentId; p; p = nodes.get(p)?.parentId ?? null) chain.unshift(nodes.get(p)!.node.name);

    let out =
      `<div class="card-title"><span class="swatch" style="background:${esc(side?.colour ?? '#888')}"></span> ${esc(n.name)}</div>` +
      (chain.length ? `<div class="card-chain">${chain.map(esc).join(' › ')}</div>` : '') +
      `<div class="card-sub">${esc([n.nation, side?.name].filter(Boolean).join(' · '))}</div>` +
      (n.commander ? `<div class="card-sub">Commander: ${esc(n.commander)}</div>` : '') +
      '<hr>';

    const s = snaps.get(id);
    if (!s) {
      const leafSnaps = (this.leaves.get(id) ?? []).map((l) => snaps.get(l)).filter((x): x is UnitSnapshot => !!x);
      if (leafSnaps.length > 0) {
        // Untracked parent (ruling R10): summarise its subordinate units on the field.
        const men = leafSnaps.reduce((a, x) => a + x.men, 0);
        return (
          out +
          `<div>Men: ${fmtInt(men)} / ${fmtInt(n.men)}</div>${bar(n.men > 0 ? (men / n.men) * 100 : 0, '#b22')}` +
          '<div class="muted">Positions are tracked for its subordinate units.</div>'
        );
      }
      const a = arrivalOf(id, this.deps.arrival, this.leaves.get(id) ?? []);
      if (a !== undefined && m < a) return out + `<i>Not yet on the field (arrives ${esc(clockText(meta, a))})</i>`;
      return out + '<i>Not on the field</i>';
    }

    // A tracked parent: its strength is what its subordinate units have left (their own tracks may have
    // lost more men than the parent's track says).
    let menNow = s.men;
    if (n.children?.length) {
      let sum = 0, any = false;
      for (const l of this.leaves.get(id) ?? []) {
        const ls = snaps.get(l);
        if (ls) {
          sum += ls.men;
          any = true;
        }
      }
      if (any) menNow = sum;
    }
    if (menNow <= 0) out += `<div class="destroyed">Destroyed</div>`;
    else {
      out +=
        `<div>Formation: <b>${s.state === 'surrendered' ? '—' : esc(FORMNAME[s.formation])}</b></div>` +
        `<div>State: <b style="color:${esc(STCOL[s.state])}">${esc(stateName(s.state))}</b></div>`;
    }
    const men = Math.round(menNow);
    out += `<div>Men: ${fmtInt(men)} / ${fmtInt(n.men)}</div>${bar(n.men > 0 ? (men / n.men) * 100 : 0, '#b22')}`;
    if (menNow > 0) {
      const mor = s.morale;
      out += `<div>Morale</div>${bar(mor, mor > 60 ? '#3a8f3a' : mor > 30 ? '#e0a020' : '#c03030')}`;
    }
    if (s.note) out += `<div class="card-note">${esc(s.note)}</div>`;
    const cites = s.sourceRefs.map((r) => meta.sources.find((x) => x.id === r)?.citation ?? r);
    out +=
      `<div class="card-src"><span class="conf conf-${esc(s.confidence)}">${esc(s.confidence)}</span>` +
      cites.map((c) => `<div>${esc(c)}</div>`).join('') +
      '</div>';
    return out;
  }
}
