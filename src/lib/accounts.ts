// Account (card) ordering and default-card selection. Pure functions, used by the UI, repo and tests.
import type { Account } from './types';

const hasOrder = (a: Account) => typeof a.order === 'number' && Number.isFinite(a.order);

/**
 * Sort by the user's order. Accounts without an order (old records, or written by an older app version)
 * come after the ordered ones, by creation date, then name, then id, so every device agrees.
 */
export function compareAccounts(a: Account, b: Account): number {
  const oa = hasOrder(a);
  const ob = hasOrder(b);
  if (oa && ob && a.order !== b.order) return a.order! - b.order!;
  if (oa !== ob) return oa ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  if (a.name !== b.name) return a.name < b.name ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function sortAccounts<T extends Account>(accounts: T[]): T[] {
  return [...accounts].sort(compareAccounts);
}

/** Active accounts first (in the user's order), archived ones after them. */
export function sortForList<T extends Account>(accounts: T[]): T[] {
  return sortAccounts(accounts).sort((a, b) => a.archived - b.archived);
}

/**
 * The card a new expense/income starts on: the explicitly chosen default (if it still exists and is
 * not archived), otherwise the first active card in the user's order.
 */
export function pickDefaultAccount(accounts: Account[], explicitDefaultId: string): string {
  const active = sortAccounts(accounts.filter((a) => !a.deleted && !a.archived));
  return active.find((a) => a.id === explicitDefaultId)?.id ?? active[0]?.id ?? '';
}

/** The two cards a new transfer starts on: the default card, then the next card in order. */
export function pickTransferPair(accounts: Account[], explicitDefaultId: string): [string, string] {
  const active = sortAccounts(accounts.filter((a) => !a.deleted && !a.archived));
  const from = pickDefaultAccount(accounts, explicitDefaultId);
  const to = active.find((a) => a.id !== from)?.id ?? '';
  return [from, to];
}

/** Move one item from index `from` to index `to` (returns a new array). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return [...list];
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, x);
  return next;
}

/**
 * The order values for a new sequence of ids: 0..n-1. Returns only the accounts whose order changes,
 * so a reorder writes (and syncs) as few records as possible.
 */
export function orderChanges(accounts: Account[], ids: string[]): Array<{ id: string; order: number }> {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const out: Array<{ id: string; order: number }> = [];
  ids.forEach((id, i) => {
    const a = byId.get(id);
    if (a && a.order !== i) out.push({ id, order: i });
  });
  return out;
}

/**
 * Initial order for accounts that have none (database upgrade / old backups): keeps existing orders,
 * puts the previously chosen default card first, then the rest by creation date, name and id.
 */
export function initialOrder(accounts: Account[], defaultId = ''): Map<string, number> {
  const sorted = sortAccounts(accounts);
  const i = sorted.findIndex((a) => a.id === defaultId && !a.archived && !a.deleted);
  if (i > 0 && !sorted.some(hasOrder)) sorted.unshift(sorted.splice(i, 1)[0]);
  return new Map(sorted.map((a, n) => [a.id, n]));
}

/** Gives every account without an order one after the highest existing order (old backups / old devices). */
export function fillMissingOrder<T extends Account>(accounts: T[]): T[] {
  let max = -1;
  for (const a of accounts) if (hasOrder(a)) max = Math.max(max, a.order!);
  const missing = sortAccounts(accounts.filter((a) => !hasOrder(a)));
  const assigned = new Map(missing.map((a, i) => [a.id, max + 1 + i]));
  return accounts.map((a) => (assigned.has(a.id) ? { ...a, order: assigned.get(a.id)! } : a));
}
