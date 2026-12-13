import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { battleSave, checkSaveRequest, isHostAllowed, parseSaveBody, writeBattleFile } from '../../vite-plugin-battle-save';

const JSON_H = { 'content-type': 'application/json', host: 'localhost:5173' };

describe('checkSaveRequest', () => {
  it('accepts POST /__save/<battle>/<allowed file>', () => {
    for (const file of ['tracks.json', 'events.json', 'oob.json', 'battle.json']) {
      expect(checkSaveRequest('POST', `/__save/waterloo/${file}`, JSON_H)).toEqual({ ok: true, battle: 'waterloo', file });
    }
    expect(checkSaveRequest('POST', '/__save/test_2-b/tracks.json', JSON_H)).toEqual({ ok: true, battle: 'test_2-b', file: 'tracks.json' });
    // what the editor's fetch sends from the dev server itself
    const same = { ...JSON_H, 'content-type': 'application/json; charset=utf-8', origin: 'http://localhost:5173', 'sec-fetch-site': 'same-origin' };
    expect(checkSaveRequest('POST', '/__save/test/tracks.json', same).ok).toBe(true);
  });

  it('rejects requests without a JSON content type (no-cors simple POSTs)', () => {
    const url = '/__save/test/tracks.json';
    expect(checkSaveRequest('POST', url, { host: 'localhost:5173' })).toEqual({ ok: false, error: expect.stringMatching(/Content-Type/) });
    expect(checkSaveRequest('POST', url, { ...JSON_H, 'content-type': 'text/plain;charset=UTF-8' }).ok).toBe(false);
    expect(checkSaveRequest('POST', url, { ...JSON_H, 'content-type': 'application/x-www-form-urlencoded' }).ok).toBe(false);
    expect(checkSaveRequest('POST', url, { ...JSON_H, 'content-type': 'multipart/form-data; boundary=x' }).ok).toBe(false);
  });

  it('rejects cross-site requests', () => {
    expect(checkSaveRequest('POST', '/__save/test/tracks.json', { ...JSON_H, 'sec-fetch-site': 'cross-site' }))
      .toEqual({ ok: false, error: 'cross-site request refused' });
  });

  it('rejects a foreign or malformed Origin', () => {
    const url = '/__save/test/tracks.json';
    for (const origin of ['https://evil.example', 'http://localhost:5174', 'http://localhost', 'null', '']) {
      expect(checkSaveRequest('POST', url, { ...JSON_H, origin }).ok, origin).toBe(false);
    }
    expect(checkSaveRequest('POST', url, { ...JSON_H, origin: 'http://localhost:5173', host: undefined }).ok).toBe(false);
  });

  it('rejects other methods, battle ids, files and path tricks', () => {
    const bad = [
      ['GET', '/__save/test/tracks.json'],
      ['PUT', '/__save/test/tracks.json'],
      [undefined, '/__save/test/tracks.json'],
      ['POST', undefined],
      ['POST', '/__save/test/meta.json'],
      ['POST', '/__save/test/terrain/meta.json'],
      ['POST', '/__save/test/tracks.json.bak'],
      ['POST', '/__save/test/'],
      ['POST', '/__save/test'],
      ['POST', '/__save//tracks.json'],
      ['POST', '/__save/Test/tracks.json'],
      ['POST', '/__save/../tracks.json'],
      ['POST', '/__save/..%2F..%2Fsrc/tracks.json'],
      ['POST', '/__save/te.st/tracks.json'],
      ['POST', '/__save/test/..%2Ftracks.json'],
      ['POST', '/__save/test/tracks.json?x=1'],
      ['POST', '/__save/test/tracks.json/'],
      ['POST', '/save/test/tracks.json'],
      ['POST', '/x/__save/test/tracks.json'],
    ] as const;
    for (const [method, url] of bad) {
      const r = checkSaveRequest(method, url, JSON_H);
      expect(r.ok, `${method} ${url}`).toBe(false);
    }
  });
});

describe('parseSaveBody', () => {
  it('pretty-prints JSON with 2 spaces and a trailing newline', () => {
    expect(parseSaveBody('{"a":[1,2]}')).toEqual({ ok: true, text: '{\n  "a": [\n    1,\n    2\n  ]\n}\n' });
  });
  it('rejects bodies that are not JSON', () => {
    for (const b of ['', '{', 'nope', '{"a":1}x']) expect(parseSaveBody(b).ok).toBe(false);
  });
});

describe('writeBattleFile', () => {
  it('writes atomically inside an existing battle directory only', () => {
    const root = mkdtempSync(join(tmpdir(), 'battles-'));
    mkdirSync(join(root, 'test'));
    writeFileSync(join(root, 'test', 'tracks.json'), 'old');
    writeBattleFile(root, 'test', 'tracks.json', '{}\n');
    expect(readFileSync(join(root, 'test', 'tracks.json'), 'utf8')).toBe('{}\n');
    expect(readdirSync(join(root, 'test'))).toEqual(['tracks.json']); // no temp file left behind
    expect(() => writeBattleFile(root, 'missing', 'tracks.json', '{}\n')).toThrow(/unknown battle/);
    expect(() => writeBattleFile(root, '..', 'tracks.json', '{}\n')).toThrow();
    expect(() => writeBattleFile(root, 'test', 'x.json', '{}\n')).toThrow();
  });
});

describe('DNS rebinding: Host must be loopback or in server.allowedHosts', () => {
  it('isHostAllowed', () => {
    for (const h of ['localhost', 'localhost:5173', '127.0.0.1:5173', '127.0.0.1', '[::1]:5173', '[::1]', 'LOCALHOST:80'])
      expect(isHostAllowed(h), h).toBe(true);
    for (const h of [undefined, '', 'evil.example', 'evil.example:5173', 'localhost.evil.example', '127.0.0.1.nip.io:5173',
      '192.168.1.5:5173', '[::2]:5173', '[::1', 'localhost:abc', 'localhost:5173:1'])
      expect(isHostAllowed(h), String(h)).toBe(false);
    expect(isHostAllowed('dev.lan:5173', ['dev.lan'])).toBe(true);
    expect(isHostAllowed('a.dev.lan', ['.dev.lan'])).toBe(true);
    expect(isHostAllowed('dev.lan', ['.dev.lan'])).toBe(true);
    expect(isHostAllowed('evil.example', ['.dev.lan'])).toBe(false);
    expect(isHostAllowed('evil.example', true)).toBe(false); // allowedHosts: true does not open the save route
  });

  it('a rebound hostname is refused even when Origin matches it', () => {
    const rebound = { 'content-type': 'application/json', host: 'evil.example:5173', origin: 'http://evil.example:5173', 'sec-fetch-site': 'same-origin' };
    expect(checkSaveRequest('POST', '/__save/test/tracks.json', rebound)).toEqual({ ok: false, error: "host 'evil.example:5173' refused" });
    expect(checkSaveRequest('POST', '/__save/test/tracks.json', { ...rebound, host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173' }).ok).toBe(true);
    expect(checkSaveRequest('POST', '/__save/test/tracks.json', rebound, ['evil.example']).ok).toBe(true);
  });
});

describe('battleSave plugin wiring', () => {
  function fakeServer(root: string, allowedHosts: string[] | true = []) {
    const used: ((req: IncomingMessage, res: ServerResponse, next: () => void) => void)[] = [];
    const logs: string[] = [];
    const server = {
      config: { root, server: { allowedHosts }, logger: { info: (m: string) => logs.push(m) } },
      middlewares: { use: (fn: (typeof used)[number]) => used.push(fn) },
    };
    return { server, used, logs };
  }
  function call(fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void, host: string, body = '{"a":1}') {
    const req = Object.assign(new EventEmitter(), {
      method: 'POST', url: '/__save/test/tracks.json',
      headers: { 'content-type': 'application/json', host, origin: `http://${host}` },
      destroy() {},
    });
    return new Promise<{ status: number; body: string; next: boolean }>((done) => {
      const res = {
        statusCode: 0, setHeader() {},
        end(b: string) { done({ status: this.statusCode, body: b, next: false }); },
      };
      fn(req as unknown as IncomingMessage, res as unknown as ServerResponse, () => done({ status: 0, body: '', next: true }));
      setTimeout(() => { req.emit('data', Buffer.from(body)); req.emit('end'); }, 0);
    });
  }

  it('registers the route as a post hook (after Vite host checks) that refuses rebound hosts and saves from loopback', async () => {
    const root = mkdtempSync(join(tmpdir(), 'root-'));
    mkdirSync(join(root, 'public', 'battles', 'test'), { recursive: true });
    const { server, used, logs } = fakeServer(root);
    const plugin = battleSave();
    const post = (plugin.configureServer as unknown as (s: unknown) => (() => void) | void)(server);
    expect(used).toHaveLength(0); // nothing before Vite's internal middlewares
    expect(typeof post).toBe('function');
    (post as () => void)();
    expect(used).toHaveLength(1);
    const handler = used[0]!;

    const bad = await call(handler, 'evil.example:5173');
    expect(bad.status).toBe(403);
    expect(existsSync(join(root, 'public', 'battles', 'test', 'tracks.json'))).toBe(false);

    const good = await call(handler, 'localhost:5173');
    expect(good.status).toBe(200);
    expect(readFileSync(join(root, 'public', 'battles', 'test', 'tracks.json'), 'utf8')).toBe('{\n  "a": 1\n}\n');
    expect(logs.some((l) => l.includes('wrote test/tracks.json'))).toBe(true);

    const other = await new Promise<boolean>((done) =>
      handler({ url: '/index.html', headers: {} } as unknown as IncomingMessage, {} as ServerResponse, () => done(true)));
    expect(other).toBe(true);
  });
});
