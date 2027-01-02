// 本地构建产物的完整端到端验收：视觉单屏截图 + 示例账本 + 年报图 + AI 识图直连 OpenRouter（mock）+ Service Worker 离线可用
// 默认访问本地 preview 根路径 http://127.0.0.1:4173/，可用 BASE_URL 环境变量覆盖（例如其它预览端口或线上地址）
// 浏览器：优先 EDGE_PATH → 检查本机常见 Edge 安装路径 → 都不存在时回退到 Playwright 自带浏览器（不传 executablePath）
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173/';
const outDir = path.join(repoRoot, 'test-results', 'visual');
fs.mkdirSync(outDir, { recursive: true });
const iconPath = path.join(repoRoot, 'public', 'icons', 'icon-512.png');

const TARGET_SHOP = '珮姐老火锅(观音桥店)';
const TARGET_AMOUNT = '286.00';
const AI_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
// 与项目字典对齐：tripe=毛肚、shrimp_paste=虾滑；amountCents=28600 会预填为 286.00
const MOCK_RECOGNITION = {
  isHotpot: true,
  scene: 'dine_in',
  shopName: TARGET_SHOP,
  broths: ['beef_oil'],
  spicyLevel: 4,
  ingredients: ['tripe', 'shrimp_paste'],
  amountCents: 28600,
  peopleCount: 2,
  note: '牛油醇香',
  summary: '识别到重庆牛油红锅',
  confidence: { shopName: 0.9 },
};

function resolveBrowserExecutable() {
  const candidates = [
    process.env.EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const pageErrors = [];
const checks = {
  aiRequestMocked: false,
  aiPrefillShop: false,
  aiPrefillAmount: false,
  recordSaved: false,
  offlineRecordExists: false,
  offlineFormOpens: false,
  noPageErrors: false,
  reportPngBytesOk: false,
};
let reportPngBytes = 0;
let aiAmountValue = null;
let fatalError = null;
let browser = null;

try {
  const executablePath = resolveBrowserExecutable();
  browser = await chromium.launch(executablePath ? { executablePath, headless: true } : { headless: true });
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  const page = await context.newPage();
  page.on('pageerror', e => pageErrors.push(String(e)));

  // 在打开页面之前拦截浏览器直连 OpenRouter 的识图请求，返回合法 JSON（同时处理 CORS 预检）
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
    checks.aiRequestMocked = true;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: corsHeaders,
      body: JSON.stringify({
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(MOCK_RECOGNITION) } }],
      }),
    });
  });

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

  // 退出示例预览（用用户可见的「退出预览」按钮），后续只统计正式手工录入的数据
  const exitPrev = page.getByRole('button', { name: '退出预览' });
  await exitPrev.waitFor({ state: 'visible', timeout: 5000 });
  await exitPrev.click();
  await page.waitForTimeout(300);

  // 2. 记录页验证
  await page.getByTestId('tab-records').click();
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(outDir, 'prod-03-records.png') });

  // 3. 在「我的 → AI 识图助手」中填入 OpenRouter Key（默认已是 OpenRouter 免费视觉模型）
  await page.getByTestId('tab-profile').click();
  await page.waitForTimeout(300);
  await page.getByTestId('profile-ai-card').click();
  await page.getByTestId('qwen-api-key-input').waitFor({ state: 'visible', timeout: 8000 });
  await page.getByTestId('qwen-api-key-input').fill('sk-verify-prod');
  await page.getByTestId('qwen-settings-save').click();
  await page.waitForTimeout(600);
  await page.getByTestId('tab-dashboard').click();
  await page.waitForTimeout(300);

  // 4. AI 识图表单：上传图片 → 浏览器直连 OpenRouter（被 mock）→ 预填店名与金额
  await page.getByTestId('fab-add').click();
  const shopInput = page.getByTestId('form-shop-input');
  const amountInput = page.getByTestId('form-amount-input');
  await shopInput.waitFor({ state: 'visible', timeout: 8000 });
  await page.getByTestId('ai-gallery-input').setInputFiles({ name: 'icon-512.png', mimeType: 'image/png', buffer: fs.readFileSync(iconPath) });
  const shopPrefilled = (timeout) => page.waitForFunction(
    (sel) => document.querySelector(sel)?.value === '珮姐老火锅(观音桥店)',
    '[data-testid="form-shop-input"]',
    { timeout },
  ).then(() => true).catch(() => false);
  let shopFilled = await shopPrefilled(12000);
  if (!shopFilled) {
    // 自动识别未触发时（例如用户关闭了自动识别），手动点「开始 AI 识别」再等一次
    const manualBtn = page.getByTestId('ai-recognize-btn');
    if (await manualBtn.isVisible().catch(() => false)) await manualBtn.click();
    shopFilled = await shopPrefilled(15000);
  }
  if (!shopFilled) throw new Error('AI 识别未在超时时间内把店名预填为「' + TARGET_SHOP + '」');
  await page.waitForFunction(
    (sel) => { const v = document.querySelector(sel)?.value; return v === '286.00' || v === '286'; },
    '[data-testid="form-amount-input"]',
    { timeout: 8000 },
  );
  checks.aiPrefillShop = (await shopInput.inputValue()) === TARGET_SHOP;
  const amountValue = await amountInput.inputValue();
  aiAmountValue = amountValue;
  checks.aiPrefillAmount = amountValue === TARGET_AMOUNT || amountValue === '286';
  await page.screenshot({ path: path.join(outDir, 'prod-04-ai-form-top.png') });
  // 滚动到表单中部查看锅底/食材/金额区
  await page.getByText('辣度', { exact: false }).first().evaluate(el => el.scrollIntoView({ block: 'start' })).catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, 'prod-05-ai-form-middle.png') });

  // 保存记录并处理可能出现的成就庆祝弹层
  await page.getByTestId('form-save-btn').click();
  const formClosed = await shopInput.waitFor({ state: 'hidden', timeout: 8000 }).then(() => true).catch(() => false);
  const cele = page.getByRole('button', { name: /太棒啦|收下/ }).first();
  await cele.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  if (await cele.isVisible().catch(() => false)) await cele.click();
  await page.waitForTimeout(500);
  await page.getByTestId('tab-dashboard').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(outDir, 'prod-06-dashboard-real-one.png') });
  const dashboardText = await page.textContent('body');
  checks.recordSaved = formClosed && Boolean(dashboardText && dashboardText.includes(TARGET_SHOP));
  if (!checks.recordSaved) throw new Error('保存后看板未出现目标记录：' + TARGET_SHOP);

  // 5. 我的页生成年报图并保存 PNG 后检查字节数
  await page.getByTestId('tab-profile').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(outDir, 'prod-07-profile-top.png') });
  const shareBtn = page.getByText('生成年报分享图').first();
  await shareBtn.scrollIntoViewIfNeeded();
  await shareBtn.click();
  const reportImg = page.locator('img[src^="data:image/png"]').first();
  await reportImg.waitFor({ state: 'visible', timeout: 12000 });
  const src = await reportImg.getAttribute('src');
  if (!src || !src.startsWith('data:image/png;base64,')) throw new Error('年报分享图未生成有效的 PNG data URL');
  const reportPath = path.join(outDir, 'prod-annual-report.png');
  fs.writeFileSync(reportPath, Buffer.from(src.slice(src.indexOf(',') + 1), 'base64'));
  reportPngBytes = fs.statSync(reportPath).size;
  checks.reportPngBytesOk = reportPngBytes > 1000;
  await page.screenshot({ path: path.join(outDir, 'prod-08-annual-report-modal.png') });

  // 6. Service Worker 注册与离线可用验证
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="fab-add"]', { timeout: 20000 });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="fab-add"]', { timeout: 20000 });
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="fab-add"]', { timeout: 20000 });
  const offlineRecordVisible = await page.waitForFunction(
    () => Boolean(document.body.textContent && document.body.textContent.includes('珮姐老火锅')),
    null,
    { timeout: 10000 },
  ).then(() => true).catch(() => false);
  const offlineText = await page.textContent('body');
  checks.offlineRecordExists = offlineRecordVisible && Boolean(offlineText && offlineText.includes(TARGET_SHOP));

  // 离线状态下也能打开记一笔：断言到具体可见的表单元素
  await page.getByTestId('fab-add').click();
  const offlineShop = page.getByTestId('form-shop-input');
  await offlineShop.waitFor({ state: 'visible', timeout: 8000 });
  const offlineSaveBtn = page.getByTestId('form-save-btn');
  const offlineVisible = await offlineShop.isVisible();
  const offlineSaveVisible = await offlineSaveBtn.isVisible().catch(() => false);
  const offlineFreshForm = (await offlineShop.inputValue()) === '';
  checks.offlineFormOpens = offlineVisible && offlineSaveVisible && offlineFreshForm;
  await context.setOffline(false);
} catch (err) {
  fatalError = err;
} finally {
  if (browser) await browser.close().catch(() => {});
}

checks.noPageErrors = pageErrors.length === 0;
const failedChecks = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
const ok = !fatalError && failedChecks.length === 0;
if (fatalError) console.error('verify-production 执行失败:', fatalError && fatalError.stack ? fatalError.stack : String(fatalError));
if (failedChecks.length > 0) console.error('verify-production 断言失败:', failedChecks.join(', '));
console.log(JSON.stringify({
  ok,
  checks,
  failedChecks,
  offlineHasRecord: checks.offlineRecordExists,
  offlineFormOk: checks.offlineFormOpens,
  aiPrefillShop: checks.aiPrefillShop,
  aiPrefillAmount: checks.aiPrefillAmount,
  aiAmountValue,
  savedOk: checks.recordSaved,
  pageErrors,
  reportPngBytes,
  error: fatalError ? String(fatalError && fatalError.message ? fatalError.message : fatalError) : null,
}, null, 2));
process.exitCode = ok ? 0 : 1;
