import { describe, expect, it } from 'vitest';
import { accountInUse, computeBalances, periodTotals, totalBalance, validateDelete, validateTxn } from '../src/lib/ledger';
import { acc, category, txn } from './helpers';

const cats = [category('food', 'expense'), category('salary', 'income')];

describe('derived balances', () => {
  it('income increases destination, expense decreases source, transfer moves', () => {
    const A = acc('A', 1000), B = acc('B', 500);
    const tx = [
      txn({ type: 'income', amount: 300, toAccountId: 'A', categoryId: 'salary' }),
      txn({ type: 'expense', amount: 200, fromAccountId: 'A', categoryId: 'food' }),
      txn({ type: 'transfer', amount: 400, fromAccountId: 'A', toAccountId: 'B' })
    ];
    const b = computeBalances([A, B], tx);
    expect(b.get('A')).toBe(1000 + 300 - 200 - 400);
    expect(b.get('B')).toBe(900);
    expect(totalBalance([A, B], b)).toBe(1600); // transfer does not change the total
  });
  it('ignores deleted (tombstoned) transactions and archived accounts in the total', () => {
    const A = acc('A', 1000), B = acc('B', 500, { archived: 1 });
    const tx = [txn({ type: 'expense', amount: 999, fromAccountId: 'A', categoryId: 'food', deleted: 1 })];
    const b = computeBalances([A, B], tx);
    expect(b.get('A')).toBe(1000);
    expect(totalBalance([A, B], b)).toBe(1000);
  });
  it('transfers are never income or expense in totals', () => {
    const tx = [
      txn({ type: 'transfer', amount: 400, fromAccountId: 'A', toAccountId: 'B', date: '2025-03-02' }),
      txn({ type: 'income', amount: 100, toAccountId: 'A', categoryId: 'salary', date: '2025-03-02' })
    ];
    expect(periodTotals(tx, '2025-03-01', '2025-03-31')).toEqual({ income: 100, expense: 0, net: 100 });
  });
});

describe('validation rules', () => {
  const A = acc('A', 1000), B = acc('B', 0), Z = acc('Z', 100, { archived: 1 });
  const base = { accounts: [A, B, Z], categories: cats };
  it('blocks non-positive or fractional amounts', () => {
    expect(validateTxn({ type: 'expense', amount: 0, fromAccountId: 'A', toAccountId: '', categoryId: 'food', date: '2025-01-01' }, { ...base, txns: [] }).error).toBe('amount');
    expect(validateTxn({ type: 'expense', amount: -5, fromAccountId: 'A', toAccountId: '', categoryId: 'food', date: '2025-01-01' }, { ...base, txns: [] }).error).toBe('amount');
    expect(validateTxn({ type: 'expense', amount: 1.5, fromAccountId: 'A', toAccountId: '', categoryId: 'food', date: '2025-01-01' }, { ...base, txns: [] }).error).toBe('amount');
  });
  it('blocks same-account transfers', () => {
    expect(validateTxn({ type: 'transfer', amount: 5, fromAccountId: 'A', toAccountId: 'A', categoryId: '', date: '2025-01-01' }, { ...base, txns: [] }).error).toBe('same_account');
  });
  it('blocks operations that would make the source negative', () => {
    expect(validateTxn({ type: 'expense', amount: 1001, fromAccountId: 'A', toAccountId: '', categoryId: 'food', date: '2025-01-01' }, { ...base, txns: [] })).toMatchObject({ ok: false, error: 'insufficient', accountId: 'A' });
    expect(validateTxn({ type: 'expense', amount: 1000, fromAccountId: 'A', toAccountId: '', categoryId: 'food', date: '2025-01-01' }, { ...base, txns: [] }).ok).toBe(true);
    expect(validateTxn({ type: 'transfer', amount: 1, fromAccountId: 'B', toAccountId: 'A', categoryId: '', date: '2025-01-01' }, { ...base, txns: [] }).error).toBe('insufficient');
  });
  it('evaluates edits with the old version removed', () => {
    const old = txn({ id: 'e1', type: 'expense', amount: 900, fromAccountId: 'A', categoryId: 'food' });
    // raising 900 -> 1000 is fine because the old 900 is removed first
    expect(validateTxn({ id: 'e1', type: 'expense', amount: 1000, fromAccountId: 'A', toAccountId: '', categoryId: 'food', date: '2025-01-01' }, { ...base, txns: [old] }).ok).toBe(true);
    expect(validateTxn({ id: 'e1', type: 'expense', amount: 1001, fromAccountId: 'A', toAccountId: '', categoryId: 'food', date: '2025-01-01' }, { ...base, txns: [old] }).ok).toBe(false);
    // editing a transfer: change the source account
    const tr = txn({ id: 'tr1', type: 'transfer', amount: 700, fromAccountId: 'A', toAccountId: 'B' });
    expect(validateTxn({ id: 'tr1', type: 'transfer', amount: 1000, fromAccountId: 'A', toAccountId: 'B', categoryId: '', date: '2025-01-01' }, { ...base, txns: [tr] }).ok).toBe(true);
    expect(validateTxn({ id: 'tr1', type: 'transfer', amount: 1001, fromAccountId: 'A', toAccountId: 'B', categoryId: '', date: '2025-01-01' }, { ...base, txns: [tr] }).ok).toBe(false);
    // reversing direction: with the old transfer removed B has 0, so B -> A 700 must be blocked
    expect(validateTxn({ id: 'tr1', type: 'transfer', amount: 700, fromAccountId: 'B', toAccountId: 'A', categoryId: '', date: '2025-01-01' }, { ...base, txns: [tr] })).toMatchObject({ ok: false, accountId: 'B' });
    // editing a transfer whose destination already spent the money is blocked (B would go negative)
    const spent = txn({ id: 's1', type: 'expense', amount: 600, fromAccountId: 'B', categoryId: 'food' });
    expect(validateTxn({ id: 'tr1', type: 'transfer', amount: 500, fromAccountId: 'A', toAccountId: 'B', categoryId: '', date: '2025-01-01' }, { ...base, txns: [tr, spent] })).toMatchObject({ ok: false, accountId: 'B' });
  });
  it('blocks deleting an income that later expenses depend on', () => {
    const inc = txn({ id: 'i1', type: 'income', amount: 500, toAccountId: 'B', categoryId: 'salary' });
    const exp = txn({ id: 'x1', type: 'expense', amount: 400, fromAccountId: 'B', categoryId: 'food' });
    expect(validateDelete('i1', [A, B], [inc, exp]).ok).toBe(false);
    expect(validateDelete('x1', [A, B], [inc, exp]).ok).toBe(true);
  });
  it('category must match the type; archived accounts cannot receive new transactions', () => {
    expect(validateTxn({ type: 'income', amount: 5, fromAccountId: '', toAccountId: 'A', categoryId: 'food', date: '2025-01-01' }, { ...base, txns: [] }).error).toBe('category_kind');
    expect(validateTxn({ type: 'income', amount: 5, fromAccountId: '', toAccountId: 'Z', categoryId: 'salary', date: '2025-01-01' }, { ...base, txns: [] }).error).toBe('account_archived');
    expect(validateTxn({ type: 'income', amount: 5, fromAccountId: '', toAccountId: 'A', categoryId: 'salary', date: '2025-02-30' }, { ...base, txns: [] }).error).toBe('date');
  });
  it('detects accounts in use', () => {
    expect(accountInUse('A', [txn({ type: 'expense', amount: 1, fromAccountId: 'A', categoryId: 'food' })])).toBe(true);
    expect(accountInUse('B', [txn({ type: 'expense', amount: 1, fromAccountId: 'A', categoryId: 'food' })])).toBe(false);
  });
});
