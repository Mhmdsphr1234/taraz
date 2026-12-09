// Entry point. Configure with environment variables:
//   TARAZ_TOKEN   (required) shared secret the app sends as "Bearer <token>"
//   PORT          (default 8787)
//   HOST          (default 0.0.0.0)
//   TARAZ_DB      (default ./data/taraz-sync.db)
//   TARAZ_CORS    (default *) allowed browser origin, e.g. https://taraz.example.com
//   TARAZ_STATIC  (optional) folder with the built app (../dist) to serve it from the same server
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createApp } from './app.js';
import { SyncStore } from './store.js';

const token = process.env.TARAZ_TOKEN ?? '';
if (token.length < 12) {
  console.error('TARAZ_TOKEN is required and must be at least 12 characters.');
  process.exit(1);
}
const dbPath = process.env.TARAZ_DB ?? './data/taraz-sync.db';
mkdirSync(dirname(dbPath), { recursive: true });
const store = new SyncStore(dbPath);
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '0.0.0.0';
createApp(store, { token, corsOrigin: process.env.TARAZ_CORS, staticDir: process.env.TARAZ_STATIC }).listen(port, host, () => {
  console.log(`Taraz sync server listening on http://${host}:${port} (db: ${dbPath})`);
});
const stop = () => { store.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
