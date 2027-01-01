import { chromium } from '@playwright/test';
const url = 'https://94d69e546ab711.app.lhr.life';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
const page = await context.newPage();
const responses = [];
page.on('response', r => { if (r.status() >= 400) responses.push(`${r.status()} ${r.url()}`); });
let ok = false;
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    console.log(`attempt ${attempt} httpStatus=${resp?.status()}`);
    await page.waitForSelector('[data-testid="fab-add"]', { timeout: 20000 });
    ok = true; break;
  } catch (e) { console.log(`attempt ${attempt} failed: ${e.message}`); }
}
await page.waitForTimeout(2000);
const bodyText = (await page.textContent('body')).slice(0, 300);
const swReg = await page.evaluate(async () => { if (!('serviceWorker' in navigator)) return 'no-sw-api'; const reg = await navigator.serviceWorker.getRegistration(); return reg ? 'sw-registered' : 'sw-not-yet'; });
await page.screenshot({ path: 'screenshots/public-access-mobile.png' });
console.log(JSON.stringify({ ok, swReg, bodyText, badResponses: responses.slice(0, 10) }, null, 2));
await browser.close();
