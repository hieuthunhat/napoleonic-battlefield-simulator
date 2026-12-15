import { Color, Container, Graphics } from 'pixi.js';
import type { BattleMeta } from '../data/schema';
import type { UnitSnapshot } from '../sim/snapshot';
import { aggregateBlocks, type Block, type BlockGroups } from './blockModel';
import type { Camera } from './camera';
import { STATE_COLOURS, UNIFORMS } from './palette';

const MIN_W_PX = 8;
const MIN_D_PX = 5;
const ICON_PX = 6;
const ARROW_PX = 22;
const LABEL_GAP_PX = 3;
const FLAG_PX = 12;
const VIEW_MARGIN_PX = 120;

/**
 * Colour strings resolved to numbers once: Pixi parses a string colour on every fill/stroke call, which
 * showed up in the per-frame block redraw profile (Task 18).
 */
const colourCache = new Map<string, number>();
const hex = (c: string): number => {
  let n = colourCache.get(c);
  if (n === undefined) colourCache.set(c, (n = new Color(c).toNumber()));
  return n;
};
const BORDER = hex('#111111');
const BLACK = hex('#000000');
const WHITE = hex('#ffffff');
const POLE = hex('#3a2a1a');

interface Tier {
  root: Container;
  g: Graphics;
}

/**
 * Where a drawn block wants its name: centred above (x, y) in world metres, lifted by `liftPx` screen
 * pixels. The text itself is drawn by the overlays, where it competes with every other map label.
 */
export interface BlockLabel {
  id: string;
  name: string;
  men: number;
  tier: 'brigade' | 'division';
  x: number;
  y: number;
  liftPx: number;
  /** the tier's cross-fade alpha */
  alpha: number;
}

/**
 * Far zoom: division blocks; mid zoom: brigade blocks, shaped by their formation. Both aggregate from
 * leaf snapshots (R10), one block per spatial cluster of the group's members (clusterLeaves). Drawn in world metres with line widths and decorations
 * sized in screen pixels (× m/px). Block names are not drawn here: `labels` lists where they go.
 */
export class BlockLayer {
  private far: Tier;
  private mid: Tier;
  private colours = new Map<string, string>();
  /** label anchors of the primary blocks drawn by the last draw() */
  readonly labels: BlockLabel[] = [];

  constructor(parent: Container, private groups: BlockGroups, meta: BattleMeta) {
    for (const b of meta.belligerents) this.colours.set(b.id, b.colour);
    this.mid = this.tier('mid');
    this.far = this.tier('far');
    parent.addChild(this.mid.root, this.far.root);
  }

  private tier(label: string): Tier {
    const root = Object.assign(new Container(), { label: `blocks-${label}` });
    const g = new Graphics();
    root.addChild(g);
    return { root, g };
  }

  draw(snapshots: ReadonlyMap<string, UnitSnapshot>, camera: Camera, alphas: { mid: number; far: number }): void {
    this.labels.length = 0;
    this.drawTier(this.mid, this.groups.brigades, snapshots, camera, alphas.mid, false);
    this.drawTier(this.far, this.groups.divisions, snapshots, camera, alphas.far, true);
  }

  private drawTier(
    t: Tier,
    groups: Map<string, string[]>,
    snaps: ReadonlyMap<string, UnitSnapshot>,
    cam: Camera,
    alpha: number,
    far: boolean,
  ): void {
    t.root.alpha = alpha;
    t.root.visible = alpha > 0;
    t.g.clear();
    if (alpha <= 0) return;
    const px = cam.metresPerPixel;
    const [vx0, vy0] = cam.screenToWorld(-VIEW_MARGIN_PX, -VIEW_MARGIN_PX);
    const [vx1, vy1] = cam.screenToWorld(cam.viewW + VIEW_MARGIN_PX, cam.viewH + VIEW_MARGIN_PX);
    for (const [id, leaves] of groups) {
      // one block per spatial cluster of the group's members; the label only on the largest
      for (const b of aggregateBlocks(id, leaves, snaps, this.groups.nodes)) {
        if (b.cx < vx0 || b.cx > vx1 || b.cy < vy0 || b.cy > vy1) continue;
        const halfH = this.drawBlock(t.g, b, px, far);
        if (b.primary) {
          const flag = far || b.state === 'routed' ? 0 : FLAG_PX;
          this.labels.push({
            id, name: b.name, men: b.men, tier: far ? 'division' : 'brigade',
            x: b.cx, y: b.cy - halfH, liftPx: flag + LABEL_GAP_PX, alpha,
          });
        }
      }
    }
  }

  /** Returns the half-height of the block's screen-aligned bounding box, in metres. */
  private drawBlock(g: Graphics, b: Block, px: number, far: boolean): number {
    const w = Math.max(b.w, MIN_W_PX * px) / 2;
    const d = Math.max(b.d, MIN_D_PX * px) / 2;
    const rx = Math.cos(b.facing), ry = Math.sin(b.facing);
    const fx = Math.sin(b.facing), fy = -Math.cos(b.facing);
    const pt = (u: number, v: number): [number, number] => [b.cx + rx * u + fx * v, b.cy + ry * u + fy * v];
    const corners = [pt(-w, -d), pt(w, -d), pt(w, d), pt(-w, d)];
    const colour = hex(this.colours.get(b.side) ?? '#888888');
    g.poly(corners.flat()).fill({ color: colour, alpha: 0.85 }).stroke({ color: BORDER, width: px, alpha: 0.9 });

    // flag at the front centre (mid) — pixel flag in screen-px units
    if (!far && b.state !== 'routed') {
      const [fx0, fy0] = pt(0, d);
      const cols = b.state === 'surrendered' ? ['#ffffff', '#ffffff', '#ffffff'] : (UNIFORMS[b.uniform]?.flag ?? ['#999999', '#f2f2f2', '#999999']);
      const top = fy0 - FLAG_PX * px;
      g.rect(fx0, top, px * 1.5, FLAG_PX * px).fill(POLE);
      for (let c = 0; c < 3; c++) g.rect(fx0 + (1.5 + c * 3) * px, top, 3 * px, 5 * px).fill(hex(cols[c]!));
    }

    // state icon: coloured square at the centre; "!" for wavering/routed, white flag when surrendered
    const s = ICON_PX * px;
    const [ix, iy] = far ? [b.centroid[0], b.centroid[1]] : [b.cx, b.cy];
    g.rect(ix - s / 2, iy - s / 2, s, s).fill(hex(STATE_COLOURS[b.state] ?? '#444444')).stroke({ color: BLACK, width: px });
    if (b.state === 'wavering' || b.state === 'routed') {
      g.rect(ix - px / 2, iy - s / 2 + px, px, s * 0.45).fill(WHITE);
      g.rect(ix - px / 2, iy + s / 2 - 2 * px, px, px).fill(WHITE);
    } else if (b.state === 'surrendered') {
      g.rect(ix - px / 2, iy - s / 2 + px, px, s - 2 * px).fill(POLE);
      g.rect(ix + px / 2, iy - s / 2 + px, s / 2 - px, s / 3).fill(WHITE);
    }

    // heading arrow while moving
    if (b.moving) {
      const hx = Math.sin(b.heading), hy = -Math.cos(b.heading);
      const len = Math.max(ARROW_PX * px, Math.max(w, d) * 1.2);
      const [ox, oy] = far ? b.centroid : [b.cx, b.cy];
      const tx = ox + hx * len, ty = oy + hy * len;
      const ah = 7 * px;
      const head = [tx, ty, tx - hx * ah - hy * ah * 0.6, ty - hy * ah + hx * ah * 0.6, tx - hx * ah + hy * ah * 0.6, ty - hy * ah - hx * ah * 0.6];
      g.moveTo(ox, oy).lineTo(tx - hx * ah * 0.5, ty - hy * ah * 0.5).stroke({ color: BLACK, width: 4 * px, alpha: 0.6 });
      g.moveTo(ox, oy).lineTo(tx - hx * ah * 0.5, ty - hy * ah * 0.5).stroke({ color: WHITE, width: 2 * px });
      g.poly(head).fill(WHITE).stroke({ color: BLACK, width: px, alpha: 0.6 });
    }
    return Math.max(...corners.map((c) => Math.abs(c[1] - b.cy)));
  }
}
