import type { BattleData, OobNode } from '../../../src/data/schema';
import { flattenOob } from '../../../src/data/validate';
import { placeFigures, type Figure } from '../../../src/sim/figures';
import { meleeKey, type Obstacles } from '../../../src/sim/overlap';
import { TrackSource } from '../../../src/sim/track';
import { clockText } from '../../../src/sim/time';
import { MEN_PER_FIGURE } from './layout';

/** Half a file: a box round a unit's figures, so one-rank lines still have an inside. */
const BOX_MARGIN = 3;

interface Box {
  id: string;
  side: string;
  rx: number; ry: number; fx: number; fy: number;
  umin: number; umax: number; vmin: number; vmax: number;
}

function inPoly(pts: [number, number][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export interface SanityIssue {
  kind: 'friendly-overlap' | 'enemy-overlap' | 'obstacle';
  a: string;
  b?: string;
  first: string;
  samples: number;
  /** most figures involved in one sample */
  worst: number;
}

/**
 * Data-level look at what the renderer will draw, before anti-overlap: figures of one leaf inside another
 * leaf's oriented box (friendly or enemy) and figures inside buildings or walls. Exempt, as in the renderer's
 * resolveOverlap: the two sides of a melee pair (`meleeWith`, either direction, a parent standing for its
 * leaves). Also exempt: two friendly leaves in melee with a common enemy at that moment (intermixed in the
 * same melee) — the renderer never separates friends, so this only relaxes the data check.
 * Samples every `stepM` battle-minutes over [fromM, toM].
 */
export function sanityCheck(data: BattleData, obstacles: Obstacles, fromM: number, toM: number, stepM = 5): SanityIssue[] {
  const flat = flattenOob(data.oob);
  const leaves = [...flat].filter(([, e]) => !e.node.children?.length).map(([id, e]) => [id, e.node] as [string, OobNode]);
  const src = new TrackSource(data);
  const issues = new Map<string, SanityIssue>();
  const note = (kind: SanityIssue['kind'], a: string, b: string | undefined, m: number, count: number) => {
    const key = `${kind}|${a}|${b ?? ''}`;
    const it = issues.get(key);
    if (it) {
      it.samples++;
      it.worst = Math.max(it.worst, count);
    } else issues.set(key, { kind, a, b, first: clockText(data.meta, m), samples: 1, worst: count });
  };
  const polys = [...obstacles.polys, ...obstacles.rects.map(([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as [number, number][])];
  const polyBox = polys.map((p) => {
    const xs = p.map((q) => q[0]);
    const ys = p.map((q) => q[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
  });

  for (let m = fromM; m <= toM + 1e-9; m += stepM) {
    const snaps = src.at(m);
    const figsBy = new Map<string, Figure[]>();
    const melee = new Set<string>();
    /** leaf -> the leaves it is in melee with (both directions, parents expanded to their leaves) */
    const foes = new Map<string, Set<string>>();
    const addFoe = (a: string, b: string) => {
      if (!foes.has(a)) foes.set(a, new Set());
      foes.get(a)!.add(b);
    };
    for (const [id, node] of leaves) {
      const s = snaps.get(id);
      if (!s) continue;
      const n = Math.round(s.men / MEN_PER_FIGURE);
      if (n <= 0) continue;
      let enemy: [number, number] | undefined;
      for (const o of s.meleeWith) {
        const os = snaps.get(o) ?? [...snaps.values()].find((x) => flat.get(x.id)?.parentId === o);
        if (os && !enemy) enemy = os.pos;
        melee.add(meleeKey(id, o));
        addFoe(id, o);
        addFoe(o, id);
        for (const [lid, e] of flat) {
          if (e.parentId !== o) continue;
          melee.add(meleeKey(id, lid));
          addFoe(id, lid);
          addFoe(lid, id);
        }
      }
      figsBy.set(id, placeFigures(node, s, m, Array.from({ length: n }, (_, i) => i), s.state === 'melee' ? enemy : undefined));
    }
    const boxes: Box[] = [];
    for (const [id, figs] of figsBy) {
      const s = snaps.get(id)!;
      const a = s.facing;
      const b: Box = {
        id, side: flat.get(id)!.node.side,
        rx: Math.cos(a), ry: Math.sin(a), fx: Math.sin(a), fy: -Math.cos(a),
        umin: Infinity, umax: -Infinity, vmin: Infinity, vmax: -Infinity,
      };
      for (const f of figs) {
        const u = f.x * b.rx + f.y * b.ry;
        const v = f.x * b.fx + f.y * b.fy;
        b.umin = Math.min(b.umin, u); b.umax = Math.max(b.umax, u);
        b.vmin = Math.min(b.vmin, v); b.vmax = Math.max(b.vmax, v);
      }
      b.umin -= BOX_MARGIN; b.umax += BOX_MARGIN; b.vmin -= BOX_MARGIN; b.vmax += BOX_MARGIN;
      boxes.push(b);
    }
    for (const [id, figs] of figsBy) {
      const side = flat.get(id)!.node.side;
      const garrison = snaps.get(id)!.formation === 'garrison';
      let inObst = 0;
      for (const f of figs) {
        for (let i = 0; i < polys.length; i++) {
          const bb = polyBox[i]!;
          if (f.x < bb[0] || f.x > bb[2] || f.y < bb[1] || f.y > bb[3]) continue;
          if (inPoly(polys[i]!, f.x, f.y)) { inObst++; break; }
        }
      }
      if (inObst >= (garrison ? 4 : 2)) note('obstacle', id, garrison ? 'garrison' : undefined, m, inObst);
      const myFoes = foes.get(id);
      for (const b of boxes) {
        if (b.id === id || melee.has(meleeKey(id, b.id))) continue;
        // friends fighting the same enemy are intermixed in that melee: not an overlap
        if (b.side === side && myFoes && [...myFoes].some((f) => foes.get(b.id)?.has(f))) continue;
        let c = 0;
        for (const f of figs) {
          const u = f.x * b.rx + f.y * b.ry;
          const v = f.x * b.fx + f.y * b.fy;
          if (u > b.umin && u < b.umax && v > b.vmin && v < b.vmax) c++;
        }
        if (c > 0) note(b.side === side ? 'friendly-overlap' : 'enemy-overlap', id, b.id, m, c);
      }
    }
  }
  return [...issues.values()];
}
