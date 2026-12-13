/**
 * Phase 3, 11:00-14:00: Semyonovskoye falls; Uvarov's and Platov's raid on the French left; the Russian line
 * re-forms east of Semyonovskoye, beyond the Semyonovka.
 *
 * - Friant's division, with what is left of Ney's and Davout's troops on its flanks, storms Semyonovskoye about
 *   11:30 (the 33e and 48e, drawn by battalion) and throws the 2nd Grenadier Division back across the plateau; Friant
 *   is wounded. The Russian guns north of the village are pulled back up the plateau. Konovnitsyn re-forms the 2nd
 *   Army some 500 m east of the village, with the Izmailovsky and Lithuanian Guard (by battalion) in squares.
 *   Latour-Maubourg's cuirassiers (the Saxon and Polish regiments by regiment) cross the ravine below the village and
 *   charge the squares three times, pulling up short each time under their fire; Borozdin II's cuirassiers take the
 *   Saxons in flank at the third charge and drive them back across the ravine.
 * - Uvarov's I Cavalry Corps crosses the Kolocha after 11:00 and approaches the Voina north of Borodino about 11:30;
 *   Delzons' 84e (by battalion), 8e Léger and the Croatians form squares, and the Life Guard Cossacks charge them
 *   without orders and lose heavily. Platov's Cossacks ford the Voina higher up and ride among the Italian infantry.
 *   Eugène brings Broussier's division back across the Kolocha; the attack on the Kurgan battery waits. Uvarov halts
 *   and sends for orders (he withdraws about 15:00, phase 4).
 * - At Utitsa Poniatowski takes the kurgan; Tuchkov retakes it with the Pavlovsk Grenadiers while Olsufiev's jäger
 *   (17th Division, come up from the right in phase 2) break out of the wood on the Poles' flank and rear; Tuchkov is
 *   mortally wounded and Baggovut takes command of the left (Foord). The Guard's 1st Brigade moves up behind
 *   Semyonovskoye and Ostermann-Tolstoy's IV Corps starts for the centre.
 *
 * Narrative and times: Mikaberidze (2007) and Foord (1914), who gives the times of Uvarov's crossing (after 11) and
 * of his approach to the Voina (about 11.30). The French charge sequence and which unit met which are 'estimated'.
 */
import type { Confidence, Formation, OobNode } from '../../../src/data/schema';
import { flattenOob } from '../../../src/data/validate';
import { TrackSource } from '../../../src/sim/track';
import { ESTIMATED, type KfIn } from '../lib/builder';
import { bearing, local, type Vec } from '../lib/geo';
import { footprint } from '../lib/layout';
import type { WoodAllowance } from '../lib/woods';
import { src, type Borodino } from './common';
import { D17J } from './phase2';

const E = ESTIMATED;
const RAD = Math.PI / 180;

// ---------------------------------------------------------------------------------------------- ids
const BN = (reg: string, n: number | 'art') => `fr-${reg}-${n}`;
const IZM = (n: number) => `ru-lg-izmailovsky-${n}`;
const LIT = (n: number) => `ru-lg-lithuanian-${n}`;

interface Ctx {
  w: Borodino;
  go: (id: string, t: string, pos: Vec | null, facing: number | null, k?: KfIn) => void;
  mv: (id: string, t0: string, t1: string, path: Vec[], facing: number, arrive: KfIn & { state: KfIn['state'] & string }, move?: KfIn) => void;
  clash: (t: string, a: string, pa: Vec | null, c: string, pc: Vec | null, o: ClashOpts) => void;
}
interface ClashOpts {
  src: string[];
  confidence?: Confidence;
  men?: [number | undefined, number | undefined];
  morale?: [number | undefined, number | undefined];
  note?: [string | undefined, string | undefined];
}

function ctx(w: Borodino): Ctx {
  const { b } = w;
  const go: Ctx['go'] = (id, t, pos, facing, k = {}) => b.kf(id, t, { ...(pos ? { pos } : {}), ...(facing !== null ? { facing } : {}), ...k });
  const mv: Ctx['mv'] = (id, t0, t1, path, facing, arrive, move = {}) => b.march(id, t0, t1, path, { facing, ...arrive } as KfIn & { facing: number; state: NonNullable<KfIn['state']> }, move);
  const clash: Ctx['clash'] = (t, a, pa, c, pc, o) => {
    const posA = pa ?? (b.last(a, t)!.pos as Vec);
    const posC = pc ?? (b.last(c, t)!.pos as Vec);
    b.kf(a, t, { pos: posA, facing: bearing(posA, posC), meleeWith: [c], src: o.src, confidence: o.confidence, men: o.men?.[0], morale: o.morale?.[0], note: o.note?.[0] });
    b.kf(c, t, { pos: posC, facing: bearing(posC, posA), meleeWith: [a], src: o.src, confidence: o.confidence, men: o.men?.[1], morale: o.morale?.[1], note: o.note?.[1] });
  };
  return { w, go, mv, clash };
}

// ---------------------------------------------------------------------------------------------- split units
/**
 * Units broken down to battalions for this phase's flashpoints (oob.ts): Friant's 33e and 48e, Delzons' 8e Léger
 * and 84e, the Izmailovsky and Lithuanian Guard. Earlier phases moved them as one leaf. Until 11:00 each new leaf is
 * given its own track, copying where the old leaf stood (the OOB with these nodes collapsed back to leaves), its
 * battalions closed up one behind the other in a column of the old leaf's frontage (one file per regiment), so the
 * earlier phases play as before. Siblings that inherited a slot next to the old leaf keep the slot they had.
 */
const SPLITS = ['fr-i-2div-2bde', 'fr-i-2div-3bde', 'fr-iv-13div-1bde-fr', 'ru-v-gddiv-2bde'];
/** lateral shift (metres, to the unit's right) of a split column: the 8e/84e column keeps clear of the Croatians on its right */
const SHIFT: Record<string, number> = { 'fr-iv-13div-1bde-fr': -20 };
const FILE_GAP = 10;
const RANK_GAP = 6;

function leavesOf(n: OobNode): OobNode[] {
  return n.children?.length ? n.children.flatMap(leavesOf) : [n];
}

function shadowSplits(w: Borodino, until: string): void {
  const { b } = w;
  const collapse = (nodes: OobNode[]): OobNode[] =>
    nodes.map((n) => (SPLITS.includes(n.id) ? { ...n, children: undefined } : n.children ? { ...n, children: collapse(n.children) } : n));
  const oldOob = collapse(b.oob);
  const data = b.data();
  const old = new TrackSource({ ...data, oob: oldOob });
  const flat = flattenOob(b.oob);
  const end = b.minutes(until);
  for (const sid of SPLITS) {
    let anc: string | null = sid;
    while (anc && !b.has(anc)) anc = flat.get(anc)!.parentId;
    if (!anc) throw new Error(`shadow: ${sid} has no tracked ancestor`);
    const ancKfs = data.tracks[anc]!;
    const times = [...new Set([...ancKfs.map((k) => b.minutes(k.t)).filter((m) => m < end), end])];
    const sNode = b.node(sid);
    // files: one per regiment (direct parent of the leaves), in OOB order
    const files = new Map<string, OobNode[]>();
    for (const l of leavesOf(sNode)) {
      const p = flat.get(l.id)!.parentId!;
      files.set(p, [...(files.get(p) ?? []), l]);
    }
    // inherited siblings under the same tracked ancestor keep their old slot
    const sibs = leavesOf(b.node(anc)).filter((l) => !b.has(l.id) && !leavesOf(sNode).some((x) => x.id === l.id));
    for (const m of times) {
      const snaps = old.at(m);
      const s = snaps.get(sid)!;
      const f = s.facing / RAD;
      const ak = ancKfs.find((k) => b.minutes(k.t) === m);
      const ancPos = snaps.get(anc)?.pos ?? s.pos;
      const base = { state: s.state, morale: s.morale, confidence: s.confidence, src: [...s.sourceRefs] };
      const put = (id: string, pos: Vec, facing: number, formation: Formation, men: number) => {
        const wp = ak?.waypoints?.map((q) => [q[0] + pos[0] - ancPos[0], q[1] + pos[1] - ancPos[1]] as Vec);
        b.kfAt(id, m, { ...base, pos, facing, formation, men, ...(wp?.length ? { waypoints: wp } : {}) });
      };
      const fl = [...files.values()];
      const widths = fl.map((ls) => Math.max(...ls.map((l) => footprint(l, l.arm === 'artillery' ? 'battery' : s.formation).front)));
      const totalW = widths.reduce((a, x) => a + x, 0) + FILE_GAP * (fl.length - 1);
      let r = -totalW / 2 + (SHIFT[sid] ?? 0);
      fl.forEach((ls, i) => {
        const items = [...ls.filter((l) => l.arm !== 'artillery'), ...ls.filter((l) => l.arm === 'artillery')];
        const men = (l: OobNode) => (l.men * s.men) / sNode.men;
        const depth = (l: OobNode) => {
          if (l.arm !== 'artillery') return footprint(l, s.formation, men(l)).depth;
          return s.state === 'marching' ? Math.max(1, l.guns ?? 1) * 20 : footprint(l, 'battery').depth;
        };
        const D = items.reduce((a, l) => a + depth(l), 0) + RANK_GAP * (items.length - 1);
        let back = -D / 2;
        const rc = r + widths[i]! / 2;
        for (const l of items) {
          const d = depth(l);
          const pos = local(s.pos as Vec, f, rc, back + d / 2);
          if (l.arm === 'artillery') put(l.id, pos, s.state === 'marching' ? (f + 90) % 360 : f, 'battery', men(l));
          else put(l.id, pos, f, s.formation, men(l));
          back += d + RANK_GAP;
        }
        r += widths[i]! + FILE_GAP;
      });
      for (const l of sibs) {
        const ss = snaps.get(l.id);
        if (ss) b.kfAt(l.id, m, { ...base, pos: ss.pos, facing: ss.facing / RAD, formation: ss.formation, men: ss.men });
      }
    }
  }
}

/**
 * A brigade whose leaves all have their own tracks from here on keeps its card at their men-weighted centre
 * (bookkeeping only: parents are not drawn). Keyframes every 10 minutes.
 */
function follow(w: Borodino, parent: string, from: string, to: string): void {
  const { b } = w;
  const kids = leavesOf(b.node(parent)).map((l) => l.id);
  const src0 = new TrackSource(b.data());
  for (let m = b.minutes(from) + 10; m <= b.minutes(to); m += 10) {
    const ss = kids.map((k) => src0.at(m).get(k)).filter((s) => s !== undefined);
    if (!ss.length) continue;
    const men = ss.reduce((a, s) => a + s.men, 0);
    const big = ss.reduce((a, s) => (s.men > a.men ? s : a));
    const x = ss.reduce((a, s) => a + s.pos[0] * s.men, 0) / men;
    const y = ss.reduce((a, s) => a + s.pos[1] * s.men, 0) / men;
    b.kfAt(parent, m, {
      pos: [x, y], facing: big.facing / RAD, formation: big.formation, state: big.state === 'melee' ? 'engaged' : big.state,
      men, morale: big.morale, confidence: E, src: [...new Set(ss.flatMap((s) => s.sourceRefs))].sort(),
    });
  }
}


const MIK = src('mik');
const MF = src('mikFoord');

/** battle-minute to clock time (the day starts at 05:30) */
const hm = (m: number): string => `${String(Math.floor((m + 330) / 60)).padStart(2, '0')}:${String((m + 330) % 60).padStart(2, '0')}`;
const plen = (pts: Vec[]): number => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);
type Arrive = KfIn & { state: NonNullable<KfIn['state']> };

/**
 * A column filing along one track: unit i leaves `gap` minutes after unit i-1, follows the units ahead of it through
 * their starting points, then `way`, then peels off to `dest[i]`. `speed` in metres a minute. Returns the last arrival.
 */
function file(c: Ctx, ids: string[], t0: string, gap: number, way: Vec[], dest: Vec[], facing: number, speed: number, arrive: (i: number) => Arrive, move: KfIn = {}): number {
  const { b } = c.w;
  const starts = ids.map((id) => b.last(id, t0)!.pos as Vec);
  let end = 0;
  ids.forEach((id, i) => {
    const path: Vec[] = [...starts.slice(0, i).reverse(), ...way, dest[i]!];
    const m0 = b.minutes(t0) + gap * i;
    const m1 = m0 + Math.ceil(plen([starts[i]!, ...path]) / speed) + 2;
    end = Math.max(end, m1);
    c.mv(id, hm(m0), hm(m1), path, facing, arrive(i), move);
  });
  return end;
}

/** a move along `path` at `speed` m/min, leaving at `t0` */
function go2(c: Ctx, id: string, t0: string, path: Vec[], speed: number, facing: number, arrive: Arrive, move: KfIn = {}): string {
  const { b } = c.w;
  const m0 = b.minutes(t0);
  const m1 = m0 + Math.ceil(plen([b.last(id, t0)!.pos as Vec, ...path]) / speed) + 2;
  c.mv(id, t0, hm(m1), path, facing, arrive, move);
  return hm(m1);
}

/** shuffle into place keeping the same facing (a few dozen metres; no wheel) */
function slide(c: Ctx, id: string, t0: string, t1: string, to: Vec, k: KfIn): void {
  const { b } = c.w;
  const f = b.last(id, t0)!.facing;
  c.go(id, t0, null, f, { confidence: E, src: k.src });
  c.go(id, t1, to, f, k);
}

// ---------------------------------------------------------------------------------------------- Semyonovskoye
const GR = (n: 1 | 2 | 3) => `ru-viii-2grdiv-${n}bde`;
const KON1 = 'ru-iii-3div-1bde';
const KON2 = 'ru-iii-3div-2bde';
const WUR = 'fr-iii-25div-inf';
/** the lane between the two groups of great batteries, then north of the flèches towards the Semyonovka */
const LANE: Vec[] = [[3950, 6090], [4150, 6090], [4300, 5935], [4450, 5935]];
/** Friant's start lines: the 33e facing the village across the ravine, the 48e below it; three in front, two behind */
const A33: Vec = [4800, 5760];
const A48: Vec = [5060, 6000];
const line = (a: Vec, f: number): Vec[] => [local(a, f, -75, 0), a, local(a, f, 75, 0), local(a, f, -37, 60), local(a, f, 37, 60)];
/** Guard square spots east of the village: front row (x 5700) and rear row (x 5810), chequered */
const SQ: [string, Vec, string, string][] = [
  [LIT(1), [5700, 5330], '11:04', '11:10'], [IZM(1), [5700, 5480], '11:04', '11:10'], [LIT(3), [5810, 5255], '11:04', '11:10'],
  [IZM(2), [5700, 5630], '11:11', '11:20'], [IZM(3), [5810, 5555], '11:11', '11:18'], [LIT(2), [5810, 5405], '11:21', '11:25'],
];
const GDC = 'fr-saxon-gdc';
const ZAS = 'fr-saxon-zastrow';
const SAXONS = [GDC, ZAS];
const PL14 = 'fr-pl-14cuir';
const WESTPH = 'fr-ivcav-7cuir-2bde';
const BOROZDIN = 'ru-v-1cuir-2bde';
const KRETOV = 'ru-2cuir-1bde';
/** where the cuirassiers cross the Semyonovka, below the village */
const XING: Vec = [5260, 5870];
const HOME: Record<string, Vec> = { [GDC]: [5440, 5690], [ZAS]: [5380, 5820], [PL14]: [5480, 5880], [WESTPH]: [5560, 5960] };
/** where each charge pulls up short of the squares' fire (110-160 m from the nearest square's centre) */
const STOP: Record<string, Vec> = { [GDC]: [5580, 5590], [ZAS]: [5600, 5720], [PL14]: [5560, 5560], [WESTPH]: [5600, 5720] };
/** the third charge: the Garde du Corps rides at the squares again, Zastrow follows in support on its left */
const STOP3: Record<string, Vec> = { [GDC]: [5565, 5590], [ZAS]: [5455, 5640] };
/** where Borozdin's cuirassiers strike the Saxons, coming down from the north past the squares */
const MELEE_BOR: Vec = [5545, 5490];

function semyonovskoye(c: Ctx): void {
  const { go, mv, w } = c;
  const { b } = w;
  // ---- 11:02-11:12 the Württembergers step left, by the ravine, to make room for Friant
  mv(WUR, '11:02', '11:12', [[4560, 5600]], 70, { state: 'engaged', src: MIK, confidence: E, note: "The Württembergers move up on Friant's left, along the Semyonovka" }, { src: MIK });

  // ---- 11:00-11:35 Friant's 33e and 48e file through the lane between the great batteries to their start lines
  const r33 = [1, 2, 3, 4, 5].map((n) => BN('33e', n));
  const r48 = [1, 2, 3, 4, 5].map((n) => BN('48e', n));
  const L33 = line(A33, 70);
  const L48 = line(A48, 55);
  const way33: Vec[] = [[3990, 6330], [3990, 6250], [3950, 6170], ...LANE, [4650, 5880]];
  const way48: Vec[] = [[3990, 6460], [3990, 6250], [3950, 6170], ...LANE, [4700, 5925], [4930, 5925]];
  file(c, r33, '11:00', 1, way33, L33, 70, 80, (i) => ({ state: 'engaged', formation: 'column', src: MIK, confidence: i ? E : 'reconstructed', note: i ? undefined : "Friant's division comes up through the lane between the great batteries to attack Semyonovskoye" }), { src: MIK });
  // the 48e: the leading battalion takes the far (southern) end of the line, the others fill in behind it
  file(c, r48, '11:07', 1, way48, [L48[2]!, L48[1]!, L48[0]!, L48[4]!, L48[3]!], 55, 80, () => ({ state: 'engaged', formation: 'column', src: MIK, confidence: E }), { src: MIK });
  go2(c, BN('33e', 'art'), '11:16', [[3920, 6330], ...way33, [4720, 5650]], 75, 70, { state: 'engaged', src: MIK, confidence: E });
  go2(c, BN('48e', 'art'), '11:20', [[3920, 6460], ...way48.slice(0, -2), [4660, 5720]], 75, 70, { state: 'engaged', src: MIK, confidence: E });

  // ---- the defenders stand to
  for (const id of [GR(1), GR(2), GR(3), KON1, KON2]) go(id, '11:20', null, null, { state: 'engaged', src: MIK, confidence: E });

  // ---- 11:31-11:44 the storm: the 33e into the village, the 48e across the ravine below it
  const at = (id: string, t: string, p: Vec, f: number, k: KfIn = {}) => go(id, t, p, f, { state: 'engaged', src: MIK, confidence: E, ...k });
  go(BN('33e', 1), '11:30', null, null, { state: 'engaged', src: MIK, confidence: E });
  at(BN('33e', 1), '11:34', [5130, 5680], 90, { confidence: 'reconstructed', note: 'The 33e storms into the ruins of Semyonovskoye' });
  go(BN('33e', 2), '11:30', null, null, { state: 'engaged', src: MIK, confidence: E });
  at(BN('33e', 2), '11:34', [5215, 5840], 75);
  go(BN('33e', 3), '11:31', null, null, { state: 'engaged', src: MIK, confidence: E });
  at(BN('33e', 3), '11:35', [5040, 5740], 75);
  go(BN('48e', 1), '11:32', null, null, { state: 'engaged', src: MIK, confidence: E });
  at(BN('48e', 1), '11:36', [5400, 6095], 70, { note: 'The 48e crosses the ravine below the village' });
  go(BN('48e', 2), '11:32', null, null, { state: 'engaged', src: MIK, confidence: E });
  at(BN('48e', 2), '11:36', [5320, 6010], 60);
  const fight = (t: string, a: string, r: string, conf: Confidence, menA?: number, menR?: number, note?: string) => {
    const pa = b.last(a, t)!.pos as Vec;
    const pr = b.last(r, t)!.pos as Vec;
    b.kf(a, t, { pos: pa, facing: bearing(pa, pr), meleeWith: [r], src: MIK, confidence: conf, men: menA });
    b.kf(r, t, { pos: pr, facing: bearing(pr, pa), meleeWith: [a], src: MIK, confidence: conf, men: menR, note });
  };
  fight('11:35', BN('33e', 2), GR(1), 'reconstructed', undefined, undefined, 'The grenadiers meet the 33e with the bayonet on the edge of the village');
  fight('11:37', BN('48e', 2), GR(2), E);
  fight('11:37', BN('48e', 1), GR(3), E);
  fight('11:43', BN('33e', 2), GR(1), E, 330, 1500);
  fight('11:43', BN('48e', 2), GR(2), E, 340, 1150);
  fight('11:43', BN('48e', 1), GR(3), E, 350, 1500);
  for (const id of [BN('33e', 2), BN('48e', 1), BN('48e', 2)]) go(id, '11:44', null, null, { state: 'engaged', src: MIK, confidence: E });

  // ---- 11:38-11:50 the guns north of the village are pulled back up the plateau, along their own line
  const back: [string, Vec, string, string][] = [['ru-viii-art', [4950, 5150], '11:28', '11:40'], ['ru-2wa-art-2', [5250, 5250], '11:36', '11:48'], ['ru-viii-2grdiv-art', [5480, 5230], '11:40', '11:50']];
  for (const [id, p, t0, t1] of back) {
    const f = b.last(id, t0)!.facing;
    go(id, t0, null, f, { state: 'engaged', src: MIK, confidence: E });
    go(id, t1, p, f, { state: 'engaged', src: MIK, confidence: E, note: id === 'ru-viii-art' ? 'With Semyonovskoye lost, the guns north of the village are pulled back up the plateau' : undefined });
  }

  // ---- 11:45-12:02 the 2nd Army falls back to the high ground east of the village and re-forms
  const retire: [string, Vec[], string][] = [[GR(1), [[5720, 5790]], '11:45'], [GR(2), [[5770, 5900]], '11:45'], [GR(3), [[5560, 6000], [5830, 6010]], '11:50']];
  for (const [id, path, t0] of retire) mv(id, t0, id === GR(3) ? '12:05' : '12:02', path, 250, { state: 'holding', morale: 45, src: MF, note: id === GR(1) ? 'Konovnitsyn re-forms the 2nd Army on the high ground east of Semyonovskoye' : undefined }, { state: 'rallying', src: MF });
  go(KON1, '11:50', null, 250, { state: 'engaged', morale: 55, src: MIK, confidence: E });
  go(KON2, '11:50', null, 250, { state: 'engaged', morale: 55, src: MIK, confidence: E });
  // the French close up: the 33e holds the village, the 48e the ravine below it
  at(BN('33e', 2), '11:52', [5250, 5760], 80, { note: 'Semyonovskoye is in French hands; Friant is wounded' });
  go(BN('33e', 4), '11:48', null, 70, { state: 'engaged', src: MIK, confidence: E });
  at(BN('33e', 4), '11:54', [5040, 5650], 80);
  go(BN('33e', 5), '11:48', null, 70, { state: 'engaged', src: MIK, confidence: E });
  at(BN('33e', 5), '11:54', [4960, 5700], 80);
  go(BN('48e', 3), '11:44', null, 55, { state: 'engaged', src: MIK, confidence: E });
  at(BN('48e', 3), '11:50', [5150, 6000], 60);

  // ---- 11:04-11:25 the Izmailovsky and Lithuanian Guard close up to their spots and form squares at 11:50
  for (const [id, p, t0, t1] of SQ) slide(c, id, t0, t1, p, { state: 'holding', formation: 'column', src: MF, confidence: E });
  for (const [id] of SQ) go(id, '11:50', null, 250, { formation: 'square', state: 'holding', src: MF, note: id === IZM(1) ? 'The Izmailovsky and Lithuanian Guard form squares behind Semyonovskoye' : undefined });
}

// ---------------------------------------------------------------------------------------------- the cavalry fight
function cavalryFight(c: Ctx): void {
  const { go, mv, w } = c;
  const { b } = w;
  // the Saxon and Polish regiments of Lorge's brigade act on their own from here: give them their own tracks
  for (const id of [...SAXONS, PL14]) b.detach(id, '11:00');
  // the Westphalian horse battery steps aside to let the column out
  slide(c, 'fr-ivcav-7cuir-art', '11:20', '11:26', [3470, 7010], { state: 'holding', src: MF, confidence: E });
  // Latour-Maubourg's cuirassiers come up through the lane and cross the Semyonovka below the village
  const way: Vec[] = [[3550, 6500], [3750, 6100], ...LANE, [4700, 5895], [4950, 5880], XING];
  file(c, [GDC, ZAS, PL14], '11:30', 2, way, [HOME[GDC]!, HOME[ZAS]!, HOME[PL14]!], 30, 100, (i) => ({ state: 'holding', formation: 'column', src: MF, confidence: E, note: i ? undefined : "Latour-Maubourg's cuirassiers, the Saxons in front, cross the ravine below Semyonovskoye" }), { formation: 'column', src: MF });
  go2(c, WESTPH, '11:38', [...way, [5400, 5950], HOME[WESTPH]!], 100, 30, { state: 'holding', formation: 'column', src: MF, confidence: E }, { formation: 'column', src: MF });
  /** a charge that pulls up short under the squares' fire, goes about and re-forms where it started */
  const charge = (id: string, t0: string, men: number, note?: string) => {
    const m0 = b.minutes(t0);
    const stop = STOP[id]!;
    const home = HOME[id]!;
    const f = bearing(home, stop);
    b.kfAt(id, m0, { pos: home, facing: f, state: 'engaged', src: MF, confidence: E });
    b.kfAt(id, m0 + 3, { pos: stop, facing: f, state: 'engaged', src: MF, confidence: E, note });
    b.kfAt(id, m0 + 5, { pos: stop, state: 'wavering', men, src: MF, confidence: E });
    b.kfAt(id, m0 + 6, { pos: stop, facing: bearing(stop, home), state: 'wavering', src: MF, confidence: E });
    b.kfAt(id, m0 + 11, { pos: home, facing: bearing(stop, home), state: 'rallying', src: MF, confidence: E });
    b.kfAt(id, m0 + 13, { pos: home, facing: 30, state: 'holding', src: MF, confidence: E });
  };
  // first charge, 12:08: the Saxons
  charge(GDC, '12:08', 360, 'First charge on the Guard squares: the cuirassiers pull up short under the fire of the faces and go about');
  charge(ZAS, '12:09', 365);
  for (const id of [IZM(1), IZM(2)]) go(id, '12:10', null, null, { state: 'engaged', src: MF, confidence: E });
  // second charge, 12:22: the Westphalian and Polish cuirassiers
  charge(WESTPH, '12:22', 700, 'Second charge: the Westphalian and Polish cuirassiers are thrown back in their turn');
  charge(PL14, '12:23', 170);
  // third charge, 12:36: the Saxons again; Borozdin's cuirassiers, come round the north of the squares, take them in flank
  for (const id of SAXONS) {
    const m3 = b.minutes(id === GDC ? '12:35' : '12:36');
    const f = bearing(HOME[id]!, STOP3[id]!);
    b.kfAt(id, m3, { pos: HOME[id], facing: f, state: 'engaged', src: MF, confidence: E });
    b.kfAt(id, m3 + 3, { pos: STOP3[id], facing: f, state: 'engaged', src: MF, confidence: E, note: id === GDC ? 'Third charge on the squares' : undefined });
  }
  const borWay: Vec[] = [[7700, 4750], [7700, 4300], [6700, 4300], [6300, 4700], [6150, 5000], [5650, 5150]];
  mv(BOROZDIN, '11:58', '12:32', [...borWay, [5580, 5300]], 190, { state: 'holding', src: MF, confidence: E, note: "Borozdin II brings the Leib-Cuirassiers and the Astrakhan Cuirassiers up behind the Guard" }, { src: MF });
  go(BOROZDIN, '12:37', null, 190, { state: 'engaged', src: MF, confidence: E });
  const mel = (t: string, conf: Confidence, men?: [number, number, number], note?: [string, string]) => {
    b.kf(BOROZDIN, t, { pos: MELEE_BOR, facing: 175, meleeWith: SAXONS, src: MF, confidence: conf, men: men?.[0], note: note?.[0] });
    b.kf(GDC, t, { pos: STOP3[GDC], facing: bearing(STOP3[GDC]!, MELEE_BOR), meleeWith: [BOROZDIN], src: MF, confidence: conf, men: men?.[1], note: note?.[1] });
    b.kf(ZAS, t, { pos: STOP3[ZAS], facing: bearing(STOP3[ZAS]!, MELEE_BOR), meleeWith: [BOROZDIN], src: MF, confidence: conf, men: men?.[2] });
  };
  mel('12:40', 'reconstructed', undefined, ["Borozdin's cuirassiers charge the Saxons in flank as they recoil from the squares", 'The Saxon cuirassiers are caught between the squares and the Russian cuirassiers']);
  mel('12:46', E, [1380, 250, 260]);
  // the Saxons, badly cut up, go back over the ravine; the Russian cuirassiers rally behind the Guard
  const ral: [string, Vec, string][] = [[ZAS, [4900, 5790], '12:47'], [GDC, [4770, 5900], '12:48']];
  for (const [id, p, t0] of ral) {
    const from = STOP3[id]!;
    b.kf(id, t0, { pos: local(from, bearing(from, XING), 0, -40), facing: bearing(from, XING), state: 'routed', morale: 20, src: MF, confidence: E, note: id === GDC ? 'The Saxon cuirassiers, cut up, go back across the ravine' : undefined });
    go2(c, id, hm(b.minutes(t0) + 1), [XING, [4950, 5875], p], 90, 70, { state: 'rallying', morale: 30, src: MF, confidence: E }, { state: 'routed', src: MF });
  }
  b.kf(BOROZDIN, '12:47', { pos: local(MELEE_BOR, 175, 0, 40), facing: 175, state: 'engaged', src: MF, confidence: E });
  mv(BOROZDIN, '12:49', '13:00', [[5590, 5300], [5650, 5150], [5900, 5100], [6100, 5100]], 250, { state: 'holding', morale: 70, src: MF, confidence: E }, { src: MF });
  // Kretov's cuirassiers stand in support north of the squares
  go(KRETOV, '12:00', null, null, { state: 'engaged', src: MF, confidence: E });
  // the squares open out again
  for (const [id] of SQ) go(id, '13:10', null, 250, { formation: 'column', state: 'holding', src: MF, confidence: E });
}

// ---------------------------------------------------------------------------------------------- the raid
const UV = (n: 1 | 2 | 3 | 'art') => (n === 'art' ? 'ru-1cav-art' : `ru-1cav-${n}bde`);
const CRO = 'fr-iv-13div-1bde-cro';
/** Uvarov's line after crossing, facing south-west towards the Voina */
const UVPOS: Record<string, Vec> = { [UV(3)]: [4550, 2700], [UV(2)]: [4700, 2850], [UV(1)]: [4400, 2550], [UV('art')]: [4900, 2800] };
/** where the Russian horse pull up short of the squares */
const UVSTOP: Record<string, Vec> = { [UV(2)]: [4330, 3080], [UV(3)]: [4150, 2980] };
/** Delzons' squares between the Voina and the Kolocha (chequered), in the order the battalions file into them */
const HSQ: [string, Vec][] = [[BN('84e', 1), [4170, 3140]], [BN('84e', 2), [4020, 3140]], [BN('84e', 3), [4245, 3260]], [BN('84e', 4), [4095, 3260]]];
const ITG: Vec = [2600, 3730];

function raid(c: Ctx): void {
  const { go, mv, w } = c;
  const { b } = w;
  // ---- 11:00-11:40 Uvarov fords the Kolocha after 11 and comes down on the Voina north of Borodino about 11.30
  const uvWay: Vec[] = [[7400, 1720], [7030, 1720], [6650, 2000], [6100, 2300], [5800, 2350], [5400, 2400]];
  const order: [1 | 2 | 3 | 'art', string, number][] = [[3, '11:00', 110], [2, '11:03', 110], [1, '11:06', 110], ['art', '11:09', 100]];
  for (const [n, t0, sp] of order) {
    go2(c, UV(n), t0, [...uvWay, UVPOS[UV(n)]!], sp, 225, { state: n === 'art' ? 'engaged' : 'holding', src: MF, note: n === 3 ? "Uvarov's I Cavalry Corps has forded the Kolocha and comes down on the Voina north of Borodino" : undefined }, { src: MF });
  }
  // ---- 11:12-11:36 Delzons' brigade forms squares between the Voina and the Kolocha
  slide(c, 'fr-8leger', '11:12', '11:17', [3930, 3270], { state: 'holding', formation: 'column', src: MF, confidence: E });
  file(c, HSQ.map(([id]) => id), '11:15', 1, [[4060, 3530], [4060, 3440], [4060, 3330]], HSQ.map(([, p]) => p), 35, 70, () => ({ state: 'holding', formation: 'column', src: MF, confidence: E }), { src: MF });
  go2(c, BN('84e', 'art'), '11:24', [[4100, 3400]], 60, 35, { state: 'engaged', src: MF, confidence: E });
  go(CRO, '11:33', null, null, { state: 'holding', src: MF, confidence: E });
  for (const id of [...HSQ.map(([i]) => i), 'fr-8leger', CRO]) go(id, '11:36', null, 35, { formation: 'square', state: 'holding', src: MF, note: id === BN('84e', 1) ? "Delzons' 84e Ligne, the 8e Léger and the Croatians form squares as the Russian cavalry comes on" : undefined });
  go('fr-iv-13div-art', '11:36', null, null, { state: 'engaged', src: MF, confidence: E });
  // ---- 11:46 the Life Guard Cossacks charge the squares without orders and lose heavily; the Elisavetgrad Hussars try again
  const uvCharge = (id: string, t0: string, men: number, note?: string, note2?: string) => {
    const m0 = b.minutes(t0);
    const stop = UVSTOP[id]!;
    const home = UVPOS[id]!;
    const f = bearing(home, stop);
    b.kfAt(id, m0, { pos: home, facing: f, state: 'engaged', src: MF, confidence: E });
    b.kfAt(id, m0 + 4, { pos: stop, facing: f, state: 'engaged', src: MF, confidence: note ? 'reconstructed' : E, note });
    b.kfAt(id, m0 + 6, { pos: stop, state: 'wavering', men, src: MF, confidence: E, note: note2 });
    b.kfAt(id, m0 + 7, { pos: stop, facing: bearing(stop, home), state: 'wavering', src: MF, confidence: E });
    b.kfAt(id, m0 + 13, { pos: home, facing: bearing(stop, home), state: 'rallying', src: MF, confidence: E });
    b.kfAt(id, m0 + 15, { pos: home, facing: 225, state: 'holding', src: MF, confidence: E });
  };
  uvCharge(UV(2), '11:46', 820, 'The Life Guard Cossacks charge the squares without orders', 'Received by the fire of the squares, they go back with heavy loss');
  for (const [id] of HSQ.slice(0, 2)) go(id, '11:49', null, null, { state: 'engaged', src: MF, confidence: E });
  uvCharge(UV(3), '12:08', 1300);
  // ---- Uvarov will not risk his regulars against the squares without infantry; he halts and sends for orders
  go(UV(1), '12:30', null, null, { state: 'holding', src: MF, note: 'Uvarov halts and sends to Kutuzov for orders' });
  go(UV('art'), '12:30', null, null, { state: 'engaged', src: MF, confidence: E });

  // ---- 11:00-12:00 Platov fords the Kolocha and the Voina higher up and rides into the French rear
  const plWay: Vec[] = [[6900, 1050], [6400, 1150], [5000, 1250], [3600, 1450], [2700, 1700], [2420, 1880]];
  const plDep: [string, Vec, string][] = [
    ['ru-platov-sep', [2350, 2650], '11:00'], ['ru-platov-3bde', [2300, 2350], '11:03'], ['ru-platov-1bde', [2550, 2800], '11:06'],
    ['ru-platov-5bde', [2550, 2450], '11:09'], ['ru-platov-2bde', [2100, 2400], '11:12'],
  ];
  for (const [id, p, t0] of plDep) go2(c, id, t0, [...plWay, p], 120, 180, { state: 'holding', src: MF, confidence: E, note: id === 'ru-platov-sep' ? "Platov's Cossacks ford the Voina above Bezzubovo and come down into the French rear" : undefined }, { src: MF });
  // the Italian Guard forms square, its cavalry draws up beside it; the Cossacks ride at it and are held off by its fire
  mv('fr-iv-itg-cav', '11:50', '11:58', [[2820, 3640]], 330, { state: 'engaged', src: MF, confidence: E }, { src: MF });
  slide(c, 'fr-iv-itg-inf', '11:52', '11:58', ITG, { state: 'holding', formation: 'column', src: MF, confidence: E });
  go('fr-iv-itg-inf', '12:00', null, 0, { formation: 'square', state: 'engaged', src: MF, note: "The Italian Guard forms square against Platov's Cossacks" });
  const plCharge = (id: string, t0: string, stop: Vec, men: number, note?: string) => {
    const m0 = b.minutes(t0);
    const home = b.last(id, t0)!.pos as Vec;
    const f = bearing(home, stop);
    b.kfAt(id, m0, { state: 'engaged', facing: f, src: MF, confidence: E });
    b.kfAt(id, m0 + 8, { pos: stop, facing: f, state: 'engaged', src: MF, confidence: E, note });
    b.kfAt(id, m0 + 10, { pos: stop, state: 'wavering', men, src: MF, confidence: E });
    b.kfAt(id, m0 + 11, { pos: stop, facing: bearing(stop, home), state: 'wavering', src: MF, confidence: E });
    b.kfAt(id, m0 + 20, { pos: home, facing: bearing(stop, home), state: 'rallying', src: MF, confidence: E });
    b.kfAt(id, m0 + 22, { pos: home, facing: 180, state: 'holding', src: MF, confidence: E });
  };
  plCharge('ru-platov-1bde', '12:03', [2470, 3560], 1400, 'The Cossacks ride in among the Italian infantry and are driven off by the square');
  plCharge('ru-platov-sep', '12:10', [2350, 3780], 1580);
  // Grouchy's dragoons come across from the left of the line against the Cossacks
  mv('fr-iiicav-6hv-1bde', '12:10', '12:20', [[2850, 3150]], 320, { state: 'engaged', src: MF, confidence: E }, { src: MF });
  mv('fr-iiicav-6hv-2bde', '12:16', '12:30', [[2950, 3330]], 320, { state: 'engaged', src: MF, confidence: E }, { src: MF });
  go('fr-iv-itg-inf', '13:10', null, 100, { formation: 'column', state: 'holding', src: MF, confidence: E });

  // ---- 12:00-12:50 Eugène brings Broussier's division back across the Kolocha to his threatened flank
  const bro: Vec[] = [[4050, 4450], [4040, 4345], [4020, 4120], [3950, 4060], [3900, 3900], [3880, 3700]];
  go2(c, 'fr-iv-14div-2bde', '12:00', [...bro, [3820, 3420]], 60, 350, { state: 'holding', src: MF, note: "Eugène brings Broussier's division back across the Kolocha; the attack on the Kurgan battery must wait" }, { src: MF });
  go2(c, 'fr-iv-14div-1bde', '12:06', [...bro, [3740, 3600]], 60, 350, { state: 'holding', src: MF, confidence: E }, { src: MF });
}

// ---------------------------------------------------------------------------------------------- Utitsa
const POL1 = 'fr-v-16div-1bde';
const PAVLOVSK = 'ru-iii-1grdiv-2bde';
const KURGAN: Vec = [6450, 7800];
const SHAKH = 'ru-iii-3div-3bde';

function utitsa(c: Ctx): void {
  const { go, mv, w } = c;
  const { b } = w;
  // ---- 11:15-11:40 Poniatowski attacks the kurgan again; the jäger and the guns fall back on the grenadiers
  // (the jäger go back south-east, towards the wood, clear of the ground the Pavlovsk Grenadiers and Olsufiev's
  // jäger will cross)
  go('fr-v-16div-art', '11:10', null, null, { state: 'engaged', src: MIK, confidence: E });
  go(SHAKH, '11:16', null, null, { state: 'engaged', src: MIK, confidence: E });
  mv(SHAKH, '11:17', '11:28', [[6720, 8100]], 250, { state: 'wavering', formation: 'column', src: MIK, confidence: E }, { formation: 'column', state: 'wavering', src: MIK });
  mv('ru-iii-3div-art', '11:26', '11:36', [[6620, 7400]], 235, { state: 'engaged', src: MIK, confidence: E, note: 'The guns are pulled back from the kurgan as the Poles come on' }, { src: MIK });
  mv(POL1, '11:22', '11:38', [KURGAN], 55, { state: 'engaged', src: MF, note: "Poniatowski's 16th Division takes the Utitsa kurgan" }, { src: MF });
  // ---- 11:36-11:56 Tuchkov leads the Pavlovsk Grenadiers back onto the kurgan with the bayonet; Olsufiev's jäger
  // break out of the wood and fall on the Poles' right flank and rear (Foord)
  mv(PAVLOVSK, '11:36', '11:44', [[6560, 7830]], 285, { state: 'engaged', src: MF, note: 'Tuchkov leads the Pavlovsk Grenadiers against the kurgan in person' }, { src: MF });
  mv(D17J, '11:37', '11:40', [[6790, 7930]], 265, { state: 'engaged', formation: 'open-order', src: MF, confidence: E }, { formation: 'open-order', src: MF });
  go(D17J, '11:41', null, 265, { formation: 'column', state: 'engaged', src: MF, confidence: E, note: "Olsufiev breaks out of the wood with the 30th and 48th Jäger" });
  mv(D17J, '11:41', '11:44', [[6500, 7935]], 275, { state: 'engaged', formation: 'column', src: MF, confidence: E }, { formation: 'column', src: MF });
  /** POL1 fights the grenadiers in front and the jäger on its right flank at once */
  const triple = (t: string, conf: Confidence, men?: [number, number, number], note?: [string | undefined, string | undefined, string | undefined]) => {
    const pj = b.last(D17J, t)!.pos as Vec;
    const pp = b.last(PAVLOVSK, t)!.pos as Vec;
    b.kf(POL1, t, { pos: KURGAN, facing: bearing(KURGAN, pp), meleeWith: [PAVLOVSK, D17J], src: MF, confidence: conf, men: men?.[0], note: note?.[0] });
    b.kf(PAVLOVSK, t, { pos: pp, facing: bearing(pp, KURGAN), meleeWith: [POL1], src: MF, confidence: conf, men: men?.[1], note: note?.[1] });
    b.kf(D17J, t, { pos: pj, facing: bearing(pj, KURGAN), meleeWith: [POL1], src: MF, confidence: conf, men: men?.[2], note: note?.[2] });
  };
  triple('11:45', 'reconstructed', undefined, [undefined, 'Tuchkov is struck in the chest at the head of the Pavlovsk Grenadiers and carried off mortally wounded; Baggovut takes command of the left', 'The jäger charge the Poles in flank and rear']);
  triple('11:55', E, [2000, 1500, 1500]);
  mv(POL1, '11:56', '12:10', [[6150, 8030]], 55, { state: 'rallying', morale: 50, src: MF, note: 'The Poles are thrown off the kurgan' }, { state: 'wavering', src: MF });
  go(PAVLOVSK, '11:57', null, null, { state: 'engaged', src: MF, confidence: E });
  mv(PAVLOVSK, '12:00', '12:06', [[6560, 7860]], 245, { state: 'engaged', src: MF, confidence: E }, { src: MF });
  // Olsufiev's fresh jäger follow the Poles down the slope and take over the skirmish line towards Utitsa;
  // Shakhovsky's jäger, much reduced, re-form behind them by the wood
  go(D17J, '11:57', null, null, { state: 'engaged', src: MF, confidence: E });
  mv(D17J, '12:06', '12:14', [[6320, 7960]], 235, { state: 'engaged', formation: 'open-order', src: MF, confidence: E }, { src: MF });
  mv('ru-iii-3div-art', '12:08', '12:20', [[6468, 7767]], 245, { state: 'engaged', src: MIK, confidence: E, note: 'The guns go back onto the kurgan' }, { src: MIK });
  go(SHAKH, '12:10', null, 250, { state: 'holding', morale: 50, src: MIK, confidence: E });
  go(POL1, '12:40', null, null, { state: 'engaged', morale: 60, src: MIK, confidence: E });
}

// ---------------------------------------------------------------------------------------------- reserves
function reserves(c: Ctx): void {
  const { mv } = c;
  // the Preobrazhensky and Semenovsky Guard move up behind Semyonovskoye, where they stand under fire all afternoon
  mv('ru-v-gddiv-1bde', '12:00', '12:30', [[6700, 4950], [6550, 5150]], 250, { state: 'holding', src: MIK, confidence: E, note: 'The Preobrazhensky and Semenovsky Guard move up behind Semyonovskoye' }, { src: MIK });
  // Ostermann-Tolstoy's IV Corps is ordered from the right towards the centre
  const iv: [string, Vec, string][] = [
    ['ru-iv-11div-2bde', [6450, 4850], '12:45'], ['ru-iv-23div-2bde', [6300, 4850], '12:49'], ['ru-iv-11div-1bde', [6450, 4700], '12:53'],
    ['ru-iv-23div-1bde', [6300, 4700], '12:57'], ['ru-iv-2cgbde', [6380, 4550], '13:01'],
  ];
  for (const [id, p, t0] of iv) go2(c, id, t0, [[6650, 3000], [6650, 4250], p], 60, 250, { state: 'holding', formation: 'column', src: MIK, confidence: E, note: id === 'ru-iv-11div-2bde' ? "Barclay brings Ostermann-Tolstoy's IV Corps from the right towards the centre" : undefined }, { formation: 'column', src: MIK });
}

// ---------------------------------------------------------------------------------------------- events
function events(c: Ctx): void {
  const { b } = c.w;
  b.event('11:00', "Napoleon sends Friant's division of Davout's corps against Semyonovskoye, with what is left of Ney's and Davout's infantry on its flanks and Murat's cavalry behind it.", [BN('33e', 1), BN('48e', 1), WUR], 'reconstructed', MIK);
  b.event('11:00', "Uvarov's I Cavalry Corps and Platov's Cossacks set off to turn the French left; Uvarov fords the Kolocha after 11 o'clock.", [UV(1), UV(2), UV(3), 'ru-platov-sep'], 'documented', MF);
  b.event('11:30', "Uvarov's cavalry comes down on the Voina north of Borodino. Delzons' 84e Ligne, the 8e Léger and the Croatian regiment form squares.", [UV(3), BN('84e', 1), 'fr-8leger', CRO], 'documented', MF);
  b.event('11:35', "Friant's 33e and 48e storm Semyonovskoye, its houses long since pulled down for the earthworks, and fight the 2nd Grenadier Division hand to hand on the edge of the ravine. Friant is wounded.", [BN('33e', 2), BN('48e', 1), BN('48e', 2), GR(1), GR(2), GR(3)], 'reconstructed', MIK);
  b.event('11:38', "Poniatowski takes the Utitsa kurgan. Tuchkov I leads the Pavlovsk Grenadiers back onto it with the bayonet while Olsufiev breaks out of the wood with the 30th and 48th Jäger and charges the Poles in the rear; the Poles are thrown off. Tuchkov is mortally wounded and Baggovut takes command of the left.", [POL1, PAVLOVSK, D17J], 'reconstructed', MF);
  b.event('11:46', 'The Life Guard Cossacks charge the squares without orders and lose heavily; a second attempt by the Elisavetgrad Hussars fares no better.', [UV(2), UV(3), BN('84e', 1)], 'documented', MF);
  b.event('11:50', 'Semyonovskoye is lost. Konovnitsyn takes the 2nd Army back some 500 m to the high ground east of the village, beyond the Semyonovka ravine; the Izmailovsky and Lithuanian Guard form squares there.', [GR(1), KON1, IZM(1), LIT(1)], 'reconstructed', MF);
  b.event('12:00', "Platov's Cossacks ford the Voina above Bezzubovo and come down into the French rear, among the trains and the Italian infantry. Eugène hurries back across the Kolocha with Broussier's division, and the attack on the Kurgan battery is put off.", ['ru-platov-1bde', 'fr-iv-itg-inf', 'fr-iv-14div-2bde'], 'reconstructed', MF);
  b.event('12:08', "Latour-Maubourg's cuirassiers, the Saxons in front, charge the Guard squares three times. Each time they pull up short under the fire of the faces and go about.", [...SAXONS, WESTPH, PL14, IZM(1), IZM(2)], 'documented', MF);
  b.event('12:30', 'Uvarov, unwilling to throw his regulars at formed infantry, halts and sends to Kutuzov for orders.', [UV(1)], 'documented', MF);
  b.event('12:40', "Borozdin II's cuirassiers charge the Saxon cuirassiers in flank as they recoil from the third charge; the Saxons are badly cut up and go back across the ravine.", [BOROZDIN, ...SAXONS], 'reconstructed', MF);
  b.event('12:45', "Ostermann-Tolstoy's IV Corps is ordered from the quiet right towards the centre; the Preobrazhensky and Semenovsky Guard stand behind Semyonovskoye under the French guns.", ['ru-iv-11div-1bde', 'ru-v-gddiv-1bde'], 'estimated', MIK);
  b.event('13:00', "Baggovut holds the Utitsa kurgan with Tuchkov's grenadiers and Olsufiev's 17th Division. Along the whole front a heavy cannonade follows while Napoleon waits for Eugène.", ['ru-ii-17div-1bde', PAVLOVSK, 'fr-v-16div-art'], 'reconstructed', MIK);
}

export function phase3(w: Borodino): void {
  shadowSplits(w, '11:00');
  const c = ctx(w);
  semyonovskoye(c);
  cavalryFight(c);
  raid(c);
  utitsa(c);
  reserves(c);
  events(c);
  // the brigades whose battalions now move on their own keep their cards at the battalions' centre
  for (const id of ['fr-i-2div-2bde', 'fr-i-2div-3bde', 'ru-v-gddiv-2bde', 'fr-iv-13div-1bde', 'fr-ivcav-7cuir-1bde']) follow(w, id, '11:00', '14:00');
  w.b.holdAll('14:00');
}

/** Regiments and groups split for this phase: derived from their battalions (children first). */
export const PHASE3_ROLLUPS = ['fr-33e', 'fr-48e', 'fr-84e', 'fr-iv-13div-1bde-fr', 'ru-lg-izmailovsky', 'ru-lg-lithuanian'];

export function phase3Woods(): WoodAllowance[] {
  return [];
}
