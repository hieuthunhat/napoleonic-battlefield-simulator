import { Container, Particle, ParticleContainer, type Rectangle, type Texture } from 'pixi.js';
import type { OobNode } from '../data/schema';
import type { Body } from '../sim/casualties';
import type { Figure, Pose } from '../sim/figures';
import { gunPositions } from '../sim/formation';
import type { UnitSnapshot } from '../sim/snapshot';
import { quadrantOf, type Atlas, type Quadrant } from './atlas';
import type { Camera } from './camera';
import { DETAIL_MPP } from './detailAtlas';

/** Prototype markers sit 12 px (30 m) above the topmost figure of the unit; detailed ones 11 m. */
const MARKER_ABOVE_COARSE = 30;
const MARKER_ABOVE_DETAIL = 11;
const BODY_MARGIN = 50;
const POSE_INDEX: Record<Pose, number> = { stand: 0, walk: 1, fire: 2, 'hands-up': 3, fallen: 4 };

/**
 * A pool of particles in one ParticleContainer; grows, never shrinks, no per-frame allocation. Each
 * particle takes its anchor from its texture's defaultAnchor (set per frame by the atlas).
 */
class Pool {
  readonly pc: ParticleContainer;
  private items: Particle[] = [];
  private used = 0;

  constructor(texture: Texture, private scale: number) {
    this.pc = new ParticleContainer({
      texture,
      dynamicProperties: { position: true, vertex: true, uvs: true, color: true, rotation: false },
    });
  }

  begin(): void {
    this.used = 0;
  }

  add(tex: Texture, x: number, y: number): void {
    let p = this.items[this.used];
    if (!p) {
      p = new Particle({ texture: tex, scaleX: this.scale, scaleY: this.scale });
      this.items.push(p);
    }
    p.texture = tex;
    p.x = x;
    p.y = y;
    p.anchorX = tex.defaultAnchor?.x ?? 0;
    p.anchorY = tex.defaultAnchor?.y ?? 0;
    this.used++;
  }

  end(): void {
    const arr = this.pc.particleChildren;
    arr.length = this.used;
    for (let i = 0; i < this.used; i++) arr[i] = this.items[i];
    this.pc.update();
  }
}

interface UnitAcc {
  n: number;
  minX: number;
  maxX: number;
  minY: number;
  /** index into figs of the flag bearer (the figure flagged `bearer`, else the unit's first) */
  bearer: number;
}

/** One atlas with its own pools (a ParticleContainer draws from a single texture source). */
class PoolSet {
  readonly bodies: Pool;
  readonly guns: Pool;
  readonly figs: Pool;
  readonly top: Pool;
  readonly figCache = new Map<OobNode, Texture[]>();
  readonly texel: number;
  readonly markerAbove: number;

  constructor(readonly atlas: Atlas, bodiesLayer: Container, figuresLayer: Container, markerAbove: number) {
    this.texel = atlas.metresPerTexel;
    this.markerAbove = markerAbove;
    const mk = () => new Pool(atlas.texture, this.texel);
    this.bodies = mk();
    this.guns = mk();
    this.figs = mk();
    this.top = mk();
    bodiesLayer.addChild(this.bodies.pc);
    figuresLayer.addChild(this.guns.pc, this.figs.pc, this.top.pc);
  }

  get all(): Pool[] {
    return [this.bodies, this.guns, this.figs, this.top];
  }

  /** Snap to the texel grid, as the prototype rounds figure positions to whole pixels. */
  snap(v: number): number {
    return Math.round(v / this.texel) * this.texel;
  }

  tex(r: Rectangle): Texture {
    return this.atlas.sub(r);
  }

  /** Figure texture via a per-unit cache (the atlas lookup builds a string key per call). */
  figTex(node: OobNode, pose: Pose, frame: 0 | 1, q: Quadrant): Texture {
    let c = this.figCache.get(node);
    if (!c) this.figCache.set(node, (c = []));
    const k = POSE_INDEX[pose] * 8 + frame * 4 + q;
    return (c[k] ??= this.tex(this.atlas.frame(node.uniform, node.arm, pose, frame, q)));
  }

  clear(): void {
    for (const p of this.all) {
      p.begin();
      p.end();
    }
  }
}

/**
 * Near-zoom figures in the prototype's pixel style: bodies, guns, y-sorted soldiers, then flags and
 * state markers on top. Two atlases: the prototype's (2.5 m per texel) and, when one is given and the
 * camera is at or below DETAIL_MPP, the detailed one (0.5 m per texel). Sprites come from the active
 * atlas via pooled Particles; the other atlas's pools are emptied.
 */
export class FigureLayer {
  private coarse: PoolSet;
  private detail: PoolSet | null;
  private order: number[] = [];
  private texOf: (Texture | null)[] = [];
  private acc = new Map<string, UnitAcc>();
  private active: PoolSet | null = null;

  constructor(
    bodiesLayer: Container,
    figuresLayer: Container,
    atlas: Atlas,
    private nodes: ReadonlyMap<string, OobNode>,
    detail?: Atlas,
  ) {
    this.coarse = new PoolSet(atlas, bodiesLayer, figuresLayer, MARKER_ABOVE_COARSE);
    this.detail = detail ? new PoolSet(detail, bodiesLayer, figuresLayer, MARKER_ABOVE_DETAIL) : null;
  }

  set alpha(a: number) {
    for (const set of [this.coarse, this.detail]) {
      if (!set) continue;
      for (const p of set.all) {
        p.pc.alpha = a;
        p.pc.visible = a > 0;
      }
    }
  }

  /** The atlas for a camera scale (m per CSS px). */
  usesDetail(metresPerPixel: number): boolean {
    return !!this.detail && metresPerPixel <= DETAIL_MPP;
  }

  /**
   * figs: placed (and overlap-resolved) figures; bodies: null to skip; animTime: real seconds,
   * drives the flag wave and the routed-marker blink (frozen while paused, as in the prototype).
   */
  draw(
    figs: readonly Figure[],
    bodies: readonly Body[] | null,
    snapshots: ReadonlyMap<string, UnitSnapshot>,
    camera: Camera,
    animTime = 0,
  ): void {
    const set = this.usesDetail(camera.metresPerPixel) ? this.detail! : this.coarse;
    if (this.active && this.active !== set) this.active.clear();
    this.active = set;
    const atlas = set.atlas;
    const tick = Math.floor(animTime * 60); // prototype frame counter
    // bodies
    set.bodies.begin();
    if (bodies) {
      const [x0, y0] = camera.screenToWorld(0, 0);
      const [x1, y1] = camera.screenToWorld(camera.viewW, camera.viewH);
      for (const b of bodies) {
        if (b.x < x0 - BODY_MARGIN || b.x > x1 + BODY_MARGIN || b.y < y0 - BODY_MARGIN || b.y > y1 + BODY_MARGIN) continue;
        const node = this.nodes.get(b.unitId);
        const t = node ? set.figTex(node, 'fallen', 0, 0) : set.tex(atlas.frame(b.uniform, b.arm, 'fallen', 0, 0));
        set.bodies.add(t, set.snap(b.x), set.snap(b.y));
      }
    }
    set.bodies.end();

    // per-unit accumulators (centroid, bbox, bearer: a stable slot flagged by placeFigures)
    const acc = this.acc;
    for (const a of acc.values()) a.n = 0;
    // Figures come grouped by unit, so the per-unit lookups below are cached on the last unit id; the
    // soldier texture is resolved here too, leaving the y-sorted pass with no map lookups.
    const texOf = this.texOf;
    texOf.length = figs.length;
    let lastId: string | undefined;
    let a: UnitAcc | undefined;
    let node: OobNode | undefined;
    let s: UnitSnapshot | undefined;
    let q0: Quadrant = 0;
    for (let i = 0; i < figs.length; i++) {
      const f = figs[i];
      if (f.unitId !== lastId) {
        lastId = f.unitId;
        a = acc.get(f.unitId);
        if (!a) {
          a = { n: 0, minX: 0, maxX: 0, minY: 0, bearer: -1 };
          acc.set(f.unitId, a);
        }
        node = this.nodes.get(f.unitId);
        s = snapshots.get(f.unitId);
        if (s) q0 = quadrantOf(s.facing);
      }
      if (node && s) {
        let q = q0;
        // the coarse atlas has no end-on horses: N/S-facing cavalry alternate heads by figure
        if (set === this.coarse && node.arm === 'cavalry' && (q === 0 || q === 2)) q = f.idx % 2 === 1 ? 3 : 1;
        texOf[i] = set.figTex(node, f.pose, f.frame, q);
      } else texOf[i] = null;
      if (!a) continue;
      if (a.n === 0) {
        a.minX = a.maxX = f.x;
        a.minY = f.y;
        a.bearer = i;
      }
      if (f.bearer) a.bearer = i;
      a.n++;
      if (f.x < a.minX) a.minX = f.x;
      if (f.x > a.maxX) a.maxX = f.x;
      if (f.y < a.minY) a.minY = f.y;
    }
    // guns: every artillery unit on the field (also when it has no living crew on screen)
    set.guns.begin();
    for (const [id, s] of snapshots) {
      const node = this.nodes.get(id);
      if (!node || node.arm !== 'artillery' || node.children?.length) continue;
      const a = acc.get(id);
      if (!a || a.n === 0) continue; // off-screen / not near
      const q = quadrantOf(s.facing);
      const t = set.tex(atlas.gun(q, node.uniform));
      const rx = Math.cos(s.facing), ry = Math.sin(s.facing);
      const guns = node.guns ?? Math.max(1, Math.ceil(a.n / 2));
      for (const [lx] of gunPositions(guns)) set.guns.add(t, set.snap(s.pos[0] + rx * lx), set.snap(s.pos[1] + ry * lx));
    }
    set.guns.end();

    // soldiers, y-sorted (indices, not objects)
    const order = this.order;
    order.length = figs.length;
    for (let i = 0; i < figs.length; i++) order[i] = i;
    order.sort((p, q) => figs[p].y - figs[q].y);
    set.figs.begin();
    for (let k = 0; k < order.length; k++) {
      const i = order[k];
      const t = texOf[i];
      if (!t) continue;
      const f = figs[i];
      set.figs.add(t, set.snap(f.x), set.snap(f.y));
    }
    set.figs.end();

    // flags and markers
    set.top.begin();
    const wave = ((tick >> 4) & 1) as 0 | 1;
    const blink = ((tick >> 4) & 1) === 1;
    for (const [id, a] of acc) {
      if (a.n === 0) continue;
      const node = this.nodes.get(id);
      const s = snapshots.get(id);
      if (!node || !s) continue;
      if (node.arm !== 'artillery' && a.bearer >= 0 && s.state !== 'routed') {
        const b = figs[a.bearer];
        const r = atlas.flag(node.uniform, wave, s.state === 'surrendered', node.arm === 'cavalry');
        if (r) set.top.add(set.tex(r), set.snap(b.x), set.snap(b.y));
      }
      const cx = set.snap((a.minX + a.maxX) / 2);
      const ty = set.snap(a.minY - set.markerAbove);
      if (s.state === 'wavering') set.top.add(set.tex(atlas.marker('wavering')), cx, ty);
      else if (s.state === 'routed' && blink) set.top.add(set.tex(atlas.marker('routed')), cx, ty);
    }
    set.top.end();
    if (acc.size > 4 * Math.max(64, snapshots.size)) {
      for (const [id, a] of acc) if (a.n === 0) acc.delete(id);
    }
  }
}
