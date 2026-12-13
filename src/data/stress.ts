import type { BattleData, Keyframe, OobNode } from './schema';

/**
 * Synthetic scale test (Task 18): `?battle=test&stress=<figures>`. Fixture-only: applies to the "test"
 * battle and nothing else. Every army's subtree below the army node is cloned (ids suffixed `~k`) until the
 * leaves add up to about `targetFigures` figures (25 men each); each copy's tracks are shifted by a small
 * grid offset so the copies stay on the 750 x 500 m fixture map and the whole lot is on screen at fit zoom.
 */
export const STRESS_BATTLE = 'test';
const MEN_PER_FIGURE = 25;
/** copy k is shifted east by (k - copies/2) x STEP metres: spread along the front, no new enemy contact */
const STEP = 4;

const leafFigures = (n: OobNode): number =>
  n.children?.length ? n.children.reduce((s, c) => s + leafFigures(c), 0) : Math.round(n.men / MEN_PER_FIGURE);

function cloneNode(n: OobNode, sfx: string, ids: Map<string, string>): OobNode {
  const id = `${n.id}${sfx}`;
  ids.set(n.id, id);
  return { ...n, id, name: `${n.name}${sfx}`, ...(n.children ? { children: n.children.map((c) => cloneNode(c, sfx, ids)) } : {}) };
}

/** Parses `stress` from a query string; returns the target figure count, or 0 when absent/invalid. */
export function stressTarget(battle: string, search: string): number {
  if (battle !== STRESS_BATTLE) return 0;
  const v = Number(new URLSearchParams(search).get('stress'));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 100_000) : 0;
}

export function stressBattle(data: BattleData, targetFigures: number): BattleData {
  if (data.meta.id !== STRESS_BATTLE || !(targetFigures > 0)) return data;
  const base = data.oob.reduce((s, a) => s + leafFigures(a), 0);
  if (base <= 0) return data;
  const copies = Math.max(0, Math.ceil(targetFigures / base) - 1);
  const oob: OobNode[] = data.oob.map((a) => ({ ...a, children: [...(a.children ?? [])] }));
  const tracks: Record<string, Keyframe[]> = { ...data.tracks };
  for (let k = 1; k <= copies; k++) {
    const ox = (k - (copies + 1) / 2) * STEP;
    const oy = 0;
    const sfx = `~${k}`;
    const ids = new Map<string, string>();
    data.oob.forEach((army, i) => {
      for (const c of army.children ?? []) oob[i]!.children!.push(cloneNode(c, sfx, ids));
      oob[i]!.men += army.men;
    });
    const mv = (p: [number, number]): [number, number] => [p[0] + ox, p[1] + oy];
    for (const [id, kfs] of Object.entries(data.tracks)) {
      const cid = ids.get(id);
      if (!cid) continue;
      tracks[cid] = kfs.map((kf) => ({
        ...kf,
        pos: mv(kf.pos),
        ...(kf.waypoints ? { waypoints: kf.waypoints.map(mv) } : {}),
        ...(kf.meleeWith ? { meleeWith: kf.meleeWith.map((m) => ids.get(m) ?? m) } : {}),
      }));
    }
  }
  return { ...data, oob, tracks };
}
