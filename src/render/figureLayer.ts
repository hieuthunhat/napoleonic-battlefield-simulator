import { Container, Particle, ParticleContainer, type Rectangle, type Texture } from 'pixi.js';
import type { OobNode } from '../data/schema';
import type { Body } from '../sim/casualties';
import type { Figure, Pose } from '../sim/figures';
import { gunPositions } from '../sim/formation';
import type { UnitSnapshot } from '../sim/snapshot';
import { CELL_H, CELL_W, METRES_PER_TEXEL, quadrantOf, type Atlas, type Quadrant } from './atlas';
import type { Camera } from './camera';

const S = METRES_PER_TEXEL;
/** Prototype markers sit 12 px above the topmost figure of the unit. */
const MARKER_ABOVE = 12 * S;
const BODY_MARGIN = 50;
const POSE_INDEX: Record<Pose, number> = { stand: 0, walk: 1, fire: 2, 'hands-up': 3, fallen: 4 };

/** Snap to the 2.5 m texel grid, as the prototype rounds figure positions to whole pixels. */
const snap = (v: number): number => Math.round(v / S) * S;

/** A pool of particles in one ParticleContainer; grows, never shrinks, no per-frame allocation. */
class Pool {
  readonly pc: ParticleContainer;
  private items: Particle[] = [];
  private used = 0;

  constructor(texture: Texture, private anchor: [number, number]) {
    this.pc = new ParticleContainer({
      texture,
      dynamicProperties: { position: true, vertex: true, uvs: true, color: true, rotation: false },
    });
  }

  begin(): void {
    this.used = 0;
  }

  add(tex: Texture, x: number, y: number, anchor = this.anchor): void {
    let p = this.items[this.used];
    if (!p) {
      p = new Particle({ texture: tex, scaleX: S, scaleY: S });
      this.items.push(p);
    }
    p.texture = tex;
    p.x = x;
    p.y = y;
    p.anchorX = anchor[0];
    p.anchorY = anchor[1];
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
  sx: number;
  sy: number;
  minX: number;
  maxX: number;
  minY: number;
  /** index into figs of the flag bearer (nearest the centroid) */
  bearer: number;
  bestD: number;
}

/**
 * Near-zoom figures in the prototype's pixel style: bodies, guns, y-sorted soldiers, then flags and
 * state markers on top. All sprites come from the one atlas texture via pooled Particles.
 */
export class FigureLayer {
  private bodies: Pool;
  private guns: Pool;
  private figs: Pool;
  private top: Pool;
  private order: number[] = [];
  private figCache = new Map<OobNode, Texture[]>();
  private texOf: (Texture | null)[] = [];
  private acc = new Map<string, UnitAcc>();
  private figAnchor: [number, number];
  private gunAnchor: [number, number];
  private markerAnchor: [number, number];

  constructor(
    bodiesLayer: Container,
    figuresLayer: Container,
    private atlas: Atlas,
    private nodes: ReadonlyMap<string, OobNode>,
  ) {
    const a = (o: [number, number]): [number, number] => [o[0] / CELL_W, o[1] / CELL_H];
    this.figAnchor = a(atlas.origin.figure);
    this.gunAnchor = a(atlas.origin.gun);
    this.markerAnchor = a(atlas.origin.marker);
    this.bodies = new Pool(atlas.texture, this.figAnchor);
    this.guns = new Pool(atlas.texture, this.gunAnchor);
    this.figs = new Pool(atlas.texture, this.figAnchor);
    this.top = new Pool(atlas.texture, this.figAnchor);
    bodiesLayer.addChild(this.bodies.pc);
    figuresLayer.addChild(this.guns.pc, this.figs.pc, this.top.pc);
  }

  set alpha(a: number) {
    for (const p of [this.bodies, this.guns, this.figs, this.top]) {
      p.pc.alpha = a;
      p.pc.visible = a > 0;
    }
  }

  private tex(r: Rectangle): Texture {
    return this.atlas.sub(r);
  }

  /** Figure texture via a per-unit cache (the atlas lookup builds a string key per call). */
  private figTex(node: OobNode, pose: Pose, frame: 0 | 1, q: Quadrant): Texture {
    let c = this.figCache.get(node);
    if (!c) this.figCache.set(node, (c = []));
    const k = POSE_INDEX[pose] * 8 + frame * 4 + q;
    return (c[k] ??= this.tex(this.atlas.frame(node.uniform, node.arm, pose, frame, q)));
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
    const tick = Math.floor(animTime * 60); // prototype frame counter
    // bodies
    this.bodies.begin();
    if (bodies) {
      const [x0, y0] = camera.screenToWorld(0, 0);
      const [x1, y1] = camera.screenToWorld(camera.viewW, camera.viewH);
      for (const b of bodies) {
        if (b.x < x0 - BODY_MARGIN || b.x > x1 + BODY_MARGIN || b.y < y0 - BODY_MARGIN || b.y > y1 + BODY_MARGIN) continue;
        const node = this.nodes.get(b.unitId);
        const t = node ? this.figTex(node, 'fallen', 0, 0) : this.tex(this.atlas.frame(b.uniform, b.arm, 'fallen', 0, 0));
        this.bodies.add(t, snap(b.x), snap(b.y));
      }
    }
    this.bodies.end();

    // per-unit accumulators (centroid, bbox, bearer)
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
          a = { n: 0, sx: 0, sy: 0, minX: 0, maxX: 0, minY: 0, bearer: -1, bestD: 0 };
          acc.set(f.unitId, a);
        }
        node = this.nodes.get(f.unitId);
        s = snapshots.get(f.unitId);
        if (s) q0 = quadrantOf(s.facing);
      }
      if (node && s) {
        let q = q0;
        if (node.arm === 'cavalry' && (q === 0 || q === 2)) q = f.idx % 2 === 1 ? 3 : 1;
        texOf[i] = this.figTex(node, f.pose, f.frame, q);
      } else texOf[i] = null;
      if (!a) continue;
      if (a.n === 0) {
        a.sx = a.sy = 0;
        a.minX = a.maxX = f.x;
        a.minY = f.y;
      }
      a.n++;
      a.sx += f.x;
      a.sy += f.y;
      if (f.x < a.minX) a.minX = f.x;
      if (f.x > a.maxX) a.maxX = f.x;
      if (f.y < a.minY) a.minY = f.y;
    }
    for (const a of acc.values()) {
      a.bearer = -1;
      a.bestD = Infinity;
    }
    lastId = undefined;
    for (let i = 0; i < figs.length; i++) {
      const f = figs[i];
      if (f.unitId !== lastId) {
        lastId = f.unitId;
        a = acc.get(f.unitId)!;
      }
      const d = (f.x - a!.sx / a!.n) ** 2 + (f.y - a!.sy / a!.n) ** 2;
      if (d < a!.bestD) {
        a!.bestD = d;
        a!.bearer = i;
      }
    }

    // guns: every artillery unit on the field (also when it has no living crew on screen)
    this.guns.begin();
    for (const [id, s] of snapshots) {
      const node = this.nodes.get(id);
      if (!node || node.arm !== 'artillery' || node.children?.length) continue;
      const a = acc.get(id);
      if (!a || a.n === 0) continue; // off-screen / not near
      const q = quadrantOf(s.facing);
      const t = this.tex(this.atlas.gun(q));
      const rx = Math.cos(s.facing), ry = Math.sin(s.facing);
      const guns = node.guns ?? Math.max(1, Math.ceil(a.n / 2));
      for (const [lx] of gunPositions(guns)) this.guns.add(t, snap(s.pos[0] + rx * lx), snap(s.pos[1] + ry * lx), this.gunAnchor);
    }
    this.guns.end();

    // soldiers, y-sorted (indices, not objects)
    const order = this.order;
    order.length = figs.length;
    for (let i = 0; i < figs.length; i++) order[i] = i;
    order.sort((p, q) => figs[p].y - figs[q].y);
    this.figs.begin();
    for (let k = 0; k < order.length; k++) {
      const i = order[k];
      const t = texOf[i];
      if (!t) continue;
      const f = figs[i];
      this.figs.add(t, snap(f.x), snap(f.y));
    }
    this.figs.end();

    // flags and markers
    this.top.begin();
    const wave = ((tick >> 4) & 1) as 0 | 1;
    const blink = ((tick >> 4) & 1) === 1;
    for (const [id, a] of acc) {
      if (a.n === 0) continue;
      const node = this.nodes.get(id);
      const s = snapshots.get(id);
      if (!node || !s) continue;
      if (node.arm !== 'artillery' && a.bearer >= 0 && s.state !== 'routed') {
        const b = figs[a.bearer];
        const r = this.atlas.flag(node.uniform, wave, s.state === 'surrendered', node.arm === 'cavalry');
        this.top.add(this.tex(r), snap(b.x), snap(b.y), this.figAnchor);
      }
      const cx = snap((a.minX + a.maxX) / 2);
      const ty = snap(a.minY - MARKER_ABOVE);
      if (s.state === 'wavering') this.top.add(this.tex(this.atlas.marker('wavering')), cx, ty, this.markerAnchor);
      else if (s.state === 'routed' && blink) this.top.add(this.tex(this.atlas.marker('routed')), cx, ty, this.markerAnchor);
    }
    this.top.end();
    if (acc.size > 4 * Math.max(64, snapshots.size)) {
      for (const [id, a] of acc) if (a.n === 0) acc.delete(id);
    }
  }
}
