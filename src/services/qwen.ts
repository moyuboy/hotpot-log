// 通义千问（Qwen-VL / Qwen3-VL）多模态识图客户端
// 兼容 OpenAI chat/completions 协议，支持同源代理（默认，规避 CORS）与浏览器直连两种模式
import { BROTHS, INGREDIENTS, INGREDIENT_KEY_TO_NAME, resolveIngredientKey } from '../domain/constants';
import { clampAmountCents } from '../domain/money';
import { isValidDateString } from '../domain/date';
import type { AiSettings, HotpotRecognition, SceneType, SpicyLevel } from '../domain/types';

export const DEFAULT_QWEN_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
export const DEFAULT_QWEN_MODEL = 'qwen-vl-plus';
export const QWEN_MODEL_OPTIONS = [
  { id: 'qwen-vl-plus', label: 'qwen-vl-plus（均衡推荐）' },
  { id: 'qwen-vl-max', label: 'qwen-vl-max（高精度）' },
  { id: 'qwen3-vl-plus', label: 'qwen3-vl-plus（新一代）' },
  { id: 'qwen3-vl-flash', label: 'qwen3-vl-flash（极速低耗）' },
];

export function defaultAiSettings(): AiSettings {
  const envKey = (import.meta.env.VITE_DASHSCOPE_API_KEY || '').trim();
  // GitHub Pages 等纯静态托管没有 /api/qwen 代理，默认走浏览器直连百炼接口
  const isStaticHost = typeof location !== 'undefined' && /\.github\.io$/i.test(location.hostname);
  return {
    apiKey: envKey,
    model: (import.meta.env.VITE_QWEN_MODEL || DEFAULT_QWEN_MODEL).trim(),
    baseUrl: (import.meta.env.VITE_QWEN_BASE_URL || DEFAULT_QWEN_BASE_URL).trim(),
    useProxy: !isStaticHost,
    autoRecognize: true,
  };
}

export class QwenApiError extends Error {
  code: string;
  status?: number;
  constructor(message: string, code = 'qwen_error', status?: number) {
    super(message);
    this.name = 'QwenApiError';
    this.code = code;
    this.status = status;
  }
}

function resolveEndpoint(settings: AiSettings): string {
  if (settings.useProxy) return '/api/qwen/chat/completions';
  const base = (settings.baseUrl || DEFAULT_QWEN_BASE_URL).trim().replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
}

// 鲁棒 JSON 提取：兼容 ```json 包裹、前后解释文字、字符串内花括号
export function extractJsonObject(text: string): Record<string, unknown> {
  if (!text || typeof text !== 'string') throw new QwenApiError('模型返回为空，无法解析结果', 'empty_response');
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch { /* 继续括号匹配 */ }
  let start = -1, depth = 0, inStr = false, escape = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inStr) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') { if (depth === 0) start = i; depth++; }
    else if (ch === '}') {
      depth--;
      if (depth === 0 && start >= 0) {
        try {
          const parsed = JSON.parse(cleaned.slice(start, i + 1));
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
        } catch { /* 找下一个候选 */ }
      }
    }
  }
  throw new QwenApiError('模型未返回有效的 JSON 数据，请重试', 'invalid_json');
}

const VALID_SCENES = new Set(['dine_in', 'home', 'takeout', 'camping']);
const ING_NAME_LOOKUP = new Set(INGREDIENTS.map(i => i.name));

function matchBrothName(name: string): string | null {
  const t = name.trim();
  if (!t) return null;
  if (BROTHS.some(b => b.key === t)) return t;
  for (const b of BROTHS) {
    if (t === b.name || t.includes(b.name) || b.name.includes(t)) return b.key;
    for (const kw of b.keywords || []) { if (t.includes(kw)) return b.key; }
  }
  // 鸳鸯/双拼常见简称
  if (/牛油|红锅|麻辣/.test(t)) return 'beef_oil';
  if (/番茄/.test(t)) return 'tomato';
  if (/菌/.test(t)) return 'mushroom';
  if (/清/.test(t) && !/清油/.test(t)) return 'bone';
  return null;
}

function cleanShortText(v: unknown, maxLen: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.replace(/[<>]/g, '').trim().slice(0, maxLen);
  return s || undefined;
}

// 防幻觉字段归一化：将模型输出严格映射到领域合法值域
export function normalizeRecognition(raw: Record<string, unknown>): HotpotRecognition {
  const isHotpot = raw.isHotpot !== false; // 显式 false 才判为非火锅，缺省宽松处理

  const brothsRaw = Array.isArray(raw.broths) ? raw.broths : [];
  const broths: string[] = [];
  for (const b of brothsRaw) {
    if (typeof b !== 'string') continue;
    const matched = matchBrothName(b);
    const val = matched || cleanShortText(b, 12);
    if (val && !broths.includes(val) && broths.length < 4) broths.push(val);
  }

  const ingsRaw = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  const ingredients: string[] = [];
  for (const i of ingsRaw) {
    if (typeof i !== 'string') continue;
    let key = resolveIngredientKey(i);
    // 若模型直接给了字典 key（如 fat_beef），resolveIngredientKey 会保留；若给了别名包含匹配也能命中
    if (!INGREDIENT_KEY_TO_NAME[key] && ING_NAME_LOOKUP.has(i.trim())) key = i.trim();
    key = cleanShortText(key, 16) || '';
    if (key && !ingredients.includes(key) && ingredients.length < 24) ingredients.push(key);
  }

  let spicyLevel: SpicyLevel | undefined;
  const sp = Number(raw.spicyLevel);
  if (Number.isFinite(sp) && sp >= 0 && sp <= 4) spicyLevel = Math.round(sp) as SpicyLevel;

  let amountCents: number | undefined;
  if (typeof raw.amountCents === 'number' && Number.isFinite(raw.amountCents) && raw.amountCents > 0) {
    // 若模型误把「元」填进 amountCents（例如小数 268.5），纠正为分
    amountCents = raw.amountCents < 2000 && !Number.isInteger(raw.amountCents) ? clampAmountCents(Math.round(raw.amountCents * 100)) : clampAmountCents(raw.amountCents);
  } else if (typeof raw.amountYuan === 'number' && Number.isFinite(raw.amountYuan) && raw.amountYuan > 0) {
    amountCents = clampAmountCents(Math.round(raw.amountYuan * 100));
  }
  if (amountCents !== undefined && amountCents < 100) amountCents = undefined; // 小于1元通常是误读，忽略

  let peopleCount: number | undefined;
  const pc = Number(raw.peopleCount);
  if (Number.isFinite(pc) && pc >= 1 && pc <= 50) peopleCount = Math.min(50, Math.round(pc));

  let scene: SceneType | undefined;
  if (typeof raw.scene === 'string' && VALID_SCENES.has(raw.scene)) scene = raw.scene as SceneType;

  let date: string | undefined;
  if (isValidDateString(raw.date)) {
    const y = Number(raw.date.slice(0, 4));
    if (y >= 2015 && y <= 2035) date = raw.date;
  }

  let mealTime: string | undefined;
  if (typeof raw.mealTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.mealTime)) mealTime = raw.mealTime;

  const rawConf = (raw.confidence && typeof raw.confidence === 'object' ? raw.confidence : {}) as Record<string, unknown>;
  const confNum = (k: string) => { const n = Number(rawConf[k]); return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : undefined; };

  return {
    isHotpot,
    scene,
    shopName: cleanShortText(raw.shopName, 40),
    broths,
    spicyLevel,
    ingredients,
    amountCents,
    peopleCount,
    date,
    mealTime,
    note: cleanShortText(raw.note, 60),
    summary: cleanShortText(raw.summary, 120) || '识别完成，请核对下方预填内容',
    confidence: {
      shopName: confNum('shopName'), broths: confNum('broths'), ingredients: confNum('ingredients'),
      amountCents: confNum('amountCents'), spicyLevel: confNum('spicyLevel'), peopleCount: confNum('peopleCount'),
    },
  };
}

function buildPrompt(): string {
  const brothCatalog = BROTHS.map(b => `${b.key}=${b.name}(${b.keywords?.slice(0, 3).join('/') || ''})`).join('；');
  const ingCatalog = INGREDIENTS.map(i => `${i.key}:${i.name}`).join('、');
  return [
    '你是一位经验丰富的火锅美食家与票据识别助手。请仔细观察用户上传的图片（可能是火锅锅底、一桌涮菜、门店招牌、外卖订单截图或消费小票）。',
    '请严格输出一个 JSON 对象（不要输出 Markdown 代码块以外的多余解释，只输出纯 JSON），字段如下：',
    '{',
    '  "isHotpot": boolean,            // 图片是否与火锅/涮煮聚餐相关，明显无关则为 false',
    '  "scene": "dine_in"|"home"|"takeout"|"camping", // 堂食/在家煮/外卖/露营',
    '  "shopName": string,             // 门店或品牌名（从小票抬头、logo、外卖店铺名识别），在家煮填"家里厨房"，不确定填空字符串',
    '  "broths": string[],             // 锅底列表，优先使用下面字典 key，可多选（鸳鸯锅选2个）：' + brothCatalog,
    '  "spicyLevel": 0|1|2|3|4,        // 0不辣 1微辣 2中辣 3重辣 4特辣；红亮牛油重辣通常3-4，清汤/番茄通常0-1',
    '  "ingredients": string[],        // 图片中可见的涮菜，优先使用下面食材字典的 key（英文下划线键名），最多18个：' + ingCatalog,
    '  "amountCents": number|null,      // 若图片为小票/支付/外卖账单，提取订单实付总金额并乘以100转成整数分！没有金额则为 null',
    '  "peopleCount": number|null,      // 从餐具数量/人数菜品/小票人数推测就餐人数，不确定填 2',
    '  "date": string|null,            // 仅当小票明确印有日期时填 YYYY-MM-DD，否则 null',
    '  "mealTime": string|null,        // 小票明确印有就餐时间则填 HH:mm，否则 null',
    '  "note": string,                 // 一句30字以内有烟火气的中文点评草稿',
    '  "summary": string,              // 一句给用户看的简短识别摘要（例如"看到牛油红锅和肥牛、毛肚"）',
    '  "confidence": { "shopName": 0-1, "broths": 0-1, "ingredients": 0-1, "amountCents": 0-1, "spicyLevel": 0-1 }',
    '}',
    '注意：只根据图片中真实可见的证据判断，不要编造看不清的店名或金额；识别不清的字段留空或 null。',
  ].join('\n');
}

export interface RecognizeOptions {
  imageDataUrls: string[]; // 1~4 张压缩后的 Base64 DataURL（data:image/jpeg;base64,...）
  settings: AiSettings;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch; // 供单测注入 mock
  noteHint?: string;
}

export async function recognizeHotpot(opts: RecognizeOptions): Promise<HotpotRecognition> {
  const images = (opts.imageDataUrls || []).filter(s => typeof s === 'string' && s.startsWith('data:image/')).slice(0, 4);
  if (images.length === 0) throw new QwenApiError('请先上传至少一张有效的图片', 'no_image');
  const s = opts.settings;
  if (!s.useProxy && !s.apiKey.trim()) {
    throw new QwenApiError('浏览器直连模式需要填写百炼 API Key。建议开启「使用同源代理」后在本地服务器环境变量或设置页配置 Key。', 'missing_api_key');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 90000);
  const externalSignal = opts.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const content: Record<string, unknown>[] = [
    { type: 'text', text: buildPrompt() + (opts.noteHint ? `\n用户补充提示：${opts.noteHint.slice(0, 100)}` : '') },
    ...images.map(url => ({ type: 'image_url', image_url: { url } })),
  ];

  const bodyPayload: Record<string, unknown> = {
    model: s.model || DEFAULT_QWEN_MODEL,
    messages: [
      { role: 'system', content: '你是火锅数据结构化提取助手，必须严格返回包含 JSON 字段名的合法 JSON 对象。' },
      { role: 'user', content },
    ],
    temperature: 0.2,
    max_tokens: 1500,
  };

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (s.useProxy) {
    if (s.apiKey.trim()) headers['x-qwen-api-key'] = s.apiKey.trim();
    if (s.baseUrl && s.baseUrl.trim() && s.baseUrl.trim() !== DEFAULT_QWEN_BASE_URL) headers['x-qwen-base-url'] = s.baseUrl.trim();
  } else {
    headers['Authorization'] = `Bearer ${s.apiKey.trim()}`;
  }

  const fetchFn = opts.fetchImpl || fetch;

  const parseChatText = (txt: string) => {
    let json: any = null;
    try { json = JSON.parse(txt); } catch { /* 非 JSON */ }
    const contentText = json?.choices?.[0]?.message?.content;
    const textOut = Array.isArray(contentText) ? contentText.map((c: any) => (typeof c === 'string' ? c : c?.text || '')).join('') : String(contentText || '');
    const parsed = extractJsonObject(textOut);
    return normalizeRecognition(parsed);
  };

  const throwForHttpError = (status: number, msg: string): never => {
    if (status === 401 || /Invalid API-key|Unauthorized|invalid_api_key/i.test(String(msg))) {
      throw new QwenApiError('API Key 无效或未配置，请检查「我的 → AI 识图设置」中的 Key', 'unauthorized', status);
    }
    if (status === 429) throw new QwenApiError('调用过于频繁或额度受限，请稍后重试', 'rate_limit', status);
    throw new QwenApiError(`通义千问返回错误：${msg}`, 'upstream_error', status);
  };

  // 静态托管（如 GitHub Pages）没有 /api/qwen 同源代理时，若已填 Key 自动回退浏览器直连百炼
  const tryDirect = async (): Promise<HotpotRecognition> => {
    const key = s.apiKey.trim();
    if (!key) {
      throw new QwenApiError('当前页面没有可用的同源代理（例如部署在 GitHub Pages 静态托管）。请先在「我的 → AI 识图设置」填写阿里云百炼 API Key，填写后页面会自动改用浏览器直连。', 'proxy_unavailable', 404);
    }
    const base = (s.baseUrl || DEFAULT_QWEN_BASE_URL).trim().replace(/\/+$/, '');
    const directUrl = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const directResp = await fetchFn(directUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });
    const directText = await directResp.text();
    let directJson: any = null;
    try { directJson = JSON.parse(directText); } catch { /* 非 JSON */ }
    if (!directResp.ok) {
      const m = directJson?.error?.message || directJson?.message || directText.slice(0, 200) || `HTTP ${directResp.status}`;
      throwForHttpError(directResp.status, String(m));
    }
    return parseChatText(directText);
  };

  try {
    if (s.useProxy && typeof location !== 'undefined' && /\.github\.io$/i.test(location.hostname)) {
      // GitHub Pages 纯静态托管直接走浏览器直连（代码测试环境 location 不存在则保持原有走代理逻辑）
      return await tryDirect();
    }
    let resp: Response;
    try {
      resp = await fetchFn(resolveEndpoint(s), { method: 'POST', headers, body: JSON.stringify(bodyPayload), signal: controller.signal });
    } catch (fetchErr: any) {
      if (fetchErr?.name === 'AbortError') throw fetchErr;
      if (s.useProxy) return await tryDirect();
      throw fetchErr;
    }
    const rawText = await resp.text();
    let json: any = null;
    try { json = JSON.parse(rawText); } catch { /* 非 JSON 错误体 */ }
    if (s.useProxy) {
      const ct = (resp.headers?.get?.('content-type') || '').toLowerCase();
      const proxyMissing = !resp.ok && (resp.status === 404 || resp.status === 405 || resp.status === 501);
      const htmlFallback = ct.includes('text/html') && !json;
      if (proxyMissing || htmlFallback) {
        return await tryDirect();
      }
    }
    if (!resp.ok) {
      const msg = json?.error?.message || json?.message || rawText.slice(0, 200) || `HTTP ${resp.status}`;
      throwForHttpError(resp.status, String(msg));
    }
    return parseChatText(rawText);
  } catch (err: any) {
    if (err instanceof QwenApiError) throw err;
    if (err?.name === 'AbortError') {
      if (externalSignal?.aborted) throw new QwenApiError('已取消 AI 识别', 'cancelled');
      throw new QwenApiError('AI 识别超时了，请检查网络或换一张更清晰的图片重试', 'timeout');
    }
    throw new QwenApiError(`无法连接 AI 服务（${err?.message || '网络异常'}）。请检查网络连接，或在「我的 → AI 识图设置」中确认 API Key 与接口地址；本地部署直连受限时可开启同源代理。`, 'network_error');
  } finally {
    clearTimeout(timeout);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}
