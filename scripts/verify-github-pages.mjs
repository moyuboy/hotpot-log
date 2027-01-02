// 线上 GitHub Pages 真实浏览器端到端验收
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = 'https://moyuboy.github.io/hotpot-log/';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await context.newPage();
const pageErrors = [];
const consoleErrors = [];
const apiProxyCalls = [];
page.on('pageerror', e => pageErrors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('request', r => { if (r.url().includes('/api/qwen/')) apiProxyCalls.push(r.url()); });

let aiAuthHeader = null;
let aiDirectUrl = null;
let aiRequestModel = null;
await page.route('https://openrouter.ai/api/v1/chat/completions', async route => {
  const req = route.request();
  aiDirectUrl = req.url();
  const headers = req.headers();
  aiAuthHeader = headers['authorization'] || null;
  const reqBody = JSON.parse(req.postData() || '{}');
  aiRequestModel = reqBody.model || null;
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({
      choices: [{ message: { role: 'assistant', content: JSON.stringify({
        isHotpot: true, scene: 'dine_in', shopName: '线上直连识别火锅', broths: ['牛油麻辣', '番茄锅'], spicyLevel: 3,
        ingredients: ['毛肚', '虾滑', '肥牛卷'], amountCents: 28800, peopleCount: 2, summary: '线上直连识别成功'
      }) } }],
    }),
  });
});

await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForSelector('[data-testid="fab-add"]', { timeout: 30000 });
const title = await page.title();
await page.waitForSelector('.large-title', { timeout: 20000 });
// 空账本首屏展示引导而不是 0 值指标卡；记下第一锅后年度总览才出现
const emptyHeroVisible = await page.getByText('今年第一锅，准备什么时候开涮？').first().isVisible().catch(() => false);
const bodyTop = await page.textContent('body');
const noKpiText = !/KPI|52\s*顿|52 顿|打卡墙|每周一锅/.test(bodyTop || '');
await page.screenshot({ path: 'screenshots/github-pages-live.png' });

// Service Worker 子路径注册验证
let swScope = null;
try {
  swScope = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'no-sw';
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 15000))]);
    return reg ? reg.scope : 'not-ready';
  });
} catch (e) { swScope = 'error: ' + e.message; }

// 手工记一笔 + 刷新持久化
await page.getByTestId('fab-add').click();
await page.getByTestId('form-shop-input').fill('Pages线上火锅测试');
await page.getByRole('dialog').getByRole('button', { name: /番茄浓汤/ }).first().click();
await page.getByTestId('form-amount-input').fill('188');
await page.getByTestId('form-save-btn').click();
await page.waitForTimeout(900);
const cele = page.getByRole('button', { name: /太棒啦|收下/ });
if (await cele.first().isVisible().catch(() => false)) await cele.first().click();
await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForSelector('[data-testid="fab-add"]', { timeout: 30000 });
const bodyAfterReload = await page.textContent('body');
const persisted = bodyAfterReload.includes('Pages线上火锅测试');
const hasSummaryAfterRecord = await page.locator('[data-testid="annual-summary-card"]').isVisible().catch(() => false);
const kpiTops = await page.evaluate(() => Array.from(document.querySelectorAll('.page-body .card')).filter(el => /累计消费|顿均消费|人均实付/.test(el.textContent || '') && el.getBoundingClientRect().height > 0).map(el => Math.round(el.getBoundingClientRect().top)));
const kpiAligned = kpiTops.length === 3 && kpiTops.every(t => t === kpiTops[0]);

// 在 GitHub Pages 上配置 Qwen Key（应默认关闭同源代理）
await page.getByTestId('tab-profile').click();
await page.getByTestId('profile-ai-card').click();
await page.getByTestId('qwen-api-key-input').waitFor({ timeout: 8000 });
const providerLabel = await page.getByTestId('vision-provider-openrouter').getAttribute('aria-pressed');
const modelValue = await page.locator('#vision-model').inputValue();
await page.getByTestId('qwen-api-key-input').fill('sk-live-test');
await page.getByTestId('qwen-settings-save').click();
await page.waitForTimeout(600);

// 上传图片触发 AI 识图（走直连 DashScope）
await page.getByTestId('tab-dashboard').click();
await page.getByTestId('fab-add').click();
await page.getByTestId('ai-gallery-input').setInputFiles({ name: 'icon-192.png', mimeType: 'image/png', buffer: fs.readFileSync('public/icons/icon-192.png') });
await page.waitForTimeout(1500);
const manualBtn = page.getByTestId('ai-recognize-btn');
if ((await page.getByTestId('form-shop-input').inputValue()) !== '线上直连识别火锅' && await manualBtn.isVisible().catch(() => false)) await manualBtn.click();
await page.waitForFunction(() => document.querySelector('[data-testid="form-shop-input"]')?.value === '线上直连识别火锅', null, { timeout: 15000 });
await page.screenshot({ path: 'screenshots/github-pages-live-ai.png' });
await page.getByTestId('form-save-btn').click();
await page.waitForTimeout(900);
if (await cele.first().isVisible().catch(() => false)) await cele.first().click();
const bodyFinal = await page.textContent('body');
const aiSaved = bodyFinal.includes('线上直连识别火锅');
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

console.log(JSON.stringify({ title, noKpiText, emptyHeroVisible, hasSummaryAfterRecord, kpiTops, kpiAligned, swScope, persisted, providerLabel, modelValue, apiProxyCalls, aiDirectUrl, aiRequestModel, aiAuthHeader, aiSaved, overflow, pageErrors, consoleErrors: consoleErrors.slice(0, 5) }, null, 2));
await browser.close();
