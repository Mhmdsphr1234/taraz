// HTTP layer (node:http, no framework). Bearer-token auth, CORS, JSON bodies, optional static hosting of the PWA.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import type { Op, SyncStore } from './store.js';

export interface AppOptions {
  token: string;
  corsOrigin?: string;
  staticDir?: string;
  maxBodyBytes?: number;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain'
};

function safeEq(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function readBody(req: IncomingMessage, max: number): Promise<string> {
  return new Promise((ok, fail) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > max) { fail(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', fail);
  });
}

export function createApp(store: SyncStore, opts: AppOptions): Server {
  const max = opts.maxBodyBytes ?? 20_000_000;
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const send = (code: number, body: unknown) => {
      res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    res.setHeader('access-control-allow-origin', opts.corsOrigin || '*');
    res.setHeader('access-control-allow-headers', 'authorization, content-type');
    res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    res.setHeader('x-content-type-options', 'nosniff');
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    const url = new URL(req.url ?? '/', 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        const auth = String(req.headers.authorization ?? '');
        if (!auth.startsWith('Bearer ') || !safeEq(auth.slice(7), opts.token)) return send(401, { error: 'unauthorized' });
        if (req.method === 'GET' && url.pathname === '/api/health') return send(200, { ok: true, name: 'taraz-sync', version: 1, ...store.stats() });
        if (req.method === 'GET' && url.pathname === '/api/sync/pull') {
          return send(200, store.pull(Number(url.searchParams.get('since') ?? 0), Number(url.searchParams.get('limit') ?? 500)));
        }
        if (req.method === 'POST' && url.pathname === '/api/sync/push') {
          let body: { deviceId?: string; ops?: Op[] };
          try { body = JSON.parse(await readBody(req, max)); } catch (e) {
            return send((e as Error).message === 'too_large' ? 413 : 400, { error: 'bad_request' });
          }
          if (!body || typeof body.deviceId !== 'string' || !Array.isArray(body.ops) || body.ops.length > 1000) return send(400, { error: 'bad_request' });
          return send(200, { results: store.push(body.deviceId, body.ops) });
        }
        return send(404, { error: 'not_found' });
      }
      if (opts.staticDir && (req.method === 'GET' || req.method === 'HEAD')) {
        const root = resolve(opts.staticDir);
        let file = normalize(join(root, decodeURIComponent(url.pathname)));
        if (!file.startsWith(root)) return send(403, { error: 'forbidden' });
        try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); } catch { file = join(root, 'index.html'); }
        const data = await readFile(file);
        res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': file.endsWith('index.html') || file.endsWith('sw.js') ? 'no-cache' : 'public, max-age=31536000, immutable' });
        res.end(req.method === 'HEAD' ? undefined : data);
        return;
      }
      send(404, { error: 'not_found' });
    } catch (e) {
      send(500, { error: 'server_error', message: (e as Error).message });
    }
  });
}
