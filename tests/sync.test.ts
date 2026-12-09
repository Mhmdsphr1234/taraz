import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { SyncStore, contentKey } from '../server/src/store';
import { createApp } from '../server/src/app';
import { cat, freshDb } from './helpers';
import { saveAccount, saveTxn, updateSyncSettings, getSettings, deleteTxn } from '../src/db/repo';
import { resolveConflict, syncNow, testConnection } from '../src/services/sync';
import { computeBalances } from '../src/lib/ledger';
import type { TarazDB } from '../src/db/db';

describe('server store: idempotency and conflict rules', () => {
  const rec = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: 0, updatedAt: 1, deleted: 0, name: 'x', ...extra });
  it('applies, deduplicates by opId, and versions records', () => {
    const s = new SyncStore();
    const r1 = s.push('dev1', [{ opId: 'op-000001', table: 'accounts', id: 'a', baseVersion: 0, record: rec('a') }]);
    expect(r1[0]).toMatchObject({ status: 'applied', version: 1 });
    const again = s.push('dev1', [{ opId: 'op-000001', table: 'accounts', id: 'a', baseVersion: 0, record: rec('a') }]);
    expect(again[0]).toMatchObject({ status: 'duplicate', version: 1 });
    expect(s.pull(0).changes).toHaveLength(1);
    expect(s.stats().records).toBe(1);
  });
  it('detects conflicts and never overwrites a newer version from another device', () => {
    const s = new SyncStore();
    s.push('dev1', [{ opId: 'op-a-0001', table: 'accounts', id: 'a', baseVersion: 0, record: rec('a', { name: 'v1' }) }]);
    s.push('dev1', [{ opId: 'op-a-0002', table: 'accounts', id: 'a', baseVersion: 1, record: rec('a', { name: 'v2' }) }]);
    const c = s.push('dev2', [{ opId: 'op-b-0001', table: 'accounts', id: 'a', baseVersion: 1, record: rec('a', { name: 'stale edit' }) }]);
    expect(c[0]).toMatchObject({ status: 'conflict', version: 2 });
    expect((c[0].record as { name: string }).name).toBe('v2');
    expect((s.pull(0).changes[0].record as { name: string }).name).toBe('v2');
    // identical content is not a conflict
    const same = s.push('dev2', [{ opId: 'op-b-0002', table: 'accounts', id: 'a', baseVersion: 0, record: rec('a', { name: 'v2', updatedAt: 999 }) }]);
    expect(same[0]).toMatchObject({ status: 'applied', version: 2 });
    // same device with a stale base (lost response + local edit) is accepted
    const own = s.push('dev1', [{ opId: 'op-a-0003', table: 'accounts', id: 'a', baseVersion: 1, record: rec('a', { name: 'v3' }) }]);
    expect(own[0]).toMatchObject({ status: 'applied', version: 3 });
    // invalid ops are rejected, valid ones in the same batch still apply
    const mixed = s.push('dev1', [{ opId: 'x', table: 'evil', id: 'a', baseVersion: 0, record: {} }, { opId: 'op-a-0004', table: 'goals', id: 'g', baseVersion: 0, record: rec('g') }]);
    expect(mixed.map((m) => m.status)).toEqual(['rejected', 'applied']);
    expect(contentKey({ b: 1, a: [2], version: 5 })).toBe(contentKey({ a: [2], b: 1, updatedAt: 3 }));
  });
  it('pull is cursor-based and paginated', () => {
    const s = new SyncStore();
    for (let i = 0; i < 25; i += 1) s.push('d', [{ opId: 'op-pg-' + String(i).padStart(4, '0'), table: 'transactions', id: 't' + i, baseVersion: 0, record: rec('t' + i) }]);
    const p1 = s.pull(0, 10);
    expect(p1.changes).toHaveLength(10);
    expect(p1.more).toBe(true);
    const p3 = s.pull(s.pull(p1.cursor, 10).cursor, 10);
    expect(p3.changes).toHaveLength(5);
    expect(p3.more).toBe(false);
  });
  it('migrations are recorded', () => {
    const s = new SyncStore();
    const rows = s.db.prepare('SELECT version FROM schema_migrations').all();
    expect(rows).toHaveLength(1);
  });
});

describe('end-to-end sync between two devices over HTTP', () => {
  let server: Server;
  let url = '';
  const token = 'test-token-123456';
  let online = true;
  const net = (u: string, i?: RequestInit) => (online ? fetch(u, i) : Promise.reject(new TypeError('Failed to fetch')));

  beforeAll(async () => {
    server = createApp(new SyncStore(), { token });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  async function device(): Promise<TarazDB> {
    const db = await freshDb();
    await updateSyncSettings(db, { enabled: true, url, token });
    return db;
  }
  const bal = async (db: TarazDB) => computeBalances((await db.accounts.toArray()).filter((a) => !a.deleted), (await db.transactions.toArray()).filter((t) => !t.deleted));

  it('rejects a wrong token', async () => {
    await expect(testConnection(url, 'nope-nope-nope', net)).rejects.toMatchObject({ code: 'unauthorized' });
    expect(await testConnection(url, token, net)).toBe(true);
  });

  it('offline changes queue up, sync later, are idempotent, and conflicts keep both versions', async () => {
    const d1 = await device();
    const d2 = await device();
    online = false;
    const A = await saveAccount(d1, { name: 'Mellat', openingBalance: 1000 });
    const t1 = await saveTxn(d1, { type: 'expense', amount: 100, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-01-01' });
    await expect(syncNow(d1, net)).rejects.toMatchObject({ code: 'offline' });
    expect(await d1.outbox.count()).toBeGreaterThan(3);
    online = true;
    const s1 = await syncNow(d1, net);
    expect(s1.conflicts).toBe(0);
    expect(await d1.outbox.count()).toBe(0);
    // second sync sends nothing new (no duplicates)
    expect((await syncNow(d1, net)).pushed).toBe(0);
    // device 2 receives everything
    await syncNow(d2, net);
    expect((await bal(d2)).get(A.id)).toBe(900);
    expect((await d2.transactions.get(t1.id))!.version).toBe(1);
    // both edit the same transaction offline
    await saveTxn(d1, { ...t1, amount: 150, description: 'device 1' });
    await saveTxn(d2, { ...(await d2.transactions.get(t1.id))!, amount: 175, description: 'device 2' });
    await syncNow(d1, net);
    const r2 = await syncNow(d2, net);
    expect(r2.conflicts).toBe(1);
    // server (newer) version kept on d2, local version preserved for the user
    expect((await d2.transactions.get(t1.id))!.amount).toBe(150);
    const [c] = await d2.conflicts.toArray();
    expect((c.local as unknown as { amount: number }).amount).toBe(175);
    await resolveConflict(d2, c.id, 'mine');
    await syncNow(d2, net);
    await syncNow(d1, net);
    expect((await d1.transactions.get(t1.id))!.amount).toBe(175);
    expect((await bal(d1)).get(A.id)).toBe(825);
    expect((await bal(d2)).get(A.id)).toBe(825);
    // deletes travel as tombstones
    await deleteTxn(d1, t1.id);
    await syncNow(d1, net);
    await syncNow(d2, net);
    expect((await d2.transactions.get(t1.id))!.deleted).toBe(1);
    expect((await bal(d2)).get(A.id)).toBe(1000);
    // the default categories created on both devices have the same ids -> identical content, no conflicts
    expect(await d2.conflicts.count()).toBe(0);
    expect((await getSettings(d1)).deviceId).not.toBe((await getSettings(d2)).deviceId);
  });
});
