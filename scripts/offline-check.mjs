// PWA offline check: load the built app once (service worker precaches everything), go offline, reload,
// and verify the app still starts and that IndexedDB data survives. Usage: npm run build && node scripts/offline-check.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json' };
let requests = [];
const server = createServer(async (req, res) => {
  requests.push(req.url);
  const p = normalize(join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  try {
    const file = p.endsWith('/') ? join(p, 'index.html') : p;
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(4320, '127.0.0.1', r));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 400, height: 800 } });
const page = await ctx.newPage();
const external = [];
page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:4320')) external.push(r.url()); });
await page.goto('http://127.0.0.1:4320/');
await page.waitForSelector('#demo-btn');
await page.locator('.seg button', { hasText: 'تومان' }).click();
await page.click('#demo-btn');
await page.waitForSelector('.dash-hero');
const swReady = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
await page.waitForTimeout(1500);
await ctx.setOffline(true);
requests = [];
await page.reload();
await page.waitForSelector('.dash-hero', { timeout: 15000 });
const txCount = await page.evaluate(() => document.querySelectorAll('.row').length);
const fontsOk = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family); });
console.log(JSON.stringify({ swReady, offlineReloadRenderedDashboard: true, rowsVisible: txCount, requestsToServerWhileOffline: requests.length, externalRequests: external, loadedFonts: [...new Set(fontsOk)] }, null, 1));
await browser.close();
server.close();
