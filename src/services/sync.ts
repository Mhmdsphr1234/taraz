// Client side of optional, end-to-end encrypted sync (protocol v2, see docs/SYNC.md).
//
// Sync is OFF by default and the app works fully offline without it. A user turns it on by creating a
// "sync space" (the device makes a random sync code) or joining one with the code from another device.
// Every record is encrypted on the device (src/lib/e2e.ts); the server stores only ids, versions,
// timestamps, tombstone flags, a keyed content hash and ciphertext.
//
//   GET  /api/sync/pull?since=<cursor>&limit=N -> { changes: [{table,id,version,seq,deleted,updatedAt,data}], cursor, more }
//   POST /api/sync/push { deviceId, ops: [{opId,table,id,baseVersion,deleted,updatedAt,hash,data}] }
//        -> { results: [{opId, status: 'applied'|'duplicate'|'conflict'|'rejected', version, change?, error?}] }
//
// Rules: pull first (never overwrite a record that has a pending local change), then push the coalesced
// outbox. Server-side conflicts never overwrite newer data: the server copy is kept locally and the local
// copy is stored in `conflicts` for the user to choose.
import type { TarazDB } from '../db/db';
import { getSettings, getSyncSettings, putRecord, queueOp, updateSettings, updateSyncSettings, AppError } from '../db/repo';
import type { ConflictRec, OutboxOp, SyncMeta, SyncTable } from '../lib/types';
import { SYNC_TABLES } from '../lib/types';
import { isValidSyncRecord } from '../lib/backupSchema';
import { uuid } from '../lib/uuid';
import { contentHash, decryptRecord, deriveKeys, encryptRecord, generateCode, isValidCode, formatCode, type SpaceKeys } from '../lib/e2e';

/** Default public sync server (end-to-end encrypted). Can be changed in Sync → Advanced for self-hosting. */
export const DEFAULT_SYNC_URL = 'https://taraz.lmnop.dpdns.org';

export interface RemoteChange {
  table: SyncTable;
  id: string;
  version: number;
  seq: number;
  record: SyncMeta & Record<string, unknown>;
}

export interface PushResult {
  opId: string;
  status: 'applied' | 'duplicate' | 'conflict' | 'rejected';
  version: number;
  record?: SyncMeta & Record<string, unknown>;
  error?: string;
}

interface EncChange { table: string; id: string; version: number; seq: number; deleted: number; updatedAt: number; data: string }
interface EncResult { opId: string; status: PushResult['status']; version: number; change?: EncChange; error?: string }

export interface SyncOutcome {
  pushed: number;
  pulled: number;
  conflicts: number;
  rejected: number;
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
const defaultFetch: FetchLike = (u, i) => fetch(u, i);

/**
 * Server used when none is set: the web app talks to the site it was loaded from (the official site, or a
 * self-hosted Node server that serves the app), the Android/Windows apps to DEFAULT_SYNC_URL.
 */
export function defaultServerUrl(): string {
  const native = import.meta.env?.MODE === 'native';
  if (!native && typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) return location.origin;
  return DEFAULT_SYNC_URL;
}

export function serverUrl(url: string | undefined): string {
  return (url && url.trim() ? url.trim() : defaultServerUrl()).replace(/\/+$/, '');
}

async function call<T>(f: FetchLike, url: string, token: string | null, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await f(url, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers ?? {}) } });
  } catch {
    throw new AppError('offline');
  }
  if (res.status === 401) throw new AppError('unauthorized');
  if (res.status === 429) throw new AppError('rate_limited');
  if (res.status === 413) throw new AppError('too_large');
  if (res.status >= 500) throw new AppError('unavailable');
  if (!res.ok) throw new AppError('http_' + res.status);
  try {
    return (await res.json()) as T;
  } catch {
    throw new AppError('bad_server');
  }
}

/** Check that a server speaks protocol v2 (no secrets needed). */
export async function testConnection(url: string, f: FetchLike = defaultFetch): Promise<boolean> {
  const r = await call<{ ok: boolean; protocol?: number }>(f, serverUrl(url) + '/api/info', null);
  if (!r.ok || r.protocol !== 2) throw new AppError('bad_server');
  return true;
}

const isSyncTable = (t: string): t is SyncTable => (SYNC_TABLES as readonly string[]).includes(t);

async function decryptChange(keys: SpaceKeys, c: EncChange): Promise<RemoteChange | null> {
  if (!isSyncTable(c.table)) return null;
  let rec: Record<string, unknown>;
  try {
    rec = await decryptRecord(keys, c.table, c.id, c.data);
  } catch {
    throw new AppError('decrypt_failed');
  }
  const record = { ...rec, id: c.id, version: c.version, deleted: c.deleted ? 1 : 0, updatedAt: c.updatedAt };
  if (!isValidSyncRecord(c.table, record)) {
    console.warn('taraz sync: ignoring malformed record', c.table, c.id);
    return null;
  }
  return { table: c.table, id: c.id, version: c.version, seq: c.seq, record: record as RemoteChange['record'] };
}

/** Apply pulled changes. Returns how many were applied. Throws 'currency_mismatch' before touching data if needed. */
export async function applyRemoteChanges(db: TarazDB, changes: RemoteChange[]): Promise<number> {
  return db.transaction('rw', [...SYNC_TABLES, 'outbox'], async () => {
    const prof = changes.find((c) => c.table === 'profile');
    if (prof) {
      const local = await db.profile.get('profile');
      const pendingOthers = (await db.outbox.toArray()).some((o) => o.table !== 'profile');
      if (local && local.currency !== prof.record.currency && pendingOthers) throw new AppError('currency_mismatch');
    }
    let applied = 0;
    for (const ch of changes) {
      if (!isSyncTable(ch.table)) continue;
      const pending = await db.outbox.get(`${ch.table}:${ch.id}`);
      if (pending) continue; // local change wins locally until pushed; the server decides conflicts
      const table = db.table(ch.table);
      const local = (await table.get(ch.id)) as SyncMeta | undefined;
      if (local && local.version >= ch.version) continue;
      await table.put({ ...ch.record, id: ch.id, version: ch.version });
      applied += 1;
    }
    return applied;
  });
}

/** Apply server answers to pushed ops. Returns the number of conflicts and rejected ops. */
export async function applyPushResults(db: TarazDB, sent: OutboxOp[], results: PushResult[]): Promise<{ conflicts: number; rejected: number; error: string }> {
  const byOp = new Map(sent.map((o) => [o.opId, o]));
  return db.transaction('rw', [...SYNC_TABLES, 'outbox', 'conflicts'], async () => {
    let conflicts = 0;
    let rejected = 0;
    let error = '';
    for (const r of results) {
      const op = byOp.get(r.opId);
      if (!op) continue;
      const table = db.table(op.table);
      const current = await db.outbox.get(op.key);
      if (r.status === 'applied' || r.status === 'duplicate') {
        const local = (await table.get(op.recordId)) as SyncMeta | undefined;
        if (local && local.version < r.version) await table.put({ ...local, version: r.version });
        if (current && current.opId === op.opId) await db.outbox.delete(op.key);
        else if (current) await db.outbox.put({ ...current, baseVersion: r.version });
      } else if (r.status === 'conflict' && r.record) {
        conflicts += 1;
        const remote = r.record;
        const c: ConflictRec = { id: uuid(), table: op.table, recordId: op.recordId, local: current?.record ?? op.record, remote, detectedAt: Date.now() };
        await db.conflicts.put(c);
        await table.put({ ...remote, id: op.recordId, version: r.version });
        await db.outbox.delete(op.key);
      } else {
        // rejected by the server (e.g. too large or space full): drop the op so it doesn't block the queue;
        // the record stays on this device and the reason is shown in the sync history.
        rejected += 1;
        error = r.error || 'rejected';
        if (current && current.opId === op.opId) await db.outbox.delete(op.key);
      }
    }
    return { conflicts, rejected, error };
  });
}

let running: Promise<SyncOutcome> | null = null;

/** Run one full sync cycle (pull, push). Concurrent calls share the same run. */
export function syncNow(db: TarazDB, f: FetchLike = defaultFetch): Promise<SyncOutcome> {
  if (!running) running = doSync(db, f).finally(() => { running = null; });
  return running;
}

async function pullAll(f: FetchLike, url: string, keys: SpaceKeys, since: number, onPage: (changes: RemoteChange[], cursor: number) => Promise<void>) {
  let cursor = since;
  for (let i = 0; i < 10_000; i += 1) {
    const r = await call<{ changes: EncChange[]; cursor: number; more: boolean }>(f, `${url}/api/sync/pull?since=${cursor}&limit=500`, keys.token);
    const changes: RemoteChange[] = [];
    for (const c of r.changes) {
      const d = await decryptChange(keys, c);
      if (d) changes.push(d);
    }
    cursor = r.cursor;
    await onPage(changes, cursor);
    if (!r.more) break;
  }
}

async function doSync(db: TarazDB, f: FetchLike): Promise<SyncOutcome> {
  const s = await getSyncSettings(db);
  if (!s.enabled || !s.code) throw new AppError('not_configured');
  let deviceId = (await getSettings(db)).deviceId;
  if (!deviceId) deviceId = (await updateSettings(db, { deviceId: uuid() })).deviceId;
  const url = serverUrl(s.url);
  const out: SyncOutcome = { pushed: 0, pulled: 0, conflicts: 0, rejected: 0 };
  let rejectMsg = '';
  try {
    const keys = await deriveKeys(s.code);
    // 1) pull
    await pullAll(f, url, keys, s.cursor, async (changes, cursor) => {
      out.pulled += await applyRemoteChanges(db, changes);
      await updateSyncSettings(db, { cursor });
    });
    // 2) push in batches; ops edited during a push stay queued (with an updated baseVersion) for the next cycle
    const sent = new Set<string>();
    for (let i = 0; i < 10_000; i += 1) {
      const ops = (await db.outbox.orderBy('createdAt').toArray()).filter((o) => !sent.has(o.opId)).slice(0, 200);
      if (!ops.length) break;
      ops.forEach((o) => sent.add(o.opId));
      const encOps = [];
      for (const o of ops) {
        encOps.push({
          opId: o.opId,
          table: o.table,
          id: o.recordId,
          baseVersion: o.baseVersion,
          deleted: o.record.deleted ? 1 : 0,
          updatedAt: Number(o.record.updatedAt) || 0,
          hash: await contentHash(keys, o.table, o.record),
          data: await encryptRecord(keys, o.table, o.recordId, o.record)
        });
      }
      const r = await call<{ results: EncResult[] }>(f, `${url}/api/sync/push`, keys.token, {
        method: 'POST',
        body: JSON.stringify({ deviceId, ops: encOps })
      });
      const results: PushResult[] = [];
      for (const x of r.results) {
        const remote = x.change ? await decryptChange(keys, x.change) : null;
        results.push({ opId: x.opId, status: x.status, version: x.version, record: remote?.record, error: x.error });
      }
      const applied = await applyPushResults(db, ops, results);
      out.conflicts += applied.conflicts;
      out.rejected += applied.rejected;
      if (applied.error) rejectMsg = applied.error;
      out.pushed += results.filter((x) => x.status === 'applied' || x.status === 'duplicate').length;
    }
    await updateSyncSettings(db, { lastSyncAt: Date.now() });
    await db.syncLog.add({ at: Date.now(), ok: true, pushed: out.pushed, pulled: out.pulled, conflicts: out.conflicts, message: out.rejected ? `rejected:${out.rejected}:${rejectMsg}` : '' });
    await trimLog(db);
    return out;
  } catch (e) {
    const code = e instanceof AppError ? e.code : String((e as Error)?.message ?? e);
    await db.syncLog.add({ at: Date.now(), ok: false, pushed: out.pushed, pulled: out.pulled, conflicts: out.conflicts, message: code });
    await trimLog(db);
    throw e;
  }
}

async function trimLog(db: TarazDB) {
  const n = await db.syncLog.count();
  if (n > 100) {
    const old = await db.syncLog.orderBy('at').limit(n - 100).primaryKeys();
    await db.syncLog.bulkDelete(old);
  }
}

/** Resolve a conflict: keep the local copy (re-queued on top of the server version) or the server copy. */
export async function resolveConflict(db: TarazDB, id: string, keep: 'mine' | 'server'): Promise<void> {
  await db.transaction('rw', [...SYNC_TABLES, 'outbox', 'conflicts'], async () => {
    const c = await db.conflicts.get(id);
    if (!c) return;
    if (keep === 'mine') {
      const current = (await db.table(c.table).get(c.recordId)) as SyncMeta | undefined;
      const version = Math.max(current?.version ?? 0, c.remote.version);
      await putRecord(db, c.table, { ...c.local, version });
    }
    await db.conflicts.delete(id);
  });
}

// ---------------- sync spaces (create / join / leave) ----------------

/** Queue every local record for upload to a new space (versions start from 0 on every server). */
export async function requeueAll(db: TarazDB): Promise<void> {
  await db.transaction('rw', [...SYNC_TABLES, 'outbox', 'conflicts'], async () => {
    await db.outbox.clear();
    await db.conflicts.clear();
    for (const t of SYNC_TABLES) {
      const rows = (await db.table(t).toArray()) as SyncMeta[];
      for (const r of rows) {
        const rec = { ...r, version: 0 };
        await db.table(t).put(rec);
        await queueOp(db, t, rec);
      }
    }
  });
}

/** True when this device holds nothing the user entered (only the defaults from setup). */
export async function hasUserData(db: TarazDB): Promise<boolean> {
  const live = async (t: SyncTable) => (await db.table(t).filter((r: SyncMeta) => !r.deleted).count()) > 0;
  for (const t of ['accounts', 'transactions', 'budgets', 'recurring', 'goals'] as SyncTable[]) if (await live(t)) return true;
  return false;
}

/** Start a new sync space with this device's data. Returns the new code (show it as text + QR). */
export async function createSpace(db: TarazDB, f: FetchLike = defaultFetch, url = ''): Promise<string> {
  const code = await generateCode();
  const keys = await deriveKeys(code);
  const h = await call<{ records: number }>(f, serverUrl(url) + '/api/health', keys.token);
  if (h.records > 0) throw new AppError('space_not_empty'); // practically impossible with 120 random bits
  await requeueAll(db);
  await updateSyncSettings(db, { enabled: true, code, cursor: 0, lastSyncAt: 0, url });
  try { await syncNow(db, f); } catch { /* the space exists; the upload is retried automatically and shown in the sync history */ }
  return code;
}

/**
 * Join an existing space with its code.
 * - Space has data and this device has none of its own → this device takes the space's data (clean start).
 * - Otherwise both are merged: all local records are uploaded; identical copies merge silently and
 *   real differences show up as conflicts to resolve.
 */
export async function joinSpace(db: TarazDB, input: string, f: FetchLike = defaultFetch, url = ''): Promise<{ mode: 'replaced' | 'merged'; outcome: SyncOutcome }> {
  if (!(await isValidCode(input))) throw new AppError('bad_code');
  const code = formatCode(input);
  const keys = await deriveKeys(code);
  const base = serverUrl(url);
  const h = await call<{ records: number }>(f, base + '/api/health', keys.token);
  let mode: 'replaced' | 'merged' = 'merged';
  if (h.records > 0 && !(await hasUserData(db))) {
    // download everything first (decrypting proves the code), then swap local data in one transaction
    const all: RemoteChange[] = [];
    let cursor = 0;
    await pullAll(f, base, keys, 0, async (changes, c) => { all.push(...changes); cursor = c; });
    if (!all.some((c) => c.table === 'profile')) throw new AppError('bad_server');
    await db.transaction('rw', [...SYNC_TABLES, 'outbox', 'conflicts'], async () => {
      for (const t of SYNC_TABLES) await db.table(t).clear();
      await db.outbox.clear();
      await db.conflicts.clear();
      for (const ch of all) await db.table(ch.table).put({ ...ch.record, id: ch.id, version: ch.version });
    });
    await updateSyncSettings(db, { enabled: true, code, cursor, lastSyncAt: 0, url });
    mode = 'replaced';
  } else {
    await requeueAll(db);
    await updateSyncSettings(db, { enabled: true, code, cursor: 0, lastSyncAt: 0, url });
  }
  const outcome = await syncNow(db, f);
  return { mode, outcome };
}

/** Stop syncing on this device. With deleteRemote, also erase this space's data on the server (all devices lose sync). */
export async function leaveSpace(db: TarazDB, opts: { deleteRemote?: boolean } = {}, f: FetchLike = defaultFetch): Promise<void> {
  const s = await getSyncSettings(db);
  if (opts.deleteRemote && s.code) {
    const keys = await deriveKeys(s.code);
    await call(f, serverUrl(s.url) + '/api/space', keys.token, { method: 'DELETE' });
  }
  await updateSyncSettings(db, { enabled: false, code: '', cursor: 0, lastSyncAt: 0 });
}

/** Link that opens the web app and pre-fills the join code (used in the QR code). */
export function joinLink(code: string): string {
  return `${defaultServerUrl()}/#/sync?join=${formatCode(code)}`;
}
