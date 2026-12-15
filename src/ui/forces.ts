import type { BattleMeta, OobNode } from '../data/schema';
import type { UnitSnapshot } from '../sim/snapshot';
import { fmtInt, h, setText } from './dom';

/**
 * Men on the field per side: the sum over leaf units (inherited children carry their share).
 * Surrendered units keep their men in the tracks but are no longer fighting, so they do not count.
 */
export function forceTotals(leafSides: ReadonlyMap<string, string>, snaps: ReadonlyMap<string, UnitSnapshot>): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, side] of leafSides) {
    const s = snaps.get(id);
    if (s && s.state !== 'surrendered') out.set(side, (out.get(side) ?? 0) + s.men);
  }
  return out;
}

/** Lighten a #rrggbb colour toward white so it reads on the dark bar. */
function tint(hex: string, f = 0.45): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const v = parseInt(m[1]!, 16);
  const c = [v >> 16, (v >> 8) & 255, v & 255].map((x) => Math.round(x + (255 - x) * f));
  return `rgb(${c.join(',')})`;
}

/** Strength per belligerent at the current time, against its strength at the start. */
export class ForcesBar {
  readonly el: HTMLElement;
  private leafSides = new Map<string, string>();
  private spans = new Map<string, HTMLElement>();

  constructor(private meta: BattleMeta, oob: OobNode[]) {
    const start = new Map<string, number>();
    const walk = (n: OobNode, top: boolean): void => {
      if (top) start.set(n.side, (start.get(n.side) ?? 0) + n.men);
      if (n.children?.length) n.children.forEach((c) => walk(c, false));
      else this.leafSides.set(n.id, n.side);
    };
    oob.forEach((n) => walk(n, true));
    this.el = h('div', { class: 'forces' }, 'On the field: ');
    meta.belligerents.forEach((b, i) => {
      const v = h('span', {}, '0');
      this.spans.set(b.id, v);
      if (i > 0) this.el.append(' · ');
      this.el.append(
        h('span', { class: 'force', style: `color:${tint(b.colour)}` }, `${b.name} `, v, ` / ${fmtInt(start.get(b.id) ?? 0)}`),
      );
    });
  }

  update(snaps: ReadonlyMap<string, UnitSnapshot>): void {
    const tot = forceTotals(this.leafSides, snaps);
    for (const b of this.meta.belligerents) setText(this.spans.get(b.id)!, fmtInt(Math.round((tot.get(b.id) ?? 0) / 10) * 10));
  }
}
