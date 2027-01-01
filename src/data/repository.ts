import { getDB } from './db';
import { defaultAiSettings } from '../services/qwen';
import { DEFAULT_TARGET_COUNT } from '../domain/constants';
import { clampAmountCents } from '../domain/money';
import { isValidDateString, todayString } from '../domain/date';
import type { AppSettings, HotpotDraft, HotpotRecord, PhotoEntry, SauceRecipe, YearGoal } from '../domain/types';

const SETTINGS_KEY = 'app-settings';

export function sanitizeRecordInput(draft: HotpotDraft, existing?: HotpotRecord): HotpotRecord {
  if (!isValidDateString(draft.date)) throw new Error('请选择有效的用餐日期');
  const broths = Array.from(new Set((draft.broths || []).map(b => String(b).trim()).filter(Boolean))).slice(0, 6);
  if (broths.length === 0) throw new Error('请至少选择一种锅底');
  const ingredients = Array.from(new Set((draft.ingredients || []).map(i => String(i).trim()).filter(Boolean))).slice(0, 40);
  const now = Date.now();
  const people = Math.max(1, Math.min(99, Math.round(Number(draft.peopleCount) || 1)));
  const rating = Math.max(1, Math.min(5, Math.round(Number(draft.rating) || 5)));
  const level = Math.max(0, Math.min(4, Math.round(Number(draft.spicyLevel) || 0)));
  return {
    id: existing?.id || draft.id || crypto.randomUUID(),
    schemaVersion: 1,
    date: draft.date,
    scene: draft.scene || 'dine_in',
    shopName: String(draft.shopName ?? '').trim().slice(0, 60) || (draft.scene === 'home' ? '家里厨房' : '未命名火锅店'),
    broths,
    spicyLevel: level as HotpotRecord['spicyLevel'],
    ingredients,
    sauces: draft.sauces ? Array.from(new Set(draft.sauces.map(s => s.trim()).filter(Boolean))).slice(0, 20) : undefined,
    amountCents: clampAmountCents(draft.amountCents),
    peopleCount: people,
    companions: draft.companions ? String(draft.companions).trim().slice(0, 40) : undefined,
    rating,
    note: draft.note ? String(draft.note).trim().slice(0, 200) : undefined,
    photoIds: draft.photoIds ? draft.photoIds.slice(0, 4) : undefined,
    mealTime: draft.mealTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(draft.mealTime) ? draft.mealTime : undefined,
    isSample: draft.isSample ?? existing?.isSample,
    aiRecognized: draft.aiRecognized ?? existing?.aiRecognized,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export const repository = {
  async getAllRecords(): Promise<HotpotRecord[]> {
    const db = await getDB();
    return db.getAll('records');
  },
  async putRecord(draft: HotpotDraft): Promise<HotpotRecord> {
    const db = await getDB();
    const existing = draft.id ? await db.get('records', draft.id) : undefined;
    const rec = sanitizeRecordInput(draft, existing);
    await db.put('records', rec);
    return rec;
  },
  async deleteRecord(id: string, options: { keepPhotos?: boolean } = {}): Promise<void> {
    const db = await getDB();
    if (options.keepPhotos) {
      // 保留照片以便「撤销删除」完整恢复；无引用照片由 pruneOrphanPhotos 在下次初始化时清理
      await db.delete('records', id);
      return;
    }
    const existing = await db.get('records', id);
    const tx = db.transaction(['records', 'photos'], 'readwrite');
    await tx.objectStore('records').delete(id);
    if (existing?.photoIds?.length) {
      for (const pid of existing.photoIds) await tx.objectStore('photos').delete(pid);
    }
    await tx.done;
  },
  async pruneOrphanPhotos(): Promise<number> {
    const db = await getDB();
    const [records, photos] = await Promise.all([db.getAll('records'), db.getAll('photos')]);
    const referenced = new Set<string>();
    for (const r of records) for (const pid of r.photoIds || []) referenced.add(pid);
    const orphans = photos.filter(p => !referenced.has(p.id)).map(p => p.id);
    if (orphans.length) await this.deletePhotos(orphans);
    return orphans.length;
  },
  // 原子替换导入（records/photos/goals/sauces 在同一个 IndexedDB 事务中提交，避免半途失败丢数据）
  async replaceAllDataAtomic(input: { records: HotpotRecord[]; photos: PhotoEntry[]; goals: YearGoal[]; sauces: SauceRecipe[] }): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(['records', 'photos', 'goals', 'sauces'], 'readwrite');
    await tx.objectStore('records').clear();
    await tx.objectStore('photos').clear();
    for (const r of input.records) await tx.objectStore('records').put(r);
    for (const p of input.photos) await tx.objectStore('photos').put(p);
    for (const g of input.goals) await tx.objectStore('goals').put(g);
    for (const s of input.sauces) await tx.objectStore('sauces').put(s);
    await tx.done;
  },
  async getGoals(): Promise<Record<number, YearGoal>> {
    const db = await getDB();
    const all = await db.getAll('goals');
    const out: Record<number, YearGoal> = {};
    for (const g of all) out[g.year] = g;
    return out;
  },
  async putGoal(goal: YearGoal): Promise<YearGoal> {
    const db = await getDB();
    const targetCount = Math.max(1, Math.min(3650, Math.round(goal.targetCount || DEFAULT_TARGET_COUNT)));
    const clean: YearGoal = {
      year: goal.year,
      targetCount,
      annualBudgetCents: goal.annualBudgetCents && goal.annualBudgetCents > 0 ? clampAmountCents(goal.annualBudgetCents) : undefined,
      monthlyBudgetCents: goal.monthlyBudgetCents && goal.monthlyBudgetCents > 0 ? clampAmountCents(goal.monthlyBudgetCents) : undefined,
    };
    await db.put('goals', clean);
    return clean;
  },
  async getSauces(): Promise<SauceRecipe[]> {
    const db = await getDB();
    const all = await db.getAll('sauces');
    return all.sort((a, b) => a.createdAt - b.createdAt);
  },
  async putSauce(sauce: SauceRecipe): Promise<SauceRecipe> {
    const db = await getDB();
    await db.put('sauces', sauce);
    return sauce;
  },
  async deleteSauce(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('sauces', id);
  },
  async putPhotos(photos: PhotoEntry[]): Promise<void> {
    if (!photos.length) return;
    const db = await getDB();
    const tx = db.transaction('photos', 'readwrite');
    for (const p of photos) await tx.store.put(p);
    await tx.done;
  },
  async getPhotos(ids?: string[]): Promise<PhotoEntry[]> {
    const db = await getDB();
    if (ids && ids.length) {
      const out: PhotoEntry[] = [];
      for (const id of ids) { const p = await db.get('photos', id); if (p) out.push(p); }
      return out;
    }
    return db.getAll('photos');
  },
  async deletePhotos(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const db = await getDB();
    const tx = db.transaction('photos', 'readwrite');
    for (const id of ids) await tx.store.delete(id);
    await tx.done;
  },
  async getSettings(): Promise<AppSettings> {
    const db = await getDB();
    const row = await db.get('meta', SETTINGS_KEY);
    const yearNow = new Date().getFullYear();
    const defaults: AppSettings = { selectedYear: yearNow, theme: 'light', seasonMode: false, ai: defaultAiSettings() };
    if (!row || !row.value) return defaults;
    const saved = (row.value && typeof row.value === 'object' ? row.value : {}) as Partial<AppSettings>;
    const rawAi = (saved.ai && typeof saved.ai === 'object' ? saved.ai : {}) as Partial<AppSettings['ai']>;
    const themes: AppSettings['theme'][] = ['light', 'dark', 'system'];
    const ai = {
      ...defaults.ai,
      apiKey: typeof rawAi.apiKey === 'string' ? rawAi.apiKey : defaults.ai.apiKey,
      model: typeof rawAi.model === 'string' && rawAi.model.trim() ? rawAi.model.trim().slice(0, 80) : defaults.ai.model,
      baseUrl: typeof rawAi.baseUrl === 'string' && rawAi.baseUrl.trim() ? rawAi.baseUrl.trim().slice(0, 300) : defaults.ai.baseUrl,
      useProxy: typeof rawAi.useProxy === 'boolean' ? rawAi.useProxy : defaults.ai.useProxy,
      autoRecognize: typeof rawAi.autoRecognize === 'boolean' ? rawAi.autoRecognize : defaults.ai.autoRecognize,
    };
    return {
      selectedYear: saved.selectedYear && saved.selectedYear >= 2000 && saved.selectedYear <= 2100 ? saved.selectedYear : yearNow,
      theme: typeof saved.theme === 'string' && themes.includes(saved.theme as AppSettings['theme']) ? saved.theme as AppSettings['theme'] : defaults.theme,
      seasonMode: saved.seasonMode === true,
      dismissedInstallHint: saved.dismissedInstallHint === true,
      ai,
    };
  },
  async putSettings(settings: AppSettings): Promise<void> {
    const db = await getDB();
    await db.put('meta', { key: SETTINGS_KEY, value: settings });
  },
  // 合并导入单事务写入（不清空现有数据），避免部分成功导致记录与照片不一致
  async mergeImportBundleAtomic(input: { records: HotpotRecord[]; photos: PhotoEntry[]; goals: YearGoal[]; sauces: SauceRecipe[] }): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(['records', 'photos', 'goals', 'sauces'], 'readwrite');
    for (const r of input.records) await tx.objectStore('records').put(r);
    for (const p of input.photos) await tx.objectStore('photos').put(p);
    for (const g of input.goals) await tx.objectStore('goals').put(g);
    for (const s of input.sauces) await tx.objectStore('sauces').put(s);
    await tx.done;
  },
  async putRecordsBulk(records: HotpotRecord[]): Promise<void> {
    if (!records.length) return;
    const db = await getDB();
    const tx = db.transaction('records', 'readwrite');
    for (const r of records) await tx.store.put(r);
    await tx.done;
  },
  async deleteByFilter(pred: (r: HotpotRecord) => boolean): Promise<number> {
    const all = await this.getAllRecords();
    const toDel = all.filter(pred);
    if (!toDel.length) return 0;
    const photoIds = new Set<string>();
    const db = await getDB();
    const tx = db.transaction(['records', 'photos'], 'readwrite');
    for (const r of toDel) {
      await tx.objectStore('records').delete(r.id);
      (r.photoIds || []).forEach(id => photoIds.add(id));
    }
    for (const pid of photoIds) await tx.objectStore('photos').delete(pid);
    await tx.done;
    return toDel.length;
  },
  async clearRecordsData(): Promise<void> {
    const db = await getDB();
    await Promise.all([db.clear('records'), db.clear('photos')]);
  },
};

export function defaultDraftForToday(): HotpotDraft {
  return { date: todayString(), scene: 'dine_in', shopName: '', broths: [], spicyLevel: 2, ingredients: [], amountCents: 0, peopleCount: 2, rating: 5 };
}
