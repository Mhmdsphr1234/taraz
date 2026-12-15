// All data mutations. Each public function runs inside ONE Dexie read-write transaction,
// so multi-record changes are atomic: either everything is written or nothing is.
// Every write of a synced record also queues (coalesces) one outbox op for sync.
import type { Table } from 'dexie';
import { version as pkgVersion } from '../../package.json';
import { anchorDayOf, dueDates, nextOccurrence, occurrenceId } from '../lib/recurring';
import { accountInUse, checkNoNegative, computeBalances, validateDelete, validateTxn, type TxnDraft } from '../lib/ledger';
import { checkConversion, convertValue, isValidAmount, type ConversionDirection } from '../lib/money';
import { isValidIso, todayIso } from '../lib/dates';
import { uuid } from '../lib/uuid';
import { migrateAppearance } from '../lib/appearance';
import { fillMissingOrder, initialOrder, orderChanges, sortAccounts } from '../lib/accounts';
import { checkDebtFields, cleanPerson, debtMoves, debtPaid, moveForDebt, moveForPayment, personKey, type DebtMove } from '../lib/debts';
import {
  BACKUP_FORMAT,
  defaultCategories,
  parseBackup,
  SCHEMA_VERSION,
  type BackupData,
  type BackupFile
} from '../lib/backupSchema';
import type {
  Account,
  BackupPoint,
  Budget,
  Category,
  Currency,
  Debt,
  DebtPayment,
  Goal,
  GoalEntry,
  OutboxOp,
  Profile,
  Recurring,
  Settings,
  SyncMeta,
  SyncSettings,
  SyncTable,
  Txn
} from '../lib/types';
import { SYNC_TABLES } from '../lib/types';
import type { TarazDB } from './db';

// single source of truth: the root package.json (Vite tree-shakes the rest of the file away)
export const APP_VERSION: string = pkgVersion;
export const MAX_RESTORE_POINTS = 15;

export class AppError extends Error {
  constructor(public code: string, public params: Record<string, string | number> = {}) {
    super(code);
  }
}

const WRITE_TABLES = [...SYNC_TABLES, 'outbox'] as const;

export const DEFAULT_SETTINGS: Settings = {
  lang: 'fa',
  theme: 'dark',
  accent: 'emerald',
  bubbleStyle: 'glass',
  userName: '',
  digits: 'locale',
  dateStyle: 'long',
  defaultAccountId: '',
  defaultExpenseCategoryId: '',
  defaultIncomeCategoryId: '',
  autoBackup: 'daily',
  lastAutoBackup: 0,
  lockEnabled: false,
  lockSalt: '',
  lockHash: '',
  lockKind: 'pin',
  lockOnHide: false,
  onboarded: false,
  deviceId: '',
  updateCheckDaily: false,
  lastUpdateCheck: 0
};

export const DEFAULT_SYNC: SyncSettings = { enabled: false, url: '', code: '', cursor: 0, lastSyncAt: 0, auto: true };

// ---------------- low-level helpers ----------------

function tbl<T>(db: TarazDB, name: SyncTable): Table<T, string> {
  return db.table(name) as Table<T, string>;
}

/** Put a synced record (stamping updatedAt) and coalesce its outbox op. Must run inside a rw transaction. */
export async function putRecord<T extends SyncMeta>(db: TarazDB, table: SyncTable, rec: T, now = Date.now()): Promise<T> {
  const r = { ...rec, updatedAt: Math.max(now, (rec.updatedAt ?? 0) + 1) } as T;
  await tbl<T>(db, table).put(r);
  await queueOp(db, table, r);
  return r;
}

export async function queueOp(db: TarazDB, table: SyncTable, rec: SyncMeta): Promise<void> {
  const key = `${table}:${rec.id}`;
  const existing = await db.outbox.get(key);
  const op: OutboxOp = {
    key,
    opId: uuid(),
    table,
    recordId: rec.id,
    baseVersion: existing ? existing.baseVersion : rec.version,
    record: rec as OutboxOp['record'],
    createdAt: existing?.createdAt ?? Date.now()
  };
  await db.outbox.put(op);
}

async function tombstone<T extends SyncMeta>(db: TarazDB, table: SyncTable, id: string): Promise<void> {
  const r = await tbl<T>(db, table).get(id);
  if (!r || r.deleted) return;
  await putRecord(db, table, { ...r, deleted: 1 });
}

const live = <T extends SyncMeta>(rows: T[]) => rows.filter((r) => !r.deleted);

/**
 * Everything the balance rules need. `txns` = stored transactions + the derived account movements of
 * debts (one-sided transfers, see src/lib/debts.ts), so every balance check also sees debt money.
 */
async function ledgerCtx(db: TarazDB) {
  const [accounts, txns, categories, debts, debtPayments] = await Promise.all([
    db.accounts.toArray(),
    db.transactions.toArray(),
    db.categories.toArray(),
    db.debts.toArray(),
    db.debtPayments.toArray()
  ]);
  const d = live(debts);
  const p = live(debtPayments);
  return { accounts: live(accounts), txns: [...live(txns), ...debtMoves(d, p)], categories: live(categories), debts: d, payments: p };
}

function accName(accounts: Account[], id?: string) {
  return accounts.find((a) => a.id === id)?.name ?? '';
}

// ---------------- settings / meta ----------------

export async function getSettings(db: TarazDB): Promise<Settings> {
  const row = await db.meta.get('settings');
  return { ...DEFAULT_SETTINGS, ...migrateAppearance((row?.value as Partial<Settings>) ?? {}) };
}

export async function updateSettings(db: TarazDB, patch: Partial<Settings>): Promise<Settings> {
  return db.transaction('rw', db.meta, async () => {
    const s = { ...(await getSettings(db)), ...patch };
    if (!s.deviceId) s.deviceId = uuid();
    await db.meta.put({ key: 'settings', value: s });
    return s;
  });
}

export async function getSyncSettings(db: TarazDB): Promise<SyncSettings> {
  const row = await db.meta.get('sync');
  return { ...DEFAULT_SYNC, ...((row?.value as Partial<SyncSettings>) ?? {}) };
}

export async function updateSyncSettings(db: TarazDB, patch: Partial<SyncSettings>): Promise<SyncSettings> {
  return db.transaction('rw', db.meta, async () => {
    const s = { ...(await getSyncSettings(db)), ...patch };
    await db.meta.put({ key: 'sync', value: s });
    return s;
  });
}

export async function getCurrency(db: TarazDB): Promise<Currency | null> {
  const p = await db.profile.get('profile');
  return p?.currency ?? null;
}

// ---------------- first run ----------------

export interface SetupInput {
  lang: Settings['lang'];
  currency: Currency;
  userName: string;
  firstAccountName?: string;
}

export async function completeSetup(db: TarazDB, input: SetupInput): Promise<void> {
  await db.transaction('rw', [...WRITE_TABLES, 'meta'], async () => {
    const now = Date.now();
    const existing = await db.profile.get('profile');
    await putRecord<Profile>(db, 'profile', { id: 'profile', version: existing?.version ?? 0, updatedAt: now, deleted: 0, currency: input.currency });
    for (const c of defaultCategories(now)) {
      if (!(await db.categories.get(c.id))) await putRecord(db, 'categories', c);
    }
    if (input.firstAccountName?.trim()) {
      const count = await db.accounts.filter((x) => !x.deleted).count();
      await putRecord(db, 'accounts', newAccount({ name: input.firstAccountName.trim(), type: 'card', order: count }));
    }
    const s = await getSettings(db);
    await db.meta.put({
      key: 'settings',
      value: {
        ...s,
        lang: input.lang,
        userName: input.userName.trim(),
        onboarded: true,
        deviceId: s.deviceId || uuid(),
        // '' = new transactions start on the first card of the Cards list (the user's order)
        defaultAccountId: '',
        defaultExpenseCategoryId: defaultCategories(now).find((c) => c.key === 'food')!.id,
        defaultIncomeCategoryId: defaultCategories(now).find((c) => c.key === 'salary')!.id
      }
    });
  });
}

// ---------------- accounts ----------------

export function newAccount(p: Partial<Account> & { name: string }): Account {
  return {
    id: uuid(),
    version: 0,
    updatedAt: Date.now(),
    deleted: 0,
    type: 'bank',
    openingBalance: 0,
    description: '',
    color: '#6a5cf6',
    icon: '',
    createdAt: todayIso(),
    archived: 0,
    ...p
  };
}

export async function saveAccount(db: TarazDB, input: Partial<Account> & { name: string; openingBalance: number }): Promise<Account> {
  if (!input.name.trim()) throw new AppError('err_name');
  if (!isValidAmount(input.openingBalance, true)) throw new AppError('err_amount');
  return db.transaction('rw', WRITE_TABLES, async () => {
    const existing = input.id ? await db.accounts.get(input.id) : undefined;
    if (existing) {
      const ctx = await ledgerCtx(db);
      const chk = checkNoNegative(ctx.accounts, ctx.txns, [], [], { accountId: existing.id, openingBalance: input.openingBalance });
      if (!chk.ok) throw new AppError('err_insufficient', { a: existing.name });
      // the position only changes through reorderAccounts (a form opened before a drag must not undo it)
      return putRecord(db, 'accounts', { ...existing, ...input, name: input.name.trim(), id: existing.id, version: existing.version, deleted: 0, order: existing.order });
    }
    // a new card goes to the end of the user's list
    const all = live(await db.accounts.toArray());
    const order = all.reduce((m, a) => (typeof a.order === 'number' ? Math.max(m, a.order) : m), all.length - 1) + 1;
    return putRecord(db, 'accounts', newAccount({ ...input, name: input.name.trim(), order }));
  });
}

/**
 * Save the user's card order (ids top to bottom, as shown in the Cards tab). Ids not in the list keep
 * their relative order after the listed ones. Only accounts whose position changes are written (and synced).
 */
export async function reorderAccounts(db: TarazDB, ids: string[]): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const all = sortAccounts(live(await db.accounts.toArray()));
    const known = new Set(all.map((a) => a.id));
    const seen = new Set<string>();
    const listed = ids.filter((id) => known.has(id) && !seen.has(id) && seen.add(id));
    const full = [...listed, ...all.filter((a) => !seen.has(a.id)).map((a) => a.id)];
    for (const ch of orderChanges(all, full)) {
      const a = all.find((x) => x.id === ch.id)!;
      await putRecord(db, 'accounts', { ...a, order: ch.order });
    }
  });
}

/** Pin a card as the default for new transactions ('' = follow the card order: the top card). */
export async function setDefaultAccount(db: TarazDB, id: string): Promise<void> {
  if (id) {
    const a = await db.accounts.get(id);
    if (!a || a.deleted) throw new AppError('err_account_missing');
    if (a.archived) throw new AppError('err_generic');
  }
  await updateSettings(db, { defaultAccountId: id });
}

export async function setAccountArchived(db: TarazDB, id: string, archived: boolean): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const a = await db.accounts.get(id);
    if (!a || a.deleted) throw new AppError('err_account_missing');
    await putRecord(db, 'accounts', { ...a, archived: archived ? 1 : 0 });
  });
  // an archived card can't stay the pinned default
  if (archived) {
    const s = await getSettings(db);
    if (s.defaultAccountId === id) await updateSettings(db, { defaultAccountId: '' });
  }
}

/** Delete only if never used; otherwise the caller must archive. */
export async function deleteAccount(db: TarazDB, id: string): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const txns = live(await db.transactions.toArray());
    const rec = live(await db.recurring.toArray());
    const moves = debtMoves(live(await db.debts.toArray()), live(await db.debtPayments.toArray()));
    if (accountInUse(id, txns, [...rec, ...moves])) throw new AppError('err_in_use');
    await tombstone<Account>(db, 'accounts', id);
  });
}

// ---------------- transactions ----------------

export interface TxnInput extends TxnDraft {
  description?: string;
  note?: string;
  tags?: string[];
  recurringId?: string;
}

function ledgerErrorToApp(err: string, accounts: Account[], accountId?: string): AppError {
  return new AppError('err_' + err, { a: accName(accounts, accountId) });
}

export async function saveTxn(db: TarazDB, input: TxnInput): Promise<Txn> {
  return db.transaction('rw', WRITE_TABLES, async () => {
    const ctx = await ledgerCtx(db);
    const chk = validateTxn(input, ctx);
    if (!chk.ok) throw ledgerErrorToApp(chk.error!, ctx.accounts, chk.accountId);
    const old = input.id ? await db.transactions.get(input.id) : undefined;
    const now = Date.now();
    const rec: Txn = {
      id: old?.id ?? input.id ?? uuid(),
      version: old?.version ?? 0,
      updatedAt: now,
      deleted: 0,
      type: input.type,
      amount: input.amount,
      fromAccountId: input.type === 'income' ? '' : input.fromAccountId,
      toAccountId: input.type === 'expense' ? '' : input.toAccountId,
      categoryId: input.type === 'transfer' ? '' : input.categoryId,
      description: (input.description ?? '').trim().slice(0, 500),
      note: (input.note ?? '').trim().slice(0, 2000),
      tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 30),
      date: input.date,
      createdAt: old?.createdAt ?? now,
      recurringId: old?.recurringId ?? input.recurringId ?? ''
    };
    return putRecord(db, 'transactions', rec, now);
  });
}

export async function deleteTxn(db: TarazDB, id: string): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const ctx = await ledgerCtx(db);
    const chk = validateDelete(id, ctx.accounts, ctx.txns);
    if (!chk.ok) throw ledgerErrorToApp(chk.error!, ctx.accounts, chk.accountId);
    await tombstone<Txn>(db, 'transactions', id);
  });
}

/** Bulk insert already-validated transactions (demo data / tests). Validates the final ledger state. */
export async function bulkInsertTxns(db: TarazDB, txns: Txn[]): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const ctx = await ledgerCtx(db);
    const bal = computeBalances(ctx.accounts, [...ctx.txns, ...txns]);
    for (const [id, b] of bal) if (b < 0) throw new AppError('err_insufficient', { a: accName(ctx.accounts, id) });
    await db.transactions.bulkPut(txns);
    for (const t of txns) await queueOp(db, 'transactions', t);
  });
}

// ---------------- categories ----------------

export async function saveCategory(db: TarazDB, input: Partial<Category> & { kind: Category['kind']; name: string }): Promise<Category> {
  return db.transaction('rw', WRITE_TABLES, async () => {
    const existing = input.id ? await db.categories.get(input.id) : undefined;
    if (existing) {
      if (!existing.isDefault && !input.name.trim()) throw new AppError('err_name');
      return putRecord(db, 'categories', { ...existing, name: input.name.trim(), color: input.color ?? existing.color, icon: input.icon ?? existing.icon });
    }
    if (!input.name.trim()) throw new AppError('err_name');
    const all = await db.categories.toArray();
    return putRecord<Category>(db, 'categories', {
      id: uuid(),
      version: 0,
      updatedAt: Date.now(),
      deleted: 0,
      kind: input.kind,
      key: '',
      name: input.name.trim(),
      color: input.color ?? '#6a5cf6',
      icon: input.icon ?? '🏷️',
      isDefault: 0,
      order: all.length
    });
  });
}

export async function categoryInUse(db: TarazDB, id: string): Promise<boolean> {
  const [t, r, b] = await Promise.all([
    db.transactions.where('categoryId').equals(id).filter((x) => !x.deleted).count(),
    db.recurring.filter((x) => !x.deleted && x.categoryId === id).count(),
    db.budgets.filter((x) => !x.deleted && x.categoryIds.includes(id)).count()
  ]);
  return t + r + b > 0;
}

export async function deleteCategory(db: TarazDB, id: string): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const c = await db.categories.get(id);
    if (!c) return;
    if (c.isDefault) throw new AppError('cat_default_nodelete');
    if (await categoryInUse(db, id)) throw new AppError('cat_in_use');
    await tombstone<Category>(db, 'categories', id);
  });
}

// ---------------- budgets ----------------

export async function saveBudget(db: TarazDB, input: Omit<Budget, 'version' | 'updatedAt' | 'deleted' | 'createdAt' | 'id'> & { id?: string }): Promise<Budget> {
  if (!input.name.trim()) throw new AppError('err_name');
  if (!isValidAmount(input.amount)) throw new AppError('err_amount');
  if (!isValidIso(input.startDate)) throw new AppError('err_date');
  if (input.period === 'custom') {
    if (!isValidIso(input.endDate)) throw new AppError('err_date');
    if (input.endDate < input.startDate) throw new AppError('err_end_before_start');
  }
  if (!input.categoryIds.length) throw new AppError('err_categories');
  return db.transaction('rw', WRITE_TABLES, async () => {
    const existing = input.id ? await db.budgets.get(input.id) : undefined;
    const rec: Budget = {
      ...(existing ?? { id: uuid(), version: 0, updatedAt: 0, deleted: 0 as const, createdAt: Date.now() }),
      ...input,
      id: existing?.id ?? uuid(),
      name: input.name.trim(),
      endDate: input.period === 'custom' ? input.endDate : '',
      rollover: input.period === 'custom' ? false : input.rollover,
      deleted: 0
    } as Budget;
    return putRecord(db, 'budgets', rec);
  });
}

export async function deleteBudget(db: TarazDB, id: string): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, () => tombstone<Budget>(db, 'budgets', id));
}

// ---------------- recurring ----------------

export type RecurringInput = Omit<Recurring, 'version' | 'updatedAt' | 'deleted' | 'createdAt' | 'id' | 'nextDate' | 'anchorDay' | 'lastError'> & { id?: string };

export async function saveRecurring(db: TarazDB, input: RecurringInput): Promise<Recurring> {
  if (!isValidAmount(input.amount)) throw new AppError('err_amount');
  if (!isValidIso(input.startDate)) throw new AppError('err_date');
  if (input.endDate && (!isValidIso(input.endDate) || input.endDate < input.startDate)) throw new AppError('err_end_before_start');
  if (!Number.isInteger(input.interval) || input.interval < 1 || input.interval > 365) throw new AppError('err_interval');
  return db.transaction('rw', WRITE_TABLES, async () => {
    const ctx = await ledgerCtx(db);
    // validate accounts/category with the same rules as a real transaction (balance checked when posting)
    const shape = validateTxn({ ...input, date: input.startDate, amount: input.amount }, { ...ctx, txns: [] , accounts: ctx.accounts.map((a) => ({ ...a, openingBalance: Number.MAX_SAFE_INTEGER / 4 })) });
    if (!shape.ok && shape.error !== 'insufficient') throw ledgerErrorToApp(shape.error!, ctx.accounts, shape.accountId);
    const existing = input.id ? await db.recurring.get(input.id) : undefined;
    const scheduleChanged =
      !existing ||
      existing.startDate !== input.startDate ||
      existing.frequency !== input.frequency ||
      existing.interval !== input.interval ||
      existing.calendar !== input.calendar;
    const rec: Recurring = {
      id: existing?.id ?? uuid(),
      version: existing?.version ?? 0,
      updatedAt: Date.now(),
      deleted: 0,
      createdAt: existing?.createdAt ?? Date.now(),
      ...input,
      fromAccountId: input.type === 'income' ? '' : input.fromAccountId,
      toAccountId: input.type === 'expense' ? '' : input.toAccountId,
      categoryId: input.type === 'transfer' ? '' : input.categoryId,
      anchorDay: anchorDayOf(input.startDate, input.calendar),
      nextDate: scheduleChanged ? await firstUnpostedDate(db, existing?.id, input) : existing!.nextDate,
      lastError: ''
    };
    return putRecord(db, 'recurring', rec);
  });
}

/** When a schedule is (re)defined, start from startDate but skip dates already posted for this rule. */
async function firstUnpostedDate(db: TarazDB, id: string | undefined, r: RecurringInput): Promise<string> {
  let d = r.startDate;
  if (!id) return d;
  const shape = { ...r, anchorDay: anchorDayOf(r.startDate, r.calendar) };
  for (let i = 0; i < 2000; i += 1) {
    if (!(await db.transactions.get(occurrenceId(id, d)))) return d;
    d = nextOccurrence(shape, d);
  }
  return d;
}

export async function setRecurringEnabled(db: TarazDB, id: string, enabled: boolean): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const r = await db.recurring.get(id);
    if (r) await putRecord(db, 'recurring', { ...r, enabled, lastError: '' });
  });
}

export async function deleteRecurring(db: TarazDB, id: string): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, () => tombstone<Recurring>(db, 'recurring', id));
}

/**
 * Post one occurrence of a rule (date must be its nextDate) and advance it, atomically.
 * Idempotent: the transaction id is derived from (rule, date); an existing one (even deleted) is never re-created.
 */
async function postOccurrenceInTx(db: TarazDB, r: Recurring, date: string, post: boolean): Promise<'posted' | 'exists' | 'skipped' | 'insufficient'> {
  const id = occurrenceId(r.id, date);
  let result: 'posted' | 'exists' | 'skipped' | 'insufficient' = post ? 'posted' : 'skipped';
  if (post) {
    const existing = await db.transactions.get(id);
    if (existing) result = 'exists';
    else {
      const ctx = await ledgerCtx(db);
      const draft: TxnDraft = { type: r.type, amount: r.amount, fromAccountId: r.fromAccountId, toAccountId: r.toAccountId, categoryId: r.categoryId, date };
      const chk = validateTxn(draft, ctx);
      if (!chk.ok) {
        await putRecord(db, 'recurring', { ...r, lastError: chk.error === 'insufficient' ? 'insufficient' : chk.error! });
        return 'insufficient';
      }
      const now = Date.now();
      await putRecord<Txn>(db, 'transactions', {
        id, version: 0, updatedAt: now, deleted: 0, type: r.type, amount: r.amount,
        fromAccountId: r.type === 'income' ? '' : r.fromAccountId, toAccountId: r.type === 'expense' ? '' : r.toAccountId,
        categoryId: r.type === 'transfer' ? '' : r.categoryId, description: r.description, note: '', tags: [],
        date, createdAt: now, recurringId: r.id
      });
    }
  }
  await putRecord(db, 'recurring', { ...r, nextDate: nextOccurrence(r, date), lastError: '' });
  return result;
}

export async function postRecurringNow(db: TarazDB, ruleId: string, post = true): Promise<'posted' | 'exists' | 'skipped' | 'insufficient'> {
  return db.transaction('rw', WRITE_TABLES, async () => {
    const r = await db.recurring.get(ruleId);
    if (!r || r.deleted) throw new AppError('err_generic');
    const res = await postOccurrenceInTx(db, r, r.nextDate, post);
    if (res === 'insufficient') throw new AppError('insufficient_rec');
    return res;
  });
}

/**
 * Catch-up on app start: post every due occurrence of every enabled auto rule, oldest first.
 * Safe to run any number of times (deterministic ids + nextDate advanced in the same transaction).
 */
export async function processRecurring(db: TarazDB, today = todayIso()): Promise<{ posted: number; blocked: number }> {
  return db.transaction('rw', WRITE_TABLES, async () => {
    let posted = 0;
    let blocked = 0;
    const rules = live(await db.recurring.toArray()).filter((r) => r.enabled && r.mode === 'auto');
    for (const rule of rules) {
      let r = rule;
      for (const date of dueDates(r, today, 500)) {
        const res = await postOccurrenceInTx(db, r, date, true);
        if (res === 'insufficient') { blocked += 1; break; }
        if (res === 'posted') posted += 1;
        r = (await db.recurring.get(r.id))!;
      }
    }
    return { posted, blocked };
  });
}

// ---------------- goals ----------------

export async function saveGoal(db: TarazDB, input: Partial<Goal> & { name: string; target: number }, image?: string | null): Promise<Goal> {
  if (!input.name.trim()) throw new AppError('err_name');
  if (!isValidAmount(input.target)) throw new AppError('err_amount');
  if (input.targetDate && !isValidIso(input.targetDate)) throw new AppError('err_date');
  return db.transaction('rw', WRITE_TABLES, async () => {
    const existing = input.id ? await db.goals.get(input.id) : undefined;
    let imageId = existing?.imageId ?? '';
    if (image === null && imageId) {
      await tombstone(db, 'images', imageId);
      imageId = '';
    } else if (typeof image === 'string') {
      if (imageId) await tombstone(db, 'images', imageId);
      imageId = uuid();
      await putRecord(db, 'images', { id: imageId, version: 0, updatedAt: Date.now(), deleted: 0, dataUrl: image });
    }
    const rec: Goal = {
      id: existing?.id ?? uuid(),
      version: existing?.version ?? 0,
      updatedAt: Date.now(),
      deleted: 0,
      createdAt: existing?.createdAt ?? Date.now(),
      targetDate: '',
      description: '',
      color: '#6a5cf6',
      ...existing,
      ...input,
      name: input.name.trim(),
      imageId
    } as Goal;
    return putRecord(db, 'goals', rec);
  });
}

export async function deleteGoal(db: TarazDB, id: string): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const g = await db.goals.get(id);
    if (!g) return;
    const entries = await db.goalEntries.where('goalId').equals(id).toArray();
    for (const e of entries) await tombstone(db, 'goalEntries', e.id);
    if (g.imageId) await tombstone(db, 'images', g.imageId);
    await tombstone(db, 'goals', id);
  });
}

export function goalSaved(entries: GoalEntry[], goalId: string, skipId?: string): number {
  let s = 0;
  for (const e of entries) {
    if (e.deleted || e.goalId !== goalId || e.id === skipId) continue;
    s += e.kind === 'deposit' ? e.amount : -e.amount;
  }
  return s;
}

export async function addGoalEntry(db: TarazDB, input: { goalId: string; kind: GoalEntry['kind']; amount: number; date: string; note?: string }): Promise<GoalEntry> {
  if (!isValidAmount(input.amount)) throw new AppError('err_amount');
  if (!isValidIso(input.date)) throw new AppError('err_date');
  return db.transaction('rw', WRITE_TABLES, async () => {
    const g = await db.goals.get(input.goalId);
    if (!g || g.deleted) throw new AppError('err_generic');
    const saved = goalSaved(await db.goalEntries.where('goalId').equals(input.goalId).toArray(), input.goalId);
    if (input.kind === 'withdraw' && input.amount > saved) throw new AppError('withdraw_too_much');
    return putRecord<GoalEntry>(db, 'goalEntries', {
      id: uuid(), version: 0, updatedAt: Date.now(), deleted: 0, goalId: input.goalId, kind: input.kind,
      amount: input.amount, date: input.date, note: (input.note ?? '').trim()
    });
  });
}

export async function deleteGoalEntry(db: TarazDB, id: string): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const e = await db.goalEntries.get(id);
    if (!e || e.deleted) return;
    const saved = goalSaved(await db.goalEntries.where('goalId').equals(e.goalId).toArray(), e.goalId, id);
    if (saved < 0) throw new AppError('entry_delete_block');
    await tombstone(db, 'goalEntries', id);
  });
}

// ---------------- debts & receivables ----------------

export interface DebtInput {
  id?: string;
  kind: Debt['kind'];
  person: string;
  amount: number;
  description?: string;
  date: string;
  dueDate?: string;
  note?: string;
  /** '' = only a record; otherwise the money moved through this account when the debt started */
  accountId?: string;
}

export interface PaymentInput {
  id?: string;
  debtId: string;
  amount: number;
  date: string;
  note?: string;
  /** '' = only a record; otherwise the account the settlement moved through */
  accountId?: string;
}

type Ctx = Awaited<ReturnType<typeof ledgerCtx>>;

/** An account used by a new movement must exist and be active (an archived one may stay on an edited record). */
function checkMoveAccount(ctx: Ctx, accountId: string, keptFrom: string): void {
  if (!accountId) return;
  const a = ctx.accounts.find((x) => x.id === accountId);
  if (!a) throw new AppError('err_account_missing');
  if (a.archived && accountId !== keptFrom) throw new AppError('err_account_archived', { a: a.name });
}

/** Apply `remove` then `add` debt movements; reject when an account would go below zero. */
function guardMoves(ctx: Ctx, remove: Array<DebtMove | null>, add: Array<DebtMove | null>): void {
  const chk = checkNoNegative(ctx.accounts, ctx.txns, remove.filter(Boolean) as DebtMove[], add.filter(Boolean) as DebtMove[]);
  if (!chk.ok) throw new AppError('err_insufficient', { a: accName(ctx.accounts, chk.accountId) });
}

/** Create or edit a debt/receivable. Editing re-validates every linked movement (atomic). */
export async function saveDebt(db: TarazDB, input: DebtInput): Promise<Debt> {
  const person = cleanPerson(input.person);
  const fields = { person, amount: input.amount, date: input.date, dueDate: input.dueDate ?? '' };
  const bad = checkDebtFields(fields);
  if (bad) throw new AppError(bad);
  return db.transaction('rw', WRITE_TABLES, async () => {
    const ctx = await ledgerCtx(db);
    const old = input.id ? ctx.debts.find((d) => d.id === input.id) : undefined;
    if (input.id && !old && (await db.debts.get(input.id))) throw new AppError('err_generic'); // deleted meanwhile
    const accountId = input.accountId ?? '';
    checkMoveAccount(ctx, accountId, old?.accountId ?? '');
    const pays = old ? ctx.payments.filter((p) => p.debtId === old.id) : [];
    const paid = old ? debtPaid(pays, old.id) : 0;
    if (input.amount < paid) throw new AppError('err_debt_below_paid', { v: paid });
    if (pays.some((p) => p.date < input.date)) throw new AppError('err_debt_date_after_payment');
    const now = Date.now();
    const rec: Debt = {
      id: old?.id ?? uuid(),
      version: old?.version ?? 0,
      updatedAt: now,
      deleted: 0,
      kind: input.kind,
      person,
      amount: input.amount,
      description: (input.description ?? '').trim().slice(0, 500),
      date: input.date,
      dueDate: input.dueDate ?? '',
      note: (input.note ?? '').trim().slice(0, 2000),
      accountId,
      createdAt: old?.createdAt ?? now
    };
    // the kind decides the direction of the debt's own movement AND of every settlement
    const removed = old ? [moveForDebt(old), ...pays.map((p) => moveForPayment(old, p))] : [];
    const added = [moveForDebt(rec), ...pays.map((p) => moveForPayment(rec, p))];
    guardMoves(ctx, removed, added);
    return putRecord(db, 'debts', rec, now);
  });
}

/** Delete a debt together with all its settlements; reverses every linked account movement (atomic). */
export async function deleteDebt(db: TarazDB, id: string): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const ctx = await ledgerCtx(db);
    const d = ctx.debts.find((x) => x.id === id);
    if (!d) return;
    const pays = ctx.payments.filter((p) => p.debtId === id);
    guardMoves(ctx, [moveForDebt(d), ...pays.map((p) => moveForPayment(d, p))], []);
    for (const p of pays) await tombstone<DebtPayment>(db, 'debtPayments', p.id);
    await tombstone<Debt>(db, 'debts', id);
  });
}

/** Record (or edit) a partial/full settlement. Never more than what is still open. */
export async function saveDebtPayment(db: TarazDB, input: PaymentInput): Promise<DebtPayment> {
  if (!isValidAmount(input.amount)) throw new AppError('err_amount');
  if (!isValidIso(input.date)) throw new AppError('err_date');
  return db.transaction('rw', WRITE_TABLES, async () => {
    const ctx = await ledgerCtx(db);
    const d = ctx.debts.find((x) => x.id === input.debtId);
    if (!d) throw new AppError('err_debt_missing');
    const old = input.id ? ctx.payments.find((p) => p.id === input.id) : undefined;
    if (input.id && !old && (await db.debtPayments.get(input.id))) throw new AppError('err_generic');
    if (old && old.debtId !== d.id) throw new AppError('err_generic');
    const open = d.amount - debtPaid(ctx.payments, d.id, old?.id);
    if (input.amount > open) throw new AppError('err_overpay', { v: Math.max(0, open) });
    if (input.date < d.date) throw new AppError('err_payment_before_debt');
    const accountId = input.accountId ?? '';
    checkMoveAccount(ctx, accountId, old?.accountId ?? '');
    const now = Date.now();
    const rec: DebtPayment = {
      id: old?.id ?? uuid(),
      version: old?.version ?? 0,
      updatedAt: now,
      deleted: 0,
      debtId: d.id,
      amount: input.amount,
      date: input.date,
      note: (input.note ?? '').trim().slice(0, 500),
      accountId,
      createdAt: old?.createdAt ?? now
    };
    guardMoves(ctx, old ? [moveForPayment(d, old)] : [], [moveForPayment(d, rec)]);
    return putRecord(db, 'debtPayments', rec, now);
  });
}

export async function deleteDebtPayment(db: TarazDB, id: string): Promise<void> {
  await db.transaction('rw', WRITE_TABLES, async () => {
    const ctx = await ledgerCtx(db);
    const p = ctx.payments.find((x) => x.id === id);
    if (!p) return;
    const d = ctx.debts.find((x) => x.id === p.debtId);
    if (d) guardMoves(ctx, [moveForPayment(d, p)], []);
    await tombstone<DebtPayment>(db, 'debtPayments', id);
  });
}

/** Rename a person everywhere (all their debts, open and settled), atomically. Returns how many changed. */
export async function renamePerson(db: TarazDB, oldName: string, newName: string): Promise<number> {
  const name = cleanPerson(newName);
  if (!name) throw new AppError('err_person');
  return db.transaction('rw', WRITE_TABLES, async () => {
    const key = personKey(oldName);
    let n = 0;
    for (const d of live(await db.debts.toArray())) {
      if (personKey(d.person) !== key || d.person === name) continue;
      await putRecord(db, 'debts', { ...d, person: name });
      n += 1;
    }
    return n;
  });
}

// ---------------- currency conversion ----------------

export async function allAmounts(db: TarazDB): Promise<number[]> {
  const [a, t, b, r, g, e, d, p] = await Promise.all([
    db.accounts.toArray(), db.transactions.toArray(), db.budgets.toArray(), db.recurring.toArray(), db.goals.toArray(), db.goalEntries.toArray(),
    db.debts.toArray(), db.debtPayments.toArray()
  ]);
  return [
    ...a.map((x) => x.openingBalance), ...t.map((x) => x.amount), ...b.map((x) => x.amount), ...r.map((x) => x.amount), ...g.map((x) => x.target),
    ...e.map((x) => x.amount), ...d.map((x) => x.amount), ...p.map((x) => x.amount)
  ];
}

/** Explicit ×10 / ÷10 conversion of EVERY stored amount, atomically, after a restore point. */
export async function convertCurrency(db: TarazDB, dir: ConversionDirection): Promise<void> {
  const current = await getCurrency(db);
  if ((dir === 'toRial' && current !== 'toman') || (dir === 'toToman' && current !== 'rial')) throw new AppError('err_generic');
  const chk = checkConversion(await allAmounts(db), dir);
  if (!chk.ok) throw new AppError(chk.error === 'not_divisible' ? 'convert_not_divisible' : 'convert_overflow', { v: chk.value });
  await createRestorePoint(db, 'before-convert');
  await db.transaction('rw', WRITE_TABLES, async () => {
    const f = (n: number) => convertValue(n, dir);
    for (const x of await db.accounts.toArray()) await putRecord(db, 'accounts', { ...x, openingBalance: f(x.openingBalance) });
    for (const x of await db.transactions.toArray()) await putRecord(db, 'transactions', { ...x, amount: f(x.amount) });
    for (const x of await db.budgets.toArray()) await putRecord(db, 'budgets', { ...x, amount: f(x.amount) });
    for (const x of await db.recurring.toArray()) await putRecord(db, 'recurring', { ...x, amount: f(x.amount) });
    for (const x of await db.goals.toArray()) await putRecord(db, 'goals', { ...x, target: f(x.target) });
    for (const x of await db.goalEntries.toArray()) await putRecord(db, 'goalEntries', { ...x, amount: f(x.amount) });
    for (const x of await db.debts.toArray()) await putRecord(db, 'debts', { ...x, amount: f(x.amount) });
    for (const x of await db.debtPayments.toArray()) await putRecord(db, 'debtPayments', { ...x, amount: f(x.amount) });
    const p = (await db.profile.get('profile'))!;
    await putRecord(db, 'profile', { ...p, currency: dir === 'toRial' ? 'rial' : 'toman' });
    // re-check: conversion must leave the ledger exactly proportional (no rounding anywhere)
    const after = await allAmounts(db);
    if (after.some((v) => !Number.isSafeInteger(v))) throw new AppError('err_generic');
  });
}

// ---------------- backup / restore ----------------

const EXPORTED_SETTINGS: Array<keyof Settings> = ['lang', 'theme', 'accent', 'userName', 'digits', 'dateStyle', 'defaultAccountId', 'defaultExpenseCategoryId', 'defaultIncomeCategoryId', 'autoBackup', 'updateCheckDaily', 'bubbleStyle'];

export async function exportBackup(db: TarazDB): Promise<BackupFile> {
  return db.transaction('r', [...SYNC_TABLES, 'meta'], async () => {
    const profile = await db.profile.get('profile');
    if (!profile) throw new AppError('err_generic');
    const s = await getSettings(db);
    const settings: Record<string, unknown> = {};
    for (const k of EXPORTED_SETTINGS) settings[k] = s[k];
    const data: BackupData = {
      accounts: await db.accounts.toArray(),
      categories: await db.categories.toArray(),
      transactions: await db.transactions.toArray(),
      budgets: await db.budgets.toArray(),
      recurring: await db.recurring.toArray(),
      goals: await db.goals.toArray(),
      goalEntries: await db.goalEntries.toArray(),
      images: await db.images.toArray(),
      debts: await db.debts.toArray(),
      debtPayments: await db.debtPayments.toArray()
    };
    return { format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: Date.now(), appVersion: APP_VERSION, profile, settings, data };
  });
}

/** Replace ALL financial data with a validated backup, atomically. Call only after the user confirmed. */
export async function importBackup(db: TarazDB, raw: unknown, opts: { restorePoint?: boolean } = {}): Promise<{ accounts: number; transactions: number }> {
  const parsed = parseBackup(raw);
  if (!parsed.ok) throw new AppError('invalid_backup', { m: parsed.error });
  const b = parsed.backup;
  if (opts.restorePoint !== false && (await db.profile.get('profile'))) await createRestorePoint(db, 'before-import');
  await db.transaction('rw', [...WRITE_TABLES, 'meta', 'conflicts'], async () => {
    for (const t of SYNC_TABLES) await db.table(t).clear();
    await db.outbox.clear();
    await db.conflicts.clear();
    await db.profile.put(b.profile);
    await queueOp(db, 'profile', b.profile);
    // Backups made before 1.3.0 have no card order: the default card of that time goes first (as the
    // database upgrade does), then by creation date; "default card" then follows the order again.
    const importedSettings = { ...((b.settings ?? {}) as Partial<Settings>) };
    let accounts = b.data.accounts;
    if (accounts.length && accounts.every((x) => typeof x.order !== 'number')) {
      const order = initialOrder(accounts, String(importedSettings.defaultAccountId ?? ''));
      accounts = accounts.map((x) => ({ ...x, order: order.get(x.id) ?? 0 }));
      importedSettings.defaultAccountId = '';
    } else accounts = fillMissingOrder(accounts);
    const data = { ...b.data, accounts };
    for (const t of Object.keys(data) as Array<keyof BackupData>) {
      const rows = data[t] as SyncMeta[];
      await db.table(t).bulkPut(rows);
      for (const r of rows) await queueOp(db, t as SyncTable, r);
    }
    const s = await getSettings(db);
    const imported = migrateAppearance(importedSettings as Partial<Settings>) as Record<string, unknown>;
    const merged: Settings = { ...s, onboarded: true, deviceId: s.deviceId || uuid() };
    for (const k of EXPORTED_SETTINGS) if (k in imported) (merged as unknown as Record<string, unknown>)[k] = imported[k];
    await db.meta.put({ key: 'settings', value: merged });
    const sync = await getSyncSettings(db);
    await db.meta.put({ key: 'sync', value: { ...sync, cursor: 0 } });
  });
  return { accounts: b.data.accounts.filter((a) => !a.deleted).length, transactions: b.data.transactions.filter((t) => !t.deleted).length };
}

export async function createRestorePoint(db: TarazDB, reason: BackupPoint['reason']): Promise<BackupPoint | null> {
  if (!(await db.profile.get('profile'))) return null;
  const b = await exportBackup(db);
  const json = JSON.stringify(b);
  const point: BackupPoint = {
    id: uuid(),
    createdAt: Date.now(),
    reason,
    size: json.length,
    counts: { accounts: b.data.accounts.filter((a) => !a.deleted).length, transactions: b.data.transactions.filter((t) => !t.deleted).length },
    json
  };
  await db.transaction('rw', db.backups, async () => {
    await db.backups.put(point);
    const all = await db.backups.orderBy('createdAt').reverse().toArray();
    for (const old of all.slice(MAX_RESTORE_POINTS)) await db.backups.delete(old.id);
  });
  return point;
}

export async function restoreFromPoint(db: TarazDB, id: string): Promise<void> {
  const p = await db.backups.get(id);
  if (!p) throw new AppError('err_generic');
  await createRestorePoint(db, 'before-restore');
  await importBackup(db, JSON.parse(p.json), { restorePoint: false });
}

/** Automatic backups: run on start and periodically; creates a point when the interval elapsed. */
export async function maybeAutoBackup(db: TarazDB, now = Date.now()): Promise<boolean> {
  const s = await getSettings(db);
  if (s.autoBackup === 'off' || !s.onboarded) return false;
  const every = s.autoBackup === 'daily' ? 86_400_000 : 7 * 86_400_000;
  if (now - s.lastAutoBackup < every) return false;
  const p = await createRestorePoint(db, 'auto');
  if (p) await updateSettings(db, { lastAutoBackup: now });
  return !!p;
}

export async function eraseAll(db: TarazDB): Promise<void> {
  await createRestorePoint(db, 'before-erase');
  await db.transaction('rw', [...WRITE_TABLES, 'meta', 'conflicts', 'syncLog'], async () => {
    for (const t of SYNC_TABLES) await db.table(t).clear();
    await db.outbox.clear();
    await db.conflicts.clear();
    await db.syncLog.clear();
    const s = await getSettings(db);
    await db.meta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, lang: s.lang, theme: s.theme, deviceId: s.deviceId } });
    await db.meta.put({ key: 'sync', value: DEFAULT_SYNC });
  });
}
