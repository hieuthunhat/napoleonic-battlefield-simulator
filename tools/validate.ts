import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkBattleDir } from './checkBattle';

const ROOT = join(import.meta.dirname, '..', 'public', 'battles');

function main(): void {
  const ids = existsSync(ROOT) ? readdirSync(ROOT).filter((n) => statSync(join(ROOT, n)).isDirectory()) : [];
  let battles = 0;
  let errors = 0;
  for (const id of ids) {
    const r = checkBattleDir(join(ROOT, id), id);
    for (const l of r.lines) console[l.level === 'error' ? 'error' : 'warn'](l.text);
    if (r.errors === null) continue;
    battles++;
    errors += r.errors;
  }
  console.log(`${battles} battles, ${errors} errors`);
  process.exit(errors > 0 ? 1 : 0);
}

main();
