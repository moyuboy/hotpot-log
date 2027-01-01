import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from './useAppStore';
import { resetDBConnectionForTests, DB_NAME } from '../data/db';
import { repository } from '../data/repository';

describe('useAppStore 状态闭环（真实 IndexedDB）', () => {
  beforeEach(async () => {
    await resetDBConnectionForTests();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve(); req.onerror = () => reject(req.error);
    });
    // 重置 zustand store 到干净状态
    useAppStore.setState({ loaded: false, loading: false, records: [], goals: {}, sauces: [], photos: {}, previewingSample: false, filter: { query: '', broth: '', spicy: null, scene: '', ingredient: '', month: '', date: '' } });
  });

  it('保存记录自动写入数据库并更新内存快照，新增首顿触发年度第一锅徽章', async () => {
    await useAppStore.getState().saveRecord({ date: '2027-02-20', scene: 'dine_in', shopName: '巴奴', broths: ['beef_oil'], spicyLevel: 3, ingredients: ['tripe'], amountCents: 19800, peopleCount: 2, rating: 5 });
    const s = useAppStore.getState();
    expect(s.records.length).toBe(1);
    expect(s.celebration?.badgeIds).toContain('first_of_year');
    s.closeCelebration();
    expect(useAppStore.getState().celebration).toBeNull();
    // 重新从 store 维度模拟重载
    const { repository } = await import('../data/repository');
    expect((await repository.getAllRecords()).length).toBe(1);
  });

  it('删除可撤销恢复，示例预览开关切换不改变正式记录条数', async () => {
    await useAppStore.getState().saveRecord({ date: '2027-03-20', scene: 'dine_in', shopName: '海底捞', broths: ['tomato'], spicyLevel: 1, ingredients: ['fat_beef'], amountCents: 20000, peopleCount: 2, rating: 5 });
    const id = useAppStore.getState().records[0].id;
    useAppStore.setState({ celebration: null });
    await useAppStore.getState().enableSamplePreview();
    expect(useAppStore.getState().previewingSample).toBe(true);
    expect(useAppStore.getState().records.some(r => r.isSample)).toBe(true);
    await useAppStore.getState().clearSampleData();
    expect(useAppStore.getState().records.filter(r => r.isSample).length).toBe(0);
    expect(useAppStore.getState().records.length).toBe(1);

    await useAppStore.getState().deleteRecord(id);
    expect(useAppStore.getState().records.length).toBe(0);
    await useAppStore.getState().undoDelete();
    expect(useAppStore.getState().records.length).toBe(1);
    expect(useAppStore.getState().records[0].shopName).toBe('海底捞');
  });

  it('JSON 备份导出与导入闭环（merge 模式不重复添加相同记录）', async () => {
    await useAppStore.getState().saveRecord({ date: '2027-04-01', scene: 'home', shopName: '家里厨房', broths: ['bone'], spicyLevel: 0, ingredients: ['tofu'], amountCents: 8000, peopleCount: 2, rating: 5 });
    const json = await useAppStore.getState().exportBackupObject();
    await useAppStore.getState().importBackup(json, 'merge');
    expect(useAppStore.getState().records.length).toBe(1);
    await useAppStore.getState().importBackup(json, 'replace');
    expect(useAppStore.getState().records.length).toBe(1);
  });

  it('删除带照片记录后撤销可完整恢复照片；编辑移除照片会清理旧图', async () => {
    await useAppStore.getState().savePhotosToCache([{ id: 'p-undo', dataUrl: 'data:image/jpeg;base64,AAAA', width: 2, height: 2, byteSize: 3, createdAt: 1 }]);
    await useAppStore.getState().saveRecord({ date: '2027-06-01', scene: 'dine_in', shopName: '带图火锅', broths: ['tomato'], spicyLevel: 1, ingredients: ['fat_beef'], amountCents: 20000, peopleCount: 2, rating: 5, photoIds: ['p-undo'] });
    useAppStore.setState({ celebration: null });
    const rec = useAppStore.getState().records[0];
    await useAppStore.getState().deleteRecord(rec.id);
    expect((await repository.getPhotos()).some(p => p.id === 'p-undo')).toBe(true);
    expect(useAppStore.getState().photos['p-undo']).toBeTruthy();
    await useAppStore.getState().undoDelete();
    expect(useAppStore.getState().records.length).toBe(1);
    expect(useAppStore.getState().records[0].photoIds).toContain('p-undo');
    // 编辑后移除照片，无引用旧图被清理
    await useAppStore.getState().saveRecord({ ...useAppStore.getState().records[0], photoIds: [] });
    expect((await repository.getPhotos()).some(p => p.id === 'p-undo')).toBe(false);
    expect(useAppStore.getState().photos['p-undo']).toBeUndefined();
  });

  it('导入恶意备份不会覆盖本机 AI 配置，只接受白名单界面设置', async () => {
    const beforeAi = useAppStore.getState().settings.ai;
    const evil = {
      app: 'hotpot-log', schemaVersion: 1, records: [], goals: [], sauces: [], photos: [],
      settings: { theme: 'dark', selectedYear: 2026, seasonMode: false, evilField: 1, ai: { apiKey: 'sk-evil', useProxy: false, baseUrl: 'https://evil.example.com/v1', model: 'evil' } },
    };
    await useAppStore.getState().importBackup(JSON.stringify(evil), 'replace');
    const s = useAppStore.getState().settings;
    expect(s.ai).toEqual(beforeAi);
    expect(s.theme).toBe('dark');
    expect(s.selectedYear).toBe(2026);
    expect((s as any).evilField).toBeUndefined();
  });

  it('合并导入按 id 去重：同内容不同 id 的合法记录不会被误杀，并返回实际新增数', async () => {
    await useAppStore.getState().saveRecord({ date: '2027-08-08', scene: 'dine_in', shopName: '海底捞', broths: ['tomato'], spicyLevel: 1, ingredients: ['fat_beef'], amountCents: 30000, peopleCount: 2, rating: 5 });
    useAppStore.setState({ celebration: null });
    const existing = useAppStore.getState().records[0];
    const base = { app: 'hotpot-log', schemaVersion: 1, goals: [], sauces: [], photos: [] };
    const dupDifferentId = { ...existing, id: 'another-id-same-content' };
    const added = await useAppStore.getState().importBackup(JSON.stringify({ ...base, records: [existing, dupDifferentId] }), 'merge');
    expect(added).toBe(1);
    expect(useAppStore.getState().records.length).toBe(2);
    // 再次合并同一备份不会重复添加
    const addedAgain = await useAppStore.getState().importBackup(JSON.stringify({ ...base, records: [existing, dupDifferentId] }), 'merge');
    expect(addedAgain).toBe(0);
    expect(useAppStore.getState().records.length).toBe(2);
  });

  it('覆盖导入退出示例预览并清理 lastDeleted；导出备份不包含孤儿照片', async () => {
    await useAppStore.getState().savePhotosToCache([
      { id: 'orphan-photo', dataUrl: 'data:image/jpeg;base64,AAAA', width: 1, height: 1, byteSize: 3, createdAt: 1 },
      { id: 'used-photo', dataUrl: 'data:image/jpeg;base64,BBBB', width: 1, height: 1, byteSize: 3, createdAt: 1 },
    ]);
    await useAppStore.getState().saveRecord({ date: '2027-09-09', scene: 'dine_in', shopName: '图鉴火锅', broths: ['beef_oil'], spicyLevel: 2, ingredients: ['tripe'], amountCents: 26000, peopleCount: 2, rating: 5, photoIds: ['used-photo'] });
    useAppStore.setState({ celebration: null });
    const json = await useAppStore.getState().exportBackupObject();
    const parsed = JSON.parse(json);
    expect(parsed.photos.map((p: any) => p.id)).toEqual(['used-photo']);
    await useAppStore.getState().enableSamplePreview();
    expect(useAppStore.getState().previewingSample).toBe(true);
    await useAppStore.getState().importBackup(json, 'replace');
    expect(useAppStore.getState().previewingSample).toBe(false);
    expect(useAppStore.getState().lastDeleted).toBeNull();
  });
});
