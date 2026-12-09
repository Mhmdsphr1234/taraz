// Local end-to-end check: runs the self-hosted Node sync server (serving dist/ + /api on one origin)
// and the same browser checks as the live test (two browser profiles, create/join with a code,
// ciphertext-only server data, a third device, offline start).
// Usage: npm run build && npm run server:install && node scripts/sync-browser-check.mjs
import { spawn, execFileSync } from 'node:child_process';
import { rm } from 'node:fs/promises';

await rm('/tmp/taraz-sync-check.db', { force: true });
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/dist/index.js'], {
  env: { ...process.env, PORT: '8799', HOST: '127.0.0.1', TARAZ_DB: '/tmp/taraz-sync-check.db', TARAZ_STATIC: 'dist' }, stdio: 'inherit'
});
await new Promise((r) => setTimeout(r, 1200));
try {
  execFileSync(process.execPath, ['scripts/live-sync-check.mjs', 'http://127.0.0.1:8799'], { stdio: 'inherit', env: { ...process.env, HTTPS_PROXY: '', https_proxy: '' } });
} finally {
  srv.kill();
}
