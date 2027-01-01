import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = process.cwd();
const svgRaw = fs.readFileSync(path.join(root, 'public/icons/icon.svg'), 'utf8');
const edgePath = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const launchOpts = fs.existsSync(edgePath) ? { executablePath: edgePath, headless: true } : { headless: true };
const browser = await chromium.launch(launchOpts);
for (const [size, name] of [[180, 'apple-touch-icon.png'], [192, 'icon-192.png'], [512, 'icon-512.png']]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const svg = svgRaw.replace('width="512" height="512"', `width="${size}" height="${size}"`);
  await page.setContent(`<html><body style="margin:0;padding:0;overflow:hidden">${svg}</body></html>`);
  await page.screenshot({ path: path.join(root, 'public/icons', name) });
  await page.close();
  console.log(`generated ${name} (${size}x${size})`);
}
await browser.close();
