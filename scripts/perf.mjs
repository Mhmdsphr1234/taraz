// Frame-time check with 4x CPU throttling (Chrome DevTools protocol): scrolls the transactions list and opens
// the «more» sheet and the add-transaction sheet, then the in-app Select/date picker, once per bubble style. Prints frame stats and long tasks.
// Usage: npm run build && node scripts/perf.mjs   (DIST=<dir> another build, MODES=solid,glass, LOWEND=1 weak device,
//        NORAF=1 compositor only, IDLE=1 no scrolling, EXTRA_CSS='…' to test a CSS change)
// Numbers are relative (headless Chromium, software compositing) – compare builds/modes on the same machine.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const DIST = process.env.DIST ? normalize(process.env.DIST + '/') : new URL('../dist/', import.meta.url).pathname;
const MODES = (process.env.MODES ?? 'solid,blur,glass').split(',').filter(Boolean);
const LABEL = { solid: 'مات', blur: 'شفاف و بلر', glass: 'شیشه‌ای' };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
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
await new Promise((r) => server.listen(4327, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:4327/';

const RECORDER = () => {
  const w = window;
  w.__perf = { frames: [], long: [], on: false };
  let last = 0;
  const loop = (ts) => { if (w.__perf.on && last) w.__perf.frames.push(ts - last); last = ts; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  try { new PerformanceObserver((l) => { if (w.__perf.on) for (const e of l.getEntries()) w.__perf.long.push(e.duration); }).observe({ type: 'longtask', buffered: false }); } catch { /* no longtask API */ }
};

function stats(frames, long) {
  const f = frames.slice(2).sort((a, b) => a - b);
  const q = (p) => f[Math.min(f.length - 1, Math.floor(p * f.length))] ?? 0;
  const mean = f.reduce((s, x) => s + x, 0) / Math.max(1, f.length);
  return {
    frames: f.length,
    meanMs: +mean.toFixed(1),
    fps: +(1000 / Math.max(mean, 0.001)).toFixed(0),
    p95Ms: +q(0.95).toFixed(1),
    maxMs: +(f[f.length - 1] ?? 0).toFixed(1),
    over20ms: f.filter((x) => x > 20).length,
    longTasks: long.length,
    longTaskMs: Math.round(long.reduce((s, x) => s + x, 0))
  };
}

// Compositor-side view from a Chrome trace: frames the compositor produced vs. dropped (the backdrop-filter cost
// lives there, not on the main thread), plus the main-thread rAF view and long tasks.
async function measure(page, fn) {
  await browser.startTracing(page, { categories: ['disabled-by-default-devtools.timeline.frame', 'devtools.timeline', 'benchmark', 'cc', 'viz'] });
  await page.evaluate(() => { window.__perf.frames = []; window.__perf.long = []; window.__perf.on = true; });
  await fn();
  const r = await page.evaluate(() => { window.__perf.on = false; return { frames: window.__perf.frames, long: window.__perf.long }; });
  const trace = JSON.parse((await browser.stopTracing()).toString());
  const ev = trace.traceEvents ?? trace;
  const reporters = ev.filter((e) => e.name === 'PipelineReporter' && e.ph === 'b' && e.args?.frame_reporter);
  const states = {};
  for (const e of reporters) { const st = e.args.frame_reporter.state; states[st] = (states[st] ?? 0) + 1; }
  const presented = states.STATE_PRESENTED_ALL ?? 0, partial = states.STATE_PRESENTED_PARTIAL ?? 0, dropped = states.STATE_DROPPED ?? 0;
  const total = presented + partial + dropped;
  // viz Display::DrawAndSwap = compositing/drawing cost per frame (software renderer here: blur is paid here)
  const draws = ev.filter((e) => e.name === 'Display::DrawAndSwap' && e.dur).map((e) => e.dur / 1000).sort((x, y) => x - y);
  const drawMean = draws.reduce((x, y) => x + y, 0) / Math.max(1, draws.length);
  return {
    ...stats(r.frames, r.long),
    compositor: { frames: total, dropped, partial, droppedPct: total ? +((100 * dropped) / total).toFixed(1) : null },
    draw: { n: draws.length, meanMs: +drawMean.toFixed(2), p95Ms: +(draws[Math.floor(0.95 * draws.length)] ?? 0).toFixed(2), maxMs: +(draws[draws.length - 1] ?? 0).toFixed(2) }
  };
}

const browser = await chromium.launch();
const results = {};
for (const mode of MODES) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  // measure the capable-device path (the sandbox may report few cores, which would switch blur off)
  // LOWEND=1 reports a 4-core / 2 GB device instead, to measure the automatic no-blur fallback
  await ctx.addInitScript((low) => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => (low ? 4 : 8) });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => (low ? 2 : 8) });
  }, !!process.env.LOWEND);
  // NORAF=1: no rAF loop in the page (compositor numbers only), so the recorder itself adds no main-thread frames
  if (process.env.NORAF) await ctx.addInitScript(() => { window.__perf = { frames: [], long: [], on: false }; });
  else await ctx.addInitScript(RECORDER);
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.waitForSelector('#demo-btn');
  await page.locator('.seg button', { hasText: 'تومان' }).click();
  await page.click('#demo-btn');
  await page.waitForSelector('.bottom-nav', { timeout: 60000 });
  await page.waitForTimeout(800);
  let applied = 'n/a';
  if (await page.goto(BASE + '#/settings').then(() => page.waitForTimeout(500)).then(() => page.locator('.seg button', { hasText: LABEL[mode] }).count()) > 0) {
    await page.locator('.seg button', { hasText: LABEL[mode] }).first().click();
    await page.waitForTimeout(300);
    applied = await page.evaluate(() => `${document.documentElement.dataset.bubble}/${document.documentElement.dataset.backdrop}`);
  } else if (mode !== MODES[0]) { await ctx.close(); continue; }
  await page.goto(BASE + '#/transactions');
  await page.waitForSelector('.row');
  for (let i = 0; i < 3; i++) {
    const more = page.locator('.app-main .btn.w-full', { hasText: 'بیشتر' }).last();
    if (await more.count()) await more.click().catch(() => {});
    await page.waitForTimeout(200);
  }
  if (process.env.EXTRA_CSS) await page.addStyleTag({ content: process.env.EXTRA_CSS });
  const rows = await page.locator('.row').count();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.mouse.move(180, 400);
  const scroll = await measure(page, async () => {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < 40; i++) { if (!process.env.IDLE) await page.mouse.wheel(0, pass ? -160 : 160); await page.waitForTimeout(16); }
    }
    await page.waitForTimeout(300);
  });
  await page.goto(BASE + '#/dashboard');
  await page.waitForTimeout(1200);
  const menus = await measure(page, async () => {
    for (let i = 0; i < 4; i++) {
      await page.locator('.bottom-nav button').last().click();
      await page.waitForSelector('.sheet');
      await page.waitForTimeout(350);
      await page.locator('.sheet-h .btn-icon').last().click();
      await page.waitForSelector('.sheet', { state: 'detached' });
      await page.waitForTimeout(250);
      await page.locator('.fab').click();
      await page.waitForSelector('.sheet');
      await page.waitForTimeout(350);
      await page.locator('.sheet-h .btn-icon').last().click();
      await page.waitForSelector('.sheet', { state: 'detached' });
      await page.waitForTimeout(250);
    }
  });
  // 1.5.1 in-app pickers: open the category select sheet and scroll it, open the date picker and page months
  let pickers = null;
  await page.goto(BASE + '#/transactions');
  await page.waitForTimeout(800);
  if (await page.locator('.filters .pk-trigger').count()) {
    pickers = await measure(page, async () => {
      for (let i = 0; i < 3; i++) {
        await page.locator('.filters .pk-trigger').nth(2).click();
        await page.waitForSelector('.pk-list');
        await page.waitForTimeout(300);
        await page.mouse.move(180, 650);
        for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, k < 3 ? 120 : -120); await page.waitForTimeout(16); }
        await page.keyboard.press('Escape');
        await page.waitForSelector('.pk', { state: 'detached' });
        await page.locator('.filters .pk-date').first().click();
        await page.waitForSelector('.dp');
        await page.waitForTimeout(250);
        for (let k = 0; k < 3; k++) { await page.locator('.dp-nav').last().click(); await page.waitForTimeout(60); }
        await page.keyboard.press('Escape');
        await page.waitForSelector('.pk', { state: 'detached' });
        await page.waitForTimeout(150);
      }
    });
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  results[mode] = { applied, rows, scroll, menus, pickers };
  console.log(mode, JSON.stringify(results[mode]));
  await ctx.close();
}
await browser.close();
server.close();
console.log(JSON.stringify(results, null, 2));
