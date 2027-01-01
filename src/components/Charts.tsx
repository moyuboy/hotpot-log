import React from 'react';

export function ProgressRing({ percent, size = 116, stroke = 11, color = 'var(--brand)', trackColor = 'var(--surface-muted)', children }: {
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
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: height + 34, paddingTop: 18 }}>
      {bars.map((b, i) => {
        const h = b.value > 0 ? Math.max(10, Math.round((b.value / max) * (height - 26))) : 4;
        return (
          <button key={i} type="button" onClick={() => onBarClick?.(i)} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%', transform: 'none' }} title={valueLabel ? valueLabel(b.value) : String(b.value)}>
            <span className="num" style={{ fontSize: 9.5, color: b.value > 0 ? 'var(--text-2)' : 'transparent', marginBottom: 4, fontWeight: 600 }}>{b.value}</span>
            <div style={{ width: '70%', maxWidth: 20, height: h, borderRadius: 5, background: b.value > 0 ? (b.highlight ? 'var(--brand)' : 'linear-gradient(180deg, #F47D5B, var(--brand))') : 'var(--surface-muted)', opacity: b.highlight ? 1 : b.value > 0 ? 0.88 : 1, transition: 'height 0.5s ease' }} />
            <span style={{ fontSize: 10, color: b.highlight ? 'var(--brand)' : 'var(--text-3)', marginTop: 6, fontWeight: b.highlight ? 700 : 500, whiteSpace: 'nowrap' }}>{b.label}</span>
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
    if (count <= 0) return 'var(--surface-muted-2)';
    if (count === 1) return '#F5A68E';
    if (count === 2) return '#EC6746';
    return '#B92316';
  };
  const labels = ['一', '', '三', '', '五', '', '日'];
  const CELL = 11, GAP = 3;
  const gridMinWidth = weeks * CELL + Math.max(0, weeks - 1) * GAP;
  return (
    <div>
      <div style={{ overflowX: 'auto', paddingBottom: 2 }} className="no-scrollbar" data-testid="heatmap-scroll">
        <div style={{ display: 'flex', gap: 6, width: 'max-content', minWidth: '100%' }}>
          <div style={{ display: 'grid', gridTemplateRows: `repeat(7, ${CELL}px)`, rowGap: GAP, fontSize: 10, color: 'var(--text-3)', paddingTop: 16, flexShrink: 0 }} aria-hidden="true">
            {labels.map((l, i) => <span key={i} style={{ lineHeight: `${CELL}px`, width: 12 }}>{l}</span>)}
          </div>
          <div style={{ width: gridMinWidth, flexShrink: 0 }}>
            <div style={{ position: 'relative', height: 13, marginBottom: 3, fontSize: 10, color: 'var(--text-3)' }} aria-hidden="true">
              {monthLabels.map((m, i) => {
                const nextLeft = i + 1 < monthLabels.length ? monthLabels[i + 1].weekIndex : weeks;
                const safeWeek = Math.min(m.weekIndex, Math.max(0, weeks - 1));
                void nextLeft;
                return (
                  <span key={m.month} style={{ position: 'absolute', left: safeWeek * (CELL + GAP), whiteSpace: 'nowrap' }}>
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
                        aria-label={`${cell.date} 吃了 ${cell.count} 顿火锅`}
                        aria-pressed={isSel}
                        tabIndex={cell.count > 0 || isSel ? 0 : -1}
                        onClick={() => cell.date && onSelectDate?.(cell.date)}
                        style={{ width: CELL, height: CELL, minHeight: CELL, padding: 0, borderRadius: 3, background: colorFor(cell.count), outline: isSel ? '2px solid var(--text)' : 'none', outlineOffset: 1, transform: 'none' }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8, fontSize: 10.5, color: 'var(--text-3)' }}>
        <span>← 左右滑动查看全年 →</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span>{year} · 少</span>
          {[0, 1, 2, 3].map(n => <span key={n} style={{ width: 11, height: 11, borderRadius: 3, background: colorFor(n) }} />) }
          <span>多</span>
        </span>
      </div>
    </div>
  );
}

export function DonutChart({ segments, size = 120, centerLabel, centerSub }: {
  segments: { value: number; color: string; label: string }[]; size?: number; centerLabel?: string; centerSub?: string;
}) {
  const stroke = 16;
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
          {centerLabel && <div style={{ fontSize: 18, fontWeight: 800 }} className="num">{centerLabel}</div>}
          {centerSub && <div style={{ fontSize: 10.5, color: 'var(--text-3)' }}>{centerSub}</div>}
        </div>
      )}
    </div>
  );
}
