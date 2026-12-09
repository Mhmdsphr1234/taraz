import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from './migrations.js';

const dbPath = process.env.TARAZ_DB ?? './data/taraz-sync.db';
mkdirSync(dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
const applied = migrate(db);
console.log(applied.length ? `Applied migrations: ${applied.join(', ')}` : 'Database is up to date.');
db.close();
