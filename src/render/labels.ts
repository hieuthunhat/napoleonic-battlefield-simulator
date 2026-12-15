/**
 * Pure label helpers (no Pixi): short display names, the screen-size-driven font size and the greedy
 * collision culling shared by every map label (place names, block and leaf unit names, the selection).
 */

/** "1st Brigade (1er, 2e Chevau-légers lanciers)" → "1st Brigade". The full name stays in the unit card. */
export function shortName(name: string): string {
  const s = name.replace(/\s*\([^()]*\)\s*$/, '');
  return s.length > 0 ? s : name;
}

/** Label font size in px: clamp(10, round(short side / 70), 13). */
export function labelFontSize(viewW: number, viewH: number): number {
  return Math.max(10, Math.min(13, Math.round(Math.min(viewW, viewH) / 70)));
}

/**
 * The riders whose names are labelled: named generals only, shown exactly when the riders are drawn
 * (Scene draws them at near > 0) and the `commanders` toggle is not off.
 */
export function generalLabelRiders(
  riders: readonly { general?: { name: string; id: string } }[],
  commanders: boolean | undefined,
  near: number,
): { general: { name: string; id: string }; rider: number }[] {
  if (commanders === false || !(near > 0)) return [];
  const out: { general: { name: string; id: string }; rider: number }[] = [];
  riders.forEach((r, rider) => {
    if (r.general) out.push({ general: r.general, rider });
  });
  return out;
}

/** Highest priority first. Commanders rank just below the selection, then place names. */
export const LABEL_KINDS = ['selected', 'general', 'place', 'division', 'brigade', 'leaf'] as const;
export type LabelKind = (typeof LABEL_KINDS)[number];
const RANK: Record<LabelKind, number> = Object.fromEntries(LABEL_KINDS.map((k, i) => [k, i])) as Record<LabelKind, number>;

export interface LabelCandidate {
  key: string;
  kind: LabelKind;
  /** men represented; larger first within a kind */
  men: number;
  /** screen rect */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Padding around each placed rect, px. */
export const LABEL_PAD_PX = 2;

/**
 * Greedy placement: candidates in priority order (kind, then men, then input order); a candidate whose
 * rect, grown by `pad` px on every side, overlaps one already placed is dropped. The selection is always placed.
 * Returns the placed keys.
 */
export function placeLabels(cands: readonly LabelCandidate[], pad = LABEL_PAD_PX): Set<string> {
  const order = cands.map((_, i) => i);
  order.sort((a, b) => {
    const ca = cands[a]!, cb = cands[b]!;
    return RANK[ca.kind] - RANK[cb.kind] || cb.men - ca.men || a - b;
  });
  const placed: LabelCandidate[] = [];
  const keys = new Set<string>();
  for (const i of order) {
    const c = cands[i]!;
    if (c.kind !== 'selected') {
      let hit = false;
      for (const p of placed) {
        if (c.x0 - pad < p.x1 && c.x1 + pad > p.x0 && c.y0 - pad < p.y1 && c.y1 + pad > p.y0) {
          hit = true;
          break;
        }
      }
      if (hit) continue;
    }
    placed.push(c);
    keys.add(c.key);
  }
  return keys;
}

/** Memoised text size per (text, fontSize); `measure` is the expensive call (canvas text metrics). */
export class TextSizeCache {
  private cache = new Map<string, { w: number; h: number }>();
  constructor(private measure: (text: string, fontSize: number) => { w: number; h: number }) {}

  get(text: string, fontSize: number): { w: number; h: number } {
    const k = `${fontSize}\u0000${text}`;
    let v = this.cache.get(k);
    if (!v) this.cache.set(k, (v = this.measure(text, fontSize)));
    return v;
  }
}

/**
 * Whether a label kind is drawn at all, before collision culling: "unit names" governs every unit
 * label (division and brigade blocks as well as leaves), "place names" the places; the selection always shows.
 */
export function labelKindShown(kind: LabelKind, toggles: { names: boolean; places: boolean }): boolean {
  if (kind === 'selected') return true;
  return kind === 'place' ? toggles.places : toggles.names;
}
