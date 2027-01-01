import type { HotpotRecord } from './types';
import { filterYearRecords } from './stats';
import { isValidDateString, weekStartMonday, todayString } from './date';

export type KpiPaceStatus = 'reached' | 'ahead' | 'on_track' | 'behind' | 'future' | 'season' | 'past_unreached';

export interface KpiSlot { index: number; done: boolean }

export interface YearKpiSummary {
  targetCount: number;
  doneCount: number;
  completionRate: number;
  completionPercent: number;
  remainingCount: number;
  overCount: number;
  reached: boolean;
  isCurrentYear: boolean;
  yearProgressPercent: number;
  expectedCount: number;
  diffFromExpected: number;
  paceStatus: KpiPaceStatus;
  paceLabel: string;
  paceDetail: string;
  slots: KpiSlot[];
  slotsTruncated: boolean;
  weekly: { active: boolean; count: number; done: boolean; label: string } | null;
}

const MAX_KPI_SLOTS = 104;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function dayOfYearFromParts(year: number, month: number, day: number): number {
  let total = day;
  for (let m = 1; m < month; m++) {
    const feb = m === 2 ? (isLeapYear(year) ? 29 : 28) : ([4, 6, 9, 11].includes(m) ? 30 : 31);
    total += feb;
  }
  return total;
}

function dayOfYear(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return dayOfYearFromParts(y, m, d);
}

// 年度 52 顿 KPI（每周一锅）：完成度、时间进度节奏、52 格打卡墙、本周达标状态
export function buildYearKpi(input: {
  records: HotpotRecord[];
  year: number;
  targetCount: number;
  today?: string;
  seasonMode?: boolean;
  includeSample?: boolean;
}): YearKpiSummary {
  const year = input.year;
  const seasonMode = Boolean(input.seasonMode);
  const includeSample = input.includeSample ?? true;
  const today = input.today && isValidDateString(input.today) ? input.today : todayString();
  const currentYear = Number(today.slice(0, 4));
  const targetCount = Math.max(1, Math.min(3650, Math.round(Number(input.targetCount) || 52)));
  const scoped = (input.records || []).filter(r => r && isValidDateString(r.date));
  // KPI 完成顿数跟随统计口径（自然年 / 火锅季）
  const filtered = filterYearRecords(scoped, year, includeSample, seasonMode);
  const doneCount = filtered.length;
  const completionRate = doneCount / targetCount;
  const completionPercent = Math.round(completionRate * 100);
  const remainingCount = Math.max(0, targetCount - doneCount);
  const overCount = Math.max(0, doneCount - targetCount);
  const reached = doneCount >= targetCount;
  const isCurrentYear = year === currentYear;

  const slotCount = Math.min(targetCount, MAX_KPI_SLOTS);
  const slots: KpiSlot[] = Array.from({ length: slotCount }, (_, i) => ({ index: i + 1, done: i < doneCount }));
  const slotsTruncated = targetCount > MAX_KPI_SLOTS;

  // 本周 KPI：自然年 + 当前年份下，本周（周一至周日）至少吃 1 顿即达标
  let weekly: YearKpiSummary['weekly'] = null;
  if (!seasonMode && isCurrentYear) {
    const thisMonday = weekStartMonday(today);
    // 本周 KPI 按自然周跨年统计（如 2026-12-31 与 2027-01-01 属于同一周），不能先按年份过滤
    const weekCount = scoped.filter(r => includeSample || !r.isSample).filter(r => weekStartMonday(r.date) === thisMonday).length;
    const done = weekCount >= 1;
    weekly = {
      active: true,
      count: weekCount,
      done,
      label: done
        ? `本周 KPI 已达标 · 本周已涮 ${weekCount} 顿`
        : '本周还差 1 顿 · 每周一锅 KPI',
    };
  }

  const daysInYear = isLeapYear(year) ? 366 : 365;
  let yearProgressPercent = 0;
  let expectedCount = 0;
  let paceStatus: KpiPaceStatus = 'on_track';
  let paceLabel = '符合节奏';
  let paceDetail = '';

  if (seasonMode) {
    paceStatus = reached ? 'reached' : 'season';
    paceLabel = reached ? 'KPI 已达成' : '火锅季';
    paceDetail = `火锅季口径 · 已完成 ${doneCount}/${targetCount} 顿`;
  } else if (year > currentYear) {
    paceStatus = 'future';
    paceLabel = '待开锅';
    paceDetail = `${year} 年还没开始 · 先立个小目标`;
  } else if (year < currentYear) {
    yearProgressPercent = 100;
    expectedCount = targetCount;
    if (reached) {
      paceStatus = 'reached';
      paceLabel = 'KPI 已达成';
      paceDetail = overCount > 0 ? `${year} 年已收官 · 超额完成 ${overCount} 顿` : `${year} 年已收官 · 刚好达成目标`;
    } else {
      paceStatus = 'past_unreached';
      paceLabel = '已收官';
      paceDetail = `${year} 年已收官 · 全年完成 ${doneCount}/${targetCount} 顿`;
    }
  } else {
    const doy = dayOfYear(today);
    yearProgressPercent = Math.round((doy / daysInYear) * 100);
    expectedCount = Math.floor((targetCount * doy) / daysInYear);
    const diff = doneCount - expectedCount;
    if (reached) {
      paceStatus = 'reached';
      paceLabel = 'KPI 已达成';
      paceDetail = overCount > 0 ? `已超额 ${overCount} 顿 · 今年圆满了` : '刚好达成年度目标！';
    } else if (diff >= 1) {
      paceStatus = 'ahead';
      paceLabel = '领先节奏';
      paceDetail = `领先时间进度 ${diff} 顿 · 继续保持`;
    } else if (diff <= -1) {
      paceStatus = 'behind';
      paceLabel = '落后节奏';
      paceDetail = `按节奏此刻应有 ${expectedCount} 顿 · 还差 ${-diff} 顿追上`;
    } else {
      paceStatus = 'on_track';
      paceLabel = '符合节奏';
      paceDetail = `时间已过 ${yearProgressPercent}% · 按节奏此刻应有 ${expectedCount} 顿`;
    }
  }

  return {
    targetCount, doneCount, completionRate, completionPercent, remainingCount, overCount, reached,
    isCurrentYear, yearProgressPercent, expectedCount, diffFromExpected: doneCount - expectedCount,
    paceStatus, paceLabel, paceDetail, slots, slotsTruncated, weekly,
  };
}
