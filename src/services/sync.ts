// Client side of self-hosted sync.
// Protocol (see server/README and docs/SYNC.md):
//   GET  /api/sync/pull?since=<cursor>&limit=N -> { changes: [{table,id,version,record,seq}], cursor, more }
//   POST /api/sync/push { deviceId, ops: [{opId,table,id,baseVersion,record}] }
//        -> { results: [{opId, status: 'applied'|'duplicate'|'conflict', version, record?}] }
// Rules: pull first (never overwrite a record that has a pending local change), then push the
// coalesced outbox. Server-side conflicts never overwrite newer data: the server copy is kept locally and
// the local copy is stored in `conflicts` for the user to choose.
import type { TarazDB } from '../db/db';
import { getSettings, getSyncSettings, putRecord, updateSyncSettings, AppError } from '../db/repo';
import type { ConflictRec, OutboxOp, SyncMeta, SyncTable } from '../lib/types';
import { SYNC_TABLES } from '../lib/types';
import { uuid } from '../lib/uuid';

export interface RemoteChange {
  table: SyncTable;
  id: string;
  version: number;
  seq: number;
  record: SyncMeta & Record<string, unknown>;
}

export interface PushResult {
  opId: string;
  status: 'applied' | 'duplicate' | 'conflict';
  version: number;
  record?: SyncMeta & Record<string, unknown>;
}

export interface SyncOutcome {
  pushed: number;
  pulled: number;
  conflicts: number;
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function base(url: string) {
  return url.replace(/\/+$/, '');
}

async function call<T>(f: FetchLike, url: string, token: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await f(url, { ...init, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  } catch {
    throw new AppError('offline');
  }
  if (res.status === 401) throw new AppError('unauthorized');
  if (!res.ok) throw new AppError('http_' + res.status);
  return (await res.json()) as T;
}

export async function testConnection(url: string, token: string, f: FetchLike = fetch): Promise<boolean> {
  const r = await call<{ ok: boolean }>(f, base(url) + '/api/health', token);
  return !!r.ok;
}

const isSyncTable = (t: string): t is SyncTable => (SYNC_TABLES as readonly string[]).includes(t);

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

/** Apply server answers to pushed ops. */
export async function applyPushResults(db: TarazDB, sent: OutboxOp[], results: PushResult[]): Promise<number> {
  const byOp = new Map(sent.map((o) => [o.opId, o]));
  return db.transaction('rw', [...SYNC_TABLES, 'outbox', 'conflicts'], async () => {
    let conflicts = 0;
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
      } else {
        conflicts += 1;
        const remote = r.record!;
        const c: ConflictRec = { id: uuid(), table: op.table, recordId: op.recordId, local: current?.record ?? op.record, remote, detectedAt: Date.now() };
        await db.conflicts.put(c);
        await table.put({ ...remote, id: op.recordId, version: r.version });
        await db.outbox.delete(op.key);
      }
    }
    return conflicts;
  });
}

let running: Promise<SyncOutcome> | null = null;

/** Run one full sync cycle (pull, push). Concurrent calls share the same run. */
export function syncNow(db: TarazDB, f: FetchLike = (u, i) => fetch(u, i)): Promise<SyncOutcome> {
  if (!running) running = doSync(db, f).finally(() => { running = null; });
  return running;
}

async function doSync(db: TarazDB, f: FetchLike): Promise<SyncOutcome> {
  const s = await getSyncSettings(db);
  const settings = await getSettings(db);
  if (!s.url || !s.token) throw new AppError('not_configured');
  const url = base(s.url);
  const out: SyncOutcome = { pushed: 0, pulled: 0, conflicts: 0 };
  try {
    // 1) pull
    let cursor = s.cursor;
    for (let i = 0; i < 1000; i += 1) {
      const r = await call<{ changes: RemoteChange[]; cursor: number; more: boolean }>(f, `${url}/api/sync/pull?since=${cursor}&limit=500`, s.token);
      out.pulled += await applyRemoteChanges(db, r.changes);
      cursor = r.cursor;
      await updateSyncSettings(db, { cursor });
      if (!r.more) break;
    }
    // 2) push in batches; ops edited during a push stay queued (with an updated baseVersion) for the next cycle
    const sent = new Set<string>();
    for (let i = 0; i < 1000; i += 1) {
      const ops = (await db.outbox.orderBy('createdAt').toArray()).filter((o) => !sent.has(o.opId)).slice(0, 200);
      if (!ops.length) break;
      ops.forEach((o) => sent.add(o.opId));
      const r = await call<{ results: PushResult[] }>(f, `${url}/api/sync/push`, s.token, {
        method: 'POST',
        body: JSON.stringify({ deviceId: settings.deviceId, ops: ops.map((o) => ({ opId: o.opId, table: o.table, id: o.recordId, baseVersion: o.baseVersion, record: o.record })) })
      });
      out.conflicts += await applyPushResults(db, ops, r.results);
      out.pushed += r.results.filter((x) => x.status !== 'conflict').length;
    }
    await updateSyncSettings(db, { lastSyncAt: Date.now() });
    await db.syncLog.add({ at: Date.now(), ok: true, pushed: out.pushed, pulled: out.pulled, conflicts: out.conflicts, message: '' });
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
