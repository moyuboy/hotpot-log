import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowRight, CalendarClock, CalendarDays, CalendarRange, ChevronDown, ChevronRight, Flame, Info, Plus, ReceiptText, Soup, Sparkles, Trophy, Users, Wallet, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { BADGES, BROTHS } from '../domain/constants';
import { computeYearStats, filterYearRecords } from '../domain/stats';
import { formatFullChineseDate, todayString, weekdayLabel } from '../domain/date';
import { formatYuan } from '../domain/money';
import { BarChart, DonutChart, HeatmapGrid } from '../components/Charts';
import { BadgeMedallion, HotpotIllustration } from '../components/Artwork';
import { RecordCard } from '../components/RecordCard';
import { Sheet } from '../components/Overlay';
import { GoalEditorSheet } from './GoalEditorSheet';
import { AnnualSummaryCard } from './AnnualSummaryCard';
import { DemoBanner } from '../components/DemoBanner';
import type { HotpotRecord } from '../domain/types';

const SPICY_COLORS = ['var(--spicy-0)', 'var(--spicy-1)', 'var(--spicy-2)', 'var(--spicy-3)', 'var(--spicy-4)'];
const SPICY_FALLBACK = 'var(--brand-fill)';
const DANGER = 'var(--danger)';
const PREVIEW_BROTH_KEYS = ['beef_oil', 'tomato', 'mushroom', 'bone', 'coconut'];
const BADGE_PREVIEW_COUNT = 6;

type TrendMode = 'count' | 'cents';

function sortRecent(list: HotpotRecord[]): HotpotRecord[] {
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

function IconBubble({ children, size = 28 }: { children: ReactNode; size?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: Math.round(size * 0.33), background: 'var(--brand-soft)', color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      {children}
    </span>
  );
}

function KpiCard({ icon, label, value, sub, tone = 'brand' }: { icon: ReactNode; label: string; value: string; sub: string; tone?: 'brand' | 'gold' | 'green' }) {
  return (
    <div className="card kpi-card" style={{ padding: '13px 11px 12px', marginTop: 0, display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0, boxShadow: 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
        <span className={'kpi-icon tone-' + tone} style={{ width: 26, height: 26, borderRadius: 8 }}>{icon}</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
      </div>
      <div className="num" title={value} style={{ fontSize: 17, fontWeight: 600, color: 'var(--text)', letterSpacing: -0.3, lineHeight: 1.35, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'var(--font-num)', marginTop: 1 }}>{value}</div>
      <div style={{ fontSize: 12, color: 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</div>
    </div>
  );
}

function BudgetProgressRow({ title, usedCents, budgetCents, rate, overCents }: { title: string; usedCents: number; budgetCents: number; rate: number; overCents: number }) {
  const over = overCents > 0;
  const percent = Math.round(rate * 100);
  const safeBudget = Math.max(0, budgetCents);
  const barWidth = Math.min(100, Math.max(rate * 100, usedCents > 0 ? 2 : 0));
  const remaining = Math.max(0, safeBudget - usedCents);
  return (
    <div style={{ marginTop: 12 }}>
      <div className="flex between" style={{ gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{title}</span>
        <span className="num" style={{ fontSize: 13, fontWeight: 600, color: over ? DANGER : 'var(--text-2)', whiteSpace: 'nowrap' }}>{formatYuan(usedCents)} / {formatYuan(safeBudget)}</span>
      </div>
      <div style={{ height: 8, borderRadius: 99, background: 'var(--surface-muted)', marginTop: 7, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: barWidth + '%', borderRadius: 99, background: over ? DANGER : 'var(--brand-fill)', transition: 'width 0.5s ease' }} />
      </div>
      <div className="flex between" style={{ gap: 8, marginTop: 5 }}>
        <span className="tiny" style={{ color: over ? DANGER : 'var(--text-3)', fontWeight: over ? 700 : 500 }}>{over ? '已超支 ' + formatYuan(overCents) : '预算剩余 ' + formatYuan(remaining)}</span>
        <span className="num tiny" style={{ color: over ? DANGER : 'var(--text-3)', fontWeight: 600 }}>{percent}%</span>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const loaded = useAppStore((s) => s.loaded);
  const records = useAppStore((s) => s.records);
  const goals = useAppStore((s) => s.goals);
  const photos = useAppStore((s) => s.photos);
  const selectedYear = useAppStore((s) => s.settings.selectedYear);
  const seasonMode = useAppStore((s) => s.settings.seasonMode);
  const previewingSample = useAppStore((s) => s.previewingSample);
  const setSelectedYear = useAppStore((s) => s.setSelectedYear);
  const setTab = useAppStore((s) => s.setTab);
  const openNewRecord = useAppStore((s) => s.openNewRecord);
  const openDetail = useAppStore((s) => s.openDetail);
  const jumpToRecords = useAppStore((s) => s.jumpToRecords);
  const enableSamplePreview = useAppStore((s) => s.enableSamplePreview);
  const disableSamplePreview = useAppStore((s) => s.disableSamplePreview);
  const clearSampleData = useAppStore((s) => s.clearSampleData);

  const [yearSheetOpen, setYearSheetOpen] = useState(false);
  const [goalEditorOpen, setGoalEditorOpen] = useState(false);
  const [trendMode, setTrendMode] = useState<TrendMode>('count');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const year = selectedYear;
  const today = todayString();
  const currentYear = Number(today.slice(0, 4));
  const currentMonthKey = today.slice(0, 7);

  const realRecords = useMemo(() => records.filter((r) => !r.isSample), [records]);
  // 预览示例时把示例与正式记录一起纳入统计；平时只看正式记录
  const scopedRecords = useMemo(() => (previewingSample ? records : realRecords), [records, realRecords, previewingSample]);
  const goal = goals[year];
  const stats = useMemo(
    () => computeYearStats(scopedRecords, year, goal, { includeSample: true, seasonMode }),
    [scopedRecords, year, goal, seasonMode],
  );
  const yearRecords = useMemo(() => filterYearRecords(scopedRecords, year, true, seasonMode), [scopedRecords, year, seasonMode]);
  const recentRecords = useMemo(() => sortRecent(yearRecords).slice(0, 3), [yearRecords]);

  useEffect(() => {
    setSelectedDate(null);
  }, [year, previewingSample, seasonMode]);

  const yearOptions = useMemo(() => {
    const set = new Set<number>();
    const maxYear = Math.max(2030, currentYear + 2);
    for (let y = 2025; y <= maxYear; y++) set.add(y);
    for (const r of records) {
      const y = Number(r.date.slice(0, 4));
      if (Number.isInteger(y) && y >= 1900 && y <= 2200) set.add(y);
    }
    set.add(year);
    return Array.from(set).sort((a, b) => a - b);
  }, [records, currentYear, year]);

  const yearRecordCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const r of scopedRecords) {
      const y = Number(r.date.slice(0, 4));
      if (Number.isInteger(y)) map[y] = (map[y] || 0) + 1;
    }
    return map;
  }, [scopedRecords]);

  const budget = stats.budget;
  const hasBudget = Boolean(budget.annualBudgetCents || budget.monthlyBudgetCents);

  const litDays = useMemo(() => stats.heatmap.cells.filter((c) => Boolean(c.date) && c.count > 0).length, [stats.heatmap]);
  const dayCount = selectedDate ? stats.countByDate[selectedDate] || 0 : 0;
  const dayRecords = useMemo(
    () => (selectedDate ? sortRecent(yearRecords.filter((r) => r.date === selectedDate)) : []),
    [selectedDate, yearRecords],
  );
  const handleSelectDate = (date: string) => {
    if (!date) return;
    setSelectedDate((prev) => (prev === date ? null : date));
  };

  const bars = useMemo(
    () => stats.monthBuckets.map((b) => ({
      label: String(Number(b.monthKey.slice(5, 7))),
      value: trendMode === 'count' ? b.count : Math.round(b.cents / 100),
      highlight: !seasonMode && year === currentYear && b.monthKey === currentMonthKey,
    })),
    [stats.monthBuckets, trendMode, seasonMode, year, currentYear, currentMonthKey],
  );

  const brothItems = stats.brothTop.slice(0, 5);
  const maxBrothCount = Math.max(1, ...brothItems.map((item) => item.count));
  const previewBroths = PREVIEW_BROTH_KEYS.flatMap((key) => {
    const hit = BROTHS.find((b) => b.key === key);
    return hit ? [hit] : [];
  });
  const spicySegments = stats.spicyDistribution
    .filter((s) => s.count > 0)
    .map((s) => ({ value: s.count, color: SPICY_COLORS[s.level] || SPICY_FALLBACK, label: s.label }));
  const topSpicy = [...stats.spicyDistribution].sort((a, b) => b.count - a.count)[0] || { level: 0, label: '不辣', count: 0, percent: 0 };

  const badgePreview = BADGES.slice(0, BADGE_PREVIEW_COUNT);
  const unlockedSet = useMemo(() => new Set(stats.unlockedBadgeIds), [stats.unlockedBadgeIds]);
  const unlockedCount = stats.unlockedBadgeIds.length;
  const sampleCount = useMemo(() => records.filter(r => r.isSample).length, [records]);

  const showEmptyHero = realRecords.length === 0 && !previewingSample;
  const showYearEmptyNotice = !showEmptyHero && yearRecords.length === 0;

  if (!loaded) {
    return <div className="page-body" aria-busy="true" />;
  }

  return (
    <div className="page-body">
      {/* 顶部 Large Title */}
      <div className="large-title-row">
        <div style={{ minWidth: 0 }}>
          <h1 className="large-title">{year} 锅记</h1>
          <p className="subtitle">每一顿热气腾腾都值得纪念</p>
        </div>
        <button
          type="button"
          className="chip"
          aria-label="切换年份"
          aria-haspopup="dialog"
          onClick={() => setYearSheetOpen(true)}
          style={{ background: 'var(--card-solid)', border: '1px solid var(--border-strong)', color: 'var(--text)', minHeight: 38, padding: '0 11px 0 12px', gap: 5, fontSize: 13, flexShrink: 0, marginBottom: 2, boxShadow: 'var(--shadow-card)' }}
        >
          <CalendarDays size={15} color="var(--brand)" />
          <span className="num" style={{ fontWeight: 600 }}>{year}</span>
          <ChevronDown size={14} color="var(--text-3)" />
        </button>
      </div>

      {/* 空状态 Hero：首屏只留一个主操作 */}
      {showEmptyHero && (
        <section className="card" aria-label="开始你的火锅手账" style={{ padding: '22px 18px 20px', marginBottom: 14, textAlign: 'center', overflow: 'hidden', backgroundImage: 'linear-gradient(180deg, rgba(242,184,75,0.17), rgba(226,62,34,0.05) 58%, transparent)' }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <HotpotIllustration size={104} variant="yuanyang" />
          </div>
          <h2 style={{ fontSize: 18, fontWeight: 600, color: 'var(--text)', marginTop: 8, letterSpacing: -0.2 }}>今年第一锅，准备什么时候开涮？</h2>
          <p className="tiny" style={{ marginTop: 6, fontSize: 13, lineHeight: 1.65 }}>把每一次沸腾记进手账，年末回看都是热气腾腾的日子。</p>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 16 }}>
            <button type="button" className="btn-primary" onClick={() => openNewRecord()} style={{ minHeight: 46, padding: '0 30px' }}>
              <Plus size={17} /> 记一锅
            </button>
            <button type="button" className="text-link" onClick={() => { void enableSamplePreview(); }} style={{ minHeight: 40, padding: '0 12px', fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Sparkles size={14} /> 先看看示例账本
            </button>
          </div>
        </section>
      )}

      {!showEmptyHero && previewingSample && (
        <DemoBanner count={sampleCount} onExit={() => disableSamplePreview()} />
      )}

      {/* 选了没有记录的年份（已有正式记录时） */}
      {showYearEmptyNotice && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, padding: '12px 14px' }}>
          <IconBubble size={34}><CalendarClock size={17} /></IconBubble>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{year} 年还没有火锅记录</div>
            <div className="tiny" style={{ marginTop: 2 }}>换一年看看，或现在记下这一年的第一锅</div>
          </div>
          <button type="button" className="btn-primary" onClick={() => openNewRecord()} style={{ minHeight: 36, padding: '0 14px', fontSize: 13, flexShrink: 0, boxShadow: 'none' }}>
            <Plus size={14} /> 记一锅
          </button>
        </div>
      )}

      {/* 年度总览 + 顿均/人均：金额只在总览出现一次；空态不堆零值指标 */}
      {!showEmptyHero && yearRecords.length > 0 && (
        <>
          <div style={{ marginBottom: 10 }}>
            <AnnualSummaryCard
              year={year}
              seasonMode={seasonMode}
              totalCount={stats.totalCount}
              totalCents={stats.totalCents}
              targetCount={stats.targetCount}
              remainingCount={stats.remainingCount}
              completionRate={stats.completionRate}
              currentStreakWeeks={stats.currentStreakWeeks}
              maxStreakWeeks={stats.maxStreakWeeks}
              onEditGoal={() => setGoalEditorOpen(true)}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, alignItems: 'stretch' }}>
            <KpiCard icon={<Wallet size={14} />} label="累计消费" value={formatYuan(stats.totalCents)} sub={'全年 ' + stats.totalCount + ' 顿合计'} tone="brand" />
            <KpiCard icon={<ReceiptText size={14} />} label="顿均消费" value={formatYuan(stats.avgPerMealCents)} sub="平均每一顿" tone="gold" />
            <KpiCard icon={<Users size={14} />} label="人均实付" value={formatYuan(stats.avgPerPersonCents)} sub="按人数平摊" tone="green" />
          </div>
        </>
      )}

      {/* 预算执行小卡 */}
      {hasBudget && (
        <div className="card" style={{ marginTop: 12, padding: '14px 16px 14px' }}>
          <div className="flex between" style={{ gap: 8 }}>
            <div className="flex gap8" style={{ minWidth: 0 }}>
              <IconBubble><Wallet size={15} /></IconBubble>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>预算执行</div>
                <div className="tiny" style={{ fontSize: 12, marginTop: 1 }}>量力而涮，开心最重要</div>
              </div>
            </div>
            <button type="button" className="section-link" onClick={() => setGoalEditorOpen(true)} style={{ minHeight: 30, flexShrink: 0 }}>
              调整预算 <ChevronRight size={14} />
            </button>
          </div>
          {budget.annualBudgetCents !== undefined && (
            <BudgetProgressRow title="年度预算" usedCents={budget.annualUsedCents} budgetCents={budget.annualBudgetCents} rate={budget.annualRate} overCents={budget.annualOverCents} />
          )}
          {budget.monthlyBudgetCents !== undefined && (
            year === currentYear ? (
              <BudgetProgressRow title={'本月预算 · ' + Number(currentMonthKey.slice(5, 7)) + '月'} usedCents={budget.currentMonthUsedCents} budgetCents={budget.monthlyBudgetCents} rate={budget.monthlyRate} overCents={budget.monthlyOverCents} />
            ) : (
              <div className="tiny" style={{ marginTop: 10, lineHeight: 1.55 }}>
                月度预算 {formatYuan(budget.monthlyBudgetCents)} 按当前自然月统计，切回 {currentYear} 年可查看执行进度。
              </div>
            )
          )}
        </div>
      )}

      {/* 火锅足迹日历：火锅季跨年口径与自然年热力图不一致，火锅季模式改显示说明卡 */}
      {seasonMode ? (
        <>
          <div className="section-header">
            <h2 className="section-title">火锅足迹日历</h2>
          </div>
          <div className="card" style={{ padding: '16px 16px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <CalendarRange size={18} color="var(--brand)" style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>火锅季视角（{year}-10-01 至 {year + 1}-03-31）</div>
              <div className="tiny" style={{ marginTop: 4, lineHeight: 1.6 }}>火锅季跨年度统计，热力日历按自然年展示会漏掉次年 1–3 月，因此当前不显示日历；切回自然年或前往「记录」页查看全部火锅季记录。</div>
              <button type="button" className="section-link" style={{ marginTop: 6 }} onClick={() => jumpToRecords({})}>去记录页查看全部 <ArrowRight size={14} /></button>
            </div>
          </div>
        </>
      ) : (
        <>
      <div className="section-header">
        <h2 className="section-title">火锅足迹日历</h2>
        <span className="tiny" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <CalendarRange size={13} /> 点亮 {litDays} 天
        </span>
      </div>
      <div className="card" style={{ padding: '14px 14px 12px' }}>
        {yearRecords.length === 0 && (
          <div className="tiny" style={{ marginBottom: 8, fontSize: 12 }}>这一年还没有火锅足迹，先看看日历，或者去记下第一锅。</div>
        )}
        <HeatmapGrid
          year={year}
          cells={stats.heatmap.cells}
          weeks={stats.heatmap.weeks}
          monthLabels={stats.heatmap.monthLabels}
          onSelectDate={handleSelectDate}
          selectedDate={selectedDate || undefined}
        />
        <div className="tiny" style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
          <Info size={12} style={{ flexShrink: 0 }} /> 点击日期格子，查看当天的火锅记录
        </div>
        {selectedDate && (
          <div style={{ marginTop: 10, background: 'var(--surface-muted)', borderRadius: 16, padding: '12px 12px 10px', animation: 'fadeIn 0.2s ease-out' }}>
            <div className="flex between" style={{ gap: 8, alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <div className="flex" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <span className="date" style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>{formatFullChineseDate(selectedDate)}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)' }}>{weekdayLabel(selectedDate)}</span>
                  {dayCount > 0 && <span className="pill" style={{ background: 'var(--brand-fill)', color: '#fff' }}>{dayCount} 顿</span>}
                </div>
                <div className="tiny" style={{ marginTop: 3 }}>{dayCount > 0 ? '这天一共涮了 ' + dayCount + ' 顿，热气腾腾' : '这天没有火锅记录，换个格子看看'}</div>
              </div>
              <button type="button" className="icon-btn" aria-label="取消选中日期" onClick={() => setSelectedDate(null)} style={{ width: 30, height: 30, background: 'var(--card-solid)', color: 'var(--text-2)', flexShrink: 0 }}>
                <X size={15} />
              </button>
            </div>
            {dayRecords.slice(0, 3).map((r) => (
              <div key={r.id} style={{ marginTop: 8 }}>
                <RecordCard record={r} photos={photos} compact onClick={() => openDetail(r.id)} />
              </div>
            ))}
            {dayCount > 3 && (
              <div className="tiny" style={{ marginTop: 6, textAlign: 'center' }}>当天还有 {dayCount - 3} 条记录，点下方查看全部</div>
            )}
            {dayCount > 0 && (
              <button type="button" className="section-link" onClick={() => jumpToRecords({ date: selectedDate })} style={{ width: '100%', justifyContent: 'center', minHeight: 38, marginTop: 8, background: 'var(--card-solid)', borderRadius: 12 }}>
                查看当天全部 {dayCount} 条 <ArrowRight size={14} />
              </button>
            )}
          </div>
        )}
      </div>
        </>
      )}

      {/* 月度趋势 */}
      <div className="section-header">
        <h2 className="section-title">月度趋势</h2>
        <div className="seg-control" role="tablist" aria-label="月度趋势口径" style={{ width: 132 }}>
          <button type="button" role="tab" aria-selected={trendMode === 'count'} className={'seg-btn' + (trendMode === 'count' ? ' active' : '')} onClick={() => setTrendMode('count')}>顿数</button>
          <button type="button" role="tab" aria-selected={trendMode === 'cents'} className={'seg-btn' + (trendMode === 'cents' ? ' active' : '')} onClick={() => setTrendMode('cents')}>消费</button>
        </div>
      </div>
      <div className="card" style={{ padding: '4px 10px 12px' }}>
        <BarChart
          bars={bars}
          height={132}
          valueLabel={(v) => (trendMode === 'count' ? v + ' 顿' : formatYuan(v * 100))}
          onBarClick={(idx) => {
            const bucket = stats.monthBuckets[idx];
            if (bucket) jumpToRecords({ month: bucket.monthKey });
          }}
        />
        <div className="flex between" style={{ gap: 8, marginTop: 4, padding: '0 4px', flexWrap: 'wrap' }}>
          <span className="tiny">
            全年合计 <b className="num" style={{ color: 'var(--text)' }}>{stats.totalCount}</b> 顿
          </span>
          <span className="tiny" style={{ whiteSpace: 'nowrap' }}>点柱子查看当月记录</span>
        </div>
      </div>

      {/* 口味画像 */}
      <div className="section-header">
        <h2 className="section-title">口味画像</h2>
        <span className="tiny">你的年度火锅口味 DNA</span>
      </div>

      {/* ① 锅底图鉴 */}
      <div className="card" style={{ padding: '14px 16px 8px' }}>
        <div className="flex gap8" style={{ marginBottom: 6 }}>
          <IconBubble><Soup size={15} /></IconBubble>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>锅底图鉴 TOP5</div>
            <div className="tiny" style={{ fontSize: 12, marginTop: 1 }}>{brothItems.length > 0 ? '今年涮得最多的锅底，点一行看对应记录' : '常见的锅底先摆上桌，等你来点亮'}</div>
          </div>
        </div>
        {brothItems.length > 0 ? (
          brothItems.map((item, idx) => {
            const color = item.color || '#B86B52';
            const percent = stats.totalCount > 0 ? Math.round((item.count / stats.totalCount) * 100) : 0;
            const width = Math.max(6, Math.round((item.count / maxBrothCount) * 100));
            return (
              <button
                key={item.key}
                type="button"
                aria-label={item.label + ' ' + item.count + ' 顿，占 ' + percent + '%'}
                onClick={() => jumpToRecords({ broth: item.key })}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: idx === 0 ? '8px 0 10px' : '9px 0 10px', borderTop: idx === 0 ? 'none' : '0.5px solid var(--border)' }}
              >
                <div className="flex between" style={{ gap: 8 }}>
                  <div className="flex gap8" style={{ minWidth: 0 }}>
                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: color, boxShadow: '0 0 0 3px ' + color + '22', flexShrink: 0 }} />
                    <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                    {idx === 0 && (
                      <span className="pill" style={{ background: 'var(--brand-soft)', color: 'var(--brand)', fontSize: 12, padding: '1px 6px', flexShrink: 0 }}>最爱</span>
                    )}
                  </div>
                  <span className="num" style={{ fontSize: 13, color: 'var(--text-2)', fontWeight: 600, flexShrink: 0, whiteSpace: 'nowrap' }}>
                    {item.count} 顿 <span style={{ color: 'var(--text-3)', fontWeight: 500 }}>· {percent}%</span>
                  </span>
                </div>
                <div style={{ height: 7, borderRadius: 99, background: 'var(--surface-muted)', marginTop: 7, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: width + '%', borderRadius: 99, background: color, transition: 'width 0.5s ease' }} />
                </div>
              </button>
            );
          })
        ) : (
          <div>
            {previewBroths.map((b) => (
              <div key={b.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0' }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: b.color, opacity: 0.6, flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-2)', flexShrink: 0 }}>{b.name}</span>
                <span style={{ flex: 1, height: 6, borderRadius: 99, background: 'var(--surface-muted)', marginLeft: 4 }} />
                <span className="tiny" style={{ fontSize: 12, flexShrink: 0 }}>待解锁</span>
              </div>
            ))}
            <div className="tiny" style={{ padding: '2px 0 8px', fontSize: 12 }}>记下第一锅，你的锅底图鉴就会亮起来。</div>
          </div>
        )}
      </div>

      {/* ② 辣度偏好 */}
      <div className="card" style={{ marginTop: 12, padding: '14px 16px 12px' }}>
        <div className="flex gap8" style={{ marginBottom: 10 }}>
          <IconBubble><Flame size={15} /></IconBubble>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>辣度偏好</div>
            <div className="tiny" style={{ fontSize: 12, marginTop: 1 }}>{stats.totalCount > 0 ? '五档辣度里，最常选的是「' + topSpicy.label + '」' : '不辣到特辣，你属于哪一档？'}</div>
          </div>
        </div>
        <div className="flex" style={{ gap: 10, alignItems: 'center' }}>
          <DonutChart
            segments={spicySegments}
            size={108}
            centerLabel={stats.totalCount > 0 ? topSpicy.percent + '%' : '—'}
            centerSub={stats.totalCount > 0 ? topSpicy.label : '暂无记录'}
          />
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {stats.spicyDistribution.map((s) => {
              const color = SPICY_COLORS[s.level] || '#E23E22';
              const active = s.count > 0;
              return (
                <button
                  key={s.level}
                  type="button"
                  disabled={!active}
                  aria-label={s.label + ' ' + s.count + ' 顿，占 ' + s.percent + '%'}
                  onClick={() => jumpToRecords({ spicy: s.level })}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', textAlign: 'left', padding: '4px 3px', borderRadius: 9, background: 'transparent', minHeight: 28, opacity: active ? 1 : 0.5, transform: 'none' }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', width: 32, flexShrink: 0 }}>{s.label}</span>
                  <span style={{ flex: 1, minWidth: 8, height: 5, borderRadius: 99, background: 'var(--surface-muted)', overflow: 'hidden' }}>
                    <span style={{ display: 'block', height: '100%', width: s.percent + '%', background: color, borderRadius: 99 }} />
                  </span>
                  <span className="num" style={{ fontSize: 12, color: 'var(--text-2)', whiteSpace: 'nowrap', flexShrink: 0 }}>{s.count} 顿</span>
                  <span className="num" style={{ fontSize: 12, color: 'var(--text-3)', width: 32, textAlign: 'right', flexShrink: 0 }}>{s.percent}%</span>
                </button>
              );
            })}
          </div>
        </div>
        {stats.totalCount === 0 && (
          <div className="tiny" style={{ marginTop: 8, fontSize: 12 }}>还没有辣度数据，记下第一锅就能看到你的口味分布。</div>
        )}
      </div>

      {/* 最近记录预览 */}
      {recentRecords.length > 0 && (
        <>
          <div className="section-header">
            <h2 className="section-title">最近开涮</h2>
            <span className="tiny">最近 3 顿 · 共 {yearRecords.length} 顿</span>
          </div>
          {recentRecords.map((r, idx) => (
            <div key={r.id} style={{ marginTop: idx === 0 ? 0 : 10 }}>
              <RecordCard record={r} photos={photos} onClick={() => openDetail(r.id)} />
            </div>
          ))}
          <button
            type="button"
            onClick={() => jumpToRecords({})}
            style={{ width: '100%', marginTop: 10, minHeight: 44, borderRadius: 14, background: 'var(--card)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color: 'var(--brand)', fontWeight: 600, fontSize: 13, boxShadow: 'var(--shadow-card)' }}
          >
            查看全部 {yearRecords.length} 条 <ArrowRight size={15} />
          </button>
        </>
      )}

      {/* 徽章墙预览 */}
      <div className="section-header">
        <h2 className="section-title">徽章墙</h2>
        <button type="button" className="section-link" onClick={() => setTab('profile')}>
          全部徽章 <ChevronRight size={14} />
        </button>
      </div>
      <div className="card" style={{ padding: '14px 14px 12px' }}>
        <div className="flex between" style={{ gap: 8, marginBottom: 10, padding: '0 2px' }}>
          <div className="flex gap8" style={{ minWidth: 0 }}>
            <Trophy size={15} style={{ color: 'var(--text-3)', flexShrink: 0 }} />
            <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
              今年已点亮 <b className="num" style={{ color: 'var(--text)', fontWeight: 600 }}>{unlockedCount}</b> / {BADGES.length} 枚徽章
            </span>
          </div>
          <div style={{ width: 64, height: 5, borderRadius: 99, background: 'var(--surface-muted)', overflow: 'hidden', flexShrink: 0 }}>
            <div style={{ width: Math.round((unlockedCount / Math.max(1, BADGES.length)) * 100) + '%', height: '100%', borderRadius: 99, background: 'var(--brand-fill)' }} />
          </div>
        </div>
        <div className="badge-preview-grid">
          {badgePreview.map((badge) => {
            const unlocked = unlockedSet.has(badge.id);
            return (
              <div
                key={badge.id}
                className={'badge-preview-tile' + (unlocked ? '' : ' is-locked')}
                title={badge.name + '：' + badge.desc + (unlocked ? '（已解锁）' : '（未解锁）')}
                aria-label={badge.name + '，' + (unlocked ? '已解锁' : '未解锁')}
              >
                <BadgeMedallion badgeId={badge.id} unlocked={unlocked} size={50} />
                <div className="badge-preview-name">{badge.name}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 年份选择 Sheet */}
      <Sheet open={yearSheetOpen} onClose={() => setYearSheetOpen(false)} title="切换年份">
        <p className="tiny" style={{ fontSize: 13, lineHeight: 1.65, marginBottom: 12 }}>
          每个年份的火锅手账互相独立，选择要查看的年份。
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
          {[...yearOptions].reverse().map((y) => {
            const active = y === year;
            const count = yearRecordCounts[y] || 0;
            return (
              <button
                key={y}
                type="button"
                className={'chip' + (active ? ' active-solid' : '')}
                aria-pressed={active}
                aria-label={y + ' 年，' + (count > 0 ? count + ' 条记录' : '暂无记录')}
                onClick={() => { void setSelectedYear(y); setYearSheetOpen(false); }}
                style={{ flexDirection: 'column', justifyContent: 'center', gap: 2, padding: '10px 0', minHeight: 62, borderRadius: 16 }}
              >
                <span className="num" style={{ fontWeight: 600, fontSize: 16, lineHeight: 1.2 }}>{y}</span>
                <span style={{ fontSize: 12, fontWeight: 500, opacity: active ? 0.9 : 0.75 }}>{count > 0 ? count + ' 顿' : '暂无记录'}</span>
              </button>
            );
          })}
        </div>
        <div className="flex" style={{ marginTop: 14, gap: 6, alignItems: 'flex-start' }}>
          <Info size={13} color="var(--text-3)" style={{ marginTop: 2, flexShrink: 0 }} />
          <span className="tiny" style={{ fontSize: 12, lineHeight: 1.55 }}>
            年份范围 2025–{Math.max(2030, currentYear + 2)}，有火锅记录的年份也会自动出现在这里。
          </span>
        </div>
      </Sheet>

      <GoalEditorSheet open={goalEditorOpen} onClose={() => setGoalEditorOpen(false)} year={year} />
    </div>
  );
}
