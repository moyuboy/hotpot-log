import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_QWEN_BASE_URL,
  QwenApiError,
  extractJsonObject,
  normalizeRecognition,
  recognizeHotpot,
} from './qwen';
import { QWEN_CONNECT_TIMEOUT_MS, resolveQwenChatEndpoint, testQwenConnection } from '../data/qwenConnect';
import type { AiSettings } from '../domain/types';

const FENCE = String.fromCharCode(96, 96, 96);
const IMAGE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

function baseSettings(patch: Partial<AiSettings> = {}): AiSettings {
  return {
    apiKey: 'sk-test-key',
    model: 'qwen-vl-plus',
    baseUrl: DEFAULT_QWEN_BASE_URL,
    useProxy: false,
    autoRecognize: true,
    ...patch,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function chatResponse(content: string, status = 200): Response {
  return jsonResponse({ choices: [{ message: { role: 'assistant', content } }] }, status);
}

function makeFetchMock(response: Response) {
  return vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => response);
}

async function expectQwenError(promise: Promise<unknown>): Promise<QwenApiError> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(QwenApiError);
    return err as QwenApiError;
  }
  throw new Error('预期抛出 QwenApiError，但调用成功了');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('extractJsonObject', () => {
  it('1) 解析纯 JSON 对象', () => {
    expect(extractJsonObject('{"isHotpot":true,"broths":["beef_oil"],"amountCents":26850}')).toEqual({
      isHotpot: true,
      broths: ['beef_oil'],
      amountCents: 26850,
    });
  });

  it('2) 解析 json 代码块包裹的 JSON', () => {
    const text = FENCE + 'json\n' + '{"ok":true,"summary":"锅底很香"}' + '\n' + FENCE;
    expect(extractJsonObject(text)).toEqual({ ok: true, summary: '锅底很香' });
  });

  it('3) 前后带解释文字且含嵌套花括号、字符串内花括号也能提取', () => {
    const text = '识别结果如下：{"shopName":"海底捞{万象城店}","nested":{"a":1,"tags":["红锅","毛肚"]},"isHotpot":true} 希望对你有帮助！';
    expect(extractJsonObject(text)).toEqual({
      shopName: '海底捞{万象城店}',
      nested: { a: 1, tags: ['红锅', '毛肚'] },
      isHotpot: true,
    });
  });

  it('4) 非法字符串抛 QwenApiError（invalid_json）', () => {
    let caught: unknown;
    try {
      extractJsonObject('完全不是 JSON，只是普通聊天文字');
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(QwenApiError);
    expect((caught as QwenApiError).code).toBe('invalid_json');
    expect(() => extractJsonObject('["数组不是对象"]')).toThrow(QwenApiError);
  });

  it('5) 空字符串抛 QwenApiError（empty_response），纯空白抛 invalid_json', () => {
    let caught: unknown;
    try {
      extractJsonObject('');
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(QwenApiError);
    expect((caught as QwenApiError).code).toBe('empty_response');
    let blank: unknown;
    try {
      extractJsonObject('   ');
    } catch (err) {
      blank = err;
    }
    expect(blank).toBeInstanceOf(QwenApiError);
    expect((blank as QwenApiError).code).toBe('invalid_json');
  });
});

describe('normalizeRecognition', () => {
  it('6) 中文锅底名「牛油锅底」「番茄锅」映射为字典 key，并去重、最多 4 个', () => {
    expect(normalizeRecognition({ broths: ['牛油锅底', '番茄锅'] }).broths).toEqual(['beef_oil', 'tomato']);
    expect(normalizeRecognition({
      broths: ['牛油锅底', '牛油麻辣', '红锅', '番茄锅', '菌汤', '骨汤', '寿喜烧'],
    }).broths).toEqual(['beef_oil', 'tomato', 'mushroom', 'bone']);
  });

  it('7) 辣度越界（9 / -1）被忽略，合法辣度取整', () => {
    expect(normalizeRecognition({ spicyLevel: 9 }).spicyLevel).toBeUndefined();
    expect(normalizeRecognition({ spicyLevel: -1 }).spicyLevel).toBeUndefined();
    expect(normalizeRecognition({ spicyLevel: 'abc' }).spicyLevel).toBeUndefined();
    expect(normalizeRecognition({ spicyLevel: '3' }).spicyLevel).toBe(3);
    expect(normalizeRecognition({ spicyLevel: 2.6 }).spicyLevel).toBe(3);
    expect(normalizeRecognition({ spicyLevel: 4 }).spicyLevel).toBe(4);
  });

  it('8) amountYuan 转 amountCents；小数形式的 amountCents 自动纠正为分', () => {
    expect(normalizeRecognition({ amountYuan: 268.5 }).amountCents).toBe(26850);
    expect(normalizeRecognition({ amountYuan: 128 }).amountCents).toBe(12800);
    expect(normalizeRecognition({ amountCents: 26850 }).amountCents).toBe(26850);
    expect(normalizeRecognition({ amountCents: 199.5 }).amountCents).toBe(19950);
    expect(normalizeRecognition({ amountCents: 199.25 }).amountCents).toBe(19925);
  });

  it('9) 小于 1 元的异常金额被忽略，1 元及以上保留', () => {
    expect(normalizeRecognition({ amountYuan: 0.01 }).amountCents).toBeUndefined();
    expect(normalizeRecognition({ amountYuan: 0.99 }).amountCents).toBeUndefined();
    expect(normalizeRecognition({ amountCents: 99 }).amountCents).toBeUndefined();
    expect(normalizeRecognition({ amountCents: 100 }).amountCents).toBe(100);
    expect(normalizeRecognition({ amountYuan: 0 }).amountCents).toBeUndefined();
    expect(normalizeRecognition({ amountYuan: -5 }).amountCents).toBeUndefined();
  });

  it('10) peopleCount 超界丢弃，合法值四舍五入并限制在 1..50', () => {
    expect(normalizeRecognition({ peopleCount: 99 }).peopleCount).toBeUndefined();
    expect(normalizeRecognition({ peopleCount: 0 }).peopleCount).toBeUndefined();
    expect(normalizeRecognition({ peopleCount: -3 }).peopleCount).toBeUndefined();
    expect(normalizeRecognition({ peopleCount: null }).peopleCount).toBeUndefined();
    expect(normalizeRecognition({ peopleCount: 2.6 }).peopleCount).toBe(3);
    expect(normalizeRecognition({ peopleCount: 49.6 }).peopleCount).toBe(50);
    expect(normalizeRecognition({ peopleCount: 1 }).peopleCount).toBe(1);
    expect(normalizeRecognition({ peopleCount: 50 }).peopleCount).toBe(50);
    expect(normalizeRecognition({ peopleCount: '4' }).peopleCount).toBe(4);
  });

  it('11) 非法日期 / 年份越界被丢弃，合法日期与时间保留', () => {
    const bad = normalizeRecognition({ date: '2027-02-30', mealTime: '25:00' });
    expect(bad.date).toBeUndefined();
    expect(bad.mealTime).toBeUndefined();
    expect(normalizeRecognition({ date: '2027-13-01' }).date).toBeUndefined();
    expect(normalizeRecognition({ date: '2010-01-01' }).date).toBeUndefined();
    expect(normalizeRecognition({ date: '2036-01-01' }).date).toBeUndefined();
    expect(normalizeRecognition({ date: 'not-a-date' }).date).toBeUndefined();
    expect(normalizeRecognition({ mealTime: '9:30' }).mealTime).toBeUndefined();
    expect(normalizeRecognition({ mealTime: '23:15' }).mealTime).toBe('23:15');
    expect(normalizeRecognition({ date: '2027-01-05' }).date).toBe('2027-01-05');
  });

  it('12) 清理危险字符、裁剪超长文本、空摘要回退并夹紧置信度', () => {
    const clean = normalizeRecognition({
      shopName: '  <海底捞>  ',
      note: '  这一口<真>香  ',
      summary: '   ',
      confidence: { amountCents: 1.8, shopName: -0.4, broths: '0.75', ingredients: 'oops' },
    });
    expect(clean.shopName).toBe('海底捞');
    expect(clean.note).toBe('这一口真香');
    expect(clean.summary).toBe('识别完成，请核对下方预填内容');
    expect(clean.confidence.amountCents).toBe(1);
    expect(clean.confidence.shopName).toBe(0);
    expect(clean.confidence.broths).toBe(0.75);
    expect(clean.confidence.ingredients).toBeUndefined();
    expect(normalizeRecognition({ shopName: '店'.repeat(60) }).shopName).toHaveLength(40);
    expect(normalizeRecognition({ summary: '好'.repeat(200) }).summary).toHaveLength(120);
    expect(normalizeRecognition({ note: '香'.repeat(100) }).note).toHaveLength(60);
    expect(normalizeRecognition({}).isHotpot).toBe(true);
    expect(normalizeRecognition({ isHotpot: false }).isHotpot).toBe(false);
    expect(normalizeRecognition({}).summary).toBe('识别完成，请核对下方预填内容');
  });

  it('13) 食材名称统一转字典 key，自定义短名保留，最多 24 个', () => {
    const r = normalizeRecognition({ ingredients: ['肥牛卷', '毛肚', 'fat_beef', '火山石烤肠', 123, '虾滑'] });
    expect(r.ingredients).toEqual(['fat_beef', 'tripe', '火山石烤肠', 'shrimp_paste']);
    const many = normalizeRecognition({ ingredients: Array.from({ length: 30 }, (_, i) => '配料' + i) });
    expect(many.ingredients).toHaveLength(24);
    expect(many.ingredients[0]).toBe('配料0');
    expect(many.ingredients[23]).toBe('配料23');
  });
});

describe('recognizeHotpot', () => {
  it('14) 没有有效图片时抛出 no_image，且不发起网络请求', async () => {
    const fetchMock = makeFetchMock(chatResponse('{}'));
    const err = await expectQwenError(recognizeHotpot({
      imageDataUrls: [],
      settings: baseSettings({ useProxy: true }),
      fetchImpl: fetchMock,
    }));
    expect(err.code).toBe('no_image');
    expect(err.message).toContain('上传');
    const err2 = await expectQwenError(recognizeHotpot({
      imageDataUrls: ['https://example.com/a.jpg', 'not-a-data-url'],
      settings: baseSettings({ useProxy: true }),
      fetchImpl: fetchMock,
    }));
    expect(err2.code).toBe('no_image');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('15) 浏览器直连模式缺少 API Key 时抛 missing_api_key，且不发起请求', async () => {
    const fetchMock = makeFetchMock(chatResponse('{}'));
    const err = await expectQwenError(recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ apiKey: '   ', useProxy: false }),
      fetchImpl: fetchMock,
    }));
    expect(err.code).toBe('missing_api_key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('16) useProxy=true 时请求 /api/qwen/chat/completions，并带 x-qwen-api-key 与 x-qwen-base-url', async () => {
    const fetchMock = makeFetchMock(chatResponse(JSON.stringify({ isHotpot: true, summary: '看到牛油红锅', broths: ['牛油锅底'] })));
    const result = await recognizeHotpot({
      imageDataUrls: [IMAGE, IMAGE + '2'],
      settings: baseSettings({ useProxy: true, apiKey: '  sk-proxy-key  ', baseUrl: 'https://example.com/v1', model: 'qwen-vl-max' }),
      fetchImpl: fetchMock,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/qwen/chat/completions');
    expect(init?.method).toBe('POST');
    const headers = (init?.headers || {}) as Record<string, string>;
    expect(headers['x-qwen-api-key']).toBe('sk-proxy-key');
    expect(headers['x-qwen-base-url']).toBe('https://example.com/v1');
    expect(headers['Authorization']).toBeUndefined();
    expect(headers['Content-Type']).toBe('application/json');
    const body = JSON.parse(String(init?.body)) as { model: string; messages: { role: string; content: unknown }[] };
    expect(body.model).toBe('qwen-vl-max');
    expect(body.messages).toHaveLength(2);
    const parts = body.messages[1].content as { type: string; image_url?: { url: string } }[];
    expect(parts.filter(p => p.type === 'image_url')).toHaveLength(2);
    expect(parts.filter(p => p.type === 'text')).toHaveLength(1);
    expect(result.summary).toBe('看到牛油红锅');
    expect(result.broths).toEqual(['beef_oil']);
  });

  it('17) 同源代理未填 Key 且使用默认地址时，不发送自定义 Key / baseUrl 头（由服务端环境变量兜底）', async () => {
    const fetchMock = makeFetchMock(chatResponse(JSON.stringify({ summary: '代理成功' })));
    const res = await recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true, apiKey: '', baseUrl: DEFAULT_QWEN_BASE_URL }),
      fetchImpl: fetchMock,
    });
    expect(res.summary).toBe('代理成功');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/qwen/chat/completions');
    const headers = (init?.headers || {}) as Record<string, string>;
    expect(headers['x-qwen-api-key']).toBeUndefined();
    expect(headers['x-qwen-base-url']).toBeUndefined();
    expect(headers['Authorization']).toBeUndefined();
  });

  it('18) 直连模式使用 Bearer 鉴权、拼接 /chat/completions，并把识别结果正确归一化', async () => {
    const raw = {
      isHotpot: true,
      scene: 'dine_in',
      shopName: '海底捞',
      broths: ['牛油锅底', '番茄锅'],
      spicyLevel: 3,
      ingredients: ['肥牛卷', '毛肚'],
      amountYuan: 268.5,
      peopleCount: 4,
      date: '2027-01-01',
      mealTime: '19:30',
      note: '巴适得很',
      summary: '看到牛油鸳鸯锅、肥牛和毛肚',
      confidence: { shopName: 0.9, amountCents: 0.4 },
    };
    const fetchMock = makeFetchMock(chatResponse(JSON.stringify(raw)));
    const result = await recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ apiKey: 'sk-direct', useProxy: false }),
      fetchImpl: fetchMock,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(DEFAULT_QWEN_BASE_URL + '/chat/completions');
    const headers = (init?.headers || {}) as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer sk-direct');
    expect(headers['x-qwen-api-key']).toBeUndefined();
    expect(result).toMatchObject({
      isHotpot: true,
      scene: 'dine_in',
      shopName: '海底捞',
      spicyLevel: 3,
      amountCents: 26850,
      peopleCount: 4,
      date: '2027-01-01',
      mealTime: '19:30',
      note: '巴适得很',
    });
    expect(result.broths).toEqual(['beef_oil', 'tomato']);
    expect(result.ingredients).toEqual(['fat_beef', 'tripe']);
    expect(result.confidence.shopName).toBe(0.9);
    expect(result.confidence.amountCents).toBe(0.4);
  });

  it('19) 自定义 Base URL 已含 /chat/completions 时不重复拼接（兼容尾部斜杠与空值）', () => {
    expect(resolveQwenChatEndpoint(baseSettings({ useProxy: false, baseUrl: 'https://proxy.example.com/v1/' })))
      .toBe('https://proxy.example.com/v1/chat/completions');
    expect(resolveQwenChatEndpoint(baseSettings({ useProxy: false, baseUrl: 'https://proxy.example.com/v1/chat/completions/' })))
      .toBe('https://proxy.example.com/v1/chat/completions');
    expect(resolveQwenChatEndpoint(baseSettings({ useProxy: false, baseUrl: 'https://proxy.example.com/v1/chat/completions' })))
      .toBe('https://proxy.example.com/v1/chat/completions');
    expect(resolveQwenChatEndpoint(baseSettings({ useProxy: false, baseUrl: '' })))
      .toBe(DEFAULT_QWEN_BASE_URL + '/chat/completions');
    expect(resolveQwenChatEndpoint(baseSettings({ useProxy: true, baseUrl: 'https://anything.example.com' })))
      .toBe('/api/qwen/chat/completions');
  });

  it('20) 模型返回 json 代码块包裹的内容也能解析成功', async () => {
    const json = JSON.stringify({ isHotpot: true, shopName: '巴奴毛肚火锅', ingredients: ['毛肚'], summary: '一桌毛肚和红油锅' });
    const content = FENCE + 'json\n' + json + '\n' + FENCE;
    const fetchMock = makeFetchMock(chatResponse(content));
    const result = await recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true }),
      fetchImpl: fetchMock,
    });
    expect(result.shopName).toBe('巴奴毛肚火锅');
    expect(result.ingredients).toEqual(['tripe']);
    expect(result.summary).toBe('一桌毛肚和红油锅');
  });

  it('21) 兼容 content 为数组分片时的文本拼接', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => jsonResponse({
      choices: [{
        message: {
          content: [
            { type: 'text', text: '{"summary":"分段' },
            { type: 'text', text: '返回"}' },
          ],
        },
      }],
    }));
    const result = await recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true }),
      fetchImpl: fetchMock,
    });
    expect(result.summary).toBe('分段返回');
  });

  it('22) 401 返回 unauthorized 的友好中文错误', async () => {
    const fetchMock = makeFetchMock(jsonResponse({ error: { message: 'Invalid API-key provided.' } }, 401));
    const err = await expectQwenError(recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true }),
      fetchImpl: fetchMock,
    }));
    expect(err.code).toBe('unauthorized');
    expect(err.status).toBe(401);
    expect(err.message).toContain('API Key 无效或未配置');
    expect(err.message).toContain('AI 识图设置');
  });

  it('23) 429 返回 rate_limit 并提示稍后重试', async () => {
    const fetchMock = makeFetchMock(jsonResponse({ error: { message: 'Throttling' } }, 429));
    const err = await expectQwenError(recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true }),
      fetchImpl: fetchMock,
    }));
    expect(err.code).toBe('rate_limit');
    expect(err.status).toBe(429);
    expect(err.message).toContain('频繁');
  });

  it('24) 其他 HTTP 错误透传为 upstream_error 并带上上游消息', async () => {
    const fetchMock = makeFetchMock(jsonResponse({ error: { message: 'internal boom' } }, 500));
    const err = await expectQwenError(recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true }),
      fetchImpl: fetchMock,
    }));
    expect(err.code).toBe('upstream_error');
    expect(err.status).toBe(500);
    expect(err.message).toContain('internal boom');
  });

  it('25) 外部 AbortSignal 取消时返回 cancelled 错误', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (signal?.aborted) {
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          return;
        }
        signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    });
    const err = await expectQwenError(recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true }),
      fetchImpl: fetchMock,
      signal: controller.signal,
    }));
    expect(err.code).toBe('cancelled');
    expect(err.message).toContain('已取消');
  });

  it('26) 超时触发 timeout 错误', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    });
    const p = recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true }),
      timeoutMs: 50,
      fetchImpl: fetchMock,
    });
    const errPromise: Promise<unknown> = p.then(
      () => { throw new Error('预期 recognizeHotpot 超时失败，但它成功了'); },
      (e: unknown) => e,
    );
    await vi.advanceTimersByTimeAsync(60);
    const rawErr = await errPromise;
    expect(rawErr).toBeInstanceOf(QwenApiError);
    const err = rawErr as QwenApiError;
    expect(err.code).toBe('timeout');
    expect(err.message).toContain('超时');
    await vi.advanceTimersByTimeAsync(1000);
  });

  it('27) fetch 抛网络错误时返回 network_error 并提示同源代理', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
      throw new TypeError('Failed to fetch');
    });
    const err = await expectQwenError(recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ apiKey: 'sk-test', useProxy: false }),
      fetchImpl: fetchMock,
    }));
    expect(err.code).toBe('network_error');
    expect(err.message).toContain('Failed to fetch');
    expect(err.message).toContain('同源代理');
  });

  it('28) 模型返回非 JSON 文本时抛 invalid_json', async () => {
    const fetchMock = makeFetchMock(chatResponse('今天天气真不错'));
    const err = await expectQwenError(recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true }),
      fetchImpl: fetchMock,
    }));
    expect(err.code).toBe('invalid_json');
  });

  it('29) 最多只向模型发送前 4 张图片，并支持 noteHint 补充提示', async () => {
    const fetchMock = makeFetchMock(chatResponse(JSON.stringify({ summary: 'ok' })));
    await recognizeHotpot({
      imageDataUrls: [IMAGE + '1', IMAGE + '2', IMAGE + '3', IMAGE + '4', IMAGE + '5'],
      settings: baseSettings({ useProxy: true }),
      noteHint: '这是海底捞的小票',
      fetchImpl: fetchMock,
    });
    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(String(init?.body)) as { messages: { content: unknown }[] };
    const parts = body.messages[1].content as { type: string; text?: string }[];
    expect(parts.filter(p => p.type === 'image_url')).toHaveLength(4);
    const textPart = parts.find(p => p.type === 'text');
    expect(textPart?.text).toContain('这是海底捞的小票');
  });
});

describe('testQwenConnection 连接测试', () => {
  it('30) 直连模式缺少 Key 时直接返回失败，不发起请求', async () => {
    const fetchMock = makeFetchMock(jsonResponse({}));
    vi.stubGlobal('fetch', fetchMock);
    const res = await testQwenConnection(baseSettings({ useProxy: false, apiKey: '' }));
    expect(res.ok).toBe(false);
    expect(res.message).toContain('API Key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('31) 同源代理模式 POST /api/qwen/chat/completions，带 x-qwen-api-key 并返回成功结果', async () => {
    const fetchMock = makeFetchMock(jsonResponse({ choices: [{ message: { content: '{"ok":true,"summary":"连接正常"}' } }] }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await testQwenConnection(baseSettings({
      useProxy: true,
      apiKey: 'sk-proxy',
      baseUrl: 'https://custom.example.com/v1',
      model: 'qwen-vl-max',
    }));
    expect(res.ok).toBe(true);
    expect(res.message).toContain('qwen-vl-max');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/qwen/chat/completions');
    expect(init?.method).toBe('POST');
    const headers = (init?.headers || {}) as Record<string, string>;
    expect(headers['x-qwen-api-key']).toBe('sk-proxy');
    expect(headers['x-qwen-base-url']).toBe('https://custom.example.com/v1');
    const body = JSON.parse(String(init?.body)) as { model: string; stream: boolean; messages: { role: string; content: unknown }[] };
    expect(body.model).toBe('qwen-vl-max');
    expect(body.stream).toBe(false);
    expect(Array.isArray(body.messages[1].content)).toBe(false);
    expect(String(body.messages[1].content)).toContain('连接正常');
  });

  it('32) 直连模式使用 Bearer 鉴权并调用 /chat/completions', async () => {
    const fetchMock = makeFetchMock(jsonResponse({ choices: [{ message: { content: '{"ok":true}' } }] }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await testQwenConnection(baseSettings({ useProxy: false, apiKey: 'sk-direct', baseUrl: DEFAULT_QWEN_BASE_URL }));
    expect(res.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(DEFAULT_QWEN_BASE_URL + '/chat/completions');
    const headers = (init?.headers || {}) as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer sk-direct');
  });

  it('33) 401 / 429 给出中文友好提示', async () => {
    vi.stubGlobal('fetch', makeFetchMock(jsonResponse({ error: { message: 'Invalid API-key' } }, 401)));
    const r401 = await testQwenConnection(baseSettings({ useProxy: true, apiKey: 'bad' }));
    expect(r401.ok).toBe(false);
    expect(r401.message).toContain('API Key 无效或未配置');

    vi.stubGlobal('fetch', makeFetchMock(jsonResponse({ error: { message: 'Throttling' } }, 429)));
    const r429 = await testQwenConnection(baseSettings({ useProxy: true, apiKey: 'sk-test' }));
    expect(r429.ok).toBe(false);
    expect(r429.message).toContain('频繁');
  });

  it('34) 同源代理返回 200 HTML 且未填 Key 时提示填写 Key 走直连', async () => {
    vi.stubGlobal('fetch', makeFetchMock(new Response('<!doctype html><html></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    })));
    const res = await testQwenConnection(baseSettings({ useProxy: true, apiKey: '' }));
    expect(res.ok).toBe(false);
    expect(res.message).toContain('同源代理');
    expect(res.message).toContain('API Key');
  });

  it('34b) GitHub Pages 等静态站点：代理 404 时自动回退直连百炼并成功', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      if (url === '/api/qwen/chat/completions') {
        return new Response('<!doctype html><html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } });
      }
      return chatResponse(JSON.stringify({ isHotpot: true, shopName: '直连成功火锅店', broths: ['beef_oil'], ingredients: ['tripe'], amountCents: 19900, summary: '直连识别成功' }));
    });
    const result = await recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true, apiKey: 'sk-static', baseUrl: DEFAULT_QWEN_BASE_URL }),
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/qwen/chat/completions');
    expect(fetchMock.mock.calls[1][0]).toBe(DEFAULT_QWEN_BASE_URL + '/chat/completions');
    const directHeaders = (fetchMock.mock.calls[1][1]?.headers || {}) as Record<string, string>;
    expect(directHeaders['Authorization']).toBe('Bearer sk-static');
    expect(result.shopName).toBe('直连成功火锅店');
    expect(result.amountCents).toBe(19900);
  });

  it('34c) 静态站点未填 Key 且代理 404 时给出填写 Key 的中文提示（proxy_unavailable）', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> =>
      new Response('<!doctype html><html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } }));
    const err = await expectQwenError(recognizeHotpot({
      imageDataUrls: [IMAGE],
      settings: baseSettings({ useProxy: true, apiKey: '' }),
      fetchImpl: fetchMock as unknown as typeof fetch,
    }));
    expect(err.code).toBe('proxy_unavailable');
    expect(err.message).toContain('GitHub Pages');
    expect(err.message).toContain('API Key');
  });

  it('34d) testQwenConnection：代理 404 时自动回退直连并成功', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
      if (String(input) === '/api/qwen/chat/completions') {
        return new Response('<!doctype html><html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } });
      }
      return jsonResponse({ choices: [{ message: { content: '{"ok":true}' } }] });
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = await testQwenConnection(baseSettings({ useProxy: true, apiKey: 'sk-static', baseUrl: DEFAULT_QWEN_BASE_URL }));
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toBe(DEFAULT_QWEN_BASE_URL + '/chat/completions');
    const h = (fetchMock.mock.calls[1][1]?.headers || {}) as Record<string, string>;
    expect(h['Authorization']).toBe('Bearer sk-static');
  });

  it('35) 网络错误给出中文提示并建议开启同源代理', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = await testQwenConnection(baseSettings({ useProxy: false, apiKey: 'sk-test' }));
    expect(res.ok).toBe(false);
    expect(res.message).toContain('无法连接 AI 服务');
    expect(res.message).toContain('使用同源代理');
  });

  it('36) 超过 20 秒未响应返回超时提示', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const p = testQwenConnection(baseSettings({ useProxy: true }));
    await vi.advanceTimersByTimeAsync(QWEN_CONNECT_TIMEOUT_MS + 10);
    const res = await p;
    expect(res.ok).toBe(false);
    expect(res.message).toContain('超时');
    expect(res.message).toContain('20');
  });
});
