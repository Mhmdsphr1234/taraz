import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { SyncStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { DEFAULT_LIMITS, spaceIdFromToken, type EncOp } from '../server/src/core';
import { cat, freshDb } from './helpers';
import { saveAccount, saveTxn, getSettings, deleteTxn, getSyncSettings, saveDebt, saveDebtPayment, deleteDebt } from '../src/db/repo';
import { debtMoves } from '../src/lib/debts';
import { createSpace, joinSpace, leaveSpace, resolveConflict, syncNow, testConnection } from '../src/services/sync';
import { codeFromText, contentHash, contentKey, decryptRecord, deriveKeys, encryptRecord, formatCode, generateCode, isValidCode, normalizeCode } from '../src/lib/e2e';
import { computeBalances } from '../src/lib/ledger';
import type { TarazDB } from '../src/db/db';

const SPACE = 'a'.repeat(64);
const op = (opId: string, id: string, baseVersion: number, extra: Partial<EncOp> = {}): EncOp => ({
  opId, table: 'accounts', id, baseVersion, deleted: 0, updatedAt: 1, hash: 'hash-' + opId.slice(-4).padStart(8, 'x'), data: '1.AAAA' + opId.replace(/[^A-Za-z0-9]/g, ''), ...extra
});

describe('sync core (server): idempotency, conflicts, limits', () => {
  it('applies, deduplicates by opId, and versions records', () => {
    const s = new SyncStore();
    expect(s.push(SPACE, 'dev1', [op('op-000001', 'a', 0)])[0]).toMatchObject({ status: 'applied', version: 1 });
    expect(s.push(SPACE, 'dev1', [op('op-000001', 'a', 0)])[0]).toMatchObject({ status: 'duplicate', version: 1 });
    expect(s.pull(SPACE, 0).changes).toHaveLength(1);
    expect(s.stats(SPACE).records).toBe(1);
  });
  it('detects conflicts and never overwrites a newer version from another device', () => {
    const s = new SyncStore();
    s.push(SPACE, 'dev1', [op('op-a-0001', 'a', 0, { hash: 'hash-v1-aaaa' })]);
    s.push(SPACE, 'dev1', [op('op-a-0002', 'a', 1, { hash: 'hash-v2-aaaa', data: '1.V2' })]);
    const c = s.push(SPACE, 'dev2', [op('op-b-0001', 'a', 1, { hash: 'hash-stale-a', data: '1.STALE' })]);
    expect(c[0]).toMatchObject({ status: 'conflict', version: 2 });
    expect(c[0].change!.data).toBe('1.V2');
    expect(s.pull(SPACE, 0).changes[0].data).toBe('1.V2');
    // resending the conflicting op returns the conflict again (idempotent)
    expect(s.push(SPACE, 'dev2', [op('op-b-0001', 'a', 1, { hash: 'hash-stale-a' })])[0].status).toBe('conflict');
    // identical content (same keyed hash) is not a conflict
    expect(s.push(SPACE, 'dev2', [op('op-b-0002', 'a', 0, { hash: 'hash-v2-aaaa', data: '1.OTHERIV' })])[0]).toMatchObject({ status: 'applied', version: 2 });
    // same device with a stale base (lost response + local edit) is accepted
    expect(s.push(SPACE, 'dev1', [op('op-a-0003', 'a', 1, { hash: 'hash-v3-aaaa' })])[0]).toMatchObject({ status: 'applied', version: 3 });
    // invalid ops are rejected, valid ones in the same batch still apply
    const mixed = s.push(SPACE, 'dev1', [op('x', 'a', 0, { table: 'evil' }), op('op-a-0004', 'g', 0, { table: 'goals' })]);
    expect(mixed.map((m) => m.status)).toEqual(['rejected', 'applied']);
  });
  it('keeps sync spaces separate and can delete one', () => {
    const s = new SyncStore();
    const other = 'b'.repeat(64);
    s.push(SPACE, 'd', [op('op-s1-0001', 'x', 0)]);
    s.push(other, 'd', [op('op-s2-0001', 'x', 0)]);
    expect(s.pull(other, 0).changes).toHaveLength(1);
    s.deleteSpace(SPACE);
    expect(s.pull(SPACE, 0).changes).toHaveLength(0);
    expect(s.stats(SPACE).records).toBe(0);
    expect(s.pull(other, 0).changes).toHaveLength(1);
  });
  it('pull is cursor-based and paginated', () => {
    const s = new SyncStore();
    for (let i = 0; i < 25; i += 1) s.push(SPACE, 'd', [op('op-pg-' + String(i).padStart(4, '0'), 't' + i, 0, { table: 'transactions' })]);
    const p1 = s.pull(SPACE, 0, 10);
    expect(p1.changes).toHaveLength(10);
    expect(p1.more).toBe(true);
    const p3 = s.pull(SPACE, s.pull(SPACE, p1.cursor, 10).cursor, 10);
    expect(p3.changes).toHaveLength(5);
    expect(p3.more).toBe(false);
  });
  it('enforces payload size and per-space record caps', () => {
    const s = new SyncStore(':memory:', { ...DEFAULT_LIMITS, maxDataChars: 100, maxRecords: 2 });
    expect(s.push(SPACE, 'd', [op('op-big-0001', 'a', 0, { data: '1.' + 'A'.repeat(200) })])[0]).toMatchObject({ status: 'rejected', error: 'record too large' });
    const r = s.push(SPACE, 'd', [op('op-cap-0001', 'a', 0), op('op-cap-0002', 'b', 0), op('op-cap-0003', 'c', 0)]);
    expect(r.map((x) => x.status)).toEqual(['applied', 'applied', 'rejected']);
    expect(() => s.push(SPACE, 'd', new Array(DEFAULT_LIMITS.maxOpsPerPush + 1).fill(op('op-many-0001', 'a', 0)))).toThrow();
  });
  it('migrations are recorded (v1 plaintext tables are retired)', () => {
    const s = new SyncStore();
    expect(s.db.prepare('SELECT version FROM schema_migrations').all()).toHaveLength(2);
  });
});

describe('end-to-end encryption', () => {
  it('codes: random, checksummed, typo-tolerant formatting', async () => {
    const a = await generateCode();
    const b = await generateCode();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^([0-9A-Z]{4}-){6}[0-9A-Z]{4}$/);
    expect(await isValidCode(a)).toBe(true);
    expect(await isValidCode(a.toLowerCase().replace(/-/g, ' '))).toBe(true);
    const typo = a.slice(0, 2) + (a[2] === '7' ? '8' : '7') + a.slice(3);
    expect(await isValidCode(typo)).toBe(false);
    expect(normalizeCode('o0-il')).toBe('0011');
    expect(codeFromText('https://taraz.lmnop.dpdns.org/#join=' + a)).toBe(a);
    expect(formatCode(normalizeCode(a))).toBe(a);
  });
  it('encrypt/decrypt round trip; another code or a swapped record id cannot read it', async () => {
    const code = await generateCode();
    const k1 = await deriveKeys(code);
    const k1b = await deriveKeys(code.toLowerCase());
    expect(k1b.token).toBe(k1.token);
    expect(k1.spaceId).toBe(await spaceIdFromToken(k1.token));
    const rec = { id: 't1', amount: 123456, description: 'Rent', version: 3 };
    const data = await encryptRecord(k1, 'transactions', 't1', rec);
    expect(data).not.toContain('Rent');
    expect(data).not.toContain('123456');
    expect(await encryptRecord(k1, 'transactions', 't1', rec)).not.toBe(data); // random IV
    expect(await decryptRecord(k1, 'transactions', 't1', data)).toEqual(rec);
    const k2 = await deriveKeys(await generateCode());
    expect(k2.token).not.toBe(k1.token);
    await expect(decryptRecord(k2, 'transactions', 't1', data)).rejects.toThrow('decrypt_failed');
    await expect(decryptRecord(k1, 'transactions', 't2', data)).rejects.toThrow('decrypt_failed');
    // keyed content hash ignores bookkeeping, differs per space
    expect(await contentHash(k1, 'accounts', { id: 'a', name: 'x', version: 1, updatedAt: 5 })).toBe(await contentHash(k1, 'accounts', { name: 'x', id: 'a', version: 9, updatedAt: 7 }));
    expect(await contentHash(k1, 'accounts', { id: 'a', name: 'x' })).not.toBe(await contentHash(k2, 'accounts', { id: 'a', name: 'x' }));
    expect(contentKey({ b: 1, a: [2], version: 5 })).toBe(contentKey({ a: [2], b: 1, updatedAt: 3 }));
  });
});

describe('two devices syncing through the server with a sync code', () => {
  let server: Server;
  let store: SyncStore;
  let url = '';
  let online = true;
  let requests = 0;
  const net = (u: string, i?: RequestInit) => { requests += 1; return online ? fetch(u, i) : Promise.reject(new TypeError('Failed to fetch')); };

  beforeAll(async () => {
    store = new SyncStore();
    server = createApp(store, { ratePerMinute: 100_000 });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const bal = async (db: TarazDB) => computeBalances((await db.accounts.toArray()).filter((a) => !a.deleted), (await db.transactions.toArray()).filter((t) => !t.deleted));

  it('sync is off by default and nothing is sent', async () => {
    const d = await freshDb();
    const before = requests;
    await saveAccount(d, { name: 'Cash', openingBalance: 5 });
    expect((await getSyncSettings(d)).enabled).toBe(false);
    await expect(syncNow(d, net)).rejects.toMatchObject({ code: 'not_configured' });
    expect(requests).toBe(before);
    expect(await testConnection(url, net)).toBe(true);
  });

  it('create + join, offline queue, idempotency, conflicts, tombstones; server holds only ciphertext', async () => {
    const d1 = await freshDb();
    const A = await saveAccount(d1, { name: 'Mellat Bank', openingBalance: 1000 });
    const t1 = await saveTxn(d1, { type: 'expense', amount: 100, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-01-01', description: 'Groceries secret' });
    const code = await createSpace(d1, net, url);
    expect(await isValidCode(code)).toBe(true);
    expect(await d1.outbox.count()).toBe(0);

    // the server never sees names, amounts or descriptions
    const keys = await deriveKeys(code);
    const rows = store.db.prepare('SELECT * FROM e2e_records').all() as Array<Record<string, unknown>>;
    const dump = JSON.stringify(rows);
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.every((r) => r.space === keys.spaceId)).toBe(true);
    for (const secret of ['Mellat', 'Groceries', 'toman', 'Tester', 'food']) expect(dump).not.toContain(secret);
    expect(dump).not.toContain(normalizeCode(code));
    expect(dump).not.toContain(keys.token);

    // a different (valid) code reaches a different, empty space and cannot read space 1
    const wrong = await deriveKeys(await generateCode());
    const res = await fetch(`${url}/api/sync/pull?since=0`, { headers: { authorization: `Bearer ${wrong.token}` } });
    expect((await res.json()).changes).toHaveLength(0);
    const r1 = rows.find((r) => r.tbl === 'transactions')!;
    await expect(decryptRecord(wrong, 'transactions', String(r1.id), String(r1.data))).rejects.toThrow('decrypt_failed');
    expect(((await decryptRecord(keys, 'transactions', String(r1.id), String(r1.data))) as { description: string }).description).toBe('Groceries secret');
    // no token / malformed token
    expect((await fetch(`${url}/api/health`)).status).toBe(401);
    await expect(joinSpace(await freshDb(), code.slice(0, -1) + (code.endsWith('0') ? '1' : '0'), net, url)).rejects.toMatchObject({ code: 'bad_code' });

    // device 2 (fresh, only defaults) joins with the code and gets identical data
    const d2 = await freshDb();
    const j = await joinSpace(d2, code.toLowerCase(), net, url);
    expect(j.mode).toBe('replaced');
    expect((await bal(d2)).get(A.id)).toBe(900);
    expect((await d2.transactions.get(t1.id))!.description).toBe('Groceries secret');
    expect(await d2.conflicts.count()).toBe(0);

    // offline changes queue up and sync later
    online = false;
    const t2 = await saveTxn(d1, { type: 'expense', amount: 50, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-01-02' });
    await expect(syncNow(d1, net)).rejects.toMatchObject({ code: 'offline' });
    expect(await d1.outbox.count()).toBe(1);
    online = true;
    expect((await syncNow(d1, net)).pushed).toBe(1);
    expect((await syncNow(d1, net)).pushed).toBe(0); // nothing resent
    await syncNow(d2, net);
    expect((await d2.transactions.get(t2.id))!.amount).toBe(50);
    expect((await bal(d1)).get(A.id)).toBe(850);
    expect((await bal(d2)).get(A.id)).toBe(850);

    // both edit the same transaction offline -> conflict, nothing overwritten
    await saveTxn(d1, { ...(await d1.transactions.get(t1.id))!, amount: 150, description: 'device 1' });
    await saveTxn(d2, { ...(await d2.transactions.get(t1.id))!, amount: 175, description: 'device 2' });
    await syncNow(d1, net);
    const r2 = await syncNow(d2, net);
    expect(r2.conflicts).toBe(1);
    expect((await d2.transactions.get(t1.id))!.amount).toBe(150);
    const [c] = await d2.conflicts.toArray();
    expect((c.local as unknown as { amount: number }).amount).toBe(175);
    await resolveConflict(d2, c.id, 'mine');
    await syncNow(d2, net);
    await syncNow(d1, net);
    expect((await d1.transactions.get(t1.id))!.amount).toBe(175);
    expect((await bal(d1)).get(A.id)).toBe(775);
    expect((await bal(d2)).get(A.id)).toBe(775);

    // deletes travel as tombstones
    await deleteTxn(d1, t2.id);
    await syncNow(d1, net);
    await syncNow(d2, net);
    expect((await d2.transactions.get(t2.id))!.deleted).toBe(1);
    expect((await bal(d2)).get(A.id)).toBe(825);

    // a third device that already has its own data merges into the space
    const d3 = await freshDb();
    const B = await saveAccount(d3, { name: 'Wallet', openingBalance: 40 });
    const j3 = await joinSpace(d3, code, net, url);
    expect(j3.mode).toBe('merged');
    expect(await d3.conflicts.count()).toBe(0); // identical default categories/profile merge silently
    await syncNow(d1, net);
    expect((await bal(d1)).get(B.id)).toBe(40);
    expect((await bal(d3)).get(A.id)).toBe(825);
    expect((await getSettings(d1)).deviceId).not.toBe((await getSettings(d2)).deviceId);

    // leave + delete the space on the server
    await leaveSpace(d3, { deleteRemote: true }, net);
    expect((await getSyncSettings(d3)).code).toBe('');
    expect(store.stats(keys.spaceId).records).toBe(0);
    expect((await d3.accounts.get(B.id))!.name).toBe('Wallet'); // local data stays
  });

  it('debts and settlements sync end-to-end encrypted; the other device derives the same balances', async () => {
    const d1 = await freshDb();
    const A = await saveAccount(d1, { name: 'Card', openingBalance: 1000 });
    const debt = await saveDebt(d1, { kind: 'owed', person: 'Debtor secret', amount: 300, date: '2025-01-02', accountId: A.id, description: 'Loan secret' });
    await saveDebtPayment(d1, { debtId: debt.id, amount: 100, date: '2025-01-05', accountId: A.id });
    const code = await createSpace(d1, net, url);
    const dump = JSON.stringify(store.db.prepare("SELECT * FROM e2e_records WHERE tbl IN ('debts','debtPayments')").all());
    expect(dump).toContain('debtPayments');
    expect(dump).not.toContain('Debtor secret');
    expect(dump).not.toContain('Loan secret');
    const d2 = await freshDb();
    await joinSpace(d2, code, net, url);
    expect((await d2.debts.get(debt.id))!.person).toBe('Debtor secret');
    const withDebts = async (db: TarazDB) => computeBalances((await db.accounts.toArray()).filter((a) => !a.deleted), [
      ...(await db.transactions.toArray()).filter((t) => !t.deleted),
      ...debtMoves((await db.debts.toArray()).filter((x) => !x.deleted), (await db.debtPayments.toArray()).filter((x) => !x.deleted))
    ]);
    expect((await withDebts(d2)).get(A.id)).toBe(800);
    // settle on device 2, delete on device 1 after pulling: tombstones travel both ways
    await saveDebtPayment(d2, { debtId: debt.id, amount: 200, date: '2025-01-06' });
    await syncNow(d2, net);
    await syncNow(d1, net);
    expect((await d1.debtPayments.toArray()).filter((p) => !p.deleted)).toHaveLength(2);
    await deleteDebt(d1, debt.id);
    await syncNow(d1, net);
    await syncNow(d2, net);
    expect((await d2.debts.get(debt.id))!.deleted).toBe(1);
    expect((await d2.debtPayments.toArray()).every((p) => p.deleted === 1)).toBe(true);
    expect((await withDebts(d2)).get(A.id)).toBe(1000);
  });

  it('CORS allows the official app origins only, and rate limiting kicks in', async () => {
    const pre = (origin: string) => fetch(`${url}/api/sync/push`, { method: 'OPTIONS', headers: { origin } });
    for (const o of ['app://taraz', 'https://localhost', 'capacitor://localhost']) expect((await pre(o)).headers.get('access-control-allow-origin')).toBe(o);
    expect((await pre('https://evil.example')).headers.get('access-control-allow-origin')).toBeNull();
    const s2 = createApp(new SyncStore(), { ratePerMinute: 3 });
    await new Promise<void>((r) => s2.listen(0, '127.0.0.1', () => r()));
    const u2 = `http://127.0.0.1:${(s2.address() as AddressInfo).port}`;
    const k = await deriveKeys(await generateCode());
    const codes = [];
    for (let i = 0; i < 5; i += 1) codes.push((await fetch(`${u2}/api/health`, { headers: { authorization: `Bearer ${k.token}` } })).status);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    await new Promise<void>((r) => s2.close(() => r()));
  });
});
