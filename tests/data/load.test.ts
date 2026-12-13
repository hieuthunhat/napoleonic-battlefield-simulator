import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBattle } from '../../src/data/load';

afterEach(() => vi.unstubAllGlobals());

describe('loadBattle', () => {
  it('URL-encodes the battle id', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(u);
      return { ok: false, status: 404 };
    });
    await expect(loadBattle('/root', 'a b/../c')).rejects.toThrow(/404/);
    expect(urls.length).toBeGreaterThan(0);
    for (const u of urls) expect(u.startsWith('/root/battles/a%20b%2F..%2Fc/')).toBe(true);
  });
});
