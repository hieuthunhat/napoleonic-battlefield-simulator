/**
 * Dev-only preview (deaths-preview.html, not in the build): death / casualty effects for musketry,
 * roundshot, shell, canister and cavalry, drawn with the app's real detailed sprites. Each panel is a small
 * world in texels (0.5 m), rendered at 1x into an offscreen canvas (nearest, so rotations stay pixel-art)
 * and scaled up. "Hiện tại" mode draws what the app does today: a figure just switches to `fallen`.
 */
import { gun, horseman, outline, soldier, type FootPose, type HorsePose } from '../render/detailArt';
import { fromRows, mapColours, mirror, overlay, set, shade, type Key, type Sprite } from '../render/pixelArt';
import { UNIFORMS, headgearOf, type Uniform } from '../render/palette';

const W = 260;
const H = 84;
const GROUND = 42; // screen y of depth 0
const YEAR = 1815;
const G = 120; // gravity, texels/s²

// ------------------------------------------------------------------ sprite cache

const canvasCache = new Map<string, HTMLCanvasElement>();
function spriteCanvas(key: string, make: () => Sprite): { c: HTMLCanvasElement; s: Sprite } {
  let c = canvasCache.get(key);
  const s = spriteCache.get(key) ?? make();
  spriteCache.set(key, s);
  if (!c) {
    c = document.createElement('canvas');
    c.width = s.w;
    c.height = s.h;
    const x = c.getContext('2d')!;
    for (let y = 0; y < s.h; y++) for (let i = 0; i < s.w; i++) {
      const col = s.px[y * s.w + i];
      if (col) { x.fillStyle = col; x.fillRect(i, y, 1, 1); }
    }
    canvasCache.set(key, c);
  }
  return { c, s };
}
const spriteCache = new Map<string, Sprite>();

function footSprite(uni: string, pose: FootPose, facing: 1 | -1) {
  return spriteCanvas(`f:${uni}:${pose}:${facing}`, () => {
    const u = UNIFORMS[uni];
    const s = soldier(u, headgearOf(u, YEAR), 'side', pose);
    // fallen lies head-left; a man facing west who falls backwards has his head east
    return facing === -1 ? mirror(s) : s;
  });
}
function fallenFoot(uni: string, headEast: boolean) {
  return spriteCanvas(`ff:${uni}:${headEast}`, () => {
    const u = UNIFORMS[uni];
    const s = soldier(u, headgearOf(u, YEAR), 'side', 'fallen');
    return headEast ? mirror(s) : s;
  });
}
function horseSprite(uni: string, pose: HorsePose, facing: 1 | -1, riderless = false) {
  return spriteCanvas(`h:${uni}:${pose}:${facing}:${riderless}`, () => {
    if (uni.startsWith('gen:')) {
      const g = GENERALS[uni.slice(4)];
      const s = riderless ? horseOnly({ ...UNIFORMS['fr-line'], horse: g.horse }, horseman({ ...UNIFORMS['fr-line'], horse: g.horse }, 'bicorne', pose, {})) : generalSprite(g, pose);
      return facing === -1 ? mirror(s) : s;
    }
    const u = UNIFORMS[uni];
    let s = horseman(u, headgearOf(u, YEAR), pose, {});
    if (riderless) s = horseOnly(u, s);
    return facing === -1 ? mirror(s) : s;
  });
}
/** Strip the rider: keep only colours the foot figure of the same uniform doesn't use. */
function horseOnly(u: Uniform, s: Sprite): Sprite {
  const rider = new Set<string>();
  for (const p of ['stand', 'fire', 'walk0', 'fallen'] as const) for (const c of soldier(u, headgearOf(u, YEAR), 'side', p).px) if (c) rider.add(c);
  const o = s.px.find((c) => c && c.length === 9) ?? '';
  const kept = mapColours(s, (c) => (rider.has(c) || c === o ? null : c));
  return outline(kept);
}
function lyingHorse(uni: string, facing: 1 | -1) {
  // the riderless standing horse, turned on its side: built from the side sprite rotated a quarter turn is
  // too tall, so squash the stand sprite instead (legs out to the side read as a fallen horse at this size)
  return horseSprite(uni, 'stand', facing, true);
}
function gunSprite(nation: string, q: 1 | 3) {
  return spriteCanvas(`g:${nation}:${q}`, () => gun({ fr: '#5c6a3a', br: '#7c8894' }[nation] ?? '#5c6a3a', q));
}


// ------------------------------------------------------------------ generals

/**
 * A commander on horseback: the app's horse, a plain rider (no sabre) with gold epaulettes, sash and the
 * headgear that identifies him. Letters: O coat, o coat shade, F collar, G epaulette, R sash, T breeches,
 * B boots, S skin, N hair, H hat, P plume/trim, W cap, r cap band, k visor.
 */
interface Gen {
  name: string; who: string; coat: string; collar: string; gold?: string; sash?: string; breeches: string;
  hair: string; hat: 'bataille' | 'colonne' | 'cap'; plume?: string; capCol?: string; band?: string;
  horse: string; cloth: string; edge?: string; note?: string;
}
const GOLD = '#d9b44a';
const GENERALS: Record<string, Gen> = {
  napoleon: {
    name: 'Napoléon', who: 'Pháp · 1805–1815', coat: '#8e8c84', collar: '#2f5a34', breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'bataille', horse: '#d8d6d0', cloth: '#8a1f2a', edge: GOLD,
    note: 'Áo khoác xám (redingote grise) ngoài quân phục xanh lá kỵ binh Cận vệ, mũ hai sừng đội ngang, không lông chim; ngựa xám trắng.',
  },
  ney: {
    name: 'Ney', who: 'Thống chế Pháp', coat: '#1e3577', collar: '#1e3577', gold: GOLD, sash: '#f0ead8', breeches: '#ece8dc', hair: '#b8542a',
    hat: 'colonne', plume: '#f2f2f2', horse: '#6b3a1e', cloth: '#1e3577', edge: GOLD,
    note: 'Quân phục thống chế xanh thẫm thêu vàng, mũ viền lông trắng, tóc đỏ.',
  },
  soult: {
    name: 'Soult', who: 'Tham mưu trưởng Pháp 1815', coat: '#1e3577', collar: '#1e3577', gold: GOLD, sash: '#f0ead8', breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'colonne', plume: '#f2f2f2', horse: '#3a2618', cloth: '#1e3577', edge: GOLD,
  },
  wellington: {
    name: 'Wellington', who: 'Anh · 1815', coat: '#1c2333', collar: '#1c2333', breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'colonne', horse: '#8a4a22', cloth: '#1c2333',
    note: 'Áo khoác xanh thẫm giản dị, không quân hàm nổi, mũ hai sừng đội dọc không lông chim; ngựa hạt dẻ Copenhagen.',
  },
  blucher: {
    name: 'Blücher', who: 'Phổ · 1813–1815', coat: '#1e2a4a', collar: '#c2241f', gold: GOLD, sash: '#c9c9c9', breeches: '#7a7d84', hair: '#e6e6e6',
    hat: 'colonne', plume: '#f2f2f2', horse: '#3a2618', cloth: '#1e2a4a', edge: '#c2241f',
    note: 'Quân phục tướng Phổ xanh thẫm, cổ đỏ, tóc bạc. (Chi tiết mũ/ngựa chưa chắc chắn.)',
  },
  kutuzov: {
    name: 'Kutuzov', who: 'Nga · 1805, 1812', coat: '#24402c', collar: '#24402c', breeches: '#24402c', hair: '#cfcfcf',
    hat: 'cap', capCol: '#f2f0ea', band: '#c2241f', horse: '#6b4a2e', cloth: '#24402c',
    note: 'Áo choàng xanh lá giản dị, mũ lưỡi trai trắng viền đỏ (Borodino), không đeo quân hàm.',
  },
  alexander: {
    name: 'Alexander I', who: 'Nga · 1805, 1813', coat: '#1d3624', collar: '#c2241f', gold: GOLD, sash: '#e6a23a', breeches: '#ece8dc', hair: '#c9a46a',
    hat: 'colonne', plume: '#f2f2f2', horse: '#e2ded4', cloth: '#1d3624', edge: GOLD,
  },
  schwarzenberg: {
    name: 'Schwarzenberg', who: 'Áo · 1813', coat: '#ecebe4', collar: '#c2241f', gold: GOLD, sash: GOLD, breeches: '#c2241f', hair: '#3a2a1e',
    hat: 'colonne', plume: '#2f8a3a', horse: '#3a2618', cloth: '#c2241f', edge: GOLD,
  },
  'fr-adc': {
    name: 'sĩ quan tùy tùng', who: 'Pháp', coat: '#2b4fa8', collar: '#2b4fa8', gold: GOLD, breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'colonne', horse: '#5a3a1e', cloth: '#2b4fa8',
  },
  'br-adc': {
    name: 'sĩ quan tùy tùng', who: 'Anh', coat: '#c2241f', collar: '#1b2f6e', gold: GOLD, breeches: '#ece8dc', hair: '#3a2a1e',
    hat: 'colonne', plume: '#f2f2f2', horse: '#5a3a1e', cloth: '#1b2f6e',
  },
};

const SENT = '#ff00ff';
function generalSprite(g: Gen, pose: HorsePose): Sprite {
  // the app's horse, with sentinel colours on everything but the horse so the rider can be cut away
  const u: Uniform = { ...UNIFORMS['fr-line'], coat: '#fe00fe', facing: SENT, pants: '#fe01fe', hat: '#fe02fe', horse: g.horse };
  const base = horseman(u, 'shako', pose, {});
  const keep = new Set([g.horse, shade(g.horse, 0.7), shade(g.horse, 0.45), '#201810']);
  let x0 = 99, y0 = 99, x1 = -1;
  for (let y = 0; y < base.h; y++) for (let x = 0; x < base.w; x++) {
    const c = base.px[y * base.w + x];
    if (c === SENT || c === shade(SENT, 0.75)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); }
  }
  let s = mapColours(base, (c) => (keep.has(c) ? c : null));
  // shabraque, laced
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y0 + 2; y++) set(s, x, y, g.edge && (y === y0 + 2 || x === x0) ? g.edge : g.cloth);
  const key: Key = {
    O: g.coat, o: shade(g.coat, 0.75), F: g.collar, G: g.gold ?? g.coat, R: g.sash ?? g.coat, T: g.breeches,
    B: '#18181a', S: '#e9bf98', N: g.hair, H: '#151515', P: g.plume ?? '#151515', W: g.capCol ?? '#f2f0ea', r: g.band ?? '#c2241f', k: '#18181a',
  };
  const rider = ['..NSS.', '..NSS.', '.GFOO.', '.OOOOS', '.ORRO.', '.oOTTT', '..TTB.', '...BB.'];
  const hat = g.hat === 'cap' ? ['.WWW.', '.rrrkk'] : g.hat === 'bataille' ? ['..H..', '.HHH.', '.HHH.'] : g.plume ? ['.PPPP.', 'HHHHHH'] : ['.HHHH.', 'HHHHHH'];
  const rx = x0 + 1, ry = y0 - (rider.length - 3);
  s = overlay(s, fromRows(rider, key), rx, ry);
  s = overlay(s, fromRows(hat, key), rx + (g.hat === 'colonne' ? 0 : 1), ry - hat.length + 1);
  return outline(s);
}

// ------------------------------------------------------------------ world

let OLD = false;
let STAR = true;

type Mode = 'musket-fwd' | 'musket-back' | 'knock' | 'kneel';
interface Hit { t0: number; mode: Mode; vx: number; vd: number; vz: number }
interface Man {
  uni: string; facing: 1 | -1; x: number; d: number;
  pose: FootPose; poseFrom?: number; poseUntil?: number; restPose?: FootPose;
  kneel?: boolean; run?: { t0: number; v: number };
  hit?: Hit;
  walk?: { t0: number; t1: number; x0: number; x1: number };
  dropDone?: boolean; landed?: boolean;
  // knock physics
  kx?: number; kd?: number; kz?: number; kvx?: number; kvd?: number; kvz?: number; spin?: number; ang?: number;
}
interface Rider {
  uni: string; facing: 1 | -1; x: number; d: number; speed: number;
  hit?: { t0: number; kind: 'horse' | 'rider' };
  thrown?: Man; stopped?: boolean;
  /** speed control: ease towards `target` at `acc` texels/s², never past `stopX` */
  target?: number; acc?: number; stopX?: number; rearT0?: number; label?: string; star?: boolean; turned?: boolean;
}
interface P {
  x: number; d: number; z: number; vx: number; vd: number; vz: number;
  age: number; life: number; kind: 'smoke' | 'px' | 'flash' | 'spark' | 'musket';
  col: string; r: number; grow?: number; grav?: number; stick?: boolean; ang?: number; spin?: number; drag?: number;
}
interface Ball { x: number; d: number; z: number; vx: number; vz: number; shell?: boolean; fuse?: number; landed?: boolean; dead?: boolean; tx?: number; td?: number }

interface Scene {
  t: number;
  men: Man[];
  riders: Rider[];
  ps: P[];
  balls: Ball[];
  guns: { nation: string; q: 1 | 3; x: number; d: number; recoil: number }[];
  events: { at: number; fn: (s: Scene) => void; done?: boolean }[];
  rnd: () => number;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function newScene(seed: number): Scene {
  return { t: 0, men: [], riders: [], ps: [], balls: [], guns: [], events: [], rnd: rng(seed) };
}

const at = (s: Scene, t: number, fn: (s: Scene) => void) => s.events.push({ at: t, fn });

// ------------------------------------------------------------------ particles

function smoke(s: Scene, x: number, d: number, z: number, n: number, vx = 4, spread = 3, big = 1) {
  for (let i = 0; i < n; i++) {
    const r = s.rnd;
    s.ps.push({
      x: x + (r() - 0.5) * spread, d: d + (r() - 0.5) * 2, z: z + (r() - 0.5) * 2,
      vx: vx * (0.4 + r()), vd: (r() - 0.5) * 1.5, vz: 1.5 + r() * 2,
      age: 0, life: (2.6 + r() * 1.6) * big, kind: 'smoke',
      col: r() < 0.5 ? '#f2f0ea' : '#d6d3ca', r: (1.5 + r() * 1.5) * big, grow: 1.6 * big, drag: 1.8,
    });
  }
}
function flash(s: Scene, x: number, d: number, z: number, r = 2) {
  s.ps.push({ x, d, z, vx: 0, vd: 0, vz: 0, age: 0, life: 0.07, kind: 'flash', col: '#fff2a0', r });
  s.ps.push({ x, d, z, vx: 0, vd: 0, vz: 0, age: 0, life: 0.12, kind: 'flash', col: '#ff9a2a', r: r + 1 });
}
function spray(s: Scene, x: number, d: number, n: number, speed: number, cols: string[], dirX = 0, up = 1, stick = true) {
  for (let i = 0; i < n; i++) {
    const r = s.rnd;
    const a = r() * Math.PI * 2;
    s.ps.push({
      x, d, z: 0.5,
      vx: Math.cos(a) * speed * 0.6 * r() + dirX * speed * (0.3 + r() * 0.7), vd: Math.sin(a) * speed * 0.25 * r(),
      vz: speed * up * (0.4 + r() * 0.8),
      age: 0, life: stick ? 3 + r() * 2 : 0.6 + r() * 0.5, kind: 'px', col: cols[(r() * cols.length) | 0], r: r() < 0.25 ? 2 : 1,
      grav: G, stick,
    });
  }
}
function dust(s: Scene, x: number, d: number, n = 5, w = 6) {
  for (let i = 0; i < n; i++) {
    const r = s.rnd;
    s.ps.push({
      x: x + (r() - 0.5) * w, d: d + (r() - 0.5), z: 0.5, vx: (r() - 0.5) * 6, vd: 0, vz: 2 + r() * 2,
      age: 0, life: 0.6 + r() * 0.5, kind: 'smoke', col: r() < 0.5 ? '#b8a684' : '#9c8c6c', r: 1 + r(), grow: 1.5, drag: 3,
    });
  }
}
const DIRT = ['#6b4f2c', '#5a4226', '#7d6038', '#4a5a2a'];

function stepParticles(s: Scene, dt: number) {
  for (const p of s.ps) {
    p.age += dt;
    if (p.kind === 'flash') continue;
    if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vd *= k; p.vz *= k; }
    if (p.grav) p.vz -= p.grav * dt;
    p.x += p.vx * dt; p.d += p.vd * dt; p.z += p.vz * dt;
    if (p.grow) p.r += p.grow * dt;
    if (p.spin) p.ang = (p.ang ?? 0) + p.spin * dt;
    if (p.grav && p.z <= 0) {
      p.z = 0;
      if (p.stick) { p.vx = p.vd = p.vz = 0; p.grav = 0; p.spin = 0; }
      else p.age = p.life;
    }
  }
  s.ps = s.ps.filter((p) => p.age < p.life);
}

// ------------------------------------------------------------------ men

function kill(s: Scene, m: Man, mode: Mode, vx = 0, vd = 0, vz = 0) {
  if (m.hit && m.hit.mode !== 'kneel') return;
  m.hit = { t0: s.t, mode, vx, vd, vz };
  if (mode === 'knock') { m.kx = m.x; m.kd = m.d; m.kz = 0; m.kvx = vx; m.kvd = vd; m.kvz = vz; m.ang = 0; m.spin = (vx >= 0 ? 1 : -1) * (6 + s.rnd() * 6); }
  if (mode === 'musket-fwd' || mode === 'musket-back') {
    // the hit itself: a small puff of coat dust off the body
    if (!OLD) s.ps.push({ x: m.x, d: m.d, z: 9, vx: -m.facing * 4, vd: 0, vz: 2, age: 0, life: 0.35, kind: 'smoke', col: '#e8e2d0', r: 1, grow: 2, drag: 4 });
  }
}

const ease = (p: number) => Math.min(1, Math.max(0, p));

function stepMen(s: Scene, dt: number) {
  for (const m of s.men) {
    const h = m.hit;
    if (m.run && s.t > m.run.t0 && (!h || h.mode === 'kneel')) m.x += m.run.v * dt;
    if (!h) continue;
    const t = s.t - h.t0;
    if (h.mode === 'knock' && !m.landed) {
      m.kvz! -= G * dt;
      m.kx! += m.kvx! * dt; m.kd! += m.kvd! * dt; m.kz! += m.kvz! * dt;
      m.ang! += m.spin! * dt;
      if (m.kz! <= 0 && t > 0.05) {
        m.kz = 0; m.landed = true; m.x = m.kx!; m.d = m.kd!;
        if (!OLD) dust(s, m.x, m.d, 6, 10);
      }
    }
    if ((h.mode === 'musket-fwd' || h.mode === 'musket-back') && !m.dropDone && t > 0.32) {
      m.dropDone = true;
      // the musket drops out of his hands
      if (!OLD) {
        const dir = h.mode === 'musket-fwd' ? m.facing : -m.facing;
        s.ps.push({ x: m.x + dir * 2, d: m.d + 1, z: 9, vx: dir * (6 + s.rnd() * 6), vd: 0.5, vz: 10, age: 0, life: 99, kind: 'musket', col: '#7a4a22', r: 0, grav: G, stick: true, ang: -0.6 * dir, spin: dir * (3 + s.rnd() * 3) });
      }
    }
    if ((h.mode === 'musket-fwd' || h.mode === 'musket-back') && !m.landed && t > 0.62) {
      m.landed = true;
      if (!OLD) dust(s, m.x + (h.mode === 'musket-fwd' ? m.facing : -m.facing) * 8, m.d, 5, 10);
    }
  }
}

function drawMan(ctx: CanvasRenderingContext2D, s: Scene, m: Man) {
  const sy = GROUND + m.d;
  const h = m.hit;
  let pose: FootPose = m.pose;
  if ((m.poseUntil !== undefined && s.t > m.poseUntil) || (m.poseFrom !== undefined && s.t < m.poseFrom)) pose = m.restPose ?? 'stand';
  let x = m.x;
  if (m.walk && s.t > m.walk.t0) {
    const p = ease((s.t - m.walk.t0) / (m.walk.t1 - m.walk.t0));
    x = m.walk.x0 + (m.walk.x1 - m.walk.x0) * p;
    if (p < 1) pose = Math.floor(s.t * 8) % 2 ? 'walk0' : 'walk1';
  }
  const blit = (spr: { c: HTMLCanvasElement; s: Sprite }, px: number, py: number, sx = 1, syk = 1, ang = 0, pivotX = spr.s.ax, pivotY = spr.s.h) => {
    ctx.save();
    ctx.translate(Math.round(px), Math.round(py));
    if (ang) ctx.rotate(ang);
    ctx.drawImage(spr.c, 0, 0, spr.s.w, spr.s.h, -pivotX * sx, -pivotY * syk, spr.s.w * sx, spr.s.h * syk);
    ctx.restore();
  };
  if (m.run && s.t > m.run.t0) pose = Math.floor(s.t * 11) % 2 ? 'walk0' : 'walk1';
  if (!h || (h.mode === 'kneel' && s.t - h.t0 > 1.4)) {
    blit(footSprite(m.uni, pose, m.facing), x, sy, 1, m.kneel ? 0.72 : 1);
    return;
  }
  const t = s.t - h.t0;
  if (OLD) {
    if (h.mode === 'kneel') blit(footSprite(m.uni, pose, m.facing), x, sy);
    else { const f = fallenFoot(m.uni, m.facing === 1); blit(f, h.mode === 'knock' ? m.kx! : x, GROUND + (h.mode === 'knock' ? m.kd! : m.d), 1, 1, 0, f.s.ax, f.s.h - 1); }
    return;
  }
  const stand = footSprite(m.uni, 'stand', m.facing);
  if (h.mode === 'kneel') {
    // ducks from the blast, then stands back up
    const k = t < 0.15 ? 1 - t / 0.15 * 0.3 : t < 1.1 ? 0.7 : 0.7 + (t - 1.1) / 0.3 * 0.3;
    blit(stand, x, sy, 1, Math.min(1, k));
    return;
  }
  if (h.mode === 'knock') {
    if (!m.landed) {
      blit(stand, m.kx!, GROUND + m.kd! - m.kz!, 1, 1, m.ang!, stand.s.ax, stand.s.h * 0.55);
      return;
    }
    const f = fallenFoot(m.uni, m.hit!.vx > 0);
    blit(f, m.x, sy, 1, 1, 0, f.s.ax, f.s.h - 1);
    return;
  }
  // musket: flinch back, knees go, topple forward or back
  const fwd = h.mode === 'musket-fwd';
  const fallDir = (fwd ? 1 : -1) * m.facing; // +1 = east
  if (t < 0.1) { blit(stand, x - m.facing * 1, sy); return; }
  if (t < 0.3) { blit(stand, x - m.facing * (1 - (t - 0.1) / 0.2), sy, 1, 1 - (t - 0.1) / 0.2 * 0.3); return; }
  if (t < 0.62) {
    const p = (t - 0.3) / 0.32;
    blit(stand, x, sy, 1, 0.7, fallDir * p * p * Math.PI / 2);
    return;
  }
  const f = fallenFoot(m.uni, fallDir === 1);
  // the body lies from his feet towards the fall direction
  blit(f, x + fallDir * (f.s.w / 2 - 2), sy, 1, 1, 0, f.s.w / 2, f.s.h - 1);
}

// ------------------------------------------------------------------ riders

function stepRiders(s: Scene, dt: number) {
  for (const r of s.riders) {
    if (r.stopped) continue;
    const t = r.hit ? s.t - r.hit.t0 : -1;
    if (r.hit?.kind === 'horse') {
      // momentum carries the rearing horse a little, then it is down
      const k = Math.max(0, 1 - t / 0.5);
      r.x += r.facing * r.speed * k * dt;
      if (t > 0.55 && !r.thrown) {
        // rider pitched forward over the neck
        const m: Man = { uni: r.uni, facing: r.facing, x: r.x + r.facing * 6, d: r.d + 1, pose: 'stand' };
        s.men.push(m);
        r.thrown = m;
        kill(s, m, 'knock', r.facing * 26, 0.5, 22);
        m.kz = 12;
        if (!OLD) dust(s, r.x, r.d, 10, 16);
      }
      if (t > 0.9) r.stopped = true;
    } else if (r.hit?.kind === 'rider') {
      if (!r.thrown) {
        const m: Man = { uni: r.uni, facing: r.facing, x: r.x, d: r.d + 1, pose: 'stand' };
        s.men.push(m);
        r.thrown = m;
        kill(s, m, 'knock', -r.facing * 8, 1, 14);
        m.kz = 12;
      }
      // the riderless horse shies away from the enemy and gallops back
      if (!r.turned && s.t - r.hit.t0 > 0.45) { r.turned = true; r.facing = r.facing === 1 ? -1 : 1; }
      r.x += r.facing * r.speed * (r.turned ? 0.9 : 0.6) * dt;
    } else {
      if (r.target !== undefined) {
        const a = (r.acc ?? 60) * dt;
        r.speed += Math.max(-a, Math.min(a, r.target - r.speed));
      }
      let nx = r.x + r.facing * r.speed * dt;
      if (r.stopX !== undefined && r.facing * (nx - r.stopX) > 0) { nx = r.stopX; r.speed = 0; r.target = 0; }
      r.x = nx;
    }
  }
}

function drawRider(ctx: CanvasRenderingContext2D, s: Scene, r: Rider) {
  const sy = GROUND + r.d;
  const gallop: HorsePose = Math.floor(s.t * 7) % 2 ? 'walk0' : 'walk1';
  const blit = (spr: { c: HTMLCanvasElement; s: Sprite }, px: number, py: number, ang = 0, syk = 1, pivotX = spr.s.ax) => {
    ctx.save();
    ctx.translate(Math.round(px), Math.round(py));
    if (ang) ctx.rotate(ang);
    ctx.drawImage(spr.c, 0, 0, spr.s.w, spr.s.h, -pivotX, -spr.s.h * syk, spr.s.w, spr.s.h * syk);
    ctx.restore();
  };
  if (!r.hit) {
    const gait: HorsePose = r.speed > 22 ? gallop : r.speed > 2 ? (Math.floor(s.t * 4) % 2 ? 'walk0' : 'walk1') : 'stand';
    const rt = r.rearT0 !== undefined ? s.t - r.rearT0 : -1;
    if (!OLD && rt >= 0 && rt < 0.7) {
      // pulls up hard: rears, nose up, pivot on the hind feet
      const st = horseSprite(r.uni, 'stand', r.facing);
      blit(st, r.x, sy, -r.facing * Math.sin((rt / 0.7) * Math.PI) * 0.5, 1, r.facing === 1 ? 4 : st.s.w - 4);
      return;
    }
    blit(horseSprite(r.uni, gait, r.facing), r.x, sy);
    return;
  }
  const t = s.t - r.hit.t0;
  if (r.hit.kind === 'rider') {
    if (OLD) { blit(horseSprite(r.uni, gallop, r.facing), r.x, sy); return; }
    blit(horseSprite(r.uni, gallop, r.facing, true), r.x, sy);
    return;
  }
  if (OLD) {
    const f = horseSprite(r.uni, 'fallen', r.facing);
    blit(f, r.x, sy);
    return;
  }
  // horse hit: rears (nose up, pivot on the hind feet), then goes down on its side
  const hind = r.facing === 1 ? 4 : horseSprite(r.uni, 'stand', r.facing).s.w - 4;
  if (t < 0.35) {
    const p = t / 0.35;
    blit(horseSprite(r.uni, 'stand', r.facing, t > 0.55), r.x, sy, -r.facing * Math.sin(p * Math.PI / 2) * 0.55, 1, hind);
    return;
  }
  if (t < 0.6) {
    const p = (t - 0.35) / 0.25;
    blit(horseSprite(r.uni, 'stand', r.facing), r.x, sy, -r.facing * (0.55 - p * 0.75), 1 - p * 0.25, hind);
    return;
  }
  if (t < 0.85) {
    const p = (t - 0.6) / 0.25;
    blit(lyingHorse(r.uni, r.facing), r.x, sy, r.facing * p * 0.25, 0.75 - p * 0.35);
    return;
  }
  // down: legs out, squashed side-on
  const L = lyingHorse(r.uni, r.facing);
  ctx.save();
  ctx.translate(Math.round(r.x), Math.round(sy));
  ctx.drawImage(L.c, 0, 0, L.s.w, L.s.h, -L.s.ax, -L.s.h * 0.4, L.s.w, L.s.h * 0.4);
  ctx.restore();
}

// ------------------------------------------------------------------ balls

function stepBalls(s: Scene, dt: number) {
  for (const b of s.balls) {
    if (b.dead) continue;
    if (b.shell) {
      if (!b.landed) {
        b.vz -= G * dt;
        b.x += b.vx * dt; b.z += b.vz * dt;
        if (b.z <= 0) {
          b.z = 0; b.landed = true; b.vx *= 0.15; b.vz = 0;
          if (!OLD) spray(s, b.x, b.d, 8, 18, DIRT, 0.3);
        }
      } else {
        b.vx *= Math.exp(-6 * dt); b.x += b.vx * dt;
        b.fuse! -= dt;
        if (!OLD && s.rnd() < 0.7) s.ps.push({ x: b.x, d: b.d, z: 2.5, vx: (s.rnd() - 0.5) * 16, vd: 0, vz: 8 + s.rnd() * 10, age: 0, life: 0.3, kind: 'spark', col: s.rnd() < 0.5 ? '#ffd040' : '#ff7a20', r: 1, grav: G * 0.6 });
        if (b.fuse! <= 0) { b.dead = true; explode(s, b.x, b.d); }
      }
      continue;
    }
    // roundshot: grazes and bounces, then rolls to a stop
    b.vz -= G * dt;
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      if (b.vz < -14) {
        if (!OLD) spray(s, b.x, b.d, 10, Math.min(40, -b.vz * 0.8), DIRT, 0.5);
        b.vz = -b.vz * 0.42; b.vx *= 0.82;
      } else {
        b.vz = 0; b.vx *= Math.exp(-1.6 * dt);
        if (!OLD && s.rnd() < 0.3) dust(s, b.x, b.d, 1, 2);
        if (Math.abs(b.vx) < 3) b.vx = 0;
      }
    }
    for (const m of s.men) {
      if (m.hit && m.hit.mode !== 'kneel') continue;
      if (b.z < 14 && Math.abs(m.x - b.x) < 2.5 && Math.abs(m.d - b.d) < 1.6 && Math.abs(b.vx) > 20) {
        kill(s, m, 'knock', b.vx * 0.2, (s.rnd() - 0.5) * 4, 14 + s.rnd() * 10);
        b.vx *= 0.9;
      }
    }
  }
}

function explode(s: Scene, x: number, d: number) {
  if (!OLD) {
    flash(s, x, d, 3, 5);
    spray(s, x, d, 34, 50, DIRT, 0, 1.1);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      s.ps.push({ x, d, z: 2, vx: Math.cos(a) * 30, vd: Math.sin(a) * 7, vz: 4 + s.rnd() * 6, age: 0, life: 2.2 + s.rnd(), kind: 'smoke', col: s.rnd() < 0.5 ? '#c8c2b4' : '#8f897c', r: 2, grow: 2.2, drag: 3.5 });
    }
    smoke(s, x, d, 4, 6, 1, 4, 1.4);
    // scorch
    s.ps.push({ x, d, z: 0, vx: 0, vd: 0, vz: 0, age: 0, life: 99, kind: 'px', col: '#3a3020', r: 5 });
  } else smoke(s, x, d, 4, 6, 1, 4, 1.4);
  for (const m of s.men) {
    if (m.hit && m.hit.mode !== 'kneel') continue;
    const dx = m.x - x, dd = (m.d - d) * 2.2;
    const r = Math.hypot(dx, dd);
    if (r < 15) kill(s, m, 'knock', (dx / (r || 1)) * (40 - r * 2), (dd / (r || 1)) * 4, 16 + (15 - r) * 1.2);
    else if (r < 30) kill(s, m, 'kneel');
  }
}

// ------------------------------------------------------------------ drawing

let grassCache: HTMLCanvasElement | null = null;
function grass(): HTMLCanvasElement {
  if (grassCache) return grassCache;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  x.fillStyle = '#5d7a3a';
  x.fillRect(0, 0, W, H);
  const r = rng(7);
  const cols = ['#56723a', '#668442', '#52703a', '#6b8a48'];
  for (let i = 0; i < 1400; i++) { x.fillStyle = cols[(r() * 4) | 0]; x.fillRect((r() * W) | 0, (r() * H) | 0, 1 + ((r() * 2) | 0), 1); }
  grassCache = c;
  return c;
}

function disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const ri = Math.ceil(r);
  for (let y = -ri; y <= ri; y++) {
    const w = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
    if (w > 0 || r < 1.2) ctx.fillRect(Math.round(cx) - w, Math.round(cy) + y, 2 * w + 1, 1);
  }
}

function drawParticle(ctx: CanvasRenderingContext2D, p: P) {
  const sx = p.x, sy = GROUND + p.d - p.z;
  if (p.kind === 'smoke') {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life) * 0.85;
    ctx.fillStyle = p.col;
    disc(ctx, sx, sy, p.r);
    ctx.globalAlpha = 1;
  } else if (p.kind === 'flash') {
    ctx.fillStyle = p.col;
    disc(ctx, sx, sy, p.r);
  } else if (p.kind === 'musket') {
    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy));
    ctx.rotate(p.ang ?? 0);
    ctx.fillStyle = '#7a4a22'; ctx.fillRect(-4, 0, 5, 1);
    ctx.fillStyle = '#b4bac2'; ctx.fillRect(1, 0, 4, 1);
    ctx.restore();
  } else if (p.kind === 'px' && p.r >= 4) {
    ctx.globalAlpha = 0.5; ctx.fillStyle = p.col;
    for (let y = -1; y <= 1; y++) ctx.fillRect(Math.round(sx) - p.r + Math.abs(y), Math.round(sy) + y, 2 * (p.r - Math.abs(y)), 1);
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = p.kind === 'spark' ? 1 - p.age / p.life : 1;
    ctx.fillStyle = p.col;
    ctx.fillRect(Math.round(sx), Math.round(sy), p.r, p.r > 1 ? 1 : 1);
    ctx.globalAlpha = 1;
  }
}

function render(ctx: CanvasRenderingContext2D, s: Scene) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(grass(), 0, 0);
  // ground-level marks first (scorch, dirt, muskets lying)
  for (const p of s.ps) if ((p.kind === 'px' && p.r >= 4)) drawParticle(ctx, p);
  for (const p of s.ps) if (p.z <= 0 && p.kind === 'px' && p.r < 4) drawParticle(ctx, p);
  for (const p of s.ps) if (p.z <= 0 && p.kind === 'musket') drawParticle(ctx, p);
  // shadows of balls
  if (!OLD) for (const b of s.balls) if (!b.dead) { ctx.fillStyle = '#00000055'; ctx.fillRect(Math.round(b.x) - 1, GROUND + b.d, 3, 1); }
  // figures, painter's order by depth
  type D = { y: number; f: () => void };
  const ds: D[] = [];
  for (const m of s.men) {
    const lying = m.hit && m.hit.mode !== 'kneel' && m.landed;
    ds.push({ y: (m.hit?.mode === 'knock' && !m.landed ? m.kd! : m.d) - (lying ? 3 : 0), f: () => drawMan(ctx, s, m) });
  }
  for (const r of s.riders) ds.push({ y: r.d, f: () => drawRider(ctx, s, r) });
  for (const g of s.guns) ds.push({ y: g.d, f: () => {
    const sp = gunSprite(g.nation, g.q);
    ctx.drawImage(sp.c, Math.round(g.x - sp.s.ax - (g.q === 1 ? g.recoil : -g.recoil)), Math.round(GROUND + g.d - sp.s.h));
  } });
  if (!OLD) for (const b of s.balls) if (!b.dead) ds.push({ y: b.d + 0.5, f: () => {
    ctx.fillStyle = '#1a1a1c';
    ctx.fillRect(Math.round(b.x) - 1, Math.round(GROUND + b.d - b.z) - 2, 2, 2);
    if (b.shell) { ctx.fillStyle = '#ffd040'; ctx.fillRect(Math.round(b.x), Math.round(GROUND + b.d - b.z) - 3, 1, 1); }
  } });
  if (STAR) for (const r of s.riders) if (r.star) ds.push({ y: 999, f: () => {
    const x = Math.round(r.x), y = GROUND + Math.round(r.d) - 27;
    ctx.fillStyle = '#10120c'; ctx.fillRect(x - 3, y - 1, 7, 3); ctx.fillRect(x - 1, y - 3, 3, 7);
    ctx.fillStyle = '#ffd84a'; ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x, y - 2, 1, 5); ctx.fillRect(x - 1, y - 1, 3, 3);
  } });
  ds.sort((a, b) => a.y - b.y);
  for (const d of ds) d.f();
  // airborne bits and smoke over everything
  for (const p of s.ps) if (p.kind !== 'smoke' && p.z > 0) drawParticle(ctx, p);
  for (const p of s.ps) if (p.kind === 'smoke' || p.kind === 'flash') drawParticle(ctx, p);
}

// ------------------------------------------------------------------ scenes

/** Muzzle of a man in `fire` pose, relative to his feet. */
const muzzle = (m: Man) => ({ x: m.x + m.facing * 11, z: 11 });

function volley(s: Scene, shooters: Man[], t: number) {
  for (const m of shooters) {
    m.pose = 'fire'; m.poseFrom = t - 0.35; m.poseUntil = t + 0.5; m.restPose = 'stand';
    const jitter = s.rnd() * 0.06;
    at(s, t + jitter, (s) => {
      const q = muzzle(m);
      if (!OLD) flash(s, q.x, m.d, q.z, 1.5);
      smoke(s, q.x + m.facing * 2, m.d, q.z, 3, m.facing * 9, 3);
    });
  }
}

function sceneMusket(): Scene {
  const s = newScene(11);
  const fr: Man[] = [];
  for (let i = 0; i < 5; i++) {
    fr.push({ uni: 'fr-line', facing: 1, x: 44 + i * 1.5, d: 4 + i * 5, pose: 'stand' });
    fr.push({ uni: 'fr-line', facing: 1, x: 35 + i * 1.5, d: 6 + i * 5, pose: 'stand' });
  }
  const front: Man[] = [], rear: Man[] = [];
  for (let i = 0; i < 5; i++) {
    front.push({ uni: 'br-line', facing: -1, x: 196 + i * 1.5, d: 4 + i * 5, pose: 'stand' });
    rear.push({ uni: 'br-line', facing: -1, x: 208 + i * 1.5, d: 6 + i * 5, pose: 'stand' });
  }
  s.men.push(...fr, ...front, ...rear);
  volley(s, fr, 0.5);
  const hits: [number, Mode][] = [[0, 'musket-fwd'], [2, 'musket-back'], [3, 'musket-fwd']];
  for (const [i, mode] of hits) {
    const t = 0.58 + s.rnd() * 0.12;
    at(s, t, (s) => kill(s, front[i], mode));
    // the rear-rank man steps up into the gap (only where the body fell forward)
    if (mode === 'musket-fwd') at(s, t + 1.3, () => { rear[i].walk = { t0: t + 1.3, t1: t + 2.3, x0: rear[i].x, x1: front[i].x + 2 }; });
  }
  at(s, 1.0, (s) => kill(s, rear[4], 'musket-back'));
  // the British reply
  volley(s, front.filter((_, i) => i === 1 || i === 4), 2.4);
  at(s, 2.5, (s) => kill(s, fr[4], 'musket-fwd'));
  return s;
}

function sceneRoundshot(): Scene {
  const s = newScene(21);
  s.guns.push({ nation: 'fr', q: 1, x: 22, d: 19, recoil: 0 });
  s.men.push({ uni: 'fr-artillery' in UNIFORMS ? 'fr-artillery' : 'fr-line', facing: 1, x: 10, d: 13, pose: 'stand' });
  s.men.push({ uni: 'fr-artillery' in UNIFORMS ? 'fr-artillery' : 'fr-line', facing: 1, x: 12, d: 27, pose: 'hands' });
  // a British column, side-on, facing the gun; the ball runs down the middle file
  for (let r = 0; r < 8; r++) for (let f = 0; f < 3; f++) {
    s.men.push({ uni: 'br-line', facing: -1, x: 150 + r * 8 + f * 1.5, d: 9 + f * 5, pose: 'stand' });
  }
  at(s, 0.4, (s) => {
    const g = s.guns[0];
    g.recoil = 3;
    if (!OLD) flash(s, 36, 19, 4, 3);
    smoke(s, 38, 19, 4, 10, 16, 6, 1.4);
    s.balls.push({ x: 36, d: 19, z: 6, vx: 230, vz: 14 });
  });
  return s;
}

function sceneShell(): Scene {
  const s = newScene(31);
  for (let r = 0; r < 4; r++) for (let f = 0; f < 5; f++) {
    s.men.push({ uni: 'br-line', facing: -1, x: 150 + r * 9 + f * 1.5, d: 3 + f * 5.5, pose: 'stand' });
  }
  at(s, 0.3, (s) => {
    // howitzer off-panel left: the shell drops in on a high arc
    s.balls.push({ x: 40, d: 14, z: 60, vx: 105, vz: 20, shell: true, fuse: 0.9 });
  });
  return s;
}

function sceneCanister(): Scene {
  const s = newScene(41);
  s.guns.push({ nation: 'fr', q: 1, x: 70, d: 14, recoil: 0 });
  s.men.push({ uni: 'fr-artillery' in UNIFORMS ? 'fr-artillery' : 'fr-line', facing: 1, x: 58, d: 9, pose: 'stand' });
  s.men.push({ uni: 'fr-artillery' in UNIFORMS ? 'fr-artillery' : 'fr-line', facing: 1, x: 60, d: 20, pose: 'stand' });
  const front: Man[] = [], rear: Man[] = [];
  for (let i = 0; i < 6; i++) {
    front.push({ uni: 'br-line', facing: -1, x: 160 + i * 1.5, d: 1 + i * 5, pose: 'walk0' });
    rear.push({ uni: 'br-line', facing: -1, x: 171 + i * 1.5, d: 3 + i * 5, pose: 'walk0' });
  }
  s.men.push(...front, ...rear);
  // they advance on the gun, which fires canister at ~45 m
  for (const m of [...front, ...rear]) m.walk = { t0: 0, t1: 0.7, x0: m.x + 10, x1: m.x };
  at(s, 0.8, (s) => {
    const g = s.guns[0];
    g.recoil = 3;
    if (!OLD) flash(s, 84, 14, 4, 4);
    smoke(s, 86, 14, 4, 14, 22, 8, 1.6);
    if (!OLD) {
      // the cone: balls kick up dirt across the whole front, spreading with range
      for (let i = 0; i < 36; i++) {
        const range = 40 + s.rnd() * 110;
        const spread = (s.rnd() - 0.5) * range * 0.32;
        const tt = 0.8 + range / 420;
        at(s, tt, (s) => spray(s, 86 + range, 14 + spread, 3, 14, DIRT, 0.6, 0.8));
      }
    }
  });
  const order = [0, 1, 2, 3, 4, 5];
  for (const i of order) {
    if (i === 3) continue; // one man in the front rank is missed
    at(s, 1.02 + s.rnd() * 0.08, (s) => kill(s, front[i], s.rnd() < 0.5 ? 'musket-back' : 'knock', 18, 0, 8));
  }
  at(s, 1.08, (s) => kill(s, rear[1], 'musket-back'));
  at(s, 1.1, (s) => kill(s, rear[4], 'musket-fwd'));
  return s;
}

function sceneCavalry(): Scene {
  const s = newScene(51);
  for (let i = 0; i < 4; i++) s.riders.push({ uni: 'fr-cuirassier', facing: 1, x: 10 + (i % 2) * 6, d: 2 + i * 7, speed: 52 });
  const line: Man[] = [];
  for (let i = 0; i < 6; i++) line.push({ uni: 'br-line', facing: -1, x: 236 + i * 1.2, d: 1 + i * 5.5, pose: 'stand' });
  s.men.push(...line);
  volley(s, line, 1.1);
  at(s, 1.18, (s) => { s.riders[1].hit = { t0: s.t, kind: 'horse' }; });
  at(s, 1.22, (s) => { s.riders[2].hit = { t0: s.t, kind: 'rider' }; });
  return s;
}

// ------------------------------------------------------------------ panels

interface PanelDef { title: string; desc: string; make: () => Scene; dur: number }

function slash(s: Scene, x: number, d: number, dir: 1 | -1) {
  if (OLD) return;
  for (let i = 0; i < 3; i++) s.ps.push({ x: x + dir * i, d, z: 15 - i * 2, vx: 0, vd: 0, vz: 0, age: 0, life: 0.12, kind: 'spark', col: '#f4f6f8', r: 1 });
}

/** Heavy cavalry catches a line that is still deploying: it breaks in, the line breaks and runs. */
function sceneChargeLine(): Scene {
  const s = newScene(61);
  const cav: Rider[] = [];
  for (let i = 0; i < 4; i++) cav.push({ uni: 'br-heavy-cav', facing: 1, x: 50 + (i % 2) * 5, d: 3 + i * 7, speed: 56 });
  s.riders.push(...cav);
  const front: Man[] = [], rear: Man[] = [];
  for (let i = 0; i < 6; i++) {
    front.push({ uni: 'fr-line', facing: -1, x: 172 + i * 1.5, d: 2 + i * 5.5, pose: 'stand' });
    rear.push({ uni: 'fr-line', facing: -1, x: 183 + i * 1.5, d: 4 + i * 5.5, pose: 'stand' });
  }
  s.men.push(...front, ...rear);
  // a ragged, hurried volley: one trooper goes down
  volley(s, [front[1], front[3], front[4]], 1.0);
  at(s, 1.08, (s) => { cav[2].hit = { t0: s.t, kind: 'rider' }; });
  // the rear rank breaks before the impact
  rear.forEach((m, i) => at(s, 1.35 + i * 0.07, () => { m.facing = 1; m.run = { t0: 1.35 + i * 0.07, v: 30 }; }));
  // impact: horses slow as they break in, sabres come down
  const contact = 1.78;
  at(s, contact - 0.1, () => cav.forEach((r) => { if (!r.hit) { r.target = 14; r.acc = 110; } }));
  const fates: (Mode | 'run' | 'hands')[] = ['knock', 'run', 'musket-back', 'hands', 'knock', 'run'];
  front.forEach((m, i) => at(s, contact + i * 0.05, (s) => {
    const f = fates[i];
    if (f === 'run') { m.facing = 1; m.run = { t0: s.t, v: 30 }; }
    else if (f === 'hands') m.pose = 'hands';
    else { kill(s, m, f, 16, 0, f === 'knock' ? 10 : 0); slash(s, m.x - 4, m.d, 1); }
  }));
  // they ride on among the beaten men at a trot and pull up; prisoners are taken, not ridden over
  at(s, contact + 0.5, () => cav.forEach((r) => { if (!r.hit) { r.target = 0; r.acc = 40; } }));
  return s;
}

/** Cuirassiers against a square: a close volley, the horses will not face the bayonets, they pull up and go about. */
function sceneChargeSquare(): Scene {
  const s = newScene(71);
  const cav: Rider[] = [];
  for (let i = 0; i < 4; i++) cav.push({ uni: 'fr-cuirassier', facing: 1, x: 22 + (i % 2) * 6, d: 3 + i * 7, speed: 56 });
  s.riders.push(...cav);
  const kneel: Man[] = [], stand: Man[] = [];
  for (let i = 0; i < 6; i++) {
    kneel.push({ uni: 'br-line', facing: -1, x: 204 + i * 1.5, d: 2 + i * 5.5, pose: 'stand', kneel: true });
    stand.push({ uni: 'br-line', facing: -1, x: 212 + i * 1.5, d: 4 + i * 5.5, pose: 'stand' });
  }
  s.men.push(...kneel, ...stand);
  volley(s, stand, 2.15);
  at(s, 2.22, (s) => { cav[1].hit = { t0: s.t, kind: 'horse' }; });
  at(s, 2.26, (s) => { cav[3].hit = { t0: s.t, kind: 'rider' }; });
  // the survivors pull up short of the bayonets: rear, stop, go about, ride back
  at(s, 2.3, (s) => cav.forEach((r) => { if (!r.hit) { r.rearT0 = s.t + (r.d % 3) * 0.05; r.target = 0; r.acc = 150; r.stopX = 186; } }));
  at(s, 3.05, () => cav.forEach((r) => { if (!r.hit) { r.facing = -1; r.stopX = undefined; r.target = 48; r.acc = 70; } }));
  volley(s, kneel, 3.5);
  return s;
}

/** Napoleon's headquarters: staff and Guard escort; an aide rides off with an order, another comes in. */
function sceneHQ(): Scene {
  const s = newScene(81);
  const mk = (uni: string, x: number, d: number, label?: string, star?: boolean): Rider => ({ uni, facing: 1, x, d, speed: 0, label, star });
  s.riders.push(
    mk('fr-guard-cav', 18, 2), mk('fr-guard-cav', 26, 9), mk('fr-guard-cav', 20, 22), mk('fr-guard-cav', 28, 28),
    mk('gen:soult', 66, 8, 'Soult'), mk('gen:fr-adc', 52, 16), mk('gen:napoleon', 80, 15, 'Napoléon', true), mk('gen:fr-adc', 62, 24),
  );
  const out = s.riders[5];
  at(s, 0.6, () => { out.target = 58; out.acc = 70; });
  const inn: Rider = { uni: 'gen:fr-adc', facing: -1, x: 275, d: 21, speed: 55, stopX: 104 };
  inn.target = 55;
  s.riders.push(inn);
  at(s, 2.4, () => { inn.target = 0; inn.acc = 70; });
  return s;
}

const PANELS: PanelDef[] = [
  {
    title: '1. Loạt súng hỏa mai',
    desc: 'Lính Pháp giương súng, bắn (chớp lửa + khói). Lính Anh trúng đạn: giật lùi 1 texel → khuỵu gối → ngã về trước hoặc ngã ngửa → nằm; súng rơi khỏi tay, bụi bốc khi chạm đất. Người hàng sau bước lên lấp chỗ trống. Anh bắn trả.',
    make: sceneMusket, dur: 4.6,
  },
  {
    title: '2. Đạn pháo đặc (roundshot) xuyên dọc hàng',
    desc: 'Pháo giật lùi, khói. Quả đạn có bóng dưới đất, chạm đất (tung đất) rồi nảy, cày dọc một hàng của đội hình cột, hất 3–4 người ngược hướng đạn, lăn chậm rồi dừng.',
    make: sceneRoundshot, dur: 4.0,
  },
  {
    title: '3. Lựu đạn pháo (shell, howitzer)',
    desc: 'Quả đạn rơi theo đường cầu vồng, ngòi xì tia lửa ~1 giây rồi nổ: chớp sáng, vòng khói, đất văng, vết cháy xém. Người gần bị hất ra xa theo hướng tỏa tròn; người xa hơn cúi rạp rồi đứng dậy.',
    make: sceneShell, dur: 4.2,
  },
  {
    title: '4. Đạn chùm (canister) tầm gần',
    desc: 'Bộ binh tiến sát khẩu pháo; đạn chùm bắn ra hình nón — bụi đất bắn lên khắp mặt trận, gần như cả hàng đầu gục cùng lúc, vài người hàng sau.',
    make: sceneCanister, dur: 4.0,
  },
  {
    title: '5. Kỵ binh trúng đạn',
    desc: 'Thiết kỵ binh phi tới, bộ binh bắn. Một con ngựa trúng đạn chồm lên rồi ngã nghiêng, người cưỡi văng về phía trước. Một kỵ sĩ khác trúng đạn ngã ngửa khỏi yên, ngựa không người tiếp tục chạy.',
    make: sceneCavalry, dur: 3.3,
  },
  {
    title: '6. Kỵ binh đánh vào hàng ngang chưa kịp lập ô vuông',
    desc: 'Kỵ binh nặng Anh (kiểu Ponsonby với quân d’Erlon) xông vào hàng bộ binh Pháp đang triển khai. Loạt bắn vội hạ một kỵ sĩ; hàng sau vỡ chạy trước khi va chạm; khi đâm vào, ngựa chậm lại, kiếm chém (vệt sáng), người ngã, người đầu hàng giơ tay, người bỏ chạy. Ngựa dừng lại giữa đám tù binh, không phóng đè lên lính.',
    make: sceneChargeLine, dur: 3.6,
  },
  {
    title: '7. Kỵ binh đánh vào ô vuông (square)',
    desc: 'Thiết kỵ binh Pháp xông vào một mặt ô vuông Anh (hàng trước quỳ, hàng sau đứng). Loạt bắn tầm gần: một ngựa ngã, một kỵ sĩ rơi. Số còn lại không chịu lao vào lưỡi lê: ghìm ngựa (ngựa chồm), dừng cách hàng vài mét, quay đầu chạy về; hàng quỳ bắn theo.',
    make: sceneChargeSquare, dur: 4.8,
  },
  {
    title: '8. Bộ chỉ huy: Napoléon và tham mưu',
    desc: 'Napoléon (áo khoác xám, ngựa xám trắng) cùng Soult và sĩ quan tùy tùng, Kỵ binh Cận vệ hộ tống phía sau. Một sĩ quan phi đi mang lệnh, một người khác phi về báo cáo. Ngôi sao vàng là dấu hiệu nhận diện tùy chọn (không có thật trong lịch sử).',
    make: sceneHQ, dur: 4.6,
  },
];

let speed = 0.6;
let zoom = 4;

interface Live { def: PanelDef; s: Scene; ctx: CanvasRenderingContext2D; out: HTMLCanvasElement; world: HTMLCanvasElement; hold: number }
const live: Live[] = [];

function restart(l: Live) { l.s = l.def.make(); l.hold = 0; }

function step(s: Scene, dt: number) {
  s.t += dt;
  for (const e of s.events) if (!e.done && s.t >= e.at) { e.done = true; e.fn(s); }
  for (const g of s.guns) g.recoil = Math.max(0, g.recoil - dt * 4);
  stepBalls(s, dt);
  stepRiders(s, dt);
  stepMen(s, dt);
  stepParticles(s, dt);
}

function labels(o: CanvasRenderingContext2D, s: Scene) {
  o.font = `600 ${Math.max(11, zoom * 3)}px system-ui, sans-serif`;
  o.textAlign = 'center';
  for (const r of s.riders) {
    if (!r.label) continue;
    const x = r.x * zoom, y = (GROUND + r.d - (STAR && r.star ? 31 : 25)) * zoom;
    o.lineWidth = 3; o.strokeStyle = '#000a'; o.strokeText(r.label, x, y);
    o.fillStyle = '#fff6d8'; o.fillText(r.label, x, y);
  }
}

function buildGallery(root: HTMLElement) {
  const sec = document.createElement('section');
  const ids = ['napoleon', 'ney', 'wellington', 'blucher', 'kutuzov', 'alexander', 'schwarzenberg'];
  sec.innerHTML = '<h2>9. Chân dung các tướng (sprite cùng tỉ lệ với lính)</h2><p class="desc">Phóng to 8 px/texel. Mỗi tướng là một kỵ sĩ không cầm kiếm, có cầu vai/khăn thắt lưng vàng, mũ và màu áo đặc trưng; trong trận sẽ đi kèm nhóm tham mưu và hộ tống như cảnh 8.</p>';
  const c = document.createElement('canvas');
  const Z = 7, cell = 30, hh = 34;
  c.width = ids.length * cell * Z; c.height = hh * Z + 46;
  c.style.maxWidth = `${c.width}px`;
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#5d7a3a'; x.fillRect(0, 0, c.width, c.height);
  ids.forEach((id, i) => {
    const sp = horseSprite(`gen:${id}`, 'stand', 1);
    x.drawImage(sp.c, (i * cell + (cell - sp.s.w) / 2) * Z, (hh - sp.s.h - 2) * Z, sp.s.w * Z, sp.s.h * Z);
    const g = GENERALS[id];
    x.textAlign = 'center'; x.fillStyle = '#fff6d8'; x.font = '600 15px system-ui, sans-serif';
    x.fillText(g.name, (i * cell + cell / 2) * Z, hh * Z + 16);
    x.fillStyle = '#d8d3c0'; x.font = '12px system-ui, sans-serif';
    x.fillText(g.who, (i * cell + cell / 2) * Z, hh * Z + 34);
  });
  sec.appendChild(c);
  const ul = document.createElement('ul');
  ul.className = 'desc';
  for (const id of ids) if (GENERALS[id].note) { const li = document.createElement('li'); li.textContent = `${GENERALS[id].name}: ${GENERALS[id].note}`; ul.appendChild(li); }
  sec.appendChild(ul);
  root.appendChild(sec);
}

function build() {
  const root = document.getElementById('panels')!;
  for (const def of PANELS) {
    const sec = document.createElement('section');
    sec.innerHTML = `<h2>${def.title}</h2><p class="desc">${def.desc}</p>`;
    const out = document.createElement('canvas');
    const world = document.createElement('canvas');
    world.width = W; world.height = H;
    sec.appendChild(out);
    const ctl = document.createElement('div');
    ctl.className = 'ctl';
    const btn = document.createElement('button');
    btn.textContent = 'Phát lại';
    ctl.appendChild(btn);
    sec.appendChild(ctl);
    root.appendChild(sec);
    const l: Live = { def, s: def.make(), ctx: world.getContext('2d')!, out, world, hold: 0 };
    btn.onclick = () => restart(l);
    live.push(l);
  }
  buildGallery(root);
  sizeAll();
}

function sizeAll() {
  for (const l of live) {
    l.out.width = W * zoom; l.out.height = H * zoom;
    l.out.style.maxWidth = `${W * zoom}px`;
  }
}

let last = performance.now();
function frame(now: number) {
  if (frozen) { last = now; requestAnimationFrame(frame); return; }
  const dt = Math.min(0.05, (now - last) / 1000) * speed;
  last = now;
  for (const l of live) {
    // fixed sub-steps so physics doesn't depend on frame rate
    let left = dt;
    while (left > 1e-6) { const h = Math.min(left, 1 / 120); step(l.s, h); left -= h; }
    if (l.s.t > l.def.dur) { l.hold += dt; if (l.hold > 1.2) restart(l); }
    render(l.ctx, l.s);
    const o = l.out.getContext('2d')!;
    o.imageSmoothingEnabled = false;
    o.drawImage(l.world, 0, 0, W * zoom, H * zoom);
    labels(o, l.s);
  }
  requestAnimationFrame(frame);
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
$('old').addEventListener('change', (e) => { OLD = (e.target as HTMLInputElement).checked; live.forEach(restart); });
$('speed').addEventListener('input', (e) => { speed = +(e.target as HTMLInputElement).value; $('speedv').textContent = `${speed}×`; });
$('zoom').addEventListener('change', (e) => { zoom = +(e.target as HTMLSelectElement).value; sizeAll(); });
$('star').addEventListener('change', (e) => { STAR = (e.target as HTMLInputElement).checked; });
$('all').addEventListener('click', () => live.forEach(restart));

build();
requestAnimationFrame(frame);

// screenshot helper: freeze every panel at sim time t (call with no arg to resume)
let frozen = false;
(window as unknown as { __at: (t?: number) => void }).__at = (t?: number) => {
  frozen = t !== undefined;
  if (t === undefined) return;
  for (const l of live) {
    restart(l);
    while (l.s.t < t) step(l.s, 1 / 120);
    render(l.ctx, l.s);
    const o = l.out.getContext('2d')!;
    o.imageSmoothingEnabled = false;
    o.drawImage(l.world, 0, 0, W * zoom, H * zoom);
    labels(o, l.s);
  }
};
