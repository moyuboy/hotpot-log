import React from 'react';
import { formatFullChineseDate } from '../domain/date';

export function ProgressRing({ percent, size = 116, stroke = 11, color = 'var(--brand-fill)', trackColor = 'var(--surface-muted)', children }: {
  percent: number; size?: number; stroke?: number; color?: string; trackColor?: string; children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, percent));
  const offset = c * (1 - clamped);
  return (
    <div style={{ width: size, height: size, position: 'relative', flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={offset} style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1)' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>{children}</div>
    </div>
  );
}

export function BarChart({ bars, valueLabel, height = 140, onBarClick }: {
  bars: { label: string; value: number; highlight?: boolean }[]; valueLabel?: (v: number) => string; height?: number; onBarClick?: (idx: number) => void;
}) {
  const max = Math.max(1, ...bars.map(b => b.value));
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: height + 42, paddingTop: 18 }}>
      {bars.map((b, i) => {
        const h = b.value > 0 ? Math.max(10, Math.round((b.value / max) * (height - 26))) : 4;
        return (
          <button key={i} type="button" className="bar-col" onClick={() => onBarClick?.(i)} title={valueLabel ? valueLabel(b.value) : String(b.value)} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%', padding: '0 2px' }}>
            <span className="num" style={{ fontSize: 12, color: b.value > 0 ? 'var(--text-2)' : 'transparent', marginBottom: 4, fontWeight: 500, lineHeight: 1.2 }}>{b.value}</span>
            <div style={{ width: '62%', maxWidth: 18, height: h, borderRadius: 5, background: b.value > 0 ? 'var(--brand-fill)' : 'var(--surface-muted)', opacity: b.value > 0 ? (b.highlight ? 1 : 0.42) : 1, transition: 'height 0.5s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s' }} />
            <span className="num" style={{ fontSize: 12, color: b.highlight ? 'var(--brand)' : 'var(--text-3)', marginTop: 6, fontWeight: b.highlight ? 600 : 400, whiteSpace: 'nowrap', lineHeight: 1.3 }}>{b.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function HeatmapGrid({ year, cells, weeks, monthLabels, onSelectDate, selectedDate }: {
  year: number;
  cells: { date: string; count: number; weekIndex: number; weekday: number }[];
  weeks: number;
  monthLabels: { month: number; weekIndex: number }[];
  onSelectDate?: (date: string) => void;
  selectedDate?: string;
}) {
  const grid: ({ date: string; count: number } | null)[][] = Array.from({ length: 7 }, () => Array.from({ length: weeks }, () => null));
  for (const c of cells) {
    if (c.weekday >= 0 && c.weekday < 7 && c.weekIndex < weeks) grid[c.weekday][c.weekIndex] = { date: c.date, count: c.count };
  }
  const colorFor = (count: number) => {
    if (count <= 0) return 'var(--heat-0)';
    if (count === 1) return 'var(--heat-1)';
    if (count === 2) return 'var(--heat-2)';
    if (count === 3) return 'var(--heat-3)';
    return 'var(--heat-4)';
  };
  const labels = ['一', '', '三', '', '五', '', '日'];
  const CELL = 12, GAP = 3;
  const gridMinWidth = weeks * CELL + Math.max(0, weeks - 1) * GAP;
  return (
    <div>
      <div style={{ overflowX: 'auto', paddingBottom: 2 }} className="no-scrollbar" data-testid="heatmap-scroll">
        <div style={{ display: 'flex', gap: 6, width: 'max-content', minWidth: '100%' }}>
          <div style={{ display: 'grid', gridTemplateRows: `repeat(7, ${CELL}px)`, rowGap: GAP, fontSize: 12, color: 'var(--text-3)', paddingTop: 18, flexShrink: 0, lineHeight: 1 }} aria-hidden="true">
            {labels.map((l, i) => <span key={i} style={{ lineHeight: `${CELL}px`, width: 14 }}>{l}</span>)}
          </div>
          <div style={{ width: gridMinWidth, flexShrink: 0 }}>
            <div style={{ position: 'relative', height: 16, marginBottom: 2, fontSize: 12, color: 'var(--text-3)', lineHeight: 1.2 }} aria-hidden="true">
              {monthLabels.map((m) => {
                const safeWeek = Math.min(m.weekIndex, Math.max(0, weeks - 1));
                return (
                  <span key={m.month} className="num" style={{ position: 'absolute', left: safeWeek * (CELL + GAP), whiteSpace: 'nowrap' }}>
                    {m.month}月
                  </span>
                );
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${weeks}, ${CELL}px)`, gap: GAP }}>
              {Array.from({ length: weeks }, (_, w) => (
                <div key={w} style={{ display: 'grid', gridTemplateRows: `repeat(7, ${CELL}px)`, gap: GAP }}>
                  {grid.map((row, wd) => {
                    const cell = row[w];
                    if (!cell || !cell.date) return <span key={wd} />;
                    const isSel = selectedDate === cell.date;
                    return (
                      <button
                        key={wd}
                        type="button"
                        className="heat-cell"
                        aria-label={formatFullChineseDate(cell.date) + ' 吃了 ' + cell.count + ' 顿火锅'}
                        aria-pressed={isSel}
                        tabIndex={cell.count > 0 || isSel ? 0 : -1}
                        onClick={() => cell.date && onSelectDate?.(cell.date)}
                        style={{ width: CELL, height: CELL, minHeight: CELL, padding: 0, borderRadius: 3, background: colorFor(cell.count), boxShadow: isSel ? '0 0 0 2px var(--text)' : 'none', outline: isSel ? 'none' : undefined }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10, fontSize: 12, color: 'var(--text-3)', lineHeight: 1.4 }}>
        <span>← 左右滑动查看全年 →</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span>{year} · 少</span>
          {[0, 1, 2, 3, 4].map(n => <span key={n} style={{ width: 11, height: 11, borderRadius: 3, background: colorFor(n) }} />) }
          <span>多</span>
        </span>
      </div>
    </div>
  );
}

export function DonutChart({ segments, size = 120, centerLabel, centerSub }: {
  segments: { value: number; color: string; label: string }[]; size?: number; centerLabel?: string; centerSub?: string;
}) {
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((s, x) => s + x.value, 0);
  let acc = 0;
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-muted)" strokeWidth={stroke} />
        {total > 0 && segments.filter(s => s.value > 0).map((s, i) => {
          const frac = s.value / total;
          const dash = frac * c;
          const offset = -acc * c;
          acc += frac;
          return <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={stroke} strokeDasharray={`${Math.max(0, dash - 1.5)} ${c}`} strokeDashoffset={offset} />;
        })}
      </svg>
      {(centerLabel || centerSub) && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          {centerLabel && <div style={{ fontSize: 19, fontWeight: 600, lineHeight: 1.2 }} className="num">{centerLabel}</div>}
          {centerSub && <div style={{ fontSize: 12, color: 'var(--text-3)', lineHeight: 1.35, marginTop: 1 }}>{centerSub}</div>}
        </div>
      )}
    </div>
  );
}
