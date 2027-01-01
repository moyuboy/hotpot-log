import { BROTHS, BADGES, INGREDIENT_KEY_TO_NAME, resolveIngredientKey } from './constants';
import { buildYearHeatmapCells, isoWeekKey, weekStartMonday, isValidDateString } from './date';
import { clampAmountCents, perCapitaCents } from './money';
import type { HotpotRecord, SpicyLevel, YearGoal } from './types';

export function filterYearRecords(records: HotpotRecord[], year: number, includeSample = false, seasonMode = false): HotpotRecord[] {
  return records.filter(r => {
    if (!includeSample && r.isSample) return false;
    if (!isValidDateString(r.date)) return false;
    if (seasonMode) {
      // 火锅季：year 年 10 月 1 日 至 (year+1) 年 3 月 31 日
      const start = `${year}-10-01`;
      const end = `${year + 1}-03-31`;
      return r.date >= start && r.date <= end;
    }
    return r.date.startsWith(`${year}-`);
  });
}

export function perCapitaOfRecord(r: Pick<HotpotRecord, 'amountCents' | 'peopleCount'>): number {
  return perCapitaCents(r.amountCents, r.peopleCount);
}

export interface ShopRankItem { shopName: string; count: number; totalCents: number; avgCents: number; avgRating: number }
export interface CountItem { key: string; label: string; count: number; color?: string }

export interface YearStats {
  totalCount: number;
  totalCents: number;
  avgPerMealCents: number;
  avgPerPersonCents: number;
  maxMeal: HotpotRecord | null;
  bestRated: HotpotRecord | null;
  targetCount: number;
  completionRate: number;      // 0..N 可超过 1
  remainingCount: number;
  monthlyCounts: number[];     // 长度 12，1月..12月（seasonMode 时仍按自然月 1..12 显示当年内月份，另给 monthBuckets）
  monthlyCents: number[];
  monthBuckets: { label: string; count: number; cents: number; monthKey: string }[]; // 12桶（seasonMode 时从10月开始跨12个月）
  brothTop: CountItem[];
  ingredientTop: CountItem[];
  distinctIngredients: number;
  spicyDistribution: { level: SpicyLevel; label: string; count: number; percent: number }[];
  sceneDistribution: { scene: string; label: string; count: number }[];
  shopRanking: ShopRankItem[];
  heatmap: ReturnType<typeof buildYearHeatmapCells>;
  countByDate: Record<string, number>;
  maxStreakWeeks: number;
  currentStreakWeeks: number;
  unlockedBadgeIds: string[];
  budget: {
    annualBudgetCents?: number; annualUsedCents: number; annualRate: number; annualOverCents: number;
    currentMonthKey: string; monthlyBudgetCents?: number; currentMonthUsedCents: number; monthlyRate: number; monthlyOverCents: number;
  };
}

const SPICY_NAMES = ['不辣', '微辣', '中辣', '重辣', '特辣'];
const SCENE_NAMES: Record<string, string> = { dine_in: '堂食', home: '在家煮', takeout: '外卖', camping: '露营' };

export function computeYearStats(
  allRecords: HotpotRecord[],
  year: number,
  goal?: Partial<YearGoal>,
  options: { includeSample?: boolean; seasonMode?: boolean; today?: string } = {}
): YearStats {
  const includeSample = Boolean(options.includeSample);
  const seasonMode = Boolean(options.seasonMode);
  const records = filterYearRecords(allRecords, year, includeSample, seasonMode);
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  const totalCount = sorted.length;
  const totalCents = sorted.reduce((s, r) => s + clampAmountCents(r.amountCents), 0);
  const avgPerMealCents = totalCount ? Math.round(totalCents / totalCount) : 0;
  const avgPerPersonCents = totalCount ? Math.round(sorted.reduce((s, r) => s + perCapitaCents(r.amountCents, r.peopleCount), 0) / totalCount) : 0;

  // targetCount = 0 表示用户没有设置年度顿数目标（不再默认 52 顿 KPI）
  const rawTarget = Math.round(Number(goal?.targetCount) || 0);
  const targetCount = rawTarget > 0 ? Math.min(3650, rawTarget) : 0;
  const completionRate = targetCount > 0 ? totalCount / targetCount : 0;
  const remainingCount = targetCount > 0 ? Math.max(0, targetCount - totalCount) : 0;

  const monthlyCounts = Array.from({ length: 12 }, (_, i) => 0);
  const monthlyCents = Array.from({ length: 12 }, () => 0);
  for (const r of sorted) {
    const m = Number(r.date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) { monthlyCounts[m]++; monthlyCents[m] += clampAmountCents(r.amountCents); }
  }

  const monthBuckets: YearStats['monthBuckets'] = [];
  for (let i = 0; i < 12; i++) {
    const monthIndex = seasonMode ? (i + 9) % 12 : i;
    const realYear = seasonMode && monthIndex < 9 ? year + 1 : year;
    const mk = `${realYear}-${String(monthIndex + 1).padStart(2, '0')}`;
    let c = 0, sum = 0;
    for (const r of sorted) { if (r.date.startsWith(mk)) { c++; sum += clampAmountCents(r.amountCents); } }
    monthBuckets.push({ label: `${monthIndex + 1}月`, count: c, cents: sum, monthKey: mk });
  }

  const brothCountMap: Record<string, number> = {};
  for (const b of BROTHS) brothCountMap[b.key] = 0;
  for (const r of sorted) { for (const b of new Set(r.broths)) brothCountMap[b] = (brothCountMap[b] || 0) + 1; }
  const brothTop: CountItem[] = Object.entries(brothCountMap).filter(([, c]) => c > 0).map(([key, count]) => ({
    key, label: BROTHS.find(b => b.key === key)?.name ?? key, count, color: BROTHS.find(b => b.key === key)?.color
  })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-CN')).slice(0, 6);

  const ingCountMap: Record<string, number> = {};
  for (const r of sorted) for (const ing of new Set(r.ingredients)) ingCountMap[ing] = (ingCountMap[ing] || 0) + 1;
  const ingredientTop: CountItem[] = Object.entries(ingCountMap).filter(([, c]) => c > 0).map(([key, count]) => ({
    key, label: INGREDIENT_KEY_TO_NAME[key] ?? key, count
  })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-CN')).slice(0, 10);

  const spicyCounts = [0, 0, 0, 0, 0];
  for (const r of sorted) { const l = Math.max(0, Math.min(4, r.spicyLevel ?? 0)); spicyCounts[l]++; }
  const spicyDistribution = spicyCounts.map((count, i) => ({
    level: i as SpicyLevel, label: SPICY_NAMES[i], count, percent: totalCount ? Math.round((count / totalCount) * 100) : 0
  }));

  const sceneMap: Record<string, number> = { dine_in: 0, home: 0, takeout: 0, camping: 0 };
  for (const r of sorted) sceneMap[r.scene] = (sceneMap[r.scene] || 0) + 1;
  const sceneDistribution = Object.entries(sceneMap).filter(([, c]) => c > 0).map(([scene, count]) => ({ scene, label: SCENE_NAMES[scene] || scene, count }));

  const shopMap = new Map<string, { count: number; totalCents: number; ratingSum: number }>();
  for (const r of sorted) {
    const key = r.shopName.trim() || '未命名店铺';
    const cur = shopMap.get(key) || { count: 0, totalCents: 0, ratingSum: 0 };
    cur.count++; cur.totalCents += clampAmountCents(r.amountCents); cur.ratingSum += r.rating;
    shopMap.set(key, cur);
  }
  const shopRanking: ShopRankItem[] = Array.from(shopMap.entries()).map(([shopName, v]) => ({
    shopName, count: v.count, totalCents: v.totalCents, avgCents: Math.round(v.totalCents / v.count), avgRating: Math.round((v.ratingSum / v.count) * 10) / 10
  })).sort((a, b) => b.count - a.count || b.avgRating - a.avgRating || b.totalCents - a.totalCents);

  const countByDate: Record<string, number> = {};
  for (const r of sorted) countByDate[r.date] = (countByDate[r.date] || 0) + 1;
  const heatmap = buildYearHeatmapCells(year, countByDate);

  // ISO 周连续记录（当前周还没吃不断）
  const weekSet = new Set(sorted.map(r => isoWeekKey(r.date)));
  const weekMondays = sorted.map(r => weekStartMonday(r.date)).sort();
  let maxStreakWeeks = 0;
  let cur = 0, prevMonday = '';
  for (const monday of weekMondays) {
    if (monday === prevMonday) continue;
    if (prevMonday) {
      const diffDays = Math.round((new Date(monday).getTime() - new Date(prevMonday).getTime()) / 86400000);
      // new Date('YYYY-MM-DD') 仅在此处两个周一相减求整天差安全（同为 UTC 午夜），但用 UTC 显式构造更稳
      const [y1, m1, d1] = monday.split('-').map(Number);
      const [y0, m0, d0] = prevMonday.split('-').map(Number);
      const exactDiff = Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y0, m0 - 1, d0)) / 86400000);
      void diffDays;
      cur = exactDiff === 7 ? cur + 1 : 1;
    } else cur = 1;
    maxStreakWeeks = Math.max(maxStreakWeeks, cur);
    prevMonday = monday;
  }
  const todayStr = options.today || new Date().toISOString().slice(0, 10);
  // 用本地今天计算，避免 UTC 偏移
  const localToday = options.today || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
  void todayStr;
  let currentStreakWeeks = 0;
  {
    const checkDate = weekStartMonday(localToday);
    if (!weekSet.has(isoWeekKey(checkDate))) {
      const [yy, mm, dd] = checkDate.split('-').map(Number);
      const prev = new Date(yy, mm - 1, dd - 7);
      const prevKey = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-${String(prev.getDate()).padStart(2, '0')}`;
      if (weekSet.has(isoWeekKey(prevKey))) { currentStreakWeeks = 1; prevMondayLoop(prevKey); }
    } else { currentStreakWeeks = 1; prevMondayLoop(checkDate); }
  }
  function prevMondayLoop(monday: string) {
    let cursor = monday;
    while (true) {
      const [yy, mm, dd] = cursor.split('-').map(Number);
      const prev = new Date(yy, mm - 1, dd - 7);
      const prevKey = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-${String(prev.getDate()).padStart(2, '0')}`;
      if (weekSet.has(isoWeekKey(prevKey))) { currentStreakWeeks++; cursor = prevKey; } else break;
    }
  }

  const maxMeal = sorted.reduce<HotpotRecord | null>((best, r) => (!best || r.amountCents > best.amountCents ? r : best), null);
  const bestRated = sorted.reduce<HotpotRecord | null>((best, r) => (!best || r.rating > best.rating || (r.rating === best.rating && r.date > best.date) ? r : best), null);

  // 徽章
  const unlockedBadgeIds: string[] = [];
  if (totalCount >= 1) unlockedBadgeIds.push('first_of_year');
  if (totalCount >= 10) unlockedBadgeIds.push('ten_pots');
  if (totalCount >= 50) unlockedBadgeIds.push('fifty_pots');
  if (totalCount >= 100) unlockedBadgeIds.push('hundred_pots');
  if (sorted.filter(r => r.spicyLevel >= 3).length >= 10) unlockedBadgeIds.push('spicy_lover');
  if (sorted.filter(r => r.broths.includes('tomato')).length >= 8) unlockedBadgeIds.push('tomato_fan');
  const monthCountsAll = new Map<string, number>();
  for (const r of sorted) { const k = r.date.slice(0, 7); monthCountsAll.set(k, (monthCountsAll.get(k) || 0) + 1); }
  if ([...monthCountsAll.values()].some(v => v >= 4)) unlockedBadgeIds.push('monthly_four');
  if (sorted.filter(r => r.peopleCount === 1).length >= 3) unlockedBadgeIds.push('solo_hotpot');
  if (shopRanking.some(s => s.count >= 5)) unlockedBadgeIds.push('regular_customer');
  if (sorted.filter(r => r.peopleCount >= 6).length >= 3) unlockedBadgeIds.push('party_animal');
  const distinctSet = new Set<string>();
  for (const r of sorted) for (const i of r.ingredients) distinctSet.add(INGREDIENT_KEY_TO_NAME[i] || i);
  if (distinctSet.size >= 30) unlockedBadgeIds.push('ingredient_explorer');
  if (sorted.filter(r => r.rating === 5).length >= 15) unlockedBadgeIds.push('top_rated');
  void resolveIngredientKey;
  void BADGES;

  const annualBudgetCents = goal?.annualBudgetCents && goal.annualBudgetCents > 0 ? goal.annualBudgetCents : undefined;
  const monthlyBudgetCents = goal?.monthlyBudgetCents && goal.monthlyBudgetCents > 0 ? goal.monthlyBudgetCents : undefined;
  const currentMonthKey = localToday.slice(0, 7);
  const currentMonthUsedCents = sorted.filter(r => r.date.startsWith(currentMonthKey)).reduce((s, r) => s + clampAmountCents(r.amountCents), 0);

  return {
    totalCount, totalCents, avgPerMealCents, avgPerPersonCents, maxMeal, bestRated,
    targetCount, completionRate, remainingCount,
    monthlyCounts, monthlyCents, monthBuckets,
    brothTop, ingredientTop, distinctIngredients: distinctSet.size,
    spicyDistribution, sceneDistribution, shopRanking, heatmap, countByDate,
    maxStreakWeeks, currentStreakWeeks, unlockedBadgeIds,
    budget: {
      annualBudgetCents, annualUsedCents: totalCents,
      annualRate: annualBudgetCents ? totalCents / annualBudgetCents : 0,
      annualOverCents: annualBudgetCents ? Math.max(0, totalCents - annualBudgetCents) : 0,
      currentMonthKey, monthlyBudgetCents, currentMonthUsedCents,
      monthlyRate: monthlyBudgetCents ? currentMonthUsedCents / monthlyBudgetCents : 0,
      monthlyOverCents: monthlyBudgetCents ? Math.max(0, currentMonthUsedCents - monthlyBudgetCents) : 0,
    },
  };
}
