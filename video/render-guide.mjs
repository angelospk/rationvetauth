import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outDir = resolve(root, 'video/rendered');
mkdirSync(outDir, { recursive: true });
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: outDir, size: { width: 1280, height: 720 } }
});
const page = await context.newPage();
await page.goto(`file://${resolve(root, 'video/guide-demo.html')}`);
await page.waitForTimeout(42500);
await page.close();
await context.close();
await browser.close();

const files = (await import('node:fs')).readdirSync(outDir).filter((f) => f.endsWith('.webm'));
if (files.length !== 1) throw new Error(`Expected one recorded video, found ${files.length}`);
const input = resolve(outDir, files[0]);
const output = resolve(root, 'static/video/how-rationvet-works.mp4');
execFileSync('ffmpeg', ['-y', '-i', input, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', '25', output], { stdio: 'inherit' });
rmSync(outDir, { recursive: true, force: true });
console.log(`Wrote ${output}`);
