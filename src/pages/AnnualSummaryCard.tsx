import { Flame, Pencil, Crown, PartyPopper, ArrowRight } from 'lucide-react';
import { HotpotIllustration } from '../components/Artwork';
import { formatYuan } from '../domain/money';

export function AnnualSummaryCard({ year, seasonMode, totalCount, totalCents, targetCount, remainingCount, completionRate, currentStreakWeeks, maxStreakWeeks, onEditGoal }: {
  year: number;
  seasonMode: boolean;
  totalCount: number;
  totalCents: number;
  targetCount: number;
  remainingCount: number;
  completionRate: number;
  currentStreakWeeks: number;
  maxStreakWeeks: number;
  onEditGoal: () => void;
}) {
  const hasGoal = targetCount > 0;
  const goalReached = hasGoal && totalCount >= targetCount;
  const overCount = hasGoal ? Math.max(0, totalCount - targetCount) : 0;
  const percent = hasGoal ? Math.round(completionRate * 100) : 0;
  const barWidth = hasGoal ? Math.min(100, Math.max(percent, totalCount > 0 ? 3 : 0)) : 0;
  const periodLabel = seasonMode ? year + ' 火锅季' : year + ' 年';
  const goalHint = hasGoal
    ? (goalReached ? (overCount > 0 ? '年度小目标 ' + targetCount + ' 顿 · 已超额 ' + overCount + ' 顿' : '年度小目标 ' + targetCount + ' 顿 · 刚好达成') : '年度小目标 ' + targetCount + ' 顿 · 已完成 ' + percent + '%')
    : (totalCount > 0 ? '不设目标，吃开心最重要' : '记录本身就是意义，从第一锅开始吧');

  return (
    <section aria-label={year + ' 年年度火锅总览：已记录 ' + totalCount + ' 顿，累计花费 ' + formatYuan(totalCents)} data-testid="annual-summary-card" className="summary-card">
      <div className="summary-art" aria-hidden="true">
        <HotpotIllustration size={152} variant="yuanyang" />
      </div>
      <div className="summary-inner">
        <div className="flex between" style={{ gap: 8, alignItems: 'flex-start' }}>
          <div className="summary-head">
            <span className="summary-mark"><Flame size={15} /></span>
            <div style={{ minWidth: 0 }}>
              <div className="summary-kicker">年度火锅总览</div>
              <div className="summary-meta">{periodLabel} · 每一顿都值得纪念</div>
            </div>
          </div>
          <button
            type="button"
            className="chip chip-sm"
            aria-label={'设置 ' + year + ' 年可选目标与预算'}
            onClick={onEditGoal}
            style={{ gap: 4, flexShrink: 0, background: 'var(--card-solid)', border: '1px solid var(--border)', color: 'var(--text)' }}
          >
            <Pencil size={12} /> {hasGoal ? '目标 / 预算' : '设个目标'}
          </button>
        </div>

        <div className="summary-body">
          <div style={{ minWidth: 0 }}>
            <div className="summary-count-row">
              <span className="summary-count num" data-testid="summary-total-count">{totalCount}</span>
              <span className="summary-unit">顿</span>
            </div>
            <div className={'summary-goal-hint' + (hasGoal && goalReached ? ' is-reached' : '')}>{goalHint}</div>
          </div>
          <div className="summary-spend">
            <div className="summary-spend-label">累计花费</div>
            <div className="summary-spend-value num" data-testid="summary-total-cents">{formatYuan(totalCents)}</div>
            <div className="summary-streak">
              <Flame size={12} style={{ color: 'var(--text-3)' }} />
              {currentStreakWeeks > 0 ? '连续 ' + currentStreakWeeks + ' 周有锅吃' : maxStreakWeeks > 0 ? '最长连续 ' + maxStreakWeeks + ' 周' : '等你开第一锅'}
            </div>
          </div>
        </div>

        {hasGoal && (
          <div className="summary-goal">
            <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, percent)} aria-label="年度目标完成进度">
              <div className="progress-fill" style={{ width: barWidth + '%', background: goalReached ? 'var(--green)' : 'var(--brand-fill)' }} />
            </div>
            <div className="summary-goal-row">
              <span className="summary-goal-note">
                {goalReached ? (overCount > 0 ? <PartyPopper size={13} style={{ color: 'var(--gold-ink)' }} /> : <Crown size={13} style={{ color: 'var(--gold-ink)' }} />) : <ArrowRight size={12} style={{ color: 'var(--text-3)' }} />}
                {goalReached ? (overCount > 0 ? '已超额 ' + overCount + ' 顿' : '年度小目标刚好达成') : '还差 ' + remainingCount + ' 顿'}
              </span>
              <span className="summary-goal-pct num">{percent}% · {totalCount} / {targetCount}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
