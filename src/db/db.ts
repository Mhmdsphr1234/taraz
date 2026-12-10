// IndexedDB schema (Dexie). See docs/DATABASE.md for the full schema and migration policy.
import Dexie, { type Table } from 'dexie';
import { isNativeApp } from '../services/native';
import { initialOrder } from '../lib/accounts';
import type {
  Account,
  BackupPoint,
  Category,
  ConflictRec,
  Debt,
  DebtPayment,
  Goal,
  GoalEntry,
  ImageRec,
  OutboxOp,
  Profile,
  Recurring,
  SyncLogEntry,
  Txn,
  Budget
} from '../lib/types';

export interface MetaRow {
  key: string;
  value: unknown;
}

export class TarazDB extends Dexie {
  profile!: Table<Profile, string>;
  accounts!: Table<Account, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Txn, string>;
  budgets!: Table<Budget, string>;
  recurring!: Table<Recurring, string>;
  goals!: Table<Goal, string>;
  goalEntries!: Table<GoalEntry, string>;
  images!: Table<ImageRec, string>;
  debts!: Table<Debt, string>;
  debtPayments!: Table<DebtPayment, string>;
  meta!: Table<MetaRow, string>;
  outbox!: Table<OutboxOp, string>;
  conflicts!: Table<ConflictRec, string>;
  syncLog!: Table<SyncLogEntry, number>;
  backups!: Table<BackupPoint, string>;

  constructor(name = 'taraz') {
    super(name);
    // Migration v1 – initial schema. Only indexed fields are listed; records may hold more fields.
    // To change the schema, ADD a new this.version(n).stores({...}).upgrade(tx => ...) block below; never edit an existing one.
    this.version(1).stores({
      profile: 'id',
      accounts: 'id, deleted, archived',
      categories: 'id, kind, deleted',
      transactions: 'id, date, type, fromAccountId, toAccountId, categoryId, recurringId, deleted',
      budgets: 'id, deleted',
      recurring: 'id, nextDate, deleted',
      goals: 'id, deleted',
      goalEntries: 'id, goalId, deleted',
      images: 'id',
      meta: 'key',
      outbox: 'key, opId, createdAt',
      conflicts: 'id, recordId',
      syncLog: '++id, at',
      backups: 'id, createdAt'
    });
    // Migration v2 (app 1.3.0) – additive only: accounts get an `order` field (user's card order, indexed).
    // Existing records and every other table stay untouched. Accounts receive an initial order: the card
    // that was the default so far first, then by creation date. The migration does not bump updatedAt
    // or queue sync ops, so two devices upgrading at the same time never create sync conflicts.
    this.version(2)
      .stores({ accounts: 'id, deleted, archived, order' })
      .upgrade(async (tx) => {
        const meta = await tx.table('meta').get('settings');
        const settings = (meta?.value ?? {}) as { defaultAccountId?: string };
        const accounts = (await tx.table('accounts').toArray()) as Account[];
        const order = initialOrder(accounts, settings.defaultAccountId ?? '');
        await tx.table('accounts').toCollection().modify((a: Account) => {
          if (typeof a.order !== 'number') a.order = order.get(a.id) ?? 0;
        });
        // the old default is now the top card; "default" now simply follows the card order until the user pins one
        if (meta && settings.defaultAccountId) {
          await tx.table('meta').put({ key: 'settings', value: { ...(meta.value as object), defaultAccountId: '' } });
        }
      });
    // Migration v3 (app 1.4.0) – additive only: two new synced tables for debts & receivables.
    // No existing record is touched. If sync is on, the pull cursor is reset to 0 once: while this device
    // still ran 1.3.0 it skipped records of tables it did not know (debts from a device that updated
    // earlier), and a full pull fetches them now. The pull never overwrites anything newer or pending.
    this.version(3)
      .stores({ debts: 'id, deleted, kind, dueDate', debtPayments: 'id, debtId, deleted' })
      .upgrade(async (tx) => {
        const sync = await tx.table('meta').get('sync');
        const v = sync?.value as { cursor?: number } | undefined;
        if (v && v.cursor) await tx.table('meta').put({ key: 'sync', value: { ...v, cursor: 0 } });
      });
  }
}

export const db = new TarazDB();

/** Ask the browser not to evict our data; returns the resulting persisted state. */
export async function requestPersistence(): Promise<'persisted' | 'not-persisted' | 'unavailable'> {
  try {
    if (!('indexedDB' in globalThis)) return 'unavailable';
    await db.open();
  } catch {
    return 'unavailable';
  }
  // Inside the Android/Windows app the database lives in the app's private storage and is never evicted.
  if (isNativeApp()) return 'persisted';
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return 'persisted';
    if (navigator.storage?.persist && (await navigator.storage.persist())) return 'persisted';
  } catch {
    /* not supported */
  }
  return 'not-persisted';
}
