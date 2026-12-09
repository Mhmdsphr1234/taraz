// Pure ledger module. Balances are ALWAYS derived: opening balance + ledger entries.
// No function here touches the database; the DB layer calls these inside one transaction.
import { isValidIso } from './dates';
import { isValidAmount } from './money';
import type { Account, Category, Txn, TxType } from './types';

export type Balances = Map<string, number>;

/** Effect of one transaction on account balances (transfers move money, never income/expense). */
export function txnEffects(t: Pick<Txn, 'type' | 'amount' | 'fromAccountId' | 'toAccountId'>): Array<[string, number]> {
  switch (t.type) {
    case 'income':
      return [[t.toAccountId, t.amount]];
    case 'expense':
      return [[t.fromAccountId, -t.amount]];
    case 'transfer':
      return [
        [t.fromAccountId, -t.amount],
        [t.toAccountId, t.amount]
      ];
  }
}

/** Derived balances for every (non-deleted) account. Optionally skip one transaction id. */
export function computeBalances(accounts: Account[], txns: Txn[], skipId?: string): Balances {
  const b: Balances = new Map();
  for (const a of accounts) if (!a.deleted) b.set(a.id, a.openingBalance);
  for (const t of txns) {
    if (t.deleted || t.id === skipId) continue;
    for (const [acc, delta] of txnEffects(t)) {
      const cur = b.get(acc);
      if (cur !== undefined) b.set(acc, cur + delta);
    }
  }
  return b;
}

/** Sum of balances of active (non-archived) accounts. */
export function totalBalance(accounts: Account[], balances: Balances): number {
  let s = 0;
  for (const a of accounts) if (!a.deleted && !a.archived) s += balances.get(a.id) ?? 0;
  return s;
}

export type LedgerError =
  | 'amount'
  | 'account_required'
  | 'account_missing'
  | 'account_archived'
  | 'same_account'
  | 'category_required'
  | 'category_kind'
  | 'date'
  | 'insufficient';

export interface TxnDraft {
  id?: string;
  type: TxType;
  amount: number;
  fromAccountId: string;
  toAccountId: string;
  categoryId: string;
  date: string;
}

export interface LedgerCheck {
  ok: boolean;
  error?: LedgerError;
  accountId?: string;
}

/**
 * Validate a new or edited transaction against all ledger rules.
 * When editing, the old version of the same transaction is removed before evaluating balances.
 * A change is blocked if it would leave any affected account negative (or more negative than before).
 */
export function validateTxn(
  draft: TxnDraft,
  ctx: { accounts: Account[]; txns: Txn[]; categories: Category[] }
): LedgerCheck {
  if (!isValidAmount(draft.amount)) return { ok: false, error: 'amount' };
  if (!isValidIso(draft.date)) return { ok: false, error: 'date' };
  const accById = new Map(ctx.accounts.filter((a) => !a.deleted).map((a) => [a.id, a]));
  const old = draft.id ? ctx.txns.find((t) => t.id === draft.id && !t.deleted) : undefined;
  const need: string[] = [];
  if (draft.type !== 'income') need.push(draft.fromAccountId);
  if (draft.type !== 'expense') need.push(draft.toAccountId);
  for (const id of need) {
    if (!id) return { ok: false, error: 'account_required' };
    const a = accById.get(id);
    if (!a) return { ok: false, error: 'account_missing', accountId: id };
    const keptFromOld = old && (old.fromAccountId === id || old.toAccountId === id);
    if (a.archived && !keptFromOld) return { ok: false, error: 'account_archived', accountId: id };
  }
  if (draft.type === 'transfer' && draft.fromAccountId === draft.toAccountId) return { ok: false, error: 'same_account' };
  if (draft.type !== 'transfer') {
    if (!draft.categoryId) return { ok: false, error: 'category_required' };
    const c = ctx.categories.find((x) => x.id === draft.categoryId && !x.deleted);
    if (!c) return { ok: false, error: 'category_required' };
    if (c.kind !== draft.type) return { ok: false, error: 'category_kind' };
  }
  const newTxn = normalizeDraft(draft);
  return checkNoNegative(ctx.accounts, ctx.txns, old ? [old] : [], [newTxn]);
}

function normalizeDraft(d: TxnDraft): Pick<Txn, 'type' | 'amount' | 'fromAccountId' | 'toAccountId'> {
  return {
    type: d.type,
    amount: d.amount,
    fromAccountId: d.type === 'income' ? '' : d.fromAccountId,
    toAccountId: d.type === 'expense' ? '' : d.toAccountId
  };
}

/**
 * Generic balance guard: apply `remove` then `add`; every account whose balance changes must end >= 0,
 * or (if it was already negative, e.g. after a sync merge) must not get worse.
 */
export function checkNoNegative(
  accounts: Account[],
  txns: Txn[],
  remove: Array<Pick<Txn, 'type' | 'amount' | 'fromAccountId' | 'toAccountId'>>,
  add: Array<Pick<Txn, 'type' | 'amount' | 'fromAccountId' | 'toAccountId'>>,
  openingOverride?: { accountId: string; openingBalance: number }
): LedgerCheck {
  const before = computeBalances(accounts, txns);
  const delta = new Map<string, number>();
  const bump = (id: string, d: number) => delta.set(id, (delta.get(id) ?? 0) + d);
  for (const t of remove) for (const [a, d] of txnEffects(t)) bump(a, -d);
  for (const t of add) for (const [a, d] of txnEffects(t)) bump(a, d);
  if (openingOverride) {
    const acc = accounts.find((a) => a.id === openingOverride.accountId);
    if (acc) bump(acc.id, openingOverride.openingBalance - acc.openingBalance);
  }
  for (const [acc, d] of delta) {
    if (d >= 0) continue;
    const b0 = before.get(acc);
    if (b0 === undefined) continue;
    const b1 = b0 + d;
    if (b1 < 0) return { ok: false, error: 'insufficient', accountId: acc };
  }
  return { ok: true };
}

/** Deleting a transaction reverses its effect; blocked if that would leave an account negative. */
export function validateDelete(txnId: string, accounts: Account[], txns: Txn[]): LedgerCheck {
  const old = txns.find((t) => t.id === txnId && !t.deleted);
  if (!old) return { ok: true };
  return checkNoNegative(accounts, txns, [old], []);
}

/** An account can be deleted only if no (non-deleted) transaction or recurring rule references it. */
export function accountInUse(accountId: string, txns: Txn[], extraRefs: Array<{ fromAccountId: string; toAccountId: string; deleted: 0 | 1 }> = []): boolean {
  return (
    txns.some((t) => !t.deleted && (t.fromAccountId === accountId || t.toAccountId === accountId)) ||
    extraRefs.some((r) => !r.deleted && (r.fromAccountId === accountId || r.toAccountId === accountId))
  );
}

export interface PeriodTotals {
  income: number;
  expense: number;
  net: number;
}

/** Income/expense totals in a date range. Transfers are excluded by definition. */
export function periodTotals(txns: Txn[], from: string, to: string, accountIds?: Set<string>): PeriodTotals {
  let income = 0;
  let expense = 0;
  for (const t of txns) {
    if (t.deleted || t.date < from || t.date > to) continue;
    if (t.type === 'income' && (!accountIds || accountIds.has(t.toAccountId))) income += t.amount;
    else if (t.type === 'expense' && (!accountIds || accountIds.has(t.fromAccountId))) expense += t.amount;
  }
  return { income, expense, net: income - expense };
}
