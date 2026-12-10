import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { z } from 'zod';
import { acc, cat, freshDb } from './helpers';
import {
  convertCurrency, deleteAccount, deleteDebt, deleteDebtPayment, deleteTxn, exportBackup, getSyncSettings, importBackup, renamePerson,
  saveAccount, saveBudget, saveDebt, saveDebtPayment, saveTxn, setAccountArchived
} from '../src/db/repo';
import { TarazDB } from '../src/db/db';
import {
  debtMoves, debtPaid, debtRemaining, debtStatus, debtTotals, isDueSoon, isOverdue, moveDirection, peopleNames, peopleSummary, personKey, sortDebts, suggestPeople
} from '../src/lib/debts';
import { computeBalances, periodTotals } from '../src/lib/ledger';
import { monthOverMonth, series, summarize, balanceHistory } from '../src/lib/reports';
import { budgetStatus } from '../src/lib/budget';
import { BackupSchema, DebtSchema, isValidSyncRecord, parseBackup } from '../src/lib/backupSchema';
import { TABLES } from '../server/src/core';
import { SYNC_TABLES, type Debt, type DebtPayment } from '../src/lib/types';

const debt = (p: Partial<Debt> & Pick<Debt, 'id' | 'kind' | 'amount'>): Debt => ({
  version: 0, updatedAt: 0, deleted: 0, person: 'Ali', description: '', date: '2025-03-01', dueDate: '', note: '', accountId: '', createdAt: 1, ...p
});
const pay = (p: Partial<DebtPayment> & Pick<DebtPayment, 'id' | 'debtId' | 'amount'>): DebtPayment => ({
  version: 0, updatedAt: 0, deleted: 0, date: '2025-03-05', note: '', accountId: '', createdAt: 2, ...p
});

async function balances(db: TarazDB) {
  const live = <T extends { deleted: 0 | 1 }>(r: T[]) => r.filter((x) => !x.deleted);
  const [a, t, d, p] = await Promise.all([db.accounts.toArray(), db.transactions.toArray(), db.debts.toArray(), db.debtPayments.toArray()]);
  return computeBalances(live(a), [...live(t), ...debtMoves(live(d), live(p))]);
}

describe('debts (pure): remaining is always derived', () => {
  it('remaining = amount − live payments; status, overdue, due soon', () => {
    const d = debt({ id: 'd1', kind: 'owe', amount: 1000, dueDate: '2025-04-01' });
    const ps = [pay({ id: 'p1', debtId: 'd1', amount: 300 }), pay({ id: 'p2', debtId: 'd1', amount: 200, deleted: 1 }), pay({ id: 'p3', debtId: 'other', amount: 999 })];
    expect(debtPaid(ps, 'd1')).toBe(300);
    expect(debtRemaining(d, ps)).toBe(700);
    expect(debtRemaining(d, ps, 'p1')).toBe(1000);
    expect(debtStatus(d, ps)).toBe('open');
    expect(isOverdue(d, ps, '2025-04-02')).toBe(true);
    expect(isOverdue(d, ps, '2025-04-01')).toBe(false);
    expect(isDueSoon(d, ps, '2025-03-28', '2025-04-04')).toBe(true);
    const full = [...ps, pay({ id: 'p4', debtId: 'd1', amount: 700 })];
    expect(debtRemaining(d, full)).toBe(0);
    expect(debtStatus(d, full)).toBe('settled');
    expect(isOverdue(d, full, '2026-01-01')).toBe(false);
    // a sync merge can overpay: remaining never goes below zero
    expect(debtRemaining(d, [...full, pay({ id: 'p5', debtId: 'd1', amount: 50 })])).toBe(0);
  });
  it('totals, per-person summary, names and suggestions (Persian ی/ي and ک/ك are the same person)', () => {
    const ds = [
      debt({ id: 'a', kind: 'owe', amount: 500, person: 'علي', createdAt: 1, dueDate: '2025-03-10' }),
      debt({ id: 'b', kind: 'owed', amount: 800, person: 'علی ', createdAt: 5 }),
      debt({ id: 'c', kind: 'owed', amount: 100, person: 'Kian', createdAt: 3 }),
      debt({ id: 'e', kind: 'owed', amount: 100, person: 'Kian', createdAt: 4, deleted: 1 })
    ];
    const ps = [pay({ id: 'x', debtId: 'b', amount: 300 }), pay({ id: 'y', debtId: 'c', amount: 100 })];
    expect(personKey('علي  ')).toBe(personKey('علی'));
    expect(personKey('كيان')).toBe(personKey('کیان'));
    expect(debtTotals(ds, ps, '2025-03-20')).toEqual({ owe: 500, owed: 500, net: 0, openOwe: 1, openOwed: 1, overdue: 1 });
    const people = peopleSummary(ds, ps, '2025-03-20');
    expect(people).toHaveLength(2);
    expect(people[0]).toMatchObject({ name: 'علی ', owe: 500, owed: 500, net: 0, open: 2, total: 2, overdue: 1, nextDue: '2025-03-10' });
    expect(people[1]).toMatchObject({ name: 'Kian', open: 0, total: 1 });
    expect(peopleNames(ds)).toEqual(['علی ', 'Kian']);
    expect(suggestPeople(['Kian', 'Ali Karimi', 'Bahar'], 'ka')).toEqual(['Ali Karimi']);
    expect(suggestPeople(['Kian', 'Kiana'], 'kian')).toEqual(['Kiana']);
    expect(suggestPeople(['Kian', 'Bahar'], '')).toEqual(['Kian', 'Bahar']);
  });
  it('sorts open items by due date (overdue first), undated after, settled last', () => {
    const ds = [
      debt({ id: 'settled', kind: 'owe', amount: 10, dueDate: '2025-01-01' }),
      debt({ id: 'nodue', kind: 'owe', amount: 10, date: '2025-03-09' }),
      debt({ id: 'late', kind: 'owe', amount: 10, dueDate: '2025-05-01' }),
      debt({ id: 'early', kind: 'owed', amount: 10, dueDate: '2025-03-15' })
    ];
    const ps = [pay({ id: 'p', debtId: 'settled', amount: 10 })];
    expect(sortDebts(ds, ps).map((d) => d.id)).toEqual(['early', 'late', 'nodue', 'settled']);
  });
  it('movement directions: lending/repaying takes money out, borrowing/receiving brings it in', () => {
    expect(moveDirection('owed', 'open')).toBe('out');
    expect(moveDirection('owe', 'open')).toBe('in');
    expect(moveDirection('owe', 'payment')).toBe('out');
    expect(moveDirection('owed', 'payment')).toBe('in');
    const ds = [debt({ id: 'l', kind: 'owed', amount: 400, accountId: 'A' }), debt({ id: 'r', kind: 'owe', amount: 300 })];
    const ps = [pay({ id: 'p1', debtId: 'l', amount: 100, accountId: 'A' }), pay({ id: 'p2', debtId: 'r', amount: 50, accountId: 'A' }), pay({ id: 'p3', debtId: 'gone', amount: 5, accountId: 'A' })];
    const moves = debtMoves(ds, ps);
    expect(moves).toHaveLength(3); // the record-only debt has no movement; the orphan payment is ignored
    expect(computeBalances([acc('A', 1000)], moves).get('A')).toBe(1000 - 400 + 100 - 50);
  });
});

describe('debts through the database', () => {
  it('linked debts change account balances, record-only ones do not', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'Card', openingBalance: 1000 });
    const lent = await saveDebt(db, { kind: 'owed', person: 'Ali', amount: 400, date: '2025-03-01', accountId: A.id, description: 'laptop' });
    expect((await balances(db)).get(A.id)).toBe(600);
    await saveDebt(db, { kind: 'owe', person: 'Sara', amount: 250, date: '2025-03-02', accountId: A.id });
    expect((await balances(db)).get(A.id)).toBe(850);
    await saveDebt(db, { kind: 'owe', person: 'Reza', amount: 5000, date: '2025-03-02' }); // only a record
    expect((await balances(db)).get(A.id)).toBe(850);
    // partial receipt into the card, then the rest without an account
    await saveDebtPayment(db, { debtId: lent.id, amount: 150, date: '2025-03-10', accountId: A.id });
    expect((await balances(db)).get(A.id)).toBe(1000);
    await saveDebtPayment(db, { debtId: lent.id, amount: 250, date: '2025-03-11' });
    expect(debtRemaining(lent, await db.debtPayments.toArray())).toBe(0);
    expect((await balances(db)).get(A.id)).toBe(1000);
    // the whole debt is synced: debts + payments are queued in the outbox
    const ops = await db.outbox.toArray();
    expect(ops.filter((o) => o.table === 'debts')).toHaveLength(3);
    expect(ops.filter((o) => o.table === 'debtPayments')).toHaveLength(2);
  });
  it('rejects overpaying (new and edited payments) and editing the amount below what is settled', async () => {
    const db = await freshDb();
    const d = await saveDebt(db, { kind: 'owe', person: 'Ali', amount: 1000, date: '2025-03-01' });
    const p1 = await saveDebtPayment(db, { debtId: d.id, amount: 600, date: '2025-03-02' });
    await expect(saveDebtPayment(db, { debtId: d.id, amount: 401, date: '2025-03-03' })).rejects.toMatchObject({ code: 'err_overpay', params: { v: 400 } });
    await saveDebtPayment(db, { debtId: d.id, amount: 400, date: '2025-03-03' });
    await expect(saveDebtPayment(db, { debtId: d.id, amount: 1, date: '2025-03-04' })).rejects.toMatchObject({ code: 'err_overpay', params: { v: 0 } });
    // editing a payment: its own amount is excluded from the paid total
    await expect(saveDebtPayment(db, { id: p1.id, debtId: d.id, amount: 601, date: '2025-03-02' })).rejects.toMatchObject({ code: 'err_overpay' });
    await saveDebtPayment(db, { id: p1.id, debtId: d.id, amount: 500, date: '2025-03-02' });
    await expect(saveDebt(db, { ...d, amount: 899 })).rejects.toMatchObject({ code: 'err_debt_below_paid', params: { v: 900 } });
    await saveDebt(db, { ...d, amount: 900 });
    expect(debtStatus((await db.debts.get(d.id))!, await db.debtPayments.toArray())).toBe('settled');
    // other validation
    await expect(saveDebtPayment(db, { debtId: d.id, amount: 0, date: '2025-03-02' })).rejects.toMatchObject({ code: 'err_amount' });
    await expect(saveDebt(db, { kind: 'owe', person: '  ', amount: 10, date: '2025-03-01' })).rejects.toMatchObject({ code: 'err_person' });
    await expect(saveDebt(db, { kind: 'owe', person: 'A', amount: 10.5, date: '2025-03-01' })).rejects.toMatchObject({ code: 'err_amount' });
    await expect(saveDebt(db, { kind: 'owe', person: 'A', amount: 10, date: '2025-03-05', dueDate: '2025-03-01' })).rejects.toMatchObject({ code: 'err_due_before_date' });
    const d2 = await saveDebt(db, { kind: 'owe', person: 'A', amount: 10, date: '2025-03-05' });
    await expect(saveDebtPayment(db, { debtId: d2.id, amount: 5, date: '2025-03-04' })).rejects.toMatchObject({ code: 'err_payment_before_debt' });
    await saveDebtPayment(db, { debtId: d2.id, amount: 5, date: '2025-03-06' });
    await expect(saveDebt(db, { ...d2, date: '2025-03-07' })).rejects.toMatchObject({ code: 'err_debt_date_after_payment' });
  });
  it('respects the no-negative rule for every movement, edit and delete (atomic: nothing written on failure)', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'Card', openingBalance: 300 });
    await expect(saveDebt(db, { kind: 'owed', person: 'Ali', amount: 301, date: '2025-03-01', accountId: A.id })).rejects.toMatchObject({ code: 'err_insufficient' });
    expect(await db.debts.count()).toBe(0);
    // borrowed 500 into the card, spent 700 -> deleting the borrowing would leave the card negative
    const borrowed = await saveDebt(db, { kind: 'owe', person: 'Sara', amount: 500, date: '2025-03-01', accountId: A.id });
    const spend = await saveTxn(db, { type: 'expense', amount: 700, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-03-02' });
    expect((await balances(db)).get(A.id)).toBe(100);
    await expect(deleteDebt(db, borrowed.id)).rejects.toMatchObject({ code: 'err_insufficient' });
    await expect(saveDebt(db, { ...borrowed, amount: 300 })).rejects.toMatchObject({ code: 'err_insufficient' });
    await expect(saveDebt(db, { ...borrowed, accountId: '' })).rejects.toMatchObject({ code: 'err_insufficient' });
    // a normal expense now also sees the debt money
    await expect(saveTxn(db, { type: 'expense', amount: 101, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-03-03' })).rejects.toMatchObject({ code: 'err_insufficient' });
    // paying back 200 from the card is more than its 100
    await expect(saveDebtPayment(db, { debtId: borrowed.id, amount: 200, date: '2025-03-04', accountId: A.id })).rejects.toMatchObject({ code: 'err_insufficient' });
    await saveDebtPayment(db, { debtId: borrowed.id, amount: 200, date: '2025-03-04' }); // paid in cash, not via the card
    // flipping the kind would turn +500 into −500 and the cash payment does not move money
    await expect(saveDebt(db, { ...borrowed, kind: 'owed' })).rejects.toMatchObject({ code: 'err_insufficient' });
    await deleteTxn(db, spend.id);
    // lent 400 from the card, received 100 back into it; deleting that receipt is fine while the card covers it
    const B = await saveAccount(db, { name: 'B', openingBalance: 400 });
    const lent = await saveDebt(db, { kind: 'owed', person: 'Kian', amount: 400, date: '2025-03-05', accountId: B.id });
    const back = await saveDebtPayment(db, { debtId: lent.id, amount: 100, date: '2025-03-06', accountId: B.id });
    await saveTxn(db, { type: 'expense', amount: 100, fromAccountId: B.id, toAccountId: '', categoryId: cat('food'), date: '2025-03-07' });
    await expect(deleteDebtPayment(db, back.id)).rejects.toMatchObject({ code: 'err_insufficient' });
    // deleting the lending debt with its payment gives B its 400 − 100 back: allowed
    await deleteDebt(db, lent.id);
    expect((await balances(db)).get(B.id)).toBe(300);
    expect((await db.debtPayments.get(back.id))!.deleted).toBe(1);
    // an account used by a debt cannot be deleted, archived accounts can't take new movements
    await expect(deleteAccount(db, A.id)).rejects.toMatchObject({ code: 'err_in_use' });
    const C = await saveAccount(db, { name: 'C', openingBalance: 50 });
    await setAccountArchived(db, C.id, true);
    await expect(saveDebt(db, { kind: 'owe', person: 'X', amount: 5, date: '2025-03-01', accountId: C.id })).rejects.toMatchObject({ code: 'err_account_archived' });
    await expect(saveDebt(db, { kind: 'owe', person: 'X', amount: 5, date: '2025-03-01', accountId: 'missing' })).rejects.toMatchObject({ code: 'err_account_missing' });
  });
  it('renames a person on every record atomically', async () => {
    const db = await freshDb();
    await saveDebt(db, { kind: 'owe', person: 'علي', amount: 10, date: '2025-03-01' });
    await saveDebt(db, { kind: 'owed', person: 'علی', amount: 20, date: '2025-03-01' });
    await saveDebt(db, { kind: 'owed', person: 'Sara', amount: 20, date: '2025-03-01' });
    expect(await renamePerson(db, 'علی', 'علی رضایی')).toBe(2);
    expect((await db.debts.toArray()).map((d) => d.person).sort()).toEqual(['Sara', 'علی رضایی', 'علی رضایی']);
    await expect(renamePerson(db, 'Sara', ' ')).rejects.toMatchObject({ code: 'err_person' });
  });
});

describe('reports, budgets and dashboard totals never count debt movements', () => {
  it('income/expense are identical with and without debt movements; balances include them', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'Card', openingBalance: 1000 });
    await saveTxn(db, { type: 'income', amount: 500, fromAccountId: '', toAccountId: A.id, categoryId: cat('salary'), date: '2025-03-01' });
    await saveTxn(db, { type: 'expense', amount: 200, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-03-02' });
    const d = await saveDebt(db, { kind: 'owed', person: 'Ali', amount: 300, date: '2025-03-03', accountId: A.id });
    await saveDebtPayment(db, { debtId: d.id, amount: 100, date: '2025-03-04', accountId: A.id });
    await saveDebt(db, { kind: 'owe', person: 'Sara', amount: 700, date: '2025-03-05', accountId: A.id });
    const budget = await saveBudget(db, { name: 'Food', amount: 1000, categoryIds: [cat('food')], period: 'monthly', startDate: '2025-01-01', endDate: '', rollover: false });
    const txns = (await db.transactions.toArray()).filter((t) => !t.deleted);
    const moves = debtMoves(await db.debts.toArray(), await db.debtPayments.toArray());
    expect(moves).toHaveLength(3);
    expect(moves.every((m) => m.type === 'transfer' && (!m.fromAccountId || !m.toAccountId) && !m.categoryId)).toBe(true);
    const ledger = [...txns, ...moves];
    const f = { from: '2025-03-01', to: '2025-03-31' };
    for (const list of [txns, ledger]) {
      const s = summarize(list, f, 'gregorian');
      expect([s.income, s.expense, s.net]).toEqual([500, 200, 300]);
      expect(periodTotals(list, f.from, f.to)).toEqual({ income: 500, expense: 200, net: 300 });
      expect(budgetStatus(budget, list, '2025-03-15', { cal: 'gregorian', weekStart: 6 }).spent).toBe(200);
      expect(series(list, 'm', '2025-03-20', 'gregorian').at(-1)).toMatchObject({ income: 500, expense: 200 });
      expect(monthOverMonth(list, '2025-03-20', 'gregorian')).toEqual(monthOverMonth(txns, '2025-03-20', 'gregorian'));
    }
    // only the stored transactions are ever passed to reports; the ledger only moves balances
    expect(computeBalances([(await db.accounts.get(A.id))!], ledger).get(A.id)).toBe(1000 + 500 - 200 - 300 + 100 + 700);
    const hist = balanceHistory([(await db.accounts.get(A.id))!], ledger, null, '2025-03-01', '2025-03-31', 'gregorian');
    expect(hist.at(-1)!.balance).toBe(1800);
  });
  it('currency conversion converts debts and payments too', async () => {
    const db = await freshDb('toman');
    const A = await saveAccount(db, { name: 'Card', openingBalance: 1000 });
    const d = await saveDebt(db, { kind: 'owed', person: 'Ali', amount: 300, date: '2025-03-03', accountId: A.id });
    await saveDebtPayment(db, { debtId: d.id, amount: 120, date: '2025-03-04', accountId: A.id });
    await convertCurrency(db, 'toRial');
    expect((await db.debts.get(d.id))!.amount).toBe(3000);
    expect((await db.debtPayments.toArray())[0].amount).toBe(1200);
    expect((await balances(db)).get(A.id)).toBe(8200);
  });
});

describe('backup, restore and sync of debts', () => {
  it('round-trips debts and settlements; balances are identical after restore', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'Card', openingBalance: 1000 });
    const d = await saveDebt(db, { kind: 'owed', person: 'علی', amount: 300, date: '2025-03-03', dueDate: '2025-04-01', accountId: A.id, description: 'لپ‌تاپ', note: 'n' });
    await saveDebtPayment(db, { debtId: d.id, amount: 100, date: '2025-03-04', accountId: A.id, note: 'نقد' });
    const del = await saveDebt(db, { kind: 'owe', person: 'X', amount: 5, date: '2025-03-03' });
    await deleteDebt(db, del.id);
    const file = JSON.parse(JSON.stringify(await exportBackup(db)));
    expect(file.data.debts).toHaveLength(2); // tombstones travel too (sync history)
    expect(file.data.debtPayments).toHaveLength(1);
    expect(parseBackup(file).ok).toBe(true);
    const db2 = await freshDb();
    await importBackup(db2, file);
    const again = await exportBackup(db2);
    expect(again.data.debts).toEqual(file.data.debts);
    expect(again.data.debtPayments).toEqual(file.data.debtPayments);
    expect((await balances(db2)).get(A.id)).toBe(800);
    expect((await db2.outbox.toArray()).filter((o) => o.table === 'debts' || o.table === 'debtPayments')).toHaveLength(3);
  });
  it('older backups (no debt tables) still import; 1.3.0 ignores the new tables of a 1.4.0 backup', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'Card', openingBalance: 1000 });
    await saveDebt(db, { kind: 'owe', person: 'Ali', amount: 300, date: '2025-03-03' });
    const file = JSON.parse(JSON.stringify(await exportBackup(db)));
    const old = structuredClone(file);
    delete old.data.debts;
    delete old.data.debtPayments;
    old.appVersion = '1.3.0';
    const parsed = parseBackup(old);
    expect(parsed.ok && parsed.backup.data.debts).toEqual([]);
    const db2 = await freshDb();
    await expect(importBackup(db2, old)).resolves.toEqual({ accounts: 1, transactions: 0 });
    expect(await db2.debts.count()).toBe(0);
    expect((await db2.accounts.get(A.id))!.name).toBe('Card');
    // app 1.3.0 validated `data` with the same schema minus the new keys: it accepts and drops them
    const { debts: _a, debtPayments: _b, ...v130Data } = (BackupSchema.shape.data as z.ZodObject<z.ZodRawShape>).shape;
    void _a; void _b;
    const v130 = BackupSchema.extend({ data: z.object(v130Data) }).safeParse(file);
    expect(v130.success).toBe(true);
    expect(v130.success && 'debts' in (v130.data.data as object)).toBe(false);
  });
  it('rejects broken debt references in a backup', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'Card', openingBalance: 1000 });
    const d = await saveDebt(db, { kind: 'owed', person: 'Ali', amount: 300, date: '2025-03-03', accountId: A.id });
    await saveDebtPayment(db, { debtId: d.id, amount: 100, date: '2025-03-04' });
    const good = JSON.parse(JSON.stringify(await exportBackup(db)));
    const b1 = structuredClone(good); b1.data.debtPayments[0].debtId = 'missing';
    const b2 = structuredClone(good); b2.data.debts[0].accountId = 'missing';
    const b3 = structuredClone(good); b3.data.debts[0].kind = 'loan';
    const b4 = structuredClone(good); b4.data.debts[0].amount = 1.5;
    for (const b of [b1, b2, b3, b4]) expect(parseBackup(b).ok).toBe(false);
  });
  it('sync knows the new tables (client and server) and validates decrypted debt records', () => {
    expect(SYNC_TABLES).toContain('debts');
    expect(SYNC_TABLES).toContain('debtPayments');
    expect([...TABLES].sort()).toEqual([...SYNC_TABLES].sort());
    const d = debt({ id: 'd', kind: 'owe', amount: 10 });
    expect(isValidSyncRecord('debts', d)).toBe(true);
    expect(isValidSyncRecord('debts', { ...d, kind: 'x' })).toBe(false);
    expect(isValidSyncRecord('debtPayments', pay({ id: 'p', debtId: 'd', amount: 5 }))).toBe(true);
    expect(isValidSyncRecord('debtPayments', { id: 'p', version: 1, updatedAt: 1, deleted: 1 })).toBe(true);
    expect(DebtSchema.safeParse({ ...d, person: '   ' }).success).toBe(false);
  });
});

const V1 = {
  profile: 'id', accounts: 'id, deleted, archived', categories: 'id, kind, deleted',
  transactions: 'id, date, type, fromAccountId, toAccountId, categoryId, recurringId, deleted', budgets: 'id, deleted',
  recurring: 'id, nextDate, deleted', goals: 'id, deleted', goalEntries: 'id, goalId, deleted', images: 'id', meta: 'key',
  outbox: 'key, opId, createdAt', conflicts: 'id, recordId', syncLog: '++id, at', backups: 'id, createdAt'
};

describe('Dexie migration v2 -> v3 (additive: new debt tables)', () => {
  it('upgrades a real 1.3.0 database without touching data; resets the sync cursor once', async () => {
    const name = 'migrate-v3-' + Math.random();
    const v2 = new Dexie(name);
    v2.version(1).stores(V1);
    v2.version(2).stores({ accounts: 'id, deleted, archived, order' });
    await v2.open();
    const accounts = [acc('card-1', 500, { order: 0, updatedAt: 11 }), acc('card-2', 900, { order: 1, updatedAt: 12 })];
    await v2.table('profile').put({ id: 'profile', version: 3, updatedAt: 1, deleted: 0, currency: 'toman' });
    await v2.table('accounts').bulkPut(accounts);
    const t1 = { id: 't1', version: 1, updatedAt: 5, deleted: 0, type: 'expense', amount: 100, fromAccountId: 'card-2', toAccountId: '', categoryId: cat('food'), description: 'x', note: '', tags: [], date: '2025-02-01', createdAt: 1, recurringId: '' };
    await v2.table('transactions').put(t1);
    await v2.table('meta').put({ key: 'settings', value: { lang: 'fa', userName: 'Sepehr', onboarded: true, deviceId: 'dev' } });
    await v2.table('meta').put({ key: 'sync', value: { enabled: true, code: 'abc', cursor: 42, url: '' } });
    await v2.table('backups').put({ id: 'bk', createdAt: 1, reason: 'auto', size: 2, counts: { accounts: 2, transactions: 1 }, json: '{}' });
    v2.close();

    const db = new TarazDB(name);
    await db.open();
    expect(db.verno).toBe(3);
    expect(await db.accounts.toArray()).toEqual(accounts);
    expect(await db.transactions.get('t1')).toEqual(t1);
    expect(await db.backups.count()).toBe(1);
    expect(await db.outbox.count()).toBe(0);
    expect(await db.debts.count()).toBe(0);
    // everything else of the sync settings stays; the cursor starts over so skipped debt records are pulled
    expect(await getSyncSettings(db)).toMatchObject({ enabled: true, code: 'abc', cursor: 0 });
    expect((await db.meta.get('settings'))?.value).toMatchObject({ userName: 'Sepehr', deviceId: 'dev' });
    // the new tables and indexes work
    await saveDebt(db, { kind: 'owed', person: 'Ali', amount: 200, date: '2025-03-01', dueDate: '2025-04-01', accountId: 'card-1' });
    expect(await db.debts.where('dueDate').below('2025-05-01').count()).toBe(1);
    expect((await balances(db)).get('card-1')).toBe(300);
    db.close();
    // opening again does not reset the cursor again
    const again = new TarazDB(name);
    await again.open();
    await again.meta.put({ key: 'sync', value: { ...(await getSyncSettings(again)), cursor: 7 } });
    again.close();
    const third = new TarazDB(name);
    await third.open();
    expect((await getSyncSettings(third)).cursor).toBe(7);
    third.close();
  });
  it('upgrades straight from a 1.2.0 (v1) database', async () => {
    const name = 'migrate-v1-v3-' + Math.random();
    const v1 = new Dexie(name);
    v1.version(1).stores(V1);
    await v1.open();
    await v1.table('accounts').bulkPut([acc('a', 10, { createdAt: '2025-01-02' }), acc('b', 20, { createdAt: '2025-01-01' })]);
    v1.close();
    const db = new TarazDB(name);
    await db.open();
    expect(db.verno).toBe(3);
    expect((await db.accounts.orderBy('order').toArray()).map((a) => a.id)).toEqual(['b', 'a']);
    expect(await db.debtPayments.count()).toBe(0);
    db.close();
  });
});
