import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarDays, Pencil, Trash2, Sparkles, Users, Clock, Soup, Leaf, NotebookPen, Images, X, UtensilsCrossed,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { Sheet, ActionSheet } from './Overlay';
import { StarRow, SpicyPeppers } from './Artwork';
import { brothColor, brothLabel, ingredientLabel, SCENE_LABELS, SPICY_LABELS, INGREDIENT_GROUPS } from '../domain/constants';
import { formatYuan } from '../domain/money';
import { perCapitaOfRecord } from '../domain/stats';
import { weekdayLabel } from '../domain/date';
import type { PhotoEntry } from '../domain/types';

const RATING_WORDS: Record<number, string> = {
  1: '不太满意',
  2: '一般般',
  3: '还不错',
  4: '很满足',
  5: '封神级好吃',
};

const INGREDIENT_GROUP_MAP: Record<string, string> = {};
for (const g of INGREDIENT_GROUPS) {
  for (const item of g.items) INGREDIENT_GROUP_MAP[item.key] = g.key;
}

// 不同食材分组用极浅的暖色底区分，统一保持文字可读
const GROUP_TINTS: Record<string, string> = {
  meat: 'rgba(226, 62, 34, 0.09)',
  offal: 'rgba(200, 64, 44, 0.10)',
  ball: 'rgba(242, 184, 75, 0.18)',
  seafood: 'rgba(64, 140, 180, 0.11)',
  veggie: 'rgba(92, 138, 77, 0.12)',
  soy: 'rgba(154, 107, 63, 0.12)',
  staple: 'rgba(242, 140, 75, 0.13)',
};

function formatFullDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return y + '年' + m + '月' + d + '日 ' + weekdayLabel(date);
}

function DetailSection({ title, icon, children, right }: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <section style={{ marginTop: 18 }}>
      <div className="flex between" style={{ marginBottom: 8 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.3px', margin: 0 }}>
          {icon}
          {title}
        </h3>
        {right}
      </div>
      {children}
    </section>
  );
}

export function RecordDetailSheet({ recordId }: { recordId: string | null }) {
  const storeDetailId = useAppStore(s => s.detailRecordId);
  const id = recordId ?? storeDetailId;
  const record = useAppStore(s => (id ? s.records.find(r => r.id === id) : undefined));
  const photos = useAppStore(s => s.photos);
  const closeDetail = useAppStore(s => s.closeDetail);
  const openEditRecord = useAppStore(s => s.openEditRecord);
  const deleteRecord = useAppStore(s => s.deleteRecord);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewPhotoId, setPreviewPhotoId] = useState<string | null>(null);

  const open = Boolean(id) && Boolean(record);

  // 关闭 / 切换记录时收起确认面板与照片预览
  useEffect(() => {
    if (!open) {
      setConfirmOpen(false);
      setPreviewPhotoId(null);
    }
  }, [open]);

  useEffect(() => {
    setPreviewPhotoId(null);
    setConfirmOpen(false);
  }, [id]);

  const previewPhoto = previewPhotoId ? photos[previewPhotoId] : undefined;

  useEffect(() => {
    if (!previewPhotoId) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setPreviewPhotoId(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [previewPhotoId]);

  const photoList = useMemo<PhotoEntry[]>(() => {
    if (!record) return [];
    const seen = new Set<string>();
    const list: PhotoEntry[] = [];
    for (const pid of record.photoIds || []) {
      if (seen.has(pid)) continue;
      seen.add(pid);
      const entry = photos[pid];
      if (entry) list.push(entry);
    }
    return list;
  }, [record, photos]);

  if (!record) {
    return (
      <Sheet open={false} onClose={closeDetail} title="火锅详情">
        {null}
      </Sheet>
    );
  }

  const perCapita = perCapitaOfRecord(record);
  const ratingWord = RATING_WORDS[record.rating] || '';
  const hasDetails = Boolean(record.companions) || Boolean(record.mealTime) || Boolean(record.sauces && record.sauces.length > 0);

  const detailItems: { key: string; icon: React.ReactNode; label: string; content: React.ReactNode }[] = [];
  if (record.companions) {
    detailItems.push({
      key: 'companions',
      icon: <Users size={16} color="var(--text-3)" />,
      label: '同行人',
      content: record.companions,
    });
  }
  if (record.mealTime) {
    detailItems.push({
      key: 'mealTime',
      icon: <Clock size={16} color="var(--text-3)" />,
      label: '用餐时间',
      content: <span className="num">{record.mealTime}</span>,
    });
  }
  if (record.sauces && record.sauces.length > 0) {
    detailItems.push({
      key: 'sauces',
      icon: <UtensilsCrossed size={16} color="var(--text-3)" />,
      label: '蘸料',
      content: (
        <div className="flex" style={{ flexWrap: 'wrap', gap: 6 }}>
          {record.sauces.map((s, idx) => (
            <span key={s + '-' + idx} className="pill" style={{ background: 'rgba(92, 138, 77, 0.12)', color: 'var(--text)', fontSize: 12.5, padding: '4px 10px', border: '1px solid rgba(92, 138, 77, 0.18)' }}>{s}</span>
          ))}
        </div>
      ),
    });
  }

  const previewSrc = previewPhoto ? (previewPhoto.dataUrl || previewPhoto.thumbDataUrl || '') : '';

  return (
    <>
      <Sheet
        open={open}
        onClose={closeDetail}
        title="火锅详情"
        left={<button type="button" onClick={closeDetail} className="btn-danger-text" style={{ fontSize: 16, minHeight: 36 }}>关闭</button>}
        right={<button type="button" onClick={() => openEditRecord(record.id)} className="btn-danger-text" style={{ fontSize: 16, minHeight: 36, fontWeight: 700 }}>编辑</button>}
      >
        {/* 日期、场景、AI 小标 */}
        <div className="flex" style={{ flexWrap: 'wrap', gap: 6 }}>
          <span className="pill" style={{ background: 'var(--brand-soft)', color: 'var(--brand)', fontSize: 12.5, padding: '5px 11px' }}>
            <CalendarDays size={13} />
            {formatFullDate(record.date)}
          </span>
          <span className="pill" style={{ background: 'var(--surface-muted)', color: 'var(--text-2)', fontSize: 12.5, padding: '5px 11px' }}>
            {SCENE_LABELS[record.scene] || '堂食探店'}
          </span>
          {record.isSample && (
            <span className="pill" style={{ background: 'rgba(242, 184, 75, 0.20)', color: '#9A6A12', fontSize: 12, padding: '5px 10px' }}>示例</span>
          )}
          {record.aiRecognized && (
            <span className="pill" style={{ background: 'var(--brand-soft)', color: 'var(--brand)', fontSize: 12, padding: '5px 10px' }}>
              <Sparkles size={12} />
              Qwen AI 协助记录
            </span>
          )}
        </div>

        {/* 店名大字 */}
        <h2 style={{ margin: '12px 0 0', fontSize: 26, lineHeight: 1.25, fontWeight: 800, letterSpacing: '-0.3px', color: 'var(--text)', wordBreak: 'break-word' }}>
          {record.shopName || '未命名的一锅'}
        </h2>

        {/* 评分 */}
        <div className="flex gap8" style={{ marginTop: 10, flexWrap: 'wrap' }}>
          <StarRow value={record.rating} size={22} />
          <span className="num" style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-2)' }}>{record.rating}.0</span>
          {ratingWord && <span style={{ fontSize: 12.5, color: 'var(--text-3)' }}>{ratingWord}</span>}
        </div>

        {/* 金额 Hero */}
        <div style={{
          display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10,
          marginTop: 14, padding: '14px 16px', borderRadius: 18,
          background: 'linear-gradient(135deg, var(--brand-soft), rgba(242, 184, 75, 0.14))',
          border: '1px solid var(--brand-soft-strong)',
        }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11.5, color: 'var(--text-2)', fontWeight: 600 }}>这一顿花了</div>
            <div className="num" style={{ fontSize: 30, fontWeight: 800, color: 'var(--brand)', lineHeight: 1.15, marginTop: 3, whiteSpace: 'nowrap' }}>{formatYuan(record.amountCents)}</div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div className="flex" style={{ justifyContent: 'flex-end', gap: 5, fontSize: 13, fontWeight: 600, color: 'var(--text-2)' }}>
              <Users size={14} color="var(--text-2)" />
              {record.peopleCount} 人
            </div>
            <div className="num" style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 4, whiteSpace: 'nowrap' }}>
              人均 <b style={{ fontSize: 16, color: 'var(--text)' }}>{formatYuan(perCapita)}</b>
            </div>
          </div>
        </div>

        {/* 锅底与辣度 */}
        <DetailSection title="锅底与辣度" icon={<Soup size={14} />}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11, padding: '12px 14px', borderRadius: 16, background: 'var(--card-solid)', border: '1px solid var(--border)' }}>
            <div>
              <div className="tiny" style={{ marginBottom: 6, fontWeight: 600 }}>锅底</div>
              <div className="flex" style={{ flexWrap: 'wrap', gap: 6 }}>
                {record.broths.length > 0 ? record.broths.map((b, idx) => {
                  const c = brothColor(b);
                  return (
                    <span key={b + '-' + idx} className="pill" style={{ background: c + '20', color: c, fontSize: 12.5, padding: '5px 11px' }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: c, flexShrink: 0 }} />
                      {brothLabel(b)}
                    </span>
                  );
                }) : <span className="tiny">未记录锅底</span>}
              </div>
            </div>
            <div className="divider" style={{ margin: 0 }} />
            <div>
              <div className="tiny" style={{ marginBottom: 6, fontWeight: 600 }}>辣度</div>
              <div className="flex gap8">
                <SpicyPeppers level={record.spicyLevel} size={15} />
                {record.spicyLevel > 0 && (
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{SPICY_LABELS[record.spicyLevel] || '微辣'}</span>
                )}
              </div>
            </div>
          </div>
        </DetailSection>

        {/* 涮菜标签云 */}
        <DetailSection title={'涮菜 · ' + record.ingredients.length + ' 样'} icon={<Leaf size={14} />}>
          {record.ingredients.length > 0 ? (
            <div className="flex" style={{ flexWrap: 'wrap', gap: 6 }}>
              {record.ingredients.map((ing, idx) => {
                const tint = GROUP_TINTS[INGREDIENT_GROUP_MAP[ing] || ''] || 'var(--surface-muted)';
                return (
                  <span key={ing + '-' + idx} className="chip" style={{ minHeight: 30, padding: '4px 11px', fontSize: 12.5, background: tint, color: 'var(--text)', cursor: 'default', border: '1px solid var(--border)' }}>
                    {ingredientLabel(ing)}
                  </span>
                );
              })}
            </div>
          ) : <span className="tiny">没有记录涮菜</span>}
        </DetailSection>

        {/* 同行人 / 时间 / 蘸料 */}
        {hasDetails && (
          <DetailSection title="这一顿的细节">
            <div style={{ borderRadius: 16, background: 'var(--card-solid)', border: '1px solid var(--border)', overflow: 'hidden' }}>
              {detailItems.map((item, idx) => (
                <div key={item.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 14px', borderBottom: idx === detailItems.length - 1 ? 'none' : '0.5px solid var(--border)' }}>
                  <span style={{ marginTop: 2, flexShrink: 0, display: 'inline-flex' }}>{item.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="tiny" style={{ fontWeight: 600, marginBottom: 2 }}>{item.label}</div>
                    <div style={{ fontSize: 14.5, color: 'var(--text)', lineHeight: 1.5, wordBreak: 'break-word' }}>{item.content}</div>
                  </div>
                </div>
              ))}
            </div>
          </DetailSection>
        )}

        {/* 点评手账框 */}
        <DetailSection title="手账点评" icon={<NotebookPen size={14} />}>
          <div style={{
            padding: '14px 16px 14px 18px', borderRadius: 16,
            background: 'repeating-linear-gradient(180deg, rgba(242, 184, 75, 0.10) 0px, rgba(242, 184, 75, 0.10) 27px, rgba(110, 78, 55, 0.08) 28px)',
            border: '1px solid var(--border)', borderLeft: '3px solid var(--brand)',
            fontSize: 14.5, lineHeight: '28px', color: record.note ? 'var(--text)' : 'var(--text-3)',
            whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          }}>
            {record.note ? <>&ldquo;{record.note}&rdquo;</> : '还没有写点评，点右上角「编辑」补一句吧'}
          </div>
        </DetailSection>

        {/* 照片 */}
        {photoList.length > 0 && (
          <DetailSection title={'照片 · ' + photoList.length + ' 张'} icon={<Images size={14} />}>
            <div style={{ display: 'grid', gridTemplateColumns: photoList.length === 1 ? '1fr' : 'repeat(3, 1fr)', gap: 8 }}>
              {photoList.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreviewPhotoId(p.id)}
                  aria-label="查看大图"
                  style={{ position: 'relative', padding: 0, borderRadius: 14, overflow: 'hidden', aspectRatio: photoList.length === 1 ? '16 / 10' : '1 / 1', background: 'var(--surface-muted)', border: '1px solid var(--border)', transform: 'none', display: 'block' }}
                >
                  <img
                    src={p.thumbDataUrl || p.dataUrl}
                    alt="火锅照片"
                    loading="lazy"
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </button>
              ))}
            </div>
          </DetailSection>
        )}

        {record.isSample && (
          <div className="tiny" style={{ marginTop: 16, lineHeight: 1.6 }}>
            这是一条示例记录，可在「我的」中清除示例数据，不会计入正式账本。
          </div>
        )}

        {/* 底部操作 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 22 }}>
          <button type="button" className="btn-outline" onClick={() => openEditRecord(record.id)} style={{ flex: 1, minHeight: 48 }}>
            <Pencil size={16} />
            编辑记录
          </button>
          <button
            type="button"
            className="btn-danger-text"
            onClick={() => setConfirmOpen(true)}
            style={{ minHeight: 48, padding: '0 18px', borderRadius: 999, border: '1px solid rgba(217, 48, 37, 0.24)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 15, background: 'var(--card-solid)', flexShrink: 0 }}
          >
            <Trash2 size={16} />
            删除
          </button>
        </div>
      </Sheet>

      <ActionSheet
        open={confirmOpen && open}
        title="删除这顿火锅？"
        message="确定删除这顿火锅记录吗？删除后可在提示期间撤销。"
        actions={[{
          label: '删除记录',
          destructive: true,
          onClick: () => {
            setConfirmOpen(false);
            void deleteRecord(record.id);
          },
        }]}
        onCancel={() => setConfirmOpen(false)}
      />

      {previewPhoto && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="照片预览"
          onClick={() => setPreviewPhotoId(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(8, 6, 5, 0.94)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 'calc(20px + var(--safe-top)) 12px calc(20px + var(--safe-bottom))',
            animation: 'fadeIn 0.2s ease-out',
          }}
        >
          <img
            src={previewSrc}
            alt="火锅照片大图"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 12, boxShadow: '0 20px 60px rgba(0, 0, 0, 0.5)' }}
          />
          <button
            type="button"
            aria-label="关闭预览"
            onClick={(e) => { e.stopPropagation(); setPreviewPhotoId(null); }}
            style={{ position: 'absolute', top: 'calc(14px + var(--safe-top))', right: 14, width: 44, height: 44, borderRadius: '50%', background: 'rgba(255, 255, 255, 0.16)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: 'none' }}
          >
            <X size={22} />
          </button>
          <div style={{ position: 'absolute', bottom: 'calc(18px + var(--safe-bottom))', left: 0, right: 0, textAlign: 'center', color: 'rgba(255, 255, 255, 0.65)', fontSize: 12, pointerEvents: 'none' }}>
            点击空白处关闭
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
