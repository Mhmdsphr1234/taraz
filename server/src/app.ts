// Node HTTP layer: adapts node:http to the shared fetch-style handler (http.ts), plus optional static hosting of the PWA.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { RateLimiter } from './core.js';
import { handleApi } from './http.js';
import { SELF_HOSTED_SITE_HEADERS } from './headers.js';
import type { SyncStore } from './store.js';

export interface AppOptions {
  /** extra allowed browser origins, e.g. ['https://taraz.example.com'] or ['*'] */
  corsOrigins?: string[];
  staticDir?: string;
  maxBodyBytes?: number;
  /** requests per minute per sync space (default 240) */
  ratePerMinute?: number;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain'
};

function readBody(req: IncomingMessage, max: number): Promise<Buffer> {
  return new Promise((ok, fail) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > max) { fail(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', fail);
  });
}

export function createApp(store: SyncStore, opts: AppOptions = {}): Server {
  const max = opts.maxBodyBytes ?? 8_000_000;
  const spaceLimiter = new RateLimiter(opts.ratePerMinute ?? 240, 60_000);
  const ipLimiter = new RateLimiter((opts.ratePerMinute ?? 240) * 4, 60_000);
  const backend = {
    push: store.push.bind(store),
    pull: store.pull.bind(store),
    stats: store.stats.bind(store),
    deleteSpace: store.deleteSpace.bind(store)
  };
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        let body: Buffer | undefined;
        if (req.method === 'POST') {
          try { body = await readBody(req, max); } catch { res.writeHead(413, { 'content-type': 'application/json' }); res.end('{"error":"too_large"}'); return; }
        }
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
        const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`, { method: req.method, headers, body: body ? new Uint8Array(body) : undefined });
        const ip = req.socket.remoteAddress ?? '';
        if (!ipLimiter.allow(ip)) { res.writeHead(429, { 'content-type': 'application/json' }); res.end('{"error":"rate_limited"}'); return; }
        const r = await handleApi(request, backend, { maxBodyBytes: max, corsOrigins: opts.corsOrigins, spaceLimiter });
        res.writeHead(r.status, Object.fromEntries(r.headers.entries()));
        res.end(Buffer.from(await r.arrayBuffer()));
        return;
      }
      if (opts.staticDir && (req.method === 'GET' || req.method === 'HEAD')) {
        const root = resolve(opts.staticDir);
        let rel: string;
        try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
        if (rel.includes('\0')) { res.writeHead(400); res.end(); return; }
        let file = normalize(join(root, rel));
        // must stay inside root (a plain startsWith(root) would also accept a sibling like "<root>-old")
        if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
        // read directly (no stat-then-read race): a folder or a missing file falls back to the app shell
        let data: Buffer;
        try {
          data = await readFile(file);
        } catch (err) {
          const code = (err as NodeJS.ErrnoException).code;
          file = code === 'EISDIR' ? join(file, 'index.html') : join(root, 'index.html');
          try { data = await readFile(file); } catch { file = join(root, 'index.html'); data = await readFile(file); }
        }
        res.writeHead(200, { ...SELF_HOSTED_SITE_HEADERS, 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': file.endsWith('index.html') || file.endsWith('sw.js') ? 'no-cache' : 'public, max-age=31536000, immutable' });
        res.end(req.method === 'HEAD' ? undefined : data);
        return;
      }
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end('{"error":"not_found"}');
    } catch (e) {
      res.writeHead(500, { 'content-type': 'application/json' });
      console.error(e);
      res.end('{"error":"server_error"}');
    }
  });
}
