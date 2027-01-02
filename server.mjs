// 生产静态服务器：托管 dist/（零第三方依赖，支持局域网手机访问）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(rootDir, 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const port = Number(process.env.PORT || 4173);
const server = http.createServer(async (req, res) => {
  const urlPath = new URL(req.url || '/', 'http://localhost').pathname;
  if (urlPath === '/api' || urlPath.startsWith('/api/')) {
    res.statusCode = 404; res.end('Not found'); return;
  }
  let safeRel = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let filePath = path.join(distDir, safeRel);
  if (!filePath.startsWith(distDir)) { res.statusCode = 403; res.end('Forbidden'); return; }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('尚未构建前端资源，请先运行 pnpm build');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', ext === '.html' ? 'no-cache' : 'public, max-age=604800');
  fs.createReadStream(filePath).pipe(res);
});

const host = process.env.HOST || '127.0.0.1';
server.listen(port, host, () => {
  console.log(`锅记本地服务已启动: http://localhost:${port}（仅本机可访问；如需局域网/隧道访问请设置 HOST=0.0.0.0）`);
  if (host === '0.0.0.0') {
    for (const infos of Object.values(os.networkInterfaces())) {
      for (const info of infos || []) {
        if (info.family === 'IPv4' && !info.internal) console.log(`局域网手机访问: http://${info.address}:${port}`);
      }
    }
  }
});
