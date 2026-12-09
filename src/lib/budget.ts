// Budget math (pure). Periods follow the active calendar: Jalali months / Saturday weeks in Persian,
// Gregorian months / Monday weeks in English.
import { addDays, addMonthsStart, monthRange, weekRange } from './dates';
import type { Budget, CalendarSystem, Txn } from './types';

export const NEAR_THRESHOLD = 0.8;

export interface CalendarCtx {
  cal: CalendarSystem;
  weekStart: number;
}

export function periodRange(b: Budget, refIso: string, ctx: CalendarCtx): [string, string] {
  if (b.period === 'custom') return [b.startDate, b.endDate];
  if (b.period === 'weekly') return weekRange(refIso, ctx.weekStart);
  return monthRange(refIso, ctx.cal);
}

function nextPeriodStart(b: Budget, start: string, ctx: CalendarCtx): string {
  if (b.period === 'weekly') return addDays(start, 7);
  return addMonthsStart(start, 1, ctx.cal);
}

/** Expenses in the budget's categories within [from, to]. Transfers never count. */
export function spentIn(b: Budget, txns: Txn[], from: string, to: string): number {
  const cats = new Set(b.categoryIds);
  let s = 0;
  for (const t of txns) {
    if (t.deleted || t.type !== 'expense') continue;
    if (t.date < from || t.date > to) continue;
    if (cats.size && !cats.has(t.categoryId)) continue;
    s += t.amount;
  }
  return s;
}

export type BudgetState = 'ok' | 'near' | 'over' | 'inactive';

export interface BudgetStatus {
  start: string;
  end: string;
  base: number;
  carry: number; // rollover from previous periods (can be negative after overspending)
  limit: number; // base + carry
  spent: number;
  remaining: number;
  ratio: number; // spent / limit (0..∞)
  state: BudgetState;
}

/**
 * Compute a budget's status for the period containing refIso.
 * With rollover, each earlier period (from the one containing startDate) adds (limit − spent) to the next.
 */
export function budgetStatus(b: Budget, txns: Txn[], refIso: string, ctx: CalendarCtx): BudgetStatus {
  const [start, end] = periodRange(b, refIso, ctx);
  if (b.period !== 'custom' && end < b.startDate) {
    return { start, end, base: b.amount, carry: 0, limit: b.amount, spent: 0, remaining: b.amount, ratio: 0, state: 'inactive' };
  }
  let carry = 0;
  if (b.rollover && b.period !== 'custom') {
    let [ps] = periodRange(b, b.startDate, ctx);
    let guard = 0;
    while (ps < start && guard < 600) {
      const [, pe] = periodRange(b, ps, ctx);
      const spent = spentIn(b, txns, maxIso(ps, b.startDate), pe);
      carry = carry + b.amount - spent;
      ps = nextPeriodStart(b, ps, ctx);
      guard += 1;
    }
  }
  const from = b.period === 'custom' ? b.startDate : maxIso(start, b.startDate);
  const spent = spentIn(b, txns, from, end);
  const limit = b.amount + carry;
  const ratio = limit > 0 ? spent / limit : spent > 0 ? Infinity : 0;
  const state: BudgetState = ratio > 1 ? 'over' : ratio >= NEAR_THRESHOLD ? 'near' : 'ok';
  return { start, end, base: b.amount, carry, limit, spent, remaining: limit - spent, ratio, state };
}

function maxIso(a: string, b: string) {
  return a > b ? a : b;
}
