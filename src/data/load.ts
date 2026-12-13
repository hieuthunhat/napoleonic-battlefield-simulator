import { BattleDataSchema, type BattleData } from './schema';

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res.json();
}

export async function loadBattle(baseUrl: string, id: string): Promise<BattleData> {
  const base = `${baseUrl}/battles/${encodeURIComponent(id)}`;
  const [meta, oob, tracks, events] = await Promise.all(
    ['battle', 'oob', 'tracks', 'events'].map((f) => fetchJson(`${base}/${f}.json`)),
  );
  return BattleDataSchema.parse({ meta, oob, tracks, events });
}
