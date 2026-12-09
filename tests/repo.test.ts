import { describe, expect, it } from 'vitest';
import { cat, freshDb } from './helpers';
import {
  AppError, convertCurrency, deleteAccount, deleteCategory, deleteTxn, getCurrency, saveAccount, saveCategory,
  saveTxn, setAccountArchived, addGoalEntry, saveGoal, deleteGoalEntry, allAmounts
} from '../src/db/repo';
import { computeBalances, totalBalance } from '../src/lib/ledger';
import type { TarazDB } from '../src/db/db';

async function balances(db: TarazDB) {
  const a = (await db.accounts.toArray()).filter((x) => !x.deleted);
  const t = (await db.transactions.toArray()).filter((x) => !x.deleted);
  return computeBalances(a, t);
}

describe('accounts + transactions through the database (atomic, derived)', () => {
  it('income, expense, transfer, edit and delete keep every balance consistent', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'Mellat', openingBalance: 1_000_000 });
    const B = await saveAccount(db, { name: 'Cash', openingBalance: 0, type: 'cash' });
    const inc = await saveTxn(db, { type: 'income', amount: 500_000, fromAccountId: '', toAccountId: A.id, categoryId: cat('salary'), date: '2025-03-01' });
    const exp = await saveTxn(db, { type: 'expense', amount: 200_000, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-03-02' });
    const tr = await saveTxn(db, { type: 'transfer', amount: 300_000, fromAccountId: A.id, toAccountId: B.id, categoryId: '', date: '2025-03-03' });
    let b = await balances(db);
    expect(b.get(A.id)).toBe(1_000_000);
    expect(b.get(B.id)).toBe(300_000);
    // edit the transfer amount
    await saveTxn(db, { ...tr, amount: 100_000 });
    b = await balances(db);
    expect([b.get(A.id), b.get(B.id)]).toEqual([1_200_000, 100_000]);
    // edit the transfer to an impossible amount -> blocked, nothing changes
    await expect(saveTxn(db, { ...tr, amount: 1_300_001 })).rejects.toMatchObject({ code: 'err_insufficient' });
    b = await balances(db);
    expect([b.get(A.id), b.get(B.id)]).toEqual([1_200_000, 100_000]);
    // edit expense into income (type change) on the same record
    await saveTxn(db, { ...exp, type: 'income', fromAccountId: '', toAccountId: A.id, categoryId: cat('gift') });
    b = await balances(db);
    expect(b.get(A.id)).toBe(1_600_000);
    // delete reverses (tombstone kept for history/sync)
    await deleteTxn(db, inc.id);
    b = await balances(db);
    expect(b.get(A.id)).toBe(1_100_000);
    expect((await db.transactions.get(inc.id))!.deleted).toBe(1);
    const accs = (await db.accounts.toArray()).filter((x) => !x.deleted);
    expect(totalBalance(accs, b)).toBe(1_200_000);
  });

  it('blocks deleting a used account; archive keeps history and leaves totals', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 100 });
    const B = await saveAccount(db, { name: 'B', openingBalance: 50 });
    await saveTxn(db, { type: 'expense', amount: 10, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-01-01' });
    await expect(deleteAccount(db, A.id)).rejects.toBeInstanceOf(AppError);
    await deleteAccount(db, B.id);
    expect((await db.accounts.get(B.id))!.deleted).toBe(1);
    await setAccountArchived(db, A.id, true);
    const accs = (await db.accounts.toArray()).filter((x) => !x.deleted);
    expect(totalBalance(accs, await balances(db))).toBe(0);
    await expect(saveTxn(db, { type: 'income', amount: 5, fromAccountId: '', toAccountId: A.id, categoryId: cat('salary'), date: '2025-01-02' })).rejects.toMatchObject({ code: 'err_account_archived' });
  });

  it('lowering an opening balance below what was spent is blocked', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 100 });
    await saveTxn(db, { type: 'expense', amount: 80, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-01-01' });
    await expect(saveAccount(db, { ...A, openingBalance: 50 })).rejects.toMatchObject({ code: 'err_insufficient' });
    await saveAccount(db, { ...A, openingBalance: 80 });
  });

  it('multiple accounts with many operations stay consistent with history', async () => {
    const db = await freshDb();
    const ids: string[] = [];
    for (let i = 0; i < 5; i += 1) ids.push((await saveAccount(db, { name: 'Acc ' + i, openingBalance: 1000 * (i + 1) })).id);
    let expected = [1000, 2000, 3000, 4000, 5000];
    for (let i = 0; i < 60; i += 1) {
      const from = i % 5, to = (i + 2) % 5;
      const amt = 10 + i;
      await saveTxn(db, { type: 'transfer', amount: amt, fromAccountId: ids[from], toAccountId: ids[to], categoryId: '', date: '2025-01-01' });
      expected[from] -= amt; expected[to] += amt;
    }
    const b = await balances(db);
    expect(ids.map((id) => b.get(id))).toEqual(expected);
    expect(expected.reduce((a, x) => a + x, 0)).toBe(15000);
  });

  it('custom categories: create, rename, delete only when unused; defaults cannot be deleted', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 100 });
    const c = await saveCategory(db, { kind: 'expense', name: 'Pets', icon: '🐾', color: '#ff0000' });
    const renamed = await saveCategory(db, { id: c.id, kind: 'expense', name: 'Pet care', color: '#00ff00' });
    expect(renamed.name).toBe('Pet care');
    const t = await saveTxn(db, { type: 'expense', amount: 5, fromAccountId: A.id, toAccountId: '', categoryId: c.id, date: '2025-01-01' });
    await expect(deleteCategory(db, c.id)).rejects.toMatchObject({ code: 'cat_in_use' });
    await deleteTxn(db, t.id);
    await deleteCategory(db, c.id);
    await expect(deleteCategory(db, cat('food'))).rejects.toMatchObject({ code: 'cat_default_nodelete' });
  });

  it('goals: contributions, withdrawals cannot exceed saved, never touch account balances', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 100 });
    const g = await saveGoal(db, { name: 'PS5', target: 1000 });
    await addGoalEntry(db, { goalId: g.id, kind: 'deposit', amount: 600, date: '2025-01-01' });
    const w = await addGoalEntry(db, { goalId: g.id, kind: 'withdraw', amount: 100, date: '2025-01-02' });
    await expect(addGoalEntry(db, { goalId: g.id, kind: 'withdraw', amount: 501, date: '2025-01-03' })).rejects.toMatchObject({ code: 'withdraw_too_much' });
    await deleteGoalEntry(db, w.id);
    expect((await balances(db)).get(A.id)).toBe(100);
  });
});

describe('explicit currency conversion', () => {
  it('×10 then ÷10 restores every amount exactly; blocked when not divisible', async () => {
    const db = await freshDb('toman');
    const A = await saveAccount(db, { name: 'A', openingBalance: 12_345 });
    await saveTxn(db, { type: 'expense', amount: 1_001, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-01-01' });
    const before = await allAmounts(db);
    await convertCurrency(db, 'toRial');
    expect(await getCurrency(db)).toBe('rial');
    expect(await allAmounts(db)).toEqual(before.map((v) => v * 10));
    expect((await balances(db)).get(A.id)).toBe((12_345 - 1_001) * 10);
    await convertCurrency(db, 'toToman');
    expect(await allAmounts(db)).toEqual(before);
    // a rial amount not divisible by 10 blocks ÷10
    await convertCurrency(db, 'toRial');
    await saveTxn(db, { type: 'expense', amount: 5, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-01-01' });
    await expect(convertCurrency(db, 'toToman')).rejects.toMatchObject({ code: 'convert_not_divisible' });
    expect(await getCurrency(db)).toBe('rial');
    expect((await db.backups.toArray()).some((b) => b.reason === 'before-convert')).toBe(true);
  });
});
