import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSaveRequest, parseSaveBody, writeBattleFile } from '../../vite-plugin-battle-save';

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
