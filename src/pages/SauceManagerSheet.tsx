import { useEffect, useRef, useState } from 'react';
import { Check, ChefHat, Copy, Plus, Trash2, X } from 'lucide-react';
import { SAUCE_ITEMS, SAUCE_PRESETS } from '../domain/constants';
import type { SaucePreset } from '../domain/constants';
import type { SauceRecipe } from '../domain/types';
import { useAppStore } from '../store/useAppStore';
import { ActionSheet, Sheet } from '../components/Overlay';

const MAX_NAME_LEN = 30;
const MAX_CUSTOM_ITEM_LEN = 12;
const MAX_ITEMS = 20;

export function SauceManagerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const sauces = useAppStore(s => s.sauces);
  const saveSauce = useAppStore(s => s.saveSauce);
  const deleteSauce = useAppStore(s => s.deleteSauce);
  const showToast = useAppStore(s => s.showToast);

  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [name, setName] = useState('');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SauceRecipe | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discardIntent, setDiscardIntent] = useState<'close' | 'list'>('close');
  const nameInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setName('');
    setSelectedItems([]);
    setCustomInput('');
    setFormError('');
  };

  // 每次打开都回到列表页并清理草稿
  useEffect(() => {
    if (open) {
      setMode('list');
      resetForm();
      setPendingDelete(null);
      setDiscardOpen(false);
      setDiscardIntent('close');
    }
  }, [open]);

  // 进入新建表单后聚焦名称输入框
  useEffect(() => {
    if (!open || mode !== 'form') return;
    const timer = setTimeout(() => nameInputRef.current?.focus(), 340);
    return () => clearTimeout(timer);
  }, [open, mode]);

  const dirty = mode === 'form' && (name.trim().length > 0 || selectedItems.length > 0 || customInput.trim().length > 0);
  const customItems = selectedItems.filter(i => !SAUCE_ITEMS.includes(i));

  const uniqueName = (rawBase: string) => {
    const base = rawBase.trim().slice(0, MAX_NAME_LEN);
    const names = new Set(sauces.map(s => s.name));
    if (!names.has(base)) return base;
    for (let n = 2; n < 100; n++) {
      const candidate = `${base.slice(0, MAX_NAME_LEN - 3)} ${n}`;
      if (!names.has(candidate)) return candidate;
    }
    return `${base.slice(0, MAX_NAME_LEN - 2)} 新`;
  };

  const openCreateForm = (prefillName = '', prefillItems: string[] = []) => {
    resetForm();
    setName(prefillName.slice(0, MAX_NAME_LEN));
    setSelectedItems(Array.from(new Set(prefillItems)).slice(0, MAX_ITEMS));
    setMode('form');
  };

  const copyPreset = (preset: SaucePreset) => {
    const base = `${preset.name}（自调）`.slice(0, MAX_NAME_LEN);
    openCreateForm(uniqueName(base), preset.items);
    showToast('已载入经典配方，可调整后保存为自己的蘸料', 'info');
  };

  const toggleItem = (item: string) => {
    setFormError('');
    if (selectedItems.includes(item)) {
      setSelectedItems(selectedItems.filter(x => x !== item));
      return;
    }
    if (selectedItems.length >= MAX_ITEMS) {
      setFormError(`最多选择 ${MAX_ITEMS} 种小料`);
      return;
    }
    setSelectedItems([...selectedItems, item]);
  };

  const addCustomItem = () => {
    const raw = customInput.trim().replace(/\s+/g, ' ');
    if (!raw) { setFormError('请输入自定义小料的名称'); return; }
    if (raw.length > MAX_CUSTOM_ITEM_LEN) { setFormError(`自定义小料名称最多 ${MAX_CUSTOM_ITEM_LEN} 个字`); return; }
    if (selectedItems.includes(raw)) { setFormError(`「${raw}」已经在小料清单里了`); return; }
    if (selectedItems.length >= MAX_ITEMS) { setFormError(`最多选择 ${MAX_ITEMS} 种小料`); return; }
    setSelectedItems([...selectedItems, raw]);
    setCustomInput('');
    setFormError('');
  };

  const handleSave = async () => {
    if (saving) return;
    const cleanName = name.trim();
    if (!cleanName) { setFormError('给这份蘸料起个名字吧'); return; }
    if (cleanName.length > MAX_NAME_LEN) { setFormError(`配方名称最多 ${MAX_NAME_LEN} 个字`); return; }
    if (selectedItems.length === 0) { setFormError('至少选择或添加一种小料'); return; }
    if (sauces.some(s => s.name === cleanName)) { setFormError('已经有同名配方了，换个名字试试'); return; }
    setSaving(true);
    setFormError('');
    try {
      const recipe: SauceRecipe = { id: crypto.randomUUID(), name: cleanName, items: selectedItems.slice(0, MAX_ITEMS), createdAt: Date.now() };
      await saveSauce(recipe);
      showToast('蘸料配方已保存', 'success');
      resetForm();
      setMode('list');
    } catch (err) {
      setFormError(`保存失败：${err instanceof Error ? err.message : '请稍后重试'}`);
    } finally {
      setSaving(false);
    }
  };

  const backToList = () => {
    resetForm();
    setMode('list');
  };

  const requestClose = () => {
    if (saving) return;
    if (dirty) {
      setDiscardIntent('close');
      setDiscardOpen(true);
      return;
    }
    resetForm();
    onClose();
  };

  const requestBack = () => {
    if (saving) return;
    if (dirty) {
      setDiscardIntent('list');
      setDiscardOpen(true);
      return;
    }
    backToList();
  };

  const confirmDiscard = () => {
    const intent = discardIntent;
    resetForm();
    setDiscardOpen(false);
    setDiscardIntent('close');
    if (intent === 'list') setMode('list');
    else onClose();
  };

  const confirmDelete = async (target: SauceRecipe | null) => {
    if (!target) return;
    try {
      await deleteSauce(target.id);
      showToast(`已删除「${target.name}」`, 'info');
    } catch (err) {
      showToast(`删除失败：${err instanceof Error ? err.message : '请稍后重试'}`, 'error');
    }
  };

  const cardBaseStyle = { padding: '13px 14px', marginTop: 0 } as const;

  return (
    <>
      <Sheet
        open={open}
        onClose={requestClose}
        title={mode === 'form' ? '新建蘸料配方' : '蘸料配方'}
        left={mode === 'form' ? (
          <button type="button" className="btn-danger-text" style={{ fontSize: 16, minHeight: 36 }} onClick={requestBack}>返回</button>
        ) : undefined}
        right={mode === 'form' ? (
          <button type="button" onClick={() => { void handleSave(); }} disabled={saving} style={{ color: 'var(--brand)', fontWeight: 700, fontSize: 15, minHeight: 36, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {saving ? '保存中…' : '保存'}
          </button>
        ) : (
          <button type="button" onClick={() => openCreateForm()} style={{ color: 'var(--brand)', fontWeight: 700, fontSize: 15, minHeight: 36, display: 'inline-flex', alignItems: 'center', gap: 2 }}>
            <Plus size={16} /> 新建
          </button>
        )}
      >
        {mode === 'list' ? (
          <>
            <div className="tiny" style={{ lineHeight: 1.6, marginBottom: 4 }}>
              把灵魂蘸料存进口袋，下次吃火锅照着调。内置配方只读，可一键复制成自己的版本再调整。
            </div>

            <div className="section-header" style={{ marginTop: 12 }}>
              <h3 className="section-title">我的配方</h3>
              <span className="tiny num">{sauces.length} 份</span>
            </div>
            {sauces.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', padding: '18px 16px', borderStyle: 'dashed', borderColor: 'var(--border-strong)', boxShadow: 'none', background: 'transparent' }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                  <span style={{ width: 42, height: 42, borderRadius: 14, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ChefHat size={21} />
                  </span>
                </div>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>还没有自定义蘸料</div>
                <div className="tiny" style={{ marginTop: 4, lineHeight: 1.55 }}>新建一份，或从下方经典配方一键复制</div>
                <button type="button" className="btn-outline mt12" style={{ minHeight: 40 }} onClick={() => openCreateForm()}>
                  <Plus size={16} /> 新建配方
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {sauces.map(sauce => (
                  <div key={sauce.id} className="card" style={cardBaseStyle}>
                    <div className="flex between" style={{ gap: 8, alignItems: 'flex-start' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text)', wordBreak: 'break-word' }}>{sauce.name}</div>
                        <div className="tiny" style={{ marginTop: 2 }}>{sauce.items.length} 种小料</div>
                      </div>
                      <button
                        type="button"
                        aria-label={`删除配方 ${sauce.name}`}
                        onClick={() => setPendingDelete(sauce)}
                        style={{ width: 34, height: 34, minHeight: 34, borderRadius: '50%', background: 'rgba(217,48,37,0.08)', color: '#D93025', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transform: 'none' }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="chip-row" style={{ marginTop: 9, gap: 6 }}>
                      {sauce.items.map(item => (
                        <span key={item} className="pill" style={{ background: 'var(--surface-muted)', color: 'var(--text-2)', fontWeight: 600 }}>{item}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="section-header" style={{ marginTop: 22 }}>
              <h3 className="section-title">经典预设</h3>
              <span className="tiny">只读 · 可复制为自定义</span>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {SAUCE_PRESETS.map(preset => (
                <div key={preset.name} className="card" style={cardBaseStyle}>
                  <div className="flex between" style={{ gap: 8, alignItems: 'flex-start' }}>
                    <div className="flex" style={{ gap: 8, minWidth: 0 }}>
                      <span className="pill" style={{ background: 'var(--brand-soft)', color: 'var(--brand)', flexShrink: 0 }}>经典</span>
                      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', minWidth: 0, wordBreak: 'break-word' }}>{preset.name}</span>
                    </div>
                    <button type="button" className="chip" style={{ flexShrink: 0, minHeight: 32, padding: '5px 11px', fontSize: 12 }} onClick={() => copyPreset(preset)} aria-label={`复制 ${preset.name} 为自定义配方`}>
                      <Copy size={13} /> 复制
                    </button>
                  </div>
                  <div className="chip-row" style={{ marginTop: 9, gap: 6 }}>
                    {preset.items.map(item => (
                      <span key={item} className="pill" style={{ background: 'var(--surface-muted)', color: 'var(--text-2)', fontWeight: 600 }}>{item}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="tiny" style={{ marginTop: 14, lineHeight: 1.6 }}>
              配方保存在本机浏览器中，导出 JSON 备份时会一并带走。
            </div>
          </>
        ) : (
          <>
            <div style={{ marginBottom: 14 }}>
              <label htmlFor="sauce-name-input" style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--text-2)', marginBottom: 6 }}>配方名称</label>
              <input
                id="sauce-name-input"
                ref={nameInputRef}
                className="input"
                type="text"
                value={name}
                maxLength={MAX_NAME_LEN}
                placeholder="例如：妈妈的秘制香油碟"
                autoComplete="off"
                enterKeyHint="next"
                onChange={e => { setName(e.target.value); setFormError(''); }}
              />
              <div className="tiny" style={{ textAlign: 'right', marginTop: 4 }}>{name.trim().length}/{MAX_NAME_LEN}</div>
            </div>

            <div className="flex between" style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-2)' }}>选择小料（可多选）</span>
              <span className="tiny num">已选 {selectedItems.length}/{MAX_ITEMS}</span>
            </div>
            <div className="chip-row">
              {SAUCE_ITEMS.map(item => {
                const active = selectedItems.includes(item);
                return (
                  <button key={item} type="button" className={`chip${active ? ' active' : ''}`} aria-pressed={active} onClick={() => toggleItem(item)} style={{ gap: 4 }}>
                    {active && <Check size={13} />}
                    {item}
                  </button>
                );
              })}
            </div>

            <div style={{ marginTop: 16 }}>
              <label htmlFor="sauce-custom-input" style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--text-2)', marginBottom: 6 }}>自定义小料</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="sauce-custom-input"
                  className="input"
                  type="text"
                  value={customInput}
                  maxLength={MAX_CUSTOM_ITEM_LEN}
                  placeholder="比如：炸蒜、折耳根、木姜子油"
                  autoComplete="off"
                  enterKeyHint="done"
                  onChange={e => { setCustomInput(e.target.value); setFormError(''); }}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomItem(); } }}
                  style={{ flex: 1, minWidth: 0 }}
                />
                <button type="button" className="btn-secondary" onClick={addCustomItem} style={{ flexShrink: 0, minHeight: 46, padding: '0 15px', borderRadius: 12 }}>
                  <Plus size={16} /> 添加
                </button>
              </div>
              {customItems.length > 0 && (
                <div className="chip-row" style={{ marginTop: 8 }}>
                  {customItems.map(item => (
                    <button key={item} type="button" className="chip active" onClick={() => toggleItem(item)} aria-label={`移除自定义小料 ${item}`} style={{ gap: 4 }}>
                      {item} <X size={13} />
                    </button>
                  ))}
                </div>
              )}
              <div className="tiny" style={{ marginTop: 6, lineHeight: 1.55 }}>输入后点击「添加」或按回车，自定义小料最多 {MAX_CUSTOM_ITEM_LEN} 个字。</div>
            </div>

            {formError && (
              <div role="alert" style={{ marginTop: 12, padding: '9px 12px', borderRadius: 10, background: 'rgba(217,48,37,0.08)', color: '#D93025', fontSize: 12.5, fontWeight: 600, lineHeight: 1.5 }}>
                {formError}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn-secondary" style={{ flex: 1, minHeight: 48 }} onClick={requestBack}>返回</button>
              <button type="button" className="btn-primary" style={{ flex: 2, minHeight: 48 }} disabled={saving} onClick={() => { void handleSave(); }}>
                {saving ? '保存中…' : <><Check size={17} /> 保存配方</>}
              </button>
            </div>
            <div className="tiny" style={{ marginTop: 10, textAlign: 'center', lineHeight: 1.55 }}>保存后可在「我的配方」里查看和删除。</div>
          </>
        )}
      </Sheet>

      <ActionSheet
        open={Boolean(pendingDelete)}
        title="删除蘸料配方"
        message={pendingDelete ? `确定删除「${pendingDelete.name}」吗？删除后无法恢复。` : undefined}
        actions={[{ label: '删除配方', destructive: true, onClick: () => { void confirmDelete(pendingDelete); } }]}
        onCancel={() => setPendingDelete(null)}
      />
      <ActionSheet
        open={discardOpen}
        title="放弃未保存的配方？"
        message="刚才输入的名称、小料和自定义内容将不会保留。"
        actions={[{ label: '放弃', destructive: true, onClick: confirmDiscard }]}
        onCancel={() => { setDiscardOpen(false); setDiscardIntent('close'); }}
      />
    </>
  );
}
