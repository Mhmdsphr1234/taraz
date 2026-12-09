// Report aggregation (pure, single pass where possible). Transfers never count as income or expense.
import { computeBalances } from './ledger';
import { addMonthsStart, fromParts, monthKey, monthLength, monthRange, parts, quarterKey, shiftMonth, yearKey, addDays } from './dates';
import type { Account, CalendarSystem, Txn } from './types';

export interface TxnFilter {
  from?: string;
  to?: string;
  accountIds?: Set<string>;
  categoryIds?: Set<string>;
}

export function matchesFilter(t: Txn, f: TxnFilter): boolean {
  if (t.deleted) return false;
  if (f.from && t.date < f.from) return false;
  if (f.to && t.date > f.to) return false;
  if (f.accountIds && f.accountIds.size && !f.accountIds.has(t.fromAccountId) && !f.accountIds.has(t.toAccountId)) return false;
  if (f.categoryIds && f.categoryIds.size && !f.categoryIds.has(t.categoryId)) return false;
  return true;
}

export interface Summary {
  income: number;
  expense: number;
  net: number;
  count: number;
  transfers: number;
  expenseByCat: Map<string, number>;
  incomeByCat: Map<string, number>;
  byMonth: Map<string, { income: number; expense: number }>;
  byYear: Map<string, { income: number; expense: number }>;
  byDay: Map<string, { income: number; expense: number }>;
}

export function summarize(txns: Txn[], f: TxnFilter, cal: CalendarSystem): Summary {
  const s: Summary = {
    income: 0, expense: 0, net: 0, count: 0, transfers: 0,
    expenseByCat: new Map(), incomeByCat: new Map(), byMonth: new Map(), byYear: new Map(), byDay: new Map()
  };
  const bump = (m: Map<string, { income: number; expense: number }>, k: string, type: 'income' | 'expense', v: number) => {
    let o = m.get(k);
    if (!o) { o = { income: 0, expense: 0 }; m.set(k, o); }
    o[type] += v;
  };
  for (const t of txns) {
    if (!matchesFilter(t, f)) continue;
    s.count += 1;
    if (t.type === 'transfer') { s.transfers += t.amount; continue; }
    const byCat = t.type === 'income' ? s.incomeByCat : s.expenseByCat;
    byCat.set(t.categoryId, (byCat.get(t.categoryId) ?? 0) + t.amount);
    if (t.type === 'income') s.income += t.amount; else s.expense += t.amount;
    bump(s.byMonth, monthKey(t.date, cal), t.type, t.amount);
    bump(s.byYear, yearKey(t.date, cal), t.type, t.amount);
    bump(s.byDay, t.date, t.type, t.amount);
  }
  s.net = s.income - s.expense;
  return s;
}

export type ChartMode = 'm' | 'q' | 'y';

export interface SeriesPoint {
  key: string;
  income: number;
  expense: number;
}

/** Last `n` consecutive buckets ending with the bucket containing `today`. */
export function lastBuckets(mode: ChartMode, today: string, cal: CalendarSystem, n = 6): string[] {
  const p = parts(today, cal);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    if (mode === 'y') out.push(String(p.y - i));
    else if (mode === 'm') {
      const s = shiftMonth(p.y, p.m, -i);
      out.push(`${s.y}-${String(s.m).padStart(2, '0')}`);
    } else {
      const q = Math.ceil(p.m / 3);
      const t = p.y * 4 + (q - 1) - i;
      out.push(`${Math.floor(t / 4)}-Q${(t % 4) + 1}`);
    }
  }
  return out;
}

export function series(txns: Txn[], mode: ChartMode, today: string, cal: CalendarSystem, n = 6): SeriesPoint[] {
  const keys = lastBuckets(mode, today, cal, n);
  const idx = new Map(keys.map((k, i) => [k, i]));
  const pts = keys.map((key) => ({ key, income: 0, expense: 0 }));
  const keyOf = mode === 'm' ? monthKey : mode === 'q' ? quarterKey : yearKey;
  const first = bucketStart(keys[0], mode, cal);
  for (const t of txns) {
    if (t.deleted || t.type === 'transfer' || t.date < first) continue;
    const i = idx.get(keyOf(t.date, cal));
    if (i === undefined) continue;
    pts[i][t.type] += t.amount;
  }
  return pts;
}

function bucketStart(key: string, mode: ChartMode, cal: CalendarSystem): string {
  if (mode === 'y') return fromParts(Number(key), 1, 1, cal)!;
  if (mode === 'm') {
    const [y, m] = key.split('-').map(Number);
    return fromParts(y, m, 1, cal)!;
  }
  const [y, q] = key.split('-Q').map(Number);
  return fromParts(y, (q - 1) * 3 + 1, 1, cal)!;
}

/** % change vs the most recent previous month that has data; null when there is none. */
export function monthOverMonth(txns: Txn[], today: string, cal: CalendarSystem): { income: number | null; expense: number | null } {
  const cur = monthKey(today, cal);
  const m = new Map<string, { income: number; expense: number }>();
  for (const t of txns) {
    if (t.deleted || t.type === 'transfer') continue;
    const k = monthKey(t.date, cal);
    if (k > cur) continue;
    let o = m.get(k);
    if (!o) { o = { income: 0, expense: 0 }; m.set(k, o); }
    o[t.type] += t.amount;
  }
  const now = m.get(cur) ?? { income: 0, expense: 0 };
  const prevKeys = [...m.keys()].filter((k) => k < cur).sort();
  const pick = (type: 'income' | 'expense') => {
    for (let i = prevKeys.length - 1; i >= 0; i -= 1) {
      const v = m.get(prevKeys[i])![type];
      if (v > 0) return Math.round(((now[type] - v) / v) * 100);
    }
    return null;
  };
  return { income: pick('income'), expense: pick('expense') };
}

/** Month-end balances for the selected accounts over consecutive months [fromIso .. toIso]. */
export function balanceHistory(accounts: Account[], txns: Txn[], accountIds: Set<string> | null, fromIso: string, toIso: string, cal: CalendarSystem, maxPoints = 24) {
  const accs = accounts.filter((a) => !a.deleted && (!accountIds || !accountIds.size || accountIds.has(a.id)));
  const ids = new Set(accs.map((a) => a.id));
  const months: Array<{ key: string; end: string }> = [];
  let cursor = monthRange(fromIso, cal)[0];
  while (cursor <= toIso && months.length < 600) {
    const p = parts(cursor, cal);
    months.push({ key: `${p.y}-${String(p.m).padStart(2, '0')}`, end: fromParts(p.y, p.m, monthLength(p.y, p.m, cal), cal)! });
    cursor = addMonthsStart(cursor, 1, cal);
  }
  const shown = months.slice(-maxPoints);
  const sorted = txns.filter((t) => !t.deleted).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let bal = accs.reduce((s, a) => s + a.openingBalance, 0);
  let i = 0;
  const out: Array<{ key: string; balance: number }> = [];
  for (const m of shown) {
    while (i < sorted.length && sorted[i].date <= m.end) {
      const t = sorted[i];
      if (t.type !== 'expense' && ids.has(t.toAccountId)) bal += t.amount;
      if (t.type !== 'income' && ids.has(t.fromAccountId)) bal -= t.amount;
      i += 1;
    }
    out.push({ key: m.key, balance: bal });
  }
  return out;
}

export function currentBalances(accounts: Account[], txns: Txn[]) {
  return computeBalances(accounts, txns);
}

export function daysInRange(from: string, to: string, max = 400): string[] {
  const out: string[] = [];
  let d = from;
  while (d <= to && out.length < max) { out.push(d); d = addDays(d, 1); }
  return out;
}
