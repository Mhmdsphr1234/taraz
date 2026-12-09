import { describe, expect, it } from 'vitest';
import { budgetStatus } from '../src/lib/budget';
import type { Budget } from '../src/lib/types';
import { txn } from './helpers';

const fa = { cal: 'jalali' as const, weekStart: 6 };
const en = { cal: 'gregorian' as const, weekStart: 1 };
const b = (p: Partial<Budget>): Budget => ({ id: 'b', version: 0, updatedAt: 0, deleted: 0, name: 'food', amount: 1000, categoryIds: ['food'], period: 'monthly', startDate: '2025-01-01', endDate: '', rollover: false, createdAt: 0, ...p });

describe('budget math', () => {
  const tx = [
    txn({ type: 'expense', amount: 300, fromAccountId: 'A', categoryId: 'food', date: '2025-03-05' }),
    txn({ type: 'expense', amount: 500, fromAccountId: 'A', categoryId: 'food', date: '2025-03-20' }),
    txn({ type: 'expense', amount: 999, fromAccountId: 'A', categoryId: 'fun', date: '2025-03-20' }),
    txn({ type: 'transfer', amount: 999, fromAccountId: 'A', toAccountId: 'B', date: '2025-03-20' }),
    txn({ type: 'expense', amount: 200, fromAccountId: 'A', categoryId: 'food', date: '2025-02-10' })
  ];
  it('spent / remaining / near warning (Gregorian month)', () => {
    const s = budgetStatus(b({}), tx, '2025-03-25', en);
    expect([s.start, s.end, s.spent, s.remaining, s.state]).toEqual(['2025-03-01', '2025-03-31', 800, 200, 'near']);
  });
  it('uses Jalali month boundaries in Persian mode', () => {
    // Esfand 1403 = 2025-02-19 .. 2025-03-20 → includes 03-05 and 03-20 but not 02-10
    const s = budgetStatus(b({}), tx, '2025-03-10', fa);
    expect([s.start, s.end, s.spent]).toEqual(['2025-02-19', '2025-03-20', 800]);
  });
  it('over the limit', () => {
    const s = budgetStatus(b({ amount: 700 }), tx, '2025-03-25', en);
    expect(s.state).toBe('over');
    expect(s.remaining).toBe(-100);
  });
  it('rollover carries unused amount and overspending', () => {
    // Jan: 0 spent (+1000), Feb: 200 spent (+800) → carry 1800, limit 2800 in March
    const s = budgetStatus(b({ rollover: true }), tx, '2025-03-25', en);
    expect(s.carry).toBe(1800);
    expect(s.limit).toBe(2800);
    expect(s.state).toBe('ok');
    const over = budgetStatus(b({ rollover: true, amount: 100, startDate: '2025-02-01' }), tx, '2025-03-25', en);
    expect(over.carry).toBe(-100); // Feb overspent by 100
    expect(over.limit).toBe(0);
    expect(over.state).toBe('over');
  });
  it('weekly and custom periods; transfers never count', () => {
    const w = budgetStatus(b({ period: 'weekly' }), tx, '2025-03-20', en);
    expect([w.start, w.end, w.spent]).toEqual(['2025-03-17', '2025-03-23', 500]);
    const c = budgetStatus(b({ period: 'custom', startDate: '2025-02-01', endDate: '2025-03-10', categoryIds: ['food', 'fun'] }), tx, '2025-03-25', en);
    expect(c.spent).toBe(500);
  });
});
