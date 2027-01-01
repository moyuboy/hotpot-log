import { Target, Pencil, Crown, TrendingUp, TrendingDown, Clock3, CheckCircle2, PartyPopper, Flame } from 'lucide-react';
import { ProgressRing } from '../components/Charts';
import { HotpotIllustration } from '../components/Artwork';
import type { YearKpiSummary, KpiPaceStatus } from '../domain/kpi';

const GOLD = '#F2B84B';
const GOLD_INK = '#E2A33E';

const PACE_TONE: Record<KpiPaceStatus, { bg: string; color: string; Icon: typeof Target }> = {
  reached: { bg: 'rgba(242,184,75,0.28)', color: 'var(--text)', Icon: Crown },
  ahead: { bg: 'var(--green-soft)', color: 'var(--green)', Icon: TrendingUp },
  on_track: { bg: 'var(--brand-soft)', color: 'var(--brand)', Icon: Target },
  behind: { bg: 'rgba(255,122,69,0.16)', color: 'var(--orange)', Icon: TrendingDown },
  future: { bg: 'var(--surface-muted)', color: 'var(--text-2)', Icon: Clock3 },
  season: { bg: 'var(--surface-muted)', color: 'var(--text-2)', Icon: Clock3 },
  past_unreached: { bg: 'var(--surface-muted)', color: 'var(--text-2)', Icon: Clock3 },
};

export function AnnualKpiCard({ kpi, year, targetCount, seasonMode, onEditGoal, onOpenNewRecord }: {
  kpi: YearKpiSummary;
  year: number;
  targetCount: number;
  seasonMode: boolean;
  onEditGoal: () => void;
  onOpenNewRecord: () => void;
}) {
  const tone = PACE_TONE[kpi.paceStatus];
  const PaceIcon = tone.Icon;
  const is52 = targetCount === 52;
  const kpiName = is52 ? '52 顿 KPI' : `${targetCount} 顿 KPI`;
  const subtitle = seasonMode
    ? `${year} 年火锅季 · 目标 ${targetCount} 顿`
    : is52
      ? `${year} 年 · 每周一锅，一年 52 顿`
      : `${year} 年 · ${targetCount} 顿年度目标`;
  const slotCols = kpi.slots.length === 52 ? 13 : kpi.slots.length <= 36 ? 9 : 13;
  const litSlots = kpi.slots.filter((s) => s.done).length;
  const kpiReached = kpi.paceStatus === 'reached';

  return (
    <section
      aria-label={`${year} 年年度火锅 KPI：${kpiName}，已完成 ${kpi.doneCount} 顿，目标 ${targetCount} 顿`}
      data-testid="annual-kpi-card"
      style={{ position: 'relative', overflow: 'hidden', borderRadius: 24, padding: '16px 16px 14px', background: 'linear-gradient(140deg, rgba(226,62,34,0.15) 0%, rgba(242,184,75,0.17) 46%, var(--card-solid) 100%)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}
    >
      <div aria-hidden="true" style={{ position: 'absolute', right: -34, bottom: -38, opacity: 0.13, pointerEvents: 'none', transform: 'rotate(-6deg)' }}>
        <HotpotIllustration size={188} variant="yuanyang" />
      </div>

      {/* 头部 */}
      <div className="flex between" style={{ position: 'relative', gap: 8, alignItems: 'flex-start' }}>
        <div className="flex gap8" style={{ minWidth: 0, alignItems: 'center' }}>
          <span style={{ width: 30, height: 30, borderRadius: 10, background: 'var(--brand-fill, var(--brand))', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: 'var(--shadow-brand)' }}>
            <Target size={16} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--text)', letterSpacing: -0.2 }}>年度火锅 KPI</span>
              <span className="pill" data-testid="kpi-name-pill" style={{ background: 'var(--brand-fill, var(--brand))', color: '#fff', fontSize: 11, padding: '3px 9px', letterSpacing: 0.1 }}>{kpiName}</span>
            </div>
            <div className="tiny" style={{ fontSize: 12, marginTop: 2, lineHeight: 1.4 }}>{subtitle}</div>
          </div>
        </div>
        <button
          type="button"
          className="chip"
          aria-label={`编辑 ${year} 年 KPI 目标`}
          onClick={onEditGoal}
          style={{ minHeight: 32, padding: '0 10px', fontSize: 12, gap: 4, flexShrink: 0, background: 'var(--card-solid)', border: '1px solid var(--border)', color: 'var(--text)' }}
        >
          <Pencil size={12} /> 编辑目标
        </button>
      </div>

      {/* 进度环 + 核心指标 */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14, marginTop: 12 }}>
        <ProgressRing percent={kpi.completionRate} size={118} stroke={11} color={kpiReached ? GOLD : 'var(--brand)'} trackColor="var(--surface-muted-2)">
          <div className="num" data-testid="kpi-done-count" style={{ fontSize: 31, fontWeight: 800, lineHeight: 1, color: 'var(--text)' }}>{kpi.doneCount}</div>
          <div className="num" style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 4, fontWeight: 700 }}>/ {targetCount} 顿</div>
        </ProgressRing>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="flex" style={{ flexWrap: 'wrap', gap: 6 }}>
            <span className="pill" data-testid="kpi-pace-pill" style={{ background: tone.bg, color: tone.color, fontSize: 11 }}>
              <PaceIcon size={11} /> {kpi.paceLabel}
            </span>
            <span className="pill" style={{ background: 'var(--surface-muted)', color: 'var(--text-2)', fontSize: 11 }}>
              完成 {kpi.completionPercent}%
            </span>
          </div>
          {kpi.remainingCount > 0 ? (
            <div style={{ marginTop: 7, lineHeight: 1.3 }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)', whiteSpace: 'nowrap' }}>已完成 {kpi.doneCount} 顿</div>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--brand)', marginTop: 2, whiteSpace: 'nowrap' }}>还差 {kpi.remainingCount} 顿达标</div>
            </div>
          ) : kpi.overCount > 0 ? (
            <div style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--text)', marginTop: 8, lineHeight: 1.35, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              <PartyPopper size={17} color="var(--brand)" style={{ flexShrink: 0 }} /> 已超额 {kpi.overCount} 顿！
            </div>
          ) : (
            <div style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--text)', marginTop: 8, lineHeight: 1.35, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              <Crown size={17} color={GOLD_INK} style={{ flexShrink: 0 }} /> 年度目标刚好达成！
            </div>
          )}
          <div data-testid="kpi-pace-detail" style={{ fontSize: 11.5, color: 'var(--text-2)', marginTop: 5, lineHeight: 1.45 }}>{kpi.paceDetail}</div>
        </div>
      </div>

      {/* 52 顿打卡墙 */}
      <div style={{ position: 'relative', marginTop: 12, padding: '10px 11px', borderRadius: 14, background: 'var(--card-solid)', border: '1px solid var(--border)' }}>
        <div className="flex between" style={{ gap: 8, marginBottom: 7 }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>{is52 ? '52 顿打卡墙' : `${targetCount} 顿打卡墙`}</span>
          <span className="num" data-testid="kpi-slots-count" style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)' }}>已点亮 {kpi.slotsTruncated ? kpi.doneCount : litSlots} / {targetCount}{kpi.overCount > 0 ? `（+${kpi.overCount}）` : ''}</span>
        </div>
        {kpi.slotsTruncated ? (
          <div className="progress-track" role="img" aria-label={`${targetCount} 顿打卡进度，已完成 ${kpi.doneCount} 顿`}>
            <div className="progress-fill" style={{ width: Math.min(100, kpi.completionRate * 100) + '%', background: 'linear-gradient(90deg, #F47D5B, var(--brand))' }} />
          </div>
        ) : (
          <div
            role="img"
            aria-label={`${is52 ? '52 顿打卡墙' : targetCount + ' 顿打卡墙'}：已完成 ${kpi.doneCount} 顿，共 ${targetCount} 格`}
            data-testid="kpi-slots"
            style={{ display: 'grid', gridTemplateColumns: `repeat(${slotCols}, minmax(0, 1fr))`, gap: 4 }}
          >
            {kpi.slots.map((slot) => (
              <span
                key={slot.index}
                title={`第 ${slot.index} 顿${slot.done ? ' · 已点亮' : ''}`}
                style={{
                  height: 9, borderRadius: 3,
                  background: slot.done ? 'linear-gradient(135deg, #F26B4F, var(--brand))' : 'var(--surface-muted-2)',
                  boxShadow: slot.done ? '0 1px 4px rgba(226,62,34,0.28)' : 'none',
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* 本周 KPI 状态条 */}
      {kpi.weekly?.active && (
        <div
          data-testid="kpi-weekly"
          style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 7, marginTop: 10, padding: '8px 10px', borderRadius: 12, background: kpi.weekly.done ? 'var(--green-soft)' : 'var(--brand-soft)' }}
        >
          {kpi.weekly.done
            ? <CheckCircle2 size={15} color="var(--green)" style={{ flexShrink: 0 }} />
            : <Flame size={15} color="var(--brand)" style={{ flexShrink: 0 }} />}
          <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 700, color: kpi.weekly.done ? 'var(--green)' : 'var(--brand)', lineHeight: 1.35 }}>
            {kpi.weekly.label}
          </span>
          {!kpi.weekly.done && (
            <button
              type="button"
              data-testid="kpi-weekly-add"
              onClick={onOpenNewRecord}
              style={{ flexShrink: 0, minHeight: 32, padding: '0 12px', borderRadius: 999, background: 'var(--brand-fill, var(--brand))', color: '#fff', fontSize: 12, fontWeight: 700 }}
            >
              + 记一锅
            </button>
          )}
        </div>
      )}
    </section>
  );
}
