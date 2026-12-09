import { describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { seedDemo } from '../src/services/demo';
import { computeBalances, periodTotals } from '../src/lib/ledger';
import { saveTxn, exportBackup, importBackup } from '../src/db/repo';
import { series, summarize, monthOverMonth } from '../src/lib/reports';
import { monthRange } from '../src/lib/dates';
import { defaultCategoryId } from '../src/lib/backupSchema';

describe('performance and correctness with 1,000+ transactions', () => {
  it('seeds >1000 transactions, keeps balances non-negative and aggregates quickly', async () => {
    const db = await freshDb('toman', 'fa');
    const n = await seedDemo(db, 'fa', { today: '2025-11-19', months: 13, seed: 7 });
    expect(n).toBeGreaterThanOrEqual(1000);
    const accounts = await db.accounts.toArray();
    const txns = await db.transactions.toArray();
    let t0 = performance.now();
    for (let i = 0; i < 20; i += 1) computeBalances(accounts, txns);
    const balMs = (performance.now() - t0) / 20;
    const b = computeBalances(accounts, txns);
    for (const v of b.values()) expect(v).toBeGreaterThanOrEqual(0);
    // ledger invariant: sum of balances == openings + income - expense (transfers cancel out)
    const open = accounts.reduce((s, a) => s + a.openingBalance, 0);
    const tot = periodTotals(txns, '0000-01-01', '9999-12-31');
    expect([...b.values()].reduce((s, v) => s + v, 0)).toBe(open + tot.income - tot.expense);
    t0 = performance.now();
    const [from, to] = monthRange('2025-11-19', 'jalali');
    summarize(txns, { from, to }, 'jalali');
    series(txns, 'm', '2025-11-19', 'jalali');
    monthOverMonth(txns, '2025-11-19', 'jalali');
    const aggMs = performance.now() - t0;
    expect(balMs).toBeLessThan(20);
    expect(aggMs).toBeLessThan(200);
    // a validated save with 1000+ rows in the ledger stays fast
    t0 = performance.now();
    await saveTxn(db, { type: 'income', amount: 1000, fromAccountId: '', toAccountId: accounts[0].id, categoryId: defaultCategoryId('gift'), date: '2025-11-19' });
    expect(performance.now() - t0).toBeLessThan(1500);
    // backup of the full dataset round-trips
    const bk = JSON.parse(JSON.stringify(await exportBackup(db)));
    const db2 = await freshDb();
    expect((await importBackup(db2, bk)).transactions).toBe(n + 1);
  });
  it('handles 10,000 synthetic transactions in memory', () => {
    const accounts = [{ id: 'A', version: 0, updatedAt: 0, deleted: 0 as const, name: 'A', type: 'bank' as const, openingBalance: 0, description: '', color: '', icon: '', createdAt: '2020-01-01', archived: 0 as const }];
    const txns = Array.from({ length: 10_000 }, (_, i) => ({
      id: 'x' + i, version: 0, updatedAt: 0, deleted: 0 as const, type: (i % 2 ? 'income' : 'expense') as 'income' | 'expense', amount: 10,
      fromAccountId: i % 2 ? '' : 'A', toAccountId: i % 2 ? 'A' : '', categoryId: 'c', description: '', note: '', tags: [], date: '2025-01-01', createdAt: i, recurringId: ''
    }));
    const t0 = performance.now();
    const b = computeBalances(accounts, txns);
    expect(b.get('A')).toBe(0);
    expect(performance.now() - t0).toBeLessThan(50);
  });
});
