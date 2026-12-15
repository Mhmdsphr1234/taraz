// UI smoke test on the built app: first-run setup, create account, add expense/income/transfer through the
// bottom sheet, blocked overdraft, edit, delete with confirm, in-app Jalali date picker and Select, every page's
// primary "add" dialog, language switch. Usage: npm run build && node scripts/e2e-smoke.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const p = normalize(join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  try { const f = p.endsWith('/') ? join(p, 'index.html') : p; res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }); res.end(await readFile(f)); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(4321, '127.0.0.1', r));
const B = 'http://127.0.0.1:4321/';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const results = [];
const ok = (name, cond) => { results.push([cond ? 'PASS' : 'FAIL', name]); };
const sheet = page.locator('.sheet');
const btn = (txt) => page.locator('button', { hasText: txt });

await page.goto(B);
await page.waitForSelector('#demo-btn');
await page.locator('.seg button', { hasText: 'تومان' }).click();
await page.locator('.center-screen input').nth(0).fill('علی');
await page.locator('.center-screen input').nth(1).fill('کارت ملت');
await btn('شروع').click();
await page.waitForSelector('.dash-hero');
ok('setup creates dashboard', true);

// set opening balance of the first account
await page.goto(B + '#/accounts');
await page.locator('.card-row button[title="ویرایش"]').first().click();
await sheet.locator('input').nth(1).fill('۱۰۰۰۰۰۰');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(300);
ok('opening balance shows 1,000,000', (await page.locator('.card-row').first().innerText()).includes('۱٬۰۰۰٬۰۰۰'));

// second account for transfers
await btn('حساب جدید').click();
await sheet.locator('input').first().fill('نقدی');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(300);

// expense via FAB with Persian digits
await page.click('.fab');
await sheet.locator('.input-amount').fill('۲۵۰۰۰۰');
await sheet.locator('.chip', { hasText: 'خوراک' }).click();
await sheet.locator('input.input').nth(1).fill('ناهار');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(400);
ok('expense saved, sheet closed', (await sheet.count()) === 0);

// overdraft is blocked
await page.click('.fab');
await sheet.locator('.input-amount').fill('900000');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(300);
ok('overdraft blocked with message', (await sheet.locator('.err').innerText()).includes('کافی نیست'));

// in-app Jalali date picker (no native selects): quick switch to Esfand 1405 (not leap → 29 days), pick its last day,
// Android back closes only the picker; impossible dates (30 Esfand 1405) can no longer be chosen at all
await sheet.locator('.pk-date').click();
const dp = page.locator('.pk-dp');
ok('date picker opens as in-app sheet', (await dp.count()) === 1 && (await page.locator('select, input[type="date"]').count()) === 0);
await dp.locator('.dp-title').click();
await dp.locator('.dp-title').click();
await dp.locator('.dp-cell', { hasText: '۱۴۰۵' }).click();
await dp.locator('.dp-cell', { hasText: 'اسفند' }).click();
ok('Esfand 1405 has 29 days', (await dp.locator('.dp-d:not(.out)').count()) === 29);
await dp.locator('.dp-d:not(.out)').last().click();
ok('29 Esfand 1405 picked', (await dp.count()) === 0 && (await sheet.locator('.pk-date').innerText()).includes('۲۹ اسفند ۱۴۰۵'));
await sheet.locator('.pk-date').click();
await page.keyboard.press('Escape');
ok('Escape closes the picker, not the sheet', (await dp.count()) === 0 && (await sheet.count()) === 1);
await sheet.locator('button', { hasText: 'انصراف' }).click();

// transfer
await page.click('.fab');
await sheet.locator('.seg button', { hasText: 'انتقال' }).click();
await sheet.locator('.input-amount').fill('100000');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(400);
await page.goto(B + '#/accounts');
await page.waitForTimeout(300);
const accText = await page.locator('.cards-list').innerText();
ok('balances after expense+transfer: 650,000 and 100,000', accText.includes('۶۵۰٬۰۰۰') && accText.includes('۱۰۰٬۰۰۰'));
ok('used account: no delete button (archive only)', (await page.locator('.card-row').first().locator('button[title="حذف"]').count()) === 0 && (await page.locator('.card-row').first().locator('button[title^="بایگانی"]').count()) === 1);

// dashboard total balance unaffected by transfer
await page.goto(B + '#/dashboard');
await page.waitForTimeout(300);
ok('total balance 750,000', (await page.locator('.dash-hero.g-bal').innerText()).includes('۷۵۰٬۰۰۰'));
ok('expense this month 250,000 (transfer excluded)', (await page.locator('.dash-hero .g-ex').innerText()).includes('۲۵۰٬۰۰۰'));

// edit the expense from the list (details -> edit), then delete with confirm
await page.goto(B + '#/transactions');
await page.locator('button.row', { hasText: 'ناهار' }).click();
await sheet.locator('button', { hasText: 'ویرایش' }).click();
await sheet.locator('.input-amount').fill('300000');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(400);
ok('edit updates list', (await page.locator('button.row', { hasText: 'ناهار' }).innerText()).includes('۳۰۰٬۰۰۰'));
await page.locator('button.row', { hasText: 'ناهار' }).click();
await sheet.locator('button', { hasText: 'حذف' }).click();
await page.locator('.sheet button', { hasText: 'حذف' }).last().click();
await page.waitForTimeout(400);
ok('delete removes it', (await page.locator('button.row', { hasText: 'ناهار' }).count()) === 0);

// in-app Select: type filter opens a styled list (not the WebView dialog) and filters by expense
await page.locator('.filters .pk-trigger').first().click();
ok('select opens in-app listbox', (await page.locator('[role="listbox"] [role="option"]').count()) >= 4);
await page.locator('[role="option"]', { hasText: 'هزینه' }).click();
await page.waitForTimeout(200);
ok('select filters the list', (await page.locator('[role="listbox"]').count()) === 0 && (await page.locator('.filters .pk-trigger').first().innerText()).includes('هزینه'));

// every page's add dialog opens and closes
for (const [route, label] of [['budgets', 'بودجه جدید'], ['goals', 'هدف جدید'], ['recurring', 'تراکنش تکراری جدید'], ['categories', 'دسته جدید']]) {
  await page.goto(B + '#/' + route);
  await btn(label).first().click();
  const opened = await sheet.count();
  await page.keyboard.press('Escape');
  ok(`${route}: add dialog opens`, opened === 1);
}
// create a budget and a goal through the UI
await page.goto(B + '#/budgets');
await btn('بودجه جدید').click();
await sheet.locator('.chip', { hasText: 'خوراک' }).click();
await sheet.locator('.input-amount').fill('500000');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(300);
ok('budget created', (await page.locator('.grid-auto .card').count()) === 1);
await page.goto(B + '#/goals');
await btn('هدف جدید').click();
await sheet.locator('input.input').first().fill('لپ‌تاپ');
await sheet.locator('.input-amount').fill('5000000');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(300);
await btn('افزودن پول').click();
await sheet.locator('.input-amount').fill('1000000');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(300);
ok('goal shows 20%', (await page.locator('.grid-auto').innerText()).includes('۲۰%'));

// debts & receivables: lend 200,000 from the first card, overpay is rejected, settle in full
await page.goto(B + '#/debts');
await btn('ثبت بدهی یا طلب').click();
await sheet.locator('.seg button', { hasText: 'او بدهکار من است' }).click();
await sheet.locator('#debt-person').fill('علی');
await sheet.locator('.input-amount').fill('۲۰۰۰۰۰');
await sheet.locator('[role="switch"]').click();
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(400);
ok('debt saved', (await sheet.count()) === 0 && (await page.locator('.stat.g-in').innerText()).includes('۲۰۰٬۰۰۰'));
await page.goto(B + '#/dashboard');
await page.waitForTimeout(300);
ok('lending lowers the balance (800,000) but is no expense', (await page.locator('.dash-hero.g-bal').innerText()).includes('۸۰۰٬۰۰۰') && !(await page.locator('.dash-hero .g-ex').innerText()).includes('۲۰۰٬۰۰۰'));
await page.goto(B + '#/debts');
await btn('دریافت طلب').first().click();
await sheet.locator('.input-amount').fill('250000');
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(200);
ok('overpay rejected', (await sheet.locator('.err').innerText()).includes('باقی‌مانده'));
await sheet.locator('button', { hasText: 'کل مبلغ باقی‌مانده' }).click();
await sheet.locator('button', { hasText: 'ذخیره' }).click();
await page.waitForTimeout(400);
ok('settled: no open receivable left', (await page.locator('.stat.g-in').innerText()).includes('۰ مورد باز'));
await page.goto(B + '#/dashboard');
await page.waitForTimeout(300);
ok('receipt restores the balance (1,000,000)', (await page.locator('.dash-hero.g-bal').innerText()).includes('۱٬۰۰۰٬۰۰۰'));
await page.goto(B + '#/debts');
await btn('ثبت بدهی یا طلب').click();
await sheet.locator('#debt-person').focus();
await page.waitForTimeout(200);
ok('person name suggested', (await sheet.locator('.chip', { hasText: 'علی' }).count()) === 1);
await page.keyboard.press('Escape');

// switch to English
await page.goto(B + '#/settings');
await page.locator('.seg button', { hasText: 'English' }).click();
await page.waitForTimeout(300);
ok('english mode LTR', (await page.evaluate(() => document.documentElement.dir)) === 'ltr');

// backup page downloads a JSON file
await page.goto(B + '#/backup');
const [dl] = await Promise.all([page.waitForEvent('download'), btn('Download full backup').click()]);
ok('backup download ' + dl.suggestedFilename(), dl.suggestedFilename().endsWith('.json'));
await page.goto(B + '#/reports');
const [x] = await Promise.all([page.waitForEvent('download'), btn('Export Excel').click()]);
ok('excel download ' + x.suggestedFilename(), x.suggestedFilename().endsWith('.xlsx'));

ok('no page errors', errors.length === 0);
for (const r of results) console.log(r.join('  '));
if (errors.length) console.log(errors);
await browser.close();
server.close();
process.exit(results.some((r) => r[0] === 'FAIL') ? 1 : 0);
