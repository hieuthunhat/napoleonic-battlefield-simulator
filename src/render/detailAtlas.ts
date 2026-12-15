import { Rectangle } from 'pixi.js';
import type { Arm } from '../data/schema';
import type { Pose } from '../sim/figures';
import {
  defaultCanvasAndTexture, FALLBACK, FALLBACK_UNIFORM, subCache, type Atlas, type AtlasOptions, type MarkerKind,
  type Quadrant,
} from './atlas';
import type { CrewPose } from '../sim/crew';
import { CARRIAGE, gun, gunner, GUNNER_POSES, horseman, marker, outline, soldier, type FootPose, type HorsePose, type View } from './detailArt';
import { colourSprite } from './flags';
import { GENERALS, generalSprite, lyingHorse, riderlessHorse, rearingHorseman } from './generalArt';
import { fromRows, mirror, paint, type Sprite } from './pixelArt';
import { headgearOf, UNIFORMS, type ColourPattern, type Uniform } from './palette';

/**
 * The detailed atlas: the same figures at 0.5 m per texel (5x the prototype atlas), used when zoomed in
 * close (camera m/px <= DETAIL_MPP). Frames are packed on shelves; every frame has its own anchor (body
 * centre for figures, gun centre, marker top), carried on its sub-texture as defaultAnchor.
 *
 * Facing: foot figures have back (N), side (E), front (S) and mirrored side (W) views; horsemen and guns
 * have side (E, W mirrored), front (S) and rear (N) views, guns too.
 */

export const DETAIL_METRES_PER_TEXEL = 0.5;
/** Use the detailed atlas at or below this camera scale (m per CSS px). */
export const DETAIL_MPP = 1.0;

const ATLAS_W = 1024;
const GUTTER = 1;

const FOOT_VIEWS: [View, boolean][] = [['back', false], ['side', false], ['front', false], ['side', true]];
const FOOT_POSES: FootPose[] = ['stand', 'walk0', 'walk1', 'fire'];
const GEN_POSES = ['stand', 'walk0', 'walk1'] as const;
const DEFAULT_HORSE = '#5a3a1e';
/** 7x7 gold star on a dark outline, anchored at its centre. */
function star(): Sprite {
  return outline(fromRows(['..G..', 'GGGGG', '.GGG.', '.G.G.', 'G...G'], { G: '#ffd84a' }, 2, 2), '#2a2008');
}
const HORSE_POSES: HorsePose[] = ['stand', 'walk0', 'walk1', 'hands'];

const NATION_OF: Partial<Record<ColourPattern, keyof typeof CARRIAGE>> = {
  fr: 'fr', it: 'fr', westph: 'fr', wurt: 'fr', saxon: 'fr', pl: 'fr',
  br: 'br', kgl: 'br', nl: 'br', brunswick: 'br', nassau: 'br', none: 'br',
  ru: 'ru', cossack: 'ru', au: 'au', pr: 'pr', swe: 'pr',
};

/** Carriage nation for a uniform. */
export function carriageOf(u: Uniform | undefined): keyof typeof CARRIAGE {
  return (u?.colours && NATION_OF[u.colours]) || 'fr';
}

const footKey = (q: Quadrant, pose: Pose, frame: 0 | 1): string => {
  if (pose === 'hands-up') return 'hands';
  if (pose === 'fallen') return 'fallen';
  const p = pose === 'walk' ? `walk${frame}` : pose === 'fire' ? 'fire' : 'stand'; // rear is mounted only
  return `${q}|${p}`;
};

const HORSE_SIDE = ['B', 'R', 'F', 'L'] as const;
const horseKey = (q: Quadrant, pose: Pose, frame: 0 | 1): string => {
  if (pose === 'fallen') return 'fallen';
  if (pose === 'rear') return `rear|${q === 3 ? 'L' : 'R'}`; // N/S use the E/W view
  const side = HORSE_SIDE[q];
  const p = pose === 'walk' ? `walk${frame}` : pose === 'hands-up' ? 'hands' : 'stand'; // no mounted fire pose
  return `${p}|${side}`;
};

export function buildDetailAtlas(opts: AtlasOptions = {}): Atlas {
  const year = opts.year ?? 1815;
  const uniforms: [string, Uniform][] = [...Object.entries(UNIFORMS), [FALLBACK_UNIFORM, FALLBACK]];
  const jobs: { key: string; s: Sprite }[] = [];
  const horses = new Set<string>();

  for (const [name, u] of uniforms) {
    const head = headgearOf(u, year);
    for (let q = 0; q < 4; q++) {
      const [view, mirrored] = FOOT_VIEWS[q];
      for (const p of FOOT_POSES) {
        const s = soldier(u, head, view, p);
        jobs.push({ key: `${name}|foot|${q}|${p}`, s: mirrored ? mirror(s) : s });
      }
    }
    for (const q of [0, 1, 2, 3] as const) {
      for (const p of GUNNER_POSES) jobs.push({ key: `${name}|crew|${q}|${p}`, s: gunner(u, head, q, p) });
    }
    jobs.push({ key: `${name}|foot|hands`, s: soldier(u, head, 'front', 'hands') });
    jobs.push({ key: `${name}|foot|fallen`, s: soldier(u, head, 'front', 'fallen') });
    const ride = { cossack: name === 'cossack', lance: !!u.pennon };
    for (const p of HORSE_POSES) {
      const s = horseman(u, head, p, ride);
      jobs.push({ key: `${name}|horse|${p}|R`, s });
      jobs.push({ key: `${name}|horse|${p}|L`, s: mirror(s) });
      jobs.push({ key: `${name}|horse|${p}|F`, s: horseman(u, head, p, ride, 'front') });
      jobs.push({ key: `${name}|horse|${p}|B`, s: horseman(u, head, p, ride, 'back') });
    }
    jobs.push({ key: `${name}|horse|fallen`, s: horseman(u, head, 'fallen', ride) });
    const rear = rearingHorseman(horseman(u, head, 'stand', ride), 4, -0.5);
    jobs.push({ key: `${name}|horse|rear|R`, s: rear });
    jobs.push({ key: `${name}|horse|rear|L`, s: mirror(rear) });
    const hc = u.horse ?? DEFAULT_HORSE;
    if (!horses.has(hc)) {
      horses.add(hc);
      for (const p of GEN_POSES) {
        const r = riderlessHorse(hc, p);
        jobs.push({ key: `rl|${hc}|${p}|R`, s: r });
        jobs.push({ key: `rl|${hc}|${p}|L`, s: mirror(r) });
      }
      jobs.push({ key: `lying|${hc}`, s: lyingHorse(hc) });
    }
    for (const mounted of [false, true]) {
      for (const wave of [0, 1] as const) {
        const s = colourSprite(u, year, wave, false, mounted);
        if (s) jobs.push({ key: `flag|${name}|${wave}|${mounted}`, s });
      }
    }
  }
  for (const mounted of [false, true]) {
    for (const wave of [0, 1] as const) jobs.push({ key: `flag|white|${wave}|${mounted}`, s: colourSprite(null, year, wave, true, mounted)! });
  }
  for (const [nation, colour] of Object.entries(CARRIAGE)) {
    for (const q of [0, 1, 2, 3] as const) jobs.push({ key: `gun|${nation}|${q}`, s: gun(colour, q) });
  }
  for (const [key, g] of Object.entries(GENERALS)) {
    for (const p of GEN_POSES) {
      const s = generalSprite(g, p);
      jobs.push({ key: `gen|${key}|${p}|R`, s });
      jobs.push({ key: `gen|${key}|${p}|L`, s: mirror(s) });
    }
  }
  jobs.push({ key: 'marker|star', s: star() });
  jobs.push({ key: 'marker|wavering', s: marker('#f2c14e') });
  jobs.push({ key: 'marker|routed', s: marker('#ff3030') });

  // shelf packing, tallest first so shelves stay tight
  const order = jobs.map((_, i) => i).sort((a, b) => jobs[b].s.h - jobs[a].s.h || a - b);
  const pos: [number, number][] = new Array(jobs.length);
  let x = 0, y = 0, shelf = 0;
  for (const i of order) {
    const { w, h } = jobs[i].s;
    if (x + w > ATLAS_W) {
      x = 0;
      y += shelf + GUTTER;
      shelf = 0;
    }
    pos[i] = [x, y];
    x += w + GUTTER;
    shelf = Math.max(shelf, h);
  }
  const height = y + shelf;

  const { canvas, makeTexture } = defaultCanvasAndTexture(opts);
  canvas.width = ATLAS_W;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('buildDetailAtlas: no 2D canvas context');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const fill = (c: string, px: number, py: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(px, py, w, h);
  };
  const frames = new Map<string, Rectangle>();
  const anchors = new Map<Rectangle, [number, number]>();
  jobs.forEach((job, i) => {
    const [ox, oy] = pos[i];
    paint(job.s, fill, ox, oy);
    const r = new Rectangle(ox, oy, job.s.w, job.s.h);
    frames.set(job.key, r);
    anchors.set(r, [job.s.ax / job.s.w, job.s.ay / job.s.h]);
  });
  const texture = makeTexture(canvas);
  const uni = (u: string): string => (u in UNIFORMS ? u : FALLBACK_UNIFORM);
  const get = (key: string): Rectangle => {
    const r = frames.get(key);
    if (!r) throw new Error(`detail atlas: no frame ${key}`);
    return r;
  };
  const anchor = (r: Rectangle): [number, number] => anchors.get(r) ?? [0.5, 0.5];

  return {
    kind: 'detail',
    texture,
    metresPerTexel: DETAIL_METRES_PER_TEXEL,
    frame(uniform: string, arm: Arm, pose: Pose, frame: 0 | 1, q: Quadrant) {
      return arm === 'cavalry'
        ? get(`${uni(uniform)}|horse|${horseKey(q, pose, frame)}`)
        : get(`${uni(uniform)}|foot|${footKey(q, pose, frame)}`);
    },
    flag(uniform, wave, white, mounted) {
      return frames.get(`flag|${white ? 'white' : uni(uniform)}|${wave}|${mounted}`) ?? null;
    },
    crew: (uniform: string, pose: CrewPose, frame: 0 | 1, q: Quadrant) =>
      get(`${uni(uniform)}|crew|${q}|${pose === 'walk' || pose === 'ram' ? `${pose}${frame}` : pose}`),
    gun: (q, uniform) => get(`gun|${carriageOf(uniform ? UNIFORMS[uniform] : undefined)}|${q}`),
    marker: (kind: MarkerKind) => get(`marker|${kind}`),
    general: (key: string, pose, q) => get(`gen|${key in GENERALS ? key : 'fr-general'}|${pose}|${q === 3 ? 'L' : 'R'}`),
    riderless: (uniform, pose, q) => get(`rl|${UNIFORMS[uni(uniform)]?.horse ?? DEFAULT_HORSE}|${pose}|${q === 3 ? 'L' : 'R'}`),
    lyingHorse: (uniform) => get(`lying|${UNIFORMS[uni(uniform)]?.horse ?? DEFAULT_HORSE}`),
    anchor,
    sub: subCache(texture, anchor),
    allFrames: () => [...frames.values()],
  };
}
