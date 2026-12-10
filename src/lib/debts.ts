// Pure debts & receivables module (app 1.4.0). Nothing here touches the database.
//
// * The remaining amount of a debt is always derived: amount − Σ live payments (never stored).
// * A debt or payment with an accountId moved real money through that account. Those movements are
//   turned into ledger entries of type 'transfer' with ONE side only (the other side is '' = outside the
//   app), so balances, the no-negative guard and balance history include them, while every income/expense
//   aggregation (reports, budgets, dashboard totals) ignores them by definition – exactly like transfers.
import { isValidIso } from './dates';
import { isValidAmount } from './money';
import type { Debt, DebtKind, DebtPayment, Txn } from './types';

/** Days before a due date that an open debt shows as "due soon" on the dashboard. */
export const DEBT_REMIND_DAYS = 7;

export type DebtStatus = 'open' | 'settled';

/** A derived ledger entry for one debt-related money movement (never stored, never income/expense). */
export interface DebtMove extends Txn {
  debtId: string;
  debtKind: DebtKind;
  /** 'open' = money moved when the debt was created, 'payment' = a settlement */
  moveKind: 'open' | 'payment';
  paymentId: string;
  person: string;
}

/** Normalised person key: trims, collapses spaces, unifies Arabic/Persian ي/ی and ك/ک, ignores case. */
export function personKey(name: string): string {
  return name
    .normalize('NFC')
    .replace(/[\u064A\u0649]/g, '\u06CC')
    .replace(/\u0643/g, '\u06A9')
    .replace(/[\u200c\u200f\u200e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function cleanPerson(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** Σ live payments of a debt (optionally skipping one payment, e.g. the one being edited). */
export function debtPaid(payments: DebtPayment[], debtId: string, skipId?: string): number {
  let s = 0;
  for (const p of payments) if (!p.deleted && p.debtId === debtId && p.id !== skipId) s += p.amount;
  return s;
}

export function debtRemaining(debt: Pick<Debt, 'id' | 'amount'>, payments: DebtPayment[], skipId?: string): number {
  return Math.max(0, debt.amount - debtPaid(payments, debt.id, skipId));
}

export function debtStatus(debt: Pick<Debt, 'id' | 'amount'>, payments: DebtPayment[]): DebtStatus {
  return debtRemaining(debt, payments) > 0 ? 'open' : 'settled';
}

export function isOverdue(debt: Pick<Debt, 'id' | 'amount' | 'dueDate'>, payments: DebtPayment[], today: string): boolean {
  return !!debt.dueDate && debt.dueDate < today && debtStatus(debt, payments) === 'open';
}

export function isDueSoon(debt: Pick<Debt, 'id' | 'amount' | 'dueDate'>, payments: DebtPayment[], today: string, soonIso: string): boolean {
  return !!debt.dueDate && debt.dueDate >= today && debt.dueDate <= soonIso && debtStatus(debt, payments) === 'open';
}

/**
 * Sign of a movement for the account: lending (owed) takes money out, borrowing (owe) brings it in;
 * a settlement goes the other way (they repay me = in, I repay them = out).
 */
export function moveDirection(kind: DebtKind, moveKind: 'open' | 'payment'): 'in' | 'out' {
  if (moveKind === 'open') return kind === 'owe' ? 'in' : 'out';
  return kind === 'owe' ? 'out' : 'in';
}

function makeMove(d: Pick<Debt, 'id' | 'kind' | 'person' | 'description'>, moveKind: 'open' | 'payment', id: string, accountId: string, amount: number, date: string, createdAt: number): DebtMove {
  const dir = moveDirection(d.kind, moveKind);
  return {
    id: `debt:${id}`,
    version: 0,
    updatedAt: 0,
    deleted: 0,
    type: 'transfer',
    amount,
    fromAccountId: dir === 'out' ? accountId : '',
    toAccountId: dir === 'in' ? accountId : '',
    categoryId: '',
    description: d.description,
    note: '',
    tags: [],
    date,
    createdAt,
    recurringId: '',
    debtId: d.id,
    debtKind: d.kind,
    moveKind,
    paymentId: moveKind === 'payment' ? id : '',
    person: d.person
  };
}

/** Ledger entry for the money that moved when a debt was created (null when it is only a record). */
export function moveForDebt(d: Debt): DebtMove | null {
  if (d.deleted || !d.accountId) return null;
  return makeMove(d, 'open', d.id, d.accountId, d.amount, d.date, d.createdAt);
}

export function moveForPayment(d: Debt, p: DebtPayment): DebtMove | null {
  if (d.deleted || p.deleted || !p.accountId || p.debtId !== d.id) return null;
  return makeMove(d, 'payment', p.id, p.accountId, p.amount, p.date, p.createdAt);
}

/** Every account movement caused by debts. Payments of deleted/unknown debts are ignored. */
export function debtMoves(debts: Debt[], payments: DebtPayment[]): DebtMove[] {
  const byId = new Map<string, Debt>();
  const out: DebtMove[] = [];
  for (const d of debts) {
    if (d.deleted) continue;
    byId.set(d.id, d);
    const m = moveForDebt(d);
    if (m) out.push(m);
  }
  for (const p of payments) {
    const d = byId.get(p.debtId);
    if (!d) continue;
    const m = moveForPayment(d, p);
    if (m) out.push(m);
  }
  return out;
}

export interface DebtTotals {
  owe: number; // what I still owe others
  owed: number; // what others still owe me
  net: number; // owed − owe (positive = others owe me more)
  openOwe: number;
  openOwed: number;
  overdue: number;
}

export function debtTotals(debts: Debt[], payments: DebtPayment[], today: string): DebtTotals {
  const t: DebtTotals = { owe: 0, owed: 0, net: 0, openOwe: 0, openOwed: 0, overdue: 0 };
  const paid = paidMap(payments);
  for (const d of debts) {
    if (d.deleted) continue;
    const rem = Math.max(0, d.amount - (paid.get(d.id) ?? 0));
    if (rem <= 0) continue;
    if (d.kind === 'owe') { t.owe += rem; t.openOwe += 1; } else { t.owed += rem; t.openOwed += 1; }
    if (d.dueDate && d.dueDate < today) t.overdue += 1;
  }
  t.net = t.owed - t.owe;
  return t;
}

export function paidMap(payments: DebtPayment[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of payments) if (!p.deleted) m.set(p.debtId, (m.get(p.debtId) ?? 0) + p.amount);
  return m;
}

export interface PersonSummary {
  key: string;
  name: string; // most recently used spelling
  owe: number;
  owed: number;
  net: number;
  open: number;
  total: number; // number of debts (open + settled)
  overdue: number;
  nextDue: string;
}

export function peopleSummary(debts: Debt[], payments: DebtPayment[], today: string): PersonSummary[] {
  const paid = paidMap(payments);
  const m = new Map<string, PersonSummary & { at: number }>();
  for (const d of debts) {
    if (d.deleted) continue;
    const key = personKey(d.person);
    let s = m.get(key);
    if (!s) { s = { key, name: d.person, owe: 0, owed: 0, net: 0, open: 0, total: 0, overdue: 0, nextDue: '', at: d.createdAt }; m.set(key, s); }
    if (d.createdAt >= s.at) { s.name = d.person; s.at = d.createdAt; }
    s.total += 1;
    const rem = Math.max(0, d.amount - (paid.get(d.id) ?? 0));
    if (rem > 0) {
      s.open += 1;
      if (d.kind === 'owe') s.owe += rem; else s.owed += rem;
      if (d.dueDate) {
        if (d.dueDate < today) s.overdue += 1;
        if (!s.nextDue || d.dueDate < s.nextDue) s.nextDue = d.dueDate;
      }
    }
  }
  return [...m.values()]
    .map(({ at: _at, ...s }) => ({ ...s, net: s.owed - s.owe }))
    .sort((a, b) => (b.open > 0 ? 1 : 0) - (a.open > 0 ? 1 : 0) || Math.abs(b.net) - Math.abs(a.net) || a.name.localeCompare(b.name));
}

/** Distinct people names (latest spelling), most recently used first – for autocomplete. */
export function peopleNames(debts: Debt[]): string[] {
  const m = new Map<string, { name: string; at: number }>();
  for (const d of debts) {
    if (d.deleted || !d.person.trim()) continue;
    const k = personKey(d.person);
    const cur = m.get(k);
    if (!cur || d.createdAt >= cur.at) m.set(k, { name: d.person, at: d.createdAt });
  }
  return [...m.values()].sort((a, b) => b.at - a.at).map((x) => x.name);
}

/** Suggestions for a typed name: prefix matches first, then contains; the exact name itself is hidden. */
export function suggestPeople(names: string[], typed: string, max = 6): string[] {
  const q = personKey(typed);
  if (!q) return names.slice(0, max);
  const pre: string[] = [];
  const inner: string[] = [];
  for (const n of names) {
    const k = personKey(n);
    if (k === q) continue;
    if (k.startsWith(q)) pre.push(n);
    else if (k.includes(q)) inner.push(n);
  }
  return [...pre, ...inner].slice(0, max);
}

/**
 * List order: open debts first – by due date (earliest first; overdue therefore on top), debts without a
 * due date after them (newest first) – then settled debts (newest first).
 */
export function sortDebts(debts: Debt[], payments: DebtPayment[]): Debt[] {
  const paid = paidMap(payments);
  const open = (d: Debt) => d.amount - (paid.get(d.id) ?? 0) > 0;
  return [...debts].sort((a, b) => {
    const oa = open(a), ob = open(b);
    if (oa !== ob) return oa ? -1 : 1;
    if (oa) {
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
    }
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.createdAt - a.createdAt;
  });
}

export type DebtFieldError = 'err_person' | 'err_amount' | 'err_date' | 'err_due_before_date';

/** Shape checks shared by the repo and the backup schema. */
export function checkDebtFields(d: Pick<Debt, 'person' | 'amount' | 'date' | 'dueDate'>): DebtFieldError | null {
  if (!cleanPerson(d.person)) return 'err_person';
  if (!isValidAmount(d.amount)) return 'err_amount';
  if (!isValidIso(d.date)) return 'err_date';
  if (d.dueDate && !isValidIso(d.dueDate)) return 'err_date';
  if (d.dueDate && d.dueDate < d.date) return 'err_due_before_date';
  return null;
}
