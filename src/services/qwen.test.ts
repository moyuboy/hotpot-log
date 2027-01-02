import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_QWEN_BASE_URL, DEFAULT_QWEN_MODEL, DEFAULT_VISION_BASE_URL, DEFAULT_VISION_MODEL,
  QwenApiError, VISION_CONNECT_TIMEOUT_MS, VISION_MAX_TOKENS, VISION_PROVIDERS, VISION_RETRY_DEFAULT_DELAY_MS,
  buildChatEndpoint, buildVisionHttpError, defaultAiSettings, extractJsonObject, normalizeAiSettings, normalizeRecognition,
  parseVisionCompletionPayload, recognizeHotpot, shouldDisableThinking, testVisionConnection, validateAiSettings,
} from './qwen';
import type { AiSettings } from '../domain/types';

const FENCE = String.fromCharCode(96, 96, 96);
const IMAGE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
const IMAGE2 = 'data:image/png;base64,iVBORw0KGgo=';
const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const QWEN_ENDPOINT = DEFAULT_QWEN_BASE_URL + '/chat/completions';

function settings(patch: Partial<AiSettings> = {}): AiSettings {
  return {
    provider: 'openrouter',
    apiKey: 'sk-or-test',
    model: DEFAULT_VISION_MODEL,
    baseUrl: DEFAULT_VISION_BASE_URL,
    autoRecognize: true,
    ...patch,
  };
}

function qwenSettings(patch: Partial<AiSettings> = {}): AiSettings {
  return settings({ provider: 'qwen', apiKey: 'sk-qwen-test', model: DEFAULT_QWEN_MODEL, baseUrl: DEFAULT_QWEN_BASE_URL, ...patch });
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}
function chatResponse(content: string, status = 200, extraChoice: Record<string, unknown> = {}): Response {
  return jsonResponse({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop', ...extraChoice }] }, status);
}
function badJson(body: unknown, status: number, headers: Record<string, string> = {}) {
  return jsonResponse({ error: { message: body } }, status, headers);
}

async function expectQwenError(promise: Promise<unknown>): Promise<QwenApiError> {
  try { await promise; } catch (err) { expect(err).toBeInstanceOf(QwenApiError); return err as QwenApiError; }
  throw new Error('预期抛出 QwenApiError，但调用成功了');
}

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('视觉服务商预设与配置校验（对齐 coffee-diary）', () => {
  it('默认配置为 OpenRouter 免费视觉模型 google/gemma-4-31b-it:free，且不注入任何环境变量 Key', () => {
    const d = defaultAiSettings();
    expect(d.provider).toBe('openrouter');
    expect(d.model).toBe('google/gemma-4-31b-it:free');
    expect(d.baseUrl).toBe('https://openrouter.ai/api/v1');
    expect(d.apiKey).toBe('');
    expect(d).not.toHaveProperty('useProxy');
  });
  it('包含 OpenRouter / 百炼 qwen3.6-plus / OpenAI / 智谱 / 豆包 / 本地 / 自定义 预设', () => {
    const ids = VISION_PROVIDERS.map(p => p.id);
    expect(ids).toEqual(expect.arrayContaining(['openrouter', 'qwen', 'openai', 'zhipu', 'doubao', 'local', 'custom']));
    expect(VISION_PROVIDERS.find(p => p.id === 'qwen')?.model).toBe('qwen3.6-plus');
    expect(VISION_PROVIDERS.find(p => p.id === 'qwen')?.baseUrl).toBe(DEFAULT_QWEN_BASE_URL);
    expect(VISION_PROVIDERS.find(p => p.id === 'openrouter')?.models.length).toBeGreaterThanOrEqual(4);
  });
  it('buildChatEndpoint 支持基地址与完整 endpoint，自动补全 /chat/completions', () => {
    expect(buildChatEndpoint('https://openrouter.ai/api/v1/')).toBe(OPENROUTER_ENDPOINT);
    expect(buildChatEndpoint('https://openrouter.ai/api/v1/chat/completions')).toBe(OPENROUTER_ENDPOINT);
    expect(buildChatEndpoint('https://openrouter.ai/api/v1/chat/completions/')).toBe(OPENROUTER_ENDPOINT);
    expect(buildChatEndpoint('')).toBe('');
  });
  it('validateAiSettings：缺少 Key、非 https（非本机）、缺模型、旧 qwen-vl-plus 下线、sk-sp 套餐 Key 均给出明确中文错误', () => {
    expect(validateAiSettings(settings({ apiKey: '' }))).toContain('API Key');
    expect(validateAiSettings(settings({ baseUrl: 'http://example.com/v1' }))).toContain('https://');
    expect(validateAiSettings(settings({ provider: 'local', apiKey: '', model: 'llava', baseUrl: 'http://localhost:11434/v1' }))).toBe('');
    expect(validateAiSettings(settings({ model: '' }))).toContain('模型');
    expect(validateAiSettings(qwenSettings({ model: 'qwen-vl-plus' }))).toContain('已下线');
    expect(validateAiSettings(qwenSettings({ model: 'qwen-vl-plus' }))).toContain('qwen3.6-plus');
    expect(validateAiSettings(qwenSettings({ apiKey: 'sk-sp-abc' }))).toContain('套餐 Key');
  });
  it('normalizeAiSettings：旧配置自动迁移（未填 provider 的百炼配置识别为 qwen，qwen-vl-plus 升级 qwen3.6-plus）', () => {
    // 旧存档里的 useProxy 字段被忽略且不会回写到返回对象
    const legacy = normalizeAiSettings({ apiKey: 'sk-old', model: 'qwen-vl-plus', baseUrl: DEFAULT_QWEN_BASE_URL, useProxy: true, autoRecognize: true });
    expect(legacy.provider).toBe('qwen');
    expect(legacy.model).toBe('qwen3.6-plus');
    expect(legacy).toEqual({ provider: 'qwen', apiKey: 'sk-old', model: 'qwen3.6-plus', baseUrl: DEFAULT_QWEN_BASE_URL, autoRecognize: true });
    expect(legacy).not.toHaveProperty('useProxy');
    expect(legacy.apiKey).toBe('sk-old');
    const fresh = normalizeAiSettings(undefined);
    expect(fresh.provider).toBe('openrouter');
    expect(fresh.model).toBe(DEFAULT_VISION_MODEL);
    const oldNoKey = normalizeAiSettings({ apiKey: '', model: 'qwen-vl-plus', baseUrl: DEFAULT_QWEN_BASE_URL, useProxy: true, autoRecognize: true });
    expect(oldNoKey.provider).toBe('openrouter');
    expect(oldNoKey.model).toBe(DEFAULT_VISION_MODEL);
    expect(oldNoKey.baseUrl).toBe(DEFAULT_VISION_BASE_URL);
    expect(oldNoKey).not.toHaveProperty('useProxy');
    const openrouter = normalizeAiSettings({ provider: 'openrouter', model: '', baseUrl: 'https://openrouter.ai/api/v1' } as any);
    expect(openrouter.model).toBe(DEFAULT_VISION_MODEL);
  });
});

describe('extractJsonObject 与 normalizeRecognition', () => {
  it('解析纯 JSON、代码块、前后带文字含嵌套/字符串内花括号的对象，非法抛错', () => {
    expect(extractJsonObject('{"isHotpot":true,"broths":["beef_oil"]}')).toEqual({ isHotpot: true, broths: ['beef_oil'] });
    expect(extractJsonObject(FENCE + 'json\n{"ok":true}\n' + FENCE)).toEqual({ ok: true });
    expect(extractJsonObject('识别结果如下：{"shopName":"海底捞{店}","nested":{"a":1}} 供参考')).toEqual({ shopName: '海底捞{店}', nested: { a: 1 } });
    expect(() => extractJsonObject('')).toThrow(QwenApiError);
    expect(() => extractJsonObject('不是 JSON')).toThrow(QwenApiError);
    expect(() => extractJsonObject('["数组不是对象"]')).toThrow(QwenApiError);
  });
  it('字段归一化：中文锅底/食材映射 key、金额元转分、越界辣度/人数/日期丢弃、HTML 字符清理', () => {
    const r = normalizeRecognition({
      isHotpot: true, scene: 'dine_in', shopName: '<海底捞>', broths: ['牛油锅底', '番茄锅', '牛油锅底'], spicyLevel: 3,
      ingredients: ['肥牛卷', '毛肚', '外婆菜'], amountYuan: 268.5, peopleCount: 4, date: '2027-01-01', mealTime: '19:30',
      note: '巴适', summary: '看到鸳鸯锅和肥牛', confidence: { shopName: 1.4, amountCents: -0.2, broths: 0.8 },
    });
    expect(r.broths).toEqual(['beef_oil', 'tomato']);
    expect(r.ingredients).toEqual(['fat_beef', 'tripe', '外婆菜']);
    expect(r.shopName).toBe('海底捞');
    expect(r.amountCents).toBe(26850);
    expect(r.peopleCount).toBe(4);
    expect(r.date).toBe('2027-01-01');
    expect(r.confidence.shopName).toBe(1);
    expect(r.confidence.amountCents).toBe(0);
    const bad = normalizeRecognition({ isHotpot: false, broths: [], ingredients: [], spicyLevel: 9, peopleCount: 99, date: '2027-02-30', amountCents: 12 });
    expect(bad.isHotpot).toBe(false);
    expect(bad.spicyLevel).toBeUndefined();
    expect(bad.peopleCount).toBeUndefined();
    expect(bad.date).toBeUndefined();
    expect(bad.amountCents).toBeUndefined();
  });
});

describe('recognizeHotpot：模型调用与响应解析', () => {
  it('OpenRouter 默认路径：请求地址、Bearer 鉴权、Idempotency-Key、max_tokens=2048、无 temperature/response_format、无代理', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => chatResponse(JSON.stringify({ isHotpot: true, shopName: '海底捞', broths: ['beef_oil'], ingredients: ['tripe'], amountCents: 26800, summary: 'ok' })));
    const res = await recognizeHotpot({ imageDataUrls: [IMAGE, IMAGE2], settings: settings(), fetchImpl: fetchMock as unknown as typeof fetch, noteHint: '这是小票' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(OPENROUTER_ENDPOINT);
    expect(init?.method).toBe('POST');
    expect(init?.redirect).toBe('error');
    expect(init?.credentials).toBe('omit');
    const headers = (init?.headers || {}) as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer sk-or-test');
    expect(headers['Content-Type']).toBe('application/json');
    expect(headers['Idempotency-Key']).toBeTruthy();
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe(DEFAULT_VISION_MODEL);
    expect(body.stream).toBe(false);
    expect(body.max_tokens).toBe(VISION_MAX_TOKENS);
    expect(body.max_tokens).toBe(2048);
    expect(body.temperature).toBeUndefined();
    expect(body.response_format).toBeUndefined();
    expect(body.enable_thinking).toBeUndefined();
    const content = body.messages[1].content;
    expect(Array.isArray(content)).toBe(true);
    expect(content[0].type).toBe('text');
    expect(content[0].text).toContain('这是小票');
    expect(content.filter((p: any) => p.type === 'image_url')).toHaveLength(2);
    expect(res.shopName).toBe('海底捞');
    expect(res.amountCents).toBe(26800);
  });
  it('百炼 qwen3.6-plus：请求 DashScope 默认地址并带 enable_thinking=false；旧式 qwen-vl-* 模型不带该参数', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => chatResponse(JSON.stringify({ isHotpot: true, shopName: '百炼店', broths: ['tomato'], ingredients: ['fat_beef'], summary: 'ok' })));
    await recognizeHotpot({ imageDataUrls: [IMAGE], settings: qwenSettings(), fetchImpl: fetchMock as unknown as typeof fetch });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(QWEN_ENDPOINT);
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe('qwen3.6-plus');
    expect(body.enable_thinking).toBe(false);
    expect(body.max_tokens).toBe(2048);
    await recognizeHotpot({ imageDataUrls: [IMAGE], settings: qwenSettings({ model: 'qwen-vl-max' }), fetchImpl: fetchMock as unknown as typeof fetch });
    const body2 = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(body2.enable_thinking).toBeUndefined();
  });
  it('非默认百炼地址（自定义路径）下 qwen3.6-plus 与 qwen3-vl-* 同样带 enable_thinking=false；旧式 qwen-vl-* 不传', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => chatResponse(JSON.stringify({ isHotpot: true, shopName: '专属百炼店', summary: 'ok' })));
    const customQwen = 'https://dashscope.aliyuncs.com/api/v1';
    await recognizeHotpot({ imageDataUrls: [IMAGE], settings: qwenSettings({ baseUrl: customQwen, model: 'qwen3.6-plus' }), fetchImpl: fetchMock as unknown as typeof fetch });
    expect(fetchMock.mock.calls[0][0]).toBe(customQwen + '/chat/completions');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).enable_thinking).toBe(false);
    await recognizeHotpot({ imageDataUrls: [IMAGE], settings: qwenSettings({ baseUrl: customQwen, model: 'qwen3-vl-plus' }), fetchImpl: fetchMock as unknown as typeof fetch });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body)).enable_thinking).toBe(false);
    await recognizeHotpot({ imageDataUrls: [IMAGE], settings: qwenSettings({ baseUrl: customQwen, model: 'qwen-vl-max' }), fetchImpl: fetchMock as unknown as typeof fetch });
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body)).enable_thinking).toBeUndefined();
  });
  it('配置校验失败时不发请求：未填 Key、旧模型 qwen-vl-plus 下线提示、无图片', async () => {
    const noImg = await expectQwenError(recognizeHotpot({ imageDataUrls: [], settings: settings() }));
    expect(noImg.code).toBe('no_image');
    const noKeyFetch = vi.fn();
    const noKey = await expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings({ apiKey: '' }), fetchImpl: noKeyFetch as any }));
    expect(noKey.code).toBe('missing_api_key');
    expect(noKey.message).toContain('API Key');
    const oldModel = await expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: qwenSettings({ model: 'qwen-vl-plus' }), fetchImpl: noKeyFetch as any }));
    expect(oldModel.code).toBe('model_deprecated');
    expect(oldModel.message).toContain('qwen3.6-plus');
    expect(noKeyFetch).not.toHaveBeenCalled();
  });
  it('支持 Markdown 代码块、字符串内容与数组分片内容；最多发送 4 张图片', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => chatResponse(FENCE + 'json\n' + JSON.stringify({ isHotpot: true, shopName: '围炉', broths: ['mushroom'], summary: 'ok' }) + '\n' + FENCE));
    const r1 = await recognizeHotpot({ imageDataUrls: [IMAGE, IMAGE, IMAGE, IMAGE, IMAGE], settings: settings(), fetchImpl: fetchMock as any });
    expect(r1.shopName).toBe('围炉');
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.messages[1].content.filter((p: any) => p.type === 'image_url')).toHaveLength(4);
    const fetchMock2 = vi.fn(async () => jsonResponse({ choices: [{ message: { content: [{ type: 'text', text: '{"isHotpot":true,"shopName":"分片店","summary":"分片"}' }] } }] }));
    const r2 = await recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), fetchImpl: fetchMock2 as any });
    expect(r2.shopName).toBe('分片店');
  });
  it('429/503 自动重试一次（共用 Idempotency-Key）并成功；连续 429 抛出 rate_limit', async () => {
    let calls = 0;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => { calls++; return calls === 1 ? badJson('rate limited', 429) : chatResponse(JSON.stringify({ isHotpot: true, shopName: '重试成功店', summary: 'ok' })); });
    const res = await recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), fetchImpl: fetchMock as any, retryDelayMs: 0 });
    expect(res.shopName).toBe('重试成功店');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[0][1]?.headers as any)['Idempotency-Key']).toBe((fetchMock.mock.calls[1][1]?.headers as any)['Idempotency-Key']);
    const always429 = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => badJson('Throttling', 429));
    const err = await expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), fetchImpl: always429 as any, retryDelayMs: 0 }));
    expect(err.code).toBe('rate_limit');
    expect(always429).toHaveBeenCalledTimes(2);
    expect(err.message).toContain('已自动重试一次');
  });
  it('500 不重试（避免重复计费）；502 重试一次', async () => {
    const f500 = vi.fn(async () => badJson('internal', 500));
    const e500 = await expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), fetchImpl: f500 as any, retryDelayMs: 0 }));
    expect(e500.code).toBe('upstream_error');
    expect(f500).toHaveBeenCalledTimes(1);
    const f502 = vi.fn(async () => badJson('bad gateway', 502));
    await expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), fetchImpl: f502 as any, retryDelayMs: 0 }));
    expect(f502).toHaveBeenCalledTimes(2);
  });
  it('HTTP 错误友好提示：401/403 API Key、402 额度、404 百炼模型/开通、400 模型下线或不支持图片', async () => {
    const make = (status: number, msg: string, isQwen = false) => expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: isQwen ? qwenSettings() : settings(), fetchImpl: vi.fn(async () => badJson(msg, status)) as any, maxRetries: 0, retryDelayMs: 0 }));
    const e401 = await make(401, 'Invalid API-key');
    expect(e401.code).toBe('unauthorized');
    expect(e401.message).toContain('API Key 无效');
    const e403 = await make(403, 'Forbidden');
    expect(e403.code).toBe('unauthorized');
    const e402 = await make(402, 'Insufficient credits');
    expect(e402.code).toBe('quota_exceeded');
    expect(e402.message).toContain('额度');
    const e404 = await make(404, 'model not found', true);
    expect(e404.message).toContain('百炼模型名称');
    const e400 = await make(400, 'The model qwen-vl-plus does not exist');
    expect(e400.message).toContain('已下线');
    const e400img = await make(400, 'This model does not support image input');
    expect(e400img.message).toContain('不支持图片');
    expect(buildVisionHttpError(413, '', false)).toContain('过大');
  });
  it('finish_reason/refusal 处理：length 截断、content_filter、refusal、reasoning-only、空输出、choices 缺失', async () => {
    const run = (payload: any) => expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), fetchImpl: vi.fn(async () => jsonResponse(payload)) as any }));
    const length = await run({ choices: [{ message: { content: '{"a":' }, finish_reason: 'length' }] });
    expect(length.code).toBe('truncated');
    expect(length.message).toContain('长度上限');
    const filter = await run({ choices: [{ message: { content: '' }, finish_reason: 'content_filter' }] });
    expect(filter.code).toBe('content_filter');
    const refusal = await run({ choices: [{ message: { content: '', refusal: '无法识别隐私内容' }, finish_reason: 'stop' }] });
    expect(refusal.code).toBe('refusal');
    expect(refusal.message).toContain('拒绝');
    const reasoning = await run({ choices: [{ message: { content: '', reasoning_content: '先想一想' }, finish_reason: 'stop' }] });
    expect(reasoning.code).toBe('reasoning_only');
    expect(reasoning.message).toContain('推理过程');
    const empty = await run({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] });
    expect(empty.code).toBe('empty_response');
    const noChoices = await run({ id: 'x' });
    expect(noChoices.code).toBe('bad_response');
    const fencedApiError = await expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), fetchImpl: vi.fn(async () => jsonResponse({ error: { message: '模型服务错误' } })) as any }));
    expect(fencedApiError.code).toBe('api_error');
    expect(parseVisionCompletionPayload({ choices: [{ message: { content: '{"ok":true}' } }] })).toBe('{"ok":true}');
  });
  it('网络失败、外部取消、超时分别返回 network_error / cancelled / timeout', async () => {
    const net = await expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), fetchImpl: vi.fn(async () => { throw new TypeError('Failed to fetch'); }) as any }));
    expect(net.code).toBe('network_error');
    expect(net.message).toContain('Failed to fetch');
    const external = new AbortController();
    const pAbort = recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), signal: external.signal, fetchImpl: vi.fn((_u: any, init: any) => new Promise<Response>((_res, rej) => { init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))); })) as any });
    external.abort();
    const cancelled = await expectQwenError(pAbort);
    expect(cancelled.code).toBe('cancelled');
    vi.useFakeTimers();
    const pTimeoutCheck = expectQwenError(recognizeHotpot({ imageDataUrls: [IMAGE], settings: settings(), timeoutMs: 5000, fetchImpl: vi.fn((_u: any, init: any) => new Promise<Response>((_res, rej) => { init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))); })) as any }));
    await vi.advanceTimersByTimeAsync(5100);
    const timeout = await pTimeoutCheck;
    expect(timeout.code).toBe('timeout');
    expect(timeout.message).toContain('超时');
  });
});

describe('shouldDisableThinking：仅百炼官方主机上的非旧式 qwen-vl-* 模型关闭思考', () => {
  it('默认百炼地址与自定义百炼路径下的思考模型返回 true；旧式 qwen-vl-* 与其他服务商返回 false', () => {
    expect(shouldDisableThinking(DEFAULT_QWEN_BASE_URL, DEFAULT_QWEN_MODEL)).toBe(true);
    expect(shouldDisableThinking('https://dashscope.aliyuncs.com/api/v1', 'qwen3.6-plus')).toBe(true);
    expect(shouldDisableThinking('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', 'qwen3-vl-plus')).toBe(true);
    expect(shouldDisableThinking('https://DASHSCOPE.aliyuncs.com/compatible-mode/v1', 'qwen3.6-plus')).toBe(true);
    expect(shouldDisableThinking(DEFAULT_QWEN_BASE_URL, 'qwen-vl-plus')).toBe(false);
    expect(shouldDisableThinking(DEFAULT_QWEN_BASE_URL, 'qwen-vl-max')).toBe(false);
    expect(shouldDisableThinking(DEFAULT_VISION_BASE_URL, 'qwen3.6-plus')).toBe(false);
    expect(shouldDisableThinking('https://dashscope.aliyuncs.com.evil.example/v1', 'qwen3.6-plus')).toBe(false);
    expect(shouldDisableThinking('', 'qwen3.6-plus')).toBe(false);
    expect(shouldDisableThinking('不是地址', 'qwen3.6-plus')).toBe(false);
  });
});

describe('testVisionConnection：连接测试复用识图请求链路', () => {
  it('成功时 ok:true 并返回模型名提示；使用所选服务商 endpoint、Bearer、Idempotency-Key、非流式 max_tokens=64；百炼 qwen3.6-plus 带 enable_thinking=false', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse({ choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }] }));
    const r1 = await testVisionConnection(settings(), { fetchImpl: fetchMock as unknown as typeof fetch });
    expect(r1).toEqual({ ok: true, message: DEFAULT_VISION_MODEL + ' 连接正常，可以开始识图了' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url1, init1] = fetchMock.mock.calls[0];
    expect(url1).toBe(OPENROUTER_ENDPOINT);
    expect(init1?.method).toBe('POST');
    expect(init1?.redirect).toBe('error');
    expect(init1?.credentials).toBe('omit');
    const h1 = (init1?.headers || {}) as Record<string, string>;
    expect(h1['Authorization']).toBe('Bearer sk-or-test');
    expect(h1['Content-Type']).toBe('application/json');
    expect(h1['Idempotency-Key']).toBeTruthy();
    const b1 = JSON.parse(String(init1?.body));
    expect(b1.model).toBe(DEFAULT_VISION_MODEL);
    expect(b1.stream).toBe(false);
    expect(b1.max_tokens).toBe(64);
    expect(b1.enable_thinking).toBeUndefined();
    expect(b1.messages[1].content).toContain('{"ok":true}');

    const r2 = await testVisionConnection(qwenSettings(), { fetchImpl: fetchMock as unknown as typeof fetch });
    expect(r2.ok).toBe(true);
    expect(fetchMock.mock.calls[1][0]).toBe(QWEN_ENDPOINT);
    const b2 = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(b2.model).toBe(DEFAULT_QWEN_MODEL);
    expect(b2.max_tokens).toBe(64);
    expect(b2.enable_thinking).toBe(false);

    // 非默认百炼地址上的 qwen3.6-plus 同样关闭思考
    const r3 = await testVisionConnection(qwenSettings({ baseUrl: 'https://dashscope.aliyuncs.com/api/v1' }), { fetchImpl: fetchMock as unknown as typeof fetch });
    expect(r3.ok).toBe(true);
    expect(fetchMock.mock.calls[2][0]).toBe('https://dashscope.aliyuncs.com/api/v1/chat/completions');
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body)).enable_thinking).toBe(false);
  });
  it('401 鉴权失败返回 ok:false 与中文提示，默认不重试', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => badJson('Invalid API-key', 401));
    const r401 = await testVisionConnection(settings(), { fetchImpl: fetchMock as unknown as typeof fetch });
    expect(r401.ok).toBe(false);
    expect(r401.message).toContain('API Key 无效');
    expect(r401.message).toContain('Invalid API-key');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('配置错误时不发请求，直接返回 ok:false 与中文提示：缺 Key、旧模型已下线、套餐 Key 用错地址', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse({}));
    const r1 = await testVisionConnection(settings({ apiKey: '' }), { fetchImpl: fetchMock as unknown as typeof fetch });
    expect(r1.ok).toBe(false);
    expect(r1.message).toContain('API Key');
    const r2 = await testVisionConnection(qwenSettings({ model: 'qwen-vl-plus' }), { fetchImpl: fetchMock as unknown as typeof fetch });
    expect(r2.ok).toBe(false);
    expect(r2.message).toContain('已下线');
    const r3 = await testVisionConnection(qwenSettings({ apiKey: 'sk-sp-plan' }), { fetchImpl: fetchMock as unknown as typeof fetch });
    expect(r3.ok).toBe(false);
    expect(r3.message).toContain('套餐 Key');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('网络失败、超时返回友好中文提示而不抛异常；默认超时 20 秒', async () => {
    expect(VISION_CONNECT_TIMEOUT_MS).toBe(20000);
    const rNet = await testVisionConnection(settings(), { fetchImpl: vi.fn(async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch });
    expect(rNet.ok).toBe(false);
    expect(rNet.message).toContain('请求没有发出去或响应中断');
    expect(rNet.message).toContain('CORS');
    vi.useFakeTimers();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }));
    const pending = testVisionConnection(settings(), { fetchImpl: fetchMock as unknown as typeof fetch });
    await vi.advanceTimersByTimeAsync(VISION_CONNECT_TIMEOUT_MS - 100);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(120);
    const rTimeout = await pending;
    expect(rTimeout.ok).toBe(false);
    expect(rTimeout.message).toContain('连接测试超时');
    expect(rTimeout.message).toContain('20 秒');
  });
  it('200 但响应不是合法 JSON 或没有 content 时返回 ok:false 与格式/空响应提示', async () => {
    const rHtml = await testVisionConnection(settings(), { fetchImpl: vi.fn(async () => new Response('<!doctype html><html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } })) as unknown as typeof fetch });
    expect(rHtml.ok).toBe(false);
    expect(rHtml.message).toContain('不是有效 JSON');
    const rEmpty = await testVisionConnection(settings(), { fetchImpl: vi.fn(async () => jsonResponse({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] })) as unknown as typeof fetch });
    expect(rEmpty.ok).toBe(false);
    expect(rEmpty.message).toContain('没有返回');
  });
  it('maxRetries 可选：503 时按配置重试一次后成功，仍共用同一个 Idempotency-Key', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => { calls++; return calls === 1 ? badJson('Service Unavailable', 503) : jsonResponse({ choices: [{ message: { content: '{"ok":true}' } }] }); });
    const pending = testVisionConnection(settings(), { fetchImpl: fetchMock as unknown as typeof fetch, maxRetries: 1 });
    await vi.advanceTimersByTimeAsync(VISION_RETRY_DEFAULT_DELAY_MS + 10);
    const res = await pending;
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[0][1]?.headers as any)['Idempotency-Key']).toBe((fetchMock.mock.calls[1][1]?.headers as any)['Idempotency-Key']);
  });
});
