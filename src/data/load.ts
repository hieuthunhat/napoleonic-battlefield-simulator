import { BattleDataSchema, type ParsedBattle } from './schema';

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res.json();
}

/** hq.json is optional: a 404 means no commanders. */
async function fetchOptionalList(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  // Vite dev/preview answer a missing file with index.html (200, text/html): treat as absent.
  if ((res.headers?.get('content-type') ?? '').includes('text/html')) return [];
  return JSON.parse(await res.text());
}

export async function loadBattle(baseUrl: string, id: string): Promise<ParsedBattle> {
  const base = `${baseUrl}/battles/${encodeURIComponent(id)}`;
  const [[meta, oob, tracks, events], hq] = await Promise.all([
    Promise.all(['battle', 'oob', 'tracks', 'events'].map((f) => fetchJson(`${base}/${f}.json`))),
    fetchOptionalList(`${base}/hq.json`),
  ]);
  return BattleDataSchema.parse({ meta, oob, tracks, events, hq });
}
