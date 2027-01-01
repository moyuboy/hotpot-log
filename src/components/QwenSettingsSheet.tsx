import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Check, CheckCircle2, ChevronDown, ChevronUp, Eye, EyeOff, KeyRound,
  Loader2, ShieldCheck, SlidersHorizontal, Sparkles, Wifi,
} from 'lucide-react';
import { Sheet, Toggle } from './Overlay';
import { useAppStore } from '../store/useAppStore';
import { DEFAULT_QWEN_BASE_URL, DEFAULT_QWEN_MODEL, QWEN_MODEL_OPTIONS } from '../services/qwen';
import { testQwenConnection } from '../data/qwenConnect';
import type { AiSettings } from '../domain/types';

const SPIN_CSS = '@keyframes hotpotSpin { to { transform: rotate(360deg); } } .hotpot-spin { animation: hotpotSpin 0.9s linear infinite; }';

const CODE_STYLE: React.CSSProperties = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '0.92em',
  padding: '1px 4px',
  borderRadius: 5,
  background: 'var(--surface-muted)',
  color: 'var(--text)',
};

type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'ok'; message: string }
  | { status: 'error'; message: string };

function FieldLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-2)' }}>{children}</span>
      {right}
    </div>
  );
}

function GroupTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ margin: '18px 2px 8px', fontSize: 15, fontWeight: 800, letterSpacing: -0.2, color: 'var(--text)' }}>
      {children}
    </div>
  );
}

export function QwenSettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const updateAiSettings = useAppStore(s => s.updateAiSettings);
  const showToast = useAppStore(s => s.showToast);

  const [draft, setDraft] = useState<AiSettings>(() => useAppStore.getState().settings.ai);
  const [showKey, setShowKey] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [testState, setTestState] = useState<TestState>({ status: 'idle' });
  const [saving, setSaving] = useState(false);
  const testSeqRef = useRef(0);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open === prevOpenRef.current) return;
    prevOpenRef.current = open;
    testSeqRef.current++;
    if (!open) return;
    setDraft(useAppStore.getState().settings.ai);
    setShowKey(false);
    setAdvancedOpen(false);
    setTestState({ status: 'idle' });
    setSaving(false);
  }, [open]);

  const patch = (p: Partial<AiSettings>) => {
    setDraft(prev => ({ ...prev, ...p }));
    setTestState(prev => (prev.status === 'idle' ? prev : { status: 'idle' }));
  };

  const isPresetModel = QWEN_MODEL_OPTIONS.some(o => o.id === draft.model);
  const customModel = isPresetModel ? '' : draft.model;
  const isCustomBaseUrl = draft.baseUrl.trim() !== '' && draft.baseUrl.trim() !== DEFAULT_QWEN_BASE_URL;

  const normalizeDraft = (): AiSettings => {
    const model = (draft.model || '').trim() || DEFAULT_QWEN_MODEL;
    const baseUrl = (draft.baseUrl || '').trim() || DEFAULT_QWEN_BASE_URL;
    return { ...draft, apiKey: (draft.apiKey || '').trim(), model, baseUrl };
  };

  const handleClose = () => {
    testSeqRef.current++;
    onClose();
  };

  const handleTest = async () => {
    if (testState.status === 'testing') return;
    const seq = ++testSeqRef.current;
    setTestState({ status: 'testing' });
    try {
      const result = await testQwenConnection(normalizeDraft());
      if (seq !== testSeqRef.current) return;
      setTestState(result.ok ? { status: 'ok', message: result.message } : { status: 'error', message: result.message });
    } catch (err) {
      if (seq !== testSeqRef.current) return;
      setTestState({ status: 'error', message: err instanceof Error ? err.message : '连接测试失败，请稍后重试' });
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateAiSettings(normalizeDraft());
      showToast('AI 识图设置已保存', 'success');
      onClose();
    } catch (err) {
      setSaving(false);
      showToast(err instanceof Error ? '保存失败：' + err.message : '保存 AI 设置失败，请重试', 'error');
    }
  };

  const testing = testState.status === 'testing';

  return (
    <>
      <style>{SPIN_CSS}</style>
      <Sheet
        open={open}
        onClose={handleClose}
        title="AI 识图设置"
        left={
          <button type="button" onClick={handleClose} style={{ minHeight: 44, padding: '0 4px', color: 'var(--text-2)', fontSize: 15, fontWeight: 600 }}>
            取消
          </button>
        }
        right={
          <button
            type="button"
            data-testid="qwen-settings-save"
            onClick={() => { void handleSave(); }}
            disabled={saving}
            style={{ minHeight: 44, padding: '0 4px', color: 'var(--brand)', fontSize: 16, fontWeight: 800 }}
          >
            {saving ? '保存中' : '保存'}
          </button>
        }
      >
        {/* 简介 */}
        <div style={{ borderRadius: 18, padding: '13px 14px', background: 'linear-gradient(135deg, var(--brand-soft), var(--surface-muted))', border: '1px solid var(--brand-soft-strong)' }}>
          <div className="flex gap8" style={{ alignItems: 'flex-start' }}>
            <div style={{ width: 34, height: 34, borderRadius: 11, background: 'linear-gradient(145deg, var(--orange), var(--brand))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 4px 12px var(--brand-soft-strong)' }}>
              <Sparkles size={18} color="#fff" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)', letterSpacing: -0.2 }}>通义千问 · 多模态识图</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-2)', lineHeight: 1.6, marginTop: 3 }}>
                使用阿里云百炼通义千问视觉大模型识别火锅照片与小票，自动预填店名、锅底、涮菜和账单金额。
              </div>
            </div>
          </div>
        </div>

        {/* API Key */}
        <GroupTitle>百炼 API Key</GroupTitle>
        <div className="card" style={{ padding: 14 }}>
          <FieldLabel right={<span className="tiny">仅存本机</span>}>API Key</FieldLabel>
          <div style={{ position: 'relative' }}>
            <input
              type={showKey ? 'text' : 'password'}
              className="input"
              data-testid="qwen-api-key-input"
              value={draft.apiKey}
              onChange={e => patch({ apiKey: e.target.value })}
              placeholder="sk-xxxxxxxx"
              aria-label="百炼 API Key"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              style={{ minHeight: 46, paddingRight: 52, fontSize: showKey ? 16 : 15 }}
            />
            <button
              type="button"
              onClick={() => setShowKey(v => !v)}
              aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
              title={showKey ? '隐藏 Key' : '显示 Key'}
              style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', width: 42, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)', borderRadius: 10 }}
            >
              {showKey ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5, fontSize: 11.5, color: 'var(--text-3)', lineHeight: 1.6, marginTop: 7 }}>
            <ShieldCheck size={13} color="var(--green)" style={{ marginTop: 2, flexShrink: 0 }} />
            <span>Key 仅保存在本机浏览器 IndexedDB 中，不会写入导出备份；调用识图时，照片与 Key 会发送给阿里云百炼（自建同源代理模式下经你的服务器转发）。</span>
          </div>
          {draft.useProxy && !draft.apiKey.trim() && (
            <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 10, background: 'var(--green-soft)', fontSize: 12, color: 'var(--text-2)', lineHeight: 1.6 }}>
              留空也可以：同源代理会尝试使用服务端环境变量 <code style={CODE_STYLE}>DASHSCOPE_API_KEY</code>。若页面部署在 GitHub Pages 等纯静态托管，请填写 API Key，保存后会自动改用浏览器直连百炼。
            </div>
          )}
          {!draft.useProxy && !draft.apiKey.trim() && (
            <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 10, background: 'var(--brand-soft)', fontSize: 12, color: 'var(--text-2)', lineHeight: 1.6 }}>
              直连模式（GitHub Pages 静态版默认）需要填写 API Key；本地开发也可以开启下方「使用同源代理」。
            </div>
          )}
        </div>

        {/* 模型 */}
        <GroupTitle>识别模型</GroupTitle>
        <div className="card" style={{ padding: 14 }}>
          <div className="chip-row" role="radiogroup" aria-label="识别模型">
            {QWEN_MODEL_OPTIONS.map(opt => {
              const active = draft.model === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={'qwen-model-' + opt.id}
                  className={active ? 'chip active' : 'chip'}
                  onClick={() => patch({ model: opt.id })}
                  style={{ minHeight: 38 }}
                >
                  {active && <Check size={12} />} {opt.label}
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 11 }}>
            <FieldLabel>自定义模型（可选，填了就覆盖上面的选择）</FieldLabel>
            <input
              type="text"
              className="input"
              value={customModel}
              onChange={e => patch({ model: e.target.value })}
              onBlur={() => { if (!draft.model.trim()) patch({ model: DEFAULT_QWEN_MODEL }); }}
              placeholder={'默认 ' + DEFAULT_QWEN_MODEL + '，如 qwen3-vl-plus'}
              aria-label="自定义模型名称"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              style={{ minHeight: 44 }}
            />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-2)', lineHeight: 1.65, marginTop: 9 }}>
            qwen-vl-plus 性价比高，日常火锅照片够用；qwen-vl-max 识别复杂小票更准；qwen3-vl-plus 为新一代多模态模型，文字与细节理解更强。
          </div>
        </div>

        {/* 连接方式 */}
        <GroupTitle>识别方式</GroupTitle>
        <div className="ios-group">
          <div className="ios-row" style={{ alignItems: 'flex-start', paddingTop: 13, paddingBottom: 13 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ios-row-label">使用同源代理（本地/自建服务推荐）</div>
              <div className="ios-row-sub" style={{ lineHeight: 1.55, marginTop: 3 }}>
                通过本地/部署服务器的 /api/qwen 接口转发，避免浏览器跨域 (CORS) 限制；支持服务端配置 DASHSCOPE_API_KEY 环境变量。GitHub Pages 等纯静态站点没有后端，会自动改用浏览器直连百炼。
              </div>
            </div>
            <div style={{ paddingTop: 1 }}>
              <Toggle checked={draft.useProxy} onChange={v => patch({ useProxy: v })} label="使用同源代理" />
            </div>
          </div>
          <div className="ios-row" style={{ alignItems: 'flex-start', paddingTop: 13, paddingBottom: 13 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ios-row-label">选图后自动开始 AI 识别</div>
              <div className="ios-row-sub" style={{ lineHeight: 1.55, marginTop: 3 }}>
                开启后选完照片立即调用千问；关闭后需要手动点「开始 AI 识别」。
              </div>
            </div>
            <div style={{ paddingTop: 1 }}>
              <Toggle checked={draft.autoRecognize} onChange={v => patch({ autoRecognize: v })} label="选图后自动开始 AI 识别" />
            </div>
          </div>
        </div>
        {!draft.useProxy && (
          <div className="tiny" style={{ marginTop: 7, lineHeight: 1.6, padding: '0 2px' }}>
            直连模式由浏览器直接请求百炼接口，需要有效的 API Key；若遇到跨域或网络失败，请重新开启同源代理。
          </div>
        )}

        {/* 高级设置 */}
        <div className="card" style={{ padding: 0, overflow: 'hidden', marginTop: 14 }}>
          <button
            type="button"
            onClick={() => setAdvancedOpen(v => !v)}
            aria-expanded={advancedOpen}
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '13px 14px', minHeight: 50, textAlign: 'left' }}
          >
            <span className="flex gap8">
              <SlidersHorizontal size={15} color="var(--brand)" />
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>高级设置 · 接口地址</span>
            </span>
            {advancedOpen ? <ChevronUp size={16} color="var(--text-3)" /> : <ChevronDown size={16} color="var(--text-3)" />}
          </button>
          {advancedOpen && (
            <div style={{ padding: '0 14px 14px' }}>
              <FieldLabel right={isCustomBaseUrl ? (
                <button type="button" onClick={() => patch({ baseUrl: DEFAULT_QWEN_BASE_URL })} style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand)', minHeight: 28, padding: '0 2px' }}>
                  恢复默认
                </button>
              ) : undefined}>接口 Base URL</FieldLabel>
              <input
                type="url"
                className="input"
                value={draft.baseUrl}
                onChange={e => patch({ baseUrl: e.target.value })}
                placeholder={DEFAULT_QWEN_BASE_URL}
                aria-label="接口 Base URL"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                inputMode="url"
                style={{ minHeight: 44, fontSize: 14 }}
              />
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', lineHeight: 1.6, marginTop: 6 }}>
                默认 {DEFAULT_QWEN_BASE_URL}，一般无需修改。同源代理仅支持百炼官方 HTTPS 域名（dashscope.aliyuncs.com 等）；自定义接口地址请关闭「使用同源代理」后由浏览器直连。
              </div>
            </div>
          )}
        </div>

        {/* 测试连接 */}
        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            data-testid="qwen-test-btn"
            className="btn-outline"
            style={{ width: '100%', minHeight: 48 }}
            onClick={() => { void handleTest(); }}
            disabled={testing}
          >
            {testing ? <Loader2 size={17} className="hotpot-spin" /> : <Wifi size={16} />}
            {testing ? '正在测试连接…' : '测试连接'}
          </button>
          <div aria-live="polite">
            {testState.status === 'ok' && (
              <div role="status" style={{ marginTop: 9, display: 'flex', alignItems: 'flex-start', gap: 7, padding: '9px 12px', borderRadius: 12, background: 'var(--green-soft)', fontSize: 12.5, lineHeight: 1.55 }}>
                <CheckCircle2 size={15} color="var(--green)" style={{ marginTop: 1, flexShrink: 0 }} />
                <span style={{ color: 'var(--text)' }}><strong style={{ color: 'var(--green)' }}>连接成功</strong> · {testState.message}</span>
              </div>
            )}
            {testState.status === 'error' && (
              <div role="alert" style={{ marginTop: 9, display: 'flex', alignItems: 'flex-start', gap: 7, padding: '9px 12px', borderRadius: 12, background: 'var(--brand-soft)', border: '1px solid var(--brand-soft-strong)', fontSize: 12.5, lineHeight: 1.55 }}>
                <AlertCircle size={15} color="var(--brand)" style={{ marginTop: 1, flexShrink: 0 }} />
                <span style={{ color: 'var(--text)' }}><strong style={{ color: 'var(--brand)' }}>连接失败</strong> · {testState.message}</span>
              </div>
            )}
          </div>
          <div className="tiny" style={{ marginTop: 7, lineHeight: 1.6 }}>
            测试只发送一条极简文本请求验证 Key 与网络，不读取照片，也不会产生图片识别费用。
          </div>
        </div>

        {/* 获取 Key 提示 */}
        <div style={{ marginTop: 14, borderRadius: 16, padding: '12px 14px', background: 'var(--surface-muted)', border: '1px solid var(--border)' }}>
          <div className="flex gap8" style={{ marginBottom: 5 }}>
            <KeyRound size={14} color="var(--brand)" />
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>还没有 API Key？</span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-2)', lineHeight: 1.65 }}>
            前往 <a href="https://bailian.console.aliyun.com/" target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700 }}>阿里云百炼控制台</a> → API-KEY 管理 开通获取（新用户通常有免费额度）。
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-3)', lineHeight: 1.6, marginTop: 6 }}>
            识别结果仅供参考，金额、店名等重要信息请以实际为准。
          </div>
        </div>
        <div style={{ height: 4 }} />
      </Sheet>
    </>
  );
}
