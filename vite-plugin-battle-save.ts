/**
 * Dev-server only: lets the keyframe editor save battle JSON.
 *
 *   POST /__save/<battle>/<file>   body: JSON
 *
 * <battle> must match ^[a-z0-9_-]+$ and name an existing public/battles/<battle>/ directory; <file> is
 * one of SAVE_FILES. The body must parse as JSON; it is written pretty-printed (2 spaces, trailing
 * newline) via a temp file + rename. Anything else gets 400.
 *
 * Cross-site writes are refused: Content-Type must be application/json (a "simple" text/plain POST
 * from another site skips the CORS preflight; JSON forces one, which Vite's CORS refuses), and a
 * request with Sec-Fetch-Site: cross-site, or an Origin that is not this server's, is rejected.
 */
import { existsSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

export const SAVE_FILES = ['tracks.json', 'events.json', 'oob.json', 'battle.json'] as const;
export type SaveFile = (typeof SAVE_FILES)[number];
const BATTLE_RE = /^[a-z0-9_-]+$/;
const URL_RE = /^\/__save\/([^/]+)\/([^/]+)$/;
/** Largest accepted body. */
const MAX_BYTES = 64 * 1024 * 1024;

export type SaveCheck = { ok: true; battle: string; file: SaveFile } | { ok: false; error: string };

export type SaveHeaders = Record<string, string | string[] | undefined>;

const header = (h: SaveHeaders, name: string): string | undefined => {
  const v = h[name];
  return Array.isArray(v) ? v[0] : v;
};

/** Only same-origin requests: JSON content type, not cross-site, Origin (if any) = this server. */
function checkOrigin(headers: SaveHeaders): string | null {
  const type = header(headers, 'content-type')?.split(';')[0]!.trim().toLowerCase();
  if (type !== 'application/json') return 'Content-Type must be application/json';
  if (header(headers, 'sec-fetch-site') === 'cross-site') return 'cross-site request refused';
  const origin = header(headers, 'origin');
  if (origin !== undefined) {
    let host: string | null = null;
    try {
      host = new URL(origin).host;
    } catch {
      host = null;
    }
    if (!host || host !== header(headers, 'host')) return `origin '${origin}' refused`;
  }
  return null;
}

/** Validate method, URL and headers (lower-case names, as in Node). Pure: no filesystem access. */
export function checkSaveRequest(method: string | undefined, url: string | undefined, headers: SaveHeaders = {}): SaveCheck {
  if (method !== 'POST') return { ok: false, error: 'POST only' };
  const bad = checkOrigin(headers);
  if (bad) return { ok: false, error: bad };
  const m = url ? URL_RE.exec(url) : null;
  if (!m) return { ok: false, error: 'expected /__save/<battle>/<file>' };
  const [, battle, file] = m as unknown as [string, string, string];
  if (!BATTLE_RE.test(battle)) return { ok: false, error: `bad battle id '${battle}'` };
  if (!(SAVE_FILES as readonly string[]).includes(file)) return { ok: false, error: `file '${file}' not allowed` };
  return { ok: true, battle, file: file as SaveFile };
}

/** Parse the body as JSON and format it for disk. */
export function parseSaveBody(body: string): { ok: true; text: string } | { ok: false; error: string } {
  try {
    return { ok: true, text: `${JSON.stringify(JSON.parse(body), null, 2)}\n` };
  } catch (e) {
    return { ok: false, error: `body is not JSON: ${(e as Error).message}` };
  }
}

/** Atomically write `<root>/<battle>/<file>`; throws unless that resolves to an existing battle dir. */
export function writeBattleFile(root: string, battle: string, file: string, text: string): string {
  if (!BATTLE_RE.test(battle) || !(SAVE_FILES as readonly string[]).includes(file)) throw new Error('bad battle or file');
  const base = resolve(root);
  const dir = resolve(base, battle);
  const target = resolve(dir, file);
  if (!dir.startsWith(base + sep) || !target.startsWith(dir + sep)) throw new Error('path escapes battles dir');
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`unknown battle '${battle}'`);
  const tmp = join(dir, `.${file}.${process.pid}.${Date.now()}.tmp`);
  try {
    writeFileSync(tmp, text);
    renameSync(tmp, target);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  }
  return target;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((ok, fail) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BYTES) {
        fail(new Error('body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', fail);
  });
}

function reply(res: ServerResponse, status: number, body: object): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export function battleSave(opts: { battlesDir?: string } = {}): Plugin {
  return {
    name: 'battle-save',
    apply: 'serve',
    configureServer(server) {
      const battlesDir = opts.battlesDir ?? resolve(server.config.root, 'public', 'battles');
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/__save')) return next();
        const check = checkSaveRequest(req.method, req.url, req.headers);
        if (!check.ok) return reply(res, 400, { error: check.error });
        readBody(req).then(
          (body) => {
            const parsed = parseSaveBody(body);
            if (!parsed.ok) return reply(res, 400, { error: parsed.error });
            try {
              writeBattleFile(battlesDir, check.battle, check.file, parsed.text);
            } catch (e) {
              return reply(res, 400, { error: (e as Error).message });
            }
            server.config.logger.info(`[battle-save] wrote ${check.battle}/${check.file}`, { timestamp: true });
            reply(res, 200, { ok: true, bytes: Buffer.byteLength(parsed.text) });
          },
          (e: Error) => reply(res, 400, { error: e.message }),
        );
      });
    },
  };
}
