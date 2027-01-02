// 视觉识图服务（对齐 coffee-diary 的识图接入与模型调用规范）
// 支持 OpenRouter（默认免费视觉模型）、阿里云百炼通义千问 qwen3.6-plus、OpenAI、智谱 GLM、豆包、本地网关与自定义 OpenAI 兼容接口
import { BROTHS, INGREDIENTS, INGREDIENT_KEY_TO_NAME, resolveIngredientKey } from '../domain/constants';
import { clampAmountCents } from '../domain/money';
import { isValidDateString } from '../domain/date';
import type { AiSettings, HotpotRecognition, SceneType, SpicyLevel, VisionProviderId } from '../domain/types';

export const DEFAULT_VISION_BASE_URL = 'https://openrouter.ai/api/v1';
export const DEFAULT_VISION_MODEL = 'google/gemma-4-31b-it:free';
export const DEFAULT_QWEN_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
export const DEFAULT_QWEN_MODEL = 'qwen3.6-plus';
export const VISION_REQUEST_TIMEOUT_MS = 75000;
export const VISION_CONNECT_TIMEOUT_MS = 20000;
export const VISION_MAX_TOKENS = 2048;
export const VISION_RESPONSE_MAX_BYTES = 4 * 1024 * 1024;
export const VISION_RETRY_DEFAULT_DELAY_MS = 1200;
export const VISION_MAX_RETRY_AFTER_MS = 30000;
export const VISION_IMAGE_FORMAT_MESSAGE = '仅支持 PNG / JPG / WebP 图片；HEIC、GIF 等格式请先在手机相册中转为 JPG，或重新截图后再上传';

export interface VisionProviderPreset {
  id: VisionProviderId;
  label: string;
  baseUrl: string;
  model: string;
  models: { id: string; label: string }[];
  keyUrl?: string;
  keyLinkLabel?: string;
  note?: string;
  hint?: string;
}

export const VISION_PROVIDERS: VisionProviderPreset[] = [
  {
    id: 'openrouter',
    label: 'OpenRouter · 免费视觉模型（默认）',
    baseUrl: DEFAULT_VISION_BASE_URL,
    model: DEFAULT_VISION_MODEL,
    models: [
      { id: 'google/gemma-4-31b-it:free', label: 'Gemma 4 31B（免费）' },
      { id: 'google/gemma-4-26b-a4b-it:free', label: 'Gemma 4 26B（备用免费）' },
      { id: 'nvidia/nemotron-3.5-super-vl:free', label: 'Nemotron 3.5 VL（备用免费）' },
      { id: 'openrouter/free', label: 'openrouter/free（自动路由）' },
    ],
    keyUrl: 'https://openrouter.ai/settings/keys',
    keyLinkLabel: '获取 OpenRouter Key',
    note: '使用 OpenRouter Key 调用免费视觉模型。免费模型会轮换，如果当前模型不可用，可在上方切换备用模型或改填 openrouter/free。',
    hint: '查 OpenRouter 额度：https://openrouter.ai/settings/credits',
  },
  {
    id: 'qwen',
    label: '阿里云百炼 · 通义千问',
    baseUrl: DEFAULT_QWEN_BASE_URL,
    model: DEFAULT_QWEN_MODEL,
    models: [
      { id: 'qwen3.6-plus', label: 'qwen3.6-plus（推荐）' },
      { id: 'qwen3-vl-plus', label: 'qwen3-vl-plus' },
      { id: 'qwen3-vl-flash', label: 'qwen3-vl-flash' },
    ],
    keyUrl: 'https://bailian.console.aliyun.com/?apiKey=1#/api-key',
    keyLinkLabel: '获取百炼 API Key',
    note: '默认地址使用北京地域的百炼按量计费 API Key。Token Plan / Coding Plan 套餐 Key 需配合订阅控制台显示的专属 OpenAI 兼容地址和支持图片的模型使用。',
    hint: '查百炼额度：https://bailian.console.aliyun.com/cn-beijing/costing-balance/free-quota',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4.1-mini',
    models: [{ id: 'gpt-4.1-mini', label: 'gpt-4.1-mini' }],
    keyUrl: 'https://platform.openai.com/api-keys',
    keyLinkLabel: '获取 OpenAI Key',
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.6v-flash',
    models: [{ id: 'glm-4.6v-flash', label: 'glm-4.6v-flash' }],
    keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    keyLinkLabel: '获取智谱 Key',
    note: '智谱官方接口可能限制浏览器跨域直连；若报 CORS 错误，请改用 OpenRouter 或自建网关。',
  },
  {
    id: 'doubao',
    label: '豆包 · 火山方舟',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: '',
    models: [],
    keyUrl: 'https://console.volcengine.com/ark',
    keyLinkLabel: '前往火山方舟控制台',
    note: '模型名称可填写视觉推理接入点 ID（ep-…）。',
  },
  {
    id: 'local',
    label: '本地网关（Ollama 等）',
    baseUrl: 'http://localhost:11434/v1',
    model: '',
    models: [],
    note: '按本机服务或自建网关的要求填写 Key（可留空），接口地址允许 localhost/127.0.0.1 使用 http://。',
  },
  {
    id: 'custom',
    label: '自定义 OpenAI 兼容接口',
    baseUrl: '',
    model: '',
    models: [],
    note: '填写任意兼容 /chat/completions 的 HTTPS 接口地址与模型名称。',
  },
];

export function getProviderPreset(id: string | undefined | null): VisionProviderPreset {
  return VISION_PROVIDERS.find(p => p.id === id) || VISION_PROVIDERS.find(p => p.id === 'custom')!;
}

export function defaultAiSettings(): AiSettings {
  return {
    provider: 'openrouter',
    apiKey: '', // 绝不在构建期环境变量里注入任何 Key（会打包进公开 JS）；由用户在设置页填写并只存本机
    model: DEFAULT_VISION_MODEL,
    baseUrl: DEFAULT_VISION_BASE_URL,
    autoRecognize: true,
  };
}

// 读取旧配置时的迁移：新用户用 OpenRouter 免费视觉模型；老用户保留原服务商，百炼 qwen-vl-plus 自动升级 qwen3.6-plus
// 入参兼容任意旧存档对象（如带已废弃的 useProxy 字段）：只读取已知字段，返回对象不包含已删除字段
export function normalizeAiSettings(raw: Partial<AiSettings> | Record<string, unknown> | null | undefined): AiSettings {
  const saved: Record<string, unknown> = raw && typeof raw === 'object' ? raw : {};
  let baseUrl = typeof saved.baseUrl === 'string' && saved.baseUrl.trim() ? saved.baseUrl.trim().slice(0, 300) : '';
  let provider: VisionProviderId | '' = '';
  if (typeof saved.provider === 'string' && VISION_PROVIDERS.some(p => p.id === saved.provider)) provider = saved.provider as VisionProviderId;
  const hadSavedKey = typeof saved.apiKey === 'string' && saved.apiKey.trim().length > 0;
  let legacyNoKeyDefault = false;
  if (!provider) {
    if (!baseUrl) provider = 'openrouter';
    else if (/dashscope\.aliyuncs\.com/i.test(baseUrl) && !hadSavedKey && /^qwen-vl/i.test(String(saved.model || ''))) {
      // 旧版默认配置（未填过任何 Key）：直接切到新的 OpenRouter 免费视觉默认
      provider = 'openrouter'; legacyNoKeyDefault = true;
    } else if (/openrouter\.ai/i.test(baseUrl)) provider = 'openrouter';
    else if (/dashscope\.aliyuncs\.com/i.test(baseUrl)) provider = 'qwen';
    else if (/api\.openai\.com/i.test(baseUrl)) provider = 'openai';
    else if (/bigmodel\.cn/i.test(baseUrl)) provider = 'zhipu';
    else if (/volces\.com/i.test(baseUrl)) provider = 'doubao';
    else if (/localhost|127\.0\.0\.1/i.test(baseUrl)) provider = 'local';
    else provider = 'custom';
  }
  const preset = getProviderPreset(provider);
  if (legacyNoKeyDefault) baseUrl = preset.baseUrl;
  if (!baseUrl) baseUrl = preset.baseUrl;
  let model = legacyNoKeyDefault ? preset.model : (typeof saved.model === 'string' && saved.model.trim() ? saved.model.trim().slice(0, 120) : preset.model);
  if (provider === 'qwen' && model === 'qwen-vl-plus') model = DEFAULT_QWEN_MODEL;
  if (!model) model = preset.model;
  return {
    provider,
    apiKey: typeof saved.apiKey === 'string' ? saved.apiKey : '',
    model,
    baseUrl,
    autoRecognize: typeof saved.autoRecognize === 'boolean' ? saved.autoRecognize : true,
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

export function buildChatEndpoint(baseUrl: string): string {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  return /\/chat\/completions$/i.test(base) ? base : `${base}/chat/completions`;
}

const LOCAL_HTTP_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function validateAiSettings(settings: Pick<AiSettings, 'provider' | 'apiKey' | 'model' | 'baseUrl'>): string {
  const provider = (settings.provider || 'custom') as VisionProviderId;
  const endpoint = buildChatEndpoint(settings.baseUrl || '');
  const model = String(settings.model || '').trim();
  const apiKey = String(settings.apiKey || '').trim();
  if (!endpoint) return '请填写 API 地址';
  let url: URL;
  try { url = new URL(endpoint); if (!url.hostname) return 'API 地址格式不正确'; } catch { return 'API 地址格式不正确'; }
  const isHttps = url.protocol === 'https:';
  const isLocalHttp = url.protocol === 'http:' && LOCAL_HTTP_HOSTS.has(url.hostname);
  if (!isHttps && !isLocalHttp) return '为保证 API Key 安全，API 地址必须使用 https://；仅本机 localhost、127.0.0.1 可使用 http://';
  if (!model) return provider === 'doubao' ? '请填写豆包视觉推理接入点 ID（ep-…）' : '请填写模型名称';
  if (!apiKey && provider !== 'local' && provider !== 'custom') return '请填写当前服务商的 API Key';
  const isDashscope = url.hostname.toLowerCase() === 'dashscope.aliyuncs.com' || endpoint === buildChatEndpoint(DEFAULT_QWEN_BASE_URL);
  if (isDashscope) {
    if (apiKey.startsWith('sk-sp-')) return '当前地址需要北京地域的百炼按量计费 API Key。套餐 Key 请使用订阅控制台显示的专属 OpenAI 兼容地址。';
    if (model === 'qwen-vl-plus') return `百炼模型 qwen-vl-plus 已下线，请将模型名称改为 ${DEFAULT_QWEN_MODEL}。`;
  }
  return '';
}

// 百炼（DashScope 官方主机）上的思考模型需要显式关闭思考；仅旧式 qwen-vl-* 视觉模型不支持 enable_thinking 参数
export function shouldDisableThinking(baseUrl: string, model: string): boolean {
  let hostname = '';
  try { hostname = new URL(String(baseUrl || '').trim()).hostname.toLowerCase(); } catch { return false; }
  if (hostname !== 'dashscope.aliyuncs.com') return false;
  return !String(model || '').trim().toLowerCase().startsWith('qwen-vl-');
}

const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/pjpeg', 'image/webp']);
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);
export function isSupportedVisionImageFile(file: { type?: string; name?: string }): boolean {
  const mime = String(file.type || '').split(';')[0].trim().toLowerCase();
  if (mime && mime !== 'application/octet-stream') return IMAGE_MIME_TYPES.has(mime);
  const name = String(file.name || '').toLowerCase();
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';
  return IMAGE_EXTENSIONS.has(ext);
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
  const isHotpot = raw.isHotpot !== false;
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
    if (!INGREDIENT_KEY_TO_NAME[key] && ING_NAME_LOOKUP.has(i.trim())) key = i.trim();
    key = cleanShortText(key, 16) || '';
    if (key && !ingredients.includes(key) && ingredients.length < 24) ingredients.push(key);
  }
  let spicyLevel: SpicyLevel | undefined;
  const sp = Number(raw.spicyLevel);
  if (Number.isFinite(sp) && sp >= 0 && sp <= 4) spicyLevel = Math.round(sp) as SpicyLevel;
  let amountCents: number | undefined;
  if (typeof raw.amountCents === 'number' && Number.isFinite(raw.amountCents) && raw.amountCents > 0) {
    amountCents = raw.amountCents < 2000 && !Number.isInteger(raw.amountCents) ? clampAmountCents(Math.round(raw.amountCents * 100)) : clampAmountCents(raw.amountCents);
  } else if (typeof raw.amountYuan === 'number' && Number.isFinite(raw.amountYuan) && raw.amountYuan > 0) {
    amountCents = clampAmountCents(Math.round(raw.amountYuan * 100));
  }
  if (amountCents !== undefined && amountCents < 100) amountCents = undefined;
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
    '请严格输出一个 JSON 对象（不要输出 Markdown 代码块或多余解释），字段如下：',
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
    '注意：只根据图片中真实可见的证据判断，不要编造看不清的店名或金额；识别不清的字段留空或 null。不要输出收货人姓名、收货地址、手机号等隐私信息。',
  ].join('\n');
}

function contentToText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.map((part: any) => {
    if (typeof part === 'string') return part;
    if (!part || typeof part !== 'object') return '';
    if (typeof part.text === 'string') return part.text;
    if (part.text && typeof part.text === 'object' && typeof part.text.value === 'string') return part.text.value;
    if (typeof part.content === 'string') return part.content;
    return '';
  }).join('');
}

function reasoningToText(message: any, choice: any): string {
  const values = [message?.reasoning, message?.reasoning_content, message?.thinking, choice?.reasoning, choice?.reasoning_content];
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value;
    if (Array.isArray(value)) {
      const text = value.map((part: any) => typeof part === 'string' ? part : (part?.text || part?.summary || '')).join('');
      if (text.trim()) return text;
    }
  }
  const details = message?.reasoning_details;
  if (Array.isArray(details)) {
    const text = details.map((part: any) => part && typeof part === 'object' ? (part.text || part.summary || '') : '').join('');
    if (text.trim()) return text;
  }
  return '';
}

function refusalToText(message: any, choice: any): string {
  for (const value of [message?.refusal, choice?.refusal]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object') {
      const text = value.message || value.reason || value.text;
      if (typeof text === 'string' && text.trim()) return text.trim();
    }
  }
  return '';
}

export function parseVisionCompletionPayload(data: any): string {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new QwenApiError('接口返回的内容不是有效 JSON，请检查 API 地址或稍后重试', 'bad_response');
  }
  if (data.error) {
    const detail = typeof data.error === 'string' ? data.error : (data.error.message || data.error.code || '未知错误');
    throw new QwenApiError('模型服务返回错误：' + String(detail).slice(0, 300), 'api_error');
  }
  if (!Array.isArray(data.choices) || !data.choices[0]) {
    throw new QwenApiError('接口没有返回 choices 识别结果，可能模型或接口不兼容。请检查 API 地址和模型名称后重试。', 'bad_response');
  }
  const choice = data.choices[0];
  const message = choice && choice.message && typeof choice.message === 'object' ? choice.message : {};
  const finishReason = String(choice.finish_reason ?? choice.finishReason ?? '').toLowerCase();
  const refusal = refusalToText(message, choice);
  const reasoning = reasoningToText(message, choice);
  let answer = contentToText(message.content);
  if (!answer.trim() && typeof data.output_text === 'string') answer = data.output_text;
  answer = answer.trim();
  if (refusal || finishReason === 'refusal') {
    const detail = refusal ? '：' + refusal.slice(0, 180) : '';
    throw new QwenApiError(`模型拒绝了本次识图请求（finish_reason=${finishReason || 'refusal'}）${detail}。请返回重试、裁剪截图，或更换支持图片识别的模型。`, 'refusal');
  }
  if (finishReason === 'content_filter') {
    throw new QwenApiError('模型因内容安全策略停止输出（finish_reason=content_filter），没有给出完整识别结果。请裁剪掉无关内容后重试，或更换视觉模型。', 'content_filter');
  }
  if (finishReason === 'length') {
    const reasonNote = reasoning ? '，输出上限可能被推理过程占用' : '';
    throw new QwenApiError(`模型输出达到长度上限（finish_reason=length${reasonNote}），识别结果不完整。请返回重试，或更换输出更稳定的视觉模型。`, 'truncated');
  }
  if (finishReason === 'error') {
    throw new QwenApiError('模型服务在生成过程中出错（finish_reason=error），请稍后重试或更换模型。', 'finish_error');
  }
  if (!answer) {
    if (reasoning) {
      throw new QwenApiError(`模型只返回了推理过程，没有给出最终 JSON${finishReason ? '（finish_reason=' + finishReason + '）' : ''}。请返回重试，或更换支持 JSON 输出的视觉模型。`, 'reasoning_only');
    }
    if (finishReason === 'tool_calls') {
      throw new QwenApiError('模型尝试调用工具，没有直接返回 JSON（finish_reason=tool_calls）。请返回重试，或更换支持图片输入和 JSON 输出的视觉模型。', 'tool_calls');
    }
    throw new QwenApiError(`模型没有返回识别内容${finishReason ? '（finish_reason=' + finishReason + '）' : ''}，请确认使用支持图片输入的视觉模型后重试。`, 'empty_response');
  }
  return answer;
}

function errorDetailFromPayload(data: any, rawText = ''): string {
  let detail = '';
  if (data && data.error) detail = typeof data.error === 'string' ? data.error : (data.error.message || data.error.code || '');
  else if (data && (data.message || data.msg)) detail = data.message || data.msg;
  else if (data && data.detail) detail = typeof data.detail === 'string' ? data.detail : (data.detail.message || '');
  if (!detail) detail = rawText || '';
  return String(detail).replace(/\s+/g, ' ').trim().slice(0, 300);
}

export function buildVisionHttpError(status: number, detail: string, isQwen: boolean, retried = false): string {
  let friendly = `接口返回 ${status}`;
  if (status === 401 || status === 403) {
    friendly += '（API Key 无效，或当前 Key 没有该模型的权限，请检查 API Key 和服务商设置）';
  } else if (status === 402) {
    friendly += '（账户余额或免费额度不足，请检查服务商额度，或更换免费/其他模型）';
  } else if (status === 404) {
    friendly += isQwen ? '（请检查百炼模型名称、开通状态和北京地域 Key 权限）' : '（接口地址或模型不可用，请检查 API 地址、模型名称/接入点 ID，或更换可用模型）';
  } else if (status === 429) {
    friendly += retried ? '（请求过于频繁或额度不足，已自动重试一次仍失败，请稍后重试或更换模型）' : '（请求过于频繁或额度不足，请稍后重试或更换模型）';
  } else if (status >= 500 && status <= 599) {
    friendly += retried ? '（服务商暂时不可用，已自动重试一次仍失败，请稍后重试）' : '（服务商暂时不可用，请稍后重试）';
  } else if (status === 400) {
    if (/image|vision|multimodal|unsupported/i.test(detail)) {
      friendly += '（当前模型或接口可能不支持图片输入，请更换支持识图的视觉模型）';
    } else if (/model|模型|not found|unavailable|not available|deprecated|does not exist/i.test(detail)) {
      friendly += '（模型名称可能不可用或已下线，请检查模型名称/接入点，或更换视觉模型）';
    } else {
      friendly += '（请求参数可能不被当前模型支持，请检查模型与接口设置）';
    }
  } else if (status === 413) {
    friendly += '（请求内容过大，请裁剪截图或降低图片尺寸后重试）';
  }
  return friendly + (detail ? '：' + detail : '');
}

function throwForHttpError(status: number, detail: string, isQwen: boolean, retried = false): never {
  const code = status === 401 || status === 403 ? 'unauthorized' : status === 402 ? 'quota_exceeded' : status === 429 ? 'rate_limit' : 'upstream_error';
  throw new QwenApiError(buildVisionHttpError(status, detail, isQwen, retried), code, status);
}

export function parseRetryAfterMs(value: string | null | undefined, maxMs = VISION_MAX_RETRY_AFTER_MS): number | null {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (/^\d+(?:\.\d+)?$/.test(text)) return Math.min(maxMs, Math.max(0, Math.ceil(Number(text) * 1000)));
  const ts = Date.parse(text);
  if (Number.isFinite(ts)) return Math.min(maxMs, Math.max(0, ts - Date.now()));
  return null;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new QwenApiError('已取消 AI 识别', 'cancelled')); return; }
    const onAbort = () => { clearTimeout(timer); reject(new QwenApiError('已取消 AI 识别', 'cancelled')); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, Math.max(0, ms));
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function readResponseTextLimited(resp: Response, maxBytes = VISION_RESPONSE_MAX_BYTES): Promise<string> {
  const declared = Number(resp.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw new QwenApiError('接口返回内容过大，无法读取', 'bad_response');
  const body: any = resp.body;
  if (body && typeof body.getReader === 'function') {
    const reader = body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const arr = value instanceof Uint8Array ? value : new Uint8Array(value);
          total += arr.byteLength;
          if (total > maxBytes) { try { await reader.cancel(); } catch { /* ignore */ } throw new QwenApiError('接口返回内容过大，无法读取', 'bad_response'); }
          chunks.push(arr);
        }
      }
    } finally { try { reader.releaseLock(); } catch { /* ignore */ } }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) { merged.set(c, offset); offset += c.byteLength; }
    return new TextDecoder('utf-8').decode(merged);
  }
  const text = await resp.text();
  if (text.length > maxBytes) throw new QwenApiError('接口返回内容过大，无法读取', 'bad_response');
  return text;
}

function createIdempotencyKey(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch { /* ignore */ }
  return 'hotpot-vision-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

export interface RecognizeOptions {
  imageDataUrls: string[];
  settings: AiSettings;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  noteHint?: string;
  retryDelayMs?: number;
  maxRetries?: number;
}

interface VisionChatOptions {
  settings: AiSettings;
  payload: Record<string, unknown>;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  retryDelayMs?: number;
  maxRetries?: number;
  timeoutLabel?: string;
}

interface VisionChatResult {
  endpoint: string;
  model: string;
  answer: string;
}

// 识图与连接测试共用的请求执行器：配置校验、请求头、Idempotency-Key、enable_thinking、
// fetch、超时与取消、响应体大小限制、HTTP 错误映射、重试与响应内容解析
async function requestVisionCompletion(opts: VisionChatOptions): Promise<VisionChatResult> {
  const s = opts.settings;
  const preset = getProviderPreset(s.provider);
  const baseUrl = (s.baseUrl || preset.baseUrl || '').trim();
  const model = (s.model || preset.model || '').trim();
  const apiKey = String(s.apiKey || '').trim();
  const configError = validateAiSettings({ provider: s.provider, apiKey, model, baseUrl });
  if (configError) {
    const code = /API Key/.test(configError) ? 'missing_api_key' : /已下线/.test(configError) ? 'model_deprecated' : 'invalid_config';
    throw new QwenApiError(configError, code);
  }
  const endpoint = buildChatEndpoint(baseUrl);
  const isQwen = /dashscope\.aliyuncs\.com/i.test(endpoint);

  const payload: Record<string, unknown> = { ...opts.payload, model };
  // 对齐 coffee-diary：百炼上的思考模型识图/连接测试必须关闭思考（不支持的旧式视觉模型不传）
  if (shouldDisableThinking(baseUrl, model)) payload.enable_thinking = false;

  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Idempotency-Key': createIdempotencyKey() };
  if (apiKey) headers.Authorization = 'Bearer ' + apiKey;

  const fetchFn = opts.fetchImpl || fetch;
  const timeoutMs = opts.timeoutMs ?? VISION_REQUEST_TIMEOUT_MS;
  const maxRetries = opts.maxRetries ?? 1;
  const retryDelayMs = opts.retryDelayMs ?? VISION_RETRY_DEFAULT_DELAY_MS;
  const timeoutMessage = `${opts.timeoutLabel ?? '识图'}超时：模型或网络在 ${Math.round(timeoutMs / 1000)} 秒内没有完成响应。请检查网络后重试，或更换更快的视觉模型。`;
  const externalSignal = opts.signal;
  const bodyText = JSON.stringify(payload);

  for (let attempt = 0; ; attempt += 1) {
    if (externalSignal?.aborted) throw new QwenApiError('已取消 AI 识别', 'cancelled');
    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
      let resp: Response;
      try {
        resp = await fetchFn(endpoint, {
          method: 'POST',
          headers,
          body: bodyText,
          redirect: 'error',
          credentials: 'omit',
          signal: controller.signal,
        });
      } catch (err: any) {
        if (externalSignal?.aborted) throw new QwenApiError('已取消 AI 识别', 'cancelled');
        if (timedOut) throw new QwenApiError(timeoutMessage, 'timeout');
        if (err?.name === 'AbortError') throw new QwenApiError('已取消 AI 识别', 'cancelled');
        throw new QwenApiError(`请求没有发出去或响应中断（${err?.message || '网络异常'}）：请检查网络、API 地址，或服务商是否允许浏览器跨域（CORS）调用。`, 'network_error');
      }
      let rawText = '';
      try {
        rawText = await readResponseTextLimited(resp);
      } catch (readErr: any) {
        if (externalSignal?.aborted) throw new QwenApiError('已取消 AI 识别', 'cancelled');
        if (timedOut) throw new QwenApiError(timeoutMessage, 'timeout');
        if (readErr instanceof QwenApiError) throw readErr;
        if (!resp.ok) rawText = '';
        else throw new QwenApiError('读取模型响应失败，请稍后重试', 'network_error');
      }
      let json: any = null;
      try { json = rawText ? JSON.parse(rawText) : null; } catch { json = null; }
      if (!resp.ok) {
        const detail = errorDetailFromPayload(json, rawText);
        if (isRetryableStatus(resp.status) && attempt < maxRetries) {
          const retryAfter = parseRetryAfterMs(resp.headers?.get?.('retry-after'));
          await waitWithSignal(retryAfter ?? retryDelayMs, externalSignal);
          continue;
        }
        throwForHttpError(resp.status, detail, isQwen, attempt > 0);
      }
      if (!json || typeof json !== 'object') {
        throw new QwenApiError('接口返回的内容不是有效 JSON，请检查 API 地址或稍后重试', 'bad_response');
      }
      const answer = parseVisionCompletionPayload(json);
      return { endpoint, model, answer };
    } finally {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function recognizeHotpot(opts: RecognizeOptions): Promise<HotpotRecognition> {
  const images = (opts.imageDataUrls || []).filter(s => typeof s === 'string' && s.startsWith('data:image/')).slice(0, 4);
  if (images.length === 0) throw new QwenApiError('请先上传至少一张有效的图片', 'no_image');
  const userText = buildPrompt() + (opts.noteHint ? `\n用户补充提示：${opts.noteHint.slice(0, 100)}` : '') + (images.length > 1 ? '\n这些图片可能包含同一顿火锅的锅底、菜品或小票，请综合识别；重复的内容只计一次。' : '');
  const { answer } = await requestVisionCompletion({
    settings: opts.settings,
    payload: {
      stream: false,
      max_tokens: VISION_MAX_TOKENS,
      messages: [
        { role: 'system', content: '你是一个严谨的中文火锅美食与票据 OCR 助手。请严格按指定 JSON 格式输出；只输出 JSON，不要输出 Markdown 代码块、解释或多余文字。' },
        { role: 'user', content: [{ type: 'text', text: userText }, ...images.map(url => ({ type: 'image_url', image_url: { url } }))] },
      ],
    },
    signal: opts.signal,
    timeoutMs: opts.timeoutMs,
    fetchImpl: opts.fetchImpl,
    retryDelayMs: opts.retryDelayMs,
    maxRetries: opts.maxRetries,
  });
  const parsed = extractJsonObject(answer);
  return normalizeRecognition(parsed);
}

// 轻量连接测试：复用识图的同一条请求链路（配置校验、鉴权、幂等键、关闭思考、响应解析），发送一条极简非流式文本请求；永不向外抛异常
export async function testVisionConnection(settings: AiSettings, options?: { fetchImpl?: typeof fetch; timeoutMs?: number; maxRetries?: number }): Promise<{ ok: boolean; message: string }> {
  try {
    const { model } = await requestVisionCompletion({
      settings,
      payload: {
        stream: false,
        max_tokens: 64,
        messages: [
          { role: 'system', content: '你是连接测试助手，只返回一行 JSON，不要输出其他内容。' },
          { role: 'user', content: '请只回复 {"ok":true}，不要输出代码块或解释。' },
        ],
      },
      fetchImpl: options?.fetchImpl,
      timeoutMs: options?.timeoutMs ?? VISION_CONNECT_TIMEOUT_MS,
      maxRetries: options?.maxRetries ?? 0,
      timeoutLabel: '连接测试',
    });
    return { ok: true, message: model + ' 连接正常，可以开始识图了' };
  } catch (err) {
    if (err instanceof QwenApiError) return { ok: false, message: err.message };
    const detail = err instanceof Error && err.message ? err.message : '未知错误';
    return { ok: false, message: '连接测试失败（' + detail + '），请稍后重试' };
  }
}
