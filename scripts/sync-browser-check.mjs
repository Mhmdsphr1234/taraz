// Browser ↔ real sync server check (CORS, CSP, token, push/pull between two browser profiles).
// Usage: npm run build && npm run server:install && node scripts/sync-browser-check.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const web = createServer(async (req, res) => {
  const p = normalize(join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  try { const f = p.endsWith('/') ? join(p, 'index.html') : p; res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }); res.end(await readFile(f)); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => web.listen(4322, '127.0.0.1', r));
await rm('/tmp/taraz-sync-check.db', { force: true });
const token = 'browser-check-token-123';
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/dist/index.js'], { env: { ...process.env, TARAZ_TOKEN: token, PORT: '8799', TARAZ_DB: '/tmp/taraz-sync-check.db' }, stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 1200));
const browser = await chromium.launch();
process.on('exit', () => srv.kill());
process.on('uncaughtException', (e) => { console.error(e); srv.kill(); process.exit(1); });
async function device(seedDemo) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  await page.goto('http://127.0.0.1:4322/');
  await page.waitForSelector('#demo-btn');
  await page.locator('.seg button', { hasText: 'تومان' }).click();
  if (seedDemo) await page.click('#demo-btn'); else await page.locator('button', { hasText: 'شروع' }).click();
  await page.waitForSelector('.stats');
  await page.goto('http://127.0.0.1:4322/#/sync');
  await page.locator('input').nth(0).fill('http://127.0.0.1:8799');
  await page.locator('input').nth(1).fill(token);
  await page.locator('.card button[role=switch]').first().click();
  await page.waitForTimeout(300);
  return page;
}
const a = await device(true);
await a.locator('button', { hasText: 'همگام‌سازی الان' }).click();
await a.waitForSelector('.toast');
console.log('device A:', await a.locator('.toast').innerText());
const b = await device(false);
await b.locator('button', { hasText: 'همگام‌سازی الان' }).click();
await b.waitForSelector('.toast');
console.log('device B:', await b.locator('.toast').innerText());
await b.goto('http://127.0.0.1:4322/#/dashboard');
await b.waitForTimeout(500);
console.log('device B balance card:', (await b.locator('.stat.g-bal').innerText()).replace(/\n/g, ' '));
await a.goto('http://127.0.0.1:4322/#/dashboard');
await a.waitForTimeout(500);
console.log('device A balance card:', (await a.locator('.stat.g-bal').innerText()).replace(/\n/g, ' '));
await browser.close();
srv.kill();
web.close();
