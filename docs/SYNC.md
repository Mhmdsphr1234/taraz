# Taraz sync – how it works (protocol v2)

Sync is **optional and off by default**. Without it the app is fully offline and makes no network requests
with your data. When it is on, data is **end-to-end encrypted**: the server cannot read amounts, names,
descriptions or anything else.

## Sync spaces and the sync code

* "Create sync space" on one device generates a random **sync code**: 120 random bits + a 20-bit checksum,
  written as 28 Crockford-base32 characters in 7 groups (`7KQ2-MX9D-…`). Look-alikes are tolerated
  (`O`→`0`, `I`/`L`→`1`, case and dashes ignored); the checksum catches typos before joining.
* Other devices "join" by typing the code or scanning its QR code. The QR holds
  `https://<server>/#/sync?join=<code>`, so a phone camera opens the web app with the code filled in.
* Everything is derived from the code on the device (`src/lib/e2e.ts`):
  * `master = PBKDF2-SHA256(code, "taraz-sync-v2", 100 000 iterations)`
  * `token  = HKDF(master, "taraz/auth")` – sent as `Authorization: Bearer <token>`
  * `encKey = HKDF(master, "taraz/enc")` – AES-256-GCM, never leaves the device
  * `macKey = HKDF(master, "taraz/mac")` – HMAC-SHA256 for the content hash
  * `spaceId = SHA-256(token)` (hex) – computed by the server from the token; the server never sees the code or keys.
* Joining: if the space has data and this device has none of its own (only the defaults from setup), the device
  takes the space's data (downloaded and decrypted first, then swapped in one transaction). Otherwise all
  local records are uploaded and merged; identical copies merge silently, real differences become conflicts.
* "Stop syncing on this device" keeps local data. "Delete data from server" (`DELETE /api/space`) erases the
  space on the server; local data on every device stays.

## What the server stores

Per record: space id, table name, record id (random UUID), version, `updatedAt`, `deleted` flag,
a 32-char keyed content hash (HMAC – equal for identical content, meaningless without the code) and the
payload `"1." + base64(iv ‖ AES-GCM(JSON))`, with `taraz2|table|id` as additional authenticated data (a
payload can't be moved to another record). Plus the idempotency log (op ids) and which device wrote which version.

## Protocol

* `GET /api/info` (no auth) → `{ ok, name: "taraz-sync", protocol: 2, e2e: true, limits }`
* `GET /api/health` → `{ ok, protocol, records, seq, bytes }`
* `GET /api/sync/pull?since=<cursor>&limit=500` → `{ changes: [{table,id,version,seq,deleted,updatedAt,data}], cursor, more }`
* `POST /api/sync/push` `{ deviceId, ops: [{ opId, table, id, baseVersion, deleted, updatedAt, hash, data }] }`
  → `{ results: [{ opId, status: applied|duplicate|conflict|rejected, version, change?, error? }] }`
* `DELETE /api/space` → `{ ok }`

## Client cycle (`src/services/sync.ts`)

1. **Pull** every change after the local cursor and decrypt it. A pulled record is applied only if it is newer
   than the local copy **and** the record has no pending local change.
2. **Push** the outbox (one coalesced op per record, oldest first, batches of 200), each record encrypted.
3. Server answers per op:
   * `applied` / `duplicate` → local `version` updated, op removed (if the record was edited again meanwhile, the op stays with an updated `baseVersion`).
   * `conflict` → the **server's newer copy is kept** locally and the local copy is stored in `conflicts`. The user chooses *keep this device* (re-queued on top of the server version) or *keep server* in Sync.
   * `rejected` (too large, space full, invalid) → op dropped, record stays local, reason shown in the sync history.

Runs on app start, when the device comes online, when the app becomes visible, 5 seconds after local changes,
and every 5 minutes while open (if "sync automatically" is on), or with "Sync now". Offline, changes queue up.

## Server rules (`server/src/core.ts`, shared by the Worker and the Node server)

* **Idempotent**: an `opId` is applied once per space; resending returns the earlier result (safe after a lost response).
* **Never overwrite newer data**: an op is accepted only when `baseVersion` equals the current server version,
  or the content hash is identical, or every newer version was written by the same device. Otherwise → `conflict`.
* Deletes are tombstones, so they sync like any other change.
* **Table allow-list** (`TABLES`): `profile, accounts, categories, transactions, budgets, recurring, goals, goalEntries, images`,
  and since 1.4.0 `debts, debtPayments`. An older server answers `rejected` ("bad table") for the new tables, so update a
  self-hosted server together with the apps. Older apps (1.3.0) skip records of tables they don't know; when they update,
  DB migration v3 restarts their pull once so those records arrive.
* Each push batch is one SQLite transaction.
* **Abuse limits**: payload ≤ 1 500 000 chars per record, ≤ 100 000 records and ≤ 200 M chars per space,
  ≤ 500 ops and ≤ 8 MB per push, 240 requests/min per space, 600 requests/min per IP (Worker, per isolate).
  Idempotency log entries older than 90 days are pruned.
* CORS: the official app origins (`app://taraz` Windows, `https://localhost` / `capacitor://localhost` Android,
  `http://localhost:*`) are allowed; the web app calls its own origin. Extra origins: `TARAZ_CORS` (Node).

## Where it runs

* **Public server**: Cloudflare Worker `taraz` at `https://taraz.lmnop.dpdns.org` – the same Worker serves the PWA
  and `/api`; one SQLite-backed Durable Object (`SyncSpace`) per sync space. See `docs/DEPLOY.md`.
* **Self-hosted**: `server/` (Node 22.13+, built-in `node:sqlite`), one SQLite file for all spaces. Migration 2
  retires the v1 plaintext tables (renamed to `legacy_v1_*`); v1 clients (single shared token) are not supported.
* Web app default server = the origin it was loaded from; Android/Windows apps default to `https://taraz.lmnop.dpdns.org`.
  Any server can be set under Sync → Advanced.

## Known limits (honest)

* Metadata is visible to the server: table names, record ids, versions, timestamps, sizes, counts and which
  device id wrote what (e.g. roughly how many transactions a space has). Contents are not.
* Whoever has the code has full access to that space. There is no account and no recovery: if every device
  and the code are lost, the encrypted server copy is unreadable (local backups still work).
* Ledger rules are enforced when a change is made on a device. Two devices that both spend offline from the
  same account can, after sync, leave that account below zero. The balance is still exactly the sum of the
  history and the Accounts page shows a warning so you can fix it.
* Changing currency (×10/÷10) on one device while another device has unsynced changes is blocked on that
  device's next pull with a clear message; sync the other device first.
* Restoring a backup on a synced device re-queues all records; records that differ from the server appear as conflicts.
* The public server runs on a free Cloudflare plan and a free `dpdns.org` domain, which some Iranian networks filter.
