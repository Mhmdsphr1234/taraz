# Taraz – database schema and migrations

## 1. Local database (browser, IndexedDB via Dexie)

Database name: `taraz`. Defined in `src/db/db.ts`. Current schema version: **3** (v1 = app ≤ 1.2.0, v2 = app 1.3.0, v3 = app 1.4.0).

All money fields are **integers** in the single app currency (`profile.currency`: `toman` | `rial`).
All dates are ISO `YYYY-MM-DD` (Gregorian) strings; Jalali is only a display/input format.

### Synced tables (every record has `id` UUID, `version`, `updatedAt`, `deleted` tombstone)

| table | key fields | notes |
|---|---|---|
| `profile` | `id='profile'`, `currency` | one row; the app currency |
| `accounts` | `name, type, openingBalance, description, color, icon, createdAt, archived, order` | **no balance column** – balances are derived. `order` (v2, optional in backups) = position in the Cards tab; records without it sort after ordered ones by `createdAt`, name, id |
| `categories` | `kind (income/expense), key, name, color, icon, isDefault, order` | default categories have deterministic UUIDs (`uuidv5-like("category:<key>")`) so two devices never duplicate them |
| `transactions` | `type, amount, fromAccountId, toAccountId, categoryId, description, note, tags[], date, createdAt, recurringId` | income uses `toAccountId`, expense uses `fromAccountId`, transfer uses both and has no category |
| `budgets` | `name, amount, categoryIds[], period (weekly/monthly/custom), startDate, endDate, rollover` | |
| `recurring` | `type, amount, accounts, categoryId, frequency, interval, calendar (jalali/gregorian), startDate, endDate, nextDate, anchorDay, enabled, mode (auto/confirm), remindDays, lastError` | generated transactions get id = deterministic UUID of `(ruleId, date)` |
| `goals` | `name, target, targetDate, description, imageId, color` | tracking only – never part of account balances |
| `goalEntries` | `goalId, kind (deposit/withdraw), amount, date, note` | saved amount = deposits − withdrawals |
| `images` | `dataUrl` | goal images, resized to ≤640px JPEG before storing |
| `debts` (v3) | `kind (owe/owed), person, amount, description, date, dueDate ('' = none), note, accountId ('' = record only), createdAt` | debts (`owe` = I owe) and receivables (`owed` = owed to me). **No remaining/paid/status column** – derived from `debtPayments`. People are not a table: the people list = distinct `person` names, grouped by a normalised key (trim, single spaces, ي/ى→ی, ك→ک, lower case) |
| `debtPayments` (v3) | `debtId, amount, date, note, accountId ('' = record only), createdAt` | partial/full settlements. remaining = `amount − Σ live payments` (never below 0 in the UI) |

Indexed fields (Dexie `stores`): see `src/db/db.ts`.

### Local-only tables

| table | purpose |
|---|---|
| `meta` | key/value: `settings` (language, theme, PIN hash+salt, defaults…) and `sync` (enabled, server URL – empty = default –, sync code, cursor, last sync) |
| `outbox` | sync operation queue, **one coalesced op per record** (`key = table:id`, `opId`, `baseVersion`, full record snapshot) |
| `conflicts` | records changed on two devices; both versions kept until the user chooses |
| `syncLog` | last 100 sync attempts |
| `backups` | automatic/manual restore points (full JSON backup, max 15) |

### Integrity rules (enforced in `src/db/repo.ts` + pure `src/lib/ledger.ts`)

* Every multi-record change runs in **one Dexie read-write transaction** (atomic).
* Balance = opening balance + Σ ledger effects; computed on read, never stored.
* Before saving/editing/deleting a transaction, the ledger is evaluated with the old version removed; any change that would make an affected account negative is rejected.
* Accounts with transactions, recurring rules or linked debts/settlements can only be archived.
* **Debts & receivables** (`src/lib/debts.ts`): a debt or settlement with an `accountId` produces a *derived* ledger entry
  (`debtMoves()`): a one-sided `transfer` (the other side is `''` = outside the app). Direction: lending (`owed`) takes money
  out, borrowing (`owe`) brings it in; a settlement goes the other way. These entries are added to the transactions only where
  balances are computed (`ledgerCtx` in the repo, `data.ledger` in the UI: balances, the no-negative guard, balance history) and
  are never stored; reports, budgets and dashboard income/expense read only the stored transactions, so debt money is never
  income or expense. Rules: a settlement can't exceed the remaining amount (`err_overpay`), a debt's amount can't go below what is
  settled, settlement dates are on/after the debt date, new movements need an active account, and every create/edit/delete
  (deleting a debt also tombstones its settlements) runs in one transaction with the no-negative check over all affected entries.
* Deletes are tombstones (`deleted = 1`) so history and sync are preserved.

### Migrations

Dexie migrations are declared with `this.version(n).stores({...}).upgrade(tx => ...)`.
**Never edit an existing version.** To change the schema, add a new block below version 1, e.g.:

```ts
this.version(2).stores({ transactions: 'id, date, type, fromAccountId, toAccountId, categoryId, recurringId, deleted, updatedAt' })
  .upgrade(async (tx) => { /* transform records */ });
```

History:

* **v2 (app 1.3.0)** – additive: index `order` on `accounts`; the upgrade gives every account an order (the card that was the
  default first, then by creation date), clears `settings.defaultAccountId` (the default then follows the order), and does not touch
  `updatedAt`/`version` or queue sync ops (two devices upgrading never conflict). Covered by `tests/accounts-order.test.ts`
  (a real v1 database is created, filled and upgraded).

* **v3 (app 1.4.0)** – additive: new tables `debts` (`id, deleted, kind, dueDate`) and `debtPayments` (`id, debtId, deleted`).
  No existing record is touched and no sync op is queued. If sync is set up, the pull cursor in `meta.sync` is reset to 0 once,
  because a device on 1.3.0 skipped records of tables it did not know (debts written by a device that updated earlier); the full
  pull never overwrites newer or pending local data. Covered by `tests/debts.test.ts` (real v2 and v1 databases are created,
  filled and upgraded).

The backup file format has its own `schemaVersion` (still 1, validated with Zod in `src/lib/backupSchema.ts`): `accounts[].order` is optional, so
backups from 1.2.0 and older import fine (cards get an order on import), and 1.2.0 can still import a 1.3.0 backup (it ignores `order`).
`data.debts` and `data.debtPayments` (1.4.0) are optional (default `[]`), so older backups import; app 1.3.0 validates `data`
with a Zod object that strips unknown keys, so it imports a 1.4.0 backup without the debts (linked debt movements are then
missing from its balances). Referential checks: a live settlement must point to a debt in the file, linked `accountId`s must exist.
Old prototype exports (`finance.html`) are converted automatically on import.

## 2. Sync server database (SQLite, `server/`)

File: `TARAZ_DB` (default `server/data/taraz-sync.db`). Migrations in `server/src/migrations.ts`, recorded in `schema_migrations`, applied automatically at start (or `npm run migrate`).

Protocol v2 (end-to-end encrypted, many sync spaces; same schema in each Cloudflare Durable Object, see `server/src/core.ts`). Migration 2 renamed the v1 plaintext tables to `legacy_v1_*`.

| table | columns | purpose |
|---|---|---|
| `e2e_spaces` | `space, seq, records, chars, created_at, last_at` | one row per sync space (space = SHA-256 of the device token); per-space change counter and size for limits |
| `e2e_records` | `space, tbl, id, version, deleted, updated_at, hash, data (ciphertext), seq, device_id` | latest version of every record; `seq` drives pull; `hash` = keyed content hash |
| `e2e_versions` | `space, tbl, id, version, device_id, at` | which device wrote which version (conflict rule) |
| `e2e_ops` | `space, op_id, device_id, tbl, id, status, version, at` | idempotency: an op id is applied at most once per space (pruned after 90 days) |
| `schema_migrations` | `version, name, applied_at` | migration history |
