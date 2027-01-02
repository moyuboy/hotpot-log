# 锅记 HotpotLog 架构说明

> 本文依据当前仓库代码编写，描述的是**纯前端静态架构**：没有服务端代理、没有服务端环境变量 Key，AI 识图由浏览器直连用户所选的服务商。后续修改请以代码与本文件为准，不要再引入已移除的代理或已下线模型。

## 1. 定位与技术栈

- 产品：面向个人的年度火锅记录与统计 PWA（数据本地优先、无需登录、可离线记账）。
- 技术栈：Vite 6 + React 19 + TypeScript（strict）+ Zustand 5 + `idb`（IndexedDB）+ `vite-plugin-pwa`（Workbox）；测试为 Vitest + Playwright。
- 交付形态：`pnpm build` 输出 `dist/`；`pnpm build:pages` 以 `github-pages` 模式输出 `docs/`（`base` 为 `/hotpot-log/`）并部署到 GitHub Pages。
- 运行时没有任何后端依赖：`server.mjs` 只是托管 `dist/` 的静态文件服务器，不存在 `/api` 路由或代理。

## 2. 目录职责分层

| 目录 / 文件 | 职责 |
| --- | --- |
| `src/domain/` | 纯领域层：`types.ts` 数据模型；`constants.ts` 锅底/食材/徽章字典与图表色阶常量；`date.ts` 本地日期、ISO 周、热力日历；`money.ts` 整数分金额；`stats.ts` 年度统计、预算、连续周、徽章判定纯函数。零 React / DOM / IndexedDB 依赖，配套 Vitest 单测。 |
| `src/data/` | 持久化与本地文件处理：`db.ts` 打开 IndexedDB（库名 `hotpot-log-db`，版本 1）；`repository.ts` 读写仓储；`backup.ts` 备份构建/解析与 CSV；`image.ts` 图片压缩与生成识别用缩略图；`sampleData.ts` 示例记录。 |
| `src/services/qwen.ts` | 多服务商视觉识图服务：服务商预设、配置校验与迁移、请求构造、超时/重试、响应与 `finish_reason` 解析、JSON 提取、防幻觉字段归一化，以及设置页使用的连接测试 `testVisionConnection`。 |
| `src/store/useAppStore.ts` | Zustand 全局状态：记录/目标/蘸料/照片/设置的内存快照，以及保存、删除撤销、示例预览、导入导出、弹窗协调等动作。 |
| `src/pages/`、`src/components/` | 页面与组件：看板、记录、我的、记一笔/详情弹层、图表、插画、AI 设置弹层等。 |
| `src/styles/` | `tokens.css` 设计 token（亮/暗两套）；`global.css`、`extra.css` 布局与组件样式，由 `main.tsx` 依次导入。 |
| `src/App.tsx`、`src/main.tsx` | 应用外壳、底部 Tab、全局弹层、主题应用、Service Worker 更新检查与入口挂载。 |
| `scripts/` | 图标生成、本地/线上验收脚本与 GitHub Pages 发布脚本。 |
| `tests/e2e/`、`src/**/*.test.ts` | Playwright 端到端测试与 Vitest 单元测试（领域、数据层、视觉服务、Store）。 |
| `public/`、`docs/` | 静态图标等资源；`docs/` 为 GitHub Pages 构建产物（由 `build:pages` 生成，`publish-github-api.mjs` 发布）。 |

依赖方向：`pages/components` → `store` → `data` / `services` → `domain`。`domain` 不反向依赖任何上层；组件不直接操作 IndexedDB，统一经 Store 动作与 `repository`。

## 3. 数据模型与状态流

- `HotpotRecord`：`date` 为本地 `YYYY-MM-DD` 字符串；`amountCents` 为整数分；`spicyLevel` 0–4；`rating` 1–5；`peopleCount` 1–50；`broths`/`ingredients` 可存字典 key 或自定义短文本；`isSample` 标记示例记录；`aiRecognized` 标记 AI 预填；`createdAt`/`updatedAt` 为毫秒时间戳。
- 统计口径（`domain/stats.ts`）：正式统计默认排除 `isSample`；示例预览时把示例与正式记录一起纳入并显示横幅；金额全程整数分，人均口径为先按顿四舍五入再平均；默认年度目标为 0（不设任何默认 KPI）。
- Store 是界面唯一数据源：`App` 挂载后调用 `init()` 读取记录、目标、蘸料、设置，并清理无引用照片（`pruneOrphanPhotos`）；每次写操作先落库 `repository`，成功后更新内存快照。
- `saveRecord(draft)`：先计算保存前徽章集合 → `repository.putRecord`（写入前 `sanitizeRecordInput` 清洗）→ 清理编辑时移除且不再被引用的旧照片 → 退出示例预览 → 对比保存前后徽章，有新徽章则弹出庆祝弹层，否则显示 Toast。
- 删除与撤销：`deleteRecord` 使用 `keepPhotos: true` 只删记录、保留照片供 3 秒内 `undoDelete` 通过 `putRecordsBulk` 完整恢复；无引用的孤儿照片在下次 `init()` 时统一清理。
- 示例预览：`enableSamplePreview` 把 `generateSampleRecords` 写入 IndexedDB（`isSample: true`），`previewingSample` 控制统计是否纳入；`disableSamplePreview` 仅退出预览，`clearSampleData` 才真正删除示例记录。

## 4. IndexedDB 与备份/导入安全边界

### 4.1 本地存储

- `records`（按 `date`、`createdAt` 建索引）、`goals`、`sauces`、`photos`、`meta` 等对象仓库；应用设置实际存于 `meta` 表的 `app-settings` 键（`repository.getSettings/putSettings`）。
- `repository.sanitizeRecordInput`：日期必须合法、至少一种锅底（去重、最多 6 种）、食材最多 40 种、店名最多 60 字、金额非负整数分、人数 1–50、评分 1–5、辣度 0–4、点评 200 字内。
- 原子性：覆盖导入用 `replaceAllDataAtomic`（records/photos/goals/sauces 同一事务内 clear + put），合并导入用 `mergeImportBundleAtomic`（同一事务内 put），避免半途失败导致记录与照片不一致。

### 4.2 导出边界

- `buildBackupPayload`：导出剔除所有 `isSample` 记录；`settings.ai.apiKey` 强制置空，API Key 绝不进入备份文件。
- `exportBackupObject`：只携带正式记录实际引用的照片，已删除或取消表单暂存的孤儿照片不会进入备份。
- 备份结构：`{ app: 'hotpot-log', schemaVersion: 1, exportedAt, records, goals, sauces, settings, photos }`。
- CSV 导出：带 UTF-8 BOM、CRLF 换行，`escapeCsvCell` 对以 `= + - @`（含前导空白）开头的单元格加前缀单引号，防公式注入，同时正确转义引号/逗号/换行。

### 4.3 导入校验与白名单

- `parseBackupJson`：文本上限 80MB、记录数上限 20000；必须 `app === 'hotpot-log'` 且 `schemaVersion === 1`，否则抛出 `BackupValidationError` 中文提示。
- 每条记录经 `sanitizeImportedRecord`：非法日期/无锅底直接丢弃；场景只接受 `dine_in/home/takeout/camping`；字段长度与数值范围裁剪；重复 `id` 重新分配 UUID，防止互相覆盖。
- 目标只保留 2000–2100 年、顿数 0–3650、预算金额清洗；蘸料校验名称与条目上限；照片只接受 `data:image/` 开头的 data URL。
- 设置白名单：`sanitizeImportedSettings` 只接受 `selectedYear`、`theme`（light/dark/system）、`seasonMode` 三项；**备份中的 AI 配置（apiKey/baseUrl/model 等）一律不信任**，导入后仍保留本机当前 AI 设置。
- 导入模式：`replace` 原子替换并只合并白名单界面设置；`merge` 按记录 `id` 去重（不再按内容指纹误杀合法重复记录），目标按年份去重，蘸料按名称去重，且只写入新增记录实际引用的照片。

## 5. AI 识图调用链与请求规范

### 5.1 调用链

1. 设置：`我的 → AI 识图助手` 打开 `QwenSettingsSheet`；选择服务商（`VISION_PROVIDERS` 共 7 种：OpenRouter、阿里云百炼、OpenAI、智谱、豆包、本地网关、自定义）、填写 Key/模型/地址后保存到 `settings.ai`（只存本机 IndexedDB）。「测试连接」调用 `testVisionConnection(settings, options)`，复用识图同一条请求链路（配置校验、鉴权、幂等键、关闭思考、响应解析）发送一条极简非流式文本请求，返回 `{ ok, message }`（永不向外抛异常，也不写入任何记录）。
2. 触发：`RecordFormSheet` 选择相册/拍照图片 → `compressImageFile` 压缩并生成最长边 960 的识别缩略图 → `savePhotosToCache` 落库 → 若 `autoRecognize` 且配置校验通过则自动调用 `recognizeHotpot({ imageDataUrls, settings, signal })`；否则由用户点「开始 AI 识别」。
3. 应用：`applyRecognition` 只覆盖识别出的非空字段，不覆盖用户已填的店名、金额、点评；`isHotpot === false` 时默认不填入（需用户确认强制填入）；AI 食材经归一化映射回字典 key。

### 5.2 默认配置与迁移

- 新用户默认：`provider: 'openrouter'`、`baseUrl: 'https://openrouter.ai/api/v1'`、`model: 'google/gemma-4-31b-it:free'`（免费视觉模型），`apiKey` 默认空字符串，**绝不在构建期环境变量中注入 Key**。
- 百炼预设：默认地址 `https://dashscope.aliyuncs.com/compatible-mode/v1`，默认模型 `qwen3.6-plus`；旧模型 `qwen-vl-plus` 已下线，读取到该模型名时自动升级为 `qwen3.6-plus`。
- `normalizeAiSettings`：兼容旧存档；未填 `provider` 时按 `baseUrl` 推断服务商；旧版「无 Key 的百炼 `qwen-vl-*` 默认配置」自动切换到 OpenRouter 免费默认；旧 `useProxy` 兼容字段已移除。

### 5.3 配置校验（`validateAiSettings`）

- 地址非空且可解析；必须 `https://`，仅本机 `localhost`/`127.0.0.1`/`[::1]`/`::1` 允许 `http://`。
- 模型名必填（豆包提示填 `ep-…` 接入点 ID）；非本地/自定义服务商必须填 API Key；百炼默认地址拒绝 `sk-sp-` 套餐 Key 并提示改用专属地址；拒绝已下线的 `qwen-vl-plus`。
- 地址统一由 `buildChatEndpoint` 补全 `/chat/completions`（已以该后缀结尾则不重复拼接）。

### 5.4 请求、重试与超时（`requestVisionCompletion` / `recognizeHotpot`）

- 识图（`recognizeHotpot`）与连接测试（`testVisionConnection`）共用内部请求执行器 `requestVisionCompletion`：统一完成配置校验、请求头、幂等键、`enable_thinking`、超时/取消、响应体大小限制、HTTP 错误映射、重试与响应内容解析。
- 方法 `POST` 到所选服务商 endpoint；请求头：`Content-Type: application/json`、`Idempotency-Key`（`crypto.randomUUID()`，重试复用同一个）、有 Key 时 `Authorization: Bearer <Key>`。
- 请求体：`model`、`stream: false`、`max_tokens: 2048`、`messages`（system 约束只输出 JSON + user 文本与最多 4 张 `image_url` data URL）；`temperature`、`response_format` 均不发送。
- `enable_thinking` 规则由 `shouldDisableThinking(baseUrl, model)` 决定：当接口主机为 `dashscope.aliyuncs.com` 且模型名不以 `qwen-vl-` 开头（即思考模型，如 `qwen3.6-plus`）时附加 `enable_thinking: false`；旧式 `qwen-vl-*` 视觉模型不传该参数。
- `fetch` 使用 `redirect: 'error'`、`credentials: 'omit'`；默认 75 秒超时（内部 `AbortController`），支持外部 `signal` 取消（`cancelled`）。
- 重试：仅对 HTTP `429/502/503/504` 自动重试，默认最多 1 次（`maxRetries` 可配置）；`Retry-After` 解析为毫秒并封顶 30 秒，否则用默认 1200ms 退避；`500` 不重试以避免重复计费。响应体读取上限 4MB。
- 连接测试使用 `max_tokens: 64` 的极简文本请求，默认 20 秒超时（`VISION_CONNECT_TIMEOUT_MS`）、默认不重试（`maxRetries: 0`）。
- 错误提示：`buildVisionHttpError` 按 401/403、402、404、429、5xx、400（图片不支持/模型下线）、413 给出可操作中文说明；网络失败、超时、取消分别映射为 `network_error` / `timeout` / `cancelled`。

### 5.5 响应解析与字段归一化

- `parseVisionCompletionPayload`：校验返回为对象、`choices[0].message` 存在；处理 `error` 字段；按 `finish_reason` 给出明确报错：`refusal`/拒绝字段、`content_filter`、`length`（提示推理占用输出上限）、`error`；无最终内容但存在 `reasoning_content` 等推理文本时提示「只返回了推理过程」（`reasoning_only`）；`tool_calls` 单独提示；否则 `empty_response`。
- `extractJsonObject`：兼容 Markdown 代码块包裹、前后解释文字、字符串内花括号，提取首个合法 JSON 对象，失败抛 `invalid_json`。
- `normalizeRecognition` 防幻觉：`broths` 按字典名称/关键词映射 key（无法匹配保留短文本，最多 4 个）；`ingredients` 经 `resolveIngredientKey` 映射（兼容中文名，字典未收录保留短中文，最多 24 个）；`spicyLevel` 仅接受 0–4；`amountCents` 仅接受正数（小于 2000 的非整数按元转分容错，低于 1 元忽略）；`peopleCount` 1–50；`date` 限定 2015–2035 且合法；`mealTime` 校验 `HH:mm`；`confidence` 各字段裁剪到 0–1；文本字段去除 `<`/`>` 并限制长度（店名 40、点评 60、摘要 120）。

## 6. 设计 token 与主题分层

- `src/styles/tokens.css` 的 `:root` 定义亮色语义变量，`:root[data-theme='dark']` 覆盖暗色值；组件样式只引用 `var(--…)`，不直接写死主色。
- 语义约定：`--brand` 用于文字/图标/强调，`--brand-fill` 用于白字实心填充（两套主题各自保证对比度）；表面与文字（`--bg`、`--card`、`--surface-muted`、`--text`/`--text-2`/`--text-3`）、边框、玻璃与遮罩、阴影、分段控件与开关均为语义变量。
- 数据可视化色阶：`--heat-0..4`（年度热力图）与 `--spicy-0..4`（辣度 0–4 顺序色阶）。`src/domain/constants.ts` 导出 `SPICY_CHART_COLORS`（映射 `var(--spicy-0)`…`var(--spicy-4)`），`DashboardPage` 与 `InsightsSection` 共同引用，避免重复常量。
- 圆角统一 6 档角色（`--r-sheet/card/sub/field/tile/pill`），字号与数字字体由 `--font-sans`/`--font-num` 提供，安全区用 `--safe-top`/`--safe-bottom`，触控最小高度 `--hit: 44px`。
- 主题切换：`settings.theme` 取 `light/dark/system`；`applyThemeDom` 解析 `system` 后写入 `document.documentElement.dataset.theme`，同步 `meta[name=theme-color]`（亮 `#FAF6F0` / 暗 `#17120F`）并在 `localStorage` 记录 `hotpot-theme`；`theme === 'system'` 时 `App` 监听 `prefers-color-scheme` 变化重新应用。

## 7. PWA 缓存与更新机制

- 构建配置（`vite.config.ts`）：`VitePWA({ registerType: 'autoUpdate' })`；manifest 名称「锅记 · 年度火锅手账」、`display: standalone`、`orientation: portrait`、主题/背景色 `#FAF6F0`、`start_url`/`scope` 跟随 `base`；图标为 `icons/icon-192.png` 与 `icons/icon-512.png`（含 maskable）。
- `base`：`process.env.VITE_BASE_PATH` 优先；`github-pages` 模式默认 `/hotpot-log/`，其余为 `/`，均保证以 `/` 结尾。
- Workbox：`globPatterns` 预缓存 `js/css/html/svg/png/ico/woff2`；`navigateFallback` 指向 `${base}index.html`，子路径路由可离线回退；`devOptions.enabled: false`（开发模式不注册 Service Worker，离线验收需针对生产构建）。
- 注册：由 `vite-plugin-pwa` 注入的 `registerSW.js` 注册（自动适配子路径）；`src/main.tsx` 不手写注册逻辑。
- 更新：`App` 的 effect 监听 `controllerchange`（仅在页面原本已有 controller 时）与 `visibilitychange`。`autoUpdate` 激活新 SW 触发 `controllerchange` 后标记待刷新，若当前没有打开的 `.sheet` 弹层则立即 `window.location.reload()`；若有弹层则延后，等下一次回到前台检查（`checkUpdate` 先尝试 `reloadIfIdle()`，再调用 `reg.update()`）时刷新。页面回到前台或首次加载时也会主动 `reg.update()`。
- 账本数据在 IndexedDB 中，不随 SW 缓存更新丢失；断网时应用壳由预缓存提供，读取的仍是本机 IndexedDB 记录。

## 8. 部署与验收脚本

- **构建发布**：`pnpm run build:pages` = `tsc -b && vite build --mode github-pages --outDir docs --emptyOutDir`，生成可提交的 `docs/`（内含带 hash 的资源与 `index.html`），GitHub Pages 源为 `main` / `/docs`。
- **`scripts/publish-github-api.mjs`**：由 `import.meta.url` 推导仓库根目录 `rootDir`；发布文件 = `git ls-files` 的非 `docs/` 文件 + `docs/` 下实际存在的全部文件；校验 `docs/index.html` 中 `/hotpot-log/...` 引用全部存在；`--dry-run` 在校验后、任何网络请求之前正常退出（无需 `GH_TOKEN`）。提交信息取 `PUBLISH_MESSAGE` → `git log -1 --pretty=%s` → 默认标题。之后经 Git Data API 上传 blob、**不带 `base_tree` 创建全新 tree**（tree entries 完全来自本次扫描列表，所以本地已删除的文件不会残留远端）、创建 commit、force 更新 `main`，最后创建或更新 Pages 为 `main /docs`。非 dry-run 必须提供 `GH_TOKEN`。
- **`scripts/verify-production.mjs`**（本地生产构建端到端验收）：运行前需先 `pnpm build` 并启动本地预览（`pnpm preview` 或 `pnpm start`，默认 `http://127.0.0.1:4173/`，可用 `BASE_URL` 覆盖）；浏览器优先 `EDGE_PATH`，其次检查常见 Edge 安装路径，都没有则使用 Playwright 自带浏览器；在页面打开前拦截 `https://openrouter.ai/api/v1/chat/completions` 返回合法 mock JSON（含 CORS 预检处理）；流程为示例账本截图 → 点「退出预览」→ 记录页截图 → 在「我的 → AI 识图助手」填 `sk-verify-prod` 保存 → 上传图片触发直连识图 → 断言 `form-shop-input` 与 `form-amount-input`（286.00）预填 → 保存并确认看板出现该记录 → 生成年报 PNG 保存到 `test-results/visual/prod-annual-report.png` → 等 Service Worker 就绪后断网 reload，断言记录仍在且可打开记一笔表单。末尾硬断言（AI 请求被 mock、预填店名/金额、保存成功、离线记录存在、离线表单可打开、`pageErrors` 为空、年报 PNG > 1000 字节），任一失败或抛异常退出码为 1，`browser.close()` 在 `finally` 中执行。
- **`scripts/verify-github-pages.mjs`**（线上验收，可用 `BASE_URL` 指向任意已部署地址）：同样按 `EDGE_PATH` → 常见路径 → Playwright 浏览器回退；图标路径与截图目录基于脚本位置定位仓库根目录，不依赖 CWD；拦截并记录直连 OpenRouter 请求（URL、模型、`Authorization`），硬断言空账本引导与无 KPI 文案、记一笔后刷新持久化、年度总览与三张 KPI 卡片对齐、默认服务商为 OpenRouter 且模型为 `google/gemma-4-31b-it:free`、识图请求地址/模型/鉴权头正确、Key 只出现在 `Authorization` 头（不在 URL 与请求体）、AI 识别记录已保存、`/api` 代理请求数为 0、横向溢出为 0、页面错误与控制台错误为 0。不满足时打印失败项并设置退出码 1；JSON 结果字段保持兼容。
- **单元测试**：`pnpm test`（Vitest，不访问网络）覆盖领域纯函数、IndexedDB 仓储与备份/导入安全、视觉服务预设与校验/解析/重试/`finish_reason`/连接测试、Store 状态闭环；`pnpm test:coverage` 统计 `src/domain`、`src/services`、`src/data`；`pnpm exec tsc --noEmit -p tsconfig.app.json --noUnusedLocals true --noUnusedParameters true` 可校验未使用变量。

## 9. 不要回退的约束

- 不引入任何服务端代理（`/api/qwen` 等）或服务端 Key 方案；AI 识图与连接测试都从浏览器直连所选服务商。
- 不把 API Key 写入构建期环境变量、导出备份、日志或 URL；请求只通过 `Authorization` 头携带。
- 不恢复已下线的 `qwen-vl-plus` 默认配置，不设任何默认年度 KPI（`DEFAULT_TARGET_COUNT = 0`）。
- 保持 `docs/` 由 `pnpm run build:pages` 生成并由 `publish-github-api.mjs` 全量 tree 发布，不改成在远端旧 tree 上增量叠加。
