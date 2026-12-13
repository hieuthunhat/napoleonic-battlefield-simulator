/** Parse a timezone-naive ISO local date-time ("1815-06-18T11:00") to epoch ms. */
export function parseLocalIso(iso: string): number {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(iso);
  const ms = Date.parse(hasZone ? iso : `${iso}Z`);
  if (Number.isNaN(ms)) throw new Error(`Invalid ISO time: ${iso}`);
  return ms;
}
