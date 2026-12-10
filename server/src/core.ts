// Taraz sync protocol v2 – end-to-end encrypted, multi-space. Storage-agnostic core shared by the
// Node server (node:sqlite) and the Cloudflare Worker (SQLite-backed Durable Object).
//
// The server only ever sees: space id (a hash), table name, record id, version, updatedAt, deleted flag,
// a keyed content hash (HMAC, for "same content" detection) and an opaque encrypted payload.
// It never sees amounts, names, notes or any other financial data.
//
// No Node or Workers imports here: the caller passes a tiny SQL adapter and runs `push` inside a transaction.

export const PROTOCOL = 2;
export const TABLES = ['profile', 'accounts', 'categories', 'transactions', 'budgets', 'recurring', 'goals', 'goalEntries', 'images', 'debts', 'debtPayments'] as const;

export interface Limits {
  /** max characters of one encrypted payload */
  maxDataChars: number;
  /** max records (including tombstones) in one space */
  maxRecords: number;
  /** max total payload characters in one space */
  maxSpaceChars: number;
  /** max ops in one push request */
  maxOpsPerPush: number;
}

export const DEFAULT_LIMITS: Limits = {
  maxDataChars: 1_500_000,
  maxRecords: 100_000,
  maxSpaceChars: 200_000_000,
  maxOpsPerPush: 500
};

/** Minimal synchronous SQL adapter (node:sqlite and Durable Object `ctx.storage.sql` both fit). */
export interface Sql {
  all<T = Record<string, unknown>>(query: string, ...params: Array<string | number | null>): T[];
  run(query: string, ...params: Array<string | number | null>): void;
}

export interface EncOp {
  opId: string;
  table: string;
  id: string;
  baseVersion: number;
  deleted: number;
  updatedAt: number;
  /** keyed hash of the plaintext content (without version/updatedAt), computed on the client */
  hash: string;
  /** encrypted record (base64), opaque to the server */
  data: string;
}

export interface EncChange {
  table: string;
  id: string;
  version: number;
  seq: number;
  deleted: number;
  updatedAt: number;
  data: string;
}

export interface EncResult {
  opId: string;
  status: 'applied' | 'duplicate' | 'conflict' | 'rejected';
  version: number;
  change?: EncChange;
  error?: string;
}

export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS e2e_spaces (
     space TEXT PRIMARY KEY, seq INTEGER NOT NULL DEFAULT 0, records INTEGER NOT NULL DEFAULT 0,
     chars INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS e2e_records (
     space TEXT NOT NULL, tbl TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
     updated_at INTEGER NOT NULL, hash TEXT NOT NULL, data TEXT NOT NULL, seq INTEGER NOT NULL, device_id TEXT NOT NULL,
     PRIMARY KEY (space, tbl, id))`,
  `CREATE INDEX IF NOT EXISTS e2e_records_seq ON e2e_records(space, seq)`,
  `CREATE TABLE IF NOT EXISTS e2e_versions (
     space TEXT NOT NULL, tbl TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL, device_id TEXT NOT NULL, at INTEGER NOT NULL,
     PRIMARY KEY (space, tbl, id, version))`,
  `CREATE TABLE IF NOT EXISTS e2e_ops (
     space TEXT NOT NULL, op_id TEXT NOT NULL, device_id TEXT NOT NULL, tbl TEXT NOT NULL, id TEXT NOT NULL,
     status TEXT NOT NULL, version INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (space, op_id))`,
  `CREATE INDEX IF NOT EXISTS e2e_ops_at ON e2e_ops(space, at)`
];

export function ensureSchema(sql: Sql) {
  for (const s of SCHEMA) sql.run(s);
}

const ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const HASH_RE = /^[A-Za-z0-9_-]{8,128}$/;
const DATA_RE = /^[A-Za-z0-9+/=._-]+$/;
export const SPACE_RE = /^[0-9a-f]{64}$/;
const OPS_KEEP_MS = 90 * 86_400_000;

function validate(op: EncOp, lim: Limits): string | null {
  if (!op || typeof op !== 'object') return 'bad op';
  if (typeof op.opId !== 'string' || !ID_RE.test(op.opId) || op.opId.length < 8) return 'bad opId';
  if (!(TABLES as readonly string[]).includes(op.table)) return 'bad table';
  if (typeof op.id !== 'string' || !ID_RE.test(op.id)) return 'bad id';
  if (!Number.isInteger(op.baseVersion) || op.baseVersion < 0) return 'bad baseVersion';
  if (op.deleted !== 0 && op.deleted !== 1) return 'bad deleted';
  if (!Number.isFinite(op.updatedAt) || op.updatedAt < 0) return 'bad updatedAt';
  if (typeof op.hash !== 'string' || !HASH_RE.test(op.hash)) return 'bad hash';
  if (typeof op.data !== 'string' || !op.data || !DATA_RE.test(op.data)) return 'bad data';
  if (op.data.length > lim.maxDataChars) return 'record too large';
  return null;
}

interface RecRow { version: number; deleted: number; updated_at: number; hash: string; data: string; seq: number }

export class SyncCore {
  constructor(private sql: Sql, private lim: Limits = DEFAULT_LIMITS) {}

  private space(space: string, now: number) {
    const row = this.sql.all<{ seq: number; records: number; chars: number }>('SELECT seq, records, chars FROM e2e_spaces WHERE space=?', space)[0];
    if (row) return { seq: Number(row.seq), records: Number(row.records), chars: Number(row.chars) };
    this.sql.run('INSERT INTO e2e_spaces(space, seq, records, chars, created_at, last_at) VALUES (?,?,?,?,?,?)', space, 0, 0, 0, now, now);
    return { seq: 0, records: 0, chars: 0 };
  }

  private current(space: string, table: string, id: string): RecRow | undefined {
    return this.sql.all<RecRow>('SELECT version, deleted, updated_at, hash, data, seq FROM e2e_records WHERE space=? AND tbl=? AND id=?', space, table, id)[0];
  }

  private asChange(table: string, id: string, r: RecRow): EncChange {
    return { table, id, version: Number(r.version), seq: Number(r.seq), deleted: Number(r.deleted), updatedAt: Number(r.updated_at), data: String(r.data) };
  }

  /** Apply a batch of encrypted ops. Must be called inside a transaction. Idempotent per opId. */
  push(space: string, deviceId: string, ops: EncOp[], now = Date.now()): EncResult[] {
    if (!SPACE_RE.test(space)) throw new Error('bad space');
    if (typeof deviceId !== 'string' || !ID_RE.test(deviceId)) throw new Error('bad deviceId');
    if (!Array.isArray(ops) || ops.length > this.lim.maxOpsPerPush) throw new Error('too many ops');
    const st = this.space(space, now);
    const results: EncResult[] = [];
    for (const op of ops) results.push(this.applyOne(space, deviceId, op, st, now));
    this.sql.run('UPDATE e2e_spaces SET seq=?, records=?, chars=?, last_at=? WHERE space=?', st.seq, st.records, st.chars, now, space);
    // keep the idempotency log bounded (ops older than 90 days can no longer be retried by any client)
    if (Math.random() < 0.02) this.sql.run('DELETE FROM e2e_ops WHERE space=? AND at<?', space, now - OPS_KEEP_MS);
    return results;
  }

  private logOp(space: string, op: EncOp, deviceId: string, status: string, version: number, now: number) {
    this.sql.run('INSERT INTO e2e_ops(space, op_id, device_id, tbl, id, status, version, at) VALUES (?,?,?,?,?,?,?,?)', space, op.opId, deviceId, op.table, op.id, status, version, now);
  }

  private applyOne(space: string, deviceId: string, op: EncOp, st: { seq: number; records: number; chars: number }, now: number): EncResult {
    const err = validate(op, this.lim);
    if (err) return { opId: String(op?.opId ?? ''), status: 'rejected', version: 0, error: err };
    const prev = this.sql.all<{ status: string; version: number }>('SELECT status, version FROM e2e_ops WHERE space=? AND op_id=?', space, op.opId)[0];
    const cur = this.current(space, op.table, op.id);
    if (prev) {
      if (prev.status === 'conflict' && cur) return { opId: op.opId, status: 'conflict', version: Number(cur.version), change: this.asChange(op.table, op.id, cur) };
      return { opId: op.opId, status: 'duplicate', version: Number(prev.version) };
    }
    let accept = false;
    if (!cur) accept = true;
    else if (Number(cur.version) === op.baseVersion) accept = true;
    else if (cur.hash === op.hash && Number(cur.deleted) === op.deleted) {
      // identical content (e.g. the default categories created on every device) is never a conflict
      this.logOp(space, op, deviceId, 'applied', Number(cur.version), now);
      return { opId: op.opId, status: 'applied', version: Number(cur.version) };
    } else if (Number(cur.version) > op.baseVersion) {
      // accept only if every newer version came from this same device (lost response followed by a local edit)
      const others = this.sql.all<{ n: number }>('SELECT COUNT(*) AS n FROM e2e_versions WHERE space=? AND tbl=? AND id=? AND version>? AND device_id<>?', space, op.table, op.id, op.baseVersion, deviceId)[0];
      accept = Number(others?.n ?? 0) === 0;
    }
    if (!accept) {
      this.logOp(space, op, deviceId, 'conflict', Number(cur!.version), now);
      return { opId: op.opId, status: 'conflict', version: Number(cur!.version), change: this.asChange(op.table, op.id, cur!) };
    }
    const addRecords = cur ? 0 : 1;
    const addChars = op.data.length - (cur ? String(cur.data).length : 0);
    if (st.records + addRecords > this.lim.maxRecords) return { opId: op.opId, status: 'rejected', version: 0, error: 'space full (records)' };
    if (st.chars + addChars > this.lim.maxSpaceChars) return { opId: op.opId, status: 'rejected', version: 0, error: 'space full (size)' };
    const version = (cur ? Number(cur.version) : 0) + 1;
    st.seq += 1;
    st.records += addRecords;
    st.chars += addChars;
    this.sql.run(
      `INSERT INTO e2e_records(space, tbl, id, version, deleted, updated_at, hash, data, seq, device_id) VALUES (?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(space, tbl, id) DO UPDATE SET version=excluded.version, deleted=excluded.deleted, updated_at=excluded.updated_at,
       hash=excluded.hash, data=excluded.data, seq=excluded.seq, device_id=excluded.device_id`,
      space, op.table, op.id, version, op.deleted, Math.floor(op.updatedAt), op.hash, op.data, st.seq, deviceId
    );
    this.sql.run('INSERT INTO e2e_versions(space, tbl, id, version, device_id, at) VALUES (?,?,?,?,?,?)', space, op.table, op.id, version, deviceId, now);
    this.logOp(space, op, deviceId, 'applied', version, now);
    return { opId: op.opId, status: 'applied', version };
  }

  pull(space: string, since: number, limit = 500): { changes: EncChange[]; cursor: number; more: boolean } {
    if (!SPACE_RE.test(space)) throw new Error('bad space');
    const lim = Math.max(1, Math.min(1000, Math.floor(limit) || 500));
    const from = Math.max(0, Math.floor(since) || 0);
    const rows = this.sql.all<RecRow & { tbl: string; id: string }>(
      'SELECT tbl, id, version, deleted, updated_at, hash, data, seq FROM e2e_records WHERE space=? AND seq>? ORDER BY seq ASC LIMIT ?', space, from, lim
    );
    const changes = rows.map((r) => this.asChange(r.tbl, r.id, r));
    return { changes, cursor: changes.length ? changes[changes.length - 1].seq : from, more: rows.length === lim };
  }

  stats(space: string) {
    const row = this.sql.all<{ seq: number; records: number; chars: number; created_at: number }>('SELECT seq, records, chars, created_at FROM e2e_spaces WHERE space=?', space)[0];
    return { records: Number(row?.records ?? 0), seq: Number(row?.seq ?? 0), bytes: Number(row?.chars ?? 0), createdAt: Number(row?.created_at ?? 0) };
  }

  /** Remove everything stored for a space (the "delete my data from the server" button). */
  deleteSpace(space: string) {
    for (const t of ['e2e_records', 'e2e_versions', 'e2e_ops', 'e2e_spaces']) this.sql.run(`DELETE FROM ${t} WHERE space=?`, space);
  }
}

// ---------------- shared HTTP helpers ----------------

/** Origins of the official apps (Android: Capacitor, Windows: Electron) allowed to call a sync server cross-origin. */
export const APP_ORIGINS = ['app://taraz', 'https://localhost', 'capacitor://localhost', 'http://localhost'];

/**
 * Exact-match CORS: the official app origins, any `extra` origin, and (only when `devLocalhost` is on) local dev
 * servers such as http://localhost:5173. The public Worker runs with devLocalhost off.
 */
export function corsOriginFor(origin: string | null, extra: string[] = [], devLocalhost = true): string | null {
  if (!origin) return null;
  if (APP_ORIGINS.includes(origin) || extra.includes(origin) || extra.includes('*')) return origin;
  if (devLocalhost && /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin)) return origin;
  return null;
}

/** Simple fixed-window rate limiter (per key, in memory). */
export class RateLimiter {
  private hits = new Map<string, { start: number; n: number }>();
  constructor(private max: number, private windowMs: number) {}
  allow(key: string, now = Date.now()): boolean {
    const h = this.hits.get(key);
    if (!h || now - h.start >= this.windowMs) {
      if (this.hits.size > 10_000) this.hits.clear();
      this.hits.set(key, { start: now, n: 1 });
      return true;
    }
    h.n += 1;
    return h.n <= this.max;
  }
}

/** space id = hex(SHA-256(bearer token)). The token is derived from the sync code on the client. */
export async function spaceIdFromToken(token: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const TOKEN_RE = /^[A-Za-z0-9_-]{40,64}$/;
