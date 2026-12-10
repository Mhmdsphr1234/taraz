// Zod schemas for the backup file format (schemaVersion 1) and a converter for the old prototype export.
import { z } from 'zod';
import { DEFAULT_CATEGORIES } from './defaults';
import { isValidIso } from './dates';
import { deterministicUuid } from './recurring';
import type {
  Account,
  Budget,
  Category,
  Currency,
  Debt,
  DebtPayment,
  Goal,
  GoalEntry,
  ImageRec,
  Profile,
  Recurring,
  Txn
} from './types';

export const BACKUP_FORMAT = 'taraz-backup';
export const SCHEMA_VERSION = 1;

const amount = z.number().int().positive().max(999_999_999_999_999);
const amount0 = z.number().int().min(0).max(999_999_999_999_999);
const iso = z.string().refine(isValidIso, 'invalid date');
const isoOrEmpty = z.string().refine((s) => s === '' || isValidIso(s), 'invalid date');
const meta = {
  id: z.string().min(1).max(64),
  version: z.number().int().min(0),
  updatedAt: z.number().int().min(0),
  deleted: z.union([z.literal(0), z.literal(1)])
};
const str = (max = 500) => z.string().max(max);

export const AccountSchema = z.object({
  ...meta,
  name: str(120).min(1),
  type: z.enum(['bank', 'card', 'cash', 'savings', 'personal', 'other']),
  openingBalance: amount0,
  description: str(),
  color: str(32),
  icon: str(16),
  createdAt: iso,
  archived: z.union([z.literal(0), z.literal(1)]),
  // card order (app 1.3.0+). Optional: older backups and older devices don't have it; older apps ignore it.
  order: z.number().int().min(0).max(1_000_000).optional()
});

export const CategorySchema = z.object({
  ...meta,
  kind: z.enum(['income', 'expense']),
  key: str(40),
  name: str(80),
  color: str(32),
  icon: str(16),
  isDefault: z.union([z.literal(0), z.literal(1)]),
  order: z.number().int()
});

const txType = z.enum(['income', 'expense', 'transfer']);

export const TxnSchema = z
  .object({
    ...meta,
    type: txType,
    amount,
    fromAccountId: str(64),
    toAccountId: str(64),
    categoryId: str(64),
    description: str(),
    note: str(2000),
    tags: z.array(str(60)).max(30),
    date: iso,
    createdAt: z.number().int().min(0),
    recurringId: str(64)
  })
  .superRefine((t, ctx) => {
    if (t.type !== 'income' && !t.fromAccountId) ctx.addIssue({ code: 'custom', message: 'from required' });
    if (t.type !== 'expense' && !t.toAccountId) ctx.addIssue({ code: 'custom', message: 'to required' });
    if (t.type === 'transfer' && t.fromAccountId === t.toAccountId) ctx.addIssue({ code: 'custom', message: 'same account' });
  });

export const BudgetSchema = z.object({
  ...meta,
  name: str(120).min(1),
  amount,
  categoryIds: z.array(str(64)),
  period: z.enum(['weekly', 'monthly', 'custom']),
  startDate: iso,
  endDate: isoOrEmpty,
  rollover: z.boolean(),
  createdAt: z.number().int().min(0)
});

export const RecurringSchema = z.object({
  ...meta,
  type: txType,
  amount,
  fromAccountId: str(64),
  toAccountId: str(64),
  categoryId: str(64),
  description: str(),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'custom']),
  interval: z.number().int().min(1).max(365),
  calendar: z.enum(['jalali', 'gregorian']),
  startDate: iso,
  endDate: isoOrEmpty,
  nextDate: iso,
  anchorDay: z.number().int().min(1).max(31),
  enabled: z.boolean(),
  mode: z.enum(['auto', 'confirm']),
  remindDays: z.number().int().min(0).max(60),
  lastError: str(40),
  createdAt: z.number().int().min(0)
});

export const GoalSchema = z.object({
  ...meta,
  name: str(120).min(1),
  target: amount,
  targetDate: isoOrEmpty,
  description: str(),
  imageId: str(64),
  color: str(32),
  createdAt: z.number().int().min(0)
});

export const GoalEntrySchema = z.object({
  ...meta,
  goalId: str(64).min(1),
  kind: z.enum(['deposit', 'withdraw']),
  amount,
  date: iso,
  note: str()
});

export const ImageSchema = z.object({
  ...meta,
  dataUrl: z.string().max(3_000_000).refine((s) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s), 'bad image')
});

// debts & receivables (app 1.4.0). Remaining amounts are derived, never stored.
export const DebtSchema = z
  .object({
    ...meta,
    kind: z.enum(['owe', 'owed']),
    person: str(80).min(1),
    amount,
    description: str(),
    date: iso,
    dueDate: isoOrEmpty,
    note: str(2000),
    accountId: str(64),
    createdAt: z.number().int().min(0)
  })
  .superRefine((d, ctx) => {
    if (!d.person.trim()) ctx.addIssue({ code: 'custom', message: 'person required' });
  });

export const DebtPaymentSchema = z.object({
  ...meta,
  debtId: str(64).min(1),
  amount,
  date: iso,
  note: str(),
  accountId: str(64),
  createdAt: z.number().int().min(0)
});

export const ProfileSchema = z.object({ ...meta, currency: z.enum(['toman', 'rial']) });

export const BackupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.literal(SCHEMA_VERSION),
  exportedAt: z.number().int(),
  appVersion: z.string(),
  profile: ProfileSchema,
  settings: z.record(z.string(), z.unknown()).optional(),
  data: z.object({
    accounts: z.array(AccountSchema),
    categories: z.array(CategorySchema),
    transactions: z.array(TxnSchema),
    budgets: z.array(BudgetSchema),
    recurring: z.array(RecurringSchema),
    goals: z.array(GoalSchema),
    goalEntries: z.array(GoalEntrySchema),
    images: z.array(ImageSchema),
    // added in 1.4.0: optional so older backups import; app 1.3.0 and older simply ignore them
    debts: z.array(DebtSchema).optional().default([]),
    debtPayments: z.array(DebtPaymentSchema).optional().default([])
  })
});

export interface BackupData {
  accounts: Account[];
  categories: Category[];
  transactions: Txn[];
  budgets: Budget[];
  recurring: Recurring[];
  goals: Goal[];
  goalEntries: GoalEntry[];
  images: ImageRec[];
  debts: Debt[];
  debtPayments: DebtPayment[];
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: number;
  appVersion: string;
  profile: Profile;
  settings?: Record<string, unknown>;
  data: BackupData;
}

export type ParseResult = { ok: true; backup: BackupFile } | { ok: false; error: string };

/** Validate structure, then referential integrity (every reference points to an existing record). */
export function parseBackup(raw: unknown): ParseResult {
  const legacy = fromPrototype(raw);
  const candidate = legacy ?? raw;
  const r = BackupSchema.safeParse(candidate);
  if (!r.success) return { ok: false, error: r.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  const b = r.data as unknown as BackupFile;
  const ids = new Set<string>();
  const tables = Object.values(b.data) as Array<Array<{ id: string }>>;
  for (const tbl of tables) for (const rec of tbl) {
    if (ids.has(rec.id)) return { ok: false, error: 'duplicate id ' + rec.id };
    ids.add(rec.id);
  }
  const acc = new Set(b.data.accounts.map((a) => a.id));
  const cats = new Map(b.data.categories.map((c) => [c.id, c]));
  for (const t of b.data.transactions) {
    if (t.deleted) continue;
    if (t.fromAccountId && !acc.has(t.fromAccountId)) return { ok: false, error: 'unknown account in transaction ' + t.id };
    if (t.toAccountId && !acc.has(t.toAccountId)) return { ok: false, error: 'unknown account in transaction ' + t.id };
    if (t.type !== 'transfer') {
      const c = cats.get(t.categoryId);
      if (!c || c.kind !== t.type) return { ok: false, error: 'bad category in transaction ' + t.id };
    }
  }
  const goals = new Set(b.data.goals.map((g) => g.id));
  for (const e of b.data.goalEntries) if (!e.deleted && !goals.has(e.goalId)) return { ok: false, error: 'unknown goal ' + e.goalId };
  const debts = new Map(b.data.debts.map((d) => [d.id, d]));
  for (const d of b.data.debts) {
    if (!d.deleted && d.accountId && !acc.has(d.accountId)) return { ok: false, error: 'unknown account in debt ' + d.id };
  }
  // (no "overpaid" check: two devices may each record a settlement before syncing; the app shows such a
  // debt as settled and a user's own backup must always restore)
  for (const p of b.data.debtPayments) {
    if (p.deleted) continue;
    const d = debts.get(p.debtId);
    if (!d) return { ok: false, error: 'unknown debt ' + p.debtId };
    if (p.accountId && !acc.has(p.accountId)) return { ok: false, error: 'unknown account in debt payment ' + p.id };
  }
  return { ok: true, backup: b };
}

// ---------- legacy prototype (finance.html) import ----------

const LEGACY_CAT: Record<string, string> = {
  salary: 'salary', business: 'business', freelance: 'freelance', gift: 'gift', invest: 'investment', oin: 'other_income',
  food: 'food', shop: 'shopping', trans: 'transport', house: 'housing', inet: 'internet', phone: 'phone', edu: 'education',
  fun: 'entertainment', health: 'health', bills: 'bills', travel: 'travel', self: 'personal', oex: 'other_expense'
};
const LEGACY_ACC: Record<string, Account['type']> = { bank: 'bank', card: 'card', cash: 'cash', sav: 'savings', pers: 'personal', oth: 'other' };

export function defaultCategoryId(key: string): string {
  return deterministicUuid('category:' + key);
}

export function defaultCategories(now: number): Category[] {
  return DEFAULT_CATEGORIES.map((c, i) => ({
    id: defaultCategoryId(c.key),
    version: 0,
    updatedAt: now,
    deleted: 0,
    kind: c.kind,
    key: c.key,
    name: '',
    color: c.color,
    icon: c.icon,
    isDefault: 1,
    order: i
  }));
}

interface LegacyState {
  set: { cur: Currency; lang?: string; name?: string };
  acc: Array<{ id: string; name: string; type?: string; open: number; color?: string; desc?: string; arc?: boolean }>;
  tx: Array<{ id: string; type: 'in' | 'ex' | 'tr'; amt: number; date: string; desc?: string; note?: string; tags?: string[]; from?: string; to?: string; cat?: string; ts?: number }>;
}

export function fromPrototype(raw: unknown): unknown | null {
  const o = raw as LegacyState;
  if (!o || typeof o !== 'object' || !o.set || !Array.isArray(o.acc) || !Array.isArray(o.tx)) return null;
  if (o.set.cur !== 'toman' && o.set.cur !== 'rial') return null;
  const now = Date.now();
  const categories = defaultCategories(now);
  const today = new Date().toISOString().slice(0, 10);
  const accounts: Account[] = o.acc.map((a) => ({
    id: String(a.id), version: 0, updatedAt: now, deleted: 0, name: String(a.name ?? '').slice(0, 120) || '—',
    type: LEGACY_ACC[a.type ?? ''] ?? 'other', openingBalance: a.open, description: String(a.desc ?? ''),
    color: String(a.color ?? '#6a5cf6'), icon: '', createdAt: today, archived: a.arc ? 1 : 0
  }));
  const transactions: Txn[] = o.tx.map((x) => {
    const type = x.type === 'in' ? 'income' : x.type === 'ex' ? 'expense' : 'transfer';
    const key = LEGACY_CAT[x.cat ?? ''] ?? (type === 'income' ? 'other_income' : 'other_expense');
    return {
      id: String(x.id), version: 0, updatedAt: now, deleted: 0, type, amount: x.amt,
      fromAccountId: type === 'income' ? '' : String(x.from ?? ''), toAccountId: type === 'expense' ? '' : String(x.to ?? ''),
      categoryId: type === 'transfer' ? '' : defaultCategoryId(key), description: String(x.desc ?? ''), note: String(x.note ?? ''),
      tags: Array.isArray(x.tags) ? x.tags.map(String) : [], date: x.date, createdAt: x.ts ?? now, recurringId: ''
    };
  });
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now,
    appVersion: 'prototype',
    profile: { id: 'profile', version: 0, updatedAt: now, deleted: 0, currency: o.set.cur },
    settings: { userName: o.set.name ?? '', lang: o.set.lang === 'fa' ? 'fa' : 'en' },
    data: { accounts, categories, transactions, budgets: [], recurring: [], goals: [], goalEntries: [], images: [], debts: [], debtPayments: [] }
  };
}

// ---------- sync: defense-in-depth validation of decrypted remote records ----------

const SYNC_RECORD_SCHEMAS: Record<string, z.ZodTypeAny> = {
  profile: ProfileSchema,
  accounts: AccountSchema,
  categories: CategorySchema,
  transactions: TxnSchema,
  budgets: BudgetSchema,
  recurring: RecurringSchema,
  goals: GoalSchema,
  goalEntries: GoalEntrySchema,
  images: ImageSchema,
  debts: DebtSchema,
  debtPayments: DebtPaymentSchema
};

/**
 * True when a decrypted record from the sync server has the same shape a backup file must have.
 * Only devices that know the sync code can write (AES-GCM is authenticated), so this guards against
 * buggy/old clients and corrupted data rather than outsiders. Tombstones only need valid metadata.
 */
export function isValidSyncRecord(table: string, rec: unknown): boolean {
  const schema = SYNC_RECORD_SCHEMAS[table];
  if (!schema || !rec || typeof rec !== 'object') return false;
  if ((rec as { deleted?: unknown }).deleted === 1) return z.object(meta).safeParse(rec).success;
  return schema.safeParse(rec).success;
}
