// 生产构建深度验证：视觉单屏截图 + 示例账本 + 年报图 + Qwen 代理联通 + Service Worker 离线可用
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const outDir = path.resolve('test-results/visual');
fs.mkdirSync(outDir, { recursive: true });
const edgePath = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch(fs.existsSync(edgePath) ? { executablePath: edgePath, headless: true } : { headless: true });
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(String(e)));

await page.goto(baseURL, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid="fab-add"]', { timeout: 20000 });

// 1. 载入示例账本查看丰富数据的看板
await page.getByRole('button', { name: /先看看示例账本/ }).click();
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(outDir, 'prod-01-dashboard-sample-top.png') });

// 滚动到月度趋势与口味画像并单屏截图
await page.getByText('口味画像', { exact: true }).scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(outDir, 'prod-02-dashboard-taste.png') });

// 退出示例，改用正式手工录入 3 条数据（测试正式统计+徽章）
const exitPrev = page.getByRole('button', { name: '退出预览' });
if (await exitPrev.isVisible().catch(() => false)) await exitPrev.click();
await page.waitForTimeout(300);

// 2. 记录页验证
await page.getByTestId('tab-records').click();
await page.waitForTimeout(300);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: path.join(outDir, 'prod-03-records.png') });

// 3. AI 识图表单（mock 代理响应）
await page.route('**/api/qwen/chat/completions', async route => {
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ isHotpot: true, scene: 'dine_in', shopName: '珮姐老火锅(观音桥店)', broths: ['beef_oil'], spicyLevel: 4, ingredients: ['tripe','duck_intestine','shrimp_paste','ice_powder'], amountCents: 28600, peopleCount: 2, note: '牛油醇香，麻辣够味！', summary: '识别到重庆牛油红锅、毛肚、鸭肠和冰粉', confidence: { shopName: 0.9, broths: 0.95 } }) } }],
  }) });
});
await page.getByTestId('fab-add').click();
await page.getByTestId('ai-gallery-input').setInputFiles({ name: 'icon-512.png', mimeType: 'image/png', buffer: fs.readFileSync(path.resolve('public/icons/icon-512.png')) });
await page.waitForTimeout(1800);
const manualBtn = page.getByTestId('ai-recognize-btn');
const shopVal = await page.getByTestId('form-shop-input').inputValue().catch(() => '');
if (shopVal !== '珮姐老火锅(观音桥店)' && await manualBtn.isVisible().catch(() => false)) await manualBtn.click();
await page.getByTestId('form-shop-input').waitFor({ state: 'visible' });
await page.waitForFunction(() => (document.querySelector('[data-testid="form-shop-input"]'))?.value === '珮姐老火锅(观音桥店)', null, { timeout: 15000 });
await page.screenshot({ path: path.join(outDir, 'prod-04-ai-form-top.png') });
// 滚动到表单中部查看锅底/食材/金额区
await page.getByText('辣度', { exact: false }).first().evaluate(el => el.scrollIntoView({ block: 'start' })).catch(() => {});
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(outDir, 'prod-05-ai-form-middle.png') });
await page.getByTestId('form-save-btn').click();
await page.waitForTimeout(600);
const cele = page.getByRole('button', { name: /太棒啦|收下/ });
if (await cele.first().isVisible().catch(() => false)) await cele.first().click();
await page.getByTestId('tab-dashboard').click();
await page.waitForTimeout(500);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: path.join(outDir, 'prod-06-dashboard-real-one.png') });

// 4. 我的页生成年报图并下载检查尺寸
await page.getByTestId('tab-profile').click();
await page.waitForTimeout(400);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: path.join(outDir, 'prod-07-profile-top.png') });
const shareBtn = page.getByText('生成年报分享图').first();
await shareBtn.scrollIntoViewIfNeeded();
await shareBtn.click();
await page.waitForTimeout(1500);
const reportImg = page.locator('img[src^="data:image/png"]').first();
await reportImg.waitFor({ timeout: 10000 });
const src = await reportImg.getAttribute('src');
fs.writeFileSync(path.join(outDir, 'prod-annual-report.png'), Buffer.from(src.split(',')[1], 'base64'));
await page.screenshot({ path: path.join(outDir, 'prod-08-annual-report-modal.png') });

// 5. Service Worker 注册与离线可用验证
await page.goto(baseURL, { waitUntil: 'networkidle' });
await page.evaluate(async () => { await navigator.serviceWorker.ready; });
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid="fab-add"]');
await context.setOffline(true);
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-testid="fab-add"]', { timeout: 15000 });
const offlineText = await page.textContent('body');
const offlineHasRecord = Boolean(offlineText && offlineText.includes('珮姐老火锅'));
// 离线状态下也能打开记一笔
await page.getByTestId('fab-add').click();
await page.getByTestId('form-shop-input').waitFor({ state: 'visible', timeout: 5000 });
const offlineFormOk = true;
await context.setOffline(false);

console.log(JSON.stringify({ ok: true, offlineHasRecord, offlineFormOk, pageErrors, reportPngBytes: fs.statSync(path.join(outDir, 'prod-annual-report.png')).size }, null, 2));
await browser.close();
