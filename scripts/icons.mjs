// Renders the PWA PNG icons from public/favicon.svg with headless Chromium (run: node scripts/icons.mjs).
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const mask = svg.replace('rx="112"', 'rx="0"').replace('<rect x="104"', '<g transform="translate(51.2 51.2) scale(0.8)"><rect x="104"').replace('</svg>', '</g></svg>');
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(src, size, out, bg = 'transparent') {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:${bg}">${src.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: out, omitBackground: bg === 'transparent', clip: { x: 0, y: 0, width: size, height: size } });
}
await render(svg, 512, 'public/pwa-512.png');
await render(svg, 192, 'public/pwa-192.png');
await render(mask, 512, 'public/pwa-maskable-512.png', '#0a1020');
await render(svg, 180, 'public/apple-touch-icon.png', '#0a1020');
await browser.close();
console.log('icons written');
