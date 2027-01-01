export type SceneType = 'dine_in' | 'home' | 'takeout' | 'camping';
export type SpicyLevel = 0 | 1 | 2 | 3 | 4;
export type TabId = 'dashboard' | 'records' | 'profile';

export interface HotpotRecord {
  id: string;
  schemaVersion: 1;
  date: string; // YYYY-MM-DD 本地日期
  scene: SceneType;
  shopName: string;
  broths: string[]; // 锅底字典 key 或自定义文本
  spicyLevel: SpicyLevel;
  ingredients: string[]; // 食材字典 key 或自定义名称
  sauces?: string[];
  amountCents: number; // 整数分，>= 0
  peopleCount: number; // 整数 >= 1
  companions?: string;
  rating: number; // 1..5 整数
  note?: string;
  photoIds?: string[];
  mealTime?: string; // HH:mm 可选，用于深夜食堂徽章
  isSample?: boolean;
  aiRecognized?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type HotpotDraft = Omit<HotpotRecord, 'id' | 'schemaVersion' | 'createdAt' | 'updatedAt'> & { id?: string };

export interface YearGoal {
  year: number;
  targetCount: number;
  annualBudgetCents?: number;
  monthlyBudgetCents?: number;
}

export interface SauceRecipe {
  id: string;
  name: string;
  items: string[];
  createdAt: number;
}

export type QwenModelId = 'qwen-vl-plus' | 'qwen-vl-max' | 'qwen3-vl-plus' | 'qwen3-vl-flash' | string;

export type VisionProviderId = 'openrouter' | 'qwen' | 'openai' | 'zhipu' | 'doubao' | 'local' | 'custom';

export interface AiSettings {
  provider: VisionProviderId; // 识图服务商：默认 openrouter（Google Gemma 4 免费视觉模型）；百炼为 qwen3.6-plus
  apiKey: string;             // 存本机 IndexedDB；调用识图时作为 Authorization Bearer 发给所选服务商
  model: string;              // 模型名称 / 推理接入点 ID，如 google/gemma-4-31b-it:free、qwen3.6-plus
  baseUrl: string;            // OpenAI 兼容接口基地址（自动补全 /chat/completions）
  useProxy: boolean;          // 兼容保留字段，现已统一浏览器直连（恒为 false）
  autoRecognize: boolean;     // 选图后自动触发 AI 识别（默认 true）
}

export interface AppSettings {
  selectedYear: number;
  theme: 'light' | 'dark' | 'system';
  seasonMode: boolean; // 火锅季视图（当年10月-次年3月）
  dismissedInstallHint?: boolean;
  ai: AiSettings;
}

export interface PhotoEntry {
  id: string;
  dataUrl: string; // image/jpeg;base64,...
  thumbDataUrl?: string;
  width: number;
  height: number;
  byteSize: number;
  createdAt: number;
}

export interface BackupPayload {
  app: 'hotpot-log';
  schemaVersion: 1;
  exportedAt: string;
  records: HotpotRecord[];
  goals: YearGoal[];
  sauces: SauceRecipe[];
  settings: AppSettings;
  photos: PhotoEntry[];
}

// ===== Qwen 多模态识图结构化结果 =====
export interface RecognitionFieldConfidence {
  shopName?: number;
  broths?: number;
  ingredients?: number;
  amountCents?: number;
  spicyLevel?: number;
  peopleCount?: number;
}

export interface HotpotRecognition {
  isHotpot: boolean;               // 是否与火锅/聚餐涮煮场景相关
  scene?: SceneType;
  shopName?: string;               // 识别出的门店/品牌，在家煮为「家里厨房」，无法判断留空
  broths: string[];                // 命中字典 key（如 beef_oil）或简短自定义名称
  spicyLevel?: SpicyLevel;
  ingredients: string[];           // 优先返回 INGREDIENTS 字典 key，未收录的可用中文短名
  amountCents?: number;            // 小票/账单总金额（整数分）
  peopleCount?: number;            // 推测就餐人数
  mealTime?: string;               // HH:mm 若小票可见
  date?: string;                   // YYYY-MM-DD 若小票明确可见日期（注意年份合理性校验）
  note?: string;                   // 一句简短生动的 AI 点评草稿（<= 40字）
  summary: string;                 // 给用户看的一句话识别说明
  confidence: RecognitionFieldConfidence;
}

