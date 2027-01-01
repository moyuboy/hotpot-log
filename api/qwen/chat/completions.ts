// Vercel Serverless Function：生产环境同源代理 /api/qwen/chat/completions
// 部署到 Vercel 时在项目 Environment Variables 设置 DASHSCOPE_API_KEY，无需把 Key 暴露给前端
export const config = { maxDuration: 60 };

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: { message: '仅支持 POST' } });
    return;
  }
  const apiKey = (req.headers['x-qwen-api-key'] || process.env.DASHSCOPE_API_KEY || '').toString().trim();
  if (!apiKey) {
    res.status(401).json({ error: { code: 'missing_api_key', message: '未配置 DASHSCOPE_API_KEY，请在服务端环境变量或 App 设置页填写 API Key' } });
    return;
  }
  try {
    const base = (req.headers['x-qwen-base-url'] || process.env.QWEN_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').toString().trim().replace(/\/+$/, '');
    const u = new URL(base);
    if (u.protocol !== 'https:') { res.status(400).json({ error: { message: '接口地址必须使用 HTTPS' } }); return; }
    const target = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const upstream = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({ ...body, stream: false }),
      signal: AbortSignal.timeout(55000),
    });
    const text = await upstream.text();
    res.status(upstream.status).setHeader('Content-Type', 'application/json; charset=utf-8').send(text);
  } catch (err: any) {
    res.status(502).json({ error: { message: `代理转发失败：${err?.message || '未知错误'}` } });
  }
}
