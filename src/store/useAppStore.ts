import { create } from 'zustand';
import { repository } from '../data/repository';
import { generateSampleRecords } from '../data/sampleData';
import { buildBackupPayload, parseBackupJson, sanitizeImportedSettings, type ParsedBackup } from '../data/backup';
import { BADGES, DEFAULT_TARGET_COUNT } from '../domain/constants';
import { todayString } from '../domain/date';
import { computeYearStats } from '../domain/stats';
import { defaultAiSettings } from '../services/qwen';
import type { AiSettings, AppSettings, HotpotDraft, HotpotRecord, PhotoEntry, SauceRecipe, TabId, YearGoal } from '../domain/types';

export interface ToastMessage { id: number; text: string; tone?: 'success' | 'error' | 'info' } 
export interface CelebrationInfo { badgeIds: string[]; title?: string }

export interface RecordFilterState {
  query: string;
  broth: string;       // '' 表示不限
  spicy: number | null;
  scene: string;
  ingredient: string;  // 食材 key 或空
  month: string;       // 'YYYY-MM' 或空
  date: string;        // 'YYYY-MM-DD' 或空
}
export const EMPTY_FILTER: RecordFilterState = { query: '', broth: '', spicy: null, scene: '', ingredient: '', month: '', date: '' };

interface AppState {
  loaded: boolean;
  loading: boolean;
  records: HotpotRecord[];
  goals: Record<number, YearGoal>;
  sauces: SauceRecipe[];
  photos: Record<string, PhotoEntry>; // photoId -> entry
  settings: AppSettings;
  previewingSample: boolean;          // 预览示例模式：统计中纳入示例数据并显示横幅
  activeTab: TabId;
  filter: RecordFilterState;
  // 弹窗与全局协调
  recordFormOpen: boolean;
  editingRecordId: string | null;
  detailRecordId: string | null;
  formPrefill: Partial<HotpotDraft> | null;
  openAiSettingsFlag: number;         // 递增触发「我的」页弹出 AI 设置
  toast: ToastMessage | null;
  celebration: CelebrationInfo | null;
  lastDeleted: HotpotRecord | null;
  applyThemeDom: () => void;
  getGoalForYear: (year: number) => YearGoal;
  getToday: () => string;
  init: () => Promise<void>;
  setTab: (tab: TabId) => void;
  setSelectedYear: (year: number) => void;
  setSeasonMode: (on: boolean) => void;
  setTheme: (theme: AppSettings['theme']) => void;
  updateAiSettings: (patch: Partial<AiSettings>) => Promise<void>;
  saveRecord: (draft: HotpotDraft) => Promise<HotpotRecord>;
  deleteRecord: (id: string) => Promise<void>;
  undoDelete: () => Promise<void>;
  saveGoal: (goal: YearGoal) => Promise<void>;
  saveSauce: (sauce: SauceRecipe) => Promise<void>;
  deleteSauce: (id: string) => Promise<void>;
  savePhotosToCache: (entries: PhotoEntry[]) => Promise<void>;
  removeUnreferencedPhoto: (photoId: string) => Promise<void>;
  openNewRecord: (prefill?: Partial<HotpotDraft>) => void;
  openEditRecord: (id: string) => void;
  closeRecordForm: () => void;
  openDetail: (id: string) => void;
  closeDetail: () => void;
  setFilter: (patch: Partial<RecordFilterState>) => void;
  resetFilter: () => void;
  jumpToRecords: (patch: Partial<RecordFilterState>) => void;
  requestOpenAiSettings: () => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  clearToast: () => void;
  closeCelebration: () => void;
  enableSamplePreview: () => Promise<void>;
  disableSamplePreview: () => void;
  clearSampleData: () => Promise<number>;
  clearAllRecords: () => Promise<void>;
  exportBackupObject: () => Promise<string>;
  importBackup: (jsonText: string, mode: 'merge' | 'replace') => Promise<number>;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useAppStore = create<AppState>((set, get) => ({
  loaded: false,
  loading: true,
  records: [],
  goals: {},
  sauces: [],
  photos: {},
  settings: { selectedYear: new Date().getFullYear(), theme: 'light', seasonMode: false, ai: defaultAiSettings() },
  previewingSample: false,
  activeTab: 'dashboard',
  filter: { ...EMPTY_FILTER },
  recordFormOpen: false,
  editingRecordId: null,
  detailRecordId: null,
  formPrefill: null,
  openAiSettingsFlag: 0,
  toast: null,
  celebration: null,
  lastDeleted: null,

  init: async () => {
    if (get().loaded || get().loading && (get().records.length || get().previewingSample)) return;
    try {
      const [records, goals, sauces, , settings] = await Promise.all([
        repository.getAllRecords(), repository.getGoals(), repository.getSauces(), repository.getPhotos(), repository.getSettings(),
      ]);
      // 清理无记录引用的孤儿照片（如页面刷新前刚删除且未撤销的记录照片）
      await repository.pruneOrphanPhotos().catch(() => {});
      const photos = await repository.getPhotos();
      const photoMap: Record<string, PhotoEntry> = {};
      for (const p of photos) photoMap[p.id] = p;
      set({ loaded: true, loading: false, records, goals, sauces, photos: photoMap, settings });
      get().applyThemeDom();
    } catch (err: any) {
      set({ loaded: true, loading: false });
      get().showToast(`本地数据读取失败：${err?.message || '未知错误'}`, 'error');
    }
  },

  applyThemeDom: () => {
    const t = get().settings.theme;
    const root = document.documentElement;
    const resolved = t === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
    root.dataset.theme = resolved;
    try { localStorage.setItem('hotpot-theme', t); } catch { /* 隐私模式忽略 */ }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#14110E' : '#F7F3EC');
    root.style.background = resolved === 'dark' ? '#14110E' : '#F7F3EC';
  },

  setTab: (tab) => set({ activeTab: tab }),
  setSelectedYear: async (year) => {
    const next = { ...get().settings, selectedYear: year };
    set({ settings: next });
    await repository.putSettings(next);
  },
  setSeasonMode: async (on) => {
    const next = { ...get().settings, seasonMode: on };
    set({ settings: next });
    await repository.putSettings(next);
  },
  setTheme: async (theme) => {
    const next = { ...get().settings, theme };
    set({ settings: next });
    get().applyThemeDom();
    await repository.putSettings(next);
  },
  updateAiSettings: async (patch) => {
    const next = { ...get().settings, ai: { ...get().settings.ai, ...patch } };
    set({ settings: next });
    await repository.putSettings(next);
  },

  saveRecord: async (draft) => {
    const statYear = Number(draft.date.slice(0, 4));
    const prevBadges = new Set(computeYearStats(get().records.filter(r => !r.isSample), statYear, get().goals[statYear]).unlockedBadgeIds);
    const prevRecord = draft.id ? get().records.find(r => r.id === draft.id) : undefined;
    const saved = await repository.putRecord(draft);
    const rest = get().records.filter(r => r.id !== saved.id);
    const nextRecords = [...rest, saved];
    // 清理编辑时被移除且不再被任何记录引用的旧照片
    const removedPhotoIds = (prevRecord?.photoIds || []).filter(pid => !(saved.photoIds || []).includes(pid));
    let nextPhotoMap = get().photos;
    if (removedPhotoIds.length) {
      const stillReferenced = new Set<string>();
      for (const r of nextRecords) for (const pid of r.photoIds || []) stillReferenced.add(pid);
      const deletable = removedPhotoIds.filter(pid => !stillReferenced.has(pid));
      if (deletable.length) {
        await repository.deletePhotos(deletable).catch(() => {});
        nextPhotoMap = { ...get().photos };
        for (const pid of deletable) delete nextPhotoMap[pid];
      }
    }
    // 保存后立即退出示例预览，让用户看到自己刚记的真实记录效果
    const exitPreview = get().previewingSample;
    set({ records: nextRecords, photos: nextPhotoMap, previewingSample: exitPreview ? false : get().previewingSample, recordFormOpen: false, editingRecordId: null, formPrefill: null });

    // 徽章判定：正式模式统计非示例记录中当年新增的徽章
    const realRecords = nextRecords.filter(r => !r.isSample);
    const afterBadges = computeYearStats(realRecords, statYear, get().goals[statYear]).unlockedBadgeIds;
    const newBadges = afterBadges.filter(id => !prevBadges.has(id) || (prevBadges.size === 0 && id === 'first_of_year' && afterBadges.length === 1));
    const validNewBadges = newBadges.filter(id => BADGES.some(b => b.id === id));
    if (validNewBadges.length > 0) {
      set({ celebration: { badgeIds: validNewBadges, title: '解锁新成就' } });
    } else {
      get().showToast(draft.id ? '已保存修改，继续热气腾腾！' : '记下一锅！已存入年度手账', 'success');
    }
    return saved;
  },

  deleteRecord: async (id) => {
    const target = get().records.find(r => r.id === id) || null;
    // 保留照片数据以便撤销删除时完整恢复；无引用照片会在下次启动时自动清理
    await repository.deleteRecord(id, { keepPhotos: true });
    set({ records: get().records.filter(r => r.id !== id), detailRecordId: null, editingRecordId: null, recordFormOpen: false, lastDeleted: target });
    get().showToast('已删除这条记录（可在 3 秒内撤销）', 'info');
  },

  undoDelete: async () => {
    const rec = get().lastDeleted;
    if (!rec) return;
    await repository.putRecordsBulk([rec]);
    set({ records: [...get().records, rec], lastDeleted: null });
    get().showToast('已恢复刚才删除的记录', 'success');
  },

  saveGoal: async (goal) => {
    const saved = await repository.putGoal(goal);
    set({ goals: { ...get().goals, [saved.year]: saved } });
    get().showToast('年度目标已更新', 'success');
  },

  saveSauce: async (sauce) => {
    await repository.putSauce(sauce);
    const list = get().sauces.filter(s => s.id !== sauce.id);
    set({ sauces: [...list, sauce].sort((a, b) => a.createdAt - b.createdAt) });
  },
  deleteSauce: async (id) => {
    await repository.deleteSauce(id);
    set({ sauces: get().sauces.filter(s => s.id !== id) });
  },
  savePhotosToCache: async (entries) => {
    await repository.putPhotos(entries);
    const map = { ...get().photos };
    for (const e of entries) map[e.id] = e;
    set({ photos: map });
  },
  removeUnreferencedPhoto: async (photoId) => {
    const usedElsewhere = get().records.some(r => (r.photoIds || []).includes(photoId));
    if (usedElsewhere) return;
    await repository.deletePhotos([photoId]);
    const map = { ...get().photos };
    delete map[photoId];
    set({ photos: map });
  },

  openNewRecord: (prefill) => set({ recordFormOpen: true, editingRecordId: null, detailRecordId: null, formPrefill: prefill || null }),
  openEditRecord: (id) => set({ recordFormOpen: true, editingRecordId: id, detailRecordId: null, formPrefill: null }),
  closeRecordForm: () => set({ recordFormOpen: false, editingRecordId: null, formPrefill: null }),
  openDetail: (id) => set({ detailRecordId: id }),
  closeDetail: () => set({ detailRecordId: null }),
  setFilter: (patch) => set({ filter: { ...get().filter, ...patch } }),
  resetFilter: () => set({ filter: { ...EMPTY_FILTER } }),
  jumpToRecords: (patch) => set({ activeTab: 'records', filter: { ...EMPTY_FILTER, ...patch } }),
  requestOpenAiSettings: () => set({ activeTab: 'profile', openAiSettingsFlag: get().openAiSettingsFlag + 1 }),

  showToast: (text, tone = 'info') => {
    if (toastTimer) clearTimeout(toastTimer);
    const t = { id: Date.now(), text, tone };
    set({ toast: t });
    toastTimer = setTimeout(() => { if (get().toast?.id === t.id) set({ toast: null, lastDeleted: null }); }, 3200);
  },
  clearToast: () => set({ toast: null }),
  closeCelebration: () => {
    set({ celebration: null });
  },

  enableSamplePreview: async () => {
    const year = get().settings.selectedYear;
    const list = generateSampleRecords(year);
    await repository.putRecordsBulk(list);
    const existingIds = new Set(get().records.map(r => r.id));
    const merged = [...get().records.filter(r => !r.isSample), ...list];
    void existingIds;
    set({ records: merged, previewingSample: true });
    get().showToast(`已载入 ${year} 年示例账本预览`, 'info');
  },
  disableSamplePreview: () => set({ previewingSample: false }),
  clearSampleData: async () => {
    const count = await repository.deleteByFilter(r => Boolean(r.isSample));
    set({ records: get().records.filter(r => !r.isSample), previewingSample: false });
    get().showToast(count ? `已清除 ${count} 条示例记录` : '已退出示例预览', 'success');
    return count;
  },
  clearAllRecords: async () => {
    await repository.clearRecordsData();
    set({ records: [], photos: {}, previewingSample: false, lastDeleted: null, detailRecordId: null, editingRecordId: null, recordFormOpen: false });
    get().showToast('已清空全部火锅记录（年度目标仍保留）', 'info');
  },

  exportBackupObject: async () => {
    const s = get();
    // 备份只携带正式记录实际引用的照片，避免把已删除/取消表单暂存的孤儿照片带入备份
    const referenced = new Set<string>();
    for (const r of s.records) { if (!r.isSample) for (const pid of r.photoIds || []) referenced.add(pid); }
    const payload = buildBackupPayload({
      records: s.records, goals: Object.values(s.goals), sauces: s.sauces, settings: s.settings,
      photos: Object.values(s.photos).filter(p => referenced.has(p.id)),
    });
    return JSON.stringify(payload, null, 2);
  },
  importBackup: async (jsonText, mode) => {
    const parsed: ParsedBackup = parseBackupJson(jsonText);
    let importedCount = 0;
    if (mode === 'replace') {
      // 单事务原子替换 records / photos / goals / sauces，失败自动整体回滚，不会出现清空后导入失败的数据丢失
      await repository.replaceAllDataAtomic({ records: parsed.records, photos: parsed.photos, goals: parsed.goals, sauces: parsed.sauces });
      // 仅接受白名单界面设置；AI 配置（apiKey/baseUrl/useProxy）始终保留本机当前值，不信任备份内容
      const current = get().settings;
      const mergedSettings = {
        ...current,
        ...sanitizeImportedSettings(parsed.settings),
        ai: current.ai,
      };
      await repository.putSettings(mergedSettings);
      set({ settings: mergedSettings, previewingSample: false, lastDeleted: null, detailRecordId: null, editingRecordId: null, recordFormOpen: false });
      importedCount = parsed.records.length;
    } else {
      const current = get().records;
      const existingIds = new Set(current.map(r => r.id));
      // 合并导入按稳定记录 id 去重：同 id 视为已存在，不再用「日期+店名+金额+人数」内容指纹误杀合法重复记录
      const toAdd = parsed.records.filter(r => !existingIds.has(r.id));
      const existingGoalYears = new Set(Object.keys(get().goals).map(Number));
      const goalsToAdd = parsed.goals.filter(g => !existingGoalYears.has(g.year));
      const existingSauceNames = new Set(get().sauces.map(s => s.name));
      const saucesToAdd = parsed.sauces.filter(s => !existingSauceNames.has(s.name));
      const neededPhotoIds = new Set<string>();
      for (const r of toAdd) for (const pid of r.photoIds || []) neededPhotoIds.add(pid);
      const photosToAdd = parsed.photos.filter(p => neededPhotoIds.has(p.id));
      await repository.mergeImportBundleAtomic({ records: toAdd, photos: photosToAdd, goals: goalsToAdd, sauces: saucesToAdd });
      importedCount = toAdd.length;
    }
    const [records, goals, sauces, photos] = await Promise.all([
      repository.getAllRecords(), repository.getGoals(), repository.getSauces(), repository.getPhotos(),
    ]);
    const photoMap: Record<string, PhotoEntry> = {};
    for (const p of photos) photoMap[p.id] = p;
    set({ records, goals, sauces, photos: photoMap });
    get().showToast(mode === 'replace' ? `已恢复 ${importedCount} 条备份记录` : `合并导入完成：新增 ${importedCount} 条记录（同 ID 已跳过）`, 'success');
    return importedCount;
  },

  // 辅助选择器可在组件内配合 computeYearStats 使用
  getGoalForYear: (year: number) => get().goals[year] || { year, targetCount: DEFAULT_TARGET_COUNT },
  getToday: () => todayString(),
}));

