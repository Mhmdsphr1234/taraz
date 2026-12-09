// Self-hosted Taraz sync server (protocol v2, end-to-end encrypted, many sync spaces).
// Configure with environment variables:
//   PORT          (default 8787)
//   HOST          (default 0.0.0.0)
//   TARAZ_DB      (default ./data/taraz-sync.db)
//   TARAZ_CORS    (optional) extra allowed browser origins, comma separated (e.g. https://taraz.example.com, or *)
//   TARAZ_STATIC  (optional) folder with the built app (../dist) to serve it from the same server
// No shared token any more: each device derives its own access token from the sync code, and the server
// only stores encrypted data per sync space.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createApp } from './app.js';
import { SyncStore } from './store.js';

const dbPath = process.env.TARAZ_DB ?? './data/taraz-sync.db';
mkdirSync(dirname(dbPath), { recursive: true });
const store = new SyncStore(dbPath);
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '0.0.0.0';
const corsOrigins = (process.env.TARAZ_CORS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
createApp(store, { corsOrigins, staticDir: process.env.TARAZ_STATIC }).listen(port, host, () => {
  console.log(`Taraz sync server listening on http://${host}:${port} (db: ${dbPath})`);
});
const stop = () => { store.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
