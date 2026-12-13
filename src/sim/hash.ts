/** Deterministic integer-pair hash in [0,1). Verbatim port of the prototype's `hash`. */
export const hash2 = (a: number, b: number): number => {
  let h = Math.imul((a | 0) * 374761393 + (b | 0) * 668265263, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** FNV-1a 32-bit string hash → signed-safe integer, for keying hash2 on string ids. */
export const hashString = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

/** Seeded RNG in [0,1). Verbatim port of the prototype's `mulberry`. */
export const mulberry32 = (seed: number): (() => number) => {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
