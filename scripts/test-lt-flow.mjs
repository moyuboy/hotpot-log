import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
await page.goto('https://hotpot-log-2027.loca.lt/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('input', { timeout: 15000 });
const inputType = await page.getAttribute('input', 'type');
const placeholder = await page.getAttribute('input', 'placeholder');
console.log({ inputType, placeholder });
// 输入 localtunnel 要求的 tunnel password（即公网出口 IP）
await page.fill('input', '139.227.153.130');
await page.click('button:has-text("Continue"), input[type="submit"], button[type="submit"]');
await page.waitForSelector('[data-testid="fab-add"]', { timeout: 30000 });
await page.waitForTimeout(1500);
const cookies = await context.cookies();
await page.screenshot({ path: 'screenshots/public-lt-success.png' });
const title = await page.title();

// 新开一个上下文（不带 cookie）测试能否用非标准 User-Agent 或 bypass 参数直接跳过
const page2 = await browser.newPage();
await page2.goto('https://hotpot-log-2027.loca.lt/api/qwen/status');
const apiText = await page2.textContent('body');

// 已登录 context 新开页面测试 API 与主屏
const page3 = await context.newPage();
const apiResp = await page3.goto('https://hotpot-log-2027.loca.lt/api/qwen/status');
const apiBody = await page3.textContent('body');

console.log(JSON.stringify({ title, cookies, anonApiText: apiText.slice(0, 120), authedApiStatus: apiResp.status(), authedApiBody: apiBody }, null, 2));
await browser.close();
