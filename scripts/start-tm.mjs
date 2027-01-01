// TunnelMole 公网隧道守护进程：自动重连 + 定时心跳保活，将公网 URL 写入 public-url.txt
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire('E:/hot-pot/tools/tm/package.json');
const { tunnelmole } = require('tunnelmole');
const URL_FILE = 'E:/hot-pot/public-url.txt';
const INFO_FILE = 'E:/hot-pot/tools/tm-info.json';

let currentUrl = ''; 
let starting = false;

async function launch() {
  if (starting) return;
  starting = true;
  try {
    const url = await tunnelmole({ port: 4173 });
    currentUrl = url;
    fs.writeFileSync(URL_FILE, url + '\n', 'utf8');
    fs.writeFileSync(INFO_FILE, JSON.stringify({ url, pid: process.pid, startedAt: new Date().toISOString() }, null, 2), 'utf8');
    console.log(`[${new Date().toISOString()}] PUBLIC_URL=${url}`);
  } catch (err) {
    console.error(`[${new Date().toISOString()}] tunnelmole connect failed: ${err?.message}, retry in 8s`);
    setTimeout(() => { starting = false; launch(); }, 8000);
    return;
  }
  starting = false;
}

launch();

// 每 60 秒通过公网域名请求一次轻量 API，维持链路活跃；连续失败 3 次自动重启进程（由外层守护或自身重新拨号恢复）
let failCount = 0;
setInterval(async () => {
  if (!currentUrl) return;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const r = await fetch(`${currentUrl}/api/qwen/status?hb=${Date.now()}`, { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (!r.ok) throw new Error('status ' + r.status);
    failCount = 0;
  } catch (e) {
    failCount++;
    console.log(`[${new Date().toISOString()}] tunnel heartbeat failed (${failCount}): ${e.message}`);
    if (failCount >= 3) {
      console.log('tunnel appears dead, exiting for supervisor restart...');
      process.exit(1);
    }
  }
}, 60000);

// 外层轻量守护：崩溃时通过守护脚本自动拉起
if (process.env.SUPERVISED !== '1') {
  process.on('exit', (code) => { console.log('exited with ' + code); });
}
