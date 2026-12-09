// IndexedDB schema (Dexie). See docs/DATABASE.md for the full schema and migration policy.
import Dexie, { type Table } from 'dexie';
import { isNativeApp } from '../services/native';
import type {
  Account,
  BackupPoint,
  Category,
  ConflictRec,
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
  meta!: Table<MetaRow, string>;
  outbox!: Table<OutboxOp, string>;
  conflicts!: Table<ConflictRec, string>;
  syncLog!: Table<SyncLogEntry, number>;
  backups!: Table<BackupPoint, string>;

  constructor(name = 'taraz') {
    super(name);
    // Migration v1 – initial schema. Only indexed fields are listed; records may hold more fields.
    // To change the schema later, ADD this.version(2).stores({...}).upgrade(tx => ...) below; never edit v1.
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
