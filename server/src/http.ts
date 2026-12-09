// Fetch-API request handler for sync protocol v2, shared by the Node server and the Cloudflare Worker.
//   GET    /api/info                        (no auth) -> { ok, name, protocol, limits }
//   GET    /api/health                      -> { ok, protocol, records, seq, bytes }
//   GET    /api/sync/pull?since=&limit=     -> { changes: EncChange[], cursor, more }
//   POST   /api/sync/push { deviceId, ops } -> { results: EncResult[] }
//   DELETE /api/space                       -> { ok } (deletes everything stored for this sync space)
// Auth: "Authorization: Bearer <token>", token derived from the sync code on the device; space id = SHA-256(token).
import { DEFAULT_LIMITS, PROTOCOL, RateLimiter, TOKEN_RE, corsOriginFor, spaceIdFromToken, type EncOp, type EncResult, type EncChange, type Limits } from './core.js';

export interface Backend {
  push(space: string, deviceId: string, ops: EncOp[]): EncResult[] | Promise<EncResult[]>;
  pull(space: string, since: number, limit: number): { changes: EncChange[]; cursor: number; more: boolean } | Promise<{ changes: EncChange[]; cursor: number; more: boolean }>;
  stats(space: string): { records: number; seq: number; bytes: number } | Promise<{ records: number; seq: number; bytes: number }>;
  deleteSpace(space: string): void | Promise<void>;
}

export interface HandlerOptions {
  limits?: Limits;
  maxBodyBytes?: number;
  /** extra allowed browser origins ('*' = any) besides the official app origins and same-origin */
  corsOrigins?: string[];
  /** per sync space: requests per minute */
  spaceLimiter?: RateLimiter;
  /** allow http://localhost:<port> dev origins (default true; the public Worker turns it off) */
  devLocalhost?: boolean;
}

/** Headers added to every API response. */
export const API_SECURITY_HEADERS: Record<string, string> = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'cross-origin-resource-policy': 'cross-origin'
};

export function corsHeaders(req: Request, extra: string[] = [], devLocalhost = true): Record<string, string> {
  const h: Record<string, string> = {
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
    'access-control-max-age': '86400',
    vary: 'Origin'
  };
  const o = corsOriginFor(req.headers.get('origin'), extra, devLocalhost);
  if (o) h['access-control-allow-origin'] = o;
  return h;
}

export function json(req: Request, code: number, body: unknown, extra: string[] = [], devLocalhost = true): Response {
  return new Response(JSON.stringify(body), {
    status: code,
    headers: { 'content-type': 'application/json; charset=utf-8', ...API_SECURITY_HEADERS, ...corsHeaders(req, extra, devLocalhost) }
  });
}

export async function tokenSpace(req: Request): Promise<string | null> {
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!TOKEN_RE.test(token)) return null;
  return spaceIdFromToken(token);
}

export async function handleApi(req: Request, backend: Backend, opts: HandlerOptions = {}): Promise<Response> {
  const lim = opts.limits ?? DEFAULT_LIMITS;
  const extra = opts.corsOrigins ?? [];
  const dev = opts.devLocalhost ?? true;
  const url = new URL(req.url);
  const send = (code: number, body: unknown) => json(req, code, body, extra, dev);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...API_SECURITY_HEADERS, ...corsHeaders(req, extra, dev) } });
  if (req.method === 'GET' && url.pathname === '/api/info') {
    return send(200, { ok: true, name: 'taraz-sync', protocol: PROTOCOL, e2e: true, limits: lim });
  }
  const space = await tokenSpace(req);
  if (!space) return send(401, { error: 'unauthorized' });
  if (opts.spaceLimiter && !opts.spaceLimiter.allow(space)) return send(429, { error: 'rate_limited' });
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') return send(200, { ok: true, name: 'taraz-sync', protocol: PROTOCOL, ...(await backend.stats(space)) });
    if (req.method === 'GET' && url.pathname === '/api/sync/pull') {
      return send(200, await backend.pull(space, Number(url.searchParams.get('since') ?? 0), Number(url.searchParams.get('limit') ?? 500)));
    }
    if (req.method === 'POST' && url.pathname === '/api/sync/push') {
      const max = opts.maxBodyBytes ?? 8_000_000;
      if (Number(req.headers.get('content-length') ?? 0) > max) return send(413, { error: 'too_large' });
      const text = await req.text();
      if (text.length > max) return send(413, { error: 'too_large' });
      const ctype = (req.headers.get('content-type') ?? '').toLowerCase();
      if (!ctype.startsWith('application/json')) return send(415, { error: 'unsupported_media_type' });
      let body: { deviceId?: unknown; ops?: unknown };
      try { body = JSON.parse(text); } catch { return send(400, { error: 'bad_request' }); }
      if (!body || typeof body.deviceId !== 'string' || !Array.isArray(body.ops) || body.ops.length > lim.maxOpsPerPush) return send(400, { error: 'bad_request' });
      return send(200, { results: await backend.push(space, body.deviceId, body.ops as EncOp[]) });
    }
    if (req.method === 'DELETE' && url.pathname === '/api/space') {
      await backend.deleteSpace(space);
      return send(200, { ok: true });
    }
    return send(404, { error: 'not_found' });
  } catch (e) {
    const m = (e as Error).message;
    // only our own validation messages go back to the client; anything else stays generic
    const known = ['bad space', 'bad deviceId', 'too many ops'].includes(m);
    return send(400, known ? { error: 'bad_request', message: m } : { error: 'bad_request' });
  }
}
