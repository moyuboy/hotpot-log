import { describe, it, expect } from 'vitest';
import { computeYearStats, filterYearRecords } from './stats';
import type { HotpotRecord } from './types';

function makeRec(overrides: Partial<HotpotRecord>): HotpotRecord {
  const id = overrides.id || Math.random().toString(36).slice(2);
  return {
    id, schemaVersion: 1, date: '2027-01-10', scene: 'dine_in', shopName: '测试店', broths: ['beef_oil'],
    spicyLevel: 2, ingredients: ['fat_beef'], amountCents: 20000, peopleCount: 2, rating: 4,
    createdAt: 1700000000000, updatedAt: 1700000000000, ...overrides,
  };
}

describe('stats.ts 年度统计确定性规则', () => {
  it('跨年边界严格隔离 2026-12-31 与 2027-01-01', () => {
    const list = [makeRec({ id: 'a', date: '2026-12-31' }), makeRec({ id: 'b', date: '2027-01-01' }), makeRec({ id: 'c', date: '2027-12-31' }), makeRec({ id: 'd', date: '2028-01-01' })];
    expect(filterYearRecords(list, 2027).map(r => r.id).sort()).toEqual(['b', 'c']);
  });
  it('示例数据默认排除在正式统计之外，includeSample=true 时才计入', () => {
    const list = [makeRec({ id: 'real' }), makeRec({ id: 's1', isSample: true })];
    expect(computeYearStats(list, 2027).totalCount).toBe(1);
    expect(computeYearStats(list, 2027, undefined, { includeSample: true }).totalCount).toBe(2);
  });
  it('0 顿记录返回 0 而非 NaN/Infinity，非法日期不会污染统计', () => {
    const s = computeYearStats([], 2027);
    expect(s.totalCount).toBe(0);
    expect(s.avgPerMealCents).toBe(0);
    expect(s.avgPerPersonCents).toBe(0);
    expect(Number.isFinite(s.completionRate)).toBe(true);
    // 不设任何目标时不再默认 52 顿：完成率 0、剩余 0
    expect(s.targetCount).toBe(0);
    expect(s.completionRate).toBe(0);
    expect(s.remainingCount).toBe(0);
  });
  it('人均实付采用先按顿四舍五入再平均的口径', () => {
    const list = [makeRec({ id: '1', amountCents: 10000, peopleCount: 3 }), makeRec({ id: '2', amountCents: 5000, peopleCount: 2 })];
    // (round(10000/3)=3333) + (2500) = 5833 / 2 = 2916.5 -> 2917
    const s = computeYearStats(list, 2027);
    expect(s.avgPerPersonCents).toBe(2917);
    expect(s.avgPerMealCents).toBe(7500);
  });
  it('monthlyCounts 始终保留完整 12 桶，空月份补 0', () => {
    const list = [makeRec({ date: '2027-05-20' }), makeRec({ date: '2027-05-21' })];
    const s = computeYearStats(list, 2027);
    expect(s.monthlyCounts).toHaveLength(12);
    expect(s.monthlyCounts[4]).toBe(2);
    expect(s.monthlyCounts[0]).toBe(0);
  });
  it('多锅底拼锅按出现顿次分别计数，同锅重复 key 只计一次', () => {
    const list = [makeRec({ broths: ['beef_oil', 'tomato', 'tomato'] }), makeRec({ broths: ['beef_oil'] })];
    const s = computeYearStats(list, 2027);
    expect(s.brothTop[0]).toMatchObject({ key: 'beef_oil', count: 2 });
    expect(s.brothTop.find(b => b.key === 'tomato')?.count).toBe(1);
  });
  it('目标完成率与超额剩余顿数计算准确', () => {
    const list = Array.from({ length: 10 }, (_, i) => makeRec({ id: String(i), date: `2027-01-${String(i + 1).padStart(2, '0')}` }));
    const s = computeYearStats(list, 2027, { targetCount: 8 });
    expect(s.completionRate).toBeCloseTo(1.25);
    expect(s.remainingCount).toBe(0);
  });
  it('预算执行率与超支金额计算准确', () => {
    const list = [makeRec({ amountCents: 30000 }), makeRec({ id: 'b', amountCents: 50000, date: '2027-02-02' })];
    const s = computeYearStats(list, 2027, { targetCount: 52, annualBudgetCents: 60000 });
    expect(s.budget.annualUsedCents).toBe(80000);
    expect(s.budget.annualOverCents).toBe(20000);
  });
  it('ISO 周连续连击跨元旦不断，断一周则重算', () => {
    // 2026-12-28(周一所在周), 2027-01-04(下周一), 2027-01-11(下下周一) -> 连续3周
    const s1 = computeYearStats([
      makeRec({ id: 'w1', date: '2026-12-30' }), // 不在 2027，过滤后少一周
      makeRec({ id: 'w2', date: '2027-01-01' }), // 属于 2026-W53
      makeRec({ id: 'w3', date: '2027-01-04' }), // 2027-W01
      makeRec({ id: 'w4', date: '2027-01-11' }), // 2027-W02
    ], 2027);
    expect(s1.maxStreakWeeks).toBe(3);
    const s2 = computeYearStats([makeRec({ date: '2027-01-04' }), makeRec({ id: 'x', date: '2027-01-18' })], 2027);
    expect(s2.maxStreakWeeks).toBe(1);
  });
  it('徽章阈值差1不达成、恰好达成即解锁', () => {
    const nine = Array.from({ length: 9 }, (_, i) => makeRec({ id: 's' + i, spicyLevel: 4 }));
    expect(computeYearStats(nine, 2027).unlockedBadgeIds).not.toContain('spicy_lover');
    const ten = [...nine, makeRec({ id: 's10', spicyLevel: 3 })];
    expect(computeYearStats(ten, 2027).unlockedBadgeIds).toContain('spicy_lover');
    expect(computeYearStats(ten, 2027).unlockedBadgeIds).toContain('ten_pots');
  });
});

