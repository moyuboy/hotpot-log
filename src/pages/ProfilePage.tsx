import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  BadgeCheck, Check, ChefHat, ChevronDown, ChevronRight, Cpu, Download, Eye, FileJson, FileSpreadsheet,
  Image as ImageIcon, Info, KeyRound, Lock, Monitor, Moon, Palette, RotateCcw, Server, Share, Shield,
  Smartphone, Sparkles, Sun, Target, Trash2, Upload, X,
} from 'lucide-react';
import type { AppSettings, SceneType } from '../domain/types';
import { BADGES, SCENE_LABELS, brothLabel, ingredientLabel } from '../domain/constants';
import type { BadgeDef } from '../domain/constants';
import { computeYearStats } from '../domain/stats';
import { todayString } from '../domain/date';
import { clampAmountCents, formatYuan } from '../domain/money';
import { buildRecordsCsv } from '../data/backup';
import { useAppStore } from '../store/useAppStore';
import { ActionSheet, Sheet } from '../components/Overlay';
import { BadgeMedallion, HotpotIllustration } from '../components/Artwork';
import { InsightsSection } from './InsightsSection';
import { SauceManagerSheet } from './SauceManagerSheet';
import { GoalEditorSheet } from './GoalEditorSheet';
import { QwenSettingsSheet } from '../components/QwenSettingsSheet';
import { generateAnnualReportDataUrl } from '../services/shareCard';

// 记录已经响应过的 AI 设置请求计数：页面首次挂载时若已有待处理请求也会打开一次，之后仅在计数增加时打开
let lastHandledAiFlag = 0;

type Tone = 'brand' | 'green' | 'danger' | 'muted';

const TONE_STYLES: Record<Tone, { bg: string; color: string }> = {
  brand: { bg: 'var(--brand-soft)', color: 'var(--brand)' },
  green: { bg: 'var(--green-soft)', color: 'var(--green)' },
  danger: { bg: 'rgba(217,48,37,0.09)', color: '#D93025' },
  muted: { bg: 'var(--surface-muted)', color: 'var(--text-2)' },
};

const THEME_LABELS: Record<AppSettings['theme'], string> = { light: '浅色', dark: '深色', system: '跟随系统' };

const THEME_OPTIONS: { id: AppSettings['theme']; label: string; Icon: LucideIcon }[] = [
  { id: 'light', label: '浅色', Icon: Sun },
  { id: 'dark', label: '深色', Icon: Moon },
  { id: 'system', label: '跟随系统', Icon: Monitor },
];

function IconTile({ children, tone = 'brand', size = 34 }: { children: ReactNode; tone?: Tone; size?: number }) {
  const palette = TONE_STYLES[tone];
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), background: palette.bg, color: palette.color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      {children}
    </span>
  );
}

// 触发浏览器下载文本文件（JSON / CSV）
function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function Spinner({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="var(--surface-muted-2)" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="var(--brand)" strokeWidth="3" strokeLinecap="round">
        <animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.85s" repeatCount="indefinite" />
      </path>
    </svg>
  );
}

function DataRow({ icon, tone = 'brand', title, sub, trailing, onClick, danger = false, disabled = false, testId }: {
  icon: ReactNode; tone?: Tone; title: string; sub?: string; trailing?: string; onClick?: () => void; danger?: boolean; disabled?: boolean; testId?: string;
}) {
  return (
    <button type="button" className="ios-row ios-row-tappable" onClick={onClick} disabled={disabled} data-testid={testId}>
      <span className="flex gap12" style={{ flex: 1, minWidth: 0 }}>
        <IconTile tone={tone} size={34}>{icon}</IconTile>
        <span style={{ flex: 1, minWidth: 0, display: 'block' }}>
          <span className={'ios-row-label' + (danger ? ' btn-danger-text' : '')} style={{ display: 'block' }}>{title}</span>
          {sub && <span className="ios-row-sub" style={{ display: 'block', lineHeight: 1.45 }}>{sub}</span>}
        </span>
      </span>
      <span className="ios-row-value" style={{ flexShrink: 0 }}>
        {trailing && <span className="tiny" style={{ whiteSpace: 'nowrap' }}>{trailing}</span>}
        {!disabled && <ChevronRight size={17} color="var(--text-3)" />}
      </span>
    </button>
  );
}

export function ProfilePage() {
  const records = useAppStore(s => s.records);
  const goals = useAppStore(s => s.goals);
  const sauces = useAppStore(s => s.sauces);
  const settings = useAppStore(s => s.settings);
  const previewingSample = useAppStore(s => s.previewingSample);
  const openAiSettingsFlag = useAppStore(s => s.openAiSettingsFlag);
  const setSelectedYear = useAppStore(s => s.setSelectedYear);
  const setTheme = useAppStore(s => s.setTheme);
  const enableSamplePreview = useAppStore(s => s.enableSamplePreview);
  const disableSamplePreview = useAppStore(s => s.disableSamplePreview);
  const clearSampleData = useAppStore(s => s.clearSampleData);
  const clearAllRecords = useAppStore(s => s.clearAllRecords);
  const exportBackupObject = useAppStore(s => s.exportBackupObject);
  const importBackup = useAppStore(s => s.importBackup);
  const showToast = useAppStore(s => s.showToast);

  const year = settings.selectedYear;
  const seasonMode = settings.seasonMode;
  const theme = settings.theme;
  const ai = settings.ai;

  const [aiSheetOpen, setAiSheetOpen] = useState(false);
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [sauceSheetOpen, setSauceSheetOpen] = useState(false);
  const [yearSheetOpen, setYearSheetOpen] = useState(false);
  const [badgeDetail, setBadgeDetail] = useState<BadgeDef | null>(null);
  const [installOpen, setInstallOpen] = useState(false);

  // 年报分享图
  const [shareOpen, setShareOpen] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareDataUrl, setShareDataUrl] = useState('');
  const [shareError, setShareError] = useState('');

  // 导入备份（文本可能很大，放在 ref 里，避免确认弹窗关闭时丢失）
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingImportRef = useRef<{ fileName: string; text: string } | null>(null);
  const replaceTargetRef = useRef<{ fileName: string; text: string } | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [importModeSheetOpen, setImportModeSheetOpen] = useState(false);
  const [replaceConfirmOpen, setReplaceConfirmOpen] = useState(false);
  const [importing, setImporting] = useState(false);

  // 清空全部记录（连续两次确认）与示例账本操作
  const [clearStage, setClearStage] = useState<0 | 1 | 2>(0);
  const [clearing, setClearing] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);

  // 外部（如记录表单的引导按钮）请求打开 AI 设置弹窗
  useEffect(() => {
    if (openAiSettingsFlag < lastHandledAiFlag) lastHandledAiFlag = openAiSettingsFlag;
    if (openAiSettingsFlag > lastHandledAiFlag && openAiSettingsFlag > 0) {
      lastHandledAiFlag = openAiSettingsFlag;
      setAiSheetOpen(true);
    }
  }, [openAiSettingsFlag]);

  const effectiveRecords = useMemo(
    () => (previewingSample ? records : records.filter(r => !r.isSample)),
    [records, previewingSample],
  );
  const savedGoal = goals[year];
  const yearStats = useMemo(
    () => computeYearStats(effectiveRecords, year, savedGoal, { includeSample: true, seasonMode }),
    [effectiveRecords, year, savedGoal, seasonMode],
  );
  const unlockedBadgeSet = useMemo(() => new Set(yearStats.unlockedBadgeIds), [yearStats]);
  const unlockedBadgeCount = yearStats.unlockedBadgeIds.length;

  const formalRecords = useMemo(() => records.filter(r => !r.isSample), [records]);
  const totalFormalCount = formalRecords.length;
  const totalFormalCents = useMemo(
    () => formalRecords.reduce((sum, r) => sum + clampAmountCents(r.amountCents), 0),
    [formalRecords],
  );
  // 示例预览时名片与下方年度目标/徽章保持同一口径（含示例）；正式模式显示全部正式记录累计
  const summaryCount = previewingSample ? yearStats.totalCount : totalFormalCount;
  const summaryCents = previewingSample ? yearStats.totalCents : totalFormalCents;
  const moneyText = formatYuan(summaryCents);
  const moneyFontSize = moneyText.length > 11 ? 14 : moneyText.length > 9 ? 16 : 19;

  const hasSampleRecords = useMemo(() => records.some(r => r.isSample), [records]);
  const sampleCount = useMemo(() => records.filter(r => r.isSample).length, [records]);

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const set = new Set<number>();
    set.add(currentYear);
    set.add(year);
    for (const r of records) {
      const y = Number(r.date.slice(0, 4));
      if (Number.isInteger(y) && y >= 2000 && y <= 2100) set.add(y);
    }
    const limited = Array.from(set).sort((a, b) => b - a).slice(0, 8);
    if (!limited.includes(year)) limited.push(year);
    return limited;
  }, [records, year, currentYear]);

  const apiKey = (ai.apiKey || '').trim();
  const keyConfigured = apiKey.length > 0;
  const keyTail = apiKey.slice(-4);

  const budget = yearStats.budget;
  const annualBudget = budget.annualBudgetCents;
  const monthlyBudget = budget.monthlyBudgetCents;
  const overAnnual = budget.annualOverCents > 0;
  const overMonthly = budget.monthlyOverCents > 0;

  const activeBadgeUnlocked = badgeDetail ? unlockedBadgeSet.has(badgeDetail.id) : false;

  // ===== 年报分享图 =====
  const handleGenerateShare = async () => {
    if (shareLoading) return;
    setShareOpen(true);
    setShareLoading(true);
    setShareError('');
    setShareDataUrl('');
    try {
      const dataUrl = await generateAnnualReportDataUrl({
        year,
        records: effectiveRecords,
        stats: yearStats,
        includeSample: previewingSample,
        seasonMode,
      });
      if (!dataUrl) throw new Error('没有拿到年报图片数据');
      setShareDataUrl(dataUrl);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : '生成失败，请稍后重试');
    } finally {
      setShareLoading(false);
    }
  };
  const closeShareSheet = () => {
    if (shareLoading) return;
    setShareOpen(false);
  };

  // ===== 导出备份 / 账单 =====
  const handleExportJson = async () => {
    try {
      const json = await exportBackupObject();
      downloadTextFile('锅记备份-' + todayString() + '.json', json, 'application/json;charset=utf-8');
      showToast('已导出 JSON 全量备份（不含示例数据）', 'success');
    } catch (err) {
      showToast('导出失败：' + (err instanceof Error ? err.message : '请稍后重试'), 'error');
    }
  };

  const handleExportCsv = () => {
    try {
      const realRecords = records.filter(r => !r.isSample);
      const csv = buildRecordsCsv(realRecords, brothLabel, ingredientLabel, (s) => SCENE_LABELS[s as SceneType] || s);
      downloadTextFile('锅记账单-' + todayString() + '.csv', csv, 'text/csv;charset=utf-8');
      showToast(realRecords.length > 0 ? '已导出 ' + realRecords.length + ' 条正式记录为 CSV' : '暂无正式记录，已导出表头', realRecords.length > 0 ? 'success' : 'info');
    } catch (err) {
      showToast('导出失败：' + (err instanceof Error ? err.message : '请稍后重试'), 'error');
    }
  };

  // ===== 导入备份 =====
  const runImport = async (mode: 'merge' | 'replace', pending: { fileName: string; text: string } | null) => {
    if (!pending || importing) return;
    setImporting(true);
    try {
      const count = await importBackup(pending.text, mode);
      showToast(mode === 'merge' ? '合并导入完成，共 ' + count + ' 条记录' : '覆盖恢复完成，共 ' + count + ' 条记录', 'success');
    } catch (err) {
      showToast('导入失败：' + (err instanceof Error ? err.message : '请检查备份文件是否完整'), 'error');
    } finally {
      setImporting(false);
      pendingImportRef.current = null;
      replaceTargetRef.current = null;
      setImportFileName('');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    if (importing) {
      showToast('正在导入，请稍候', 'info');
      return;
    }
    try {
      const text = await file.text();
      if (!text.trim()) {
        showToast('备份文件是空的，请换一个文件', 'error');
        return;
      }
      pendingImportRef.current = { fileName: file.name, text };
      setImportFileName(file.name);
      setImportModeSheetOpen(true);
    } catch (err) {
      showToast('读取备份文件失败：' + (err instanceof Error ? err.message : '请重试'), 'error');
    }
  };

  // ===== 示例账本 =====
  const handleEnableSample = async () => {
    if (sampleBusy) return;
    setSampleBusy(true);
    try {
      await enableSamplePreview();
    } catch (err) {
      showToast('载入示例数据失败：' + (err instanceof Error ? err.message : '请稍后重试'), 'error');
    } finally {
      setSampleBusy(false);
    }
  };
  const handleClearSample = async () => {
    if (sampleBusy) return;
    setSampleBusy(true);
    try {
      await clearSampleData();
    } catch (err) {
      showToast('清除示例数据失败：' + (err instanceof Error ? err.message : '请稍后重试'), 'error');
    } finally {
      setSampleBusy(false);
    }
  };

  // ===== 清空全部记录 =====
  const requestClearAll = () => {
    if (clearing) return;
    if (records.length === 0) {
      showToast('当前没有可清空的记录', 'info');
      return;
    }
    setClearStage(1);
  };
  const runClearAll = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      await clearAllRecords();
    } catch (err) {
      showToast('清空失败：' + (err instanceof Error ? err.message : '请稍后重试'), 'error');
    } finally {
      setClearing(false);
    }
  };

  // 渲染期快照：ActionSheet 会先调用 onCancel 再执行 action，因此闭包必须持有当时的数据
  const pendingImportSnapshot = pendingImportRef.current;
  const replaceTarget = replaceConfirmOpen ? replaceTargetRef.current : null;

  return (
    <div className="page-body" data-testid="profile-page">
      <div className="large-title-row">
        <div>
          <h1 className="large-title">我的锅记</h1>
          <p className="subtitle">口味偏好、荣誉徽章与数据管理</p>
        </div>
      </div>

      {/* 示例预览提示横幅 */}
      {previewingSample && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', background: 'rgba(242,184,75,0.14)', border: '1px solid rgba(242,184,75,0.42)', boxShadow: 'none' }}>
          <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: 10, background: 'rgba(242,184,75,0.26)', color: '#A87116', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Eye size={16} />
          </span>
          <div style={{ flex: 1, minWidth: 0, fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5 }}>
            <span style={{ fontWeight: 700, color: 'var(--text)' }}>示例预览中</span> · 下方统计含 {sampleCount} 条示例记录，仅供体验
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button type="button" className="chip" style={{ minHeight: 30, padding: '4px 9px', fontSize: 11.5, background: 'var(--card-solid)' }} onClick={() => disableSamplePreview()}>退出预览</button>
            <button type="button" className="chip" style={{ minHeight: 30, padding: '4px 9px', fontSize: 11.5, background: 'var(--card-solid)', color: 'var(--brand)' }} disabled={sampleBusy} onClick={() => { void handleClearSample(); }}>清除示例</button>
          </div>
        </div>
      )}

      {/* 1. 个人年度小名片 */}
      <div className="card" style={{ position: 'relative', overflow: 'hidden', padding: 18, background: 'linear-gradient(150deg, var(--card-solid) 0%, var(--card-solid) 52%, var(--brand-soft) 100%)' }}>
        <div aria-hidden="true" style={{ position: 'absolute', right: -30, top: -40, width: 140, height: 140, borderRadius: '50%', background: 'radial-gradient(circle, rgba(242,184,75,0.24), transparent 68%)', pointerEvents: 'none' }} />
        <div className="flex between" style={{ gap: 10, alignItems: 'flex-start', position: 'relative' }}>
          <div className="flex gap12" style={{ minWidth: 0 }}>
            <div style={{ width: 62, height: 62, borderRadius: '50%', background: 'radial-gradient(circle at 32% 26%, #FFF5E8, #F7E0C6)', border: '2px solid rgba(226,62,34,0.22)', boxShadow: '0 6px 16px rgba(92,52,24,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>
              <HotpotIllustration size={56} variant="yuanyang" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 19, fontWeight: 800, color: 'var(--text)', letterSpacing: -0.3, display: 'flex', alignItems: 'center', gap: 5 }}>
                火锅品鉴家 <BadgeCheck size={17} color="var(--brand)" style={{ flexShrink: 0 }} />
              </div>
              <div className="tiny" style={{ marginTop: 4, lineHeight: 1.5 }}>把每一锅都记进年度手账</div>
            </div>
          </div>
          <button type="button" className="chip active" data-testid="profile-year-btn" onClick={() => setYearSheetOpen(true)} aria-label={'切换统计年份，当前 ' + year + ' 年'} style={{ flexShrink: 0, padding: '6px 10px', minHeight: 34, fontSize: 12.5 }}>
            {year} 年 <ChevronDown size={14} />
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 16, position: 'relative' }}>
          <div style={{ textAlign: 'center', background: 'var(--surface-muted)', borderRadius: 14, padding: '10px 4px 9px', minWidth: 0 }}>
            <div className="num" style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)', lineHeight: 1.15, letterSpacing: -0.4, whiteSpace: 'nowrap' }}>
              {summaryCount}<span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', marginLeft: 2 }}>顿</span>
            </div>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)', marginTop: 4 }}>累计记录</div>
          </div>
          <div style={{ textAlign: 'center', background: 'var(--surface-muted)', borderRadius: 14, padding: '10px 4px 9px', minWidth: 0 }}>
            <div className="num" title={moneyText} style={{ fontSize: moneyFontSize, fontWeight: 800, color: 'var(--text)', lineHeight: 1.25, letterSpacing: -0.4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {moneyText}
            </div>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)', marginTop: 4 }}>累计消费</div>
          </div>
          <div style={{ textAlign: 'center', background: 'var(--surface-muted)', borderRadius: 14, padding: '10px 4px 9px', minWidth: 0 }}>
            <div className="num" style={{ fontSize: 20, fontWeight: 800, color: 'var(--brand)', lineHeight: 1.15, letterSpacing: -0.4, whiteSpace: 'nowrap' }}>
              {unlockedBadgeCount}<span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', marginLeft: 1 }}>/{BADGES.length}</span>
            </div>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)', marginTop: 4 }}>已解锁徽章</div>
          </div>
        </div>
        <div className="tiny" style={{ marginTop: 9, textAlign: 'center', position: 'relative' }}>
          {previewingSample ? '示例预览口径：本页统计均含示例记录' : '正式记录累计；目标与徽章按 ' + year + ' 年统计'}
        </div>
      </div>

      {/* 2. AI 识图助手设置卡 */}
      <button type="button" className="card" data-testid="profile-ai-card" onClick={() => setAiSheetOpen(true)} aria-label="AI 识图助手设置" style={{ display: 'block', width: '100%', textAlign: 'left', padding: 16, border: '1px solid var(--brand-soft-strong)', background: 'linear-gradient(135deg, var(--brand-soft) 0%, var(--card-solid) 58%)' }}>
        <div className="flex between" style={{ gap: 12, alignItems: 'flex-start' }}>
          <div className="flex gap12" style={{ minWidth: 0 }}>
            <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 14, background: 'linear-gradient(145deg, #F05236, var(--brand-fill, var(--brand)))', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 6px 14px rgba(226,62,34,0.28)' }}>
              <Sparkles size={22} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16.5, fontWeight: 800, color: 'var(--text)', letterSpacing: -0.2 }}>AI 识图助手</div>
              <div className="tiny" style={{ marginTop: 3, lineHeight: 1.5 }}>拍小票、锅底或一桌菜，自动识别并填好记录单</div>
            </div>
          </div>
          <ChevronRight size={18} color="var(--text-3)" style={{ flexShrink: 0, marginTop: 4 }} />
        </div>
        <div className="flex gap8" style={{ flexWrap: 'wrap', marginTop: 12 }}>
          <span className="pill" style={{ background: 'var(--card-solid)', color: 'var(--text-2)', border: '1px solid var(--border)' }}>
            <Cpu size={12} /> {ai.model || '未设置模型'}
          </span>
          <span className="pill" style={{ background: 'var(--card-solid)', color: 'var(--text-2)', border: '1px solid var(--border)' }}>
            <Server size={12} /> 浏览器直连
          </span>
        </div>
        <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, lineHeight: 1.5, color: keyConfigured ? 'var(--green)' : 'var(--brand)' }}>
          <KeyRound size={14} style={{ flexShrink: 0 }} />
          <span style={{ minWidth: 0, wordBreak: 'break-word' }}>
            {keyConfigured ? '已配置 Key（…' + keyTail + '）' : (ai.provider === 'local' || ai.provider === 'custom' ? '未填 Key（本地/自定义网关可留空）· 点此设置' : '未填 Key · 点此填写 OpenRouter / 百炼识图 Key')}
          </span>
        </div>
      </button>

      {/* 3. 年度目标与预算入口 */}
      <button type="button" className="card" data-testid="profile-goal-card" onClick={() => setGoalSheetOpen(true)} aria-label={'编辑 ' + year + ' 可选目标与预算'} style={{ display: 'block', width: '100%', textAlign: 'left' }}>
        <div className="flex between" style={{ gap: 10 }}>
          <div className="flex gap12" style={{ minWidth: 0 }}>
            <IconTile tone="brand" size={40}><Target size={20} /></IconTile>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{year} 目标与预算（可选）</div>
              <div className="tiny" style={{ marginTop: 2, lineHeight: 1.5 }}>
                {yearStats.targetCount > 0 ? (
                  <>
                    <span>目标 {yearStats.targetCount} 顿 · 已吃 {yearStats.totalCount} 顿</span>
                    {yearStats.remainingCount > 0
                      ? <span> · 还差 {yearStats.remainingCount} 顿</span>
                      : <span style={{ color: 'var(--green)', fontWeight: 700 }}> · 已达成年度目标</span>}
                  </>
                ) : (
                  <span>不设顿数目标也可以 · 今年已吃 {yearStats.totalCount} 顿</span>
                )}
              </div>
            </div>
          </div>
          <span className="flex" style={{ gap: 2, color: 'var(--text-3)', fontSize: 12.5, flexShrink: 0 }}>编辑 <ChevronRight size={16} /></span>
        </div>
        {yearStats.targetCount > 0 ? (
          <>
            <div style={{ height: 8, borderRadius: 99, background: 'var(--surface-muted)', overflow: 'hidden', marginTop: 12 }}>
              <div style={{ width: Math.min(100, Math.round(yearStats.completionRate * 100)) + '%', height: '100%', borderRadius: 99, background: 'linear-gradient(90deg, #F49A7F, var(--brand))', transition: 'width 0.5s ease' }} />
            </div>
            <div className="flex between" style={{ marginTop: 5 }}>
              <span className="tiny">已吃 / 目标</span>
              <span className="tiny num">完成率 {Math.round(yearStats.completionRate * 100)}%</span>
            </div>
          </>
        ) : (
          <div className="tiny" style={{ marginTop: 8, lineHeight: 1.5 }}>没有设置年度顿数目标；想设一个点这里（完全可选）。</div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 10 }}>
          <div style={{ background: 'var(--surface-muted)', borderRadius: 12, padding: '9px 11px', minWidth: 0 }}>
            <div className="tiny" style={{ fontWeight: 600 }}>年度预算</div>
            <div className="num" style={{ fontSize: 15, fontWeight: 800, color: annualBudget ? 'var(--text)' : 'var(--text-3)', marginTop: 2 }}>{annualBudget ? formatYuan(annualBudget) : '未设置'}</div>
            <div className="tiny" style={{ marginTop: 2, color: overAnnual ? '#D93025' : 'var(--text-3)', fontWeight: overAnnual ? 700 : 400 }}>
              {annualBudget ? (overAnnual ? '已超支 ' + formatYuan(budget.annualOverCents) : '已用 ' + Math.round(budget.annualRate * 100) + '%') : '点此填写预算'}
            </div>
          </div>
          <div style={{ background: 'var(--surface-muted)', borderRadius: 12, padding: '9px 11px', minWidth: 0 }}>
            <div className="tiny" style={{ fontWeight: 600 }}>月度预算</div>
            <div className="num" style={{ fontSize: 15, fontWeight: 800, color: monthlyBudget ? 'var(--text)' : 'var(--text-3)', marginTop: 2 }}>{monthlyBudget ? formatYuan(monthlyBudget) : '未设置'}</div>
            <div className="tiny" style={{ marginTop: 2, color: overMonthly ? '#D93025' : 'var(--text-3)', fontWeight: overMonthly ? 700 : 400 }}>
              {monthlyBudget ? (overMonthly ? '本月超支 ' + formatYuan(budget.monthlyOverCents) : '本月已用 ' + Math.round(budget.monthlyRate * 100) + '%') : '点此填写预算'}
            </div>
          </div>
        </div>
      </button>

      {/* 4. 年度洞察（火锅季开关 / 口味场景 / 店铺 / 涮菜图鉴 / 高频 TOP10） */}
      <div className="section-header">
        <h3 className="section-title">年度洞察</h3>
        <span className="tiny">{year} 年 · 火锅日记里的小规律</span>
      </div>
      <InsightsSection year={year} records={records} />

      {/* 5. 蘸料配方管理 */}
      <div className="section-header">
        <h3 className="section-title">蘸料配方</h3>
        <span className="tiny">灵魂蘸料收藏夹</span>
      </div>
      <button type="button" className="card" data-testid="profile-sauce-card" onClick={() => setSauceSheetOpen(true)} aria-label="管理蘸料配方" style={{ display: 'block', width: '100%', textAlign: 'left' }}>
        <div className="flex between" style={{ gap: 10 }}>
          <div className="flex gap12" style={{ minWidth: 0 }}>
            <IconTile tone="brand" size={40}><ChefHat size={20} /></IconTile>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>蘸料配方</div>
              <div className="tiny" style={{ marginTop: 2, lineHeight: 1.5 }}>
                {sauces.length > 0 ? '已收藏 ' + sauces.length + ' 份自定义配方' : '还没有自定义配方，内置 6 款经典蘸料可一键复制'}
              </div>
              {sauces.length > 0 && (
                <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {sauces.slice(0, 2).map(s => s.name).join(' · ')}{sauces.length > 2 ? ' 等 ' + sauces.length + ' 份' : ''}
                </div>
              )}
            </div>
          </div>
          <ChevronRight size={18} color="var(--text-3)" style={{ flexShrink: 0 }} />
        </div>
      </button>

      {/* 6. 成就徽章墙 */}
      <div className="section-header">
        <h3 className="section-title">{year} 年徽章</h3>
        <span className="tiny num">已点亮 {unlockedBadgeCount} / {BADGES.length}</span>
      </div>
      <div className="card" style={{ padding: '14px 12px 12px' }} data-testid="profile-badge-wall">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {BADGES.map(badge => {
            const unlocked = unlockedBadgeSet.has(badge.id);
            return (
              <button
                key={badge.id}
                type="button"
                onClick={() => setBadgeDetail(badge)}
                aria-label={badge.name + (unlocked ? '，已解锁' : '，未解锁') + '，点击查看详情'}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '12px 4px 10px', borderRadius: 16, minWidth: 0, background: unlocked ? 'linear-gradient(160deg, var(--card-solid), var(--surface-muted))' : 'var(--surface-muted)', border: unlocked ? '1px solid var(--border-strong)' : '1px solid transparent', opacity: unlocked ? 1 : 0.8 }}
              >
                <BadgeMedallion badgeId={badge.id} unlocked={unlocked} size={50} />
                <span style={{ fontSize: 12.5, fontWeight: 700, color: unlocked ? 'var(--text)' : 'var(--text-3)', textAlign: 'center', lineHeight: 1.3 }}>{badge.name}</span>
                <span style={{ fontSize: 10.5, fontWeight: 600, color: unlocked ? 'var(--green)' : 'var(--text-3)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  {unlocked ? <><Check size={11} /> 已解锁</> : <><Lock size={10} /> 未解锁</>}
                </span>
              </button>
            );
          })}
        </div>
        <div className="tiny" style={{ marginTop: 10, lineHeight: 1.55, textAlign: 'center' }}>
          {seasonMode ? '按火锅季口径统计' : '按自然年记录统计'} · 点击徽章查看解锁条件
        </div>
      </div>

      {/* 7. 数据管理与分享 */}
      <div className="section-header">
        <h3 className="section-title">数据管理与分享</h3>
        <span className="tiny">数据都在本机，记得常备份</span>
      </div>
      <div className="ios-group" data-testid="profile-data-group">
        <DataRow
          icon={<ImageIcon size={17} />}
          title="生成年报分享图"
          sub="把这个年份的热气腾腾，做成一张可保存分享的长图"
          trailing={shareLoading ? '生成中…' : undefined}
          onClick={() => { void handleGenerateShare(); }}
          disabled={shareLoading}
          testId="profile-share-btn"
        />
        <DataRow
          icon={<FileJson size={17} />}
          title="导出 JSON 全量备份"
          sub="记录、目标、蘸料、设置与照片，一份文件全带走"
          onClick={() => { void handleExportJson(); }}
          testId="profile-export-json"
        />
        <DataRow
          icon={<FileSpreadsheet size={17} />}
          title="导出 CSV 账单表格"
          sub="正式记录导出为表格，可用 Excel / Numbers 打开"
          onClick={handleExportCsv}
          testId="profile-export-csv"
        />
        <DataRow
          icon={<Upload size={17} />}
          title={importing ? '正在导入备份…' : '导入备份恢复数据'}
          sub="读取 .json 备份，可选择合并导入或覆盖恢复"
          onClick={() => { if (!importing) fileInputRef.current?.click(); }}
          disabled={importing}
          testId="profile-import-btn"
        />
        {!previewingSample && (
          <DataRow
            icon={<Eye size={17} />}
            tone="muted"
            title={sampleBusy ? '正在载入示例…' : '载入年度示例数据'}
            sub={'用 ' + year + ' 年示例账本预览完整效果，示例记录带「示例」角标'}
            onClick={() => { void handleEnableSample(); }}
            disabled={sampleBusy}
            testId="profile-load-sample"
          />
        )}
        {previewingSample && (
          <DataRow
            icon={<X size={17} />}
            tone="muted"
            title="退出示例预览"
            sub="保留示例数据但不再计入统计，直到清除或重新载入"
            onClick={() => disableSamplePreview()}
            testId="profile-exit-sample"
          />
        )}
        {hasSampleRecords && (
          <DataRow
            icon={<Trash2 size={17} />}
            tone="danger"
            title="清除全部示例记录"
            sub={'当前共 ' + sampleCount + ' 条示例数据，仅用于预览，随时可以清掉'}
            onClick={() => { void handleClearSample(); }}
            disabled={sampleBusy}
            testId="profile-clear-sample"
          />
        )}
        <DataRow
          icon={<Trash2 size={17} />}
          tone="danger"
          danger
          title={clearing ? '正在清空全部记录…' : '清空全部记录'}
          sub={'删除全部 ' + records.length + ' 条记录与照片，不可恢复，建议先备份'}
          onClick={requestClearAll}
          disabled={clearing || importing}
          testId="profile-clear-all"
        />
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        data-testid="profile-import-input"
        onChange={(e) => { void handleFileChange(e); }}
        style={{ display: 'none' }}
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* 8. 外观与系统设置 */}
      <div className="section-header">
        <h3 className="section-title">外观与系统设置</h3>
      </div>
      <div className="ios-group">
        <div style={{ padding: '13px 16px 14px' }}>
          <div className="flex gap8" style={{ marginBottom: 10 }}>
            <span aria-hidden="true" style={{ color: 'var(--brand)', display: 'inline-flex' }}><Palette size={16} /></span>
            <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>外观主题</span>
            <span className="tiny" style={{ marginLeft: 'auto' }}>当前：{THEME_LABELS[theme]}</span>
          </div>
          <div className="seg-control" role="radiogroup" aria-label="外观主题">
            {THEME_OPTIONS.map(opt => {
              const Icon = opt.Icon;
              const active = theme === opt.id;
              return (
                <button key={opt.id} type="button" role="radio" aria-checked={active} className={'seg-btn' + (active ? ' active' : '')} onClick={() => { if (!active) void setTheme(opt.id); }}>
                  <Icon size={14} /> {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <button type="button" className="ios-row ios-row-tappable" aria-expanded={installOpen} onClick={() => setInstallOpen(v => !v)} data-testid="profile-install-toggle">
          <span className="flex gap12" style={{ flex: 1, minWidth: 0 }}>
            <IconTile tone="brand" size={34}><Smartphone size={17} /></IconTile>
            <span style={{ flex: 1, minWidth: 0, display: 'block' }}>
              <span className="ios-row-label" style={{ display: 'block' }}>添加到主屏幕</span>
              <span className="ios-row-sub" style={{ display: 'block', lineHeight: 1.45 }}>iPhone / iPad 安装引导，像原生 App 一样全屏使用</span>
            </span>
          </span>
          <ChevronDown size={18} color="var(--text-3)" style={{ flexShrink: 0, transform: installOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
        </button>
        {installOpen && (
          <div style={{ padding: '14px 16px 16px', background: 'var(--surface-muted)', borderBottom: '0.5px solid var(--border)' }} data-testid="profile-install-guide">
            <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
              <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span className="num" style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--brand)', color: '#fff', fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>1</span>
                <span style={{ fontSize: 13.5, color: 'var(--text)', lineHeight: 1.6, minWidth: 0 }}>用 iPhone Safari 打开本页面</span>
              </li>
              <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span className="num" style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--brand)', color: '#fff', fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>2</span>
                <span style={{ fontSize: 13.5, color: 'var(--text)', lineHeight: 1.6, minWidth: 0 }}>点击底部中间的「分享」按钮（<span style={{ display: 'inline-flex', verticalAlign: '-3px', color: 'var(--brand)' }}><Share size={15} /></span> 方框向上箭头图标）</span>
              </li>
              <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span className="num" style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--brand)', color: '#fff', fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>3</span>
                <span style={{ fontSize: 13.5, color: 'var(--text)', lineHeight: 1.6, minWidth: 0 }}>向下滑动选择「添加到主屏幕」</span>
              </li>
              <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span className="num" style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--brand)', color: '#fff', fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>4</span>
                <span style={{ fontSize: 13.5, color: 'var(--text)', lineHeight: 1.6, minWidth: 0 }}>点右上角「添加」，即可像原生 App 一样全屏使用</span>
              </li>
            </ol>
            <div className="tiny" style={{ marginTop: 12, lineHeight: 1.6 }}>安卓或电脑浏览器：打开浏览器菜单，选择「安装应用」或「添加到主屏幕」。</div>
          </div>
        )}

        <div className="ios-row">
          <div className="flex gap12" style={{ minWidth: 0 }}>
            <IconTile tone="muted" size={34}><Info size={17} /></IconTile>
            <div style={{ minWidth: 0 }}>
              <div className="ios-row-label">关于锅记</div>
              <div className="ios-row-sub">锅记 HotpotLog · 年度火锅食用记录与统计</div>
            </div>
          </div>
          <span className="ios-row-value num" style={{ fontSize: 13.5, flexShrink: 0 }}>v1.0</span>
        </div>
        <div className="ios-row" style={{ alignItems: 'flex-start' }}>
          <div className="flex gap12" style={{ minWidth: 0, alignItems: 'flex-start' }}>
            <IconTile tone="green" size={34}><Shield size={17} /></IconTile>
            <div style={{ minWidth: 0 }}>
              <div className="ios-row-label">数据存储</div>
              <div className="ios-row-sub" style={{ lineHeight: 1.6, marginTop: 3 }}>数据仅保存在本机浏览器 IndexedDB 中，清除浏览器数据前请先导出备份。</div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ textAlign: 'center', marginTop: 26, paddingBottom: 6 }}>
        <HotpotIllustration size={66} variant="red" />
        <div className="tiny" style={{ marginTop: 4 }}>锅记 HotpotLog v1.0 · 好好吃饭，认真生活</div>
      </div>

      {/* ===== 弹窗与确认面板 ===== */}
      <QwenSettingsSheet open={aiSheetOpen} onClose={() => setAiSheetOpen(false)} />
      <GoalEditorSheet open={goalSheetOpen} onClose={() => setGoalSheetOpen(false)} year={year} />
      <SauceManagerSheet open={sauceSheetOpen} onClose={() => setSauceSheetOpen(false)} />

      <ActionSheet
        open={yearSheetOpen}
        title="切换统计年份"
        message="看板、年度洞察与徽章将按所选年份统计"
        actions={yearOptions.map(y => ({
          label: y === year ? y + ' 年（当前）' : y + ' 年',
          onClick: () => { void setSelectedYear(y); },
        }))}
        onCancel={() => setYearSheetOpen(false)}
      />

      <Sheet open={Boolean(badgeDetail)} onClose={() => setBadgeDetail(null)} title="成就徽章">
        {badgeDetail && (
          <div style={{ textAlign: 'center', padding: '8px 4px 4px' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <BadgeMedallion badgeId={badgeDetail.id} unlocked={activeBadgeUnlocked} size={96} />
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)', marginTop: 14 }}>{badgeDetail.name}</div>
            <div style={{ fontSize: 14, color: 'var(--text-2)', marginTop: 6, lineHeight: 1.6 }}>{badgeDetail.desc}</div>
            <div className="mt12">
              <span className="pill" style={{ background: activeBadgeUnlocked ? 'var(--green-soft)' : 'var(--surface-muted)', color: activeBadgeUnlocked ? 'var(--green)' : 'var(--text-3)' }}>
                {activeBadgeUnlocked ? <><Check size={13} /> {year} 年已解锁</> : <><Lock size={12} /> 尚未解锁</>}
              </span>
            </div>
            <div className="tiny" style={{ marginTop: 12, lineHeight: 1.65 }}>
              {activeBadgeUnlocked
                ? '这份热爱已收入你的年度火锅手账。'
                : '完成条件后，记下一锅就会自动点亮（按 ' + year + ' 年' + (seasonMode ? '火锅季' : '自然年') + '记录统计）。'}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={shareOpen} onClose={closeShareSheet} title={year + ' 年火锅年报'}>
        {shareLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '38px 0 30px', textAlign: 'center' }}>
            <Spinner size={36} />
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>正在熬制你的年度年报…</div>
              <div className="tiny" style={{ marginTop: 5 }}>把这一年的热气腾腾，画成一张可以分享的长图</div>
            </div>
          </div>
        ) : shareError ? (
          <div style={{ textAlign: 'center', padding: '26px 6px 10px' }}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(217,48,37,0.08)', color: '#D93025', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <X size={24} />
            </div>
            <div style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text)', marginTop: 12 }}>年报生成失败了</div>
            <div className="tiny" style={{ marginTop: 6, lineHeight: 1.6, wordBreak: 'break-word' }}>{shareError}</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => setShareOpen(false)}>关闭</button>
              <button type="button" className="btn-primary" style={{ flex: 1.4 }} onClick={() => { void handleGenerateShare(); }}><RotateCcw size={16} /> 重新生成</button>
            </div>
          </div>
        ) : shareDataUrl ? (
          <div>
            <img src={shareDataUrl} alt={year + ' 年火锅年报'} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 16, border: '1px solid var(--border)', background: 'var(--card-solid)' }} />
            <div className="tiny" style={{ marginTop: 10, lineHeight: 1.6, textAlign: 'center' }}>长按图片可存进相册；若未自动保存，请长按图片选择「存储到照片」。</div>
            <a className="btn-primary" href={shareDataUrl} download={year + '火锅年报.png'} style={{ width: '100%', marginTop: 14, textDecoration: 'none' }}>
              <Download size={18} /> 保存图片
            </a>
            <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
              <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={closeShareSheet}>关闭</button>
              <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => { void handleGenerateShare(); }}><RotateCcw size={15} /> 重新生成</button>
            </div>
          </div>
        ) : null}
      </Sheet>

      <ActionSheet
        open={importModeSheetOpen}
        title="导入备份"
        message={importFileName ? '已读取备份文件「' + importFileName + '」，请选择导入方式。' : '请选择导入方式。'}
        actions={[
          { label: '合并导入（保留现有记录）', onClick: () => { void runImport('merge', pendingImportSnapshot); } },
          { label: '覆盖恢复（清空当前记录后导入）', destructive: true, onClick: () => { replaceTargetRef.current = pendingImportSnapshot; setReplaceConfirmOpen(true); } },
        ]}
        onCancel={() => { pendingImportRef.current = null; setImportFileName(''); setImportModeSheetOpen(false); }}
      />

      <ActionSheet
        open={replaceConfirmOpen}
        title="确认覆盖恢复？"
        message="将清空本机当前全部记录、照片和示例数据，再用备份中的内容覆盖。此操作不可恢复，建议先导出 JSON 备份。"
        actions={[{ label: '确认覆盖恢复', destructive: true, onClick: () => { void runImport('replace', replaceTarget); } }]}
        onCancel={() => { replaceTargetRef.current = null; setReplaceConfirmOpen(false); }}
      />

      <ActionSheet
        open={clearStage > 0}
        title={clearStage === 1 ? '清空全部记录？' : '再确认一次：不可恢复'}
        message={clearStage === 1
          ? '将删除本机所有火锅记录、照片与示例数据（年度目标、蘸料配方和设置保留）。建议先导出 JSON 备份，此操作不可恢复。'
          : '所有记录与照片会被永久删除，无法找回。确定还要继续清空吗？'}
        actions={[clearStage === 1
          ? { label: '继续清空', destructive: true, onClick: () => setClearStage(2) }
          : { label: clearing ? '正在清空…' : '确认清空全部记录', destructive: true, onClick: () => { if (!clearing) void runClearAll(); } }]}
        onCancel={() => { if (!clearing || clearStage !== 2) setClearStage(0); }}
      />
    </div>
  );
}
