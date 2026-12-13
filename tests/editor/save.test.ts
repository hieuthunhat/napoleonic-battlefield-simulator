import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSaveRequest, parseSaveBody, writeBattleFile } from '../../vite-plugin-battle-save';

describe('checkSaveRequest', () => {
  it('accepts POST /__save/<battle>/<allowed file>', () => {
    for (const file of ['tracks.json', 'events.json', 'oob.json', 'battle.json']) {
      expect(checkSaveRequest('POST', `/__save/waterloo/${file}`)).toEqual({ ok: true, battle: 'waterloo', file });
    }
    expect(checkSaveRequest('POST', '/__save/test_2-b/tracks.json')).toEqual({ ok: true, battle: 'test_2-b', file: 'tracks.json' });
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
      const r = checkSaveRequest(method, url);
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
