# 锅记 HotpotLog · 年度火锅食用记录与统计

> 一款为火锅爱好者打造的 iOS 风格 Web App（PWA）。记录每一顿热气腾腾的快乐，支持 **通义千问 Qwen 多模态 AI 识图自动记账**。

## 🌐 在线直接使用（永久公网地址，手机电脑随时可开，无需家里电脑开机）

**👉 [https://moyuboy.github.io/hotpot-log/](https://moyuboy.github.io/hotpot-log/)**

- 纯静态 PWA 托管在 GitHub Pages，全球任何网络（手机流量、公司 Wi-Fi、外地）都能直接打开，HTTPS 安全链接。
- **iPhone 安装成 App**：用 Safari 打开上面的地址 → 点底部「分享」→「添加到主屏幕」→ 添加，即可全屏使用，支持离线记账。
- **Qwen AI 识图**：在页面「我的 → AI 识图助手设置」里填入你的阿里云百炼 API Key 即可。GitHub Pages 是纯静态托管没有后端代理，页面会自动改用浏览器直连百炼接口；Key 只保存在你本机浏览器里。
- **数据存储**：记录和照片保存在你手机/电脑各自浏览器的 IndexedDB 中（不上传服务器），不同设备间可用「我的 → 导出 JSON 备份 / 导入备份」互传。
- **重新发布**：修改代码后运行 `pnpm run build:pages`，将 `docs/` 目录提交并推送到 GitHub 的 `main` 分支即可自动更新（GitHub Pages 源设置为 `main` / `/docs`）。

## ✨ 核心特性

- **年度 52 顿 KPI 看板**：默认 52 顿（每周一锅，一年 52 周吃满）；首屏 KPI 卡包含进度环、52 格打卡墙、时间进度节奏（领先/符合/落后）、本周 KPI 达标状态，目标可自定义；支持切换年份与「火锅季（10月–次年3月）」视角，以及累计消费/顿均/人均、全年热力日历、月度趋势、锅底 TOP5、辣度分布。
- **火锅手账记录**：记一笔只需几十秒（场景、店名品牌快捷标签、多锅底拼锅、5 档辣度、涮菜分类标签与「带入上次」、金额与人数实时算人均、蘸料、评分、点评）；时间线/月历双视图、左滑编辑删除、搜索筛选。
- **📸 Qwen AI 识图记账**：上传火锅照片、桌面全家福、门店招牌、外卖订单或小票，通义千问视觉模型自动识别店名、锅底类型、辣度、涮菜食材、账单金额与人数并预填表单，确认即可保存。
- **图鉴与成就**：食材图鉴解锁（60+ 种）、店铺排行榜、专属蘸料配方库、12 枚成就徽章与解锁庆祝动画。
- **年报分享图**：一键 Canvas 生成竖版「年度火锅报告」长图，方便保存发朋友圈/小红书。
- **隐私与离线**：本地优先（IndexedDB），无需登录；PWA 离线缓存可断网记账；支持 JSON 全量备份恢复与 CSV（带 BOM）导出，金额全程整数分计算，日期本地解析无时区偏移。

## 🚀 本地快速启动

环境要求：Node.js >= 20，推荐使用 pnpm。

```bash
pnpm install
pnpm dev          # 开发模式：http://localhost:5173（已内置 /api/qwen 代理）
```

## 🤖 配置通义千问 Qwen API Key（三种方式任选）

应用调用的是阿里云百炼 DashScope 的 OpenAI 兼容接口（默认模型 `qwen-vl-plus`，也可选 `qwen-vl-max` / `qwen3-vl-plus`）。

### 方式 A：在 App 界面里填写（最简单）
1. 打开底部「我的」→ 顶部「AI 识图助手设置」卡片。
2. 粘贴你的百炼 API Key（形如 `sk-xxxxxxxx`），点击「保存」。
3. 保持「使用同源代理」开启（默认），这样浏览器请求 `/api/qwen/chat/completions` 由本地/服务器转发，**避免浏览器跨域（CORS）报错**；Key 仅保存在你本机 IndexedDB 中。
4. 点击「测试连接」确认 Key 有效。

### 方式 B：服务端环境变量配置（不在浏览器存 Key）
在项目根目录新建 `.env.local`（已加入 `.gitignore`，不会提交）：

```env
DASHSCOPE_API_KEY=sk-你的百炼APIKey
# 可选自定义默认模型与接口地址
QWEN_MODEL=qwen-vl-plus
QWEN_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
```

- 运行 `pnpm dev` 或 `pnpm start`（生产模式）时，`server.mjs` / Vite 插件会自动读取 `.env.local` 中的 `DASHSCOPE_API_KEY`。
- 在 App 的 AI 设置页保持「使用同源代理」开启，**API Key 留空**即可使用服务端 Key。

### 方式 C：纯静态部署时浏览器直连（无需本地代理服务）
若把 `dist/` 部署到纯静态托管（如 GitHub Pages / OSS 静态网站）而没有 `/api/qwen` 后端：
1. 打开「我的 → AI 识图助手设置」，关闭「使用同源代理」。
2. 填写 API Key，接口地址默认 `https://dashscope.aliyuncs.com/compatible-mode/v1`。
3. 注意：浏览器直连是否成功取决于目标网关的 CORS 策略，且 Key 会出现在浏览器网络请求头中，建议仅个人自用。

## 📱 iPhone 安装到主屏幕（像原生 App 一样全屏使用）

1. 在电脑上用生产模式启动并允许局域网访问：
   ```bash
   pnpm build
   HOST=0.0.0.0 pnpm start   # 默认仅监听 127.0.0.1；需要局域网访问时显式指定 HOST=0.0.0.0（Windows PowerShell: $env:HOST='0.0.0.0'; pnpm start）
   ```
   开发模式 `pnpm dev` 默认绑定 `0.0.0.0` 支持局域网访问。注意：若在服务端配置了 `DASHSCOPE_API_KEY` 并对外网开放服务，任何能访问该页面的人都可能消耗你的百炼额度，公网使用请优先采用 GitHub Pages 静态版并在各自手机里填写 Key。
2. 确保 iPhone 与电脑连接**同一个 Wi-Fi**，用 iPhone 自带 **Safari** 打开 `http://<电脑局域网IP>:4173`。
3. 点击 Safari 底部工具栏的 **「分享」图标**（方框向上箭头）→ 向下滑动找到 **「添加到主屏幕」** → 点击右上角 **「添加」**。
4. 主屏幕出现「锅记」图标（牛油红铜锅图标），点开即全屏独立运行。
   - 提示：iOS 对非 HTTPS 的局域网 IP 不保证开放全部 PWA 能力（离线缓存 Service Worker 需 HTTPS 或 localhost 才完整生效），如需完整离线安装体验，建议使用 HTTPS 域名部署 `dist/` 并通过 Nginx/Vercel/Cloudflare Pages Function 反向代理 `/api/qwen`。

## 🛠 常用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动 Vite 开发服务器（含 `/api/qwen` 同源代理） |
| `pnpm build` | TypeScript 严格检查 + Vite + PWA Service Worker 生产构建（输出 `dist/`） |
| `pnpm preview` | Vite 预览生产构建（也挂载了 `/api/qwen` 代理插件） |
| `pnpm start` | 零依赖 Node 静态服务器（`server.mjs`），托管 `dist/` 并代理 `/api/qwen`，读取 `.env.local` |
| `pnpm test` | 运行 Vitest 单元测试与代理 HTTP 集成测试 |
| `pnpm test:e2e` | 运行 Playwright 端到端测试（自动驱动本机 Edge 或 Playwright Chromium） |

## 📂 目录结构

- `src/domain/`：纯领域层（模型、字典常量、日期/金额/统计/徽章纯函数 + Vitest 单测）
- `src/services/qwen.ts`：Qwen 多模态请求、JSON 鲁棒提取、字段防幻觉归一化
- `scripts/qwen-proxy.mjs` / `server.mjs`：本地与生产同源 API 代理
- `src/data/`：IndexedDB（`idb`）仓储、图片压缩、JSON/CSV 备份校验、示例数据
- `src/store/`：Zustand 全局状态与弹窗协调
- `src/pages/` / `src/components/`：iOS 风格页面与 SVG 图表、自绘插画组件

## 💾 数据安全提示

- 所有账本记录默认保存在当前设备当前浏览器的 IndexedDB 中，清除 Safari 网站数据前请先在「我的」页导出 JSON 备份。
- 导出的 JSON 备份会自动剔除示例数据与你的 API Key，可放心分享或存档。
