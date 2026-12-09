// Security regression tests: HTTP headers, CORS, request validation, static file serving, import limits.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { SyncStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { corsOriginFor } from '../server/src/core';
import { handleApi } from '../server/src/http';
import { CSP, CSP_PLAIN_HTTP, SITE_SECURITY_HEADERS } from '../server/src/headers';
import { isValidSyncRecord } from '../src/lib/backupSchema';
import { decryptText, encryptText } from '../src/lib/crypto';
import { readFileText } from '../src/services/download';

const TOKEN = 'T'.repeat(43);
const noBackend = { push: () => [], pull: () => ({ changes: [], cursor: 0, more: false }), stats: () => ({ records: 0, seq: 0, bytes: 0 }), deleteSpace: () => {} };

describe('security headers', () => {
  it('site CSP forbids inline scripts, framing and plugins', () => {
    expect(CSP).toContain("script-src 'self';");
    expect(CSP).not.toMatch(/script-src[^;]*unsafe/);
    expect(CSP).toContain("frame-ancestors 'none'");
    expect(CSP).toContain("object-src 'none'");
    expect(CSP_PLAIN_HTTP).not.toContain('upgrade-insecure-requests');
    expect(SITE_SECURITY_HEADERS['strict-transport-security']).toMatch(/max-age=\d{8}/);
    expect(SITE_SECURITY_HEADERS['x-content-type-options']).toBe('nosniff');
    expect(SITE_SECURITY_HEADERS['x-frame-options']).toBe('DENY');
  });
  it('API responses are no-store, nosniff and not frameable', async () => {
    const r = await handleApi(new Request('https://x/api/info'), noBackend);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  });
});

describe('CORS', () => {
  it('allows only exact app origins (and dev localhost only when enabled)', () => {
    expect(corsOriginFor('app://taraz')).toBe('app://taraz');
    expect(corsOriginFor('https://localhost')).toBe('https://localhost');
    expect(corsOriginFor('https://evil.example')).toBeNull();
    expect(corsOriginFor('https://localhost.evil.example')).toBeNull();
    expect(corsOriginFor('app://taraz.evil')).toBeNull();
    expect(corsOriginFor('http://localhost:5173')).toBe('http://localhost:5173');
    expect(corsOriginFor('http://localhost:5173', [], false)).toBeNull();
    expect(corsOriginFor('https://mine.example', ['https://mine.example'], false)).toBe('https://mine.example');
  });
  it('preflight from an unknown origin gets no allow-origin header', async () => {
    const r = await handleApi(new Request('https://x/api/sync/push', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }), noBackend, { devLocalhost: false });
    expect(r.status).toBe(204);
    expect(r.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('sync API input validation', () => {
  const auth = { authorization: `Bearer ${TOKEN}` };
  it('rejects missing/short tokens', async () => {
    expect((await handleApi(new Request('https://x/api/health'), noBackend)).status).toBe(401);
    expect((await handleApi(new Request('https://x/api/health', { headers: { authorization: 'Bearer short' } }), noBackend)).status).toBe(401);
  });
  it('requires a JSON content type and a well-formed body on push', async () => {
    const push = (body: string, ct = 'application/json') => handleApi(new Request('https://x/api/sync/push', { method: 'POST', headers: { ...auth, 'content-type': ct }, body }), noBackend);
    expect((await push('{}', 'text/plain')).status).toBe(415);
    expect((await push('not json')).status).toBe(400);
    expect((await push('{"deviceId":1,"ops":[]}')).status).toBe(400);
    expect((await push('{"deviceId":"d1","ops":{}}')).status).toBe(400);
    expect((await push(JSON.stringify({ deviceId: 'd1', ops: new Array(501).fill({}) }))).status).toBe(400);
    expect((await push('{"deviceId":"d1","ops":[]}')).status).toBe(200);
  });
  it('rejects oversized bodies', async () => {
    const big = 'x'.repeat(2000);
    const r = await handleApi(new Request('https://x/api/sync/push', { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: big }), noBackend, { maxBodyBytes: 1000 });
    expect(r.status).toBe(413);
  });
  it('does not leak internal error messages', async () => {
    const boom = { ...noBackend, stats: () => { throw new Error('SQLITE_CORRUPT /var/lib/secret.db'); } };
    const r = await handleApi(new Request('https://x/api/health', { headers: auth }), boom);
    expect(r.status).toBe(400);
    expect(await r.text()).not.toContain('secret.db');
  });
});

describe('self-hosted static server', () => {
  let server: Server;
  let base = '';
  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'taraz-static-'));
    mkdirSync(join(dir, 'dist'));
    mkdirSync(join(dir, 'dist-secret'));
    writeFileSync(join(dir, 'dist', 'index.html'), '<!doctype html><title>ok</title>');
    writeFileSync(join(dir, 'dist-secret', 'key.txt'), 'TOP-SECRET');
    server = createApp(new SyncStore(), { staticDir: join(dir, 'dist'), ratePerMinute: 100_000 });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

  it('serves the app with security headers', async () => {
    const r = await fetch(base + '/');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('never serves files outside the static folder (incl. sibling folders with the same prefix)', async () => {
    for (const p of ['/..%2fdist-secret%2fkey.txt', '/%2e%2e/dist-secret/key.txt', '/..%5cdist-secret%5ckey.txt']) {
      const r = await fetch(base + p);
      expect(await r.text()).not.toContain('TOP-SECRET');
    }
  });
  it('answers malformed URLs without crashing', async () => {
    const r = await fetch(base + '/%E0%A4%A');
    expect(r.status).toBe(400);
  });
});

describe('import & sync record validation', () => {
  it('rejects a backup envelope with an absurd KDF iteration count', async () => {
    const env = await encryptText('{}', 'pw', 10_000);
    await expect(decryptText({ ...env, iterations: 1e9 }, 'pw')).rejects.toThrow('bad_password');
    await expect(decryptText({ ...env, iterations: 1 }, 'pw')).rejects.toThrow('bad_password');
  });
  it('refuses to read files over the import size limit', async () => {
    const f = new File(['x'.repeat(100)], 'b.json');
    await expect(readFileText(f, 10)).rejects.toThrow('file_too_large');
  });
  it('accepts valid synced records and tombstones, rejects malformed ones', () => {
    const meta = { id: 'p1', version: 1, updatedAt: 1, deleted: 0 as const };
    expect(isValidSyncRecord('profile', { ...meta, id: 'profile', currency: 'toman' })).toBe(true);
    expect(isValidSyncRecord('profile', { ...meta, id: 'profile', currency: 'btc' })).toBe(false);
    expect(isValidSyncRecord('accounts', { ...meta, name: 123 })).toBe(false);
    expect(isValidSyncRecord('accounts', { ...meta, deleted: 1 })).toBe(true);
    expect(isValidSyncRecord('nope', { ...meta })).toBe(false);
    expect(isValidSyncRecord('accounts', null)).toBe(false);
  });
});
