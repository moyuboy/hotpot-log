# 锅记 HotpotLog · 年度火锅食用记录与统计

> 一款为火锅爱好者打造的 iOS 风格 Web App（PWA）。记录每一顿热气腾腾的快乐，支持 **多服务商 AI 识图自动记账**（默认 OpenRouter 免费视觉模型 `google/gemma-4-31b-it:free`，可选阿里云百炼 `qwen3.6-plus` 等，纯静态部署即可用）。

## 🌐 在线直接使用（永久公网地址，手机电脑随时可开，无需家里电脑开机）

**👉 [https://moyuboy.github.io/hotpot-log/](https://moyuboy.github.io/hotpot-log/)**

- 纯静态 PWA 托管在 GitHub Pages，全球任何网络（手机流量、公司 Wi-Fi、外地）都能直接打开，HTTPS 安全链接。
- **iPhone 安装成 App**：用 Safari 打开上面的地址 → 点底部「分享」→「添加到主屏幕」→ 添加，即可全屏使用，支持离线记账。
- **AI 识图**：在页面「我的 → AI 识图助手设置」里选择服务商并填入对应 API Key（默认 OpenRouter，免费视觉模型 `google/gemma-4-31b-it:free`；也可选百炼 `qwen3.6-plus` 等 7 种服务商）。GitHub Pages 是纯静态托管、没有后端代理，页面由浏览器直接调用所选服务商的接口；Key 只保存在你本机浏览器里。
- **数据存储**：记录和照片保存在你手机/电脑各自浏览器的 IndexedDB 中（不上传服务器），不同设备间可用「我的 → 导出 JSON 备份 / 导入备份」互传。
- **重新发布**：修改代码后运行 `pnpm run build:pages`，将 `docs/` 目录提交并推送到 GitHub 的 `main` 分支即可自动更新（GitHub Pages 源设置为 `main` / `/docs`）。也可设置 `GH_TOKEN` 后运行 `node scripts/publish-github-api.mjs` 通过 Git Data API 直接发布（建议先用 `--dry-run` 做本地校验）。

## ✨ 核心特性

- **年度火锅总览看板**：首屏展示今年已吃顿数、累计花费与连续记录周数；支持切换年份与「火锅季（10月–次年3月）」视角，以及累计消费/顿均/人均、全年热力日历、月度趋势、锅底 TOP5、辣度分布。年度顿数目标与预算完全可选，默认不设任何目标/KPI。
- **火锅手账记录**：记一笔只需几十秒（场景、店名品牌快捷标签、多锅底拼锅、5 档辣度、涮菜分类标签与「带入上次」、金额与人数实时算人均、蘸料、评分、点评）；时间线/月历双视图、左滑编辑删除、搜索筛选。
- **📸 AI 识图记账（多服务商，浏览器直连）**：上传火锅照片、桌面全家福、门店招牌、外卖订单或小票，默认调用 OpenRouter 免费视觉模型 `google/gemma-4-31b-it:free`（可在设置里切换备用免费模型），也支持阿里云百炼 `qwen3.6-plus`、OpenAI、智谱 GLM、豆包 · 火山方舟、本地网关与自定义 OpenAI 兼容接口，自动识别店名、锅底类型、辣度、涮菜食材、账单金额与人数并预填表单，确认即可保存。
- **图鉴与成就**：食材图鉴解锁（60+ 种）、店铺排行榜、专属蘸料配方库、12 枚成就徽章与解锁庆祝动画。
- **年报分享图**：一键 Canvas 生成竖版「年度火锅报告」长图，方便保存发朋友圈/小红书。
- **隐私与离线**：本地优先（IndexedDB），无需登录；PWA 离线缓存可断网记账；支持 JSON 全量备份恢复与 CSV（带 BOM）导出，金额全程整数分计算，日期本地解析无时区偏移。

## 🚀 本地快速启动

环境要求：Node.js >= 20，推荐使用 pnpm。

```bash
pnpm install
pnpm dev          # 开发模式：http://localhost:5173
```

## 🤖 配置 AI 识图（多服务商 · 浏览器直连）

在页面底部「我的 → AI 识图助手」中打开「AI 识图设置」，选择服务商并填写对应 API Key，点「测试连接」确认可用后保存即可。**无需任何后端服务，GitHub Pages 静态页会由浏览器直接调用所选服务商接口**（Key 仅保存在本机浏览器 IndexedDB，不写入导出备份）。

| 服务商 | 默认接口地址 | 默认模型 | 说明 |
| --- | --- | --- | --- |
| **OpenRouter（默认）** | `https://openrouter.ai/api/v1` | `google/gemma-4-31b-it:free` | 免费视觉模型，Key 在 [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) 获取；免费模型会轮换，不可用时可在设置里切换备用模型 `google/gemma-4-26b-a4b-it:free`、`nvidia/nemotron-3.5-super-vl:free` 或 `openrouter/free` |
| **阿里云百炼 · 通义千问** | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen3.6-plus` | 旧模型 `qwen-vl-plus` 已下线，配置会**自动迁移**到 `qwen3.6-plus`；识图时自动携带 `enable_thinking: false`。Key 在百炼控制台获取；`sk-sp-` 开头的套餐 Key 需在「高级设置」填写订阅控制台显示的专属 OpenAI 兼容地址 |
| OpenAI | `https://api.openai.com/v1` | `gpt-4.1-mini` | 使用 OpenAI Key |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-4.6v-flash` | 官方接口可能限制浏览器 CORS 直连，失败时请改用 OpenRouter 或自建网关 |
| 豆包 · 火山方舟 | `https://ark.cn-beijing.volces.com/api/v3` | （自填） | 模型名称填写视觉推理接入点 ID（`ep-…`） |
| 本地网关 / 自定义 | `http://localhost:11434/v1` 或任意地址 | （自填） | 任意兼容 `/chat/completions` 的接口；仅本机 `localhost` / `127.0.0.1` 允许 `http://`，其他地址必须 `https://` |

调用规范（与 coffee-diary 一致）：OpenAI 兼容 `chat/completions` 协议；`stream: false`、`max_tokens: 2048`、不强制 `response_format`、不带 `temperature`；请求头带 `Authorization: Bearer <Key>` 与 `Idempotency-Key`；75 秒超时；仅对 429/502/503/504 自动重试一次（500 不重试避免重复计费）；解析会严格处理 `finish_reason`（`length`/`content_filter`/`refusal`/`reasoning_content` 等）并给出中文可操作提示。设置里的「测试连接」与识图共用同一套地址校验、鉴权与错误提示规则。

> 隐私提示：点击识图后，压缩后的照片与当前服务商 Key 会直接发送给所选服务商；请先在相册中裁掉收货人、地址、手机号等隐私信息。Key 只存在本机，不会进入仓库、导出备份或同步文件。

## 📱 iPhone 安装到主屏幕（像原生 App 一样全屏使用）

1. 在电脑上用生产模式启动并允许局域网访问：
   ```bash
   pnpm build
   HOST=0.0.0.0 pnpm start   # 默认仅监听 127.0.0.1；需要局域网访问时显式指定 HOST=0.0.0.0（Windows PowerShell: $env:HOST='0.0.0.0'; pnpm start）
   ```
   开发模式 `pnpm dev` 默认绑定 `0.0.0.0` 支持局域网访问。`pnpm start` 只是零依赖的静态文件服务器，不代理任何 API、也不读取任何服务端 Key；每台设备在自己的浏览器里填写自己的识图 Key 即可。
2. 确保 iPhone 与电脑连接**同一个 Wi-Fi**，用 iPhone 自带 **Safari** 打开 `http://<电脑局域网IP>:4173`。
3. 点击 Safari 底部工具栏的 **「分享」图标**（方框向上箭头）→ 向下滑动找到 **「添加到主屏幕」** → 点击右上角 **「添加」**。
4. 主屏幕出现「锅记」图标（牛油红铜锅图标），点开即全屏独立运行。
   - 提示：iOS 对非 HTTPS 的局域网 IP 不保证开放全部 PWA 能力（离线缓存 Service Worker 需 HTTPS 或 localhost 才完整生效），如需完整离线安装体验，建议使用 HTTPS 域名部署 `dist/`（如 GitHub Pages、Cloudflare Pages 或任意 Nginx 静态站点），无需任何服务端代理。

## 🛠 常用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动 Vite 开发服务器（`http://localhost:5173`，默认绑定 `0.0.0.0`；纯前端，不挂任何代理） |
| `pnpm build` | TypeScript 严格检查 + Vite + PWA Service Worker 生产构建（输出 `dist/`） |
| `pnpm build:pages` | 以 `github-pages` 模式构建到 `docs/`（`base` 为 `/hotpot-log/`），用于 GitHub Pages 发布 |
| `pnpm preview` | Vite 本地预览生产构建（`http://127.0.0.1:4173`，纯静态，不挂代理） |
| `pnpm start` | 零依赖 Node 静态服务器（`server.mjs`），只托管 `dist/`，支持 `HOST` / `PORT` 环境变量；不代理任何 API |
| `pnpm typecheck` | 仅做 TypeScript 类型检查（`tsc --noEmit -p tsconfig.app.json`） |
| `pnpm test` | 运行 Vitest 单元测试：领域纯函数、本地数据层、视觉识图服务（不访问网络，也不依赖任何代理） |
| `pnpm test:coverage` | 带 v8 覆盖率报告的 Vitest 单测（统计 `src/domain`、`src/services`、`src/data`） |
| `pnpm test:e2e` | 运行 Playwright 端到端测试（自动驱动本机 Edge 或 Playwright Chromium） |
| `node scripts/verify-production.mjs` | 对本地构建产物做完整端到端验收：示例账本、AI 识图预填、保存、年报 PNG、Service Worker 断网可用；默认访问 `http://127.0.0.1:4173/`，可用 `BASE_URL` 覆盖、`EDGE_PATH` 指定浏览器，任一断言失败退出码为 1 |
| `node scripts/verify-github-pages.mjs` | 对线上 GitHub Pages（或 `BASE_URL` 指定地址）做真实浏览器验收：空账本引导、持久化、默认 OpenRouter 配置、直连识图请求与鉴权头、零 `/api` 代理请求、零报错与无横向溢出；任一断言失败退出码为 1 |
| `node scripts/publish-github-api.mjs --dry-run` | 只扫描本地文件并校验 `docs/index.html` 的资源引用，打印将发布的文件数与提交信息后正常退出，不发起任何网络请求 |
| `GH_TOKEN=... node scripts/publish-github-api.mjs` | 通过 GitHub Git Data API 发布 tracked 文件与 `docs/` 到 `main` 并配置 Pages；提交信息可用 `PUBLISH_MESSAGE` 指定，否则取本地最近一次 commit 标题 |

## 📂 目录结构

- `src/domain/`：纯领域层（模型、字典常量、日期/金额/统计/徽章纯函数 + Vitest 单测）
- `src/services/qwen.ts`：多服务商视觉识图与连接测试服务（请求构造、JSON 鲁棒提取、字段防幻觉归一化、超时/重试/`finish_reason` 处理）
- `src/data/`：IndexedDB（`idb`）仓储、图片压缩、JSON/CSV 备份校验、示例数据
- `src/store/`：Zustand 全局状态与弹窗协调
- `src/pages/` / `src/components/`：iOS 风格页面与 SVG 图表、自绘插画组件
- `src/styles/`：设计 token（`tokens.css`）与全局样式、主题分层
- `server.mjs`：零依赖 Node 静态文件服务器，只托管 `dist/`（支持 `HOST` / `PORT`）
- `scripts/`：图标生成、本地/线上验收（`verify-production.mjs`、`verify-github-pages.mjs`）与 GitHub Pages 发布（`publish-github-api.mjs`）
- `tests/e2e/`：Playwright 端到端测试；`src/**/*.test.ts`：Vitest 单元测试

## 💾 数据安全提示

- 所有账本记录默认保存在当前设备当前浏览器的 IndexedDB 中，清除 Safari 网站数据前请先在「我的」页导出 JSON 备份。
- 导出的 JSON 备份会自动剔除示例数据与你的 API Key，可放心分享或存档。
- 导入备份只恢复记录、照片、目标、蘸料与有限的界面设置；AI 配置始终保留本机当前值，不会从备份文件注入。

> 架构与数据安全细节（分层职责、备份/导入安全边界、AI 识图调用链、设计 token 与 PWA 更新机制）见 [ARCHITECTURE.md](./ARCHITECTURE.md)。
