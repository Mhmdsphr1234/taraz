// Live check against the deployed site (default https://taraz.lmnop.dpdns.org):
// PWA installability + offline start, and sync between two separate browser profiles via a sync code.
// NOTE: one run writes thousands of rows (1,000+ demo records) – on the Cloudflare free plan the Durable Objects
// "rows written" quota (100k/day) is shared with real users, so don't run it against production more than needed.
// Usage: node scripts/live-sync-check.mjs [url]   (prints the code for scripts/live-cipher-check.ts)
import { chromium } from 'playwright';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const URL_ = (process.argv[2] ?? 'https://taraz.lmnop.dpdns.org').replace(/\/+$/, '');
const px = process.env.HTTPS_PROXY || process.env.https_proxy;
let proxy;
if (px && URL_.startsWith('https:')) { const u = new URL(px); proxy = { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username), password: decodeURIComponent(u.password) }; }
// a sandbox egress proxy may re-sign TLS; real users are unaffected
const browser = await chromium.launch({ proxy, args: ['--ignore-certificate-errors'] });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

async function device(seedDemo) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  await page.goto(URL_ + '/');
  await page.waitForSelector('#demo-btn', { timeout: 30000 });
  await page.locator('.seg button', { hasText: 'تومان' }).click();
  if (seedDemo) await page.click('#demo-btn'); else await page.locator('button', { hasText: 'شروع' }).click();
  await page.waitForSelector('.dash-hero', { timeout: 30000 });
  return { ctx, page };
}
const balance = async (page) => {
  await page.goto(URL_ + '/#/dashboard');
  await page.waitForSelector('.dash-hero.g-bal');
  await page.waitForTimeout(600);
  return /[0-9۰-۹][0-9۰-۹٬,]*/.exec(await page.locator('.dash-hero.g-bal').innerText())?.[0] ?? '';
};

// ---- device A: install checks, create sync space
const A = await device(true);
const sw = await A.page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
ok(sw, 'service worker active');
const cdp = await A.ctx.newCDPSession(A.page);
const inst = await cdp.send('Page.getInstallabilityErrors');
ok(inst.installabilityErrors.length === 0, 'installable (manifest + SW): ' + JSON.stringify(inst.installabilityErrors));
const man = await cdp.send('Page.getAppManifest');
ok(!!man.data && man.errors.length === 0, 'manifest parsed: ' + (man.url || ''));
await A.page.goto(URL_ + '/#/sync');
await A.page.locator('button', { hasText: 'ساخت فضای همگام‌سازی' }).click();
const codeEl = A.page.locator('div[dir=ltr]').filter({ hasText: /^[0-9A-Z]{4}(-[0-9A-Z]{4}){6}$/ });
await codeEl.waitFor({ timeout: 30000 });
const code = (await codeEl.innerText()).trim();
ok(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){6}$/.test(code), 'sync code shown: ' + code.slice(0, 4) + '-…');
ok(await A.page.locator('img[alt="QR"]').evaluate((i) => i.complete && i.naturalWidth > 0).catch(() => false), 'QR code rendered');
await A.page.waitForTimeout(1500);
const toastA = await A.page.locator('.toast').innerText().catch(() => '');
console.log('A toast:', toastA);
const pendingA = await A.page.locator('text=تغییرات در انتظار').innerText().catch(() => '?');
console.log('A', pendingA);

// ---- device B: join with the code
const B = await device(false);
await B.page.goto(URL_ + '/#/sync');
await B.page.locator('input[dir=ltr]').first().fill(code);
await B.page.locator('button', { hasText: 'اتصال با کد' }).first().click();
await B.page.locator('.sheet button', { hasText: 'اتصال با کد' }).click();
await B.page.waitForSelector('.toast', { timeout: 60000 });
console.log('B toast:', await B.page.locator('.toast').innerText());
const balA = await balance(A.page);
const balB = await balance(B.page);
console.log('A balance:', balA, '\nB balance:', balB);
ok(balA === balB && balA.length > 0, 'identical balances on both devices');
// private temp folder (mode 0700) instead of a predictable /tmp path; the path is printed for live-cipher-check.ts
const codeFile = join(mkdtempSync(join(tmpdir(), 'taraz-live-')), 'code.txt');
writeFileSync(codeFile, code, { mode: 0o600 });
console.log('sync code saved to', codeFile);

// ---- server-side checks + a third device (Node) adds an expense of 1,000 -> must reach A
const out = execFileSync('npx', ['vite-node', 'scripts/live-cipher-check.ts', 'device', URL_], { encoding: 'utf8', env: { ...process.env, TARAZ_CODE_FILE: codeFile, NODE_EXTRA_CA_CERTS: process.env.SSL_CERT_FILE ?? '' } });
console.log(out.trim());
if (/FAIL/.test(out)) process.exitCode = 1;
await A.page.goto(URL_ + '/#/sync');
await A.page.locator('button', { hasText: 'همگام‌سازی الان' }).click();
await A.page.waitForTimeout(2500);
const fa2en = (x) => Number(x.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^0-9]/g, ''));
const balA2 = await balance(A.page);
const expected = Number(/EXPECTED_TOTAL (\d+)/.exec(out)?.[1]);
console.log('A balance after third device expense:', balA2, '(expected', expected, ')');
ok(fa2en(balA2) === expected && fa2en(balA2) === fa2en(balA) - 1000, 'change from another device arrived on A (balance −1,000)');
await B.page.goto(URL_ + '/#/sync');
await B.page.locator('button', { hasText: 'همگام‌سازی الان' }).click();
await B.page.waitForTimeout(2500);
ok((await balance(B.page)) === balA2, 'B has the same new balance');

// ---- offline: A reloads with the network off and still works
await A.page.goto(URL_ + '/#/dashboard');
await A.page.waitForTimeout(500);
await A.ctx.setOffline(true);
await A.page.reload();
await A.page.waitForSelector('.dash-hero', { timeout: 20000 }).catch(() => {});
ok(await A.page.locator('.dash-hero').count() > 0, 'app starts offline after first load (dashboard rendered)');
ok((await balance(A.page)) === balA2, 'offline dashboard shows the synced balance');
await A.page.goto(URL_ + '/#/accounts');
await A.page.waitForTimeout(500);
ok((await A.page.locator('main').innerText()).length > 50, 'other pages work offline');
await A.ctx.setOffline(false);

await browser.close();
const del = execFileSync('npx', ['vite-node', 'scripts/live-cipher-check.ts', 'delete', URL_], { encoding: 'utf8', env: { ...process.env, TARAZ_CODE_FILE: codeFile, NODE_EXTRA_CA_CERTS: process.env.SSL_CERT_FILE ?? '' } });
console.log(del.trim());
if (/FAIL/.test(del)) process.exitCode = 1;
