import React from 'react';
import { Utensils, Sparkles, ChevronRight } from 'lucide-react';
import type { HotpotRecord } from '../domain/types';
import { SCENE_LABELS, brothColor, brothLabel, ingredientLabel } from '../domain/constants';
import { formatChineseDate, weekdayLabel } from '../domain/date';
import { formatYuan } from '../domain/money';
import { perCapitaOfRecord } from '../domain/stats';
import { SpicyPeppers, StarRow } from './Artwork';

export function RecordCard({ record, photos, onClick, compact = false }: {
  record: HotpotRecord;
  photos?: Record<string, { dataUrl: string; thumbDataUrl?: string }>;
  onClick?: () => void;
  compact?: boolean;
}) {
  const coverId = record.photoIds?.[0];
  const cover = coverId && photos ? (photos[coverId]?.thumbDataUrl || photos[coverId]?.dataUrl) : undefined;
  return (
    <button type="button" className="card" onClick={onClick} style={{ width: '100%', textAlign: 'left', display: 'block', cursor: onClick ? 'pointer' : 'default' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ width: 50, borderRadius: 14, background: 'var(--brand-soft)', color: 'var(--brand)', padding: '7px 0', textAlign: 'center', flexShrink: 0 }}>
          <div className="num" style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.1 }}>{Number(record.date.slice(8, 10))}</div>
          <div style={{ fontSize: 10.5, fontWeight: 600, marginTop: 3 }}>{Number(record.date.slice(5, 7))}月</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 5 }}>
                {record.aiRecognized && <Sparkles size={13} color="var(--brand)" style={{ flexShrink: 0 }} />}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{record.shopName}</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                <span>{formatChineseDate(record.date)} · {weekdayLabel(record.date)}</span>
                <span>·</span>
                <span>{SCENE_LABELS[record.scene] || '堂食'}</span>
                {record.isSample && <span className="pill" style={{ background: 'var(--surface-muted)', color: 'var(--text-2)', padding: '1px 6px', fontSize: 10 }}>示例</span>}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div className="num" style={{ fontSize: 17, fontWeight: 800, color: 'var(--text)' }}>{formatYuan(record.amountCents)}</div>
              <div className="num" style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>{record.peopleCount}人 · 人均 {formatYuan(perCapitaOfRecord(record))}</div>
            </div>
          </div>
          <div className="flex between" style={{ marginTop: 9, flexWrap: 'wrap', gap: 6 }}>
            <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>
              {record.broths.slice(0, 3).map(b => (
                <span key={b} className="pill" style={{ background: 'var(--surface-muted)', color: 'var(--text-2)', gap: 4 }}><i aria-hidden="true" style={{ width: 6, height: 6, borderRadius: '50%', background: brothColor(b), display: 'inline-block', flexShrink: 0 }} />{brothLabel(b)}</span>
              ))}
              <SpicyPeppers level={record.spicyLevel} size={12} />
            </div>
            <StarRow value={record.rating} size={16} />
          </div>
          {!compact && record.ingredients.length > 0 && (
            <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 8, display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              <Utensils size={12} style={{ flexShrink: 0, color: 'var(--text-3)' }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {record.ingredients.slice(0, 8).map(ingredientLabel).join(' · ')}{record.ingredients.length > 8 ? ` 等${record.ingredients.length}样` : ''}</span>
            </div>
          )}
          {record.note && !compact && <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 6, fontStyle: 'italic' }}>“{record.note}”</div>}
        </div>
        {cover ? (
          <img src={cover} alt={record.shopName} style={{ width: 58, height: 58, borderRadius: 12, objectFit: 'cover', flexShrink: 0 }} />
        ) : onClick ? (
          <ChevronRight size={16} color="var(--text-3)" style={{ flexShrink: 0, marginTop: 4 }} />
        ) : null}
      </div>
    </button>
  );
}
