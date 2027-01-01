// 所有本地日期运算统一使用 YYYY-MM-DD 字符串，严禁直接 new Date('YYYY-MM-DD')（UTC 解析）
export function isValidDateString(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function parseLocalDate(s: string): Date {
  if (!isValidDateString(s)) throw new Error(`非法日期字符串: ${s}`);
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function toLocalDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayString(now: Date = new Date()): string { return toLocalDateString(now); }

export function addDays(s: string, days: number): string {
  const d = parseLocalDate(s);
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
}

export function formatChineseDate(s: string): string {
  const [, m, d] = s.split('-').map(Number);
  return `${m}月${d}日`;
}

export function formatFullChineseDate(s: string): string {
  const [y, m, d] = s.split('-').map(Number);
  return `${y} 年 ${m} 月 ${d} 日`;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
export function weekdayLabel(s: string): string { return WEEKDAYS[parseLocalDate(s).getDay()]; }

// 返回相对 year-01-01 的周一为第 1 列网格索引（0 表示第一列）
export interface HeatmapDayCell {
  date: string; // YYYY-MM-DD，若不在该自然年内则为空串
  count: number;
  weekIndex: number;
  weekday: number; // 0=周一 ... 6=周日
}
export function buildYearHeatmapCells(year: number, countByDate: Record<string, number>): {
  cells: HeatmapDayCell[]; weeks: number; monthLabels: { month: number; weekIndex: number }[];
} {
  const jan1 = new Date(year, 0, 1);
  const jan1MondayOffset = (jan1.getDay() + 6) % 7; // 周一=0
  const dec31 = new Date(year, 11, 31);
  const dec31MondayOffset = (dec31.getDay() + 6) % 7;
  const totalDays = Math.round((dec31.getTime() - jan1.getTime()) / 86400000) + 1;
  const weeks = Math.ceil((jan1MondayOffset + totalDays) / 7);
  const cells: HeatmapDayCell[] = [];
  const monthLabels: { month: number; weekIndex: number }[] = [];
  const seenMonths = new Set<number>();
  for (let w = 0; w < weeks; w++) {
    for (let wd = 0; wd < 7; wd++) {
      const dayOffset = w * 7 + wd - jan1MondayOffset;
      if (dayOffset < 0 || dayOffset >= totalDays) {
        cells.push({ date: '', count: 0, weekIndex: w, weekday: wd });
        continue;
      }
      const d = new Date(year, 0, 1 + dayOffset);
      const m = d.getMonth() + 1;
      const key = toLocalDateString(d);
      // 以该月 1 号所在的周列作为月份标签位置，确保 1 月 1 日非周一时也包含 1 月标签
      if (d.getDate() === 1 && !seenMonths.has(m)) {
        monthLabels.push({ month: m, weekIndex: w });
        seenMonths.add(m);
      }
      cells.push({ date: key, count: countByDate[key] || 0, weekIndex: w, weekday: wd });
    }
  }
  void dec31MondayOffset;
  return { cells, weeks, monthLabels };
}

// ISO 8601 周键，例如 '2026-W53'（周一为一周起点）
export function isoWeekKey(s: string): string {
  const d = parseLocalDate(s);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function weekStartMonday(s: string): string {
  const d = parseLocalDate(s);
  const mondayOffset = (d.getDay() + 6) % 7;
  return addDays(s, -mondayOffset);
}
