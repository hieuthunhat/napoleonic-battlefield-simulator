/** Deterministic integer-pair hash in [0,1). Verbatim port of the prototype's `hash`. */
export const hash2 = (a: number, b: number): number => {
  let h = Math.imul((a | 0) * 374761393 + (b | 0) * 668265263, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
