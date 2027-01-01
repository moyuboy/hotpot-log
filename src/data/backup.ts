import { isValidDateString } from '../domain/date';
import { clampAmountCents } from '../domain/money';
import type { AppSettings, BackupPayload, HotpotRecord, PhotoEntry, SauceRecipe, YearGoal } from '../domain/types';

export class BackupValidationError extends Error { constructor(message: string) { super(message); this.name = 'BackupValidationError'; } }

function isObj(v: unknown): v is Record<string, unknown> { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }

export function sanitizeImportedRecord(raw: unknown): HotpotRecord | null {
  if (!isObj(raw)) return null;
  if (typeof raw.date !== 'string' || !isValidDateString(raw.date)) return null;
  if (!Array.isArray(raw.broths)) return null;
  const broths = raw.broths.filter((b): b is string => typeof b === 'string' && Boolean(b.trim())).map(b => b.trim()).slice(0, 6);
  if (!broths.length) return null;
  const scenes = new Set(['dine_in', 'home', 'takeout', 'camping']);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    schemaVersion: 1,
    date: raw.date,
    scene: typeof raw.scene === 'string' && scenes.has(raw.scene) ? (raw.scene as HotpotRecord['scene']) : 'dine_in',
    shopName: typeof raw.shopName === 'string' && raw.shopName.trim() ? raw.shopName.trim().slice(0, 60) : '未命名火锅店',
    broths,
    spicyLevel: Math.max(0, Math.min(4, Math.round(Number(raw.spicyLevel) || 0))) as HotpotRecord['spicyLevel'],
    ingredients: Array.isArray(raw.ingredients) ? raw.ingredients.filter((x): x is string => typeof x === 'string').map(x => x.trim()).filter(Boolean).slice(0, 40) : [],
    sauces: Array.isArray(raw.sauces) ? raw.sauces.filter((x): x is string => typeof x === 'string').slice(0, 20) : undefined,
    amountCents: clampAmountCents(raw.amountCents),
    peopleCount: Math.max(1, Math.min(99, Math.round(Number(raw.peopleCount) || 1))),
    companions: typeof raw.companions === 'string' ? raw.companions.slice(0, 40) : undefined,
    rating: Math.max(1, Math.min(5, Math.round(Number(raw.rating) || 5))),
    note: typeof raw.note === 'string' ? raw.note.slice(0, 200) : undefined,
    photoIds: Array.isArray(raw.photoIds) ? raw.photoIds.filter((x): x is string => typeof x === 'string').slice(0, 4) : undefined,
    mealTime: typeof raw.mealTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.mealTime) ? raw.mealTime : undefined,
    isSample: raw.isSample === true ? true : undefined,
    aiRecognized: raw.aiRecognized === true ? true : undefined,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function buildBackupPayload(input: { records: HotpotRecord[]; goals: YearGoal[]; sauces: SauceRecipe[]; settings: AppSettings; photos: PhotoEntry[] }): BackupPayload {
  // 正式备份不包含示例数据；导出时不携带 apiKey（安全考虑，防止备份文件泄露密钥）
  const safeSettings: AppSettings = { ...input.settings, ai: { ...input.settings.ai, apiKey: '' } };
  return {
    app: 'hotpot-log',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    records: input.records.filter(r => !r.isSample),
    goals: input.goals,
    sauces: input.sauces,
    settings: safeSettings,
    photos: input.photos,
  };
}

export interface ParsedBackup { records: HotpotRecord[]; goals: YearGoal[]; sauces: SauceRecipe[]; settings?: Partial<AppSettings>; photos: PhotoEntry[]; exportedAt?: string }

// 备份导入只接受有限的界面设置，绝不从备份文件信任 AI 配置（防止注入 apiKey/useProxy/baseUrl 等）
export function sanitizeImportedSettings(raw: unknown): Partial<Pick<AppSettings, 'selectedYear' | 'theme' | 'seasonMode'>> {
  const out: Partial<Pick<AppSettings, 'selectedYear' | 'theme' | 'seasonMode'>> = {};
  if (!isObj(raw)) return out;
  if (typeof raw.selectedYear === 'number' && Number.isInteger(raw.selectedYear) && raw.selectedYear >= 2000 && raw.selectedYear <= 2100) out.selectedYear = raw.selectedYear;
  if (raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'system') out.theme = raw.theme;
  if (typeof raw.seasonMode === 'boolean') out.seasonMode = raw.seasonMode;
  return out;
}

export function parseBackupJson(text: string): ParsedBackup {
  if (typeof text !== 'string' || text.length > 80_000_000) throw new BackupValidationError('备份文件过大或格式无效（文本上限 80MB）');
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new BackupValidationError('文件不是有效的 JSON 格式'); }
  if (isObj(raw) && Array.isArray(raw.records) && raw.records.length > 20000) throw new BackupValidationError('备份记录数超过 20000 条上限，请拆分后导入');
  if (!isObj(raw) || raw.app !== 'hotpot-log') throw new BackupValidationError('这不是「锅记」导出的备份文件（缺少 app: hotpot-log 标识）');
  if (raw.schemaVersion !== 1) throw new BackupValidationError(`不支持的备份版本：${String(raw.schemaVersion)}`);
  if (!Array.isArray(raw.records)) throw new BackupValidationError('备份文件缺少 records 数组');
  const records: HotpotRecord[] = [];
  const seenIds = new Set<string>();
  for (const item of raw.records) {
    const rec = sanitizeImportedRecord(item);
    if (rec) {
      if (seenIds.has(rec.id)) rec.id = crypto.randomUUID();
      seenIds.add(rec.id);
      records.push(rec);
    }
  }
  const goals: YearGoal[] = Array.isArray(raw.goals) ? raw.goals.filter(isObj).map(g => ({
    year: Number(g.year),
    targetCount: Math.max(1, Math.min(3650, Math.round(Number(g.targetCount) || 52))),
    annualBudgetCents: g.annualBudgetCents ? clampAmountCents(g.annualBudgetCents) : undefined,
    monthlyBudgetCents: g.monthlyBudgetCents ? clampAmountCents(g.monthlyBudgetCents) : undefined,
  })).filter(g => Number.isInteger(g.year) && g.year >= 2000 && g.year <= 2100) : [];
  const sauces: SauceRecipe[] = Array.isArray(raw.sauces) ? raw.sauces.filter(isObj).filter(s => typeof s.name === 'string').map(s => ({
    id: typeof s.id === 'string' ? s.id : crypto.randomUUID(),
    name: String(s.name).slice(0, 30),
    items: Array.isArray(s.items) ? s.items.filter((i): i is string => typeof i === 'string').slice(0, 20) : [],
    createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
  })) : [];
  const photos: PhotoEntry[] = Array.isArray(raw.photos) ? raw.photos.filter(isObj).filter(p => typeof p.id === 'string' && typeof p.dataUrl === 'string' && p.dataUrl.startsWith('data:image/')).map(p => ({
    id: String(p.id), dataUrl: String(p.dataUrl),
    thumbDataUrl: typeof p.thumbDataUrl === 'string' ? p.thumbDataUrl : String(p.dataUrl),
    width: Number(p.width) || 0, height: Number(p.height) || 0, byteSize: Number(p.byteSize) || 0,
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
  })) : [];
  const settings = isObj(raw.settings) ? (raw.settings as Partial<AppSettings>) : undefined;
  // 返回值中的 settings 仍保留原对象（兼容旧调用），消费方必须用 sanitizeImportedSettings 清洗
  return { records, goals, sauces, settings, photos, exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : undefined };
}

// CSV 公式注入防护 + Excel 中文 BOM
export function escapeCsvCell(value: string | number): string {
  let s = String(value ?? '');
  if (/^[\t\r ]*[=+\-@]/.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function buildRecordsCsv(records: HotpotRecord[], brothLabelFn: (k: string) => string, ingLabelFn: (k: string) => string, sceneLabelFn: (s: string) => string): string {
  const header = ['日期', '场景', '店铺/地点', '锅底', '辣度(0-4)', '总金额(元)', '人数', '人均(元)', '评分', '涮菜', '点评', '是否AI识别'];
  const rows = [...records].filter(r => !r.isSample).sort((a, b) => b.date.localeCompare(a.date)).map(r => [
    r.date, sceneLabelFn(r.scene), r.shopName, r.broths.map(brothLabelFn).join('/'), r.spicyLevel,
    (r.amountCents / 100).toFixed(2), r.peopleCount, (Math.round(r.amountCents / Math.max(1, r.peopleCount)) / 100).toFixed(2),
    r.rating, r.ingredients.map(ingLabelFn).join('、'), r.note || '', r.aiRecognized ? '是' : '否',
  ]);
  return '\uFEFF' + [header, ...rows].map(r => r.map(escapeCsvCell).join(',')).join('\r\n');
}

