// Sync storage + conflict rules. Pure server logic, independent of HTTP (unit-tested).
import { DatabaseSync } from 'node:sqlite';
import { migrate } from './migrations.js';

export const TABLES = ['profile', 'accounts', 'categories', 'transactions', 'budgets', 'recurring', 'goals', 'goalEntries', 'images'] as const;
export type TableName = (typeof TABLES)[number];
const MAX_RECORD_BYTES = 4_000_000;

export interface Op {
  opId: string;
  table: string;
  id: string;
  baseVersion: number;
  record: Record<string, unknown>;
}

export interface OpResult {
  opId: string;
  status: 'applied' | 'duplicate' | 'conflict' | 'rejected';
  version: number;
  record?: Record<string, unknown>;
  error?: string;
}

export interface Change {
  table: string;
  id: string;
  version: number;
  seq: number;
  record: Record<string, unknown>;
}

/** Stable JSON of a record without sync bookkeeping, for "same content" detection. */
export function contentKey(rec: Record<string, unknown>): string {
  const strip = { ...rec };
  delete strip.version;
  delete strip.updatedAt;
  const sort = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])])) : v;
  return JSON.stringify(sort(strip));
}

export class SyncStore {
  readonly db: DatabaseSync;

  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');
    migrate(this.db);
  }

  close() {
    this.db.close();
  }

  private nextSeq(): number {
    const row = this.db.prepare("SELECT value FROM meta WHERE key='seq'").get() as { value: string };
    const n = Number(row.value) + 1;
    this.db.prepare("UPDATE meta SET value=? WHERE key='seq'").run(String(n));
    return n;
  }

  private validate(op: Op): string | null {
    if (!op || typeof op.opId !== 'string' || op.opId.length < 8 || op.opId.length > 64) return 'bad opId';
    if (!(TABLES as readonly string[]).includes(op.table)) return 'bad table';
    if (typeof op.id !== 'string' || !op.id || op.id.length > 64) return 'bad id';
    if (!Number.isInteger(op.baseVersion) || op.baseVersion < 0) return 'bad baseVersion';
    if (!op.record || typeof op.record !== 'object' || op.record.id !== op.id) return 'bad record';
    if (JSON.stringify(op.record).length > MAX_RECORD_BYTES) return 'record too large';
    return null;
  }

  /** Apply a batch of ops atomically. Idempotent per opId; never overwrites a newer version from another device. */
  push(deviceId: string, ops: Op[]): OpResult[] {
    if (typeof deviceId !== 'string' || !deviceId) throw new Error('deviceId required');
    const results: OpResult[] = [];
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const op of ops) results.push(this.applyOne(deviceId, op));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return results;
  }

  private current(table: string, id: string) {
    return this.db.prepare('SELECT version, data, device_id FROM records WHERE tbl=? AND id=?').get(table, id) as
      | { version: number; data: string; device_id: string }
      | undefined;
  }

  private applyOne(deviceId: string, op: Op): OpResult {
    const err = this.validate(op);
    if (err) return { opId: String(op?.opId ?? ''), status: 'rejected', version: 0, error: err };
    const prev = this.db.prepare('SELECT status, version FROM ops WHERE op_id=?').get(op.opId) as { status: string; version: number } | undefined;
    if (prev) {
      const cur = this.current(op.table, op.id);
      if (prev.status === 'conflict' && cur) return { opId: op.opId, status: 'conflict', version: Number(cur.version), record: JSON.parse(cur.data) };
      return { opId: op.opId, status: 'duplicate', version: Number(prev.version) };
    }
    const cur = this.current(op.table, op.id);
    const now = Date.now();
    let accept = false;
    if (!cur) accept = true;
    else if (Number(cur.version) === op.baseVersion) accept = true;
    else if (contentKey(JSON.parse(cur.data)) === contentKey(op.record)) {
      this.db.prepare('INSERT INTO ops(op_id, device_id, tbl, id, status, version, at) VALUES (?,?,?,?,?,?,?)').run(op.opId, deviceId, op.table, op.id, 'applied', Number(cur.version), now);
      return { opId: op.opId, status: 'applied', version: Number(cur.version) };
    } else if (Number(cur.version) > op.baseVersion) {
      // accept only if every newer version came from this same device (e.g. a lost response followed by a local edit)
      const others = this.db
        .prepare('SELECT COUNT(*) AS n FROM record_versions WHERE tbl=? AND id=? AND version>? AND device_id<>?')
        .get(op.table, op.id, op.baseVersion, deviceId) as { n: number };
      accept = Number(others.n) === 0;
    }
    if (!accept) {
      this.db.prepare('INSERT INTO ops(op_id, device_id, tbl, id, status, version, at) VALUES (?,?,?,?,?,?,?)').run(op.opId, deviceId, op.table, op.id, 'conflict', Number(cur!.version), now);
      return { opId: op.opId, status: 'conflict', version: Number(cur!.version), record: JSON.parse(cur!.data) };
    }
    const version = (cur ? Number(cur.version) : 0) + 1;
    const seq = this.nextSeq();
    const rec = { ...op.record, version };
    const deleted = op.record.deleted ? 1 : 0;
    const updatedAt = Number(op.record.updatedAt) || now;
    this.db
      .prepare(
        `INSERT INTO records(tbl, id, version, deleted, updated_at, data, seq, device_id) VALUES (?,?,?,?,?,?,?,?)
         ON CONFLICT(tbl, id) DO UPDATE SET version=excluded.version, deleted=excluded.deleted, updated_at=excluded.updated_at, data=excluded.data, seq=excluded.seq, device_id=excluded.device_id`
      )
      .run(op.table, op.id, version, deleted, updatedAt, JSON.stringify(rec), seq, deviceId);
    this.db.prepare('INSERT INTO record_versions(tbl, id, version, device_id, op_id, at) VALUES (?,?,?,?,?,?)').run(op.table, op.id, version, deviceId, op.opId, now);
    this.db.prepare('INSERT INTO ops(op_id, device_id, tbl, id, status, version, at) VALUES (?,?,?,?,?,?,?)').run(op.opId, deviceId, op.table, op.id, 'applied', version, now);
    return { opId: op.opId, status: 'applied', version };
  }

  pull(since: number, limit = 500): { changes: Change[]; cursor: number; more: boolean } {
    const lim = Math.max(1, Math.min(2000, Math.floor(limit)));
    const rows = this.db.prepare('SELECT tbl, id, version, data, seq FROM records WHERE seq > ? ORDER BY seq ASC LIMIT ?').all(Math.max(0, Math.floor(since) || 0), lim) as Array<{
      tbl: string; id: string; version: number; data: string; seq: number;
    }>;
    const changes = rows.map((r) => ({ table: r.tbl, id: r.id, version: Number(r.version), seq: Number(r.seq), record: JSON.parse(r.data) }));
    return { changes, cursor: changes.length ? changes[changes.length - 1].seq : Math.max(0, Math.floor(since) || 0), more: rows.length === lim };
  }

  stats() {
    const records = (this.db.prepare('SELECT COUNT(*) AS n FROM records').get() as { n: number }).n;
    const ops = (this.db.prepare('SELECT COUNT(*) AS n FROM ops').get() as { n: number }).n;
    const conflicts = (this.db.prepare("SELECT COUNT(*) AS n FROM ops WHERE status='conflict'").get() as { n: number }).n;
    const seq = Number((this.db.prepare("SELECT value FROM meta WHERE key='seq'").get() as { value: string }).value);
    return { records: Number(records), ops: Number(ops), conflicts: Number(conflicts), seq };
  }
}
