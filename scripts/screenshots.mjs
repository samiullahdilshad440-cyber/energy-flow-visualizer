// Regenerates the README screenshots. Needs the dev server running (npm run dev).
//   node scripts/screenshots.mjs
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const BASE = process.env.URL || 'http://localhost:5180';
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

// [file name, chapter, position]: a number ≤ 1 is a fraction of the timeline, a string like '6.3s' is seconds
export const SHOTS = [
  ['1-agent-loop-think', 1, '1.8s'],
  ['1-agent-loop-end', 1, 1],
  ['2-prefill', 2, '1.7s'],
  ['2-decode', 2, '5.55s'],
  ['2-end', 2, 1],
  ['3-model-size-wave', 3, '1.6s'],
  ['3-model-size-end', 3, 1],
  ['4-kv-cache', 4, 0.62],
  ['4-kv-cache-end', 4, 1],
  ['5-context-mid', 5, 0.42],
  ['5-context-end', 5, 1],
  ['6-router-mid', 6, 0.42],
  ['6-router-end', 6, 1],
];

const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
for (const [name, chapter, at] of SHOTS) {
  if (only.length && !only.includes(name)) continue;
  const q = typeof at === 'string' ? `t=${parseFloat(at)}` : `at=${at}`;
  await page.goto(`${BASE}/?chapter=${chapter}&${q}`, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 2500)); // let the camera settle
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log('saved', name);
}
await browser.close();
