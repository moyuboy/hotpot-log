// 线上 GitHub Pages 真实浏览器端到端验收（也可用 BASE_URL 指向任意已部署地址）
// 浏览器：优先 EDGE_PATH → 检查本机常见 Edge 安装路径 → 都不存在时回退到 Playwright 自带浏览器（不传 executablePath）
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const BASE = process.env.BASE_URL || 'https://moyuboy.github.io/hotpot-log/';
const ICON_PATH = path.join(repoRoot, 'public', 'icons', 'icon-192.png');
const SCREENSHOT_DIR = path.join(repoRoot, 'screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
const AI_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const EXPECTED_MODEL = 'google/gemma-4-31b-it:free';
const EXPECTED_PROVIDER = 'openrouter';
const TARGET_SHOP = '线上直连识别火锅';

function resolveBrowserExecutable() {
  const candidates = [
    process.env.EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const pageErrors = [];
const consoleErrors = [];
const apiProxyCalls = [];
let aiAuthHeader = null;
let aiDirectUrl = null;
let aiRequestModel = null;
let aiKeyInBody = false;
let aiKeyInUrl = false;
let fatalError = null;
let browser = null;

const result = {
  title: null,
  noKpiText: false,
  emptyHeroVisible: false,
  hasSummaryAfterRecord: false,
  kpiTops: [],
  kpiAligned: false,
  swScope: null,
  persisted: false,
  providerLabel: null,
  modelValue: null,
  aiSaved: false,
  overflow: null,
  apiKeyHeaderOk: false,
};

try {
  const executablePath = resolveBrowserExecutable();
  browser = await chromium.launch(executablePath ? { executablePath, headless: true } : { headless: true });
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  const page = await context.newPage();
  page.on('pageerror', e => pageErrors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  const siteOrigin = new URL(BASE).origin;
  page.on('request', r => { try { const u = new URL(r.url()); if (u.origin === siteOrigin && u.pathname.startsWith('/api/')) apiProxyCalls.push(r.url()); } catch {} });

  // 浏览器直连 OpenRouter 的请求被拦截并返回 mock 结果；同时记录 URL、模型、鉴权头用于硬断言
  await page.route(AI_ENDPOINT, async route => {
    const req = route.request();
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type, authorization, idempotency-key',
    };
    if (req.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    aiDirectUrl = req.url();
    const headers = req.headers();
    aiAuthHeader = headers['authorization'] || null;
    const postData = req.postData() || '';
    let reqBody = {};
    try { reqBody = JSON.parse(postData || '{}'); } catch { reqBody = {}; }
    aiRequestModel = reqBody.model || null;
    aiKeyInBody = postData.includes('sk-live-test');
    aiKeyInUrl = req.url().includes('sk-live-test');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: corsHeaders,
      body: JSON.stringify({
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify({
          isHotpot: true, scene: 'dine_in', shopName: TARGET_SHOP, broths: ['牛油麻辣', '番茄锅'], spicyLevel: 3,
          ingredients: ['毛肚', '虾滑', '肥牛卷'], amountCents: 28800, peopleCount: 2, summary: '线上直连识别成功',
        }) } }],
      }),
    });
  });

  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('[data-testid="fab-add"]', { timeout: 30000 });
  result.title = await page.title();
  await page.waitForSelector('.large-title', { timeout: 20000 });
  // 空账本首屏展示引导而不是 0 值指标卡；记下第一锅后年度总览才出现
  result.emptyHeroVisible = await page.getByText('今年第一锅，准备什么时候开涮？').first().isVisible().catch(() => false);
  const bodyTop = await page.textContent('body');
  result.noKpiText = !/KPI|52\s*顿|52 顿|打卡墙|每周一锅/.test(bodyTop || '');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'github-pages-live.png') });

  // Service Worker 子路径注册验证
  let swScope = null;
  try {
    swScope = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return 'no-sw';
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 15000))]);
      return reg ? reg.scope : 'not-ready';
    });
  } catch (e) { swScope = 'error: ' + e.message; }
  result.swScope = swScope;

  // 手工记一笔 + 刷新持久化
  await page.getByTestId('fab-add').click();
  await page.getByTestId('form-shop-input').fill('Pages线上火锅测试');
  await page.getByRole('dialog').getByRole('button', { name: /番茄浓汤/ }).first().click();
  await page.getByTestId('form-amount-input').fill('188');
  await page.getByTestId('form-save-btn').click();
  await page.waitForTimeout(900);
  const cele = page.getByRole('button', { name: /太棒啦|收下/ }).first();
  await cele.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  if (await cele.isVisible().catch(() => false)) await cele.click();
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('[data-testid="fab-add"]', { timeout: 30000 });
  const bodyAfterReload = await page.textContent('body');
  result.persisted = Boolean(bodyAfterReload && bodyAfterReload.includes('Pages线上火锅测试'));
  result.hasSummaryAfterRecord = await page.locator('[data-testid="annual-summary-card"]').isVisible().catch(() => false);
  const kpiTops = await page.evaluate(() => Array.from(document.querySelectorAll('.page-body .card')).filter(el => /累计消费|顿均消费|人均实付/.test(el.textContent || '') && el.getBoundingClientRect().height > 0).map(el => Math.round(el.getBoundingClientRect().top)));
  result.kpiTops = kpiTops;
  result.kpiAligned = kpiTops.length === 3 && kpiTops.every(t => t === kpiTops[0]);

  // 在 GitHub Pages 上配置默认 OpenRouter Key（默认服务商 openrouter、默认免费视觉模型）
  await page.getByTestId('tab-profile').click();
  await page.getByTestId('profile-ai-card').click();
  await page.getByTestId('qwen-api-key-input').waitFor({ timeout: 8000 });
  const providerLabel = await page.getByTestId('vision-provider-' + EXPECTED_PROVIDER).getAttribute('aria-pressed');
  const modelValue = await page.locator('#vision-model').inputValue();
  result.providerLabel = providerLabel;
  result.modelValue = modelValue;
  await page.getByTestId('qwen-api-key-input').fill('sk-live-test');
  await page.getByTestId('qwen-settings-save').click();
  await page.waitForTimeout(600);

  // 上传图片触发 AI 识图（浏览器直连 OpenRouter）
  await page.getByTestId('tab-dashboard').click();
  await page.getByTestId('fab-add').click();
  const shopInput = page.getByTestId('form-shop-input');
  await shopInput.waitFor({ state: 'visible', timeout: 8000 });
  await page.getByTestId('ai-gallery-input').setInputFiles({ name: 'icon-192.png', mimeType: 'image/png', buffer: fs.readFileSync(ICON_PATH) });
  const shopPrefilled = (timeout) => page.waitForFunction(
    (sel) => document.querySelector(sel)?.value === '线上直连识别火锅',
    '[data-testid="form-shop-input"]',
    { timeout },
  ).then(() => true).catch(() => false);
  let shopFilled = await shopPrefilled(12000);
  if (!shopFilled) {
    const manualBtn = page.getByTestId('ai-recognize-btn');
    if (await manualBtn.isVisible().catch(() => false)) await manualBtn.click();
    shopFilled = await shopPrefilled(15000);
  }
  if (!shopFilled) throw new Error('AI 识别未在超时时间内预填店名「' + TARGET_SHOP + '」');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'github-pages-live-ai.png') });
  await page.getByTestId('form-save-btn').click();
  await page.waitForTimeout(900);
  const celeAfterAi = page.getByRole('button', { name: /太棒啦|收下/ }).first();
  await celeAfterAi.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  if (await celeAfterAi.isVisible().catch(() => false)) await celeAfterAi.click();
  await page.waitForFunction((shop) => Boolean(document.body.textContent && document.body.textContent.includes(shop)), TARGET_SHOP, { timeout: 8000 }).catch(() => {});
  const bodyFinal = await page.textContent('body');
  result.aiSaved = Boolean(bodyFinal && bodyFinal.includes(TARGET_SHOP));
  result.overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
} catch (err) {
  fatalError = err;
} finally {
  if (browser) await browser.close().catch(() => {});
}

result.aiDirectUrl = aiDirectUrl;
result.aiRequestModel = aiRequestModel;
result.aiAuthHeader = aiAuthHeader;
// API Key 只允许出现在 Authorization 头里，不得进入 URL 或请求体
result.apiKeyHeaderOk = aiAuthHeader === 'Bearer sk-live-test' && !aiKeyInBody && !aiKeyInUrl;

const checks = {
  noKpiText: result.noKpiText === true,
  emptyHeroVisible: result.emptyHeroVisible === true,
  hasSummaryAfterRecord: result.hasSummaryAfterRecord === true,
  kpiAligned: result.kpiAligned === true,
  persisted: result.persisted === true,
  providerLabel: result.providerLabel === 'true',
  modelValue: result.modelValue === EXPECTED_MODEL,
  aiRequestModel: aiRequestModel === EXPECTED_MODEL,
  aiDirectUrl: aiDirectUrl === AI_ENDPOINT,
  aiAuthHeader: aiAuthHeader === 'Bearer sk-live-test',
  apiKeyHeaderOk: result.apiKeyHeaderOk === true,
  aiSaved: result.aiSaved === true,
  overflow: result.overflow === 0,
  pageErrors: pageErrors.length === 0,
  consoleErrors: consoleErrors.length === 0,
  apiProxyCalls: apiProxyCalls.length === 0,
};
const failedChecks = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
const ok = !fatalError && failedChecks.length === 0;

console.log(JSON.stringify({
  title: result.title,
  noKpiText: result.noKpiText,
  emptyHeroVisible: result.emptyHeroVisible,
  hasSummaryAfterRecord: result.hasSummaryAfterRecord,
  kpiTops: result.kpiTops,
  kpiAligned: result.kpiAligned,
  swScope: result.swScope,
  persisted: result.persisted,
  providerLabel: result.providerLabel,
  modelValue: result.modelValue,
  apiProxyCalls,
  aiDirectUrl,
  aiRequestModel,
  aiAuthHeader,
  aiSaved: result.aiSaved,
  overflow: result.overflow,
  pageErrors,
  consoleErrors: consoleErrors.slice(0, 5),
  apiKeyHeaderOk: result.apiKeyHeaderOk,
  ok,
  failedChecks,
}, null, 2));
if (fatalError) console.error('verify-github-pages 执行失败:', fatalError && fatalError.stack ? fatalError.stack : String(fatalError));
if (failedChecks.length > 0) console.error('verify-github-pages 断言失败: ' + failedChecks.join(', '));
if (!ok) process.exitCode = 1;
