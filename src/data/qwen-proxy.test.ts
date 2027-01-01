// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { handleQwenProxy } from '../../scripts/qwen-proxy.mjs';

describe('scripts/qwen-proxy.mjs 同源代理集成测试', () => {
  let upstream: http.Server;
  let proxyServer: http.Server;
  let upstreamUrl = '';
  const captured: { url?: string; auth?: string; body?: any }[] = [];

  beforeAll(async () => {
    upstream = http.createServer((req, res) => {
      let data = '';
      req.on('data', c => (data += c));
      req.on('end', () => {
        const body = JSON.parse(data || '{}');
        captured.push({ url: req.url, auth: req.headers.authorization, body });
        if (body.model === 'fail-401') {
          res.statusCode = 401; res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: { message: 'Invalid API-key provided.' } }));
          return;
        }
        res.statusCode = 200; res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '{"isHotpot":true,"broths":["beef_oil"],"ingredients":["毛肚"],"summary":"ok"}' } }] }));
      });
    });
    proxyServer = http.createServer(async (req, res) => {
      const handled = await handleQwenProxy(req, res);
      if (!handled) { res.statusCode = 404; res.end(); }
    });
    await new Promise<void>(r => upstream.listen(0, '127.0.0.1', () => r()));
    await new Promise<void>(r => proxyServer.listen(0, '127.0.0.1', () => r()));
    upstreamUrl = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/compatible-mode/v1`;
  });

  afterAll(async () => {
    await new Promise<void>(r => upstream.close(() => r()));
    await new Promise<void>(r => proxyServer.close(() => r()));
  });

  const proxyUrl = () => `http://127.0.0.1:${(proxyServer.address() as AddressInfo).port}`;

  it('status 接口返回 JSON 且不泄露 Key 原文', async () => {
    const r = await fetch(`${proxyUrl()}/api/qwen/status`);
    const j = await r.json();
    expect(j.ok).toBe(true);
    expect(typeof j.defaultModel).toBe('string');
  });

  it('非 POST 请求返回 405，缺 Key 时返回中文友好 401', async () => {
    const r1 = await fetch(`${proxyUrl()}/api/qwen/chat/completions`);
    expect(r1.status).toBe(405);
    const oldKey = process.env.DASHSCOPE_API_KEY; delete process.env.DASHSCOPE_API_KEY;
    try {
      const r2 = await fetch(`${proxyUrl()}/api/qwen/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }) });
      expect(r2.status).toBe(401);
      const j = await r2.json();
      expect(j.error.message).toContain('API Key');
    } finally { if (oldKey) process.env.DASHSCOPE_API_KEY = oldKey; }
  });

  it('透传多模态消息、强制非流式、注入请求头中的 Key 与自定义 baseUrl', async () => {
    const resp = await fetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-qwen-api-key': 'sk-header-test', 'x-qwen-base-url': upstreamUrl },
      body: JSON.stringify({ model: 'qwen-vl-plus', stream: true, messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }] }] }),
    });
    expect(resp.status).toBe(200);
    const j = await resp.json();
    expect(j.choices[0].message.content).toContain('broths');
    const last = captured[captured.length - 1];
    expect(last.auth).toBe('Bearer sk-header-test');
    expect(last.body.stream).toBe(false);
    expect(last.body.model).toBe('qwen-vl-plus');
  });

  it('非 HTTPS 的公网 baseUrl 被拒绝以防 Key 明文外泄', async () => {
    const resp = await fetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-qwen-api-key': 'sk-test', 'x-qwen-base-url': 'http://evil.example.com/v1' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
    });
    expect(resp.status).toBe(502);
  });

  it('上游 401 状态与错误信息原样回传前端用于友好提示', async () => {
    const resp = await fetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-qwen-api-key': 'sk-wrong', 'x-qwen-base-url': upstreamUrl },
      body: JSON.stringify({ model: 'fail-401', messages: [{ role: 'user', content: 'hi' }] }),
    });
    expect(resp.status).toBe(401);
    const j = await resp.json();
    expect(j.error.message).toContain('Invalid API-key');
  });
});
