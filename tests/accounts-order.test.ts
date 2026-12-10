import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { z } from 'zod';
import { acc, cat, freshDb } from './helpers';
import {
  exportBackup, getSettings, importBackup, reorderAccounts, saveAccount, setAccountArchived, setDefaultAccount, updateSettings
} from '../src/db/repo';
import {
  compareAccounts, fillMissingOrder, initialOrder, moveItem, orderChanges, pickDefaultAccount, pickTransferPair, sortAccounts, sortForList
} from '../src/lib/accounts';
import { AccountSchema, parseBackup } from '../src/lib/backupSchema';
import { TarazDB } from '../src/db/db';

describe('card order (pure)', () => {
  it('sorts by order, then puts records without an order after them by creation date / name / id', () => {
    const list = [
      acc('x', 0, { createdAt: '2025-01-03' }),
      acc('b', 0, { order: 1 }),
      acc('a', 0, { order: 0 }),
      acc('y', 0, { createdAt: '2025-01-02' }),
      acc('z', 0, { createdAt: '2025-01-02', name: 'aaa' })
    ];
    expect(sortAccounts(list).map((a) => a.id)).toEqual(['a', 'b', 'z', 'y', 'x']);
    expect(compareAccounts(list[1], list[1])).toBe(0);
  });
  it('lists archived cards after active ones', () => {
    const list = [acc('a', 0, { order: 0, archived: 1 }), acc('b', 0, { order: 1 }), acc('c', 0, { order: 2 })];
    expect(sortForList(list).map((a) => a.id)).toEqual(['b', 'c', 'a']);
  });
  it('moves items and reports only changed positions', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
    const accounts = ['a', 'b', 'c', 'd'].map((id, order) => acc(id, 0, { order }));
    expect(orderChanges(accounts, ['a', 'c', 'b', 'd'])).toEqual([{ id: 'c', order: 1 }, { id: 'b', order: 2 }]);
  });
  it('default card: pinned (if active) else the top active card; transfers use the first two', () => {
    const list = [acc('a', 0, { order: 2 }), acc('b', 0, { order: 0, archived: 1 }), acc('c', 0, { order: 1 }), acc('d', 0, { order: 3 })];
    expect(pickDefaultAccount(list, '')).toBe('c');
    expect(pickDefaultAccount(list, 'd')).toBe('d');
    expect(pickDefaultAccount(list, 'b')).toBe('c'); // archived pin is ignored
    expect(pickDefaultAccount(list, 'gone')).toBe('c');
    expect(pickTransferPair(list, '')).toEqual(['c', 'a']);
    expect(pickTransferPair(list, 'd')).toEqual(['d', 'c']);
    expect(pickTransferPair([acc('only', 0)], '')).toEqual(['only', '']);
    expect(pickDefaultAccount([], '')).toBe('');
  });
  it('initial order puts the old default first; fillMissingOrder appends after existing orders', () => {
    const list = [acc('a', 0, { createdAt: '2025-01-01' }), acc('b', 0, { createdAt: '2025-01-02' }), acc('c', 0, { createdAt: '2025-01-03' })];
    expect([...initialOrder(list, 'c')]).toEqual([['c', 0], ['a', 1], ['b', 2]]);
    expect([...initialOrder(list, '')]).toEqual([['a', 0], ['b', 1], ['c', 2]]);
    const mixed = fillMissingOrder([acc('a', 0, { order: 4 }), acc('b', 0, { createdAt: '2025-02-01' }), acc('c', 0, { createdAt: '2025-01-01' })]);
    expect(mixed.map((a) => [a.id, a.order])).toEqual([['a', 4], ['b', 6], ['c', 5]]);
  });
});

describe('card order through the database', () => {
  it('new cards go to the end; reorder writes only moved cards and syncs them', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 0 });
    const B = await saveAccount(db, { name: 'B', openingBalance: 0 });
    const C = await saveAccount(db, { name: 'C', openingBalance: 0 });
    expect([A.order, B.order, C.order]).toEqual([0, 1, 2]);
    await db.outbox.clear();
    await reorderAccounts(db, [C.id, A.id, B.id]);
    const sorted = sortAccounts(await db.accounts.toArray());
    expect(sorted.map((a) => a.name)).toEqual(['C', 'A', 'B']);
    expect((await db.outbox.toArray()).map((o) => o.recordId).sort()).toEqual([A.id, B.id, C.id].sort());
    await db.outbox.clear();
    await reorderAccounts(db, [C.id, A.id, B.id]); // no change -> nothing written
    expect(await db.outbox.count()).toBe(0);
    // unknown / duplicate ids are ignored, missing ones keep their place after the listed ones
    await reorderAccounts(db, [B.id, B.id, 'nope']);
    expect(sortAccounts(await db.accounts.toArray()).map((a) => a.name)).toEqual(['B', 'C', 'A']);
    // editing a card keeps its position
    await saveAccount(db, { ...A, name: 'A2', openingBalance: 0 });
    expect(sortAccounts(await db.accounts.toArray()).map((a) => a.name)).toEqual(['B', 'C', 'A2']);
  });
  it('pinning a default card; archiving it unpins; archived cards cannot be pinned', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 0 });
    const B = await saveAccount(db, { name: 'B', openingBalance: 0 });
    expect(pickDefaultAccount(await db.accounts.toArray(), (await getSettings(db)).defaultAccountId)).toBe(A.id);
    await setDefaultAccount(db, B.id);
    expect(pickDefaultAccount(await db.accounts.toArray(), (await getSettings(db)).defaultAccountId)).toBe(B.id);
    await setAccountArchived(db, B.id, true);
    expect((await getSettings(db)).defaultAccountId).toBe('');
    await expect(setDefaultAccount(db, B.id)).rejects.toBeTruthy();
    await setDefaultAccount(db, '');
    expect((await getSettings(db)).defaultAccountId).toBe('');
  });
  it('setup no longer pins the first account: the form follows the card order', async () => {
    const db = await freshDb();
    expect((await getSettings(db)).defaultAccountId).toBe('');
  });
});

describe('backup compatibility of the order field', () => {
  it('exports order; an old backup (no order) gets one: old default first, default then follows the order', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 100, createdAt: '2025-01-01' } as never);
    const B = await saveAccount(db, { name: 'B', openingBalance: 100, createdAt: '2025-01-02' } as never);
    await reorderAccounts(db, [B.id, A.id]);
    const file = await exportBackup(db);
    expect(file.data.accounts.find((a) => a.id === B.id)!.order).toBe(0);
    // roundtrip keeps the order
    const db2 = await freshDb();
    await importBackup(db2, JSON.parse(JSON.stringify(file)));
    expect(sortAccounts(await db2.accounts.toArray()).map((a) => a.name)).toEqual(['B', 'A']);
    // simulate a 1.2.0 backup: no order field, default pinned to A
    const old = JSON.parse(JSON.stringify(file));
    for (const a of old.data.accounts) delete a.order;
    old.appVersion = '1.2.0';
    old.settings.defaultAccountId = A.id;
    expect(parseBackup(old).ok).toBe(true);
    const db3 = await freshDb();
    await importBackup(db3, old);
    const rows = await db3.accounts.toArray();
    expect(rows.every((a) => typeof a.order === 'number')).toBe(true);
    expect(sortAccounts(rows).map((a) => a.name)).toEqual(['A', 'B']);
    expect((await getSettings(db3)).defaultAccountId).toBe('');
  });
  it('schema: order optional, integer, not negative; unknown future fields are dropped (old apps behave the same)', () => {
    const base = acc('a', 0);
    expect(AccountSchema.safeParse(base).success).toBe(true);
    expect(AccountSchema.safeParse({ ...base, order: 3 }).success).toBe(true);
    expect(AccountSchema.safeParse({ ...base, order: -1 }).success).toBe(false);
    expect(AccountSchema.safeParse({ ...base, order: 1.5 }).success).toBe(false);
    // app 1.2.0 validated accounts with the same schema minus `order`: a 1.3.0 record still passes there
    const { order: _drop, ...v120Shape } = AccountSchema.shape;
    void _drop;
    const v120 = z.object(v120Shape).safeParse({ ...base, order: 7 });
    expect(v120.success).toBe(true);
    expect(v120.success && 'order' in v120.data).toBe(false);
  });
});

describe('Dexie migration v1 -> v2 (additive, keeps every record)', () => {
  it('upgrades a database created by app 1.2.0 without losing data and without queueing sync ops', async () => {
    const name = 'migrate-' + Math.random();
    const v1 = new Dexie(name);
    v1.version(1).stores({
      profile: 'id', accounts: 'id, deleted, archived', categories: 'id, kind, deleted',
      transactions: 'id, date, type, fromAccountId, toAccountId, categoryId, recurringId, deleted', budgets: 'id, deleted',
      recurring: 'id, nextDate, deleted', goals: 'id, deleted', goalEntries: 'id, goalId, deleted', images: 'id', meta: 'key',
      outbox: 'key, opId, createdAt', conflicts: 'id, recordId', syncLog: '++id, at', backups: 'id, createdAt'
    });
    await v1.open();
    const accounts = [
      acc('card-1', 500, { createdAt: '2025-01-01', updatedAt: 11 }),
      acc('card-2', 900, { createdAt: '2025-01-05', updatedAt: 12 }),
      acc('card-3', 0, { createdAt: '2025-01-03', updatedAt: 13, archived: 1 })
    ];
    await v1.table('profile').put({ id: 'profile', version: 3, updatedAt: 1, deleted: 0, currency: 'toman' });
    await v1.table('accounts').bulkPut(accounts);
    await v1.table('transactions').put({ id: 't1', version: 1, updatedAt: 5, deleted: 0, type: 'expense', amount: 100, fromAccountId: 'card-2', toAccountId: '', categoryId: cat('food'), description: 'x', note: '', tags: [], date: '2025-02-01', createdAt: 1, recurringId: '' });
    await v1.table('meta').put({ key: 'settings', value: { lang: 'fa', userName: 'Sepehr', onboarded: true, defaultAccountId: 'card-2', deviceId: 'dev' } });
    await v1.table('meta').put({ key: 'sync', value: { enabled: true, code: 'abc', cursor: 42 } });
    await v1.table('backups').put({ id: 'bk', createdAt: 1, reason: 'auto', size: 2, counts: { accounts: 3, transactions: 1 }, json: '{}' });
    v1.close();

    const db = new TarazDB(name);
    await db.open();
    expect(db.verno).toBe(3); // v3 (1.4.0) runs right after v2
    const rows = await db.accounts.toArray();
    expect(rows).toHaveLength(3);
    // old default first, then by creation date; nothing else in the records changed
    expect(sortAccounts(rows).map((a) => a.id)).toEqual(['card-2', 'card-1', 'card-3']);
    for (const a of accounts) {
      const r = rows.find((x) => x.id === a.id)!;
      expect({ ...r, order: undefined }).toEqual({ ...a, order: undefined });
    }
    expect(await db.transactions.get('t1')).toMatchObject({ amount: 100, fromAccountId: 'card-2' });
    expect((await db.profile.get('profile'))?.currency).toBe('toman');
    expect(await db.backups.count()).toBe(1);
    expect(await db.outbox.count()).toBe(0); // no sync conflicts when two devices upgrade
    const s = await getSettings(db);
    expect(s).toMatchObject({ userName: 'Sepehr', onboarded: true, deviceId: 'dev', defaultAccountId: '' });
    expect((await db.meta.get('sync'))?.value).toMatchObject({ code: 'abc', cursor: 0 }); // v3 restarts the pull once (see debts.test.ts)
    // new index works
    expect((await db.accounts.orderBy('order').toArray()).map((a) => a.id)).toEqual(['card-2', 'card-1', 'card-3']);
    // the add-expense form now preselects the card that used to be the default
    expect(pickDefaultAccount(rows, s.defaultAccountId)).toBe('card-2');
    await updateSettings(db, { lang: 'en' });
    db.close();
    // opening again does not re-run anything
    const again = new TarazDB(name);
    await again.open();
    expect(sortAccounts(await again.accounts.toArray()).map((a) => a.id)).toEqual(['card-2', 'card-1', 'card-3']);
    again.close();
  });
  it('upgrades an empty v1 database', async () => {
    const name = 'migrate-empty-' + Math.random();
    const v1 = new Dexie(name);
    v1.version(1).stores({ profile: 'id', accounts: 'id, deleted, archived', meta: 'key' });
    await v1.open();
    v1.close();
    const db = new TarazDB(name);
    await db.open();
    expect(db.verno).toBe(3); // v3 (1.4.0) runs right after v2
    expect(await db.accounts.count()).toBe(0);
    db.close();
  });
});
