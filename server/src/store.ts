// Node storage for sync protocol v2 (end-to-end encrypted, many sync spaces in one SQLite file).
// All sync rules live in core.ts (shared with the Cloudflare Worker); this file only adapts node:sqlite.
import { DatabaseSync } from 'node:sqlite';
import { migrate } from './migrations.js';
import { DEFAULT_LIMITS, SyncCore, type EncOp, type EncResult, type Limits, type Sql } from './core.js';

export { TABLES } from './core.js';

export class SyncStore {
  readonly db: DatabaseSync;
  readonly core: SyncCore;

  constructor(path = ':memory:', limits: Limits = DEFAULT_LIMITS) {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');
    migrate(this.db);
    const db = this.db;
    const sql: Sql = {
      all: <T,>(q: string, ...p: Array<string | number | null>) => db.prepare(q).all(...p) as T[],
      run: (q: string, ...p: Array<string | number | null>) => { db.prepare(q).run(...p); }
    };
    this.core = new SyncCore(sql, limits);
  }

  close() {
    this.db.close();
  }

  /** Apply a batch atomically (one SQLite transaction). */
  push(space: string, deviceId: string, ops: EncOp[], now = Date.now()): EncResult[] {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = this.core.push(space, deviceId, ops, now);
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  pull(space: string, since: number, limit = 500) {
    return this.core.pull(space, since, limit);
  }

  stats(space: string) {
    return this.core.stats(space);
  }

  deleteSpace(space: string) {
    this.db.exec('BEGIN IMMEDIATE');
    try { this.core.deleteSpace(space); this.db.exec('COMMIT'); } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
}
