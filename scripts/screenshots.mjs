// Visual QA: serves dist/, seeds demo data (~1,000 transactions) through the real UI, takes screenshots
// at 360px and 1440px in Persian-dark and English-light, and checks for horizontal overflow on every page.
// Usage: npm run build && node scripts/screenshots.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const OUT = new URL('../screenshots/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const p = normalize(join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  try {
    const file = p.endsWith('/') ? join(p, 'index.html') : p;
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(await readFile(join(DIST, 'index.html')));
  }
});
await new Promise((r) => server.listen(4319, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:4319/';
await mkdir(OUT, { recursive: true });

const PAGES = ['dashboard', 'accounts', 'transactions', 'budgets', 'goals', 'debts', 'recurring', 'calendar', 'reports', 'categories', 'settings', 'backup', 'sync', 'about'];
const report = [];

async function overflow(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const bad = [];
    const docW = document.documentElement.scrollWidth;
    const main = document.querySelector('.app-main');
    const sheet = document.querySelector('.sheet-b');
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || st.position === 'fixed' && el.classList.contains('scrim')) continue;
      if (el.closest('.scroll-x, .seg.scroll') && !el.matches('.scroll-x, .seg.scroll')) continue;
      if (r.right > vw + 1 || r.left < -1) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} [${Math.round(r.left)},${Math.round(r.right)}] "${(el.closest('.row') ?? el.parentElement)?.textContent?.slice(0, 60) ?? ''}"`);
    }
    return {
      vw, docW,
      mainOverflow: main ? main.scrollWidth - main.clientWidth : 0,
      sheetOverflow: sheet ? sheet.scrollWidth - sheet.clientWidth : 0,
      offenders: bad.slice(0, 8)
    };
  });
}

async function setup(page, lang, name) {
  await page.goto(BASE);
  await page.waitForSelector('#demo-btn');
  if (lang === 'en') await page.locator('.seg button', { hasText: 'English' }).click();
  await page.locator('.seg button', { hasText: lang === 'fa' ? 'تومان' : 'Toman' }).click();
  if (name) await page.locator('.center-screen input').first().fill(name);
  const t0 = Date.now();
  await page.click('#demo-btn');
  await page.waitForSelector('.dash-hero', { timeout: 60000 });
  await page.waitForTimeout(600);
  return Date.now() - t0;
}

async function scenario({ id, width, height, lang, theme, name }) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 800 ? 2 : 1, isMobile: width < 800, hasTouch: width < 800 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const seedMs = await setup(page, lang, name);
  if (theme === 'light') {
    await page.goto(BASE + '#/settings');
    await page.locator('.seg button', { hasText: lang === 'fa' ? 'روشن' : 'Light' }).first().click();
    await page.goto(BASE + '#/dashboard');
    await page.waitForSelector('.dash-hero');
    await page.waitForTimeout(400);
  }
  const counts = await page.evaluate(async () => {
    const open = indexedDB.open('taraz');
    const db = await new Promise((r) => { open.onsuccess = () => r(open.result); });
    const n = await new Promise((r) => { const q = db.transaction('transactions').objectStore('transactions').count(); q.onsuccess = () => r(q.result); });
    db.close();
    return n;
  });
  await page.screenshot({ path: `${OUT}${id}-dashboard.png` });
  // tall capture of the whole dashboard
  const full = await page.evaluate(() => document.querySelector('.app-main').scrollHeight);
  await page.setViewportSize({ width, height: Math.min(full + 20, 4000) });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}${id}-dashboard-full.png` });
  await page.setViewportSize({ width, height });
  const results = {};
  for (const p of PAGES) {
    await page.goto(BASE + '#/' + p);
    await page.waitForTimeout(450);
    results[p] = await overflow(page);
    if (['accounts', 'transactions', 'reports', 'calendar', 'goals', 'budgets', 'debts'].includes(p)) await page.screenshot({ path: `${OUT}${id}-${p}.png` });
  }
  // debts: whole page, people view and the new-debt sheet (with name suggestions)
  await page.goto(BASE + '#/debts');
  await page.waitForTimeout(400);
  const debtsH = await page.evaluate(() => document.querySelector('.app-main').scrollHeight);
  await page.setViewportSize({ width, height: Math.min(debtsH + 20, 4000) });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}${id}-debts-full.png` });
  await page.setViewportSize({ width, height });
  await page.locator('.seg button', { hasText: lang === 'fa' ? 'اشخاص' : 'People' }).first().click();
  await page.waitForTimeout(250);
  results['debts-people'] = await overflow(page);
  await page.screenshot({ path: `${OUT}${id}-debts-people.png` });
  await page.goto(BASE + '#/debts?new=1');
  await page.waitForSelector('.sheet');
  await page.focus('#debt-person');
  await page.waitForTimeout(350);
  results['debt-form'] = await overflow(page);
  await page.screenshot({ path: `${OUT}${id}-debt-form.png` });
  await page.keyboard.press('Escape');
  // the add-transaction sheet
  await page.goto(BASE + '#/dashboard');
  const addBtn = width < 800 ? '.fab' : '.side-add';
  await page.waitForSelector(addBtn);
  await page.click(addBtn);
  await page.waitForSelector('.sheet');
  await page.waitForTimeout(350);
  results['txn-form'] = await overflow(page);
  await page.screenshot({ path: `${OUT}${id}-add-txn.png` });
  // in-app pickers (1.5.1): card picker + date picker in the add sheet, select sheets on the transactions page
  const shot = async (name) => { await page.waitForSelector('.pk'); await page.waitForTimeout(350); results[name] = await overflow(page); await page.screenshot({ path: `${OUT}${id}-${name}.png` }); await page.keyboard.press('Escape'); await page.waitForTimeout(150); };
  await page.locator('.sheet .pk-trigger:not(.pk-date)').first().click();
  await shot('card-picker');
  await page.locator('.sheet .pk-date').click();
  await shot('date-picker');
  await page.keyboard.press('Escape');
  await page.goto(BASE + '#/transactions');
  await page.waitForSelector('.filters .pk-trigger');
  await page.locator('.filters .pk-trigger').first().click();
  await shot('select-sheet');
  await page.locator('.filters .pk-trigger').nth(2).click();
  await shot('select-search');
  report.push({ id, width, lang, theme, transactions: counts, seedMs, errors, results });
  await browser.close();
}

// No profile name: screenshots show the plain greeting (no real names in public images).
// ONLY=mobile-fa-dark node scripts/screenshots.mjs  -> run one scenario
const ONLY = process.env.ONLY;
const run = (o) => (!ONLY || ONLY === o.id ? scenario(o) : Promise.resolve());
await run({ id: 'desktop-fa-dark', width: 1440, height: 900, lang: 'fa', theme: 'dark', name: '' });
await run({ id: 'mobile-fa-dark', width: 360, height: 780, lang: 'fa', theme: 'dark', name: '' });
await run({ id: 'mobile-en-light', width: 360, height: 780, lang: 'en', theme: 'light', name: '' });
await run({ id: 'desktop-en-light', width: 1440, height: 900, lang: 'en', theme: 'light', name: '' });
await writeFile(`${OUT}report${ONLY ? '-' + ONLY : ''}.json`, JSON.stringify(report, null, 2));
for (const r of report) {
  const bad = Object.entries(r.results).filter(([, v]) => v.docW > v.vw || v.mainOverflow > 0 || v.sheetOverflow > 0 || v.offenders.length);
  console.log(`${r.id}: tx=${r.transactions} seed=${r.seedMs}ms errors=${r.errors.length} overflowPages=${bad.map(([k]) => k).join(',') || 'none'}`);
  for (const [k, v] of bad) console.log('   ', k, JSON.stringify(v));
  for (const e of r.errors.slice(0, 5)) console.log('    ERR', e);
}
server.close();
