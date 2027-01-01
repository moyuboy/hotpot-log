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
  const periodLabel = seasonMode ? `${year} 火锅季` : `${year} 年`;
  const goalHint = hasGoal
    ? (goalReached ? (overCount > 0 ? `年度小目标 ${targetCount} 顿 · 已超额 ${overCount} 顿` : `年度小目标 ${targetCount} 顿 · 刚好达成`) : `年度小目标 ${targetCount} 顿 · 已完成 ${percent}%`)
    : (totalCount > 0 ? '不设目标，吃开心最重要' : '记录本身就是意义，从第一锅开始吧');

  return (
    <section
      aria-label={`${year} 年年度火锅总览：已记录 ${totalCount} 顿，累计花费 ${formatYuan(totalCents)}`}
      data-testid="annual-summary-card"
      style={{ position: 'relative', overflow: 'hidden', borderRadius: 24, padding: '16px 16px 14px', background: 'linear-gradient(140deg, rgba(226,62,34,0.15) 0%, rgba(242,184,75,0.17) 46%, var(--card-solid) 100%)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}
    >
      <div aria-hidden="true" style={{ position: 'absolute', right: -34, bottom: -38, opacity: 0.12, pointerEvents: 'none', transform: 'rotate(-6deg)' }}>
        <HotpotIllustration size={176} variant="yuanyang" />
      </div>

      <div className="flex between" style={{ position: 'relative', gap: 8, alignItems: 'flex-start' }}>
        <div className="flex gap8" style={{ minWidth: 0, alignItems: 'center' }}>
          <span style={{ width: 30, height: 30, borderRadius: 10, background: 'var(--brand-fill, var(--brand))', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: 'var(--shadow-brand)' }}>
            <Flame size={16} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--text)', letterSpacing: -0.2 }}>年度火锅总览</div>
            <div className="tiny" style={{ fontSize: 12, marginTop: 2 }}>{periodLabel} · 每一顿都值得纪念</div>
          </div>
        </div>
        <button
          type="button"
          className="chip"
          aria-label={`设置 ${year} 年可选目标与预算`}
          onClick={onEditGoal}
          style={{ minHeight: 32, padding: '0 10px', fontSize: 12, gap: 4, flexShrink: 0, background: 'var(--card-solid)', border: '1px solid var(--border)', color: 'var(--text)' }}
        >
          <Pencil size={12} /> {hasGoal ? '目标/预算' : '设个目标'}
        </button>
      </div>

      <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginTop: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span className="num" data-testid="summary-total-count" style={{ fontSize: 50, fontWeight: 800, lineHeight: 0.95, letterSpacing: -1.8, color: 'var(--text)' }}>{totalCount}</span>
            <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-2)' }}>顿</span>
          </div>
          <div className="tiny" style={{ marginTop: 7, fontSize: 12.5, color: hasGoal && goalReached ? 'var(--green)' : 'var(--text-2)', fontWeight: hasGoal && goalReached ? 700 : 500 }}>
            {goalHint}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div className="tiny" style={{ fontSize: 11.5 }}>累计花费</div>
          <div className="num" data-testid="summary-total-cents" style={{ fontSize: 19, fontWeight: 800, color: 'var(--text)', marginTop: 2, whiteSpace: 'nowrap' }}>{formatYuan(totalCents)}</div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 6, padding: '4px 9px', borderRadius: 999, background: 'var(--surface-muted)', color: 'var(--text-2)', fontSize: 11.5, fontWeight: 600 }}>
            <Flame size={11} color="var(--brand)" fill="var(--brand)" />
            {currentStreakWeeks > 0 ? `连续 ${currentStreakWeeks} 周有锅吃` : maxStreakWeeks > 0 ? `最长连续 ${maxStreakWeeks} 周` : '等你开第一锅'}
          </div>
        </div>
      </div>

      {hasGoal && (
        <div style={{ position: 'relative', marginTop: 12 }}>
          <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, percent)} aria-label="年度目标完成进度">
            <div className="progress-fill" style={{ width: barWidth + '%', background: goalReached ? 'linear-gradient(90deg, #F2B84B, #E2A33E)' : 'linear-gradient(90deg, #F47D5B, var(--brand))' }} />
          </div>
          <div className="flex between" style={{ gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <span className="num" style={{ fontSize: 12, color: 'var(--text-2)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {goalReached ? (overCount > 0 ? <PartyPopper size={13} color="var(--brand)" /> : <Crown size={13} color="#B8860B" />) : <ArrowRight size={12} color="var(--brand)" />}
              {goalReached ? (overCount > 0 ? `已超额 ${overCount} 顿` : '年度小目标刚好达成') : `还差 ${remainingCount} 顿`}
            </span>
            <span className="num tiny" style={{ fontWeight: 700 }}>{percent}% · {totalCount}/{targetCount}</span>
          </div>
        </div>
      )}
    </section>
  );
}
