import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { repository } from './repository';
import { resetDBConnectionForTests, DB_NAME } from './db';

describe('IndexedDB 仓储持久化与配对契约', () => {
  beforeEach(async () => {
    await resetDBConnectionForTests();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  });

  it('新增 -> 查询 -> 修改（保留原 id 与 createdAt） -> 删除', async () => {
    const saved = await repository.putRecord({ date: '2027-03-01', scene: 'dine_in', shopName: '海底捞', broths: ['tomato'], spicyLevel: 1, ingredients: ['fat_beef'], amountCents: 26800, peopleCount: 3, rating: 5 });
    expect(saved.id).toBeTruthy();
    expect(saved.schemaVersion).toBe(1);
    const list1 = await repository.getAllRecords();
    expect(list1.length).toBe(1);
    expect(list1[0].shopName).toBe('海底捞');

    const updated = await repository.putRecord({ ...saved, amountCents: 30000 });
    expect(updated.id).toBe(saved.id);
    expect(updated.createdAt).toBe(saved.createdAt);
    expect(updated.amountCents).toBe(30000);
    expect((await repository.getAllRecords()).length).toBe(1);

    await repository.deleteRecord(saved.id);
    expect((await repository.getAllRecords()).length).toBe(0);
  });

  it('写入前输入清洗：非法锅底/日期被拒绝，默认店名补全，金额非负整数', async () => {
    await expect(repository.putRecord({ date: '2027-02-30', scene: 'home', shopName: '', broths: ['bone'], spicyLevel: 0, ingredients: [], amountCents: 0, peopleCount: 2, rating: 5 })).rejects.toThrow();
    await expect(repository.putRecord({ date: '2027-03-01', scene: 'dine_in', shopName: '', broths: [], spicyLevel: 0, ingredients: [], amountCents: 0, peopleCount: 2, rating: 5 })).rejects.toThrow('请至少选择一种锅底');
    const home = await repository.putRecord({ date: '2027-03-01', scene: 'home', shopName: '  ', broths: ['bone'], spicyLevel: 0, ingredients: [], amountCents: -50, peopleCount: 0, rating: 99 });
    expect(home.shopName).toBe('家里厨房');
    expect(home.amountCents).toBe(0);
    expect(home.peopleCount).toBe(1);
    expect(home.rating).toBe(5);
  });

  it('目标设置、AI 配置持久化与独立存储', async () => {
    await repository.putGoal({ year: 2027, targetCount: 66, annualBudgetCents: 2000000 });
    const goals = await repository.getGoals();
    expect(goals[2027].targetCount).toBe(66);
    const s = await repository.getSettings();
    await repository.putSettings({ ...s, selectedYear: 2026, ai: { ...s.ai, apiKey: 'sk-test', model: 'qwen-vl-max' } });
    const s2 = await repository.getSettings();
    expect(s2.selectedYear).toBe(2026);
    expect(s2.ai.apiKey).toBe('sk-test');
    expect(s2.ai.model).toBe('qwen-vl-max');
  });

  it('删除记录时同步清理其关联照片', async () => {
    await repository.putPhotos([{ id: 'p1', dataUrl: 'data:image/jpeg;base64,abc', width: 10, height: 10, byteSize: 3, createdAt: 1 }]);
    const rec = await repository.putRecord({ date: '2027-03-01', scene: 'dine_in', shopName: '店', broths: ['bone'], spicyLevel: 0, ingredients: [], amountCents: 1000, peopleCount: 1, rating: 5, photoIds: ['p1'] });
    expect((await repository.getPhotos()).length).toBe(1);
    await repository.deleteRecord(rec.id);
    expect((await repository.getPhotos()).length).toBe(0);
  });

  it('keepPhotos 删除保留照片供撤销恢复；pruneOrphanPhotos 清理无引用孤儿照片', async () => {
    await repository.putPhotos([{ id: 'p-keep', dataUrl: 'data:image/jpeg;base64,abc', width: 10, height: 10, byteSize: 3, createdAt: 1 }]);
    const rec = await repository.putRecord({ date: '2027-03-02', scene: 'dine_in', shopName: '店', broths: ['bone'], spicyLevel: 0, ingredients: [], amountCents: 1000, peopleCount: 1, rating: 5, photoIds: ['p-keep'] });
    await repository.deleteRecord(rec.id, { keepPhotos: true });
    expect((await repository.getAllRecords()).length).toBe(0);
    expect((await repository.getPhotos()).some(p => p.id === 'p-keep')).toBe(true);
    // 撤销：把记录放回，照片仍在
    await repository.putRecordsBulk([rec]);
    expect(await repository.pruneOrphanPhotos()).toBe(0);
    expect((await repository.getPhotos()).some(p => p.id === 'p-keep')).toBe(true);
    // 真正删除后孤儿照片被清理
    await repository.deleteRecord(rec.id, { keepPhotos: true });
    expect(await repository.pruneOrphanPhotos()).toBe(1);
    expect((await repository.getPhotos()).length).toBe(0);
  });

  it('replaceAllDataAtomic 在单事务内整体替换 records/photos/goals/sauces', async () => {
    await repository.putRecord({ date: '2027-01-01', scene: 'home', shopName: '旧店', broths: ['bone'], spicyLevel: 0, ingredients: [], amountCents: 1000, peopleCount: 1, rating: 5 });
    const newRec = { id: 'new-1', schemaVersion: 1 as const, date: '2027-05-01', scene: 'dine_in' as const, shopName: '新店', broths: ['tomato'], spicyLevel: 1 as const, ingredients: [], amountCents: 5000, peopleCount: 2, rating: 5, createdAt: 1, updatedAt: 1 };
    await repository.replaceAllDataAtomic({ records: [newRec], photos: [{ id: 'np', dataUrl: 'data:image/jpeg;base64,abc', width: 1, height: 1, byteSize: 1, createdAt: 1 }], goals: [{ year: 2027, targetCount: 60 }], sauces: [{ id: 's1', name: '香油碟', items: ['香油'], createdAt: 1 }] });
    const all = await repository.getAllRecords();
    expect(all.length).toBe(1);
    expect(all[0].shopName).toBe('新店');
    expect((await repository.getPhotos()).length).toBe(1);
    expect((await repository.getGoals())[2027].targetCount).toBe(60);
    expect((await repository.getSauces()).length).toBe(1);
  });
});

