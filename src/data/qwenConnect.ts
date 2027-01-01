// 轻量连接测试：用与识图完全相同的服务商/模型/鉴权配置发送一条极简文本请求（对齐 coffee-diary 的直连方式）
import {
  DEFAULT_QWEN_BASE_URL, DEFAULT_QWEN_MODEL, VISION_MAX_TOKENS,
  buildChatEndpoint, buildVisionHttpError, getProviderPreset, validateAiSettings,
} from '../services/qwen';
import type { AiSettings } from '../domain/types';

export const QWEN_CONNECT_TIMEOUT_MS = 20000;
export const QWEN_PROXY_ENDPOINT = '/api/qwen/chat/completions'; // 兼容旧导出；当前统一直连

export function resolveQwenChatEndpoint(settings: Pick<AiSettings, 'baseUrl'> & { useProxy?: boolean }): string {
  return buildChatEndpoint(settings.baseUrl || '');
}

function safeErrorDetail(json: any, rawText: string): string {
  let detail = '';
  if (json && json.error) detail = typeof json.error === 'string' ? json.error : (json.error.message || json.error.code || '');
  else if (json && (json.message || json.msg)) detail = json.message || json.msg;
  else if (json && json.detail) detail = typeof json.detail === 'string' ? json.detail : (json.detail.message || '');
  if (!detail) detail = rawText || '';
  return String(detail).replace(/\s+/g, ' ').trim().slice(0, 300);
}

export async function testQwenConnection(settings: AiSettings): Promise<{ ok: boolean; message: string }> {
  const preset = getProviderPreset(settings.provider);
  const baseUrl = (settings.baseUrl || preset.baseUrl || '').trim();
  const model = (settings.model || preset.model || '').trim();
  const apiKey = String(settings.apiKey || '').trim();
  const validationError = validateAiSettings({ provider: settings.provider, apiKey, model, baseUrl });
  if (validationError) return { ok: false, message: validationError };

  const endpoint = buildChatEndpoint(baseUrl);
  const isQwen = /dashscope\.aliyuncs\.com/i.test(endpoint);
  const isDefaultQwenModel = endpoint === buildChatEndpoint(DEFAULT_QWEN_BASE_URL) && model === DEFAULT_QWEN_MODEL;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') headers['Idempotency-Key'] = crypto.randomUUID();
  } catch { /* ignore */ }

  const payload: Record<string, unknown> = {
    model,
    stream: false,
    max_tokens: 48,
    messages: [
      { role: 'system', content: '你是连接测试助手，只返回一行 JSON，不要输出其他内容。' },
      { role: 'user', content: '请只回复 {"ok":true,"summary":"连接正常"}，不要输出代码块或解释。' },
    ],
  };
  if (isDefaultQwenModel) payload.enable_thinking = false;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = QWEN_CONNECT_TIMEOUT_MS;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const timeoutMessage = '连接超时（超过 ' + Math.round(timeoutMs / 1000) + ' 秒），请检查网络后重试';

  try {
    let resp: Response;
    try {
      resp = await fetch(endpoint, {
        method: 'POST', headers, body: JSON.stringify(payload),
        redirect: 'error', credentials: 'omit', signal: controller.signal,
      });
    } catch (err: unknown) {
      if (timedOut) return { ok: false, message: timeoutMessage };
      if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') return { ok: false, message: timeoutMessage };
      const detail = err instanceof Error && err.message ? err.message : '网络异常';
      return { ok: false, message: '无法连接 AI 服务（' + detail + '）。请检查网络、API 地址，或服务商是否允许浏览器跨域（CORS）调用' };
    }
    let rawText = '';
    try { rawText = await resp.text(); } catch { if (timedOut) return { ok: false, message: timeoutMessage }; rawText = ''; }
    let json: any = null;
    try { json = rawText ? JSON.parse(rawText) : null; } catch { json = null; }

    if (!resp.ok) {
      return { ok: false, message: buildVisionHttpError(resp.status, safeErrorDetail(json, rawText), isQwen) };
    }
    const content = json?.choices?.[0]?.message?.content;
    if (content === undefined || content === null || (typeof content === 'string' && !content.trim())) {
      return { ok: false, message: '接口返回格式异常：没有拿到识别内容。请确认模型支持图片输入并返回了 JSON，或检查 API 地址/模型名称是否正确' };
    }
    return { ok: true, message: model + ' 连接正常，可以开始识图了' };
  } finally {
    clearTimeout(timer);
  }
}
