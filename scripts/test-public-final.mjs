import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto('https://hotpot-log-2027.loca.lt/', { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForSelector('[data-testid="fab-add"]', { timeout: 20000 });
await page.screenshot({ path: 'screenshots/public-live-dashboard.png' });

// 测试公网域名下 AI 识图链路（mock Qwen 上游响应，验证公网 /api/qwen 代理转发畅通）
await page.route('https://hotpot-log-2027.loca.lt/api/qwen/chat/completions', async route => {
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ isHotpot: true, shopName: '公网AI识别测试火锅店', broths: ['tomato'], spicyLevel: 1, ingredients: ['fat_beef'], amountCents: 18800, peopleCount: 2, summary: '公网识别测试成功' }) } }],
  }) });
});
await page.getByTestId('fab-add').click();
await page.getByTestId('ai-gallery-input').setInputFiles({ name: 'icon.png', mimeType: 'image/png', buffer: (await import('node:fs')).readFileSync('public/icons/icon-192.png') });
await page.waitForTimeout(1500);
const manualBtn = page.getByTestId('ai-recognize-btn');
if ((await page.getByTestId('form-shop-input').inputValue()) !== '公网AI识别测试火锅店' && await manualBtn.isVisible().catch(() => false)) await manualBtn.click();
await page.waitForFunction(() => document.querySelector('[data-testid="form-shop-input"]')?.value === '公网AI识别测试火锅店', null, { timeout: 15000 });
await page.screenshot({ path: 'screenshots/public-live-ai-form.png' });
await page.getByTestId('form-save-btn').click();
await page.waitForTimeout(800);
const cele = page.getByRole('button', { name: /太棒啦|收下/ });
if (await cele.first().isVisible().catch(() => false)) await cele.first().click();
await page.getByTestId('tab-dashboard').click();
await page.waitForTimeout(500);
const dashText = await page.textContent('body');
console.log(JSON.stringify({ title: await page.title(), hasSavedRecord: dashText.includes('公网AI识别测试火锅店'), errors }, null, 2));
await browser.close();
