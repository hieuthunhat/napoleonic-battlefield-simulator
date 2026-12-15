import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBattleDir } from '../../tools/checkBattle';
import { minimal } from './fixture';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'battle-'));
  const d = minimal();
  const files = { battle: d.meta, oob: d.oob, tracks: d.tracks, events: d.events };
  for (const [k, v] of Object.entries(files)) writeFileSync(join(dir, `${k}.json`), JSON.stringify(v));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('checkBattleDir', () => {
  it('valid battle has 0 errors', () => {
    expect(checkBattleDir(dir, 'x').errors).toBe(0);
  });

  it('invalid JSON counts as one error without throwing', () => {
    writeFileSync(join(dir, 'tracks.json'), '{ not json');
    const r = checkBattleDir(dir, 'x');
    expect(r.errors).toBe(1);
    expect(r.lines[0].text).toMatch(/tracks\.json: invalid JSON/);
  });

  it('malformed time is reported as a schema error with path', () => {
    const d = minimal();
    d.tracks['bde-1'][0].t = '11:0';
    writeFileSync(join(dir, 'tracks.json'), JSON.stringify(d.tracks));
    const r = checkBattleDir(dir, 'x');
    expect(r.errors).toBe(1);
    expect(r.lines[0].text).toContain('tracks.bde-1.0.t');
  });

  it('missing files are skipped', () => {
    rmSync(join(dir, 'events.json'));
    expect(checkBattleDir(dir, 'x').errors).toBeNull();
  });

  it('reads hq.json when present and reports its errors', () => {
    const hq = [{ id: 'n', name: 'N', art: 'nobody', side: 'fr', rank: 'army',
      keyframes: [{ t: '1815-06-18T11:00', pos: [1, 1], confidence: 'documented', sourceRefs: ['s1'] }] }];
    writeFileSync(join(dir, 'hq.json'), JSON.stringify(hq));
    const r = checkBattleDir(dir, 'x');
    expect(r.errors).toBe(1);
    expect(r.lines[0].text).toMatch(/hq\[0\]\.art/);
  });
});
