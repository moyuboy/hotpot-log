import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, X, ChevronLeft, ChevronRight, CalendarDays, List, Pencil, Trash2, Plus, RotateCcw, SearchX, Soup, Sparkles,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { RecordFilterState } from '../store/useAppStore';
import { RecordCard } from '../components/RecordCard';
import { ActionSheet } from '../components/Overlay';
import { HotpotIllustration } from '../components/Artwork';
import { BROTHS, SCENE_LABELS, SPICY_LABELS, brothLabel, ingredientLabel } from '../domain/constants';
import { formatChineseDate, todayString, weekdayLabel } from '../domain/date';
import { formatYuan } from '../domain/money';
import type { HotpotRecord, SceneType, SpicyLevel } from '../domain/types';

const SWIPE_ACTION_WIDTH = 152;
const SWIPE_OPEN_THRESHOLD = 80;
const SCENE_KEYS: SceneType[] = ['dine_in', 'home', 'takeout', 'camping'];
const SCENE_SHORT: Record<SceneType, string> = { dine_in: '堂食', home: '在家', takeout: '外卖', camping: '露营' };

type YearScope = 'selected' | 'all' | number;

function shiftMonthKey(monthKey: string, delta: number): string {
  const parts = monthKey.split('-').map(Number);
  const y = parts[0];
  const m = parts[1];
  const total = y * 12 + (m - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = ((total % 12) + 12) % 12 + 1;
  return String(ny).padStart(4, '0') + '-' + String(nm).padStart(2, '0');
}

/** 搜索 + 锅底 / 辣度 / 场景 / 食材筛选（时间与年份由调用方处理）。 */
function matchesQueryAndFacets(r: HotpotRecord, filter: RecordFilterState): boolean {
  if (filter.broth && !r.broths.includes(filter.broth)) return false;
  if (filter.spicy !== null && filter.spicy !== undefined && r.spicyLevel !== filter.spicy) return false;
  if (filter.scene && r.scene !== filter.scene) return false;
  if (filter.ingredient) {
    const target = filter.ingredient;
    const targetLabel = ingredientLabel(target);
    const hit = r.ingredients.some(i => i === target || i === targetLabel || ingredientLabel(i) === targetLabel || ingredientLabel(i) === target);
    if (!hit) return false;
  }
  const q = filter.query.trim().toLowerCase();
  if (q) {
    const haystack = [
      r.shopName,
      r.note || '',
      r.companions || '',
      ...r.broths.flatMap(b => [b, brothLabel(b)]),
      ...r.ingredients.flatMap(i => [i, ingredientLabel(i)]),
    ].join('\n').toLowerCase();
    if (!haystack.includes(q)) return false;
  }
  return true;
}

function FilterChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex" style={{ gap: 6, alignItems: 'center' }}>
      <span style={{ width: 30, flexShrink: 0, fontSize: 12, fontWeight: 700, color: 'var(--text-3)' }}>{label}</span>
      <div className="chip-scroll" style={{ flex: 1, minWidth: 0, gap: 6, paddingBottom: 2 }}>{children}</div>
    </div>
  );
}

// ===== iOS 风格左滑快捷操作行 =====
interface SwipeableRowProps {
  record: HotpotRecord;
  photos: Record<string, { dataUrl: string; thumbDataUrl?: string }>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCardTap: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function SwipeableRow({ record, photos, open, onOpenChange, onCardTap, onEdit, onDelete }: SwipeableRowProps) {
  const [dragX, setDragX] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const gestureRef = useRef({ id: -1, startX: 0, startY: 0, startOffset: 0, axis: 'none' as 'none' | 'x' | 'y', moved: false });

  useEffect(() => () => {
    if (suppressTimerRef.current !== null) window.clearTimeout(suppressTimerRef.current);
  }, []);

  const setDrag = (value: number | null) => {
    dragRef.current = value;
    setDragX(value);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    gestureRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, startOffset: open ? -SWIPE_ACTION_WIDTH : 0, axis: 'none', moved: false };
    dragRef.current = null;
    suppressClickRef.current = false;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.id !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.axis === 'none') {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        g.axis = 'x';
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // 个别浏览器不支持指针捕获时忽略，仍可依靠冒泡事件继续拖动
        }
      } else if (Math.abs(dy) > 8) {
        g.axis = 'y';
        return;
      } else {
        return;
      }
    }
    if (g.axis !== 'x') return;
    g.moved = true;
    let next = g.startOffset + dx;
    if (next > 0) next = next * 0.16;
    if (next < -SWIPE_ACTION_WIDTH) next = -SWIPE_ACTION_WIDTH + (next + SWIPE_ACTION_WIDTH) * 0.16;
    next = Math.max(-SWIPE_ACTION_WIDTH - 14, Math.min(8, next));
    setDrag(next);
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const g = gestureRef.current;
    if (g.id !== e.pointerId) return;
    g.id = -1;
    if (g.axis === 'x') {
      const current = dragRef.current !== null ? dragRef.current : (open ? -SWIPE_ACTION_WIDTH : 0);
      const shouldOpen = !cancelled && current <= -SWIPE_OPEN_THRESHOLD;
      suppressClickRef.current = true;
      if (suppressTimerRef.current !== null) window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
        suppressTimerRef.current = null;
      }, 160);
      setDrag(null);
      if (shouldOpen !== open) onOpenChange(shouldOpen);
    } else {
      setDrag(null);
    }
  };

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (open) {
      onOpenChange(false);
      return;
    }
    onCardTap();
  };

  const offset = dragX !== null ? dragX : open ? -SWIPE_ACTION_WIDTH : 0;
  const actionsRevealed = open || (dragX !== null && dragX < -12);

  return (
    <div
      data-swipe-id={record.id}
      style={{ position: 'relative', borderRadius: 20, overflow: 'hidden', background: 'var(--bg)' }}
    >
      <div
        aria-hidden={!open}
        style={{
          position: 'absolute', top: 0, right: 0, bottom: 0, width: SWIPE_ACTION_WIDTH, display: 'flex',
          pointerEvents: open ? 'auto' : 'none',
          opacity: actionsRevealed ? 1 : 0, visibility: actionsRevealed ? 'visible' : 'hidden', transition: 'opacity 0.15s ease',
        }}
      >
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          aria-label={'编辑 ' + (record.shopName || '这顿火锅')}
          onClick={onEdit}
          style={{ flex: 1, background: '#F2B84B', color: '#4A2E06', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 12.5, fontWeight: 700, minHeight: 44, transform: 'none' }}
        >
          <Pencil size={18} />
          编辑
        </button>
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          aria-label={'删除 ' + (record.shopName || '这顿火锅')}
          onClick={onDelete}
          style={{ flex: 1, background: '#D93025', color: '#FFFFFF', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 12.5, fontWeight: 700, minHeight: 44, transform: 'none' }}
        >
          <Trash2 size={18} />
          删除
        </button>
      </div>
      <div
        role="presentation"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishGesture(e, false)}
        onPointerCancel={(e) => finishGesture(e, true)}
        onClick={handleClick}
        onDragStart={(e) => e.preventDefault()}
        style={{
          position: 'relative', zIndex: 1, borderRadius: 20,
          transform: 'translateX(' + offset + 'px)',
          transition: dragX === null ? 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
          touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none', cursor: 'pointer',
        }}
      >
        <RecordCard record={record} photos={photos} onClick={() => { /* 点击统一由外层 handleClick 处理，以兼容左滑后的点击收起 */ }} />
      </div>
    </div>
  );
}

export function RecordsPage() {
  const loaded = useAppStore(s => s.loaded);
  const records = useAppStore(s => s.records);
  const photos = useAppStore(s => s.photos);
  const settings = useAppStore(s => s.settings);
  const previewingSample = useAppStore(s => s.previewingSample);
  const filter = useAppStore(s => s.filter);
  const setFilter = useAppStore(s => s.setFilter);
  const resetFilter = useAppStore(s => s.resetFilter);
  const openDetail = useAppStore(s => s.openDetail);
  const openNewRecord = useAppStore(s => s.openNewRecord);
  const openEditRecord = useAppStore(s => s.openEditRecord);
  const deleteRecord = useAppStore(s => s.deleteRecord);
  const disableSamplePreview = useAppStore(s => s.disableSamplePreview);

  const [view, setView] = useState<'timeline' | 'calendar'>('timeline');
  const [yearScope, setYearScope] = useState<YearScope>('selected');
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HotpotRecord | null>(null);

  const [calMonth, setCalMonth] = useState<string>(() => {
    if (filter.month) return filter.month;
    if (filter.date) return filter.date.slice(0, 7);
    const d = new Date();
    return settings.selectedYear + '-' + String(d.getMonth() + 1).padStart(2, '0');
  });
  const [selectedDay, setSelectedDay] = useState<string>(() => filter.date || '');

  // 外部跳转（看板 / 图鉴）设置的月份、日期与年份保持联动
  useEffect(() => {
    if (filter.month) setCalMonth(filter.month);
  }, [filter.month]);

  useEffect(() => {
    if (filter.date) {
      setCalMonth(filter.date.slice(0, 7));
      setSelectedDay(filter.date);
    }
  }, [filter.date]);

  const prevSelectedYearRef = useRef(settings.selectedYear);
  useEffect(() => {
    if (prevSelectedYearRef.current !== settings.selectedYear) {
      prevSelectedYearRef.current = settings.selectedYear;
      if (!filter.month && !filter.date) {
        const d = new Date();
        setCalMonth(settings.selectedYear + '-' + String(d.getMonth() + 1).padStart(2, '0'));
        setSelectedDay('');
      }
    }
  }, [settings.selectedYear, filter.month, filter.date]);

  // 点击行以外任意位置时收起已展开的滑动行
  useEffect(() => {
    if (!openRowId) return undefined;
    const onDocPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const row = target && typeof target.closest === 'function' ? target.closest('[data-swipe-id]') : null;
      if (!row || row.getAttribute('data-swipe-id') !== openRowId) setOpenRowId(null);
    };
    document.addEventListener('pointerdown', onDocPointerDown, true);
    return () => document.removeEventListener('pointerdown', onDocPointerDown, true);
  }, [openRowId]);

  // 正式模式隐藏示例记录；示例预览模式一并展示
  const visibleRecords = useMemo(
    () => (previewingSample ? records : records.filter(r => !r.isSample)),
    [records, previewingSample]
  );

  const pinnedYear = useMemo<number | null>(() => {
    if (filter.date) {
      const y = Number(filter.date.slice(0, 4));
      if (Number.isFinite(y)) return y;
    }
    if (filter.month) {
      const y = Number(filter.month.slice(0, 4));
      if (Number.isFinite(y)) return y;
    }
    return null;
  }, [filter.date, filter.month]);

  const effectiveYear: number | 'all' = pinnedYear !== null
    ? pinnedYear
    : yearScope === 'selected'
      ? settings.selectedYear
      : yearScope;

  const yearOptions = useMemo(() => {
    const set = new Set<number>();
    set.add(settings.selectedYear);
    for (const r of visibleRecords) {
      const y = Number(r.date.slice(0, 4));
      if (Number.isFinite(y) && y >= 1900 && y <= 2200) set.add(y);
    }
    if (pinnedYear !== null) set.add(pinnedYear);
    if (typeof yearScope === 'number') set.add(yearScope);
    return Array.from(set).sort((a, b) => b - a);
  }, [visibleRecords, settings.selectedYear, pinnedYear, yearScope]);

  const scopeRecords = useMemo(
    () => (effectiveYear === 'all' ? visibleRecords : visibleRecords.filter(r => r.date.startsWith(effectiveYear + '-'))),
    [visibleRecords, effectiveYear]
  );

  const filtered = useMemo(() => {
    return visibleRecords.filter(r => {
      if (effectiveYear !== 'all' && !r.date.startsWith(effectiveYear + '-')) return false;
      if (filter.month && !r.date.startsWith(filter.month)) return false;
      if (filter.date && r.date !== filter.date) return false;
      return matchesQueryAndFacets(r, filter);
    });
  }, [visibleRecords, effectiveYear, filter]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filter.query.trim()) n++;
    if (filter.broth) n++;
    if (filter.spicy !== null && filter.spicy !== undefined) n++;
    if (filter.scene) n++;
    if (filter.ingredient) n++;
    if (filter.month) n++;
    if (filter.date) n++;
    return n;
  }, [filter]);

  // 时间线：按月份分组，月内按日期倒序
  const monthGroups = useMemo(() => {
    const sorted = [...filtered].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
    const map = new Map<string, { monthKey: string; label: string; items: HotpotRecord[]; totalCents: number }>();
    for (const r of sorted) {
      const key = r.date.slice(0, 7);
      let g = map.get(key);
      if (!g) {
        g = { monthKey: key, label: Number(key.slice(0, 4)) + '年' + Number(key.slice(5, 7)) + '月', items: [], totalCents: 0 };
        map.set(key, g);
      }
      g.items.push(r);
      g.totalCents += r.amountCents;
    }
    return Array.from(map.values());
  }, [filtered]);

  // 月历：只保留搜索 + 锅底 / 辣度 / 场景 / 食材这些维度，月份由切换器决定
  const calendarBase = useMemo(
    () => visibleRecords.filter(r => matchesQueryAndFacets(r, filter)),
    [visibleRecords, filter]
  );

  const calYear = Number(calMonth.slice(0, 4));
  const calMonthNum = Number(calMonth.slice(5, 7));

  const calendarRecords = useMemo(
    () => calendarBase
      .filter(r => r.date.startsWith(calMonth + '-'))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt)),
    [calendarBase, calMonth]
  );

  const dayCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of calendarRecords) map[r.date] = (map[r.date] || 0) + 1;
    return map;
  }, [calendarRecords]);

  const calendarCells = useMemo(() => {
    const cells: (string | null)[] = [];
    const firstWeekday = new Date(calYear, calMonthNum - 1, 1).getDay();
    const offset = (firstWeekday + 6) % 7; // 周一为第一列
    const daysInMonth = new Date(calYear, calMonthNum, 0).getDate();
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(calMonth + '-' + String(d).padStart(2, '0'));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [calMonth, calYear, calMonthNum]);

  const monthTotalCents = useMemo(
    () => calendarRecords.reduce((sum, r) => sum + r.amountCents, 0),
    [calendarRecords]
  );

  const dayRecords = useMemo(
    () => (selectedDay ? calendarRecords.filter(r => r.date === selectedDay) : []),
    [calendarRecords, selectedDay]
  );

  const today = todayString();

  const handleClearFilters = () => {
    setOpenRowId(null);
    resetFilter();
  };

  const handleAllYearsChip = () => {
    setOpenRowId(null);
    setYearScope('all');
    if (pinnedYear !== null) setFilter({ month: '', date: '' });
  };

  const handlePickYear = (y: number) => {
    setOpenRowId(null);
    if (filter.month || filter.date) setFilter({ month: '', date: '' });
    setYearScope(y);
  };

  const handleShowAllYearsAndClear = () => {
    setOpenRowId(null);
    setYearScope('all');
    resetFilter();
  };

  const shiftCalendar = (delta: number) => {
    const next = shiftMonthKey(calMonth, delta);
    if (next < '2000-01' || next > '2100-12') return;
    setCalMonth(next);
    setSelectedDay('');
    setOpenRowId(null);
  };

  const goToThisMonth = () => {
    const d = new Date();
    const mk = String(d.getFullYear()).padStart(4, '0') + '-' + String(d.getMonth() + 1).padStart(2, '0');
    if (mk < '2000-01' || mk > '2100-12') return;
    setCalMonth(mk);
    setSelectedDay(today);
    setOpenRowId(null);
  };

  const handleDayClick = (key: string) => {
    setSelectedDay(prev => (prev === key ? '' : key));
    setOpenRowId(null);
  };

  const handleCardTap = (recordId: string) => {
    if (openRowId) {
      setOpenRowId(null);
      return;
    }
    openDetail(recordId);
  };

  const renderRow = (r: HotpotRecord) => (
    <SwipeableRow
      key={r.id}
      record={r}
      photos={photos}
      open={openRowId === r.id}
      onOpenChange={(next) => setOpenRowId((cur) => (next ? r.id : cur === r.id ? null : cur))}
      onCardTap={() => handleCardTap(r.id)}
      onEdit={() => {
        setOpenRowId(null);
        openEditRecord(r.id);
      }}
      onDelete={() => {
        setOpenRowId(null);
        setDeleteTarget(r);
      }}
    />
  );

  const yearPartLabel = effectiveYear === 'all' ? '全部年份' : effectiveYear + ' 年';
  const filterDirty = filtered.length !== scopeRecords.length;
  const yearOnlyEmpty = filtered.length === 0 && activeFilterCount === 0 && effectiveYear !== 'all';

  const emptyFilteredBlock = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '34px 20px 22px' }}>
      <div style={{ width: 76, height: 76, borderRadius: '50%', background: 'var(--brand-soft)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <SearchX size={34} />
      </div>
      <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--text)', marginTop: 14 }}>
        {yearOnlyEmpty ? '这一年还没有火锅记录' : '没有找到符合条件的火锅'}
      </div>
      <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 6, lineHeight: 1.6, maxWidth: 280 }}>
        {yearOnlyEmpty ? '换个年份看看，或者现在就记下这一年的第一锅。' : '换一组筛选条件试试，或者清除筛选查看全部记录。'}
      </div>
      <div className="flex gap8" style={{ marginTop: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
        {yearOnlyEmpty ? (
          <>
            <button type="button" className="btn-primary" onClick={handleShowAllYearsAndClear} style={{ minHeight: 44, padding: '0 20px', fontSize: 14.5 }}>
              查看全部年份
            </button>
            <button type="button" className="btn-secondary" onClick={() => openNewRecord()} style={{ minHeight: 44 }}>
              <Plus size={15} /> 记一锅
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn-primary" onClick={handleClearFilters} style={{ minHeight: 44, padding: '0 20px', fontSize: 14.5 }}>
              <RotateCcw size={15} /> 清除筛选
            </button>
            <button type="button" className="btn-secondary" onClick={() => openNewRecord()} style={{ minHeight: 44 }}>
              <Plus size={15} /> 记一锅
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="page-body">
      {/* Large Title */}
      <div className="large-title-row" style={{ alignItems: 'flex-end', gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="large-title" style={{ margin: 0 }}>火锅记录</h1>
          <div className="subtitle">
            {yearPartLabel} · 共 {scopeRecords.length} 条记录
            {filterDirty ? ' · 筛选后 ' + filtered.length + ' 条' : ''}
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="记一锅"
          onClick={() => openNewRecord()}
          style={{ width: 42, height: 42, flexShrink: 0, marginBottom: 2 }}
        >
          <Plus size={20} />
        </button>
      </div>

      {/* 示例预览横幅 */}
      {previewingSample && (
        <div
          className="card"
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', marginBottom: 12, borderRadius: 18, background: 'rgba(242, 184, 75, 0.16)', borderColor: 'rgba(242, 184, 75, 0.36)' }}
        >
          <Sparkles size={18} color="#C98A1B" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>当前包含示例账本预览数据</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-2)', marginTop: 2 }}>示例记录带「示例」角标，退出后不会进入正式统计</div>
          </div>
          <button
            type="button"
            onClick={() => { setOpenRowId(null); disableSamplePreview(); }}
            className="chip"
            style={{ flexShrink: 0, background: 'var(--card-solid)', color: 'var(--brand)', border: '1px solid var(--brand-soft-strong)', minHeight: 34, padding: '4px 11px', fontSize: 12.5 }}
          >
            退出预览
          </button>
        </div>
      )}

      {/* 年份筛选 + 清除筛选 */}
      <div className="flex gap8" style={{ marginBottom: 12, alignItems: 'center' }}>
        <div className="chip-scroll" style={{ flex: 1, minWidth: 0, paddingBottom: 2 }}>
          <button
            type="button"
            className={'chip' + (pinnedYear === null && yearScope === 'all' ? ' active-solid' : '')}
            onClick={handleAllYearsChip}
          >
            全部年份
          </button>
          {yearOptions.map(y => {
            const active = pinnedYear !== null
              ? pinnedYear === y
              : yearScope === 'all'
                ? false
                : yearScope === 'selected'
                  ? settings.selectedYear === y
                  : yearScope === y;
            return (
              <button
                key={y}
                type="button"
                className={'chip' + (active ? ' active-solid' : '')}
                onClick={() => handlePickYear(y)}
              >
                {y}
              </button>
            );
          })}
        </div>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={handleClearFilters}
            className="chip"
            style={{ flexShrink: 0, color: 'var(--brand)', background: 'var(--brand-soft)', border: '1px solid var(--brand-soft-strong)', minHeight: 34, padding: '4px 10px', fontSize: 12 }}
          >
            <RotateCcw size={12} />
            清除筛选 ({activeFilterCount})
          </button>
        )}
      </div>

      {/* 搜索、视图切换与筛选胶囊 */}
      <div className="card" style={{ padding: '12px 12px 8px', borderRadius: 20, marginBottom: 12 }}>
        <div style={{ position: 'relative' }}>
          <Search size={17} color="var(--text-3)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          <input
            className="input"
            type="text"
            inputMode="search"
            autoComplete="off"
            enterKeyHint="search"
            placeholder="搜索店名、锅底、涮菜、同行人"
            aria-label="搜索火锅记录"
            value={filter.query}
            onChange={(e) => setFilter({ query: e.target.value })}
            style={{ paddingLeft: 36, paddingRight: 38, minHeight: 42, height: 42, borderRadius: 13, WebkitAppearance: 'none' }}
          />
          {filter.query !== '' && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => setFilter({ query: '' })}
              style={{ position: 'absolute', right: 5, top: '50%', transform: 'translateY(-50%)', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)', borderRadius: '50%' }}
            >
              <X size={15} />
            </button>
          )}
        </div>

        <div className="flex between" style={{ marginTop: 10, gap: 10 }}>
          <div className="seg-control" style={{ flex: 1, maxWidth: 224 }}>
            <button
              type="button"
              className={'seg-btn' + (view === 'timeline' ? ' active' : '')}
              onClick={() => { setView('timeline'); setOpenRowId(null); }}
              style={{ minHeight: 36 }}
            >
              <List size={14} />
              时间线
            </button>
            <button
              type="button"
              className={'seg-btn' + (view === 'calendar' ? ' active' : '')}
              onClick={() => { setView('calendar'); setOpenRowId(null); }}
              style={{ minHeight: 36 }}
            >
              <CalendarDays size={14} />
              月历
            </button>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-2)', whiteSpace: 'nowrap' }}>
            {effectiveYear === 'all' ? '全部年份' : effectiveYear + ' 年'} · <b className="num" style={{ color: 'var(--brand)' }}>{filtered.length}</b> 条
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
          <FilterChipRow label="锅底">
            <button type="button" className={'chip' + (!filter.broth ? ' active' : '')} onClick={() => setFilter({ broth: '' })}>全部</button>
            {BROTHS.slice(0, 10).map(b => (
              <button
                key={b.key}
                type="button"
                className={'chip' + (filter.broth === b.key ? ' active' : '')}
                onClick={() => setFilter({ broth: filter.broth === b.key ? '' : b.key })}
              >
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: b.color, flexShrink: 0 }} />
                {b.name}
              </button>
            ))}
          </FilterChipRow>
          <FilterChipRow label="辣度">
            {([0, 1, 2, 3, 4] as SpicyLevel[]).map(level => (
              <button
                key={level}
                type="button"
                className={'chip' + (filter.spicy === level ? ' active' : '')}
                onClick={() => setFilter({ spicy: filter.spicy === level ? null : level })}
              >
                {SPICY_LABELS[level]}
              </button>
            ))}
          </FilterChipRow>
          <FilterChipRow label="场景">
            {SCENE_KEYS.map(key => (
              <button
                key={key}
                type="button"
                className={'chip' + (filter.scene === key ? ' active' : '')}
                onClick={() => setFilter({ scene: filter.scene === key ? '' : key })}
              >
                {SCENE_SHORT[key]}
              </button>
            ))}
          </FilterChipRow>
        </div>
      </div>

      {/* 食材 / 月份 / 日期 定位提示 */}
      {(filter.ingredient || filter.month || filter.date) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {filter.ingredient && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '9px 10px 9px 12px', borderRadius: 14, background: 'var(--brand-soft)', border: '1px solid var(--brand-soft-strong)' }}>
              <Soup size={16} color="var(--brand)" style={{ flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--brand)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                正在查看食材「{ingredientLabel(filter.ingredient)}」的记录 · {filtered.length} 条
              </span>
              <button
                type="button"
                aria-label="清除食材筛选"
                onClick={() => setFilter({ ingredient: '' })}
                style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--card-solid)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
              >
                <X size={15} />
              </button>
            </div>
          )}
          {filter.month && (
            <span className="chip active" style={{ cursor: 'default', gap: 5 }}>
              月份 · {Number(filter.month.slice(0, 4))}年{Number(filter.month.slice(5, 7))}月
              <button
                type="button"
                aria-label="清除月份筛选"
                onClick={() => setFilter({ month: '' })}
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: '50%', background: 'var(--card-solid)', color: 'var(--brand)', flexShrink: 0 }}
              >
                <X size={11} />
              </button>
            </span>
          )}
          {filter.date && (
            <span className="chip active" style={{ cursor: 'default', gap: 5 }}>
              日期 · {filter.date}
              <button
                type="button"
                aria-label="清除日期筛选"
                onClick={() => setFilter({ date: '' })}
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: '50%', background: 'var(--card-solid)', color: 'var(--brand)', flexShrink: 0 }}
              >
                <X size={11} />
              </button>
            </span>
          )}
        </div>
      )}

      {/* 主体 */}
      {!loaded ? (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-2)', fontSize: 13.5, padding: '18px 16px' }}>
          <Soup size={18} color="var(--brand)" />
          正在翻找火锅手账…
        </div>
      ) : visibleRecords.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '26px 20px 22px' }}>
          <HotpotIllustration size={176} variant="yuanyang" />
          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)', marginTop: 8 }}>还没有火锅记录</div>
          <div style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 6, lineHeight: 1.6, maxWidth: 270 }}>
            第一锅的香气值得被记下来。记一笔，让这一年的火锅手账从这里开始。
          </div>
          <button type="button" className="btn-primary" onClick={() => openNewRecord()} style={{ marginTop: 18, minWidth: 170 }}>
            <Plus size={18} />
            记一锅
          </button>
        </div>
      ) : view === 'timeline' ? (
        filtered.length === 0 ? (
          emptyFilteredBlock
        ) : (
          <div>
            <div className="tiny" style={{ textAlign: 'right', padding: '0 4px', marginBottom: 8 }}>
              左滑卡片可快速编辑 / 删除
            </div>
            {monthGroups.map(group => (
              <div key={group.monthKey} style={{ marginBottom: 18 }}>
                <div className="flex between" style={{ padding: '0 4px', marginBottom: 8, gap: 8 }}>
                  <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.1px' }}>{group.label}</h2>
                  <span className="num" style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>
                    {group.items.length} 顿 · {formatYuan(group.totalCents)}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {group.items.map(r => renderRow(r))}
                </div>
              </div>
            ))}
            <div className="tiny" style={{ textAlign: 'center', marginTop: 4 }}>
              — 已经翻到底啦 · 共 {filtered.length} 锅 —
            </div>
          </div>
        )
      ) : calendarBase.length === 0 && activeFilterCount > 0 ? (
        emptyFilteredBlock
      ) : (
        <div>
          {/* 月历卡片 */}
          <div className="card" style={{ padding: '12px 12px 12px', borderRadius: 22 }}>
            <div className="flex between" style={{ marginBottom: 8 }}>
              <button
                type="button"
                aria-label="上个月"
                disabled={calMonth <= '2000-01'}
                onClick={() => shiftCalendar(-1)}
                style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--surface-muted)', color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
              >
                <ChevronLeft size={19} />
              </button>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.2px' }}>{calYear}年{calMonthNum}月</div>
                <button type="button" onClick={goToThisMonth} style={{ fontSize: 11.5, color: 'var(--brand)', fontWeight: 700, minHeight: 24, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <CalendarDays size={11} />
                  回到本月
                </button>
              </div>
              <button
                type="button"
                aria-label="下个月"
                disabled={calMonth >= '2100-12'}
                onClick={() => shiftCalendar(1)}
                style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--surface-muted)', color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
              >
                <ChevronRight size={19} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center', fontSize: 11.5, color: 'var(--text-3)', fontWeight: 600, marginBottom: 4 }}>
              {['一', '二', '三', '四', '五', '六', '日'].map(w => (
                <div key={w} style={{ padding: '4px 0' }}>{w}</div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 4, columnGap: 2 }}>
              {calendarCells.map((key, idx) => {
                if (!key) return <div key={'blank-' + idx} />;
                const count = dayCounts[key] || 0;
                const isToday = key === today;
                const isSelected = key === selectedDay;
                const hasRecords = count > 0;
                const selectedWithRecords = isSelected && hasRecords;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-label={key + (hasRecords ? ' 吃了 ' + count + ' 顿火锅' : ' 没有记录')}
                    aria-pressed={isSelected}
                    onClick={() => handleDayClick(key)}
                    style={{
                      position: 'relative', height: 46, width: '100%', borderRadius: 13, padding: 0, transform: 'none',
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
                      background: selectedWithRecords ? 'var(--brand)' : isSelected ? 'var(--surface-muted-2)' : hasRecords ? 'var(--brand-soft)' : 'transparent',
                      border: isToday && !selectedWithRecords ? '1.5px solid var(--brand)' : '1.5px solid transparent',
                      color: selectedWithRecords ? '#FFFFFF' : hasRecords ? 'var(--brand)' : 'var(--text-2)',
                    }}
                  >
                    <span className="num" style={{ fontSize: 14, fontWeight: hasRecords ? 800 : 500, lineHeight: 1 }}>{Number(key.slice(8, 10))}</span>
                    {hasRecords ? (
                      count > 1 ? (
                        <span
                          className="num"
                          style={{ fontSize: 9.5, fontWeight: 800, lineHeight: 1, padding: '1px 5px', borderRadius: 999, background: selectedWithRecords ? 'rgba(255, 255, 255, 0.28)' : 'var(--brand)', color: '#FFFFFF' }}
                        >
                          {count}顿
                        </span>
                      ) : (
                        <span style={{ width: 5, height: 5, borderRadius: '50%', background: selectedWithRecords ? '#FFFFFF' : 'var(--brand)', lineHeight: 0 }} />
                      )
                    ) : (
                      <span style={{ height: 5, lineHeight: 0 }} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 当月小结 */}
          <div className="card" style={{ marginTop: 12, padding: '12px 14px 12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', fontWeight: 700, letterSpacing: '0.3px' }}>{calYear}年{calMonthNum}月小结</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginTop: 4, lineHeight: 1.5 }}>
                吃了 <span className="num" style={{ color: 'var(--brand)', fontSize: 18 }}>{calendarRecords.length}</span> 顿
                <span style={{ color: 'var(--text-3)', margin: '0 6px' }}>·</span>
                消费 <span className="num">{formatYuan(monthTotalCents)}</span>
              </div>
            </div>
            <div style={{ width: 42, height: 42, borderRadius: 14, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Soup size={21} />
            </div>
          </div>

          {/* 选中日期的记录 */}
          {selectedDay ? (
            <div style={{ marginTop: 16 }}>
              <div className="flex between" style={{ padding: '0 4px', marginBottom: 8, gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: 'var(--text)' }}>
                  {formatChineseDate(selectedDay)} {weekdayLabel(selectedDay)} 的火锅
                </h2>
                <button
                  type="button"
                  onClick={() => setSelectedDay('')}
                  style={{ fontSize: 12, color: 'var(--text-3)', fontWeight: 600, minHeight: 28, display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }}
                >
                  <X size={13} />
                  收起
                </button>
              </div>
              {dayRecords.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {dayRecords.map(r => renderRow(r))}
                </div>
              ) : (
                <div className="card" style={{ padding: '18px 16px', textAlign: 'center', fontSize: 13, color: 'var(--text-2)', lineHeight: 1.6 }}>
                  这一天没有符合当前筛选的火锅记录，戳戳有红点的日子看看吧。
                </div>
              )}
            </div>
          ) : (
            <div className="tiny" style={{ textAlign: 'center', marginTop: 14, lineHeight: 1.6 }}>
              点一下有红点的日期，看看当天吃了哪一锅
            </div>
          )}
        </div>
      )}

      <ActionSheet
        open={Boolean(deleteTarget)}
        title="删除这顿火锅？"
        message={deleteTarget
          ? '「' + (deleteTarget.shopName || '未命名店铺') + '」' + deleteTarget.date + ' · ' + formatYuan(deleteTarget.amountCents) + '，删除后可在提示期间撤销。'
          : undefined}
        actions={[{
          label: '删除记录',
          destructive: true,
          onClick: () => {
            if (!deleteTarget) return;
            const id = deleteTarget.id;
            setDeleteTarget(null);
            setOpenRowId(null);
            void deleteRecord(id);
          },
        }]}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
