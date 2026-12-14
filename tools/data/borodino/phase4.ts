/**
 * Phase 4, 14:00-16:00: the Kurgan battery (the Raevsky redoubt) is stormed, and the cavalry battle behind it.
 *
 * - Eugène, back from his left after Uvarov's raid, brings Broussier's division back across the Kolocha. Raevsky's
 *   corps, wrecked in the morning, goes back into the second line; Likhachev's 24th Division holds the battery, the
 *   Ufa and Shirvan Regiments (by battalion) inside it and behind its open gorge, the 19th and 40th Jäger before it.
 *   Ostermann-Tolstoy's IV Corps comes up behind and forms squares as the French cavalry appears.
 * - About 14:30 the French guns on three sides open on the battery. Auguste de Caulaincourt, who has taken over the
 *   II Cavalry Corps from the dead Montbrun, leads Watier's cuirassiers round the south of the battery; the 5e
 *   Cuirassiers wheel and ride in through the gorge, where Caulaincourt is killed. Lorge's Saxon Zastrow Cuirassiers
 *   come in from the rear beside them, while Broussier's 9e and 35e Ligne (by battalion) climb through the
 *   embrasures. The garrison fights it out; Likhachev is taken, wounded, and most of the 24th Division is lost:
 *   the remnants of the Butyrsk and Tomsk Regiments and of the jäger go back behind the Ognik.
 * - The French cuirassiers push on beyond the battery and are met by the Russian horse: the Chevalier Guard and the
 *   Life Guard Horse against the Saxons, Sievers's dragoons against Watier's 8e and 10e Cuirassiers. Both sides draw
 *   off and re-form, the French behind the battery, the Russians behind Ostermann's squares.
 * - About 15:00 Uvarov and Platov withdraw from the French left (Foord). Delzons' squares open out again.
 *
 * Narrative and times: Mikaberidze (2007), with Labaume (Eugène's staff) for the storm and Foord (1914) for the end of
 * the raid. The accounts put the fall of the battery anywhere from about 14:30 to about 16:00; the times here are
 * 'reconstructed', and which battalion or regiment met which in the melees, the order of the cavalry charges and the
 * positions of units the sources place only by sector are 'estimated'.
 */
import type { Confidence, Formation, OobNode } from '../../../src/data/schema';
import { flattenOob } from '../../../src/data/validate';
import { TrackSource } from '../../../src/sim/track';
import { ESTIMATED, type KfIn } from '../lib/builder';
import { bearing, local, type Vec } from '../lib/geo';
import { footprint } from '../lib/layout';
import type { WoodAllowance } from '../lib/woods';
import { src, type Borodino } from './common';

const E = ESTIMATED;
const RAD = Math.PI / 180;
const MIK = src('mik');
const ML = src('mikLab');
const MF = src('mikFoord');

type Arrive = KfIn & { state: NonNullable<KfIn['state']> };

/** battle-minute to clock time (the day starts at 05:30) */
const hm = (m: number): string => `${String(Math.floor((m + 330) / 60)).padStart(2, '0')}:${String((m + 330) % 60).padStart(2, '0')}`;
const plen = (pts: Vec[]): number => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);

// ---------------------------------------------------------------------------------------------- ids
const BN = (reg: string, n: number | 'art') => `fr-${reg}-${n}`;
const UFA1 = 'ru-ufa-1';
const UFA3 = 'ru-ufa-3';
const SHI1 = 'ru-shirvan-1';
const SHI3 = 'ru-shirvan-3';
const JAG = 'ru-vi-24div-3bde';
const BUT = 'ru-vi-24div-2bde';
const C5 = 'fr-iicav-2cuir-1bde';
const C8 = 'fr-iicav-2cuir-2bde';
const C10 = 'fr-iicav-2cuir-3bde';
const GDC = 'fr-saxon-gdc';
const ZAS = 'fr-saxon-zastrow';
const CHEV = 'ru-v-1cuir-1bde';
const SIV1 = 'ru-4cav-1bde';
const SIV2 = 'ru-4cav-2bde';
const SQA = 'ru-iv-11div-1bde';
const SQB = 'ru-iv-23div-1bde';

// ---------------------------------------------------------------------------------------------- helpers
interface Ctx {
  w: Borodino;
  go: (id: string, t: string, pos: Vec | null, facing: number | null, k?: KfIn) => void;
  mv: (id: string, t0: string, t1: string, path: Vec[], facing: number, arrive: Arrive, move?: KfIn) => void;
}

function ctx(w: Borodino): Ctx {
  const { b } = w;
  const go: Ctx['go'] = (id, t, pos, facing, k = {}) => b.kf(id, t, { ...(pos ? { pos } : {}), ...(facing !== null ? { facing } : {}), ...k });
  const mv: Ctx['mv'] = (id, t0, t1, path, facing, arrive, move = {}) => b.march(id, t0, t1, path, { facing, ...arrive }, move);
  return { w, go, mv };
}

/** a move along `path` at `speed` m/min, leaving at `t0`; returns the arrival time */
function go2(c: Ctx, id: string, t0: string, path: Vec[], speed: number, facing: number, arrive: Arrive, move: KfIn = {}): string {
  const { b } = c.w;
  const m0 = b.minutes(t0);
  const m1 = m0 + Math.ceil(plen([b.last(id, t0)!.pos as Vec, ...path]) / speed) + 2;
  c.mv(id, t0, hm(m1), path, facing, arrive, move);
  return hm(m1);
}

/** both sides of a melee at `t`, each naming the other (positions default to the units' last keyframes) */
function clash(c: Ctx, t: string, a: string, pa: Vec | null, o: string, po: Vec | null, k: { src: string[]; confidence?: Confidence; men?: [number?, number?]; note?: [string?, string?] }): void {
  const { b } = c.w;
  const A = pa ?? (b.last(a, t)!.pos as Vec);
  const O = po ?? (b.last(o, t)!.pos as Vec);
  b.kf(a, t, { pos: A, facing: bearing(A, O), meleeWith: [o], src: k.src, confidence: k.confidence, men: k.men?.[0], note: k.note?.[0] });
  b.kf(o, t, { pos: O, facing: bearing(O, A), meleeWith: [a], src: k.src, confidence: k.confidence, men: k.men?.[1], note: k.note?.[1] });
}

function leavesOf(n: OobNode): OobNode[] {
  return n.children?.length ? n.children.flatMap(leavesOf) : [n];
}

// ---------------------------------------------------------------------------------------------- split units
/**
 * Units broken down to battalions for the storm of the battery (oob.ts): the Ufa and Shirvan battalions of the 24th
 * Division's 1st Brigade, and Broussier's 9e and 35e Ligne. Earlier phases moved each as one leaf. Up to 14:00 each
 * new leaf is given its own track copying where the old leaf stood (the OOB with these nodes collapsed back to
 * leaves): its battalions close up one behind the other in one file per regiment, so the earlier phases play as
 * before. A melee of the old leaf (the Ufa brigade against the 30e at 10:12) is shown as 'engaged' on the battalions:
 * the French side names the brigade, whose leaves the overlap check exempts.
 */
const SPLITS = ['ru-vi-24div-1bde', 'fr-iv-14div-2bde'];
const FILE_GAP = 6;
/**
 * Lateral shift (metres to the unit's right) of the shadow files. Broussier's two files are wider than the old
 * one-leaf column: while it stands north of the Kolocha (11:58-14:00) they keep clear of Delzons' divisional battery
 * on their left, on the march of the Croatian square on their right. The Ufa brigade's files keep the old column's
 * right edge on the march (Yermolov's counter-attack passes close by the 24th Division's 2nd Brigade).
 */
const shift = (sid: string, state: string, m: number): number => {
  if (sid === 'fr-iv-14div-2bde') return state === 'marching' ? -30 : m >= NORTH_OF_KOLOCHA ? 22 : 0;
  return state === 'marching' ? -26 : 0;
};
/** before noon Broussier's 2nd Brigade files stand 16 m further back, clear of the 1st Brigade marching past their head */
const BACK_BEFORE_NOON = 16;
/** battle-minute (12:00) after which Broussier's 2nd Brigade stands north of the Kolocha */
const NORTH_OF_KOLOCHA = 390;
const RANK_GAP = 6;
/** a battalion's regiment, from its id (`ru-ufa-1` -> `ru-ufa`, `fr-9e-art` -> `fr-9e`) */
const regimentOf = (id: string): string => id.replace(/-(\d+|art)$/, '');

function shadowSplits(w: Borodino, until: string): void {
  const { b } = w;
  const collapse = (nodes: OobNode[]): OobNode[] =>
    nodes.map((n) => (SPLITS.includes(n.id) ? { ...n, children: undefined } : n.children ? { ...n, children: collapse(n.children) } : n));
  const data = b.data();
  const old = new TrackSource({ ...data, oob: collapse(b.oob) });
  const end = b.minutes(until);
  for (const sid of SPLITS) {
    if (!b.has(sid)) throw new Error(`shadow: ${sid} has no track`);
    const kfs = data.tracks[sid]!;
    const times = [...new Set([...kfs.map((k) => b.minutes(k.t)).filter((m) => m < end), end])];
    const sNode = b.node(sid);
    const files = new Map<string, OobNode[]>();
    for (const l of leavesOf(sNode)) files.set(regimentOf(l.id), [...(files.get(regimentOf(l.id)) ?? []), l]);
    let prevState = '';
    for (const m of times) {
      const s = old.at(m).get(sid)!;
      // guns are laid along the road only once the march is under way (not at the keyframe that starts it), so
      // they do not swing round while the column still stands
      const onRoad = s.state === 'marching' && prevState === 'marching';
      prevState = s.state;
      const f = s.facing / RAD;
      const ak = kfs.find((k) => b.minutes(k.t) === m);
      const state = s.state === 'melee' ? 'engaged' : s.state;
      const base = { state, morale: s.morale, confidence: s.confidence, src: [...s.sourceRefs] };
      const put = (id: string, pos: Vec, facing: number, formation: Formation, men: number) => {
        const wp = ak?.waypoints?.map((q) => [q[0] + pos[0] - s.pos[0], q[1] + pos[1] - s.pos[1]] as Vec);
        b.kfAt(id, m, { ...base, pos, facing, formation, men, ...(wp?.length ? { waypoints: wp } : {}) });
      };
      const fl = [...files.values()];
      const men = (l: OobNode) => (l.men * s.men) / sNode.men;
      const widths = fl.map((ls) => Math.max(...ls.map((l) => footprint(l, l.arm === 'artillery' ? 'battery' : s.formation, men(l)).front)));
      const totalW = widths.reduce((a, x) => a + x, 0) + FILE_GAP * (fl.length - 1);
      let r = -totalW / 2 + shift(sid, s.state, m);
      fl.forEach((ls, i) => {
        // front to back. Broussier's column: the guns, then the battalions from the last to the first (the 1st
        // battalion at the rear leads off when the column turns about at 14:00); otherwise battalions then guns
        const inf = ls.filter((l) => l.arm !== 'artillery');
        const guns = ls.filter((l) => l.arm === 'artillery');
        const items = sid === 'fr-iv-14div-2bde' ? [...guns, ...inf.reverse()] : [...inf, ...guns];
        const depth = (l: OobNode) => {
          if (l.arm !== 'artillery') return footprint(l, s.formation, men(l)).depth;
          return onRoad ? Math.max(1, l.guns ?? 1) * 20 : footprint(l, 'battery').depth;
        };
        const D = items.reduce((a, l) => a + depth(l), 0) + RANK_GAP * (items.length - 1);
        let back = -D / 2 + (sid === 'fr-iv-14div-2bde' && m < NORTH_OF_KOLOCHA ? BACK_BEFORE_NOON : 0);
        const rc = r + widths[i]! / 2;
        for (const l of items) {
          const d = depth(l);
          const pos = local(s.pos as Vec, f, rc, back + d / 2);
          if (l.arm === 'artillery') put(l.id, pos, onRoad ? (f + 90) % 360 : f, 'battery', men(l));
          else put(l.id, pos, f, s.formation, men(l));
          back += d + RANK_GAP;
        }
        r += widths[i]! + FILE_GAP;
      });
    }
  }
}

/** A brigade whose leaves all have their own tracks keeps its card at their men-weighted centre (every 10 minutes). */
function follow(w: Borodino, parent: string, from: string, to: string): void {
  const { b } = w;
  const kids = leavesOf(b.node(parent)).map((l) => l.id);
  const src0 = new TrackSource(b.data());
  for (let m = b.minutes(from) + 10; m <= b.minutes(to); m += 10) {
    const ss = kids.map((k) => src0.at(m).get(k)).filter((s): s is NonNullable<typeof s> => s !== undefined && s.men > 0);
    if (!ss.length) continue;
    const men = ss.reduce((a, s) => a + s.men, 0);
    const big = ss.reduce((a, s) => (s.men > a.men ? s : a));
    b.kfAt(parent, m, {
      pos: [ss.reduce((a, s) => a + s.pos[0] * s.men, 0) / men, ss.reduce((a, s) => a + s.pos[1] * s.men, 0) / men],
      facing: big.facing / RAD,
      formation: big.formation === 'garrison' ? 'column' : big.formation,
      state: big.state === 'melee' ? 'engaged' : big.state,
      men,
      morale: big.morale,
      confidence: E,
      src: [...new Set(ss.flatMap((s) => s.sourceRefs))].sort(),
    });
  }
}

// ---------------------------------------------------------------------------------------------- the Russian centre
/** Raevsky's corps goes back into the second line, north-east of the battery, beyond the Ognik */
const VII_BACK: [string, string, Vec[], number][] = [
  ['ru-vii-26div-3bde', '14:03', [[5300, 4320], [5700, 3980]], 60],
  ['ru-vii-26div-2bde', '14:06', [[5300, 4320], [5550, 3980]], 60],
  ['ru-vii-26div-1bde', '14:09', [[5120, 4560], [5300, 4320], [5400, 3980]], 60],
  ['ru-vii-12div-1bde', '14:05', [[5300, 4950], [5360, 4600], [5550, 4130]], 65],
  ['ru-vii-12div-2bde', '14:12', [[5200, 4960], [5390, 4580], [5700, 4130]], 65],
  ['ru-vii-12div-3bde', '14:10', [[4850, 4950], [5100, 4800], [5450, 4500], [5850, 4130]], 65],
];
/** Ostermann-Tolstoy's squares behind the battery (the 2,000-man brigade squares are about 160 m a side) */
const SQ_POS: Record<string, Vec> = { [SQA]: [5700, 4380], [SQB]: [5750, 4780] };
/** the battery's garrison: two battalions inside, two behind the open gorge */
const GARRISON: [string, Vec, Formation, number][] = [
  [UFA1, [4710, 4615], 'garrison', 270],
  [SHI1, [4755, 4572], 'garrison', 270],
  [UFA3, [4790, 4655], 'garrison', 250],
  [SHI3, [4870, 4562], 'column', 270],
];

function russianCentre(c: Ctx): void {
  const { go, mv, w } = c;
  const { b } = w;
  // ---- 14:03-14:35 Raevsky's corps is taken back into the second line; its guns go with it
  for (const [id, t0, path, sp] of VII_BACK) {
    go2(c, id, t0, path, sp, 270, { state: 'holding', formation: 'column', morale: Math.max(b.last(id, t0)!.morale, 50), src: MIK, confidence: E, note: id === 'ru-vii-26div-1bde' ? "Raevsky's corps, wrecked in the morning's fighting, is taken back into the second line" : undefined }, { formation: 'column', src: MIK });
  }
  go2(c, 'ru-vii-26div-art', '14:02', [[5650, 4450], [5850, 3800]], 75, 270, { state: 'holding', morale: 40, src: MIK, confidence: E }, { src: MIK });

  // ---- 14:04-14:12 the Ufa battalions go into the battery, the Shirvan battalions stand behind its gorge
  const tGar: Record<string, string> = { [UFA1]: '14:04', [SHI1]: '14:05', [UFA3]: '14:08', [SHI3]: '14:10' };
  for (const [id, p, formation, f] of GARRISON) {
    go2(c, id, tGar[id]!, [p], 50, f, { state: 'holding', formation, src: MIK, confidence: E, note: id === UFA1 ? "Likhachev's 24th Division holds the Kurgan battery: the Ufa Regiment and a Shirvan battalion inside, the other Shirvan battalion behind the gorge" : undefined }, { formation: 'column', src: MIK });
  }
  for (const [id] of GARRISON) go(id, '14:30', null, null, { state: 'engaged', src: MIK, confidence: E, note: id === UFA1 ? 'The French guns open on the battery from three sides' : undefined });

  // ---- 14:10-14:35 Ostermann-Tolstoy's IV Corps comes up behind the battery
  go2(c, SQB, '14:08', [SQ_POS[SQB]!], 50, 270, { state: 'holding', src: MIK, confidence: E, note: "Ostermann-Tolstoy's IV Corps stands behind the battery under the French guns" }, { src: MIK });
  go2(c, SQA, '14:14', [[6050, 4640], SQ_POS[SQA]!], 50, 270, { state: 'holding', src: MIK, confidence: E }, { src: MIK });
  // they form square as the French cavalry comes round the battery, and open out again when it has gone back
  for (const id of [SQA, SQB]) go(id, '14:56', null, 270, { formation: 'square', state: 'engaged', src: MIK, note: id === SQA ? 'IV Corps forms squares against the cuirassiers' : undefined });
  for (const id of [SQA, SQB]) go(id, '15:50', null, 270, { formation: 'column', state: 'holding', src: MIK, confidence: E });
  // ---- the Butyrsk and Tomsk Regiments stand beside the battery under the guns, are shot to pieces, and go back
  // behind the Ognik with the jäger as the battery falls (before the French cuirassiers push past their ground)
  go(BUT, '14:30', null, null, { state: 'engaged', src: MIK, confidence: E, note: 'The Butyrsk and Tomsk Regiments stand beside the battery under the French guns' });
  go(BUT, '14:50', null, null, { state: 'engaged', men: 1250, morale: 50, src: MIK, confidence: E });
  go(BUT, '14:57', null, null, { state: 'wavering', men: 1000, morale: 35, src: MIK, confidence: E });
  go2(c, BUT, '14:58', [[5250, 4330], [5420, 4270]], 60, 270, { state: 'rallying', men: 650, morale: 30, src: MIK, confidence: E, note: 'What is left of the Butyrsk and Tomsk Regiments goes back behind the Ognik' }, { state: 'wavering', src: MIK });
  go(BUT, '15:45', null, 270, { state: 'holding', morale: 45, src: MIK, confidence: E });
  go('ru-4cav-art', '14:40', null, null, { state: 'engaged', src: MIK, confidence: E });

  // ---- the 19th and 40th Jäger fall back from before the battery to its north side
  go2(c, JAG, '14:34', [[4790, 4470]], 50, 250, { state: 'engaged', formation: 'column', src: MIK, confidence: E }, { formation: 'column', state: 'engaged', src: MIK });
  // as the assault comes on they go back past it towards the Ognik
  go(JAG, '14:43', null, null, { state: 'wavering', men: 900, morale: 35, src: MIK, confidence: E, note: 'The jäger, shot to pieces before the battery, fall back behind it' });
  go2(c, JAG, '14:44', [[4990, 4510], [5200, 4505], [5300, 4300], [5250, 4180]], 90, 270, { state: 'rallying', morale: 35, src: MIK, confidence: E }, { state: 'wavering', src: MIK });
}

// ---------------------------------------------------------------------------------------------- Eugène's infantry
/** Broussier's way back from the Voina: over the eastern bridge, then north of the 30e and down behind it */
const BRO_WAY: Vec[] = [[3880, 3700], [3900, 3900], [3950, 4060], [4020, 4120], [4040, 4345], [4060, 4440], [4200, 4320], [4380, 4320]];
/**
 * Start lines facing the battery: each regiment in a column of battalions, the 9e on the left (y 4570), the 35e on
 * the right (y 4680). Listed in the order the battalions file off, each regiment's 1st battalion first.
 */
const BRO_START: [string, Vec][] = [
  [BN('9e', 1), [4545, 4570]], [BN('35e', 1), [4545, 4680]], [BN('9e', 2), [4515, 4570]], [BN('35e', 2), [4515, 4680]],
  [BN('9e', 3), [4485, 4570]], [BN('35e', 3), [4485, 4680]], [BN('9e', 4), [4455, 4570]], [BN('35e', 4), [4455, 4680]],
];
const BRO_ART: [string, Vec][] = [[BN('9e', 'art'), [4360, 4250]], [BN('35e', 'art'), [4360, 4195]]];

function eugene(c: Ctx): void {
  const { go, w } = c;
  const { b } = w;
  // ---- 14:00-14:40 Broussier's 2nd Brigade files back over the Kolocha to its start line west of the battery;
  // each regiment's column follows its leading battalion through the places the battalions ahead stood
  const starts = new Map([...BRO_START.map(([id]) => id), ...BRO_ART.map(([id]) => id)].map((id) => [id, b.last(id, '14:00')!.pos as Vec]));
  const ahead = (id: string): Vec[] => {
    const reg = regimentOf(id);
    const n = id.endsWith('-art') ? 5 : Number(id.slice(reg.length + 1));
    return Array.from({ length: n - 1 }, (_, k) => starts.get(`${reg}-${n - 1 - k}`)!);
  };
  let m = b.minutes('14:00');
  BRO_START.forEach(([id, p], i) => {
    const path: Vec[] = [...ahead(id), ...BRO_WAY, [4380, p[1]], p];
    go2(c, id, hm(m), path, 80, 90, { state: 'holding', formation: 'column', src: ML, confidence: i ? E : 'reconstructed', note: i ? undefined : "Eugène brings Broussier's division back across the Kolocha for the assault on the battery" }, { formation: 'column', src: ML });
    m += 2;
  });
  for (const [id, p] of BRO_ART) {
    go2(c, id, hm(m), [...ahead(id), ...BRO_WAY.slice(0, -1), p], 80, 100, { state: 'engaged', src: ML, confidence: E }, { src: ML });
    m += 2;
  }
  // the 1st Brigade (18e Léger, 53e, the Spaniards) follows and stands in reserve by the bridge
  go2(c, 'fr-iv-14div-1bde', hm(m + 2), [...BRO_WAY.slice(0, 4), [3900, 4250]], 75, 90, { state: 'holding', src: ML, confidence: E }, { src: ML });
  for (const id of ['fr-i-1div-art', 'fr-iv-art', 'fr-iv-13div-art', 'fr-i-3div-art']) go(id, '14:30', null, null, { state: 'engaged', src: ML, confidence: E });

  // ---- 14:44-14:58 the storm: the 9e at the west face, the 35e at the south-west; both climb through the embrasures
  for (const [id] of BRO_START) go(id, '14:42', null, null, { state: 'engaged', src: ML, confidence: E });
  go2(c, BN('9e', 1), '14:44', [[4590, 4570], [4612, 4606]], 60, 90, { state: 'engaged', src: ML, confidence: E });
  go2(c, BN('35e', 1), '14:45', [[4700, 4722]], 60, 60, { state: 'engaged', src: ML, confidence: E });
  // the battalions behind close up, each straight forward
  const closeUp: [string, string, number][] = [
    [BN('9e', 2), '14:46', 4570], [BN('35e', 2), '14:47', 4600], [BN('9e', 3), '14:47', 4540], [BN('35e', 3), '14:48', 4570],
    [BN('9e', 4), '14:48', 4510], [BN('35e', 4), '14:49', 4540],
  ];
  for (const [id, t0, x] of closeUp) go2(c, id, t0, [[x, b.last(id, t0)!.pos[1]]], 50, 90, { state: 'engaged', src: ML, confidence: E });
  clash(c, '14:50', BN('9e', 1), null, UFA1, null, { src: ML, note: ["Broussier's 9e Ligne climbs into the battery through the embrasures", 'The Ufa Regiment fights it out with the bayonet among the guns'] });
  clash(c, '14:52', BN('35e', 1), null, UFA3, null, { src: ML, confidence: E });
  clash(c, '14:58', BN('9e', 1), null, UFA1, null, { src: ML, confidence: E, men: [380, 90] });
  clash(c, '14:58', BN('35e', 1), null, UFA3, null, { src: ML, confidence: E, men: [400, 80] });
  // ---- 14:59-15:12 the survivors of the Ufa Regiment are taken; the battalions occupy the battery
  go(UFA1, '14:59', null, null, { state: 'surrendered', men: 90, morale: 0, src: ML, note: 'The battery is taken. Likhachev, wounded, is made prisoner; most of the 24th Division is lost with the battery' });
  go(UFA3, '14:59', null, null, { state: 'surrendered', men: 80, morale: 0, src: ML, confidence: E });
  for (const id of [UFA1, UFA3]) go(id, '15:10', null, null, { men: 0, src: ML, confidence: E, note: id === UFA1 ? 'The prisoners are led away to the rear' : undefined });
  go(BN('9e', 1), '14:59', null, null, { state: 'engaged', src: ML, confidence: E });
  go(BN('35e', 1), '14:59', null, null, { state: 'engaged', src: ML, confidence: E });
  go2(c, BN('9e', 1), '15:11', [[4720, 4612]], 40, 90, { state: 'holding', formation: 'garrison', src: ML, confidence: E, note: 'The 9e holds the battery' }, { src: ML });
  go2(c, BN('35e', 1), '15:11', [[4785, 4652]], 40, 90, { state: 'holding', formation: 'garrison', src: ML, confidence: E }, { src: ML });
  go2(c, BN('9e', 2), '15:14', [[4650, 4570], [4770, 4500]], 50, 90, { state: 'engaged', src: ML, confidence: E }, { src: ML });

  // ---- Gérard's division comes up on the right once the cavalry has gone by; Morand's division stands behind
  go2(c, 'fr-i-3div-3bde', '14:52', [[4560, 4880]], 55, 45, { state: 'engaged', src: ML, confidence: E, note: "Gérard's division comes up on the right of the battery" }, { src: ML });
  go2(c, 'fr-i-3div-2bde', '14:55', [[4430, 4985]], 55, 45, { state: 'holding', src: ML, confidence: E }, { src: ML });
  for (const id of ['fr-i-3div-3bde', 'fr-i-3div-2bde']) go(id, '15:40', null, null, { state: 'holding', src: ML, confidence: E });
}

// ---------------------------------------------------------------------------------------------- the cavalry
/** Watier's way round the south of the battery: between Gérard's brigades and the Semyonovka, then north-east */
const CAV_WAY: Vec[] = [[3950, 5120], [4200, 5165], [4500, 5135], [4700, 4920], [4950, 4840]];
/** where the cuirassiers wait behind the battery (north to south), push to, and come back to */
const WAIT: Record<string, Vec> = { [GDC]: [5040, 4660], [C8]: [5050, 4770], [C10]: [5040, 4880] };
const PUSH: Record<string, Vec> = { [ZAS]: [5230, 4500], [GDC]: [5230, 4650], [C8]: [5200, 4780], [C10]: [5200, 4910] };
const BACK: Record<string, Vec> = { [ZAS]: [4930, 4510], [GDC]: [4950, 4640], [C8]: [5000, 4760], [C10]: [5000, 4880] };
/** where the Russian horse meets them */
const HIT: Record<string, Vec> = { [CHEV]: [5330, 4575], [SIV1]: [5300, 4860], [SIV2]: [5290, 4985] };

function cavalry(c: Ctx): void {
  const { go, mv, w } = c;
  const { b } = w;
  // ---- 14:34-14:44 Caulaincourt leads Watier's cuirassiers round the south of the battery
  go2(c, C8, '14:32', [[3900, 4990], ...CAV_WAY, WAIT[C8]!], 220, 30, { state: 'holding', src: ML, confidence: E, note: "Caulaincourt leads Watier's cuirassiers round the south of the battery" }, { src: ML });
  go2(c, C5, '14:34', [[3900, 4990], ...CAV_WAY, [4890, 4690]], 220, 330, { state: 'engaged', src: ML, confidence: E }, { src: ML });
  go2(c, C10, '14:33', [[2950, 5300], [3100, 5470], [3600, 5470], [3870, 5300], ...CAV_WAY, WAIT[C10]!], 220, 30, { state: 'holding', src: ML, confidence: E }, { src: ML });
  // ---- 14:45 the 5e Cuirassiers wheel and ride in through the gorge: Caulaincourt is killed
  go(SHI1, '14:43', null, 110, { state: 'engaged', src: ML, confidence: E });
  clash(c, '14:45', C5, [4850, 4605], SHI1, null, { src: ML, note: ['The 5e Cuirassiers ride into the battery through its gorge. Caulaincourt, at their head, is shot dead', 'The Shirvan battalion in the battery is ridden into from behind'] });
  clash(c, '14:53', C5, null, SHI1, null, { src: ML, confidence: E, men: [260, 60] });
  go(SHI1, '14:54', null, null, { state: 'surrendered', morale: 0, src: ML, confidence: E });
  go(SHI1, '15:06', null, null, { men: 0, src: ML, confidence: E });
  go(C5, '14:54', [4862, 4640], null, { state: 'wavering', src: ML, confidence: E });
  go2(c, C5, '14:54', [[4890, 4690], [4900, 4830]], 80, 90, { state: 'rallying', morale: 45, src: ML, confidence: E, note: 'The 5e, its general dead, rallies behind the battery' }, { state: 'wavering', src: ML });
  go(C5, '15:20', null, null, { state: 'holding', morale: 60, src: ML, confidence: E });

  // ---- 14:36-14:50 Lorge's Saxons come up from Semyonovskoye; the Zastrow Cuirassiers ride in from the rear
  go(ZAS, '14:20', null, null, { state: 'holding', morale: 60, src: MIK, confidence: E });
  go(GDC, '14:20', null, null, { state: 'holding', morale: 60, src: MIK, confidence: E });
  const sax: Vec[] = [[4820, 5600], [4800, 5300], [4690, 5050], [4700, 4920], [4950, 4840]];
  go2(c, ZAS, '14:41', [...sax, [5000, 4700], [4990, 4600], [4955, 4522]], 180, 300, { state: 'engaged', src: MIK, confidence: E }, { src: MIK });
  go2(c, GDC, '14:44', [[4810, 5800], ...sax.slice(0, -1), [4930, 4770], [4990, 4700], WAIT[GDC]!], 180, 30, { state: 'holding', src: MIK, confidence: E }, { src: MIK });
  go(SHI3, '14:46', null, 60, { state: 'engaged', src: MIK, confidence: E });
  const zt = b.minutes(b.last(ZAS)!.t);
  clash(c, hm(zt + 1), ZAS, null, SHI3, null, { src: MIK, note: ['The Saxon Zastrow Cuirassiers come in on the rear of the battery', 'The Shirvan battalion behind the gorge is caught between the cuirassiers'] });
  clash(c, hm(zt + 8), ZAS, null, SHI3, null, { src: MIK, confidence: E, men: [210, 110] });
  go(SHI3, hm(zt + 9), null, null, { state: 'routed', morale: 10, src: MIK, confidence: E });
  go(SHI3, hm(zt + 13), local([4870, 4562], 60, 0, -50), 60, { state: 'routed', men: 50, src: MIK, confidence: E });
  go(SHI3, hm(zt + 19), null, null, { men: 0, src: MIK, confidence: E });
  go(ZAS, hm(zt + 9), null, 95, { state: 'holding', src: MIK, confidence: E });

  // ---- 15:06-15:12 the cuirassiers push on beyond the battery towards the Russian guns and squares
  for (const id of [ZAS, GDC, C8, C10]) {
    go2(c, id, '15:06', [PUSH[id]!], 150, 95, { state: 'engaged', src: MIK, confidence: E, note: id === GDC ? 'The French cuirassiers push on beyond the battery' : undefined }, { src: MIK });
  }
  for (const id of [ZAS, GDC, C8, C10]) go(id, '15:14', null, null, { state: 'holding', src: MIK, confidence: E });
  // ---- 15:05-15:24 the Russian horse comes up and counter-charges
  mv(CHEV, '14:40', '15:05', [[7300, 4560], [6600, 4680], [6150, 4700]], 270, { state: 'holding', src: MIK, confidence: E, note: 'The Chevalier Guard and the Life Guard Horse come up from the reserve' }, { src: MIK });
  const chevWay: Vec[] = [[5900, 4570], [5600, 4560], [5420, 4570]];
  // (at the charge: no wave of squadrons surging ahead, the lines meet at 15:26)
  mv(CHEV, '15:20', '15:25', chevWay.concat([HIT[CHEV]!]), 255, { state: 'holding', src: MIK, confidence: E }, { state: 'marching', src: MIK });
  mv(SIV1, '15:21', '15:25', [[5500, 4890], HIT[SIV1]!], 260, { state: 'holding', src: MIK, confidence: E }, { state: 'marching', src: MIK });
  mv(SIV2, '15:21', '15:26', [[5450, 5020], HIT[SIV2]!], 280, { state: 'holding', src: MIK, confidence: E }, { state: 'marching', src: MIK });
  const mel = (t: string, conf: Confidence, men?: [number, number, number], note?: [string, string]) => {
    b.kf(CHEV, t, { pos: HIT[CHEV], facing: 265, meleeWith: [GDC, ZAS], src: MIK, confidence: conf, men: men?.[0], note: note?.[0] });
    b.kf(GDC, t, { pos: PUSH[GDC], facing: bearing(PUSH[GDC]!, HIT[CHEV]!), meleeWith: [CHEV], src: MIK, confidence: conf, men: men?.[1], note: note?.[1] });
    b.kf(ZAS, t, { pos: PUSH[ZAS], facing: bearing(PUSH[ZAS]!, HIT[CHEV]!), meleeWith: [CHEV], src: MIK, confidence: conf, men: men?.[2] });
  };
  mel('15:26', 'reconstructed', undefined, ['The Chevalier Guard and the Life Guard Horse charge the Saxon cuirassiers', 'The Saxon Garde du Corps meets the Russian Guard cuirassiers']);
  mel('15:33', E, [880, 190, 170]);
  clash(c, '15:26', SIV1, HIT[SIV1]!, C8, PUSH[C8]!, { src: MIK, confidence: E, note: ["Sievers's dragoons charge Watier's cuirassiers", undefined] });
  clash(c, '15:32', SIV1, null, C8, null, { src: MIK, confidence: E, men: [880, 310] });
  clash(c, '15:27', SIV2, HIT[SIV2]!, C10, PUSH[C10]!, { src: MIK, confidence: E });
  clash(c, '15:33', SIV2, null, C10, null, { src: MIK, confidence: E, men: [900, 360] });
  // ---- 15:34-15:45 both sides draw off: the French behind the battery, the Russians behind the squares
  for (const id of [ZAS, GDC, C8, C10]) {
    const t0 = id === C8 ? '15:33' : '15:34';
    go(id, t0, null, null, { state: 'wavering', src: MIK, confidence: E });
    go2(c, id, hm(b.minutes(t0) + 1), [BACK[id]!], 90, 90, { state: 'rallying', morale: 40, src: MIK, confidence: E, note: id === GDC ? 'The French cavalry goes back behind the battery and re-forms' : undefined }, { state: 'wavering', src: MIK });
  }
  for (const id of [ZAS, GDC, C8, C10]) go(id, '15:55', null, 90, { state: 'holding', morale: 55, src: MIK, confidence: E });
  go(CHEV, '15:34', null, null, { state: 'engaged', src: MIK, confidence: E });
  mv(CHEV, '15:35', '15:42', [...[...chevWay].reverse(), [6150, 4700]], 270, { state: 'rallying', morale: 60, src: MIK, confidence: E }, { src: MIK });
  go(SIV1, '15:33', null, null, { state: 'engaged', src: MIK, confidence: E });
  mv(SIV1, '15:34', '15:40', [[5500, 4890], [5600, 4850]], 270, { state: 'rallying', morale: 60, src: MIK, confidence: E, note: 'The Russian horse rallies behind its squares' }, { src: MIK });
  go(SIV2, '15:34', null, null, { state: 'engaged', src: MIK, confidence: E });
  mv(SIV2, '15:35', '15:41', [[5450, 5020], [5600, 5050]], 270, { state: 'rallying', morale: 60, src: MIK, confidence: E }, { src: MIK });
  for (const id of [CHEV, SIV1, SIV2]) go(id, '15:55', null, 270, { state: 'holding', src: MIK, confidence: E });
}

// ---------------------------------------------------------------------------------------------- the French left
const UV = (n: 1 | 2 | 3 | 'art') => (n === 'art' ? 'ru-1cav-art' : `ru-1cav-${n}bde`);

function left(c: Ctx): void {
  const { go, w } = c;
  const { b } = w;
  // ---- about 15:00 Uvarov goes back over the Kolocha the way he came
  const uvBack: Vec[] = [[5400, 2400], [5800, 2350], [6100, 2300], [6650, 2000], [7030, 1830], [7400, 1760]];
  const uv: [1 | 2 | 3 | 'art', string, Vec][] = [['art', '15:00', [7950, 1650]], [2, '15:03', [7700, 1650]], [3, '15:06', [7700, 1880]], [1, '15:09', [7700, 1450]]];
  for (const [n, t0, p] of uv) {
    go2(c, UV(n), t0, [...uvBack, p], 110, 270, { state: 'holding', src: MF, note: n === 'art' ? 'Uvarov withdraws his cavalry back across the Kolocha' : undefined }, { src: MF });
  }
  // ---- Platov's Cossacks go back over the Voina
  const plBack: Vec[] = [[2420, 1880], [2700, 1700], [3600, 1450], [5000, 1250], [6400, 1150], [6900, 1050]];
  const pl: [string, string, Vec][] = [
    ['ru-platov-5bde', '15:00', [7800, 900]], ['ru-platov-3bde', '15:03', [7550, 900]], ['ru-platov-2bde', '15:06', [7950, 650]],
    ['ru-platov-1bde', '15:09', [7700, 650]], ['ru-platov-sep', '15:12', [7450, 650]],
  ];
  for (const [id, t0, p] of pl) go2(c, id, t0, [...plBack, p], 130, 270, { state: 'holding', src: MF, confidence: E, note: id === 'ru-platov-sep' ? "Platov's Cossacks go back over the Voina" : undefined }, { src: MF });
  // ---- Delzons' squares open out once the Russian horse has gone
  for (const id of ['fr-8leger', 'fr-84e-1', 'fr-84e-2', 'fr-84e-3', 'fr-84e-4', 'fr-iv-13div-1bde-cro']) {
    go(id, '15:25', null, null, { formation: 'column', state: 'holding', src: MF, confidence: E, note: id === 'fr-84e-1' ? "Delzons' squares open out again" : undefined });
  }
  for (const id of ['fr-84e-art', 'fr-iv-13div-art', 'fr-iv-itg-cav', 'fr-iiicav-6hv-1bde', 'fr-iiicav-6hv-2bde']) go(id, '15:25', null, null, { state: 'holding', src: MF, confidence: E });
  void b;
}

// ---------------------------------------------------------------------------------------------- events
function events(c: Ctx): void {
  const { b } = c.w;
  b.event('14:00', "Eugène, back from his threatened left, brings Broussier's division over the Kolocha again. Napoleon orders a general assault on the Kurgan battery by Eugène's three infantry divisions, with the cavalry of the II and IV Corps on their right.", [BN('9e', 1), BN('35e', 1), 'fr-i-3div-3bde', C5], 'reconstructed', ML);
  b.event('14:05', "Raevsky's corps, wrecked in the morning, goes back into the second line. Likhachev's 24th Division holds the battery; Ostermann-Tolstoy's IV Corps comes up behind it.", ['ru-vii-26div-1bde', UFA1, SHI1, SQA], 'estimated', MIK);
  b.event('14:30', 'The French guns open on the battery from three sides; the 24th Division stands in the open under the fire.', [UFA1, UFA3, 'fr-iv-art'], 'reconstructed', MIK);
  b.event('14:34', "Auguste de Caulaincourt, who has taken over the II Cavalry Corps after Montbrun's death, leads Watier's cuirassiers round the south of the battery.", [C5, C8, C10], 'reconstructed', ML);
  b.event('14:45', 'Caulaincourt wheels the 5e Cuirassiers into the battery through its open gorge and is killed at their head. The Saxon Zastrow Cuirassiers break in from the rear beside them.', [C5, ZAS, SHI3, SHI1], 'reconstructed', ML);
  b.event('14:50', "Broussier's 9e and 35e Ligne climb into the battery through the embrasures. The Ufa and Shirvan Regiments fight it out among the guns.", [BN('9e', 1), BN('35e', 1), UFA1, UFA3], 'reconstructed', ML);
  b.event('15:00', 'The Kurgan battery is taken. Likhachev, wounded, is made prisoner; most of his 24th Division is lost with it, and its remnants go back behind the Ognik. Ostermann-Tolstoy forms squares there.', [UFA1, BN('9e', 1), BUT, SQA, SQB], 'documented', ML);
  b.event('15:00', 'About three o\'clock Uvarov withdraws his cavalry across the Kolocha; Platov\'s Cossacks go back over the Voina.', [UV(1), UV(2), UV(3), 'ru-platov-sep'], 'documented', MF);
  b.event('15:06', 'The French cuirassiers push on beyond the battery towards the Russian guns and squares.', [ZAS, GDC, C8, C10], 'estimated', MIK);
  b.event('15:26', "The Chevalier Guard and the Life Guard Horse charge the Saxon cuirassiers; Sievers's dragoons fall on Watier's cuirassiers. After a confused fight both sides draw off, the French behind the battery, the Russians behind their squares.", [CHEV, GDC, ZAS, SIV1, C8], 'reconstructed', MIK);
}

export function phase4(w: Borodino): void {
  shadowSplits(w, '14:00');
  const c = ctx(w);
  russianCentre(c);
  eugene(c);
  cavalry(c);
  left(c);
  events(c);
  for (const id of SPLITS) follow(w, id, '14:00', '16:00');
  w.b.holdAll('16:00');
}

/** Regiments split for this phase: derived from their battalions (children first). */
export const PHASE4_ROLLUPS = ['fr-9e', 'fr-35e'];

export function phase4Woods(): WoodAllowance[] {
  return [];
}
