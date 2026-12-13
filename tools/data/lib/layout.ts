import type { Formation, OobNode } from '../../../src/data/schema';
import { CAV_SPACING, frontage, GUN_SPACING, INF_SPACING, slotLayout } from '../../../src/sim/formation';
import { local, type Vec } from './geo';

/** 1 figure = 25 men (global constraint; casualties.ts keeps its own private copy). */
export const MEN_PER_FIGURE = 25;
const SLOT_GAP = 1.2; // track.ts: inherited children sit 1.2 x the widest child's frontage apart

const figs = (men: number): number => Math.round(men / MEN_PER_FIGURE);

/** Frontage and depth (metres) a unit occupies on the map in `formation`, matching the renderer's layouts. */
export function footprint(node: OobNode, formation: Formation, men = node.men): { front: number; depth: number } {
  const kids = node.children ?? [];
  if (kids.length) {
    let maxF = 0;
    let maxD = 0;
    for (const k of kids) {
      const f = footprint(k, formation, node.men > 0 ? (men * k.men) / node.men : 0);
      maxF = Math.max(maxF, f.front);
      maxD = Math.max(maxD, f.depth);
    }
    return { front: (kids.length - 1) * SLOT_GAP * maxF + maxF, depth: maxD };
  }
  const n = figs(men);
  if (n <= 0) return { front: 0, depth: 0 };
  const sp = node.arm === 'cavalry' ? CAV_SPACING : node.arm === 'artillery' ? GUN_SPACING : INF_SPACING;
  const ys = slotLayout(node.arm, formation, n, node.guns).map((p) => p[1]);
  const front = node.arm === 'artillery' ? Math.max(1, node.guns ?? 1) * GUN_SPACING : frontage(node.arm, formation, n);
  return { front, depth: Math.max(...ys) - Math.min(...ys) + sp };
}

export interface RowItem {
  id: string;
  formation: Formation;
  men?: number;
  /** extra space before this item, metres (added to the row gap) */
  pad?: number;
}

/**
 * Side-by-side placement along a unit-facing row centred on `anchor`: items run from the row's left to its
 * right (as seen facing `facing`), `gap` metres apart edge to edge.
 */
export function row(nodes: (id: string) => OobNode, anchor: Vec, facing: number, items: RowItem[], gap: number): Map<string, Vec> {
  const widths = items.map((it) => footprint(nodes(it.id), it.formation, it.men).front);
  const pads = items.map((it, i) => (i === 0 ? 0 : gap + (it.pad ?? 0)));
  const total = widths.reduce((a, w) => a + w, 0) + pads.reduce((a, p) => a + p, 0);
  const out = new Map<string, Vec>();
  let x = -total / 2;
  items.forEach((it, i) => {
    x += pads[i]!;
    out.set(it.id, local(anchor, facing, x + widths[i]! / 2, 0));
    x += widths[i]!;
  });
  return out;
}
