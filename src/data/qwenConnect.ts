// 轻量连接测试：验证百炼 API Key / 同源代理是否可用（仅发送一条极简文本请求）
import { DEFAULT_QWEN_BASE_URL, DEFAULT_QWEN_MODEL } from '../services/qwen';
import type { AiSettings } from '../domain/types';

function directChatEndpoint(baseUrl: string): string {
  const base = (baseUrl || DEFAULT_QWEN_BASE_URL).trim().replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : base + '/chat/completions';
}

export const QWEN_CONNECT_TIMEOUT_MS = 20000;
export const QWEN_PROXY_ENDPOINT = '/api/qwen/chat/completions';

// 与 services/qwen.ts 中 recognizeHotpot 保持一致的地址解析逻辑
export function resolveQwenChatEndpoint(settings: AiSettings): string {
  if (settings.useProxy) return QWEN_PROXY_ENDPOINT;
  const base = (settings.baseUrl || DEFAULT_QWEN_BASE_URL).trim().replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : base + '/chat/completions';
}

function friendlyHttpError(status: number, upstreamMessage: string, useProxy: boolean): string {
  const msg = upstreamMessage.trim();
  if (status === 401 || /Invalid API-key|Unauthorized|invalid_api_key|missing_api_key/i.test(msg)) {
    return useProxy
      ? 'API Key 无效或未配置：请在设置里填写百炼 API Key，或在服务端配置 DASHSCOPE_API_KEY 环境变量'
      : 'API Key 无效或未配置，请检查「百炼 API Key」是否填写正确';
  }
  if (status === 429) return '调用过于频繁或额度受限，请稍后重试（也请确认百炼账户额度充足）';
  if (status === 400) return '请求被拒绝：' + (msg || '请检查模型名称与接口地址是否正确');
  if (status === 403) return '没有权限调用该模型，请在阿里云百炼控制台确认已开通对应模型';
  if (status === 404) return '接口地址或模型不存在，请检查「高级设置」中的 Base URL 与模型名称';
  if (status === 405) return '同源代理接口不支持该请求，请确认服务端已部署最新版代理';
  if (status >= 500) return '通义千问服务暂时不可用（HTTP ' + status + '），请稍后重试';
  return msg ? '连接失败（HTTP ' + status + '）：' + msg : '连接失败（HTTP ' + status + '）';
}

export async function testQwenConnection(settings: AiSettings): Promise<{ ok: boolean; message: string }> {
  const useProxy = Boolean(settings.useProxy);
  const apiKey = (settings.apiKey || '').trim();
  const baseUrl = (settings.baseUrl || DEFAULT_QWEN_BASE_URL).trim() || DEFAULT_QWEN_BASE_URL;
  const model = (settings.model || DEFAULT_QWEN_MODEL).trim() || DEFAULT_QWEN_MODEL;

  if (!useProxy && !apiKey) {
    return { ok: false, message: '浏览器直连模式需要先填写百炼 API Key；也可以开启「使用同源代理」，由服务端 DASHSCOPE_API_KEY 提供 Key' };
  }
  if (!useProxy && !/^https?:\/\//i.test(baseUrl)) {
    return { ok: false, message: '接口 Base URL 格式不正确，应以 https:// 开头（本地调试可用 http://localhost）' };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (useProxy) {
    if (apiKey) headers['x-qwen-api-key'] = apiKey;
    if (baseUrl !== DEFAULT_QWEN_BASE_URL) headers['x-qwen-base-url'] = baseUrl;
  } else {
    headers['Authorization'] = 'Bearer ' + apiKey;
  }

  const payload = {
    model,
    messages: [
      { role: 'system', content: '你是连接测试助手，只返回一行 JSON，不要输出其他内容。' },
      { role: 'user', content: '请只回复 {"ok":true,"summary":"连接正常"}，不要输出代码块或解释。' },
    ],
    temperature: 0,
    max_tokens: 48,
    stream: false,
  };

  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = QWEN_CONNECT_TIMEOUT_MS;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const timeoutMessage = '连接超时（超过 ' + Math.round(timeoutMs / 1000) + ' 秒），请检查网络后重试';
  const endpoint = resolveQwenChatEndpoint({ ...settings, useProxy, baseUrl });

  type FetchOutcome = { networkError: true; detail: string } | { networkError: false; resp: Response; rawText: string; json: any; contentType: string };
  const doFetch = async (url: string, reqHeaders: Record<string, string>): Promise<FetchOutcome> => {
    try {
      const resp = await fetch(url, { method: 'POST', headers: reqHeaders, body: JSON.stringify(payload), signal: controller.signal });
      let rawText = '';
      try { rawText = await resp.text(); } catch { if (timedOut) return { networkError: true, detail: '__TIMEOUT__' }; rawText = ''; }
      let json: any = null;
      try { json = rawText ? JSON.parse(rawText) : null; } catch { json = null; }
      return { networkError: false, resp, rawText, json, contentType: (resp.headers?.get?.('content-type') || '').toLowerCase() };
    } catch (err: unknown) {
      if (timedOut || (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError')) {
        return { networkError: true, detail: '__TIMEOUT__' };
      }
      return { networkError: true, detail: err instanceof Error && err.message ? err.message : '网络异常' };
    }
  };

  const expectChatOk = (outcome: Extract<FetchOutcome, { networkError: false }>, modeUseProxy: boolean): { ok: boolean; message: string } => {
    const { resp, rawText, json } = outcome;
    if (!resp.ok) {
      const upstreamMsg = typeof json?.error?.message === 'string' ? json.error.message : typeof json?.message === 'string' ? json.message : rawText.slice(0, 160);
      return { ok: false, message: friendlyHttpError(resp.status, String(upstreamMsg || ''), modeUseProxy) };
    }
    const content = json?.choices?.[0]?.message?.content;
    if (content === undefined || content === null) {
      return {
        ok: false,
        message: modeUseProxy
          ? '同源代理返回内容异常：当前页面可能部署在纯静态托管（如 GitHub Pages），请填写百炼 API Key 后自动直连，或开启同源代理'
          : '接口返回格式异常：请检查 Base URL 是否为兼容 OpenAI chat/completions 的地址',
      };
    }
    return { ok: true, message: model + ' 连接正常，可以开始识图了' };
  };

  try {
    const first = await doFetch(endpoint, headers);
    if (first.networkError) {
      if (first.detail === '__TIMEOUT__') return { ok: false, message: timeoutMessage };
      if (useProxy && apiKey) {
        const direct = await doFetch(directChatEndpoint(baseUrl), { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey });
        if (direct.networkError) return { ok: false, message: direct.detail === '__TIMEOUT__' ? timeoutMessage : '无法连接 AI 服务（' + direct.detail + '）。请检查网络后重试' };
        return expectChatOk(direct, false);
      }
      return { ok: false, message: '无法连接 AI 服务（' + first.detail + '）。若直连遇到跨域限制，请开启「使用同源代理」' };
    }

    const proxyUnavailable = useProxy && (
      (!first.resp.ok && (first.resp.status === 404 || first.resp.status === 405 || first.resp.status === 501)) ||
      (first.contentType.includes('text/html') && first.json === null) ||
      (first.resp.ok && first.json?.choices?.[0]?.message?.content === undefined)
    );
    if (proxyUnavailable && apiKey) {
      const direct = await doFetch(directChatEndpoint(baseUrl), { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey });
      if (direct.networkError) return { ok: false, message: direct.detail === '__TIMEOUT__' ? timeoutMessage : '无法连接 AI 服务（' + direct.detail + '）。请检查网络后重试' };
      return expectChatOk(direct, false);
    }
    if (proxyUnavailable && !apiKey) {
      return { ok: false, message: '当前页面没有可用的同源代理（静态托管如 GitHub Pages 即如此）。请先填写百炼 API Key，保存后会自动改用浏览器直连。' };
    }
    return expectChatOk(first, useProxy);
  } finally {
    clearTimeout(timer);
  }
}
