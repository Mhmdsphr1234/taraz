# Taraz sync – how it works

Sync is optional and only talks to **your own** server (`server/`). Nothing is sent anywhere else.

## Protocol

* `GET /api/health` – check token, returns counts.
* `GET /api/sync/pull?since=<cursor>&limit=500` → `{ changes: [{table,id,version,seq,record}], cursor, more }`
* `POST /api/sync/push` `{ deviceId, ops: [{ opId, table, id, baseVersion, record }] }` → `{ results: [{ opId, status, version, record? }] }`

All requests need `Authorization: Bearer <TARAZ_TOKEN>`.

## Client cycle (`src/services/sync.ts`)

1. **Pull** every change after the local cursor. A pulled record is applied only if it is newer than the local copy **and** the record has no pending local change.
2. **Push** the outbox (one coalesced op per record, oldest first, batches of 200).
3. Server answers per op:
   * `applied` / `duplicate` → local `version` updated, op removed (if the record was edited again meanwhile, the op stays with an updated `baseVersion`).
   * `conflict` → the **server's newer copy is kept** locally and the local copy is stored in `conflicts`. The user chooses *keep this device* (re-queued on top of the server version) or *keep server* in Settings → Sync.

Runs on app start, when the device comes online, 5 seconds after local changes, and every 15 minutes (if "sync automatically" is on), or with "Sync now".

## Server rules (`server/src/store.ts`)

* **Idempotent**: an `opId` is applied once; resending returns the earlier result (safe after a lost response).
* **Never overwrite newer data**: an op is accepted only when `baseVersion` equals the current server version, or the content is identical, or every newer version was written by the same device. Otherwise → `conflict` (nothing is overwritten).
* Deletes are tombstones, so they sync like any other change.
* Each push batch runs in one SQLite transaction.

## Known limits (honest)

* Ledger rules are enforced when a change is made on a device. Two devices that both spend offline from the same account can, after sync, leave that account below zero. The balance is still exactly the sum of the history (never inconsistent) and the Accounts page shows a warning so you can fix it.
* Changing currency (×10/÷10) on one device while another device has unsynced changes is blocked on that device's next pull with a clear message; sync the other device first.
* Restoring a backup on a synced device re-queues all records; records that differ from the server appear as conflicts for you to resolve.
* Auth is a single shared token (personal use). Use HTTPS (reverse proxy or tunnel) when the server is reachable from the internet.
