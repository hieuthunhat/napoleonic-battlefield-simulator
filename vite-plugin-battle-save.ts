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
 *
 * DNS rebinding: a page on evil.example whose name is re-pointed at 127.0.0.1 is "same-origin" with
 * itself, so Origin == Host proves nothing. The Host header must therefore name a loopback host
 * (localhost, 127.0.0.1, [::1], any port) or one listed in `server.allowedHosts`; and the route is
 * registered as a post hook, after Vite's own host-check middleware.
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

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Hostname of a Host header, lower-case, without the port; IPv6 keeps its brackets. Null if malformed. */
function hostnameOf(host: string): string | null {
  const h = host.trim().toLowerCase();
  if (!h) return null;
  if (h.startsWith('[')) {
    const end = h.indexOf(']');
    if (end < 0) return null;
    const rest = h.slice(end + 1);
    return rest === '' || /^:\d+$/.test(rest) ? h.slice(0, end + 1) : null;
  }
  const m = /^([^:]+)(?::\d+)?$/.exec(h);
  return m ? m[1]! : null;
}

/**
 * Host header is loopback, or listed in `allowedHosts` (Vite's syntax: exact name, or ".example.com" for
 * the domain and its subdomains). `allowedHosts: true` (Vite: allow any host) does not widen this check.
 */
export function isHostAllowed(host: string | undefined, allowedHosts: readonly string[] | boolean = []): boolean {
  const name = host === undefined ? null : hostnameOf(host);
  if (!name) return false;
  if (LOOPBACK.has(name)) return true;
  if (typeof allowedHosts === 'boolean') return false;
  for (const a of allowedHosts) {
    const al = a.toLowerCase();
    if (al === name) return true;
    if (al.startsWith('.') && (al.slice(1) === name || name.endsWith(al))) return true;
  }
  return false;
}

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
export function checkSaveRequest(
  method: string | undefined,
  url: string | undefined,
  headers: SaveHeaders = {},
  allowedHosts: readonly string[] | boolean = [],
): SaveCheck {
  if (method !== 'POST') return { ok: false, error: 'POST only' };
  const host = header(headers, 'host');
  if (!isHostAllowed(host, allowedHosts)) return { ok: false, error: `host '${host ?? ''}' refused` };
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

/** The POST /__save handler (connect-style middleware). */
export function saveMiddleware(
  battlesDir: string,
  allowedHosts: readonly string[] | boolean,
  log: (msg: string) => void = () => {},
): (req: IncomingMessage, res: ServerResponse, next: () => void) => void {
  return (req, res, next) => {
    if (!req.url?.startsWith('/__save')) return next();
    const check = checkSaveRequest(req.method, req.url, req.headers, allowedHosts);
    if (!check.ok) return reply(res, check.error.startsWith('host ') ? 403 : 400, { error: check.error });
    readBody(req).then(
      (body) => {
        const parsed = parseSaveBody(body);
        if (!parsed.ok) return reply(res, 400, { error: parsed.error });
        try {
          writeBattleFile(battlesDir, check.battle, check.file, parsed.text);
        } catch (e) {
          return reply(res, 400, { error: (e as Error).message });
        }
        log(`[battle-save] wrote ${check.battle}/${check.file}`);
        reply(res, 200, { ok: true, bytes: Buffer.byteLength(parsed.text) });
      },
      (e: Error) => reply(res, 400, { error: e.message }),
    );
  };
}

export function battleSave(opts: { battlesDir?: string } = {}): Plugin {
  return {
    name: 'battle-save',
    apply: 'serve',
    configureServer(server) {
      const battlesDir = opts.battlesDir ?? resolve(server.config.root, 'public', 'battles');
      const handler = saveMiddleware(battlesDir, server.config.server.allowedHosts ?? [], (msg) =>
        server.config.logger.info(msg, { timestamp: true }),
      );
      // Post hook: installed after Vite's internal middlewares (incl. its host check), before the HTML
      // fallback, so the host check runs first.
      return () => {
        server.middlewares.use(handler);
      };
    },
  };
}
