import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { Info, X } from 'lucide-react';
import { Sheet } from '../components/Overlay';
import { DEFAULT_TARGET_COUNT } from '../domain/constants';
import { useAppStore } from '../store/useAppStore';

const QUICK_TARGETS = [24, 36, 52, 72, 100] as const;
const MAX_TARGET_COUNT = 3650;
const MAX_BUDGET_CENTS = 1_000_000_000;

const FIELD_LABEL: CSSProperties = { display: 'block', fontSize: 13.5, fontWeight: 700, color: 'var(--text)', letterSpacing: -0.1 };
const HELP_TEXT: CSSProperties = { marginTop: 6, fontSize: 11.5, color: 'var(--text-3)', lineHeight: 1.5 };
const ERROR_TEXT: CSSProperties = { marginTop: 6, fontSize: 12, color: '#D93025', fontWeight: 600, lineHeight: 1.5 };

/** 分 -> 元输入框文本（整数金额不带小数，其余保留两位） */
function centsToInput(cents: number | undefined): string {
  if (cents === undefined || !Number.isFinite(cents) || cents <= 0) return '';
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

function sanitizeCount(value: string): string {
  return value.replace(/[^\d]/g, '').slice(0, 4);
}

/** 只保留数字与一个小数点，整数最多 7 位、小数最多 2 位 */
function sanitizeMoney(value: string): string {
  let s = value.replace(/[^\d.]/g, '');
  if (s.startsWith('.')) s = `0${s}`;
  const firstDot = s.indexOf('.');
  if (firstDot !== -1) {
    s = `${s.slice(0, firstDot + 1)}${s.slice(firstDot + 1).replace(/\./g, '').slice(0, 2)}`;
  }
  const [intPart = '', decPart] = s.split('.');
  const intTrimmed = intPart.slice(0, 7);
  return decPart !== undefined ? `${intTrimmed}.${decPart}` : intTrimmed;
}

/** 解析预算输入：空 -> undefined（不限）；0 元同样视为不限 */
function parseBudget(raw: string, label: string): { cents?: number; error?: string } {
  const s = raw.trim();
  if (s === '') return { cents: undefined };
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return { error: `请输入有效的${label}金额` };
  const cents = Math.round(n * 100);
  if (cents <= 0) return { cents: undefined };
  if (cents > MAX_BUDGET_CENTS) return { error: `${label}金额过大，请控制在 1000 万元以内` };
  return { cents };
}

export function GoalEditorSheet({ open, onClose, year }: { open: boolean; onClose: () => void; year: number }) {
  const goals = useAppStore((s) => s.goals);
  const saveGoal = useAppStore((s) => s.saveGoal);
  const goal = goals[year];

  const savedTarget = goal?.targetCount;
  const savedAnnual = goal?.annualBudgetCents;
  const savedMonthly = goal?.monthlyBudgetCents;

  const [targetInput, setTargetInput] = useState<string>(String(savedTarget ?? DEFAULT_TARGET_COUNT));
  const [annualInput, setAnnualInput] = useState<string>(centsToInput(savedAnnual));
  const [monthlyInput, setMonthlyInput] = useState<string>(centsToInput(savedMonthly));
  const [saving, setSaving] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saveError, setSaveError] = useState('');

  // 每次打开（或切换年份）时用已保存的目标回填表单
  useEffect(() => {
    if (!open) return;
    setTargetInput(String(savedTarget ?? DEFAULT_TARGET_COUNT));
    setAnnualInput(centsToInput(savedAnnual));
    setMonthlyInput(centsToInput(savedMonthly));
    setSaving(false);
    setSubmitAttempted(false);
    setSaveError('');
  }, [open, year, savedTarget, savedAnnual, savedMonthly]);

  const targetNum = targetInput.trim() === '' ? NaN : Number(targetInput.trim());
  const targetValid = Number.isInteger(targetNum) && targetNum >= 1 && targetNum <= MAX_TARGET_COUNT;
  const targetError = targetValid
    ? ''
    : targetInput.trim() === ''
      ? '请输入年度目标顿数（1–3650）'
      : '目标顿数需为 1–3650 之间的整数';

  const annualParsed = useMemo(() => parseBudget(annualInput, '年度预算'), [annualInput]);
  const monthlyParsed = useMemo(() => parseBudget(monthlyInput, '月度预算'), [monthlyInput]);
  const formValid = targetValid && !annualParsed.error && !monthlyParsed.error;
  const showTargetError = Boolean(targetError) && (submitAttempted || targetInput.trim() !== '');

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setSaveError('');
    if (!formValid || saving) return;
    setSaving(true);
    try {
      await saveGoal({
        year,
        targetCount: targetNum,
        annualBudgetCents: annualParsed.cents,
        monthlyBudgetCents: monthlyParsed.cents,
      });
      onClose();
    } catch (err) {
      setSaving(false);
      setSaveError(err instanceof Error ? `保存失败：${err.message}` : '保存失败，请稍后再试');
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => { if (!saving) onClose(); }}
      title={`${year} 年度目标`}
      right={
        <button
          type="submit"
          form="goal-editor-form"
          disabled={saving}
          className="btn-primary"
          style={{ minHeight: 36, padding: '0 16px', fontSize: 15, boxShadow: 'none' }}
        >
          {saving ? '保存中…' : '保存'}
        </button>
      }
    >
      <form id="goal-editor-form" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <p className="tiny" style={{ fontSize: 12.5, lineHeight: 1.65 }}>
          给 {year} 年定个小目标，每涮一锅就离它近一步。年末回来看看这份热气腾腾的成绩单。
        </p>

        <section>
          <label htmlFor="goal-target-count" style={FIELD_LABEL}>年度目标顿数</label>
          <div style={{ position: 'relative', marginTop: 8 }}>
            <input
              id="goal-target-count"
              className="input num"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={targetInput}
              onChange={(e) => setTargetInput(sanitizeCount(e.target.value))}
              placeholder="52"
              aria-label="年度目标顿数"
              aria-invalid={showTargetError}
              style={{ height: 56, borderRadius: 16, textAlign: 'center', fontWeight: 800, letterSpacing: 1, paddingRight: 44 }}
            />
            <span style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: 'var(--text-3)', pointerEvents: 'none' }}>顿</span>
          </div>
          {showTargetError && <div role="alert" style={ERROR_TEXT}>{targetError}</div>}
          <div className="chip-row" style={{ marginTop: 10 }}>
            {QUICK_TARGETS.map((n) => {
              const active = targetValid && targetNum === n;
              return (
                <button
                  key={n}
                  type="button"
                  className={`chip${active ? ' active-solid' : ''}`}
                  aria-pressed={active}
                  onClick={() => setTargetInput(String(n))}
                >
                  {n} 顿
                </button>
              );
            })}
          </div>
          <div className="flex gap8" style={{ ...HELP_TEXT, gap: 5 }}>
            <Info size={12} style={{ flexShrink: 0 }} />
            <span>每周一锅 = 52 顿，算算你的节奏</span>
          </div>
        </section>

        <section>
          <label htmlFor="goal-annual-budget" style={FIELD_LABEL}>年度预算</label>
          <div style={{ position: 'relative', marginTop: 8 }}>
            <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 15, color: 'var(--text-3)', pointerEvents: 'none' }}>¥</span>
            <input
              id="goal-annual-budget"
              className="input num"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={annualInput}
              onChange={(e) => setAnnualInput(sanitizeMoney(e.target.value))}
              placeholder="不限"
              aria-label="年度预算（元）"
              aria-invalid={Boolean(annualParsed.error)}
              style={{ height: 50, borderRadius: 14, paddingLeft: 30, paddingRight: annualInput !== '' ? 40 : 14, fontWeight: 600 }}
            />
            {annualInput !== '' && (
              <button
                type="button"
                aria-label="清空年度预算"
                onClick={() => setAnnualInput('')}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', width: 30, height: 30, borderRadius: '50%', background: 'var(--surface-muted-2)', color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={14} />
              </button>
            )}
          </div>
          {annualParsed.error ? (
            <div role="alert" style={ERROR_TEXT}>{annualParsed.error}</div>
          ) : (
            <div style={HELP_TEXT}>留空或填 0 表示不设年度预算上限</div>
          )}
        </section>

        <section>
          <label htmlFor="goal-monthly-budget" style={FIELD_LABEL}>月度预算</label>
          <div style={{ position: 'relative', marginTop: 8 }}>
            <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 15, color: 'var(--text-3)', pointerEvents: 'none' }}>¥</span>
            <input
              id="goal-monthly-budget"
              className="input num"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={monthlyInput}
              onChange={(e) => setMonthlyInput(sanitizeMoney(e.target.value))}
              placeholder="不限"
              aria-label="月度预算（元）"
              aria-invalid={Boolean(monthlyParsed.error)}
              style={{ height: 50, borderRadius: 14, paddingLeft: 30, paddingRight: monthlyInput !== '' ? 40 : 14, fontWeight: 600 }}
            />
            {monthlyInput !== '' && (
              <button
                type="button"
                aria-label="清空月度预算"
                onClick={() => setMonthlyInput('')}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', width: 30, height: 30, borderRadius: '50%', background: 'var(--surface-muted-2)', color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={14} />
              </button>
            )}
          </div>
          {monthlyParsed.error ? (
            <div role="alert" style={ERROR_TEXT}>{monthlyParsed.error}</div>
          ) : (
            <div style={HELP_TEXT}>按当前自然月统计支出，留空或填 0 表示不设月度预算上限</div>
          )}
        </section>

        {saveError && <div role="alert" style={{ ...ERROR_TEXT, marginTop: 0 }}>{saveError}</div>}

        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: 'var(--brand-soft)', borderRadius: 14, padding: '10px 12px' }}>
          <Info size={14} color="var(--brand)" style={{ marginTop: 2, flexShrink: 0 }} />
          <span className="tiny" style={{ color: 'var(--text-2)', lineHeight: 1.55, fontSize: 11.5 }}>
            预算只用于看板上的进度提醒，不会限制记火锅。就算超支了，也要好好吃饭。
          </span>
        </div>
      </form>
    </Sheet>
  );
}
