import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from './useAppStore';
import { resetDBConnectionForTests, DB_NAME } from '../data/db';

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
});
