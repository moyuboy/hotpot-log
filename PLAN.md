# 锅记 HotpotLog · 2027 火锅统计 Web iOS App 计划书

> 状态：已按 Wave 0–4 完成首版实现（含 Qwen AI 识图扩展）  
> 制定日期：2027-01-01（Asia/Shanghai）  
> 工作目录：`E:\hot-pot`

---

## 1. 项目定位与目标

- **一句话定位**：一款为火锅爱好者打造的、装在 iPhone 主屏幕上的年度火锅记录与统计应用——像记手账一样有温度，像看年报一样有成就感。
- **核心问题**：今年吃了几顿火锅、花了多少钱、最爱什么锅底和涮菜、常去哪些店、有没有完成自己定下的“火锅 KPI”。
- **形态选择**：移动端优先的 Web App + PWA（渐进式 Web 应用）。界面与交互严格对齐 Apple Human Interface Guidelines（iOS HIG），在 iPhone Safari 中“添加到主屏幕”后全屏独立运行，视觉与手感接近原生 iOS App。
- **数据原则**：本地优先（Local-first）、无需注册登录、离线可用（火锅店地下层/信号差也能记账），数据完全归用户所有，支持一键导出备份。

---

## 2. 已实测环境与关键默认假设

### 2.1 环境实测（命令实跑结果）
- 工作区 `E:\hot-pot`：当前为空目录，无历史代码包袱。
- Node.js：`v24.16.0`；npm：`11.13.0`；pnpm：`11.28.5`；Git：`2.53.0.windows.2`。
- 当前系统时间：`2027-01-01T16:23:05+08:00`（Asia/Shanghai）。

### 2.2 默认决策（先提案，实施时直接按此执行）
| 决策点 | 默认方案 | 理由与备选 |
| --- | --- | --- |
| “今年”的口径 | 默认统计 **2027 自然年（2027-01-01 至 2027-12-31）**，顶部提供年份切换器（2025 / 2026 / 2027…） | 今天是 2027 元旦，正好从“今年第一顿”开始记录；兼容补录往年数据 |
| 统计周期补充 | 除自然年外，洞察页提供可选的 **“火锅季”视角（当年 10 月 1 日 – 次年 3 月 31 日）** | 秋冬春是火锅旺季，跨年统计更贴合真实吃法；默认关闭，不干扰自然年主口径 |
| 是否做原生 App | 先做 **iOS 风格 PWA**，不做原生 Swift 工程 | 开发快、跨设备浏览器可开、免上架审核；数据层抽象仓储接口，未来可用 Capacitor 套壳上架 App Store |
| 后端与账号 | **纯前端本地存储（IndexedDB）**，不做后端服务 | 个人隐私数据（账单、照片）不出本机，零运维成本 |
| 金额与币种 | 人民币 ¥，内部一律以整数“分”（`amountCents`）存储和计算 | 杜绝 `0.1 + 0.2` 浮点精度误差 |
| 日期处理 | 统一存本地日期字符串 `YYYY-MM-DD`，配专用 `parseLocalDate` 纯函数 | 避免 `new Date('2027-01-01')` 按 UTC 解析导致跨时区差一天、跨年记录串年份 |

---

## 3. 功能范围（In / Out & 优先级）

### 3.1 P0 核心闭环（首期必须有）
1. **年度总览看板（首页）**：年份切换（默认 2027）、年度目标进度环（目标顿数）、累计顿数、累计消费、顿均消费、个人次均实付、52 周火锅热力日历、月度顿数/消费趋势图、锅底 TOP5、辣度分布、年度徽章预览。
2. **记一笔（新增/编辑）**：30 秒内完成录入——日期（默认今天，快捷“昨天”）、场景（堂食/在家煮/外卖/露营）、店名（常用品牌快捷标签 + 历史联想）、锅底多选（支持鸳鸯/三拼）、辣度 5 档、涮菜标签（分组快捷点选 + 自定义 + “复制上次”）、总金额与人数（实时算人均）、评分（1–5 星）、同行人、一句话点评。
3. **记录时间线与月历**：按月份分组的卡片流、月历打卡视图、关键词搜索、按锅底/辣度/场景筛选、详情查看、编辑、iOS Action Sheet 二次确认删除。
4. **年度目标设置**：设置 2027 年度火锅顿数目标（如 52 顿“每周一锅”或 60 顿）与年度/月度预算。
5. **本地持久化与空状态**：IndexedDB 自动保存；首次打开为精致空状态 +「体验示例数据」（明确角标标识，可一键清空，不计入真实导出）。

### 3.2 P1 体验增强（第二波交付）
1. **涮菜图鉴与食材榜**：内置 60+ 常见食材库（肉类/内脏/丸滑/海鲜/蔬菜/菌菇豆制品/主食），记录“今年解锁了 X 种食材”、最爱食材 TOP10、最近新解锁。
2. **店铺排行榜与口味画像**：按消费次数、平均评分、累计花费排店铺榜；锅底偏好环图、辣度雷达/分段分布。
3. **照片记录**：每顿最多 4 张照片，浏览器 Canvas 本地压缩（最长边 1280px，WebP/JPEG 0.8），存 IndexedDB，时间线卡片展示封面，详情页大图浏览。
4. **我的蘸料配方**：收藏专属蘸料（如“香油+蒜泥+香菜+蚝油+一点醋”），记一笔时可一键引用并统计常用蘸料。
5. **成就徽章系统**：如「2027 第一锅」「无辣不欢（重辣/特辣满 10 次）」「番茄脑袋（番茄锅满 8 次）」「一月四锅」「深夜食堂（23:00–04:00）」「一个人也要好好吃火锅」「回头客（同店满 5 次）」，达成时弹庆祝卡片。

### 3.3 P2 亮点与工程化（第三波交付）
1. **PWA 离线安装**：完整 `manifest`、iOS 图标与启动图、`vite-plugin-pwa` Service Worker 离线缓存；首次在 iOS Safari 打开时展示“分享 → 添加到主屏幕”引导卡。
2. **数据备份与导出**：JSON 全量备份/恢复（含照片、带 `schemaVersion` 校验与合并/覆盖两种模式）、CSV 账单导出（方便 Excel 对账）。
3. **年度火锅报告分享图**：Canvas 生成竖版「我的 2027 火锅年报」长图（顿数、花费、最爱锅底、必点菜、最夸张的一顿、专属称号），一键保存图片发朋友圈/小红书。
4. **深色模式与动效打磨**：暖炭色夜间主题、iOS 大标题滚动收缩、底部 Sheet 下拉关闭、列表左滑快捷操作、数字滚动动画。

### 3.4 Out of Scope（本期明确不做）
- 不做多用户社交社区、好友动态流、公开评论。
- 不做外卖平台/支付账单自动抓取（无公开合规接口，靠手动快捷录入 + 模板复用解决效率）。
- 首期不做实时多人云同步（预留 `StorageAdapter` 接口与 `updatedAt` 字段供后续扩展）。

---

## 4. 信息架构与页面设计（iOS 原生结构）

底部固定毛玻璃 Tab Bar（4 个标签）+ 首页/记录页右下角悬浮「+ 记一锅」主按钮（点击以底部弹起 Sheet 或全屏模态打开表单）。

| Tab | 名称 | 核心模块 | 关键交互 |
| --- | --- | --- | --- |
| 1 | **看板**（年度总览） | 大标题「2027 锅记」+ 年份胶囊切换；年度目标 Hero 卡（进度环 + 顿数大数字 + 距离目标还差 N 顿 / 超出 N 顿）；三宫格指标（总消费 / 顿均 / 次均人均）；52 周热力日历（点格子弹出当天记录小卡）；月度趋势柱状图（顿数/金额切换）；锅底 TOP5 横条图（带锅底专属色）；辣度分布；徽章墙预览 | 下拉回弹、大标题随滚动收缩为居中导航标题；点任一统计卡跳转对应筛选后的记录列表 |
| 2 | **记录**（时间线） | 顶部分段控件「时间线 / 月历」；搜索框 + 筛选胶囊（锅底 / 辣度 / 场景 / 评分）；按月分组卡片（日期徽章、店名、锅底色签、金额与人均、评分星、照片缩略图、食材预览） | iOS 左滑露出“编辑 / 删除”；点击进详情；筛选无结果时提供“清除筛选” |
| 3 | **记一笔**（表单） | 日期快捷选择（今天/昨天/日期滚轮）；场景分段控件；店名输入 + 常去 chips（海底捞/巴奴/凑凑/珮姐/潮汕牛肉/家里厨房等）；锅底网格 chips（牛油/清油/番茄/菌汤/骨汤/潮汕清汤/椰子鸡/猪肚鸡/冬阴功/酸汤/寿喜烧/粥底等，可多选拼锅）；辣度 5 段滑块/按钮（不辣→特辣，配辣椒图标数量）；涮菜分组折叠 chips（高频置顶）+ 自定义标签输入 +「带入上次食材」；金额大输入框（唤起数字键盘 `inputmode="decimal"`）+ 人数步进器 + 实时人均预览；蘸料标签；评分星；点评输入；照片九宫格（P1） | 保存后弹性反馈 + 若解锁新徽章弹庆祝卡；未保存离开弹出放弃确认；支持「存为常用模板」（P1） |
| 4 | **我的**（洞察与管理） | 年度目标与预算卡片；店铺排行榜；食材图鉴进度与 TOP10；蘸料配方管理；火锅季（10–3 月）切换开关；深色模式开关；数据管理（JSON 备份/恢复、CSV 导出、存储空间占用、清空示例数据/清空全部数据双重确认）；关于与 iOS 安装引导 | 危险操作统一用底部 Action Sheet 二次确认；导出文件通过系统分享/下载 |

---

## 5. 统计口径与纯函数规则（确定性计算，禁止运行时随意估算）

所有统计逻辑集中在 `src/domain/stats/` 纯函数模块，输入记录数组与年份参数，输出确定结果，全部配 Vitest 单元测试。

| 指标 | 精确口径 | 边界规则 |
| --- | --- | --- |
| 年度记录集合 | `record.date.slice(0, 4) === String(year)`（`date` 严格为 `YYYY-MM-DD`） | 排除 `isSample === true` 的记录（除非用户正处于“示例预览模式”，此时全局显示示例水印横幅） |
| 总顿数 | 年度记录条数 | 同一天吃 2 顿记 2 条算 2 顿；同日同店同金额重复保存仅在用户主动点击保存时生成，UI 做防连点 |
| 累计总消费 | `Σ amountCents`（分），展示时 `(cents / 100).toFixed(2)` | 全程整数运算 |
| 顿均消费 | `round(Σ amountCents / 顿数)` | 顿数为 0 时返回 0，不显示 `NaN`/`Infinity` |
| 次均个人实付（人均） | `round(Σ round(amountCents / peopleCount) / 顿数)` | 单顿人均 `perCapitaCents(r) = Math.round(r.amountCents / Math.max(1, r.peopleCount))`；与“顿均消费”明确区分标签，避免歧义 |
| 目标完成率 | `totalCount / targetCount`（展示百分比四舍五入到整数；进度环比例上限截断为 1，超额文字另标） | `targetCount` 限制在 `1..3650`，默认 52 |
| 预算执行率 | 年度/月度 `Σ amountCents / budgetCents`；超支时进度条变红并显示超支金额 | `budgetCents` 未设置或 0 时不显示预算模块 |
| 月度聚合 | 按 `date.slice(5, 7)`（`01`–`12`）分 12 桶，无记录的月份为 0 而非跳过（保证 X 轴完整 12 个月） | 当前年份的未来月份柱体可正常为 0，不伪造预测数据 |
| 锅底 / 食材 TOP N | 按“包含该项的顿数”降序（一锅多选会同时计入各锅底，标注“按出现顿次统计”）；顿次相同则按名称字典序稳定排序 | TOP5 之外合并为“其他”或仅展示前 N 并在图表注明口径 |
| 连续吃火锅周数（Streak） | 以 ISO 周（周一为起点）统计有记录的连续周数；当前周还没吃则不断，检查上一周起的连续记录 | 跨年时周归属以 ISO 8601 周年规则纯函数计算并测试（如 2027-01-01 属于 2026-W53） |
| 热力日历色阶 | 按当日顿数：0 顿=浅灰米；1 顿=浅番茄色；2 顿=中红；≥3 顿=深牛油红 | 一年 52/53 周网格按周一~周日对齐，1 月 1 日位置准确留白 |
| 本地日期解析 | `parseLocalDate('YYYY-MM-DD')` 用 `new Date(y, m - 1, d)` 构造，禁止 `new Date('YYYY-MM-DD')` 直接解析日期串 | 单测覆盖 `2027-01-01`、`2027-12-31`、`2028-02-29`（闰年）及跨时区偏移场景 |

---

## 6. 数据模型与存储设计

### 6.1 TypeScript 核心模型

```ts
export type SceneType = 'dine_in' | 'home' | 'takeout' | 'camping';
export type SpicyLevel = 0 | 1 | 2 | 3 | 4; // 不辣 / 微辣 / 中辣 / 重辣 / 特辣

export interface HotpotRecord {
  id: string;                 // crypto.randomUUID()
  schemaVersion: 1;
  date: string;               // 本地日期 'YYYY-MM-DD'
  scene: SceneType;
  shopName: string;           // 店名，在家煮默认「家里厨房」
  broths: string[];           // 锅底字典 key，如 'beef_oil'、'tomato'，至少 1 个
  spicyLevel: SpicyLevel;
  ingredients: string[];      // 食材字典 key 或自定义名称
  sauces?: string[];          // 蘸料配方/标签
  amountCents: number;        // 整数，>= 0（支持免单/霸王餐记 0）
  peopleCount: number;        // 整数，>= 1
  companions?: string;        // 同行人标签，如「和对象」「部门聚餐」
  rating: number;             // 整数 1..5，默认 5
  note?: string;              // 一句话点评，<= 200 字
  photoIds?: string[];        // 关联 IndexedDB 照片表 key
  mealTime?: string;          // 可选 'HH:mm'，用于「深夜食堂」徽章；缺省则该条不参与深夜判定
  isSample?: boolean;         // 示例数据标记，默认 undefined/false
  createdAt: number;          // epoch ms
  updatedAt: number;          // epoch ms
}

export interface YearGoal {
  year: number;
  targetCount: number;        // 默认 52
  annualBudgetCents?: number;
  monthlyBudgetCents?: number;
}

export interface SauceRecipe {
  id: string;
  name: string;               // 如「香油蒜泥经典碟」
  items: string[];            // 配方内容
  createdAt: number;
}

export interface AppSettings {
  selectedYear: number;       // 默认当前自然年（2027）
  theme: 'light' | 'dark' | 'system';
  activeSauces?: string[];
  dismissedInstallHint?: boolean;
}

export interface BackupPayload {
  app: 'hotpot-log';
  schemaVersion: 1;
  exportedAt: string;
  records: HotpotRecord[];
  goals: YearGoal[];
  sauces: SauceRecipe[];
  settings: AppSettings;
  photos: { id: string; dataUrl: string }[];
}
```

### 6.2 存储层架构
- 选用 **IndexedDB**（通过 `idb` 轻量封装，约 1KB 级依赖）而非 `localStorage`：原因是可以存 Blob、容量不受 5MB 限制，未来照片存取更稳。
- Object Stores：`records`（索引 `by-date`）、`goals`（key=`year`）、`sauces`、`settings`、`photos`、`meta`（存 schema 版本）。
- 数据访问统一走 `HotpotRepository` 接口：UI 组件不直接调用 IndexedDB API，后续若加云同步或 Capacitor SQLite 只替换实现层。
- 状态管理：`zustand` 维护内存快照与加载状态，所有写操作先写 IndexedDB 成功后再更新 store（持久化优先，刷新不丢数据）；统计结果用 `useMemo` / 选择器基于当前记录集派生，不冗余存统计快照，避免缓存不一致。

---

## 7. 视觉方向与 iOS 设计规范

### 7.1 美学方向：「暖灶红油 · 热气腾腾的手账感」
不走冷冰冰的蓝色数据后台风，而是把火锅的烟火气装进 iOS 精致卡片里：
- **主色**：牛油朱砂红 `--brand: #E23E22`；辅助色 暖辣橙 `#FF7A45`、姜黄 `#F2B84B`、罗勒绿 `#5C8A4D`（清汤/蔬菜/正向标签）。
- **背景**：暖米白 `--bg: #FAF6F0`；卡片 `--card: rgba(255, 255, 255, 0.88)` 配 `backdrop-filter: blur(20px) saturate(180%)` 与 1px 暖灰发丝边框。
- **深色模式**：暖炭底 `#17120F`、深棕卡片 `#241C17`、品牌红微调亮 `#FF5438`，夜里躺床上记夜宵不刺眼。
- **锅底颜色编码**（全局一致）：牛油红 `#C8281E`、清油橙红 `#E85D2A`、番茄 `#F26B4F`、菌汤棕金 `#9A6B3F`、骨汤米金 `#C9A86A`、潮汕清汤翠 `#5C8A4D`、冬阴功亮橘 `#F0801A`、椰子鸡椰青绿 `#7FB069`、寿喜烧琥珀 `#B87A3D`。
- **字体与数字**：`-apple-system, BlinkMacSystemFont, "SF Pro Rounded", "PingFang SC", "Helvetica Neue", sans-serif`；金额与顿数大数字开启 `font-variant-numeric: tabular-nums` 防跳动。
- **图标与插画**：`lucide-react` 线性图标 + **自绘 SVG 铜锅/鸳鸯锅插画与九宫格徽章图标**（不用系统 emoji 充当主视觉图标），Hero 卡片配轻微漂浮的 CSS 蒸汽线条动画（尊重 `prefers-reduced-motion`）。

### 7.2 iOS 原生细节清单（验收逐项核对）
- `viewport` 包含 `viewport-fit=cover`；`apple-mobile-web-app-capable=yes`、`apple-mobile-web-app-status-bar-style=default`、`apple-touch-icon` 180×180。
- 顶部导航与底部 Tab Bar 使用毛玻璃材质并分别加上 `env(safe-area-inset-top)` 与 `env(safe-area-inset-bottom)`，主内容底部留白避开 Home Indicator。
- 触控目标 ≥ 44×44pt；点击态去除灰色默认高亮（`-webkit-tap-highlight-color: transparent`），改用按压缩放 `scale(0.97)` 反馈。
- 底部弹层统一用圆角 16px 的 Sheet（顶部拖拽横条 `grabber` + 背景半透明压暗），删除等破坏性确认用 iOS Action Sheet（取消按钮独立置底加粗），不调用浏览器原生 `alert/confirm`。
- 输入框字号 ≥ 16px（防止 iOS Safari 聚焦输入框时自动放大页面）。
- 桌面宽屏访问时居中展示 `max-width: 430px` 的应用舞台并配浅色氛围背景与「手机预览」说明，保证桌面开发和截图验收时比例真实。

---

## 8. 技术选型与目录结构

- **框架与构建**：Vite + React 19 + TypeScript（严格模式 `strict: true`），包管理 `pnpm`。
- **状态与存储**：`zustand` + `idb`。
- **图表**：自绘轻量 SVG 组件（年度进度环、月度柱状/折线、横向条形图、热力网格、占比环图）——比引入重型图表库包体更小、样式与动效 100% 可控、离线无字体依赖。
- **图标**：`lucide-react` + 自绘 SVG。
- **PWA**：`vite-plugin-pwa`（Workbox 预缓存静态资源 + manifest）。
- **测试**：Vitest（纯函数与仓储层单测）+ Playwright（iPhone 15 Pro 视口与 WebKit/Chromium 双内核 E2E 与截图）。

规划目录结构：
```text
E:\hot-pot
├─ PLAN.md                        # 本计划书
├─ index.html                     # iOS meta / viewport / 启动图标声明
├─ vite.config.ts                 # React + VitePWA 配置
├─ package.json                   # scripts: dev / build / preview / test / test:e2e
├─ public/                        # PWA 图标、启动图、自定义 SVG 静态资源
└─ src/
   ├─ main.tsx / App.tsx          # 入口、Tab 导航容器、全局弹层挂载
   ├─ styles/                    # tokens.css（颜色/间距/圆角/安全区）、global.css
   ├─ domain/                    # 纯领域层（无 React / 无 DOM 依赖，便于单测）
   │  ├─ types.ts                # HotpotRecord / YearGoal 等模型
   │  ├─ constants.ts            # 锅底库、食材库、品牌快捷库、徽章规则定义
   │  ├─ date.ts                 # parseLocalDate / formatLocalDate / ISO 周工具
   │  ├─ money.ts                # 分转元格式化、人均计算
   │  └─ stats.ts                # 年度过滤、聚合、TOP N、streak、热力格、徽章判定
   ├─ data/                      # IndexedDB 仓储、照片压缩、导入导出、示例数据
   │  ├─ db.ts
   │  ├─ repository.ts
   │  ├─ image.ts
   │  ├─ backup.ts               # JSON 导入 schema 校验 + CSV 生成（BOM 防 Excel 中文乱码）
   │  └─ sampleData.ts           # 示例数据生成器（固定种子可复现，日期落在 2027 年内且不晚于当天）
   ├─ store/                     # zustand store
   ├─ components/                # Sheet、ActionSheet、ProgressRing、Heatmap、BarChart、DonutChart、BadgeIcon 等
   ├─ pages/                     # DashboardPage / RecordsPage / RecordForm / ProfilePage
   └─ test/                      # 单测与 E2E 用例
```

---

## 9. 分阶段实施计划（Wave 0–4）

按顺序逐波推进，每波完成后运行验证命令并保留证据（测试输出 + Playwright 截图），通过验收门禁再进入下一波。

### Wave 0 · 工程基座与设计 Token（约 0.5 个工作单元）
- 初始化 pnpm + Vite + React + TypeScript 工程；安装 `zustand`、`idb`、`lucide-react`、`vite-plugin-pwa`、`vitest`、`playwright` 等依赖。
- 配置 `tsconfig` 严格模式、`package.json` scripts（`dev`、`build`、`preview`、`test`、`test:e2e`）。
- 编写 `tokens.css`（浅色/深色变量、锅底色板、安全区、毛玻璃材质、iOS 字体栈）与 `index.html` iOS 元信息。
- **验收门禁**：`pnpm install` 成功，`pnpm build` 产出 `dist/` 无 TS 报错；`pnpm test` 可运行。

### Wave 1 · 领域层、存储层与统计单测（TDD 先行）
- 实现 `types.ts`、`constants.ts`（完整锅底/食材/品牌/蘸料字典）、`date.ts`、`money.ts`、`stats.ts`（含徽章判定、ISO 周 streak、热力格）。
- 编写 Vitest 单测（≥ 35 个用例），重点覆盖：跨年记录隔离（2026-12-31 vs 2027-01-01）、闰年 `2028-02-29`、UTC 时区差 8 小时边界、0 金额/0 顿数不除零、人均四舍五入、多锅底重复计入顿次口径、ISO 周跨年 streak（2027-01-01 属于 2026-W53）、示例数据不计入正式统计、徽章阈值恰好达成/差 1 不达成。
- 实现 `idb` 仓储（CRUD、按日期索引查询、事务写入）、示例数据生成器、JSON 导入校验与 CSV 导出纯函数。
- **验收门禁**：`pnpm test` 全部通过；仓储写入与读取键名一致（配对契约断言）。

### Wave 2 · MVP 界面与核心闭环（优先让你用起来）
- 实现 iOS 外壳：底部毛玻璃 Tab Bar、顶部 Large Title 导航、全局 Sheet / ActionSheet / Toast、自绘铜锅 Logo 与 SVG 图表组件库。
- 完成 **首页看板**（2027 默认年、年份切换、目标进度环、三项核心金额指标、热力日历及当日弹卡、月度柱状图、锅底 TOP5、辣度分布、示例模式横幅）。
- 完成 **记一笔表单**（全部 P0 字段、快捷 chips、实时人均预览、防连点保存、未保存离开拦截、表单内联校验提示）。
- 完成 **记录页**（时间线 + 月历双视图、搜索筛选、详情、编辑、ActionSheet 删除）与 **我的页 P0 部分**（目标与预算编辑、数据备份导入导出、示例数据加载/清除、深色模式）。
- **验收门禁**：`pnpm build` 通过；Playwright 在 `iPhone 15 Pro` 视口跑通 E2E：新增 2026 与 2027 跨年记录 → 2027 看板只计 2027 → 刷新页面 IndexedDB 数据仍在 → 修改金额后统计同步变化 → 删除记录 → 导出 JSON/CSV 触发下载；输出各 Tab 截图并人工目检排版无溢出、无遮挡。

### Wave 3 · 火锅灵魂功能与 iOS 打磨（P1）
- 上线涮菜图鉴与食材 TOP 榜、店铺排行榜、蘸料配方收藏与一键引用、照片上传压缩与浏览、徽章墙与解锁庆祝弹窗、「火锅季（10–3 月）」视图开关、记录左滑快捷操作、大标题滚动收缩。
- **验收门禁**：补充徽章/食材/照片压缩相关单测全绿；Playwright 验证照片上传后刷新仍可见、食材图鉴计数准确、深色模式对比度可读，输出深色模式截图。

### Wave 4 · PWA 离线、年报分享图与最终交付（P2）
- 生成全套 PNG 图标（192/512/180）与启动图，启用 `vite-plugin-pwa` 离线预缓存；添加 iOS「添加到主屏幕」图文引导卡。
- 实现 Canvas「我的 2027 火锅年报」分享长图生成与下载。
- 完整回归：`pnpm build` + `vite preview` 下跑生产构建 E2E（含断网离线打开并新增记录、恢复联网数据仍在、年报图片生成非空白）。
- 编写 `README.md`：本地启动命令、局域网手机访问方式（`vite --host`）、iPhone Safari 添加到主屏幕步骤、数据备份注意事项。
- **验收门禁**：生产构建 E2E 全绿、Lighthouse 移动端 PWA/性能基础检查达标、全部计划功能可演示。

---

## 10. 测试与验收矩阵汇总

| 层级 | 覆盖内容 | 工具与通过标准 |
| --- | --- | --- |
| 单元测试 | 日期时区与跨年边界、ISO 周计算、金额分转元与人均舍入、聚合与 TOP N 排序稳定性、streak 连击、徽章阈值、CSV 转义（逗号/引号/换行）与 BOM、JSON 备份 schema 校验拒绝非法数据 | Vitest，100% 通过；`src/domain/` 纯函数语句覆盖率 ≥ 90% |
| E2E 功能 | 首次空状态 → 记第一顿 → 列表与看板联动 → 编辑 → 删除确认 → 刷新持久化 → 年份切换 2026/2027 → 搜索与筛选 → 目标预算修改与超支提示 → 示例数据开启与一键清空 → JSON 导出再导入闭环 | Playwright（Chromium + WebKit，iPhone 视口），全绿 |
| iOS 视觉与体验 | 无横向滚动条、无文字溢出/截断、输入框聚焦不放大（≥16px）、底部 Sheet 不被 Home Indicator 遮挡、触控热区 ≥44px、深色模式对比清晰、桌面预览居中美观 | Playwright 截图人工逐页检查 + DOM 边界断言（`scrollWidth <= innerWidth`、按钮 boundingBox 高度达标） |
| PWA 与离线 | Service Worker 注册成功、断网刷新仍可打开并记账、安装后全屏显示 | 生产构建 `preview` 下 Playwright `context.setOffline(true)` 断言通过 |

---

## 11. 风险与应对措施

| 风险 | 影响 | 应对方案 |
| --- | --- | --- |
| iOS Safari 长时间不访问可能回收网站本地存储（ITP/存储压力） | 本地记录丢失 | 首次录入后温和提示「建议每月导出一次 JSON 备份」；提供一键备份导出；后续版本可加云同步 |
| 照片过多占用存储 | 写入变慢或配额不足 | Canvas 压缩至最长边 1280px + 质量 0.8；每顿限 4 张；写入失败捕获 `QuotaExceededError` 并提示清理；设置页显示已用空间 |
| 时区与 UTC 字符串导致日期错一天/串年份 | 跨年统计出错 | 强制 `YYYY-MM-DD` 本地日期字符串 + `parseLocalDate` 纯函数 + 跨年/时区专项单测 |
| 浮点运算导致金额少 1 分 | 统计对不上账 | 内部全部用整数“分”计算，展示层统一格式化 |
| Service Worker 缓存旧版本导致更新不生效 | 改完功能用户看不到新版 | `vite-plugin-pwa` 配置 `registerType: 'autoUpdate'`，新版本提示轻量 Toast 自动刷新 |
| 火锅店信号差或弱网 | 关键时刻打不开 | 静态资源全部预缓存，核心功能零网络依赖，纯离线可用 |

---

## 12. 后续可选演进（不在本期承诺范围内）
- 用 Capacitor 将现有 React 代码直接打包为原生 iOS App 上架 App Store（复用率 >95%）。
- 接入 iCloud / Supabase 实现多设备同步（利用预留的 `Repository` 接口与 `updatedAt` 时间戳做增量同步）。
- 接入 Apple 快捷指令（Shortcuts）通过 URL Scheme 快速打开「记一笔」页面。

---

## 13. 执行入口说明

本计划书是后续开发的唯一基准文档。进入实施阶段时，直接从 **Wave 0 → Wave 1 → Wave 2（MVP 可用）→ Wave 3 → Wave 4** 顺序推进；如实施过程中需调整默认设定（例如默认统计年份改为 2026、修改目标顿数默认值、增加云同步），先同步修订本文件对应章节再改代码，保证计划与实现一致。

---

## 14. 追加实施记录与 Qwen 多模态识图模块（本轮已落地）

- 实施方式：主 Agent 先搭建并通过 `tsc` 校验共享底座（领域层、统计纯函数、IndexedDB 仓储、Zustand Store、UI 设计 Token、SVG 图表、Qwen 客户端与同源代理），随后并行派出 **4 个子 Agent** 分别实现看板（`DashboardPage`/`GoalEditorSheet`）、记录列表与详情及年报图（`RecordsPage`/`RecordDetailSheet`/`shareCard`）、记一笔表单与 Qwen 识图（`RecordFormSheet`/`QwenSettingsSheet`/`qwenConnect`）、我的洞察与备份（`ProfilePage`/`InsightsSection`/`SauceManagerSheet`）。
- **新增 P1 能力「Qwen AI 识图记账」**：对接阿里云百炼 OpenAI 兼容接口 `/compatible-mode/v1/chat/completions`，支持 `qwen-vl-plus`（默认）/ `qwen-vl-max` / `qwen3-vl-plus` / `qwen3-vl-flash`；拍照或相册多选最多 4 张，本地压缩后发送；返回锅底、辣度、涮菜（归一化为字典 key）、店名、金额（分）、人数、日期与点评草稿，自动预填表单并由用户核对后保存。
- **同源代理避免 CORS 与保护 Key**：开发（Vite 中间件）与生产（`server.mjs` / `vite preview`）统一挂载 `/api/qwen/chat/completions`，支持界面填写 Key 或服务端 `.env.local` 配置 `DASHSCOPE_API_KEY`；非 HTTPS 公网接口地址自动拒绝防 Key 泄露；Key 不写入 JSON 导出备份。
- 所有里程碑验证：`pnpm build` 通过，Vitest 72 个单测/集成测试全绿，Playwright E2E（含拦截 Qwen 模拟真实响应识图闭环）与生产离线 Service Worker 测试全绿。
