import { describe, it, expect } from 'vitest';
import { parseLocalDate, toLocalDateString, isValidDateString, isoWeekKey, weekStartMonday, buildYearHeatmapCells, todayString } from './date';
import { yuanToCents, centsToYuanString, perCapitaCents, formatYuan } from './money';

describe('date.ts 本地日期与时区安全', () => {
  it('parseLocalDate 按本地年月日解析，绝不发生 UTC 差一天', () => {
    const d = parseLocalDate('2027-01-01');
    expect(d.getFullYear()).toBe(2027);
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(1);
    expect(toLocalDateString(d)).toBe('2027-01-01');
  });
  it('isValidDateString 拒绝闰年不存在的 2/29、非法月日、非补零格式', () => {
    expect(isValidDateString('2027-02-29')).toBe(false);
    expect(isValidDateString('2028-02-29')).toBe(true);
    expect(isValidDateString('2027-13-01')).toBe(false);
    expect(isValidDateString('2027-1-1')).toBe(false);
    expect(isValidDateString('')).toBe(false);
    expect(isValidDateString(undefined)).toBe(false);
  });
  it('toLocalDateString 与 todayString 输出两位补零字符串', () => {
    expect(toLocalDateString(new Date(2027, 2, 9, 23, 59, 59))).toBe('2027-03-09');
    expect(todayString(new Date(2027, 0, 1, 0, 5))).toBe('2027-01-01');
  });
  it('ISO 8601 周键跨边界准确（2027-01-01 属于 2026-W53）', () => {
    // 2026-12-31 是周四，因此 2026-12-28(周一) 至 2027-01-03(周日) 属于 2026 年第 53 周
    expect(isoWeekKey('2026-12-28')).toBe('2026-W53');
    expect(isoWeekKey('2027-01-01')).toBe('2026-W53');
    expect(isoWeekKey('2027-01-03')).toBe('2026-W53');
    expect(isoWeekKey('2027-01-04')).toBe('2027-W01');
  });
  it('weekStartMonday 周一归位', () => {
    expect(weekStartMonday('2027-01-03')).toBe('2026-12-28');
    expect(weekStartMonday('2027-01-04')).toBe('2027-01-04');
  });
  it('buildYearHeatmapCells 覆盖完整自然年 365/366 天且 12 个月标签递增', () => {
    const y27 = buildYearHeatmapCells(2027, { '2027-01-01': 1 });
    expect(y27.cells.filter(c => c.date).length).toBe(365);
    expect(y27.monthLabels.length).toBe(12);
    expect(y27.monthLabels[0].month).toBe(1);
    expect(y27.monthLabels[11].month).toBe(12);
    expect(y27.cells.find(c => c.date === '2027-01-01')?.count).toBe(1);
    const y28 = buildYearHeatmapCells(2028, {});
    expect(y28.cells.filter(c => c.date).length).toBe(366);
    expect(y28.cells.some(c => c.date === '2028-02-29')).toBe(true);
  });
});

describe('money.ts 整数分精度安全', () => {
  it('yuanToCents 字符串精确转换不产生浮点误差', () => {
    expect(yuanToCents('0.1')).toBe(10);
    expect(yuanToCents('19.99')).toBe(1999);
    expect(yuanToCents('268.5')).toBe(26850);
    expect(yuanToCents('¥1,268.50')).toBe(126850);
    expect(yuanToCents('abc')).toBe(0);
    expect(yuanToCents('')).toBe(0);
  });
  it('formatYuan 与 centsToYuanString 格式化', () => {
    expect(formatYuan(36800)).toContain('368');
    expect(centsToYuanString(1999)).toBe('19.99');
    expect(centsToYuanString(10000, false)).toBe('100');
  });
  it('perCapitaCents 四舍五入且人数为0/负数时不崩溃', () => {
    expect(perCapitaCents(10001, 3)).toBe(3334);
    expect(perCapitaCents(20000, 0)).toBe(20000);
    expect(perCapitaCents(20000, -5)).toBe(20000);
  });
});

