import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, Beef, Camera, Check, ChevronDown, ChevronUp, CircleDot, Fish, Flame, History,
  Images, Layers, Leaf, Loader2, Minus, Plus, RefreshCw, Settings2, Sparkles, UtensilsCrossed, Wand2, X,
} from 'lucide-react';
import { Sheet, ActionSheet } from '../components/Overlay';
import { StarRow, HotpotIllustration } from '../components/Artwork';
import { QwenSettingsSheet } from '../components/QwenSettingsSheet';
import { useAppStore } from '../store/useAppStore';
import {
  BROTHS, BROTH_MAP, POPULAR_BRANDS, SAUCE_PRESETS, SCENE_LABELS, SPICY_LABELS,
  INGREDIENT_GROUPS, INGREDIENT_KEY_TO_NAME, INGREDIENT_NAME_TO_KEY,
  brothColor, brothLabel, ingredientLabel, resolveIngredientKey,
  type BrandPreset,
} from '../domain/constants';
import { addDays, formatChineseDate, isValidDateString, todayString } from '../domain/date';
import { formatYuan, perCapitaCents, yuanToCents } from '../domain/money';
import { compressImageFile } from '../data/image';
import { QwenApiError, VISION_IMAGE_FORMAT_MESSAGE, isSupportedVisionImageFile, recognizeHotpot, validateAiSettings } from '../services/qwen';
import type { HotpotDraft, HotpotRecognition, HotpotRecord, PhotoEntry, SceneType, SpicyLevel } from '../domain/types';

const SPIN_CSS = '@keyframes hotpotSpin { to { transform: rotate(360deg); } } .hotpot-spin { animation: hotpotSpin 0.9s linear infinite; }';

const SPICY_LEVELS: SpicyLevel[] = [0, 1, 2, 3, 4];

const SCENE_TABS: { value: SceneType; label: string }[] = [
  { value: 'dine_in', label: '堂食' },
  { value: 'home', label: '在家' },
  { value: 'takeout', label: '外卖' },
  { value: 'camping', label: '露营' },
];

const GROUP_ICONS: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
  beef: Beef,
  flame: Flame,
  'circle-dot': CircleDot,
  fish: Fish,
  leaf: Leaf,
  layers: Layers,
  utensils: UtensilsCrossed,
};

const CODE_STYLE: React.CSSProperties = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '0.92em',
  padding: '1px 4px',
  borderRadius: 5,
  background: 'var(--surface-muted)',
  color: 'var(--text)',
};

const GRADIENT_BORDER_STYLE: React.CSSProperties = {
  borderRadius: 22,
  padding: 1.5,
  background: 'linear-gradient(135deg, var(--brand) 0%, var(--orange) 45%, var(--gold) 100%)',
  boxShadow: '0 8px 24px var(--brand-soft)',
};

const GRADIENT_INNER_STYLE: React.CSSProperties = {
  borderRadius: 20.5,
  background: 'var(--card-solid)',
  padding: 14,
};

const AI_STATUS_PANEL_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 8,
  marginTop: 12,
  padding: '10px 12px',
  borderRadius: 14,
  background: 'var(--surface-muted)',
  border: '1px solid var(--border)',
};

const STEP_BTN_STYLE: React.CSSProperties = {
  width: 44,
  height: 44,
  borderRadius: 14,
  background: 'var(--surface-muted)',
  color: 'var(--text)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

const STICKY_BAR_STYLE: React.CSSProperties = {
  position: 'sticky',
  bottom: 0,
  zIndex: 5,
  margin: '18px -18px -24px',
  padding: '12px 18px 14px',
  background: 'var(--bg)',
  borderTop: '0.5px solid var(--border)',
  // .sheet-body 底部有 24px 内边距：负 margin 抵消滚动末端，translateY 让粘性停靠时也严丝合缝贴底
  transform: 'translateY(24px)',
};

type AiPhase = 'idle' | 'compressing' | 'recognizing' | 'success' | 'error';

interface RecognizeErrorState {
  code: string;
  message: string;
  needsKey: boolean;
}

interface FormDraft {
  date: string;
  scene: SceneType;
  shopName: string;
  broths: string[];
  spicyLevel: SpicyLevel;
  ingredients: string[];
  sauces: string[];
  amountYuanText: string;
  peopleCount: number;
  companions: string;
  rating: number;
  note: string;
  photoIds: string[];
  mealTime: string;
  aiRecognized: boolean;
}

const DEMO_RECOGNITION: HotpotRecognition = {
  isHotpot: true,
  scene: 'dine_in',
  shopName: '海底捞（万象城店）',
  broths: ['beef_oil', 'tomato'],
  spicyLevel: 3,
  ingredients: ['fat_beef', 'tripe', 'shrimp_paste', 'enoki', 'potato', 'tofu_skin'],
  amountCents: 26850,
  peopleCount: 4,
  mealTime: '19:30',
  note: '番茄锅先喝汤，牛油锅涮毛肚七上八下，一口入魂。',
  summary: '示例演示：牛油/番茄鸳鸯锅、肥牛卷、毛肚、虾滑，账单 ¥268.50',
  confidence: { shopName: 0.92, broths: 0.95, ingredients: 0.88, amountCents: 0.9, spicyLevel: 0.8, peopleCount: 0.85 },
};

function clampSpicy(value: unknown, fallback: SpicyLevel = 2): SpicyLevel {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(4, Math.round(n))) as SpicyLevel;
}

function clampPeople(value: unknown, fallback = 2): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(50, Math.round(n)));
}

function clampRating(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 5;
  return Math.max(1, Math.min(5, Math.round(n)));
}

function makeInitialDraft(editing: HotpotRecord | undefined, prefill: Partial<HotpotDraft> | null, today: string): FormDraft {
  if (editing) {
    return {
      date: isValidDateString(editing.date) ? editing.date : today,
      scene: editing.scene || 'dine_in',
      shopName: editing.shopName || '',
      broths: [...(editing.broths || [])],
      spicyLevel: clampSpicy(editing.spicyLevel),
      ingredients: [...(editing.ingredients || [])],
      sauces: [...(editing.sauces || [])],
      amountYuanText: editing.amountCents > 0 ? (editing.amountCents / 100).toFixed(2) : '',
      peopleCount: clampPeople(editing.peopleCount, 2),
      companions: editing.companions || '',
      rating: clampRating(editing.rating),
      note: editing.note || '',
      photoIds: [...(editing.photoIds || [])],
      mealTime: editing.mealTime || '',
      aiRecognized: Boolean(editing.aiRecognized),
    };
  }
  const p = prefill || {};
  return {
    date: p.date && isValidDateString(p.date) ? p.date : today,
    scene: p.scene || 'dine_in',
    shopName: typeof p.shopName === 'string' ? p.shopName : '',
    broths: Array.isArray(p.broths) ? Array.from(new Set(p.broths.filter(Boolean))) : [],
    spicyLevel: p.spicyLevel === undefined ? 2 : clampSpicy(p.spicyLevel),
    ingredients: Array.isArray(p.ingredients) ? Array.from(new Set(p.ingredients.filter(Boolean))) : [],
    sauces: Array.isArray(p.sauces) ? Array.from(new Set(p.sauces.filter(Boolean))) : [],
    amountYuanText: typeof p.amountCents === 'number' && p.amountCents > 0 ? (p.amountCents / 100).toFixed(2) : '',
    peopleCount: p.peopleCount === undefined ? 2 : clampPeople(p.peopleCount, 2),
    companions: typeof p.companions === 'string' ? p.companions : '',
    rating: p.rating === undefined ? 5 : clampRating(p.rating),
    note: typeof p.note === 'string' ? p.note : '',
    photoIds: Array.isArray(p.photoIds) ? p.photoIds.slice(0, 4) : [],
    mealTime: p.mealTime || '',
    aiRecognized: Boolean(p.aiRecognized),
  };
}

// AI 返回的食材统一转为字典 key，保证下方 chips 正确高亮；字典未收录的保留短中文名
function normalizeRecognizedIngredient(raw: string): string {
  const t = typeof raw === 'string' ? raw.trim() : '';
  if (!t) return '';
  if (INGREDIENT_KEY_TO_NAME[t]) return t;
  const key = resolveIngredientKey(t);
  if (INGREDIENT_KEY_TO_NAME[key]) return key;
  return t.slice(0, 16);
}

// 用户自定义输入：恰好是字典名 / key 时映射，其余自定义中文名直接存字符串
function normalizeCustomIngredient(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  if (INGREDIENT_KEY_TO_NAME[t]) return t;
  if (INGREDIENT_NAME_TO_KEY[t]) return INGREDIENT_NAME_TO_KEY[t];
  return t.slice(0, 16);
}

// 合并预填：只覆盖识别出的非空字段，不整表替换用户已填内容
function applyRecognition(prev: FormDraft, rec: HotpotRecognition, force = false): FormDraft {
  // 模型明确判定不是火锅时不自动填入，避免误识别污染记录；由用户点击「仍然填入」才应用
  if (rec.isHotpot === false && !force) return prev;
  const next: FormDraft = { ...prev, aiRecognized: true };
  if (rec.scene) next.scene = rec.scene;
  const shop = typeof rec.shopName === 'string' ? rec.shopName.trim() : '';
  // 不覆盖用户已经手动填写的店名
  if (shop && !prev.shopName.trim()) next.shopName = shop.slice(0, 60);
  if (next.scene === 'home' && !next.shopName.trim()) next.shopName = '家里厨房';
  if (Array.isArray(rec.broths) && rec.broths.length > 0) {
    const broths: string[] = [];
    for (const b of rec.broths) {
      const v = typeof b === 'string' ? b.trim() : '';
      if (v && !broths.includes(v)) broths.push(v);
      if (broths.length >= 6) break;
    }
    if (broths.length > 0) next.broths = broths;
  }
  if (typeof rec.spicyLevel === 'number' && Number.isFinite(rec.spicyLevel)) {
    next.spicyLevel = Math.max(0, Math.min(4, Math.round(rec.spicyLevel))) as SpicyLevel;
  }
  if (Array.isArray(rec.ingredients) && rec.ingredients.length > 0) {
    const keys: string[] = [];
    for (const raw of rec.ingredients) {
      const key = normalizeRecognizedIngredient(raw);
      if (key && !keys.includes(key)) keys.push(key);
      if (keys.length >= 40) break;
    }
    if (keys.length > 0) next.ingredients = keys;
  }
  // 不覆盖用户已经手动输入的金额（空或 0 时才带入）
  if (typeof rec.amountCents === 'number' && Number.isFinite(rec.amountCents) && rec.amountCents > 0) {
    const prevAmount = prev.amountYuanText.trim();
    if (!prevAmount || prevAmount === '0' || prevAmount === '0.00') next.amountYuanText = (rec.amountCents / 100).toFixed(2);
  }
  if (typeof rec.peopleCount === 'number' && Number.isFinite(rec.peopleCount)) {
    const people = Math.round(rec.peopleCount);
    if (people >= 1 && people <= 50) next.peopleCount = people;
  }
  if (rec.date && isValidDateString(rec.date)) next.date = rec.date;
  if (typeof rec.mealTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(rec.mealTime)) next.mealTime = rec.mealTime;
  if (typeof rec.note === 'string' && rec.note.trim() && !prev.note.trim()) next.note = rec.note.trim().slice(0, 200);
  return next;
}

// 金额输入：只保留数字与一个小数点，最多两位小数；输入中保留「268.」这类中间态
function sanitizeAmountInput(raw: string): string {
  let v = raw.replace(/[^\d.]/g, '');
  const firstDot = v.indexOf('.');
  if (firstDot >= 0) {
    const intPart = v.slice(0, firstDot).replace(/^0+(?=\d)/, '');
    const decPart = v.slice(firstDot + 1).replace(/\./g, '').slice(0, 2);
    v = intPart + '.' + decPart;
  } else {
    v = v.replace(/^0+(?=\d)/, '');
  }
  return v.slice(0, 12);
}

function SectionTitle({ title, hint, right }: { title: string; hint?: string; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, margin: '20px 2px 8px' }}>
      <div className="flex gap8" style={{ minWidth: 0, flexWrap: 'wrap' }}>
        <span className="section-title">{title}</span>
        {hint && <span className="tiny">{hint}</span>}
      </div>
      {right}
    </div>
  );
}

function FieldLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-2)' }}>{children}</span>
      {right}
    </div>
  );
}

export function RecordFormSheet() {
  const open = useAppStore(s => s.recordFormOpen);
  const editingRecordId = useAppStore(s => s.editingRecordId);
  const formPrefill = useAppStore(s => s.formPrefill);
  const records = useAppStore(s => s.records);
  const userSauces = useAppStore(s => s.sauces);
  const aiSettings = useAppStore(s => s.settings.ai);
  const saveRecord = useAppStore(s => s.saveRecord);
  const closeRecordForm = useAppStore(s => s.closeRecordForm);
  const savePhotosToCache = useAppStore(s => s.savePhotosToCache);
  const showToast = useAppStore(s => s.showToast);

  const [draft, setDraft] = useState<FormDraft>(() => makeInitialDraft(undefined, null, todayString()));
  const [previewPhotos, setPreviewPhotos] = useState<PhotoEntry[]>([]);
  const [aiPhase, setAiPhase] = useState<AiPhase>('idle');
  const [recognition, setRecognition] = useState<HotpotRecognition | null>(null);
  const [recognizeError, setRecognizeError] = useState<RecognizeErrorState | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [showAllGroups, setShowAllGroups] = useState(false);
  const [customBroth, setCustomBroth] = useState('');
  const [customIngredient, setCustomIngredient] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const initialSnapshotRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);
  const recognizeSeqRef = useRef(0);
  const busyRef = useRef(false);
  const opSeqRef = useRef(0);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const brothSectionRef = useRef<HTMLDivElement>(null);

  // 每次打开 / 切换编辑对象时重置整个表单
  useEffect(() => {
    if (!open) {
      recognizeSeqRef.current += 1;
      opSeqRef.current += 1;
      busyRef.current = false;
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      return;
    }
    const st = useAppStore.getState();
    const editing = editingRecordId ? st.records.find(r => r.id === editingRecordId) : undefined;
    const initial = makeInitialDraft(editing, st.formPrefill, todayString());
    initialSnapshotRef.current = JSON.stringify(initial);
    setDraft(initial);
    setPreviewPhotos(initial.photoIds.map(id => st.photos[id]).filter((p): p is PhotoEntry => Boolean(p)));
    setAiPhase('idle');
    setRecognition(null);
    setRecognizeError(null);
    setUploadError('');
    setConfirmCloseOpen(false);
    setAiSettingsOpen(false);
    setShowAllGroups(false);
    setCustomBroth('');
    setCustomIngredient('');
    setSaving(false);
    setSubmitAttempted(false);
    busyRef.current = false;
    recognizeSeqRef.current += 1;
    opSeqRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, [open, editingRecordId, formPrefill]);

  const isEditing = Boolean(editingRecordId);
  const today = todayString();
  const yesterday = addDays(today, -1);
  const amountCentsPreview = yuanToCents(draft.amountYuanText);
  const perCap = perCapitaCents(amountCentsPreview, draft.peopleCount);
  const dateValid = isValidDateString(draft.date);
  const brothMissing = submitAttempted && draft.broths.length === 0;
  const validationHint = !submitAttempted
    ? ''
    : !dateValid
      ? '请选择有效的用餐日期'
      : draft.broths.length === 0
        ? '还差一步：至少选择一种锅底'
        : '';

  const lastRecord = useMemo(() => {
    const candidates = records.filter(r => !r.isSample && r.ingredients.length > 0 && r.id !== editingRecordId);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.updatedAt - a.updatedAt || b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    return candidates[0];
  }, [records, editingRecordId]);

  const conf = recognition ? (recognition.confidence || {}) : {};
  const lowConfFields: string[] = [];
  if (typeof conf.shopName === 'number' && conf.shopName < 0.5) lowConfFields.push('店名');
  if (typeof conf.amountCents === 'number' && conf.amountCents < 0.5) lowConfFields.push('金额');
  if (typeof conf.broths === 'number' && conf.broths < 0.5) lowConfFields.push('锅底');
  if (typeof conf.ingredients === 'number' && conf.ingredients < 0.5) lowConfFields.push('涮菜');
  if (typeof conf.spicyLevel === 'number' && conf.spicyLevel < 0.5) lowConfFields.push('辣度');
  if (typeof conf.peopleCount === 'number' && conf.peopleCount < 0.5) lowConfFields.push('人数');
  const lowImportant = (typeof conf.amountCents === 'number' && conf.amountCents < 0.5)
    || (typeof conf.shopName === 'number' && conf.shopName < 0.5);

  const showInvite = !isEditing && !draft.aiRecognized;
  const busy = aiPhase === 'compressing' || aiPhase === 'recognizing';
  const canAddPhoto = !busy && previewPhotos.length < 4;
  const aiConfigError = validateAiSettings({ provider: aiSettings.provider, apiKey: aiSettings.apiKey, model: aiSettings.model, baseUrl: aiSettings.baseUrl });
  const aiKeyReady = !aiConfigError;
  const showFeedback = Boolean(recognition) && !busy && aiPhase !== 'error';
  const showError = aiPhase === 'error' && Boolean(recognizeError);
  const showManual = previewPhotos.length > 0 && !busy && aiPhase !== 'error';

  const doClose = () => {
    recognizeSeqRef.current += 1;
    opSeqRef.current += 1;
    busyRef.current = false;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setConfirmCloseOpen(false);
    setAiSettingsOpen(false);
    closeRecordForm();
  };

  const requestClose = () => {
    if (aiSettingsOpen) return;
    if (confirmCloseOpen) {
      setConfirmCloseOpen(false);
      return;
    }
    if (saving) return;
    if (JSON.stringify(draft) !== initialSnapshotRef.current) {
      setConfirmCloseOpen(true);
      return;
    }
    doClose();
  };

  const onPickFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const files = input.files ? Array.from(input.files) : [];
    input.value = '';
    if (files.length > 0) void handleFiles(files);
  };

  const removePhoto = (id: string) => {
    if (busyRef.current) return;
    setPreviewPhotos(prev => prev.filter(p => p.id !== id));
    setDraft(prev => ({ ...prev, photoIds: prev.photoIds.filter(pid => pid !== id) }));
    void useAppStore.getState().removeUnreferencedPhoto(id).catch(() => {});
  };

  const cancelRecognition = () => {
    recognizeSeqRef.current += 1;
    opSeqRef.current += 1;
    busyRef.current = false;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setAiPhase('idle');
    showToast('已取消 AI 识别', 'info');
  };

  async function executeRecognition(photos: PhotoEntry[]) {
    if (!useAppStore.getState().recordFormOpen) return;
    const imageDataUrls = photos.slice(0, 4)
      .map(p => p.thumbDataUrl || p.dataUrl)
      .filter(u => typeof u === 'string' && u.startsWith('data:image/'));
    if (imageDataUrls.length === 0) {
      setRecognizeError({ code: 'no_image', message: '请先拍照或从相册添加一张火锅照片', needsKey: false });
      setAiPhase('error');
      return;
    }
    const seq = ++recognizeSeqRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setRecognizeError(null);
    setAiPhase('recognizing');
    try {
      const ai = useAppStore.getState().settings.ai;
      const rec = await recognizeHotpot({ imageDataUrls, settings: ai, signal: controller.signal });
      if (seq !== recognizeSeqRef.current || controller.signal.aborted) return;
      setRecognition(rec);
      setDraft(prev => applyRecognition(prev, rec));
      setAiPhase('success');
    } catch (err) {
      if (seq !== recognizeSeqRef.current || controller.signal.aborted) return;
      const ai = useAppStore.getState().settings.ai;
      const code = err instanceof QwenApiError ? err.code : 'unknown_error';
      const message = err instanceof Error ? err.message : 'AI 识别失败，请稍后重试';
      const needsKey = code === 'missing_api_key' || code === 'unauthorized' || code === 'invalid_config' || code === 'model_deprecated' || Boolean(validateAiSettings(ai));
      setRecognizeError({ code, message, needsKey });
      setAiPhase('error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  async function runRecognition(photos?: PhotoEntry[]) {
    if (busyRef.current) return;
    busyRef.current = true;
    const opId = ++opSeqRef.current;
    try {
      await executeRecognition(photos || previewPhotos);
    } finally {
      if (opSeqRef.current === opId) busyRef.current = false;
    }
  }

  async function handleFiles(fileList: File[]) {
    if (busyRef.current) return;
    const remaining = 4 - previewPhotos.length;
    if (remaining <= 0) {
      showToast('每顿最多添加 4 张照片，可先移除再添加', 'info');
      return;
    }
    const picked = fileList.filter(f => isSupportedVisionImageFile(f));
    if (picked.length === 0) {
      showToast(VISION_IMAGE_FORMAT_MESSAGE, 'error');
      return;
    }
    if (picked.length > remaining) showToast('最多保存 4 张照片，已选取前 ' + remaining + ' 张', 'info');
    busyRef.current = true;
    const opId = ++opSeqRef.current;
    setUploadError('');
    setAiPhase('compressing');
    try {
      const entries: PhotoEntry[] = [];
      const errorMessages: string[] = [];
      for (const file of picked.slice(0, remaining)) {
        try {
          entries.push(await compressImageFile(file, 1280, 0.8));
        } catch (err) {
          errorMessages.push(err instanceof Error ? err.message : '图片处理失败');
        }
      }
      // 压缩期间用户可能关闭表单或取消操作：立即放弃，不写库、不发起识别
      if (opSeqRef.current !== opId || !useAppStore.getState().recordFormOpen) return;
      if (entries.length === 0) {
        const message = errorMessages[0] || '图片处理失败，请换一张试试';
        setUploadError(message);
        showToast(message, 'error');
        setAiPhase('idle');
        return;
      }
      try {
        await savePhotosToCache(entries);
      } catch (err) {
        if (opSeqRef.current !== opId) return;
        const message = err instanceof Error ? err.message : '照片写入本地失败';
        setUploadError('照片保存失败：' + message);
        showToast('照片保存失败：' + message, 'error');
        setAiPhase('idle');
        return;
      }
      // 照片落库后再次校验：若表单已关闭/操作已取消，清理刚写入的未引用照片并退出，绝不继续自动识图
      if (opSeqRef.current !== opId || !useAppStore.getState().recordFormOpen) {
        for (const e of entries) {
          await useAppStore.getState().removeUnreferencedPhoto(e.id).catch(() => {});
        }
        return;
      }
      const nextPhotos = [...previewPhotos, ...entries].slice(0, 4);
      setPreviewPhotos(nextPhotos);
      setDraft(prev => {
        const ids = [...prev.photoIds];
        for (const entry of entries) if (!ids.includes(entry.id)) ids.push(entry.id);
        return { ...prev, photoIds: ids.slice(0, 4) };
      });
      if (errorMessages.length > 0) {
        setUploadError(String(errorMessages.length) + ' 张图片处理失败：' + errorMessages[0]);
      }
      if (opSeqRef.current !== opId || !useAppStore.getState().recordFormOpen) return;
      const ai = useAppStore.getState().settings.ai;
      const canAuto = ai.autoRecognize && !validateAiSettings(ai);
      if (canAuto) {
        await executeRecognition(nextPhotos);
      } else {
        setAiPhase('idle');
        showToast(ai.autoRecognize ? '照片已就绪，尚未配置 API Key，可点「开始 AI 识别」或先用示例体验' : '照片已就绪，点「开始 AI 识别」让千问帮你填表', 'info');
      }
    } finally {
      if (opSeqRef.current === opId) busyRef.current = false;
    }
  }

  const fillDemo = () => {
    if (isEditing) return;
    setRecognition(DEMO_RECOGNITION);
    setRecognizeError(null);
    setUploadError('');
    setDraft(prev => applyRecognition(prev, DEMO_RECOGNITION));
    setAiPhase('success');
    showToast('已填入示例演示数据，可修改后保存体验', 'success');
  };

  const addCustomBroth = () => {
    const raw = customBroth.trim().slice(0, 12);
    if (!raw) return;
    const exact = BROTHS.find(b => b.name === raw || b.key === raw);
    const value = exact ? exact.key : raw;
    if (draft.broths.includes(value)) {
      setCustomBroth('');
      showToast('这个锅底已经选过了', 'info');
      return;
    }
    if (draft.broths.length >= 6) {
      showToast('锅底最多同时选 6 种', 'info');
      return;
    }
    setDraft(prev => ({ ...prev, broths: [...prev.broths, value] }));
    setCustomBroth('');
  };

  const toggleBroth = (key: string) => {
    if (draft.broths.includes(key)) {
      setDraft(prev => ({ ...prev, broths: prev.broths.filter(b => b !== key) }));
      return;
    }
    if (draft.broths.length >= 6) {
      showToast('锅底最多同时选 6 种', 'info');
      return;
    }
    setDraft(prev => (prev.broths.includes(key) || prev.broths.length >= 6 ? prev : { ...prev, broths: [...prev.broths, key] }));
  };

  const pickBrand = (brand: BrandPreset) => {
    setDraft(prev => {
      const next: FormDraft = { ...prev, shopName: brand.name };
      if (prev.broths.length === 0 && brand.broths && brand.broths.length > 0) next.broths = [brand.broths[0]];
      if (brand.scene === 'home') next.scene = 'home';
      return next;
    });
  };

  const handleScene = (scene: SceneType) => {
    setDraft(prev => ({
      ...prev,
      scene,
      shopName: scene === 'home' && !prev.shopName.trim() ? '家里厨房' : prev.shopName,
    }));
  };

  const toggleIngredientKey = (key: string) => {
    if (draft.ingredients.includes(key)) {
      setDraft(prev => ({ ...prev, ingredients: prev.ingredients.filter(i => i !== key) }));
      return;
    }
    if (draft.ingredients.length >= 40) {
      showToast('涮菜最多添加 40 样', 'info');
      return;
    }
    setDraft(prev => (prev.ingredients.includes(key) || prev.ingredients.length >= 40 ? prev : { ...prev, ingredients: [...prev.ingredients, key] }));
  };

  const addCustomIngredient = () => {
    const raw = customIngredient.trim();
    if (!raw) return;
    const value = normalizeCustomIngredient(raw);
    if (!value) return;
    if (draft.ingredients.includes(value)) {
      setCustomIngredient('');
      showToast('这个食材已经选过了', 'info');
      return;
    }
    if (draft.ingredients.length >= 40) {
      showToast('涮菜最多添加 40 样', 'info');
      return;
    }
    setDraft(prev => ({ ...prev, ingredients: [...prev.ingredients, value] }));
    setCustomIngredient('');
  };

  const copyLastIngredients = () => {
    if (!lastRecord) return;
    const toAdd: string[] = [];
    for (const raw of lastRecord.ingredients) {
      const item = normalizeCustomIngredient(raw);
      if (item && !toAdd.includes(item)) toAdd.push(item);
    }
    setDraft(prev => {
      const merged = [...prev.ingredients];
      for (const item of toAdd) if (!merged.includes(item)) merged.push(item);
      return { ...prev, ingredients: merged.slice(0, 40) };
    });
    const sauceHint = lastRecord.sauces && lastRecord.sauces.length > 0
      ? '；上次还配了蘸料（' + lastRecord.sauces.slice(0, 3).join('、') + (lastRecord.sauces.length > 3 ? '…' : '') + '），可在蘸料区点选'
      : '';
    showToast('已带入上次的 ' + toAdd.length + ' 样食材' + sauceHint, 'success');
  };

  const toggleSauceItems = (items: string[]) => {
    if (items.length === 0) return;
    setDraft(prev => {
      const active = items.every(it => prev.sauces.includes(it));
      if (active) return { ...prev, sauces: prev.sauces.filter(s => !items.includes(s)) };
      const merged = [...prev.sauces];
      for (const it of items) if (!merged.includes(it)) merged.push(it);
      return { ...prev, sauces: merged.slice(0, 20) };
    });
  };

  const removeSauceItem = (item: string) => {
    setDraft(prev => ({ ...prev, sauces: prev.sauces.filter(s => s !== item) }));
  };

  const normalizeAmountBlur = () => {
    setDraft(prev => {
      const raw = prev.amountYuanText.trim();
      if (!raw) return prev;
      const cents = yuanToCents(raw);
      return { ...prev, amountYuanText: (cents / 100).toFixed(2) };
    });
  };

  const changePeople = (delta: number) => {
    setDraft(prev => ({ ...prev, peopleCount: Math.max(1, Math.min(50, prev.peopleCount + delta)) }));
  };

  const handleSave = async () => {
    if (saving) return;
    if (aiPhase === 'compressing') {
      showToast('图片还在处理中，请稍候再保存', 'info');
      return;
    }
    setSubmitAttempted(true);
    if (!isValidDateString(draft.date)) {
      showToast('请选择有效的用餐日期', 'error');
      return;
    }
    if (draft.broths.length === 0) {
      showToast('请至少选择一种锅底（可多选拼锅）', 'error');
      brothSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => brothSectionRef.current?.querySelector('button')?.focus(), 320);
      return;
    }
    // 保存时中止仍在进行的识别，避免结果回写已提交的表单
    recognizeSeqRef.current += 1;
    opSeqRef.current += 1;
    busyRef.current = false;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setAiPhase(prev => (prev === 'recognizing' || prev === 'compressing' ? 'idle' : prev));
    setSaving(true);
    try {
      const payload: HotpotDraft = {
        id: editingRecordId || undefined,
        date: draft.date,
        scene: draft.scene,
        shopName: draft.shopName.trim(),
        broths: draft.broths,
        spicyLevel: draft.spicyLevel,
        ingredients: draft.ingredients,
        sauces: draft.sauces.length > 0 ? draft.sauces : undefined,
        amountCents: yuanToCents(draft.amountYuanText),
        peopleCount: Math.max(1, Math.min(50, Math.round(draft.peopleCount))),
        companions: draft.companions.trim() || undefined,
        rating: draft.rating,
        note: draft.note.trim() || undefined,
        photoIds: draft.photoIds.length > 0 ? draft.photoIds : undefined,
        mealTime: draft.mealTime || undefined,
        aiRecognized: draft.aiRecognized ? true : undefined,
      };
      await saveRecord(payload);
    } catch (err) {
      setSaving(false);
      showToast(err instanceof Error ? err.message : '保存失败，请稍后重试', 'error');
    }
  };

  const aiCardContent = (
    <>
      {showInvite ? (
        <div className="flex between gap8" style={{ alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="flex gap8" style={{ alignItems: 'center' }}>
              <div style={{ width: 34, height: 34, borderRadius: 11, background: 'linear-gradient(145deg, var(--orange), var(--brand))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 4px 12px var(--brand-soft-strong)' }}>
                <Sparkles size={18} color="#fff" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 16.5, fontWeight: 800, color: 'var(--text)', letterSpacing: -0.2, lineHeight: 1.25 }}>拍张火锅照，AI 帮你记</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-2)', marginTop: 3, lineHeight: 1.45 }}>拍张照片，锅底、涮菜与账单自动填好</div>
              </div>
            </div>
          </div>
          <div style={{ flexShrink: 0, marginTop: -4, marginRight: -2 }}>
            <HotpotIllustration size={64} variant="yuanyang" />
          </div>
        </div>
      ) : (
        <div className="flex gap8" style={{ alignItems: 'center' }}>
          <div style={{ width: 32, height: 32, borderRadius: 10, background: 'var(--brand-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {isEditing ? <Images size={16} color="var(--brand)" /> : <Sparkles size={16} color="var(--brand)" />}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--text)', letterSpacing: -0.1 }}>{isEditing ? '照片与 AI 辅助' : 'AI 已帮你预填，核对后再保存'}</div>
            <div className="tiny" style={{ marginTop: 1 }}>{isEditing ? '最多 4 张照片；可让 AI 重新识别并预填' : '识别结果仅供参考，可随时修改下方内容'}</div>
          </div>
        </div>
      )}

      <div className="flex gap8" style={{ marginTop: 12 }}>
        <button type="button" className="btn-primary" onClick={() => cameraInputRef.current?.click()} disabled={!canAddPhoto} style={{ flex: 1, minHeight: 44, fontSize: 14, padding: '0 10px' }}>
          <Camera size={16} /> 拍照识别
        </button>
        <button type="button" className="btn-secondary" onClick={() => albumInputRef.current?.click()} disabled={!canAddPhoto} style={{ flex: 1, minHeight: 44, fontSize: 14, padding: '0 10px' }}>
          <Images size={16} /> 相册选图
        </button>
      </div>
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" data-testid="ai-camera-input" style={{ display: 'none' }} onChange={onPickFiles} />
      <input ref={albumInputRef} type="file" accept="image/*" multiple data-testid="ai-gallery-input" style={{ display: 'none' }} onChange={onPickFiles} />

      {!aiKeyReady && aiPhase !== 'error' && (
        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-2)', lineHeight: 1.6 }}>
          还没配置 AI 识图 Key（默认 OpenRouter 免费视觉模型，也可选百炼 qwen3.6-plus 等），
          <button type="button" data-testid="open-ai-settings-btn" onClick={() => setAiSettingsOpen(true)} style={{ color: 'var(--brand)', fontWeight: 700, minHeight: 30, padding: '0 3px' }}>去 AI 设置</button>
          填写后再识别；也可以直接一键填入示例演示。
        </div>
      )}
      {previewPhotos.length >= 4 && !busy && (
        <div className="tiny" style={{ marginTop: 8 }}>已添加 4 张照片（上限），移除后可重新添加。</div>
      )}

      {(previewPhotos.length > 0 || uploadError) && (
        <div style={{ marginTop: 12 }}>
          {previewPhotos.length > 0 && (
            <>
              <div className="flex between" style={{ marginBottom: 6 }}>
                <span className="tiny">已添加 {previewPhotos.length}/4 张{aiPhase === 'recognizing' ? ' · AI 正在看' : ''}</span>
                {previewPhotos.length < 4 && !busy && <span className="tiny">可继续添加</span>}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {previewPhotos.map((photo, idx) => (
                  <div key={photo.id} style={{ position: 'relative', width: 66, height: 66, flexShrink: 0 }}>
                    <img src={photo.thumbDataUrl || photo.dataUrl} alt={'火锅照片 ' + (idx + 1)} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 12, background: 'var(--surface-muted)', display: 'block' }} />
                    <button type="button" aria-label={'移除第 ' + (idx + 1) + ' 张照片'} disabled={busy} onClick={() => removePhoto(photo.id)} style={{ position: 'absolute', top: -7, right: -7, width: 28, height: 28, borderRadius: '50%', background: 'rgba(28, 18, 13, 0.82)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.4 : 1, boxShadow: '0 2px 6px rgba(0,0,0,0.25)' }}>
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {previewPhotos.length < 4 && !busy && (
                  <button type="button" onClick={() => albumInputRef.current?.click()} aria-label="继续添加照片" style={{ width: 66, height: 66, borderRadius: 12, border: '1px dashed var(--border-strong)', background: 'var(--surface-muted)', color: 'var(--text-3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Plus size={20} />
                  </button>
                )}
              </div>
            </>
          )}
          {uploadError && (
            <div role="alert" style={{ marginTop: 8, fontSize: 12, color: 'var(--brand)', lineHeight: 1.5 }}>{uploadError}</div>
          )}
        </div>
      )}

      {aiPhase === 'compressing' && (
        <div role="status" aria-live="polite" style={AI_STATUS_PANEL_STYLE}>
          <Loader2 size={18} className="hotpot-spin" color="var(--brand)" style={{ marginTop: 2, flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>正在压缩照片…</div>
            <div className="tiny" style={{ marginTop: 2 }}>最长边 1280px，照片只保存在本机</div>
          </div>
        </div>
      )}

      {aiPhase === 'recognizing' && (
        <div role="status" aria-live="polite" style={{ ...AI_STATUS_PANEL_STYLE, background: 'var(--brand-soft)', borderColor: 'var(--brand-soft-strong)' }}>
          <Loader2 size={18} className="hotpot-spin" color="var(--brand)" style={{ marginTop: 2, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)', lineHeight: 1.45 }}>AI 正在看你的火锅照片…</div>
            <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 3, lineHeight: 1.5 }}>识别锅底、涮菜与账单金额，通常需要 5–20 秒</div>
            <button type="button" className="btn-secondary" onClick={cancelRecognition} style={{ marginTop: 8, minHeight: 36, fontSize: 12.5, padding: '0 15px' }}>取消识别</button>
          </div>
        </div>
      )}

      {showFeedback && recognition && (
        <div style={{ marginTop: 12, borderRadius: 14, padding: '10px 12px', background: 'var(--brand-soft)', border: '1px solid var(--brand-soft-strong)' }} aria-live="polite">
          <div className="flex gap8" style={{ alignItems: 'flex-start' }}>
            <Sparkles size={15} color="var(--brand)" style={{ marginTop: 2, flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              {recognition.isHotpot === false && (
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>这张照片看起来不太像火锅场景，识别信息仅供参考</div>
              )}
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)', lineHeight: 1.5 }}>{recognition.summary}</div>
              {lowConfFields.length > 0 && (
                <div style={{ marginTop: 7, padding: '7px 9px', borderRadius: 10, background: 'var(--card-solid)', border: '1px solid var(--border)' }}>
                  <div className="flex gap8" style={{ alignItems: 'flex-start' }}>
                    <AlertCircle size={13} color="var(--orange)" style={{ marginTop: 2, flexShrink: 0 }} />
                    <div style={{ fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5 }}>
                      {lowImportant && <div style={{ fontWeight: 700, color: 'var(--text)' }}>部分信息把握不大，请核对后再保存</div>}
                      <div>把握不大：{lowConfFields.join('、')}，保存前多看一眼更稳妥</div>
                    </div>
                  </div>
                </div>
              )}
              {recognition.isHotpot === false ? (
                <div style={{ marginTop: 8 }}>
                  <div className="tiny">这张照片不像火锅场景，识别结果没有自动填入表单。</div>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ minHeight: 36, marginTop: 8, fontSize: 12.5, padding: '0 12px' }}
                    onClick={() => {
                      setDraft(prev => applyRecognition(prev, recognition, true));
                      showToast('已填入识别结果，请核对后保存', 'info');
                    }}
                  >
                    仍然填入这些结果
                  </button>
                </div>
              ) : (
                <div className="tiny" style={{ marginTop: 6 }}>已合并进下方表单 · 如与照片不符可直接修改</div>
              )}
            </div>
          </div>
        </div>
      )}

      {showError && recognizeError && (
        <div role="alert" style={{ marginTop: 12, borderRadius: 14, padding: '11px 12px', background: 'var(--surface-muted)', border: '1px solid var(--border)' }}>
          <div className="flex gap8" style={{ alignItems: 'flex-start' }}>
            <AlertCircle size={16} color="var(--brand)" style={{ marginTop: 2, flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>这次没认出来</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 3, lineHeight: 1.55 }}>{recognizeError.message}</div>
              {recognizeError.needsKey && (
                <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 10, background: 'var(--card-solid)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 12.5, color: 'var(--text-2)', lineHeight: 1.7 }}>
                    ① 打开「AI 设置」选择识图服务商（默认 OpenRouter 免费视觉模型，也可选百炼 qwen3.6-plus 等）并填写对应 API Key<br />
                    ② 若免费模型繁忙，可在设置里切换备用模型；也可以先用下方「一键填入示例演示」体验预填效果
                  </div>
                  <button type="button" data-testid="open-ai-settings-btn" className="btn-primary" onClick={() => setAiSettingsOpen(true)} style={{ marginTop: 8, minHeight: 38, fontSize: 13, padding: '0 16px' }}>
                    <Settings2 size={14} /> 去 AI 设置
                  </button>
                </div>
              )}
              <div className="flex gap8" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn-secondary" onClick={() => { void runRecognition(); }} style={{ minHeight: 38, fontSize: 13, padding: '0 14px' }}>
                  <RefreshCw size={13} /> 重试识别
                </button>
                {!recognizeError.needsKey && (
                  <button type="button" data-testid="open-ai-settings-btn" className="btn-outline" onClick={() => setAiSettingsOpen(true)} style={{ minHeight: 38, fontSize: 13, padding: '0 14px' }}>
                    <Settings2 size={13} /> AI 设置
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showManual && (
        <button type="button" data-testid="ai-recognize-btn" className="btn-outline" onClick={() => { void runRecognition(); }} style={{ width: '100%', marginTop: 10, minHeight: 44, fontSize: 14 }}>
          <Sparkles size={15} /> {recognition || draft.aiRecognized ? '重新 AI 识别' : '开始 AI 识别'} ({previewPhotos.length}张图)
        </button>
      )}

      {!isEditing && !busy && (
        <button type="button" onClick={fillDemo} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, width: '100%', minHeight: 40, marginTop: 8, fontSize: 12.5, fontWeight: 700, color: 'var(--brand)' }}>
          <Wand2 size={13} /> 一键填入示例演示（无 Key 体验）
        </button>
      )}
    </>
  );

  return (
    <>
      <style>{SPIN_CSS}</style>
      <Sheet
        open={open}
        onClose={requestClose}
        title={isEditing ? '编辑这一锅' : '记一锅'}
        left={
          <button type="button" onClick={requestClose} className="btn-danger-text" style={{ fontSize: 16, minHeight: 44, padding: '0 4px' }}>
            取消
          </button>
        }
        right={<span aria-hidden="true" style={{ width: 32, height: 32, display: 'inline-block' }} />}
      >
        {/* 1. AI 识图助手大卡（最顶部） */}
        {showInvite ? (
          <div style={GRADIENT_BORDER_STYLE}>
            <div style={GRADIENT_INNER_STYLE}>{aiCardContent}</div>
          </div>
        ) : (
          <div className="card" style={{ padding: 14 }}>{aiCardContent}</div>
        )}

        {/* 2. 日期与场景 */}
        <SectionTitle title="日期与场景" hint="给这一锅定位" />
        <div className="card" style={{ padding: 14 }}>
          <FieldLabel
            right={
              <div className="flex gap8">
                <button type="button" className={draft.date === today ? 'chip active' : 'chip'} onClick={() => setDraft(prev => ({ ...prev, date: today }))} style={{ minHeight: 32, padding: '4px 11px', fontSize: 12.5 }}>今天</button>
                <button type="button" className={draft.date === yesterday ? 'chip active' : 'chip'} onClick={() => setDraft(prev => ({ ...prev, date: yesterday }))} style={{ minHeight: 32, padding: '4px 11px', fontSize: 12.5 }}>昨天</button>
              </div>
            }
          >
            用餐日期
          </FieldLabel>
          <input
            type="date"
            className="input"
            aria-label="用餐日期"
            value={draft.date}
            onChange={e => setDraft(prev => ({ ...prev, date: e.target.value }))}
            style={{ minHeight: 44, fontVariantNumeric: 'tabular-nums' }}
          />
          {!dateValid && <div style={{ fontSize: 12, color: 'var(--brand)', marginTop: 6 }}>请选择有效的用餐日期</div>}
          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-2)', margin: '12px 0 7px' }}>用餐场景</div>
          <div className="seg-control" role="group" aria-label="用餐场景">
            {SCENE_TABS.map(s => (
              <button
                key={s.value}
                type="button"
                title={SCENE_LABELS[s.value]}
                aria-pressed={draft.scene === s.value}
                className={draft.scene === s.value ? 'seg-btn active' : 'seg-btn'}
                onClick={() => handleScene(s.value)}
                style={{ minHeight: 38 }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* 3. 店铺 / 地点 */}
        <SectionTitle title="店铺 / 地点" hint="在哪儿涮的这一锅" />
        <div className="card" style={{ padding: 14 }}>
          <input
            type="text"
            className="input"
            data-testid="form-shop-input"
            value={draft.shopName}
            onChange={e => setDraft(prev => ({ ...prev, shopName: e.target.value }))}
            placeholder="海底捞、社区老火锅、家里厨房…"
            aria-label="店铺或地点"
            maxLength={60}
          />
          <div className="tiny" style={{ margin: '10px 0 6px' }}>常去品牌 · 点一下自动填入</div>
          <div className="chip-scroll">
            {POPULAR_BRANDS.map(brand => (
              <button
                key={brand.name}
                type="button"
                className={draft.shopName.trim() === brand.name ? 'chip active' : 'chip'}
                onClick={() => pickBrand(brand)}
                style={{ minHeight: 34, fontSize: 12.5, flexShrink: 0 }}
              >
                {brand.name}
              </button>
            ))}
          </div>
        </div>

        {/* 4. 锅底 */}
        <SectionTitle title="锅底" hint="可多选拼锅" right={<span className="tiny">{draft.broths.length > 0 ? '已选 ' + draft.broths.length + '/6' : '至少选 1 种'}</span>} />
        <div
          className="card"
          ref={brothSectionRef}
          aria-invalid={brothMissing}
          data-testid="form-broth-section"
          style={{ padding: 14, ...(brothMissing ? { border: '1.5px solid var(--brand)', boxShadow: '0 0 0 3px var(--brand-soft)' } : {}) }}
        >
          {brothMissing && <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand)', marginBottom: 8 }}>请至少选择一种锅底（可多选拼锅）</div>}
          <div className="chip-row">
            {BROTHS.map(b => {
              const selected = draft.broths.includes(b.key);
              return (
                <button
                  key={b.key}
                  type="button"
                  aria-pressed={selected}
                  className="chip"
                  onClick={() => toggleBroth(b.key)}
                  style={{
                    minHeight: 38,
                    fontWeight: selected ? 700 : 600,
                    ...(selected ? { background: b.color + '1A', color: 'var(--text)', borderColor: b.color } : {}),
                  }}
                >
                  {selected && <Check size={12} />} {b.name}
                </button>
              );
            })}
            {draft.broths.filter(k => !BROTH_MAP[k]).map(custom => {
              const color = brothColor(custom);
              return (
                <button
                  key={custom}
                  type="button"
                  aria-pressed={true}
                  className="chip active"
                  title="点击移除自定义锅底"
                  onClick={() => toggleBroth(custom)}
                  style={{ minHeight: 38, background: color + '1A', color: 'var(--text)', borderColor: color, fontWeight: 700 }}
                >
                  {brothLabel(custom)} <X size={12} />
                </button>
              );
            })}
          </div>
          <div className="flex gap8" style={{ marginTop: 10 }}>
            <input
              type="text"
              className="input"
              value={customBroth}
              onChange={e => setCustomBroth(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomBroth(); } }}
              placeholder="自定义锅底，如酸菜白肉锅"
              aria-label="自定义锅底"
              maxLength={12}
              style={{ flex: 1, minHeight: 44 }}
            />
            <button type="button" className="btn-secondary" style={{ minHeight: 44, padding: '0 16px', flexShrink: 0 }} onClick={addCustomBroth} disabled={!customBroth.trim()}>添加</button>
          </div>
        </div>

        {/* 5. 辣度 */}
        <SectionTitle title="辣度" right={<span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand)' }}>{SPICY_LABELS[draft.spicyLevel]}</span>} />
        <div role="group" aria-label="辣度" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
          {SPICY_LEVELS.map(level => {
            const active = draft.spicyLevel === level;
            return (
              <button
                key={level}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft(prev => ({ ...prev, spicyLevel: level }))}
                style={{
                  minHeight: 64,
                  borderRadius: 14,
                  padding: '8px 2px 7px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 3,
                  background: active ? 'var(--brand)' : 'var(--card-solid)',
                  border: active ? '1.5px solid var(--brand)' : '1px solid var(--border)',
                  color: active ? '#fff' : 'var(--text-2)',
                  boxShadow: active ? '0 6px 14px var(--brand-soft-strong)' : 'none',
                  transition: 'all 0.15s',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1, height: 14 }}>
                  {level === 0
                    ? <Flame size={13} style={{ opacity: active ? 0.55 : 0.3 }} />
                    : Array.from({ length: level }, (_, i) => <Flame key={i} size={12} fill="currentColor" strokeWidth={1.5} />)}
                </span>
                <span style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{SPICY_LABELS[level]}</span>
              </button>
            );
          })}
        </div>

        {/* 6. 涮菜标签 */}
        <SectionTitle title="涮菜" hint="可多选" right={<span className="tiny">{draft.ingredients.length > 0 ? '已选 ' + draft.ingredients.length + ' 样' : '挑几样必点的'}</span>} />
        <div className="card" style={{ padding: 14 }}>
          <div style={{ borderRadius: 12, background: draft.ingredients.length > 0 ? 'var(--brand-soft)' : 'var(--surface-muted)', padding: '9px 10px' }}>
            {draft.ingredients.length > 0 ? (
              <div>
                <div className="flex between" style={{ marginBottom: 6 }}>
                  <span className="flex gap8" style={{ alignItems: 'center' }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>已选 {draft.ingredients.length} 样</span>
                    <span className="pill" style={{ background: 'var(--card-solid)', color: 'var(--brand)', fontSize: 10.5, padding: '1px 7px' }}>{draft.ingredients.length}</span>
                  </span>
                  <button type="button" onClick={() => setDraft(prev => ({ ...prev, ingredients: [] }))} style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand)', minHeight: 28, padding: '0 4px' }}>一键清空</button>
                </div>
                <div className="chip-row" style={{ gap: 6 }}>
                  {draft.ingredients.map(item => (
                    <button key={item} type="button" onClick={() => toggleIngredientKey(item)} className="chip active" title="点击移除" style={{ minHeight: 30, padding: '4px 9px', fontSize: 12, gap: 3 }}>
                      {ingredientLabel(item)} <X size={11} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: 'var(--text-3)', textAlign: 'center', padding: '2px 0' }}>还没选涮菜，从下面挑几样，或者添加自定义食材</div>
            )}
          </div>

          {INGREDIENT_GROUPS.map((group, idx) => {
            if (idx >= 3 && !showAllGroups) return null;
            const Icon = GROUP_ICONS[group.icon] || UtensilsCrossed;
            const selectedCount = group.items.filter(i => draft.ingredients.includes(i.key)).length;
            return (
              <div key={group.key}>
                <div className="flex gap8" style={{ margin: '12px 2px 7px' }}>
                  <Icon size={14} color="var(--brand)" />
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{group.label}</span>
                  {selectedCount > 0 && <span className="pill" style={{ background: 'var(--brand-soft)', color: 'var(--brand)', fontSize: 10.5, padding: '1px 7px' }}>{selectedCount}</span>}
                </div>
                <div className="chip-row" style={{ gap: 7 }}>
                  {group.items.map(item => {
                    const selected = draft.ingredients.includes(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={selected}
                        className={selected ? 'chip active' : 'chip'}
                        onClick={() => toggleIngredientKey(item.key)}
                        style={{ minHeight: 36, padding: '6px 11px', fontSize: 12.5 }}
                      >
                        {selected && <Check size={12} />} {item.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {INGREDIENT_GROUPS.length > 3 && (
            <button type="button" onClick={() => setShowAllGroups(v => !v)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, width: '100%', minHeight: 40, marginTop: 10, fontSize: 12.5, fontWeight: 700, color: 'var(--brand)' }}>
              {showAllGroups ? <ChevronUp size={14} /> : <ChevronDown size={14} />} {showAllGroups ? '收起更多食材分类' : '展开更多食材分类'}
            </button>
          )}

          <div className="flex gap8" style={{ marginTop: 10 }}>
            <input
              type="text"
              className="input"
              value={customIngredient}
              onChange={e => setCustomIngredient(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomIngredient(); } }}
              placeholder="自定义食材，如：炸响铃"
              aria-label="自定义食材"
              maxLength={16}
              style={{ flex: 1, minHeight: 44 }}
            />
            <button type="button" className="btn-secondary" style={{ minHeight: 44, padding: '0 16px', flexShrink: 0 }} onClick={addCustomIngredient} disabled={!customIngredient.trim()}>添加</button>
          </div>

          <div className="flex between gap8" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <button type="button" className="btn-outline" style={{ minHeight: 40, fontSize: 13, padding: '0 14px' }} onClick={copyLastIngredients} disabled={!lastRecord}>
              <History size={14} /> 带入上次食材
            </button>
            {lastRecord ? (
              <span className="tiny" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                上次：{lastRecord.shopName || '未命名'} · {formatChineseDate(lastRecord.date)}
              </span>
            ) : (
              <span className="tiny" style={{ flex: 1 }}>还没有历史记录可带入</span>
            )}
          </div>
        </div>

        {/* 7. 账单金额与人数 */}
        <SectionTitle title="账单与人数" hint="人均实时算" />
        <div className="card" style={{ padding: 14 }}>
          <FieldLabel right={<span className="tiny">免单可留空或填 0</span>}>账单金额（元）</FieldLabel>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--surface-muted)', borderRadius: 14, padding: '5px 14px', border: '1px solid var(--border)' }}>
            <span aria-hidden="true" style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-3)', lineHeight: 1 }}>¥</span>
            <input
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              data-testid="form-amount-input"
              aria-label="账单金额（元）"
              placeholder="0.00"
              value={draft.amountYuanText}
              onChange={e => {
                const nextValue = sanitizeAmountInput(e.target.value);
                setDraft(prev => ({ ...prev, amountYuanText: nextValue }));
              }}
              onBlur={normalizeAmountBlur}
              style={{ flex: 1, minWidth: 0, width: '100%', background: 'transparent', border: 'none', outline: 'none', padding: 0, fontSize: 26, fontWeight: 800, color: 'var(--text)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.3, minHeight: 44 }}
            />
          </div>

          <div className="flex between" style={{ alignItems: 'center', marginTop: 12 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>就餐人数</div>
              <div className="tiny" style={{ marginTop: 1 }}>1–50 人</div>
            </div>
            <div className="flex gap8">
              <button type="button" data-testid="people-minus" aria-label="减少人数" onClick={() => changePeople(-1)} disabled={draft.peopleCount <= 1} style={STEP_BTN_STYLE}>
                <Minus size={17} />
              </button>
              <div aria-live="polite" style={{ minWidth: 48, textAlign: 'center' }}>
                <div className="num" style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)', lineHeight: 1.1 }}>{draft.peopleCount}</div>
                <div style={{ fontSize: 10.5, color: 'var(--text-3)' }}>人</div>
              </div>
              <button type="button" data-testid="people-plus" aria-label="增加人数" onClick={() => changePeople(1)} disabled={draft.peopleCount >= 50} style={STEP_BTN_STYLE}>
                <Plus size={17} />
              </button>
            </div>
          </div>

          <div className="flex between" style={{ marginTop: 12, padding: '10px 12px', borderRadius: 12, background: 'var(--brand-soft)' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>人均 <span className="num" style={{ color: 'var(--brand)' }}>{formatYuan(perCap)}</span></div>
              <div className="tiny" style={{ marginTop: 1 }}>AA 制精确到分</div>
            </div>
            <span className="pill" style={{ background: 'var(--card-solid)', color: 'var(--brand)' }}>{draft.peopleCount} 人分摊</span>
          </div>
        </div>

        {/* 8. 蘸料（可选） */}
        <SectionTitle title="蘸料" hint="可选 · 点一下整碟带入" right={draft.sauces.length > 0 ? <span className="tiny">已选 {draft.sauces.length} 味</span> : undefined} />
        <div className="card" style={{ padding: 14 }}>
          <div className="chip-scroll">
            {SAUCE_PRESETS.map(preset => {
              const active = preset.items.every(it => draft.sauces.includes(it));
              return (
                <button
                  key={preset.name}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'chip active' : 'chip'}
                  title={preset.items.join(' + ')}
                  onClick={() => toggleSauceItems(preset.items)}
                  style={{ flexShrink: 0, minHeight: 36 }}
                >
                  {active && <Check size={12} />} {preset.name}
                </button>
              );
            })}
          </div>
          {userSauces.length > 0 && (
            <>
              <div className="tiny" style={{ margin: '10px 0 6px' }}>我的蘸料</div>
              <div className="chip-scroll">
                {userSauces.map(sauce => {
                  const active = sauce.items.length > 0 && sauce.items.every(it => draft.sauces.includes(it));
                  return (
                    <button
                      key={sauce.id}
                      type="button"
                      aria-pressed={active}
                      className={active ? 'chip active' : 'chip'}
                      title={sauce.items.join(' + ')}
                      onClick={() => toggleSauceItems(sauce.items)}
                      style={{ flexShrink: 0, minHeight: 36 }}
                    >
                      {active && <Check size={12} />} {sauce.name}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {draft.sauces.length > 0 && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '0.5px solid var(--border)' }}>
              <div className="flex between" style={{ marginBottom: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>已选 {draft.sauces.length} 味</span>
                <button type="button" onClick={() => setDraft(prev => ({ ...prev, sauces: [] }))} style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand)', minHeight: 28, padding: '0 4px' }}>清空</button>
              </div>
              <div className="chip-row" style={{ gap: 6 }}>
                {draft.sauces.map(item => (
                  <button key={item} type="button" className="chip active" title="点击移除" onClick={() => removeSauceItem(item)} style={{ minHeight: 30, padding: '4px 9px', fontSize: 12, gap: 3 }}>
                    {item} <X size={11} />
                  </button>
                ))}
              </div>
            </div>
          )}
          {draft.sauces.length === 0 && userSauces.length === 0 && (
            <div className="tiny" style={{ marginTop: 8 }}>不选也没关系，蘸料只是加分项</div>
          )}
        </div>

        {/* 9. 评分与点评 */}
        <SectionTitle title="评分与点评" hint="给这一锅留句话" />
        <div className="card" style={{ padding: 14 }}>
          <div className="flex between" style={{ minHeight: 40 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>这一锅打几分</span>
            <StarRow value={draft.rating} onChange={v => setDraft(prev => ({ ...prev, rating: v }))} size={26} />
          </div>
          <div className="divider" style={{ margin: '10px 0 12px' }} />

          <FieldLabel>同行人（可选）</FieldLabel>
          <input
            type="text"
            className="input"
            value={draft.companions}
            onChange={e => setDraft(prev => ({ ...prev, companions: e.target.value }))}
            placeholder="和对象 / 同事聚餐 / 一个人也要好好吃"
            aria-label="同行人"
            maxLength={40}
            style={{ minHeight: 44 }}
          />

          <div style={{ marginTop: 12 }}>
            <FieldLabel right={<span className="tiny">HH:mm</span>}>用餐时间（可选）</FieldLabel>
            <input
              type="time"
              className="input"
              value={draft.mealTime}
              onChange={e => setDraft(prev => ({ ...prev, mealTime: e.target.value }))}
              aria-label="用餐时间"
              style={{ minHeight: 44, fontVariantNumeric: 'tabular-nums' }}
            />
            <div className="tiny" style={{ marginTop: 5 }}>记下几点开涮，深夜的那一锅也有迹可循</div>
          </div>

          <div style={{ marginTop: 12 }}>
            <FieldLabel right={<span className="tiny">{draft.note.length}/200</span>}>一句话点评（可选）</FieldLabel>
            <textarea
              className="textarea"
              value={draft.note}
              onChange={e => setDraft(prev => ({ ...prev, note: e.target.value.slice(0, 200) }))}
              placeholder="今天哪口最惊艳？……"
              aria-label="一句话点评"
              rows={3}
              maxLength={200}
              style={{ minHeight: 84 }}
            />
          </div>
        </div>

        {/* 10. 底部固定保存栏 */}
        <div style={STICKY_BAR_STYLE}>
          {validationHint && !saving && (
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--brand)', textAlign: 'center', marginBottom: 7 }}>{validationHint}</div>
          )}
          <button
            type="button"
            data-testid="form-save-btn"
            className="btn-primary"
            onClick={() => { void handleSave(); }}
            disabled={saving || aiPhase === 'compressing'}
            style={{ width: '100%', minHeight: 50 }}
          >
            {saving ? <Loader2 size={18} className="hotpot-spin" /> : isEditing ? <Check size={18} /> : <Sparkles size={17} />}
            {saving ? '正在保存…' : isEditing ? '保存修改' : '保存这一锅'}
          </button>
        </div>
      </Sheet>

      <ActionSheet
        open={confirmCloseOpen}
        title="放弃这锅记录？"
        message={isEditing ? '修改还没有保存，离开后会丢失。' : '填好的内容还没有保存，离开后会丢失。'}
        actions={[{ label: '放弃并关闭', destructive: true, onClick: doClose }]}
        cancelText="继续填写"
        onCancel={() => setConfirmCloseOpen(false)}
      />

      <QwenSettingsSheet open={aiSettingsOpen} onClose={() => setAiSettingsOpen(false)} />
    </>
  );
}
