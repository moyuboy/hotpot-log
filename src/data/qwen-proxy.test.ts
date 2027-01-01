// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { handleQwenProxy } from '../../scripts/qwen-proxy.mjs';

const httpFetch = globalThis.fetch.bind(globalThis);
const OFFICIAL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
const INTL = 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1';

describe('scripts/qwen-proxy.mjs 同源代理与安全边界', () => {
  let proxyServer: http.Server;

  beforeAll(async () => {
    proxyServer = http.createServer(async (req, res) => {
      const handled = await handleQwenProxy(req, res);
      if (!handled) { res.statusCode = 404; res.end(); }
    });
    await new Promise<void>(r => proxyServer.listen(0, '127.0.0.1', () => r()));
  });

  afterAll(async () => {
    await new Promise<void>(r => proxyServer.close(() => r()));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.DASHSCOPE_API_KEY;
    delete process.env.QWEN_BASE_URL;
    delete process.env.QWEN_MODEL;
  });

  const proxyUrl = () => `http://127.0.0.1:${(proxyServer.address() as AddressInfo).port}`;
  const validMessages = [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }] }];

  function stubUpstream(responseStatus = 200) {
    const calls: { url: string; auth: string | null; body: any; rawBody: string }[] = [];
    const mock = vi.fn(async (input: any, init?: any) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      calls.push({ url: String(input), auth: headers['Authorization'] || null, body: JSON.parse(String(init?.body || '{}')), rawBody: String(init?.body || '') });
      const payload = responseStatus === 200
        ? { choices: [{ message: { role: 'assistant', content: '{"isHotpot":true,"summary":"ok"}' } }] }
        : { error: { message: 'Invalid API-key provided.' } };
      return new Response(JSON.stringify(payload), { status: responseStatus, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', mock);
    return { mock, calls };
  }

  it('status 接口返回 JSON 且不泄露 Key 原文', async () => {
    process.env.DASHSCOPE_API_KEY = 'sk-server-secret-value';
    const r = await httpFetch(`${proxyUrl()}/api/qwen/status`);
    const raw = await r.text();
    expect(r.status).toBe(200);
    const j = JSON.parse(raw);
    expect(j.ok).toBe(true);
    expect(j.hasServerKey).toBe(true);
    expect(raw).not.toContain('sk-server-secret-value');
    expect(typeof j.defaultModel).toBe('string');
  });

  it('非 POST 请求返回 405；缺 Key 返回 401 中文提示', async () => {
    const r1 = await httpFetch(`${proxyUrl()}/api/qwen/chat/completions`);
    expect(r1.status).toBe(405);
    const r2 = await httpFetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: validMessages }),
    });
    expect(r2.status).toBe(401);
    const j = await r2.json();
    expect(j.error.message).toContain('API Key');
  });

  it('客户端携带自己的 Key 时可透传多模态消息到官方上游，强制非流式', async () => {
    const { calls } = stubUpstream();
    const resp = await httpFetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-qwen-api-key': 'sk-header-test' },
      body: JSON.stringify({ model: 'qwen-vl-plus', stream: true, messages: validMessages }),
    });
    expect(resp.status).toBe(200);
    const j = await resp.json();
    expect(j.choices[0].message.content).toContain('isHotpot');
    expect(calls.length).toBe(1);
    expect(calls[0].url).toBe(`${OFFICIAL}/chat/completions`);
    expect(calls[0].auth).toBe('Bearer sk-header-test');
    expect(calls[0].body.stream).toBe(false);
    expect(calls[0].body.model).toBe('qwen-vl-plus');
    expect(calls[0].rawBody).toContain('data:image/jpeg;base64,AAAA');
  });

  it('拒绝非官方上游地址（含 HTTP / 本地地址 / 非阿里云域名），即使客户端带自己的 Key', async () => {
    const { mock } = stubUpstream();
    for (const evil of ['https://evil.example.com/v1', 'http://127.0.0.1:9999/v1', 'https://dashscope.aliyuncs.com.evil.com/v1', 'https://oss-cn-hangzhou.aliyuncs.com/x']) {
      const resp = await httpFetch(`${proxyUrl()}/api/qwen/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-qwen-api-key': 'sk-test', 'x-qwen-base-url': evil },
        body: JSON.stringify({ messages: validMessages }),
      });
      expect(resp.status).toBe(400);
      const j = await resp.json();
      expect(j.error.code).toBe('invalid_base_url');
    }
    expect(mock).not.toHaveBeenCalled();
  });

  it('P0 修复：使用服务端 Key 时彻底忽略客户端 x-qwen-base-url，只能请求管理员配置的上游', async () => {
    process.env.DASHSCOPE_API_KEY = 'sk-server-secret';
    process.env.QWEN_BASE_URL = INTL;
    const { calls } = stubUpstream();
    const resp = await httpFetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-qwen-base-url': 'https://evil.example.com/v1' },
      body: JSON.stringify({ messages: validMessages }),
    });
    expect(resp.status).toBe(200);
    expect(calls.length).toBe(1);
    // 必须发往管理员配置的 INTL，绝不能发往攻击者的 evil.example.com
    expect(calls[0].url).toBe(`${INTL}/chat/completions`);
    expect(calls[0].auth).toBe('Bearer sk-server-secret');
    expect(calls[0].url).not.toContain('evil.example.com');
  });

  it('使用服务端 Key 时：跨站 Origin 请求返回 403；同源 Origin 放行', async () => {
    process.env.DASHSCOPE_API_KEY = 'sk-server-secret';
    const { calls } = stubUpstream();
    const host = new URL(proxyUrl()).host;
    const evil = await httpFetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example.com' },
      body: JSON.stringify({ messages: validMessages }),
    });
    expect(evil.status).toBe(403);
    expect((await evil.json()).error.code).toBe('forbidden_origin');
    expect(calls.length).toBe(0);

    const same = await httpFetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: `http://${host}` },
      body: JSON.stringify({ messages: validMessages }),
    });
    expect(same.status).toBe(200);
    expect(calls.length).toBe(1);
  });

  it('客户端自带 Key 时允许使用官方工作空间专属域名（*.maas.aliyuncs.com）', async () => {
    const { calls } = stubUpstream();
    const wsBase = 'https://ws123.cn-beijing.maas.aliyuncs.com/compatible-mode/v1';
    const resp = await httpFetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-qwen-api-key': 'sk-ws', 'x-qwen-base-url': wsBase },
      body: JSON.stringify({ messages: validMessages }),
    });
    expect(resp.status).toBe(200);
    expect(calls[0].url).toBe(`${wsBase}/chat/completions`);
    expect(calls[0].auth).toBe('Bearer sk-ws');
  });

  it('上游 401 状态与错误信息原样回传前端用于友好提示', async () => {
    stubUpstream(401);
    const resp = await httpFetch(`${proxyUrl()}/api/qwen/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-qwen-api-key': 'sk-wrong' },
      body: JSON.stringify({ messages: validMessages }),
    });
    expect(resp.status).toBe(401);
    const j = await resp.json();
    expect(j.error.message).toContain('Invalid API-key');
  });
});
