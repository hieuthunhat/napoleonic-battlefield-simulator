import { Rectangle, Texture } from 'pixi.js';
import type { Arm } from '../data/schema';
import type { CrewPose } from '../sim/crew';
import type { Pose } from '../sim/figures';
import { UNIFORMS, type Uniform } from './palette';

/**
 * Sprite atlas: the prototype's pixel figures (`drawSoldier`, `drawFlag`, `drawGuns`, the "!" markers
 * and bodies) painted once into an offscreen canvas. One texture pixel = 2.5 m on the ground.
 *
 * Every entry sits in a fixed CELL_W x CELL_H cell (1 px gutter). Each kind has an `origin`: the
 * cell-local corner that lands on the world point (figure position, gun centre, marker top), so a
 * sprite's anchor is origin / cell size. For figures the origin is the prototype's
 * (X+1, Y+1) with X = round(px) - 1, so the port is pixel-exact.
 *
 * Facing (quadrant 0 = N, 1 = E, 2 = S, 3 = W): the prototype's foot soldier does not vary by facing,
 * so infantry/artillery map all quadrants to the same frames, except `fire`, whose muzzle flash sits
 * 2 px in front of the man. Cavalry has two variants, head left (W) and head right (N, E, S); the
 * prototype alternates heads by figure index for N/S-facing cavalry, which the caller does by
 * passing quadrant 3 for odd figures.
 */

export const POSES: readonly Pose[] = ['stand', 'walk', 'fire', 'hands-up', 'fallen', 'rear'];
export type Quadrant = 0 | 1 | 2 | 3;
export type MarkerKind = 'wavering' | 'routed' | 'star';

export const CELL_W = 8;
export const CELL_H = 12;
const STRIDE_X = CELL_W + 1;
const STRIDE_Y = CELL_H + 1;
const COLS = 32;
/** World metres per texture pixel. */
export const METRES_PER_TEXEL = 2.5;

const ORIGIN = {
  figure: [3, 9] as [number, number],
  gun: [3, 5] as [number, number],
  marker: [3, 3] as [number, number],
};

const QUAD_F: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const FALLBACK_UNIFORM = '__fallback';
export const FALLBACK: Uniform = {
  coat: '#7a7a7a', facing: '#5a5a5a', pants: '#cfcfcf', hat: '#151515', flag: ['#9a9a9a', '#f2f2f2', '#9a9a9a'], side: '?',
};
const DEFAULT_HORSE = '#5a3a1e';
const SKIN = '#e8c8a0';
const POLE = '#3a2a1a';
const SHADOW = '#00000055';
const HOOF = '#2a1a0c';
const MUZZLE = '#ffe066';

interface Ctx2D {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
}
/** The bit of a canvas the atlas needs (HTMLCanvasElement, OffscreenCanvas or a test stub). */
export interface AtlasCanvas {
  width: number;
  height: number;
  getContext(kind: '2d'): Ctx2D | null;
}

export interface AtlasOptions {
  createCanvas?: () => AtlasCanvas;
  makeTexture?: (canvas: AtlasCanvas) => Texture;
  /** Battle year: picks period colours and headgear (detailed atlas). Default 1815. */
  year?: number;
}

/** What the figure layer needs from an atlas (coarse or detailed). */
export interface Atlas {
  /** Which atlas this is: the coarse prototype cells or the detailed figures (they differ in available art). */
  readonly kind: 'coarse' | 'detail';
  texture: Texture;
  /** World metres per texture pixel. */
  metresPerTexel: number;
  /** Figure frame. Unknown uniforms get a neutral grey fallback. */
  frame(uniform: string, arm: Arm, pose: Pose, frame: 0 | 1, facingQuadrant: Quadrant): Rectangle;
  /** Colour on a pole, anchored like a figure at the bearer; null when the unit carried no colours. */
  flag(uniform: string, wave: 0 | 1, white: boolean, mounted: boolean): Rectangle | null;
  /** Gun in the carriage colour of the uniform's nation. */
  gun(facingQuadrant: Quadrant, uniform?: string): Rectangle;
  /** Gun-crew man in a drill pose (sim/crew.ts), anchored like a figure. */
  crew(uniform: string, pose: CrewPose, frame: 0 | 1, facingQuadrant: Quadrant): Rectangle;
  marker(kind: MarkerKind): Rectangle;
  /** Named or generic general on horseback (faces east; W is mirrored; N/S reuse E/W). */
  general(key: string, pose: 'stand' | 'walk0' | 'walk1', facingQuadrant: Quadrant): Rectangle;
  /** Saddled horse with no rider, in the uniform's horse colour. */
  riderless(uniform: string, pose: 'stand' | 'walk0' | 'walk1', facingQuadrant: Quadrant): Rectangle;
  /** Horse down on its side. */
  lyingHorse(uniform: string): Rectangle;
  /** Anchor of a frame (0..1 of its size): the point that lands on the world position. */
  anchor(r: Rectangle): [number, number];
  /** Cached sub-texture for a frame (shares the atlas source; defaultAnchor = anchor(r)). */
  sub(r: Rectangle): Texture;
  allFrames(): Rectangle[];
}

/** The prototype atlas: fixed cells with a per-kind origin. */
export interface CoarseAtlas extends Atlas {
  /** Cell-local origin per kind, in texture px. */
  origin: typeof ORIGIN;
}

/** 0 = N, 1 = E, 2 = S, 3 = W from radians (0 = north, clockwise). */
export function quadrantOf(facing: number): Quadrant {
  const q = Math.round(facing / (Math.PI / 2)) % 4;
  return ((q + 4) % 4) as Quadrant;
}

type Fill = (c: string, x: number, y: number, w: number, h: number) => void;

const isMounted = (arm: Arm): boolean => arm === 'cavalry';

/** Foot figure (infantry, artillery crew). (X, Y) as in the prototype. */
function drawFoot(fr: Fill, u: Uniform, X: number, Y: number, variant: string): void {
  if (variant === 'hands') {
    fr(SKIN, X - 1, Y - 1, 1, 1);
    fr(SKIN, X + 2, Y - 1, 1, 1);
    fr(u.coat, X, Y, 2, 2);
    fr(u.pants, X, Y + 2, 2, 1);
    return;
  }
  if (variant === 'fallen') {
    fr(u.coat, X, Y + 1, 2, 1);
    fr(POLE, X + 2, Y + 1, 1, 1);
    return;
  }
  fr(u.hat, X, Y, 2, 1);
  fr(u.coat, X, Y + 1, 2, 1);
  if (variant.startsWith('walk')) {
    const step = Number(variant.slice(4));
    fr(u.pants, X + step, Y + 2, 1, 1);
    fr(SHADOW, X + 1 - step, Y + 2, 1, 1);
  } else {
    fr(u.pants, X, Y + 2, 2, 1);
  }
  if (variant.startsWith('fire')) {
    const [fx, fy] = QUAD_F[Number(variant.slice(4))];
    fr(MUZZLE, X + 1 + fx * 2, Y + 1 + fy * 2, 1, 1);
  }
}

/** Mounted figure: variant = stand|walk0|walk1|hands + 'L'/'R' head side, or 'fallen'. */
function drawMounted(fr: Fill, u: Uniform, X: number, Y: number, variant: string): void {
  const horse = u.horse ?? DEFAULT_HORSE;
  if (variant === 'fallen') {
    fr(u.coat, X, Y + 1, 2, 1);
    fr(POLE, X + 2, Y + 1, 1, 1);
    fr(horse, X - 1, Y + 2, 4, 1);
    return;
  }
  const left = variant.endsWith('L');
  const base = variant.slice(0, -1);
  const step = base === 'walk1' ? 1 : 0;
  fr(horse, X - 1, Y + 1, 4, 2);
  fr(horse, left ? X - 2 : X + 3, Y, 1, 2);
  fr(HOOF, X - 1 + step, Y + 3, 1, 1);
  fr(HOOF, X + 2 - step, Y + 3, 1, 1);
  fr(u.hat, X, Y - 1, 1, 1);
  fr(u.coat, X, Y, 2, 1);
  if (base === 'hands') {
    fr(SKIN, X - 1, Y - 2, 1, 1);
    fr(SKIN, X + 2, Y - 2, 1, 1);
  } else if (u.pennon) {
    fr('#6b4423', X + 1, Y - 4, 1, 3);
    fr('#d23a2a', X + 2, Y - 4, 1, 1);
    fr('#f2f2f2', X + 2, Y - 3, 1, 1);
  }
}

const FOOT_VARIANTS = ['stand', 'walk0', 'walk1', 'fire0', 'fire1', 'fire2', 'fire3', 'hands', 'fallen'];
const MOUNTED_VARIANTS = ['standL', 'standR', 'walk0L', 'walk0R', 'walk1L', 'walk1R', 'handsL', 'handsR', 'fallen'];

function footVariant(pose: Pose, frame: 0 | 1, q: Quadrant): string {
  switch (pose) {
    case 'walk': return `walk${frame}`;
    case 'fire': return `fire${q}`;
    case 'hands-up': return 'hands';
    case 'fallen': return 'fallen';
    default: return 'stand'; // rear is mounted only
  }
}

function mountedVariant(pose: Pose, frame: 0 | 1, q: Quadrant): string {
  if (pose === 'fallen') return 'fallen';
  const side = q === 3 ? 'L' : 'R';
  if (pose === 'walk') return `walk${frame}${side}`;
  if (pose === 'hands-up') return `hands${side}`;
  return `stand${side}`; // cavalry has no fire pose; rear shows as stand
}

function defaultCanvas(): AtlasCanvas {
  return document.createElement('canvas') as unknown as AtlasCanvas;
}

function defaultTexture(canvas: AtlasCanvas): Texture {
  const t = Texture.from(canvas as unknown as HTMLCanvasElement);
  t.source.scaleMode = 'nearest';
  return t;
}

export function buildAtlas(opts: AtlasOptions = {}): CoarseAtlas {
  const uniforms: [string, Uniform][] = [...Object.entries(UNIFORMS), [FALLBACK_UNIFORM, FALLBACK]];
  const jobs: { key: string; draw: (fr: Fill, ox: number, oy: number) => void }[] = [];
  const fig = (ox: number, oy: number): [number, number] => [ox + ORIGIN.figure[0] - 1, oy + ORIGIN.figure[1] - 1];

  for (const [name, u] of uniforms) {
    for (const v of FOOT_VARIANTS) {
      jobs.push({ key: `${name}|foot|${v}`, draw: (fr, ox, oy) => drawFoot(fr, u, ...fig(ox, oy), v) });
    }
    for (const v of MOUNTED_VARIANTS) {
      jobs.push({ key: `${name}|horse|${v}`, draw: (fr, ox, oy) => drawMounted(fr, u, ...fig(ox, oy), v) });
    }
  }
  const flagJob = (key: string, cols: readonly string[], wave: number, mounted: boolean) =>
    jobs.push({
      key,
      draw: (fr, ox, oy) => {
        const [X, Y] = fig(ox, oy);
        const top = mounted ? Y - 7 : Y - 5;
        fr(POLE, X + 1, top, 1, mounted ? 6 : 5);
        for (let c = 0; c < 3; c++) fr(cols[c], X + 2 + c, top + (c === 2 ? wave : 0), 1, 2);
      },
    });
  for (const mounted of [false, true]) {
    for (const wave of [0, 1]) {
      for (const [name, u] of uniforms) flagJob(`flag|${name}|${wave}|${mounted}`, u.flag, wave, mounted);
      flagJob(`flag|white|${wave}|${mounted}`, ['#ffffff', '#ffffff', '#ffffff'], wave, mounted);
    }
  }
  for (let q = 0; q < 4; q++) {
    jobs.push({
      key: `gun|${q}`,
      draw: (fr, ox, oy) => {
        const gx = ox + ORIGIN.gun[0], gy = oy + ORIGIN.gun[1];
        const [fx, fy] = QUAD_F[q];
        const vert = fx === 0;
        fr('#6b4423', gx - (vert ? 2 : 0), gy - (vert ? 0 : 2), 1, 1);
        fr('#6b4423', gx + (vert ? 2 : 0), gy + (vert ? 0 : 2), 1, 1);
        fr('#2b2b2b', gx - (vert ? 0 : 2) + (fx > 0 ? 1 : 0), gy - (vert ? 2 : 0) + (fy > 0 ? 1 : 0), vert ? 1 : 4, vert ? 4 : 1);
        fr('#8a6a40', gx - fx * 3, gy - fy * 3, 1, 1);
      },
    });
  }
  jobs.push({
    key: 'marker|star',
    draw: (fr, ox, oy) => fr('#ffd84a', ox + ORIGIN.marker[0] - 1, oy + ORIGIN.marker[1] - 1, 3, 3),
  });
  for (const [kind, col] of [['wavering', '#f2c14e'], ['routed', '#ff3030']] as const) {
    jobs.push({
      key: `marker|${kind}`,
      draw: (fr, ox, oy) => {
        const cx = ox + ORIGIN.marker[0], ty = oy + ORIGIN.marker[1];
        fr('#000000', cx - 1, ty - 1, 3, 6);
        fr(col, cx, ty, 1, 3);
        fr(col, cx, ty + 4, 1, 1);
      },
    });
  }

  const rows = Math.ceil(jobs.length / COLS);
  const canvas = (opts.createCanvas ?? defaultCanvas)();
  canvas.width = COLS * STRIDE_X;
  canvas.height = rows * STRIDE_Y;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('buildAtlas: no 2D canvas context');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const fr: Fill = (c, x, y, w, h) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const frames = new Map<string, Rectangle>();
  const anchors = new Map<Rectangle, [number, number]>();
  const anchorOf = (key: string): [number, number] => {
    const o = key.startsWith('gun|') ? ORIGIN.gun : key.startsWith('marker|') ? ORIGIN.marker : ORIGIN.figure;
    return [o[0] / CELL_W, o[1] / CELL_H];
  };
  jobs.forEach((job, i) => {
    const ox = (i % COLS) * STRIDE_X, oy = Math.floor(i / COLS) * STRIDE_Y;
    job.draw(fr, ox, oy);
    const r = new Rectangle(ox, oy, CELL_W, CELL_H);
    frames.set(job.key, r);
    anchors.set(r, anchorOf(job.key));
  });
  const texture = (opts.makeTexture ?? defaultTexture)(canvas);
  const uni = (u: string): string => (u in UNIFORMS ? u : FALLBACK_UNIFORM);
  const get = (key: string): Rectangle => {
    const r = frames.get(key);
    if (!r) throw new Error(`atlas: no frame ${key}`);
    return r;
  };
  return {
    kind: 'coarse',
    texture,
    metresPerTexel: METRES_PER_TEXEL,
    origin: ORIGIN,
    frame(uniform, arm, pose, frame, q) {
      return isMounted(arm)
        ? get(`${uni(uniform)}|horse|${mountedVariant(pose, frame, q)}`)
        : get(`${uni(uniform)}|foot|${footVariant(pose, frame, q)}`);
    },
    flag(uniform, wave, white, mounted) {
      return get(`flag|${white ? 'white' : uni(uniform)}|${wave}|${mounted}`);
    },
    gun: (q) => get(`gun|${q}`),
    // too small for drill poses: walking men run the gun up, the ventsman shows his match as a spark
    crew: (uniform, pose, frame, q) =>
      get(`${uni(uniform)}|foot|${pose === 'walk' ? `walk${frame}` : pose === 'linstock' ? `fire${q}` : 'stand'}`),
    marker: (kind) => get(`marker|${kind}`),
    general: (_key, pose, q) => get(`${uni('fr-guard-cav')}|horse|${pose}${q === 3 ? 'L' : 'R'}`),
    riderless: (uniform) => get(`${uni(uniform)}|horse|fallen`),
    lyingHorse: (uniform) => get(`${uni(uniform)}|horse|fallen`),
    anchor: (r) => anchors.get(r) ?? [0, 0],
    sub: subCache(texture, (r) => anchors.get(r) ?? [0, 0]),
    allFrames: () => [...frames.values()],
  };
}

/** Sub-texture cache keyed by frame rectangle; each texture carries its frame's anchor as defaultAnchor. */
export function subCache(texture: Texture, anchor: (r: Rectangle) => [number, number]): (r: Rectangle) => Texture {
  const subs = new Map<Rectangle, Texture>();
  return (r) => {
    let t = subs.get(r);
    if (!t) {
      const [x, y] = anchor(r);
      t = new Texture({ source: texture.source, frame: r, defaultAnchor: { x, y } });
      subs.set(r, t);
    }
    return t;
  };
}

export function defaultCanvasAndTexture(opts: AtlasOptions): { canvas: AtlasCanvas; makeTexture: (c: AtlasCanvas) => Texture } {
  return { canvas: (opts.createCanvas ?? defaultCanvas)(), makeTexture: opts.makeTexture ?? defaultTexture };
}
