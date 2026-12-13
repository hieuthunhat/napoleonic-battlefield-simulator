import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BattleDataSchema } from '../src/data/schema';
import { validateBattle } from '../src/data/validate';

const ROOT = join(import.meta.dirname, '..', 'public', 'battles');
const FILES = ['battle', 'oob', 'tracks', 'events'];

function readJson(dir: string, name: string): unknown {
  return JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'));
}

/** Returns the number of errors found in one battle directory, or null if skipped. */
function checkBattle(id: string): number | null {
  const dir = join(ROOT, id);
  if (!FILES.every((f) => existsSync(join(dir, `${f}.json`)))) {
    console.warn(`warn: ${id}: missing one of ${FILES.join(', ')}.json, skipped`);
    return null;
  }
  const [meta, oob, tracks, events] = FILES.map((f) => readJson(dir, f));
  const parsed = BattleDataSchema.safeParse({ meta, oob, tracks, events });
  if (!parsed.success) {
    for (const i of parsed.error.issues) console.error(`error: ${id}: schema: ${i.path.join('.')}: ${i.message}`);
    return parsed.error.issues.length;
  }
  const issues = validateBattle(parsed.data);
  for (const i of issues) console[i.level === 'error' ? 'error' : 'warn'](`${i.level}: ${id}: ${i.path}: ${i.message}`);
  return issues.filter((i) => i.level === 'error').length;
}

function main(): void {
  const ids = existsSync(ROOT) ? readdirSync(ROOT).filter((n) => statSync(join(ROOT, n)).isDirectory()) : [];
  let battles = 0;
  let errors = 0;
  for (const id of ids) {
    const n = checkBattle(id);
    if (n === null) continue;
    battles++;
    errors += n;
  }
  console.log(`${battles} battles, ${errors} errors`);
  process.exit(errors > 0 ? 1 : 0);
}

main();
