// 通义千问（阿里云百炼 DashScope）本地/生产同源代理
// 安全约束：禁止把服务端 DASHSCOPE_API_KEY 发往客户端可控的上游地址；代理上游仅限百炼官方域名
const DEFAULT_BASE = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
const MAX_BODY_BYTES = 16 * 1024 * 1024; // 16MB 上限，防止超大图片占满内存

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('请求体超过 16MB 上限'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function isOfficialDashscopeBase(rawBase) {
  try {
    const u = new URL(String(rawBase || '').trim());
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    const officialHost = h === 'dashscope.aliyuncs.com' || h === 'dashscope-intl.aliyuncs.com' || h.endsWith('.maas.aliyuncs.com');
    if (!officialHost) return false;
    const cleanPath = u.pathname.replace(/\/+$/, '');
    return cleanPath === '/compatible-mode/v1' || cleanPath.startsWith('/compatible-mode/');
  } catch { return false; }
}

function resolveTargetUrl(base) {
  const clean = String(base || DEFAULT_BASE).trim().replace(/\/+$/, '');
  const u = new URL(clean);
  if (u.protocol !== 'https:') throw Object.assign(new Error('接口地址必须使用 HTTPS'), { statusCode: 400 });
  return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
}

function isLoopbackSocket(req) {
  const addr = String(req.socket?.remoteAddress || '');
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  // 非浏览器请求没有 Origin：只有当连接来自本机回环时才允许使用服务端 Key，防止局域网/公网脚本匿名消耗额度
  if (!origin || typeof origin !== 'string') return isLoopbackSocket(req);
  try {
    const o = new URL(origin);
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    return o.host === host;
  } catch { return false; }
}

export async function handleQwenProxy(req, res) {
  const url = (req.url || '').split('?')[0];
  if (url === '/api/qwen/status' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      hasServerKey: Boolean(process.env.DASHSCOPE_API_KEY && process.env.DASHSCOPE_API_KEY.trim()),
      defaultModel: process.env.QWEN_MODEL || 'qwen-vl-plus',
      defaultBaseUrl: process.env.QWEN_BASE_URL || DEFAULT_BASE,
    });
    return true;
  }
  if (url !== '/api/qwen/chat/completions') return false;
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: { message: '仅支持 POST 请求' } });
    return true;
  }
  try {
    const raw = await readBody(req);
    let body;
    try { body = JSON.parse(raw); } catch {
      sendJson(res, 400, { error: { code: 'invalid_json', message: '请求体不是合法 JSON' } });
      return true;
    }
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      sendJson(res, 400, { error: { code: 'invalid_messages', message: 'messages 不能为空' } });
      return true;
    }
    const headerKey = req.headers['x-qwen-api-key'];
    const clientKey = (typeof headerKey === 'string' && headerKey.trim()) ? headerKey.trim() : '';
    const serverKey = (process.env.DASHSCOPE_API_KEY || '').trim();
    const usingServerKey = !clientKey;
    const apiKey = clientKey || serverKey;
    if (!apiKey) {
      sendJson(res, 401, { error: { code: 'missing_api_key', message: '未配置百炼 API Key，请在「我的 → AI 识图设置」中填写，或在环境变量 DASHSCOPE_API_KEY 中设置' } });
      return true;
    }
    if (usingServerKey && !isSameOrigin(req)) {
      sendJson(res, 403, { error: { code: 'forbidden_origin', message: '跨站请求禁止使用服务端 API Key，请在同源页面内操作或填写自己的 Key' } });
      return true;
    }

    const headerBase = req.headers['x-qwen-base-url'];
    const clientBase = (typeof headerBase === 'string' && headerBase.trim()) ? headerBase.trim() : '';
    const serverBase = (process.env.QWEN_BASE_URL || DEFAULT_BASE).trim();
    let chosenBase;
    if (usingServerKey) {
      // 使用服务端 Key 时彻底忽略客户端指定的上游地址，只能请求管理员配置的上游
      chosenBase = serverBase;
    } else {
      if (clientBase) {
        if (!isOfficialDashscopeBase(clientBase)) {
          sendJson(res, 400, { error: { code: 'invalid_base_url', message: '同源代理仅支持百炼官方接口域名（dashscope.aliyuncs.com 等）；自定义接口地址请关闭同源代理后直连' } });
          return true;
        }
        chosenBase = clientBase;
      } else {
        chosenBase = serverBase;
      }
    }
    const targetUrl = resolveTargetUrl(chosenBase);
    const payload = {
      ...body,
      model: typeof body.model === 'string' && body.model.trim() ? body.model.trim() : (process.env.QWEN_MODEL || 'qwen-vl-plus'),
      stream: false,
    };
    const upstream = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(95000),
    });
    const text = await upstream.text();
    res.statusCode = upstream.status;
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(text);
    return true;
  } catch (err) {
    const e = err;
    if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
      if (!res.writableEnded) sendJson(res, 504, { error: { code: 'timeout', message: '连接通义千问超时，请稍后重试' } });
      return true;
    }
    if (!res.writableEnded) {
      const status = (e && e.statusCode) || 502;
      sendJson(res, status, { error: { code: status === 413 ? 'payload_too_large' : 'upstream_unreachable', message: (e && e.message) || '无法连接通义千问服务' } });
    }
    return true;
  }
}
