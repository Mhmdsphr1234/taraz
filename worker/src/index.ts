// Cloudflare Worker "taraz": serves the PWA (static assets) and the end-to-end encrypted sync API on one origin.
//   https://taraz.lmnop.dpdns.org/        -> the app (dist/, with service worker: installable, works offline)
//   https://taraz.lmnop.dpdns.org/api/... -> sync protocol v2 (server/src/http.ts), one SQLite Durable Object per sync space
// The sync rules are the same code as the self-hosted Node server (server/src/core.ts).
import { DurableObject } from 'cloudflare:workers';
import { RateLimiter, SyncCore, ensureSchema, type EncOp, type Sql } from '../../server/src/core';
import { handleApi, json, tokenSpace } from '../../server/src/http';
import { SITE_SECURITY_HEADERS } from '../../server/src/headers';
import { SITE } from './site.gen';

interface Env {
  SPACE: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(req: Request): Promise<Response> };
  };
}

/** One instance per sync space (named by the space id = SHA-256 of the device token). */
export class SyncSpace extends DurableObject<Env> {
  private core: SyncCore;
  private limiter = new RateLimiter(240, 60_000);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const s = ctx.storage.sql;
    const sql: Sql = {
      all: <T,>(q: string, ...p: Array<string | number | null>) => s.exec(q, ...p).toArray() as T[],
      run: (q: string, ...p: Array<string | number | null>) => { s.exec(q, ...p); }
    };
    ensureSchema(sql);
    this.core = new SyncCore(sql);
  }

  async fetch(req: Request): Promise<Response> {
    const st = this.ctx.storage;
    return handleApi(req, {
      push: (space: string, deviceId: string, ops: EncOp[]) => st.transactionSync(() => this.core.push(space, deviceId, ops)),
      pull: (space: string, since: number, limit: number) => this.core.pull(space, since, limit),
      stats: (space: string) => this.core.stats(space),
      deleteSpace: (space: string) => { st.transactionSync(() => this.core.deleteSpace(space)); }
    }, { spaceLimiter: this.limiter, devLocalhost: false });
  }
}

const ipLimiter = new RateLimiter(600, 60_000);
const noBackend = { push: () => [], pull: () => ({ changes: [], cursor: 0, more: false }), stats: () => ({ records: 0, seq: 0, bytes: 0 }), deleteSpace: () => {} };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      const ip = req.headers.get('cf-connecting-ip') ?? '';
      if (!ipLimiter.allow(ip)) return json(req, 429, { error: 'rate_limited' }, [], false);
      if (req.method === 'OPTIONS' || url.pathname === '/api/info') return handleApi(req, noBackend, { devLocalhost: false });
      const space = await tokenSpace(req);
      if (!space) return json(req, 401, { error: 'unauthorized' }, [], false);
      try {
        return await env.SPACE.get(env.SPACE.idFromName(space)).fetch(req);
      } catch (e) {
        // e.g. Durable Objects quota exceeded or a transient storage error: answer cleanly so the app can retry later
        console.error('sync space error', (e as Error)?.message);
        return json(req, 503, { error: 'unavailable' }, [], false);
      }
    }
    return serveSite(req, url);
  }
};

const decoded = new Map<string, Uint8Array>();
function body(path: string): string | Uint8Array {
  const f = SITE[path];
  if (f.s !== undefined) return f.s;
  let u = decoded.get(path);
  if (!u) {
    const bin = atob(f.b!);
    u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i);
    decoded.set(path, u);
  }
  return u;
}

/** Static files of the PWA. Hashed /assets/* are immutable; index.html, sw.js and the manifest always revalidate. */
function serveSite(req: Request, url: URL): Response {
  const plain = { ...SITE_SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8' };
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { ...plain, allow: 'GET, HEAD' } });
  let path = url.pathname;
  if (path.endsWith('/')) path += 'index.html';
  if (!SITE[path]) {
    // SPA fallback for page navigations; real 404 for missing files
    if (/\.[a-z0-9]+$/i.test(path)) return new Response('Not found', { status: 404, headers: plain });
    path = '/index.html';
  }
  const f = SITE[path];
  const immutable = path.startsWith('/assets/');
  const headers: Record<string, string> = {
    ...SITE_SECURITY_HEADERS,
    'content-type': f.t,
    etag: f.e,
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache'
  };
  if (req.headers.get('if-none-match') === f.e) return new Response(null, { status: 304, headers });
  return new Response(req.method === 'HEAD' ? null : body(path), { headers });
}
