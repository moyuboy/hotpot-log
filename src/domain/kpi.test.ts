import { describe, it, expect } from 'vitest';
import { buildYearKpi } from './kpi';
import type { HotpotRecord } from './types';

function rec(id: string, date: string, extra: Partial<HotpotRecord> = {}): HotpotRecord {
  return { id, schemaVersion: 1, date, scene: 'dine_in', shopName: '店', broths: ['beef_oil'], spicyLevel: 2, ingredients: [], amountCents: 10000, peopleCount: 2, rating: 5, createdAt: 1, updatedAt: 1, ...extra };
}

describe('kpi.ts 52 顿年度 KPI 规则', () => {
  it('默认目标 52 顿：生成 52 个打卡格，完成 3 顿点亮 3 格', () => {
    const k = buildYearKpi({ records: [rec('a', '2027-01-02'), rec('b', '2027-01-09'), rec('c', '2027-02-01')], year: 2027, targetCount: 52, today: '2027-01-10' });
    expect(k.targetCount).toBe(52);
    expect(k.doneCount).toBe(3);
    expect(k.slots).toHaveLength(52);
    expect(k.slots.filter(s => s.done)).toHaveLength(3);
    expect(k.slots[0].done).toBe(true);
    expect(k.slots[3].done).toBe(false);
    expect(k.remainingCount).toBe(49);
    expect(k.completionPercent).toBe(6);
  });

  it('跨年记录不会计入所选年份 KPI；示例数据随 includeSample 控制', () => {
    const k = buildYearKpi({ records: [rec('old', '2026-12-31'), rec('new', '2027-01-01'), rec('s', '2027-01-02', { isSample: true })], year: 2027, targetCount: 52, today: '2027-01-01', includeSample: false });
    expect(k.doneCount).toBe(1);
    const kAll = buildYearKpi({ records: [rec('old', '2026-12-31'), rec('new', '2027-01-01'), rec('s', '2027-01-02', { isSample: true })], year: 2027, targetCount: 52, today: '2027-01-01', includeSample: true });
    expect(kAll.doneCount).toBe(2);
  });

  it('节奏状态：时间过半但完成偏少为落后，超出预期为领先，达到目标为已达成', () => {
    // 2027-07-02 是第 183 天，52 * 183/365 = 26.07 -> 应完成 26 顿
    const behind = buildYearKpi({ records: Array.from({ length: 10 }, (_, i) => rec('b' + i, '2027-01-' + String(i + 1).padStart(2, '0'))), year: 2027, targetCount: 52, today: '2027-07-02' });
    expect(behind.paceStatus).toBe('behind');
    expect(behind.expectedCount).toBe(26);

    const onTrack = buildYearKpi({ records: Array.from({ length: 26 }, (_, i) => rec('t' + i, '2027-01-01')), year: 2027, targetCount: 52, today: '2027-07-02' });
    expect(onTrack.paceStatus).toBe('on_track');

    const ahead = buildYearKpi({ records: Array.from({ length: 31 }, (_, i) => rec('a' + i, '2027-01-01')), year: 2027, targetCount: 52, today: '2027-07-02' });
    expect(ahead.paceStatus).toBe('ahead');
    expect(ahead.diffFromExpected).toBe(5);

    const reached = buildYearKpi({ records: Array.from({ length: 53 }, (_, i) => rec('r' + i, '2027-01-01')), year: 2027, targetCount: 52, today: '2027-07-02' });
    expect(reached.paceStatus).toBe('reached');
    expect(reached.overCount).toBe(1);
    expect(reached.slots.every(s => s.done)).toBe(true);
  });

  it('本周 KPI：本周（周一到周日）未吃显示还差 1 顿，吃 1 顿即达标', () => {
    // 2027-01-01 周五，本周为 2026-12-28 至 2027-01-03
    const none = buildYearKpi({ records: [rec('a', '2027-01-01')], year: 2027, targetCount: 52, today: '2027-01-01' });
    expect(none.weekly?.active).toBe(true);
    expect(none.weekly?.done).toBe(true);
    const nextWeek = buildYearKpi({ records: [], year: 2027, targetCount: 52, today: '2027-01-10' });
    expect(nextWeek.weekly?.done).toBe(false);
    expect(nextWeek.weekly?.label).toContain('还差 1 顿');
    // 往年和未来年份不显示本周 KPI
    expect(buildYearKpi({ records: [], year: 2026, targetCount: 52, today: '2027-01-10' }).weekly).toBeNull();
    expect(buildYearKpi({ records: [], year: 2028, targetCount: 52, today: '2027-01-10' }).weekly).toBeNull();
  });

  it('本周 KPI 跨年边界：2026-12-31 的火锅计入 2027-01-01 所在自然周', () => {
    const k = buildYearKpi({ records: [rec('a', '2026-12-31'), rec('b', '2027-01-01')], year: 2027, targetCount: 52, today: '2027-01-01' });
    expect(k.weekly?.active).toBe(true);
    expect(k.weekly?.count).toBe(2); // 12-31 与 01-01 同属一个自然周
    expect(k.weekly?.done).toBe(true);
    const k2 = buildYearKpi({ records: [rec('a', '2026-12-28')], year: 2027, targetCount: 52, today: '2027-01-01' });
    expect(k2.doneCount).toBe(0); // 上年记录不计入 2027 顿数 KPI
    expect(k2.weekly?.count).toBe(1); // 但属于本周，本周 KPI 达标
    expect(k2.weekly?.done).toBe(true);
  });

  it('往年未达成 / 已达成与未来年份呈现正确状态，火锅季模式走独立口径', () => {
    const past = buildYearKpi({ records: [rec('a', '2026-05-01')], year: 2026, targetCount: 52, today: '2027-01-10' });
    expect(past.paceStatus).toBe('past_unreached');
    expect(past.yearProgressPercent).toBe(100);
    const future = buildYearKpi({ records: [], year: 2028, targetCount: 52, today: '2027-01-10' });
    expect(future.paceStatus).toBe('future');
    const season = buildYearKpi({ records: [rec('a', '2026-11-01'), rec('b', '2027-01-01'), rec('c', '2027-06-01')], year: 2026, targetCount: 52, today: '2027-06-01', seasonMode: true });
    // 火锅季：2026-10-01 至 2027-03-31，只计 11 月和 1 月两条
    expect(season.doneCount).toBe(2);
  });

  it('目标非 52 或极大时：格数随目标生成并截断到 104 格，同时可被超额点亮', () => {
    const t60 = buildYearKpi({ records: Array.from({ length: 5 }, (_, i) => rec('a' + i, '2027-01-01')), year: 2027, targetCount: 60, today: '2027-01-01' });
    expect(t60.targetCount).toBe(60);
    expect(t60.slots).toHaveLength(60);
    const big = buildYearKpi({ records: [], year: 2027, targetCount: 365, today: '2027-01-01' });
    expect(big.slots).toHaveLength(104);
    expect(big.slotsTruncated).toBe(true);
  });
});
