import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BattleDataSchema } from '../src/data/schema';
import { validateBattle } from '../src/data/validate';

export const BATTLE_FILES = ['battle', 'oob', 'tracks', 'events'];

export interface BattleCheck {
  /** null when the directory was skipped (missing files). */
  errors: number | null;
  lines: { level: 'error' | 'warn'; text: string }[];
}

/** Check one battle directory. Never throws: unreadable or invalid JSON counts as one error. */
export function checkBattleDir(dir: string, id: string): BattleCheck {
  const lines: BattleCheck['lines'] = [];
  const add = (level: 'error' | 'warn', text: string) => lines.push({ level, text: `${level}: ${id}: ${text}` });
  const missing = BATTLE_FILES.filter((f) => !existsSync(join(dir, `${f}.json`)));
  if (missing.length) {
    add('warn', `missing ${missing.join(', ')}.json, skipped`);
    return { errors: null, lines };
  }
  const raw: unknown[] = [];
  for (const f of BATTLE_FILES) {
    try {
      raw.push(JSON.parse(readFileSync(join(dir, `${f}.json`), 'utf8')));
    } catch (e) {
      add('error', `${f}.json: invalid JSON: ${(e as Error).message}`);
      return { errors: 1, lines };
    }
  }
  const [meta, oob, tracks, events] = raw;
  let hq: unknown = [];
  if (existsSync(join(dir, 'hq.json'))) {
    try {
      hq = JSON.parse(readFileSync(join(dir, 'hq.json'), 'utf8'));
    } catch (e) {
      add('error', `hq.json: invalid JSON: ${(e as Error).message}`);
      return { errors: 1, lines };
    }
  }
  const parsed = BattleDataSchema.safeParse({ meta, oob, tracks, events, hq });
  if (!parsed.success) {
    for (const i of parsed.error.issues) add('error', `schema: ${i.path.join('.')}: ${i.message}`);
    return { errors: parsed.error.issues.length, lines };
  }
  const issues = validateBattle(parsed.data);
  for (const i of issues) add(i.level, `${i.path}: ${i.message}`);
  return { errors: issues.filter((i) => i.level === 'error').length, lines };
}
