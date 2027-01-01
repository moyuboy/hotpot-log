// 在 git 传输受限时，通过 GitHub Git Data API 把当前已提交的 tracked 文件发布到 main 分支并开启 Pages
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const owner = 'moyuboy';
const repo = 'hotpot-log';
const token = process.env.GH_TOKEN;
if (!token) { console.error('missing GH_TOKEN'); process.exit(1); }
const api = `https://api.github.com/repos/${owner}/${repo}`;
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'hotpot-log-deploy', 'X-GitHub-Api-Version': '2022-11-28' };

async function gh(method, url, body, allowStatuses = []) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const resp = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
      if (resp.ok) return await resp.json().catch(() => ({}));
      const text = await resp.text();
      if (allowStatuses.includes(resp.status) || resp.status === 422 && attempt < 4) {
        if (allowStatuses.includes(resp.status)) return { __status: resp.status, __body: text };
      }
      throw new Error(`${method} ${url} -> ${resp.status} ${text.slice(0, 300)}`);
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise(r => setTimeout(r, 1200 * attempt));
    }
  }
}

// 空仓库无法直接创建 blob：先用 Contents API 初始化首个提交，再用 Git Data API 一次性提交全部文件
const refCheck = await fetch(`${api}/git/ref/heads/main`, { headers });
let parentSha = null;
if (!refCheck.ok) {
  const init = await gh('PUT', `${api}/contents/.gitkeep`, { message: 'chore: initialize repository', content: Buffer.from('\n').toString('base64'), branch: 'main' });
  parentSha = init.commit?.sha || null;
  console.log('initialized empty repo, parent=' + parentSha);
} else {
  const refData = await refCheck.json();
  parentSha = refData.object?.sha || null;
}

// 收集要发布的文件：Git 已跟踪的非 docs 文件 + docs/ 目录下所有实际文件（包含每次构建生成的新 hash chunk）
const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8', cwd: 'E:/hot-pot' }).split(/\r?\n/).filter(Boolean).filter(f => !f.replace(/\\/g, '/').startsWith('docs/'));
function walk(dir, base = 'docs') {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base + '/' + ent.name;
    if (ent.isDirectory()) out.push(...walk(dir + '/' + ent.name, rel));
    else if (ent.isFile()) out.push(rel);
  }
  return out;
}
const docsFiles = walk('E:/hot-pot/docs');
const files = [...tracked, ...docsFiles];
// 发布前校验 docs/index.html 引用的资源都存在，避免把线上入口指向缺失的 chunk
const docsIndexHtml = fs.readFileSync('E:/hot-pot/docs/index.html', 'utf8');
for (const m of docsIndexHtml.matchAll(/(?:src|href)="(\/hotpot-log\/[^"]+)"/g)) {
  const rel = m[1].replace(/^\/hotpot-log\//, '');
  if (!fs.existsSync('E:/hot-pot/docs/' + rel)) throw new Error('docs/index.html references missing file: ' + rel);
}
console.log(`publishing ${files.length} files (${tracked.length} repo files + ${docsFiles.length} docs files)...`);

const entries = [];
let done = 0;
async function uploadOne(path) {
  const buf = fs.readFileSync(`E:/hot-pot/${path}`);
  const blob = await gh('POST', `${api}/git/blobs`, { content: buf.toString('base64'), encoding: 'base64' });
  entries.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
  done++;
  if (done % 15 === 0) console.log(`blobs ${done}/${files.length}`);
}
const queue = [...files];
async function worker() { while (queue.length) await uploadOne(queue.shift()); }
await Promise.all(Array.from({ length: 6 }, worker));
entries.sort((a, b) => a.path.localeCompare(b.path));

const tree = await gh('POST', `${api}/git/trees`, { tree: entries });
console.log('tree created', tree.sha);
const commit = await gh('POST', `${api}/git/commits`, { message: 'feat: 锅记 HotpotLog 年度火锅统计 PWA（含 Qwen 识图与 GitHub Pages 部署）', tree: tree.sha, parents: parentSha ? [parentSha] : [] });
console.log('commit created', commit.sha);

const refResp = await fetch(`${api}/git/ref/heads/main`, { headers });
if (refResp.ok) {
  await gh('PATCH', `${api}/git/refs/heads/main`, { sha: commit.sha, force: true });
  console.log('updated existing main ref -> ' + commit.sha);
} else {
  await gh('POST', `${api}/git/refs`, { ref: 'refs/heads/main', sha: commit.sha });
  console.log('created refs/heads/main');
}

// 开启 GitHub Pages：main 分支 /docs 目录（若已存在则更新）
const pagesBody = { source: { branch: 'main', path: '/docs' }, build_type: 'legacy' };
let pages = await gh('POST', `${api}/pages`, pagesBody, [409]);
if (pages.__status === 409) {
  pages = await gh('PUT', `${api}/pages`, pagesBody);
}
const pagesInfo = await gh('GET', `${api}/pages`);
console.log('PAGES:', JSON.stringify({ url: pagesInfo.html_url, status: pagesInfo.status, source: pagesInfo.source, build_type: pagesInfo.build_type }));
