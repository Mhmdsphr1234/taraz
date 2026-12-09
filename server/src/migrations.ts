// Versioned SQLite migrations. Each runs once, inside a transaction, recorded in schema_migrations.
// To change the schema: append a new entry; never edit an applied one.
import type { DatabaseSync } from 'node:sqlite';
import { SCHEMA } from './core.js';

export const MIGRATIONS: Array<{ version: number; name: string; sql: string }> = [
  {
    version: 1,
    name: 'initial',
    sql: `
      CREATE TABLE records (
        tbl        TEXT    NOT NULL,
        id         TEXT    NOT NULL,
        version    INTEGER NOT NULL,
        deleted    INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        data       TEXT    NOT NULL,
        seq        INTEGER NOT NULL,
        device_id  TEXT    NOT NULL,
        PRIMARY KEY (tbl, id)
      );
      CREATE INDEX records_seq ON records(seq);
      CREATE TABLE record_versions (
        tbl       TEXT    NOT NULL,
        id        TEXT    NOT NULL,
        version   INTEGER NOT NULL,
        device_id TEXT    NOT NULL,
        op_id     TEXT    NOT NULL,
        at        INTEGER NOT NULL,
        PRIMARY KEY (tbl, id, version)
      );
      CREATE TABLE ops (
        op_id     TEXT PRIMARY KEY,
        device_id TEXT    NOT NULL,
        tbl       TEXT    NOT NULL,
        id        TEXT    NOT NULL,
        status    TEXT    NOT NULL,
        version   INTEGER NOT NULL,
        at        INTEGER NOT NULL
      );
      CREATE INDEX ops_at ON ops(at);
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO meta(key, value) VALUES ('seq', '0');
    `
  },
  {
    // protocol v2: end-to-end encrypted, multi-space. v1 plaintext tables are kept (renamed) and no longer used.
    version: 2,
    name: 'e2e-multi-space',
    sql: `
      ALTER TABLE records RENAME TO legacy_v1_records;
      ALTER TABLE record_versions RENAME TO legacy_v1_record_versions;
      ALTER TABLE ops RENAME TO legacy_v1_ops;
      ALTER TABLE meta RENAME TO legacy_v1_meta;
      ${SCHEMA.join(';\n')};
    `
  }
];

export function migrate(db: DatabaseSync): number[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)`);
  const done = new Set((db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>).map((r) => Number(r.version)));
  const applied: number[] = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.version)) continue;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(m.sql);
      db.prepare('INSERT INTO schema_migrations(version, name, applied_at) VALUES (?, ?, ?)').run(m.version, m.name, Date.now());
      db.exec('COMMIT');
      applied.push(m.version);
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return applied;
}
