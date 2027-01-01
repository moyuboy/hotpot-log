// 通义千问（阿里云百炼 DashScope）本地/生产同源代理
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

function resolveTargetUrl(rawBase) {
  const clean = String(rawBase || DEFAULT_BASE).trim().replace(/\/+$/, '');
  const u = new URL(clean);
  const isLocalHttp = u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  if (u.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('接口地址必须使用 HTTPS（本地调试 localhost 除外）');
  }
  return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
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
    const apiKey = (typeof headerKey === 'string' && headerKey.trim()) ? headerKey.trim() : (process.env.DASHSCOPE_API_KEY || '').trim();
    if (!apiKey) {
      sendJson(res, 401, { error: { code: 'missing_api_key', message: '未配置百炼 API Key，请在「我的 → AI 识图设置」中填写，或在环境变量 DASHSCOPE_API_KEY 中设置' } });
      return true;
    }
    const headerBase = req.headers['x-qwen-base-url'];
    const targetUrl = resolveTargetUrl(typeof headerBase === 'string' && headerBase.trim() ? headerBase : (process.env.QWEN_BASE_URL || DEFAULT_BASE));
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
