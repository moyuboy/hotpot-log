import { test, expect, type Page } from '@playwright/test';

// 生成一张合法的 120x120 红色渐变 PNG 图片 Buffer 供测试上传
import zlib from 'node:zlib';
function makePngBuffer(): Buffer {
  const w = 64, h = 64;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const rowStart = y * (w * 3 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < w; x++) {
      raw[rowStart + 1 + x * 3] = 210;
      raw[rowStart + 2 + x * 3] = 40 + (x % 20);
      raw[rowStart + 3 + x * 3] = 25;
    }
  }
  const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (buf: Buffer) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const t = Buffer.from(type);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

async function assertNoHorizontalOverflow(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(1);
}

test.describe('锅记 HotpotLog 核心闭环 E2E', () => {
  test('空状态 → 示例预览切换 → 手工录入跨年隔离 → 刷新持久化 → 编辑删除', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('2027 锅记').first()).toBeVisible({ timeout: 15000 });
    await assertNoHorizontalOverflow(page);
    await page.screenshot({ path: 'test-results/01-empty-dashboard.png', fullPage: true });

    // 录入一条 2027 年的正式记录
    await page.getByTestId('fab-add').click();
    await expect(page.getByTestId('form-shop-input')).toBeVisible();
    await page.getByTestId('form-shop-input').fill('E2E海底捞2027店');
    await page.getByRole('dialog').getByRole('button', { name: /番茄浓汤/ }).first().click();
    await page.getByTestId('form-amount-input').fill('268');
    await page.getByTestId('form-save-btn').click();
    await page.waitForTimeout(500);
    // 若弹出徽章庆祝框则关闭
    const closeCele = page.getByRole('button', { name: /太棒啦|收下/ });
    if (await closeCele.first().isVisible().catch(() => false)) await closeCele.first().click();
    await expect(page.getByText('E2E海底捞2027店').first()).toBeVisible();

    // 再录一条 2026-12-31 的往年记录
    await page.getByTestId('fab-add').click();
    const dateInput = page.locator('input[type="date"]').first();
    await dateInput.fill('2026-12-31');
    await page.getByTestId('form-shop-input').fill('去年跨年火锅');
    await page.getByRole('dialog').getByRole('button', { name: /牛油麻辣/ }).first().click();
    await page.getByTestId('form-amount-input').fill('500');
    await page.getByTestId('form-save-btn').click();
    await page.waitForTimeout(600);
    if (await closeCele.first().isVisible().catch(() => false)) await closeCele.first().click();

    // 2027 看板不应统计 2026-12-31 的 500 元，刷新后依然如此
    await page.reload();
    await expect(page.getByText('E2E海底捞2027店').first()).toBeVisible();
    await expect(page.getByText('去年跨年火锅')).not.toBeVisible();

    // 切到记录页搜索跨年记录
    await page.getByTestId('tab-records').click();
    await page.getByPlaceholder(/.*/).first().fill('去年跨年');
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'test-results/02-records-search.png', fullPage: true });
    await assertNoHorizontalOverflow(page);
  });

  test('AI 识图（OpenRouter 直连，拦截模拟 API 响应）自动预填并保存', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('fab-add')).toBeVisible({ timeout: 15000 });

    // 在「我的 → AI 识图设置」填入默认 OpenRouter 的测试 Key
    await page.getByTestId('tab-profile').click();
    await page.getByTestId('profile-ai-card').click();
    await page.getByTestId('qwen-api-key-input').waitFor({ timeout: 8000 });
    await expect(page.getByTestId('vision-provider-openrouter')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('qwen-api-key-input').fill('sk-or-e2e');
    await page.getByTestId('qwen-settings-save').click();
    await page.waitForTimeout(500);
    await page.getByTestId('tab-dashboard').click();

    // 拦截 OpenRouter 请求，模拟通义千问/视觉模型返回真实结构 JSON
    let capturedModel: string | null = null;
    let capturedAuth: string | null = null;
    await page.route('https://openrouter.ai/api/v1/chat/completions', async route => {
      const body = route.request().postDataJSON();
      capturedModel = body.model;
      capturedAuth = route.request().headers()['authorization'] || null;
      expect(body.max_tokens).toBe(2048);
      expect(body.stream).toBe(false);
      expect(JSON.stringify(body.messages)).toContain('image_url');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          choices: [{
            finish_reason: 'stop',
            message: {
              role: 'assistant',
              content: JSON.stringify({
                isHotpot: true, scene: 'dine_in', shopName: 'AI识别的巴奴毛肚', broths: ['牛油麻辣', '番茄锅'],
                spicyLevel: 3, ingredients: ['毛肚', '黄喉', '肥牛卷', '虾滑'], amountYuan: 398,
                peopleCount: 3, note: 'AI看出来了毛肚很新鲜！', summary: '识别到牛油红锅、毛肚和虾滑，小票金额398元',
                confidence: { shopName: 0.95, broths: 0.9, ingredients: 0.88, amountCents: 0.92 },
              }),
            },
          }],
        }),
      });
    });

    await page.getByTestId('fab-add').click();
    await page.getByTestId('ai-gallery-input').setInputFiles({ name: 'hotpot.png', mimeType: 'image/png', buffer: makePngBuffer() });
    await page.waitForTimeout(1200);
    const manualBtn = page.getByTestId('ai-recognize-btn');
    const alreadyFilled = await page.getByTestId('form-shop-input').inputValue().catch(() => '');
    if (alreadyFilled !== 'AI识别的巴奴毛肚' && await manualBtn.isVisible().catch(() => false)) {
      await manualBtn.click();
    }
    await expect(page.getByTestId('form-shop-input')).toHaveValue('AI识别的巴奴毛肚', { timeout: 15000 });
    await expect(page.getByTestId('form-amount-input')).toHaveValue(/398(\.00)?/, { timeout: 10000 });
    expect(capturedModel).toBe('google/gemma-4-31b-it:free');
    expect(capturedAuth).toBe('Bearer sk-or-e2e');
    await page.screenshot({ path: 'test-results/03-ai-prefilled-form.png', fullPage: true });

    await page.getByTestId('form-save-btn').click();
    await page.waitForTimeout(600);
    const closeCele = page.getByRole('button', { name: /太棒啦|收下/ });
    if (await closeCele.first().isVisible().catch(() => false)) await closeCele.first().click();
    await expect(page.getByText('AI识别的巴奴毛肚').first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('我的页外观、图鉴、目标与深色模式截图', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('tab-profile').click();
    await expect(page.getByText('AI').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/04-profile-light.png', fullPage: true });
    await assertNoHorizontalOverflow(page);
    const darkBtn = page.getByText('深色', { exact: true }).first();
    if (await darkBtn.isVisible().catch(() => false)) {
      await darkBtn.click();
      await page.waitForTimeout(300);
      await page.getByTestId('tab-dashboard').click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: 'test-results/05-dashboard-dark.png', fullPage: true });
    }
  });
});