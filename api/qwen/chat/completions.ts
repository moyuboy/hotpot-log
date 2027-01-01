// Vercel Serverless Function：生产环境同源代理 /api/qwen/chat/completions
// 安全约束：使用服务端 DASHSCOPE_API_KEY 时完全忽略客户端指定的上游；客户端 Key 时仅允许百炼官方域名
export const config = { maxDuration: 60 };

const DEFAULT_BASE = 'https://dashscope.aliyuncs.com/compatible-mode/v1';

function isOfficialDashscopeBase(rawBase: unknown): boolean {
  try {
    const u = new URL(String(rawBase || '').trim());
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    const officialHost = h === 'dashscope.aliyuncs.com' || h === 'dashscope-intl.aliyuncs.com' || h.endsWith('.maas.aliyuncs.com');
    if (!officialHost) return false;
    const p = u.pathname.replace(/\/+$/, '');
    return p === '/compatible-mode/v1' || p.startsWith('/compatible-mode/');
  } catch { return false; }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: { message: '仅支持 POST' } });
    return;
  }
  try {
    const rawHeaderKey = req.headers['x-qwen-api-key'];
    const clientKey = (Array.isArray(rawHeaderKey) ? rawHeaderKey[0] : rawHeaderKey || '').toString().trim();
    const serverKey = (process.env.DASHSCOPE_API_KEY || '').toString().trim();
    const apiKey = clientKey || serverKey;
    const usingServerKey = !clientKey;
    if (!apiKey) {
      res.status(401).json({ error: { code: 'missing_api_key', message: '未配置 DASHSCOPE_API_KEY，请在服务端环境变量或 App 设置页填写 API Key' } });
      return;
    }
    if (usingServerKey) {
      if (!req.headers.origin) {
        res.status(403).json({ error: { code: 'forbidden_origin', message: '缺少 Origin 的脚本请求禁止使用服务端 API Key，请在 App 中填写自己的百炼 Key' } });
        return;
      }
      try {
        const originHost = new URL(String(req.headers.origin)).host;
        const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
        if (originHost !== reqHost) {
          res.status(403).json({ error: { code: 'forbidden_origin', message: '跨站请求禁止使用服务端 API Key，请填写自己的 Key 或从同源页面调用' } });
          return;
        }
      } catch { res.status(403).json({ error: { code: 'forbidden_origin', message: '非法的 Origin 请求头' } }); return; }
    }
    const rawBaseHeader = req.headers['x-qwen-base-url'];
    const clientBase = (Array.isArray(rawBaseHeader) ? rawBaseHeader[0] : rawBaseHeader || '').toString().trim();
    const serverBase = (process.env.QWEN_BASE_URL || DEFAULT_BASE).toString().trim();
    let base: string;
    if (usingServerKey) {
      base = serverBase;
    } else if (clientBase) {
      if (!isOfficialDashscopeBase(clientBase)) {
        res.status(400).json({ error: { code: 'invalid_base_url', message: '同源代理仅支持百炼官方接口域名；自定义接口请关闭同源代理后直连' } });
        return;
      }
      base = clientBase;
    } else {
      base = serverBase;
    }
    const baseUrl = new URL(base);
    if (baseUrl.protocol !== 'https:' || baseUrl.username || baseUrl.password) {
      res.status(400).json({ error: { code: 'invalid_base_url', message: '接口地址必须使用 HTTPS' } });
      return;
    }
    const cleanBase = base.replace(/\/+$/, '');
    const target = cleanBase.endsWith('/chat/completions') ? cleanBase : `${cleanBase}/chat/completions`;
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const payload = { ...body, model: typeof body.model === 'string' && body.model.trim() ? body.model.trim() : (process.env.QWEN_MODEL || 'qwen-vl-plus'), stream: false };
    const upstream = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(55000),
    });
    const text = await upstream.text();
    res.status(upstream.status).setHeader('Content-Type', 'application/json; charset=utf-8').send(text);
  } catch (err: any) {
    res.status(502).json({ error: { message: `代理转发失败：${err?.message || '未知错误'}` } });
  }
}
