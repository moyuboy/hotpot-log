// 启动 Cloudflare 快速公网隧道，并把解析出的公网 URL 写入 public-url.json / public-url.txt
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(root, 'tools', 'cloudflared.exe');
const target = process.env.TUNNEL_TARGET || 'http://127.0.0.1:4173';
const logFile = path.join(root, 'tools', 'cloudflared.log');
const urlFile = path.join(root, 'public-url.txt');

const out = fs.openSync(logFile, 'w');
const child = spawn(exe, ['tunnel', '--url', target, '--no-autoupdate', '--protocol', 'http2'], {
  cwd: root,
  stdio: ['ignore', out, out],
  windowsHide: true,
});

console.log(`cloudflared started pid=${child.pid}, target=${target}, log=${logFile}`);
let found = false;
const timer = setInterval(() => {
  try {
    const text = fs.readFileSync(logFile, 'utf8');
    const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (m && !found) {
      found = true;
      fs.writeFileSync(urlFile, m[0] + '\n', 'utf8');
      fs.writeFileSync(path.join(root, 'tools', 'tunnel-info.json'), JSON.stringify({ url: m[0], pid: child.pid, target, startedAt: new Date().toISOString() }, null, 2), 'utf8');
      console.log(`PUBLIC_URL=${m[0]}`);
    }
  } catch {}
}, 500);

setTimeout(() => {
  clearInterval(timer);
  if (!found) {
    const tail = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').slice(-2000) : ''; 
    console.error('NO_URL_YET logTail=' + tail);
    process.exitCode = 2;
  }
  // 父进程保持 child 独立存活，写入后本脚本退出，隧道进程继续在后台运行
  child.unref();
  process.exit(process.exitCode || 0);
}, 20000);
