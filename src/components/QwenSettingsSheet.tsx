import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, ExternalLink, Eye, EyeOff, KeyRound, Loader2, Sparkles } from 'lucide-react';
import { Sheet, Toggle } from './Overlay';
import { useAppStore } from '../store/useAppStore';
import { testQwenConnection } from '../data/qwenConnect';
import {
  VISION_PROVIDERS, getProviderPreset, normalizeAiSettings, validateAiSettings,
} from '../services/qwen';
import type { AiSettings, VisionProviderId } from '../domain/types';

const FIELD_LABEL = { display: 'block', fontSize: 13.5, fontWeight: 700, color: 'var(--text)' } as const;

export function QwenSettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ai = useAppStore(s => s.settings.ai);
  const updateAiSettings = useAppStore(s => s.updateAiSettings);
  const showToast = useAppStore(s => s.showToast);

  const [draft, setDraft] = useState<AiSettings>(() => normalizeAiSettings(ai));
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [saveError, setSaveError] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(normalizeAiSettings(useAppStore.getState().settings.ai));
    setShowKey(false); setTesting(false); setSaving(false); setTestResult(null); setSaveError(''); setAdvancedOpen(false);
  }, [open]);

  const preset = getProviderPreset(draft.provider);
  const effectiveBaseUrl = draft.baseUrl.trim() || preset.baseUrl;
  const effectiveModel = draft.model.trim() || preset.model;
  const validationError = validateAiSettings({ provider: draft.provider, apiKey: draft.apiKey, model: effectiveModel, baseUrl: effectiveBaseUrl });

  const patch = (p: Partial<AiSettings>) => {
    setDraft(prev => ({ ...prev, ...p }));
    setTestResult(null); setSaveError('');
  };

  const switchProvider = (id: VisionProviderId) => {
    if (id === draft.provider) return;
    const p = getProviderPreset(id);
    setDraft(prev => ({ ...prev, provider: id, apiKey: '', model: p.model, baseUrl: p.baseUrl, useProxy: false }));
    setShowKey(false); setTestResult(null); setSaveError(''); setAdvancedOpen(false);
  };

  const normalized = (): AiSettings => ({
    provider: draft.provider, apiKey: draft.apiKey.trim(), model: effectiveModel, baseUrl: effectiveBaseUrl, useProxy: false, autoRecognize: draft.autoRecognize,
  });

  const handleTest = async () => {
    if (testing) return;
    if (validationError) { setTestResult({ ok: false, message: validationError }); return; }
    setTesting(true); setTestResult(null);
    try { const result = await testQwenConnection(normalized()); setTestResult(result); }
    finally { setTesting(false); }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    if (validationError) { setSaveError(validationError); showToast(validationError, 'error'); return; }
    setSaving(true);
    try { await updateAiSettings(normalized()); showToast('AI 识图设置已保存', 'success'); onClose(); }
    catch (err) { const message = err instanceof Error ? err.message : '保存失败，请稍后再试'; setSaveError(message); showToast(message, 'error'); }
    finally { setSaving(false); }
  };

  return (
    <Sheet
      open={open}
      onClose={() => { if (!saving && !testing) onClose(); }}
      title="AI 识图设置"
      right={
        <button type="submit" form="ai-settings-form" data-testid="qwen-settings-save" className="btn-primary" disabled={saving}
          style={{ minHeight: 36, padding: '0 16px', fontSize: 15, boxShadow: 'none' }}>
          {saving ? '保存中…' : '保存'}
        </button>
      }
    >
      <form id="ai-settings-form" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ padding: 14, background: 'linear-gradient(135deg, var(--brand-soft), var(--card-solid) 65%)', border: '1px solid var(--brand-soft-strong)' }}>
          <div className="flex gap8" style={{ alignItems: 'flex-start' }}>
            <Sparkles size={17} color="var(--brand)" style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>拍张火锅照，AI 帮你填好记录</div>
              <div className="tiny" style={{ marginTop: 4, lineHeight: 1.6, fontSize: 12 }}>
                支持 OpenRouter（默认免费视觉模型）、阿里云百炼通义千问、OpenAI、智谱 GLM、豆包及任意 OpenAI 兼容接口。
              </div>
            </div>
          </div>
        </div>
        <section>
          <label style={FIELD_LABEL}>识图服务商</label>
          <div className="chip-row" style={{ marginTop: 8, gap: 7 }}>
            {VISION_PROVIDERS.map(p => {
              const active = draft.provider === p.id;
              return (
                <button key={p.id} type="button" className={active ? 'chip active' : 'chip'} aria-pressed={active}
                  data-testid={'vision-provider-' + p.id} onClick={() => switchProvider(p.id)} style={{ fontSize: 12.5, padding: '7px 11px' }}>
                  {p.label}
                </button>
              );
            })}
          </div>
          {preset.note && <div className="tiny" style={{ marginTop: 8, lineHeight: 1.6, fontSize: 12 }}>{preset.note}</div>}
        </section>
        <section>
          <label htmlFor="vision-api-key" style={FIELD_LABEL}>API Key（{preset.label.split(' · ')[0]}）</label>
          <div style={{ position: 'relative', marginTop: 8 }}>
            <KeyRound size={15} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)', pointerEvents: 'none' }} />
            <input
              id="vision-api-key" data-testid="qwen-api-key-input" className="input" type={showKey ? 'text' : 'password'}
              autoComplete="off" autoCapitalize="off" spellCheck={false} value={draft.apiKey}
              onChange={e => patch({ apiKey: e.target.value })}
              placeholder={draft.provider === 'openrouter' ? 'sk-or-v1-…' : draft.provider === 'qwen' ? 'sk-…（北京地域按量计费 Key）' : draft.provider === 'local' || draft.provider === 'custom' ? '可留空（视网关要求）' : '粘贴对应服务商的 API Key'}
              aria-label="API Key" style={{ height: 50, paddingLeft: 38, paddingRight: 46, fontWeight: 600 }}
            />
            <button type="button" onClick={() => setShowKey(v => !v)} aria-label={showKey ? '隐藏 Key' : '显示 Key'}
              style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', width: 38, height: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-2)' }}>
              {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          <div className="flex between" style={{ gap: 8, marginTop: 7, flexWrap: 'wrap' }}>
            <span className="tiny" style={{ fontSize: 11.5, lineHeight: 1.5, flex: 1, minWidth: 180 }}>
              Key 仅保存在本机浏览器 IndexedDB，不会写入导出备份；识图时照片与 Key 会直接发送给你选择的服务商。
            </span>
            {preset.keyUrl && (
              <a href={preset.keyUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>
                {preset.keyLinkLabel || '获取 Key'} <ExternalLink size={12} />
              </a>
            )}
          </div>
          {draft.provider === 'qwen' && draft.apiKey.trim().startsWith('sk-sp-') && (
            <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 10, background: 'var(--surface-muted)', fontSize: 12, color: 'var(--text-2)', lineHeight: 1.6 }}>
              套餐 Key（sk-sp-…）不能用于默认北京公共地址，请展开下方「高级设置」填写订阅控制台显示的专属 OpenAI 兼容地址和支持图片的模型。
            </div>
          )}
        </section>
        <section>
          <label htmlFor="vision-model" style={FIELD_LABEL}>识别模型</label>
          {preset.models.length > 0 && (
            <div className="chip-row" style={{ marginTop: 8, gap: 7 }}>
              {preset.models.map(opt => {
                const active = effectiveModel === opt.id;
                return (
                  <button key={opt.id} type="button" data-testid={'qwen-model-' + opt.id} className={active ? 'chip active' : 'chip'} aria-pressed={active} onClick={() => patch({ model: opt.id })} style={{ fontSize: 12, padding: '6px 10px' }}>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
          <input id="vision-model" className="input" type="text" autoComplete="off" autoCapitalize="off" spellCheck={false}
            value={draft.model} onChange={e => patch({ model: e.target.value })}
            placeholder={preset.model || (draft.provider === 'doubao' ? '填写视觉推理接入点 ID（ep-…）' : '填写模型名称')}
            aria-label="识别模型名称" style={{ marginTop: 8, height: 46, fontWeight: 600 }} />
          <div className="tiny" style={{ marginTop: 6, fontSize: 11.5, lineHeight: 1.55 }}>
            {draft.provider === 'openrouter' && '免费模型会轮换；当前模型不可用时，可改选上面的备用免费模型或填 openrouter/free。'}
            {draft.provider === 'qwen' && '默认 qwen3.6-plus（支持图片输入，识图时自动关闭思考模式 enable_thinking=false）。qwen-vl-plus 已下线。'}
            {draft.provider === 'doubao' && '模型名称填写火山方舟控制台创建的视觉推理接入点 ID（ep-…）。'}
            {draft.provider === 'local' && '填写本机或自建网关提供的视觉模型名称。'}
            {draft.provider === 'custom' && '填写接口支持的视觉模型名称或接入点 ID。'}
            {(draft.provider === 'openai' || draft.provider === 'zhipu') && '可手动修改为账号可用的其他视觉模型名称。'}
          </div>
        </section>
        <div className="ios-group">
          <div className="ios-row" style={{ alignItems: 'flex-start', paddingTop: 13, paddingBottom: 13 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ios-row-label">选图后自动开始 AI 识别</div>
              <div className="ios-row-sub" style={{ lineHeight: 1.55, marginTop: 3 }}>开启后选完照片立即调用视觉模型；关闭后需要手动点「开始 AI 识别」。</div>
            </div>
            <div style={{ paddingTop: 1 }}><Toggle checked={draft.autoRecognize} onChange={v => patch({ autoRecognize: v })} label="选图后自动开始 AI 识别" /></div>
          </div>
        </div>
        <div>
          <button type="button" onClick={() => setAdvancedOpen(v => !v)} aria-expanded={advancedOpen}
            style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 40, fontSize: 13, fontWeight: 700, color: 'var(--text-2)' }}>
            高级设置：接口地址（Base URL / 完整 endpoint）
            {advancedOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
          {advancedOpen && (
            <div className="card" style={{ padding: 14, marginTop: 6 }}>
              <label htmlFor="vision-base-url" style={FIELD_LABEL}>接口地址</label>
              <input id="vision-base-url" data-testid="qwen-base-url-input" className="input" type="url" inputMode="url" autoComplete="off" spellCheck={false}
                value={draft.baseUrl} onChange={e => patch({ baseUrl: e.target.value })}
                placeholder={preset.baseUrl || 'https://example.com/v1'} aria-label="接口地址" style={{ marginTop: 8, height: 46, fontSize: 13.5 }} />
              <div className="flex between" style={{ gap: 8, marginTop: 7, flexWrap: 'wrap' }}>
                <span className="tiny" style={{ fontSize: 11.5, lineHeight: 1.55, flex: 1, minWidth: 190 }}>
                  填到 /v1 或完整 /chat/completions 均可（自动补全）。套餐 Key 请填写订阅控制台显示的专属地址；非本机地址必须使用 https://。
                </span>
                {preset.baseUrl && (
                  <button type="button" onClick={() => patch({ baseUrl: preset.baseUrl })} style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand)', minHeight: 32, padding: '0 4px', whiteSpace: 'nowrap' }}>恢复默认地址</button>
                )}
              </div>
            </div>
          )}
        </div>
        <div>
          <button type="button" onClick={() => { void handleTest(); }} disabled={testing} data-testid="qwen-test-btn" className="btn-secondary" style={{ width: '100%', minHeight: 46, gap: 6 }}>
            {testing ? <Loader2 size={16} className="spin" /> : null}
            {testing ? '正在测试连接…' : '测试连接'}
          </button>
          {testResult && (
            <div role="status" style={{ marginTop: 8, padding: '9px 11px', borderRadius: 12, display: 'flex', gap: 7, alignItems: 'flex-start', background: testResult.ok ? 'var(--green-soft)' : 'var(--brand-soft)', color: testResult.ok ? 'var(--green)' : 'var(--brand)', fontSize: 12.5, fontWeight: 600, lineHeight: 1.55 }}>
              {testResult.ok ? <CheckCircle2 size={15} style={{ marginTop: 2, flexShrink: 0 }} /> : <AlertCircle size={15} style={{ marginTop: 2, flexShrink: 0 }} />}
              <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{testResult.message}</span>
            </div>
          )}
          {saveError && !testResult && (
            <div role="alert" style={{ marginTop: 8, padding: '9px 11px', borderRadius: 12, display: 'flex', gap: 7, alignItems: 'flex-start', background: 'var(--brand-soft)', color: 'var(--brand)', fontSize: 12.5, fontWeight: 600, lineHeight: 1.55 }}>
              <AlertCircle size={15} style={{ marginTop: 2, flexShrink: 0 }} />
              <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{saveError}</span>
            </div>
          )}
          {preset.hint && <div className="tiny" style={{ marginTop: 8, lineHeight: 1.55, fontSize: 11.5 }}>{preset.hint}</div>}
        </div>
        {validationError && !saveError && !testResult && (
          <div className="tiny" style={{ lineHeight: 1.55, fontSize: 12 }}>提示：{validationError}</div>
        )}
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: 'var(--surface-muted)', borderRadius: 14, padding: '10px 12px' }}>
          <AlertCircle size={14} color="var(--text-3)" style={{ marginTop: 2, flexShrink: 0 }} />
          <span className="tiny" style={{ color: 'var(--text-2)', lineHeight: 1.55, fontSize: 11.5 }}>
            识别结果仅供参考，保存前请核对。首次识图会上传压缩后的照片，请先在相册中裁掉收货地址、收货人和手机号等隐私信息。
          </span>
        </div>
      </form>
    </Sheet>
  );
}

