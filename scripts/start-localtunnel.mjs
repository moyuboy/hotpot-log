import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';

const require = createRequire('E:/hot-pot/tools/lt/package.json');
const localtunnel = require('localtunnel');

const preferredSub = 'hotpot-log-2027';
let activeTunnel = null;
let retryTimer = null;
let reconnecting = false;

function localOriginHealthy() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:4173/api/qwen/status', { timeout: 3000 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

// 定时通过公网域名访问自身一个极轻接口，强制隧道不断开，同时检测死连接
let failCount = 0;
async function heartbeat() {
  const okLocal = await localOriginHealthy();
  if (!okLocal) return;
  const tunnelUrl = activeTunnel?.url;
  if (!tunnelUrl) return;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    // 使用非浏览器请求头，避免触发 localtunnel 拦截页，只做隧道活性检测
    const resp = await fetch(`${tunnelUrl}/api/qwen/status?hb=${Date.now()}`, {
      signal: ctrl.signal,
      cache: 'no-store',
      headers: { 'bypass-tunnel-reminder': '1' },
    });
    clearTimeout(t);
    await resp.text();
    if (resp.status >= 500) throw new Error('bad status ' + resp.status);
    failCount = 0;
  } catch (e) {
    failCount++;
    console.log(`[${new Date().toISOString()}] heartbeat miss #${failCount}: ${e.message}`);
    if (failCount >= 3 && !reconnecting) reconnect('心跳连续失败');
  }
}

async function reconnect(reason) {
  if (reconnecting) return;
  reconnecting = true;
  console.log(`[${new Date().toISOString()}] reconnecting tunnel (${reason})...`);
  try { if (activeTunnel) activeTunnel.close(); } catch {}
  activeTunnel = null;
  await new Promise(r => setTimeout(r, 2000));
  reconnecting = false;
  await connect();
}

async function connect() {
  try {
    const tunnel = await localtunnel({ port: 4173, subdomain: preferredSub });
    activeTunnel = tunnel;
    failCount = 0;
    const url = tunnel.url;
    fs.writeFileSync('E:\\hot-pot\\tools\\lt-info.json', JSON.stringify({ url, subdomain: tunnel.subdomain || preferredSub, startedAt: new Date().toISOString(), pid: process.pid }, null, 2));
    fs.writeFileSync('E:\\hot-pot\\public-url.txt', url + '\n');
    console.log(`[${new Date().toISOString()}] LOCALTUNNEL_URL=${url}`);
    tunnel.on('close', () => {
      if (activeTunnel === tunnel) reconnect('隧道 close 事件');
    });
  } catch (e) {
    console.error(`[${new Date().toISOString()}] connect failed: ${e?.message}`);
    if (!retryTimer) {
      retryTimer = setTimeout(async () => { retryTimer = null; await connect(); }, 5000);
    }
  }
}

connect();
setInterval(heartbeat, 15000);
// 每 25 分钟主动重建一次底层隧道，彻底避免长时间挂起后的半开连接
setInterval(() => reconnect('定时预防性刷新'), 25 * 60 * 1000);
