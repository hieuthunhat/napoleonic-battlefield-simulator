import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBattle } from '../../src/data/load';
import { minimal } from './fixture';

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

  it('treats a 404 hq.json as no commanders', async () => {
    const d = minimal();
    const files: Record<string, unknown> = { battle: d.meta, oob: d.oob, tracks: d.tracks, events: d.events };
    vi.stubGlobal('fetch', async (u: string) => {
      const f = u.split('/').pop()!.replace('.json', '');
      return f in files ? { ok: true, status: 200, json: async () => files[f] } : { ok: false, status: 404 };
    });
    expect((await loadBattle('', 'test')).hq).toEqual([]);
  });

  const serve = (fallback: (f: string) => unknown) => {
    const d = minimal();
    const files: Record<string, unknown> = { battle: d.meta, oob: d.oob, tracks: d.tracks, events: d.events };
    vi.stubGlobal('fetch', async (u: string) => {
      const f = u.split('/').pop()!.replace('.json', '');
      return f in files ? { ok: true, status: 200, json: async () => files[f] } : fallback(f);
    });
  };
  const html = '<!doctype html><html><body>app</body></html>';

  it('treats an SPA-fallback index.html for hq.json as no commanders', async () => {
    serve(() => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html' }),
      text: async () => html,
    }));
    expect((await loadBattle('', 'test')).hq).toEqual([]);
  });

  it('treats an HTML body for hq.json as no commanders whatever its content type', async () => {
    serve(() => ({ ok: true, status: 200, headers: new Headers(), text: async () => `\n  ${html}` }));
    expect((await loadBattle('', 'test')).hq).toEqual([]);
  });

  it('still parses a JSON hq.json, surfacing its errors', async () => {
    serve(() => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => '[{"id": 1',
    }));
    await expect(loadBattle('', 'test')).rejects.toThrow(SyntaxError);
  });
});
