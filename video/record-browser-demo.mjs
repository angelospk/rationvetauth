import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { mkdirSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const outDir = resolve(root, 'video/browser-rendered');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const feeds = [
  { id: 'corn', Title: 'Καλαμπόκι', CrudeProtein: 90, MEpoultry: 3300, DryMatter: 880, price: 0.30 },
  { id: 'barley', Title: 'Κριθάρι', CrudeProtein: 115, MEpoultry: 2900, DryMatter: 875, price: 0.28 },
  { id: 'soy', Title: 'Σογιάλευρο', CrudeProtein: 440, MEpoultry: 2450, DryMatter: 890, price: 0.52 },
  { id: 'salt', Title: 'Αλάτι', CrudeProtein: 0, MEpoultry: 0, DryMatter: 990, price: 0.12 }
];
const metrics = [
  { Title: 'CrudeProtein', gr: 'Ακατέργαστη πρωτεΐνη', units: 'g/kg', cat: 'nutrient' },
  { Title: 'MEpoultry', gr: 'Μεταβολιστέα ενέργεια', units: 'kcal/kg', cat: 'nutrient' },
  { Title: 'DryMatter', gr: 'Ξηρά ουσία', units: 'g/kg', cat: 'nutrient' }
];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: outDir, size: { width: 1440, height: 900 } } });
const page = await context.newPage();
await page.route('**/api/data', async route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, d: { pub: feeds, orologies: metrics } }) }));
await page.goto('http://127.0.0.1:4174/newration/linear', { waitUntil: 'networkidle' });
await page.addStyleTag({ content: '#demo-cursor{position:fixed;z-index:99999;width:16px;height:16px;border:2px solid #111;border-radius:50%;background:#fff;box-shadow:0 1px 5px #0006;pointer-events:none;transition:transform .12s ease} .ws{animation:demoFocus .4s ease}@keyframes demoFocus{from{opacity:.5}to{opacity:1}}' });
await page.evaluate(() => { const c = document.createElement('div'); c.id = 'demo-cursor'; document.body.append(c); });
async function move(locator) { const box = await locator.boundingBox(); if (box) { await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.evaluate(({ x, y }) => { const c = document.querySelector('#demo-cursor'); if (c) c.style.transform = `translate(${x}px,${y}px)`; }, box); } }
async function click(locator) { await move(locator); await page.waitForTimeout(500); await locator.click(); await page.waitForTimeout(700); }
const animal = page.locator('select').first(); await animal.selectOption('custom'); await page.waitForTimeout(1200); await page.getByRole('tab', { name: /Τροφές/ }).click(); await page.locator('input[type=search]').first().waitFor({ state: 'visible', timeout: 5000 });
const search = page.locator('input[type=search]').first();
for (const name of ['Καλαμπόκι', 'Κριθάρι', 'Σογιάλευρο']) { await search.fill(name); await page.waitForTimeout(400); const result = page.getByRole('button', { name: new RegExp(`＋ ${name}`) }).first(); await click(result); }
await page.getByRole('tab', { name: /Απαιτήσεις/ }).click(); await page.waitForTimeout(500);
const metric = page.locator('label.add select'); await click(metric); await metric.selectOption('CrudeProtein'); await page.waitForTimeout(500);
const reqInput = page.getByLabel('Τιμή για Ακατέργαστη πρωτεΐνη'); await reqInput.fill('150');
await page.getByRole('tab', { name: /Τροφές/ }).click(); await page.waitForTimeout(500);
const accept = page.getByRole('button', { name: /Δέξου 0–30%/ }); if (await accept.count()) await click(accept.first());
const solve = page.getByRole('button', { name: 'Βρες το φθηνότερο μείγμα' }); await click(solve); await page.waitForTimeout(7000);
await page.close(); await context.close(); await browser.close();
const input = resolve(outDir, readdirSync(outDir).find(f => f.endsWith('.webm')));
const output = resolve(root, 'static/video/how-rationvet-works.mp4');
execFileSync('ffmpeg', ['-y', '-i', input, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', '25', output], { stdio: 'inherit' });
rmSync(outDir, { recursive: true, force: true });
console.log(`Wrote ${output}`);
