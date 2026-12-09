# Taraz – database schema and migrations

## 1. Local database (browser, IndexedDB via Dexie)

Database name: `taraz`. Defined in `src/db/db.ts`. Current schema version: **1**.

All money fields are **integers** in the single app currency (`profile.currency`: `toman` | `rial`).
All dates are ISO `YYYY-MM-DD` (Gregorian) strings; Jalali is only a display/input format.

### Synced tables (every record has `id` UUID, `version`, `updatedAt`, `deleted` tombstone)

| table | key fields | notes |
|---|---|---|
| `profile` | `id='profile'`, `currency` | one row; the app currency |
| `accounts` | `name, type, openingBalance, description, color, icon, createdAt, archived` | **no balance column** – balances are derived |
| `categories` | `kind (income/expense), key, name, color, icon, isDefault, order` | default categories have deterministic UUIDs (`uuidv5-like("category:<key>")`) so two devices never duplicate them |
| `transactions` | `type, amount, fromAccountId, toAccountId, categoryId, description, note, tags[], date, createdAt, recurringId` | income uses `toAccountId`, expense uses `fromAccountId`, transfer uses both and has no category |
| `budgets` | `name, amount, categoryIds[], period (weekly/monthly/custom), startDate, endDate, rollover` | |
| `recurring` | `type, amount, accounts, categoryId, frequency, interval, calendar (jalali/gregorian), startDate, endDate, nextDate, anchorDay, enabled, mode (auto/confirm), remindDays, lastError` | generated transactions get id = deterministic UUID of `(ruleId, date)` |
| `goals` | `name, target, targetDate, description, imageId, color` | tracking only – never part of account balances |
| `goalEntries` | `goalId, kind (deposit/withdraw), amount, date, note` | saved amount = deposits − withdrawals |
| `images` | `dataUrl` | goal images, resized to ≤640px JPEG before storing |

Indexed fields (Dexie `stores`): see `src/db/db.ts`.

### Local-only tables

| table | purpose |
|---|---|
| `meta` | key/value: `settings` (language, theme, PIN hash+salt, defaults…) and `sync` (server URL, token, cursor) |
| `outbox` | sync operation queue, **one coalesced op per record** (`key = table:id`, `opId`, `baseVersion`, full record snapshot) |
| `conflicts` | records changed on two devices; both versions kept until the user chooses |
| `syncLog` | last 100 sync attempts |
| `backups` | automatic/manual restore points (full JSON backup, max 15) |

### Integrity rules (enforced in `src/db/repo.ts` + pure `src/lib/ledger.ts`)

* Every multi-record change runs in **one Dexie read-write transaction** (atomic).
* Balance = opening balance + Σ ledger effects; computed on read, never stored.
* Before saving/editing/deleting a transaction, the ledger is evaluated with the old version removed; any change that would make an affected account negative is rejected.
* Accounts with transactions or recurring rules can only be archived.
* Deletes are tombstones (`deleted = 1`) so history and sync are preserved.

### Migrations

Dexie migrations are declared with `this.version(n).stores({...}).upgrade(tx => ...)`.
**Never edit an existing version.** To change the schema, add a new block below version 1, e.g.:

```ts
this.version(2).stores({ transactions: 'id, date, type, fromAccountId, toAccountId, categoryId, recurringId, deleted, updatedAt' })
  .upgrade(async (tx) => { /* transform records */ });
```

The backup file format has its own `schemaVersion` (currently 1, validated with Zod in `src/lib/backupSchema.ts`).
Old prototype exports (`finance.html`) are converted automatically on import.

## 2. Sync server database (SQLite, `server/`)

File: `TARAZ_DB` (default `server/data/taraz-sync.db`). Migrations in `server/src/migrations.ts`, recorded in `schema_migrations`, applied automatically at start (or `npm run migrate`).

| table | columns | purpose |
|---|---|---|
| `records` | `tbl, id, version, deleted, updated_at, data (JSON), seq, device_id` | latest version of every record; `seq` = global change counter used by pull |
| `record_versions` | `tbl, id, version, device_id, op_id, at` | which device wrote which version (conflict rule) |
| `ops` | `op_id, device_id, tbl, id, status, version, at` | idempotency: an op id is applied at most once |
| `meta` | `key, value` | `seq` counter |
| `schema_migrations` | `version, name, applied_at` | migration history |
