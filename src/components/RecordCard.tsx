import React from 'react';
import { Utensils, Sparkles, Star } from 'lucide-react';
import type { HotpotRecord } from '../domain/types';
import { SCENE_LABELS, brothColor, brothLabel, ingredientLabel } from '../domain/constants';
import { formatChineseDate, weekdayLabel } from '../domain/date';
import { formatYuan } from '../domain/money';
import { perCapitaOfRecord } from '../domain/stats';
import { SpicyPeppers } from './Artwork';

export function RecordCard({ record, photos, onClick, compact = false }: {
  record: HotpotRecord;
  photos?: Record<string, { dataUrl: string; thumbDataUrl?: string }>;
  onClick?: () => void;
  compact?: boolean;
}) {
  const coverId = record.photoIds?.[0];
  const cover = coverId && photos ? (photos[coverId]?.thumbDataUrl || photos[coverId]?.dataUrl) : undefined;
  return (
    <button type="button" className="card" onClick={onClick} style={{ width: '100%', textAlign: 'left', display: 'block', cursor: onClick ? 'pointer' : 'default', padding: 14 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ width: 46, borderRadius: 12, background: 'var(--surface-muted)', color: 'var(--text-2)', padding: '7px 0 6px', textAlign: 'center', flexShrink: 0 }}>
          <div className="num" style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.1, color: 'var(--text)' }}>{Number(record.date.slice(8, 10))}</div>
          <div className="num" style={{ fontSize: 12, fontWeight: 500, marginTop: 2, lineHeight: 1.2 }}>{Number(record.date.slice(5, 7))}月</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, flex: 1 }}>
              {record.aiRecognized && <Sparkles size={13} color="var(--brand)" style={{ flexShrink: 0 }} />}
              <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', letterSpacing: -0.1 }}>{record.shopName}</span>
              {record.isSample && <span className="pill" style={{ background: 'var(--amber-soft)', color: 'var(--amber-ink)', padding: '1px 6px', flexShrink: 0 }}>示例</span>}
            </div>
            <span className="num" style={{ fontSize: 16, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap', flexShrink: 0, letterSpacing: -0.2 }}>{formatYuan(record.amountCents)}</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 4, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.5 }}>
            {formatChineseDate(record.date)} {weekdayLabel(record.date)} · {SCENE_LABELS[record.scene] || '堂食'} · {record.peopleCount} 人 · 人均 {formatYuan(perCapitaOfRecord(record))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 8, minWidth: 0, flexWrap: 'nowrap', overflow: 'hidden' }}>
            {record.broths.slice(0, 2).map(b => (
              <span key={b} className="pill" style={{ gap: 4, flexShrink: 0 }}><i aria-hidden="true" style={{ width: 6, height: 6, borderRadius: '50%', background: brothColor(b), display: 'inline-block', flexShrink: 0 }} />{brothLabel(b)}</span>
            ))}
            {record.broths.length > 2 && <span className="pill" style={{ flexShrink: 0 }}>+{record.broths.length - 2}</span>}
            <SpicyPeppers level={record.spicyLevel} size={12} />
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 12, color: 'var(--text-2)', fontWeight: 600, marginLeft: 'auto', flexShrink: 0 }}>
              <Star size={12} color="var(--gold)" fill="var(--gold)" />
              <span className="num">{record.rating.toFixed(1)}</span>
            </span>
          </div>
          {!compact && record.ingredients.length > 0 && (
            <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 8, display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.5 }}>
              <Utensils size={12} style={{ flexShrink: 0, color: 'var(--text-3)' }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {record.ingredients.slice(0, 8).map(ingredientLabel).join(' · ')}{record.ingredients.length > 8 ? ' 等 ' + record.ingredients.length + ' 样' : ''}</span>
            </div>
          )}
          {record.note && !compact && (
            <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 8, lineHeight: 1.6, paddingLeft: 8, borderLeft: '2px solid var(--border-strong)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{record.note}</div>
          )}
        </div>
        {cover && (
          <img src={cover} alt={record.shopName} style={{ width: 52, height: 52, borderRadius: 12, objectFit: 'cover', flexShrink: 0 }} />
        )}
      </div>
    </button>
  );
}
