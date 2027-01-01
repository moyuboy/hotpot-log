import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { CalendarRange, Flame, Plus, Soup, Star, Store, UtensilsCrossed } from 'lucide-react';
import type { HotpotRecord } from '../domain/types';
import { INGREDIENT_GROUPS, resolveIngredientKey } from '../domain/constants';
import { computeYearStats, filterYearRecords } from '../domain/stats';
import { formatYuan } from '../domain/money';
import { useAppStore } from '../store/useAppStore';
import { Toggle } from '../components/Overlay';
import { DonutChart } from '../components/Charts';
import { HotpotIllustration } from '../components/Artwork';

interface AtlasItem { key: string; name: string; group: string }

// 涮菜图鉴全量条目（保持 INGREDIENT_GROUPS 的分组顺序）
const ATLAS_ITEMS: AtlasItem[] = INGREDIENT_GROUPS.flatMap(g => g.items.map(i => ({ key: i.key, name: i.name, group: g.key })));

// 分组筛选的短标签，对应 INGREDIENT_GROUPS 的 key
const GROUP_SHORT_LABELS: Record<string, string> = {
  meat: '肉卷', offal: '内脏', ball: '丸滑', seafood: '海鲜', veggie: '蔬菜', soy: '豆制品', staple: '主食',
};

// 场景配色（与看板风格一致）
const SCENE_STYLES: Record<string, { solid: string; full: string }> = {
  dine_in: { solid: '#E23E22', full: '堂食探店' },
  home: { solid: '#F2B84B', full: '在家煮锅' },
  takeout: { solid: '#F0801A', full: '外卖到家' },
  camping: { solid: '#5C8A4D', full: '户外露营' },
};

const SPICY_COLORS = ['#5C8A4D', '#F2B84B', '#F0801A', '#E85D2A', '#C8281E'];

function IconBadge({ children }: { children: ReactNode }) {
  return (
    <span style={{ width: 34, height: 34, borderRadius: 11, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      {children}
    </span>
  );
}

function EmptyHint({ text, icon }: { text: string; icon?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 2px' }}>
      <span style={{ width: 34, height: 34, borderRadius: 12, background: 'var(--surface-muted)', color: 'var(--text-3)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {icon || <UtensilsCrossed size={16} />}
      </span>
      <span style={{ fontSize: 12.5, color: 'var(--text-3)', lineHeight: 1.55 }}>{text}</span>
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  const palette = rank === 1
    ? { bg: 'linear-gradient(145deg, #FFE08A, #F2B84B)', color: '#7A4E00' }
    : rank === 2
      ? { bg: 'linear-gradient(145deg, #F1F4F8, #C9D1DB)', color: '#4E5B69' }
      : rank === 3
        ? { bg: 'linear-gradient(145deg, #F8D8BE, #D99A6C)', color: '#6B3A16' }
        : { bg: 'var(--surface-muted)', color: 'var(--text-3)' };
  return (
    <span className="num" aria-label={`第 ${rank} 名`} style={{ width: 28, height: 28, borderRadius: 10, background: palette.bg, color: palette.color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, flexShrink: 0 }}>
      {rank}
    </span>
  );
}

export function InsightsSection({ year, records }: { year: number; records: HotpotRecord[] }) {
  const previewingSample = useAppStore(s => s.previewingSample);
  const seasonMode = useAppStore(s => s.settings.seasonMode);
  const setSeasonMode = useAppStore(s => s.setSeasonMode);
  const goal = useAppStore(s => s.goals[year]);
  const jumpToRecords = useAppStore(s => s.jumpToRecords);
  const showToast = useAppStore(s => s.showToast);
  const openNewRecord = useAppStore(s => s.openNewRecord);
  const [groupKey, setGroupKey] = useState<string>('all');

  // 示例预览时纳入示例记录；平时只统计正式（非示例）记录
  const effectiveRecords = useMemo(
    () => (previewingSample ? records : records.filter(r => !r.isSample)),
    [records, previewingSample],
  );
  const stats = useMemo(
    () => computeYearStats(effectiveRecords, year, goal, { includeSample: true, seasonMode }),
    [effectiveRecords, year, goal, seasonMode],
  );
  const scopedRecords = useMemo(
    () => filterYearRecords(effectiveRecords, year, true, seasonMode),
    [effectiveRecords, year, seasonMode],
  );

  // 食材出现次数：同一条记录内去重，按字典 key 归并（兼容误存中文名 / 自定义食材）
  const ingredientCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of scopedRecords) {
      for (const raw of new Set(r.ingredients)) {
        const key = resolveIngredientKey(raw);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  }, [scopedRecords]);

  const totalAtlas = ATLAS_ITEMS.length;
  const unlockedAtlas = useMemo(
    () => ATLAS_ITEMS.filter(i => (ingredientCounts.get(i.key) ?? 0) > 0).length,
    [ingredientCounts],
  );
  const atlasPercent = totalAtlas > 0 ? Math.round((unlockedAtlas / totalAtlas) * 100) : 0;

  const groupUnlocked = useMemo(() => {
    const map: Record<string, number> = {};
    for (const g of INGREDIENT_GROUPS) {
      map[g.key] = g.items.filter(i => (ingredientCounts.get(i.key) ?? 0) > 0).length;
    }
    return map;
  }, [ingredientCounts]);

  const visibleAtlas = useMemo(
    () => (groupKey === 'all' ? ATLAS_ITEMS : ATLAS_ITEMS.filter(i => i.group === groupKey)),
    [groupKey],
  );

  const sceneTotal = stats.totalCount;
  const maxIngredientCount = Math.max(1, ...stats.ingredientTop.map(i => i.count));
  const maxBrothCount = Math.max(1, ...stats.brothTop.map(b => b.count));
  const topShops = stats.shopRanking.slice(0, 5);

  const handleAtlasClick = (item: AtlasItem, count: number) => {
    if (count > 0) {
      jumpToRecords({ ingredient: item.key });
    } else {
      showToast(`${item.name}还没有解锁，下次吃火锅记得点它`, 'info');
    }
  };

  return (
    <section aria-label={`${year} 年度洞察`}>
      {/* 火锅季视角开关 */}
      <div className="card" style={{ padding: '13px 16px' }}>
        <div className="flex between" style={{ gap: 12 }}>
          <div className="flex gap12" style={{ minWidth: 0 }}>
            <IconBadge><CalendarRange size={18} /></IconBadge>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text)' }}>火锅季视角</div>
              <div className="tiny" style={{ marginTop: 2, lineHeight: 1.45 }}>按当年10月～次年3月统计跨年火锅季</div>
            </div>
          </div>
          <Toggle checked={seasonMode} onChange={(v) => { void setSeasonMode(v); }} label="火锅季视角" />
        </div>
        {seasonMode && (
          <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 10, background: 'var(--brand-soft)', fontSize: 11.5, color: 'var(--brand)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Flame size={13} />
            <span>当前统计区间：{year}-10-01 至 {year + 1}-03-31</span>
          </div>
        )}
      </div>

      {stats.totalCount === 0 ? (
        <div className="card" style={{ marginTop: 12, textAlign: 'center', padding: '22px 18px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}><HotpotIllustration size={132} variant="yuanyang" /></div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 6, color: 'var(--text)' }}>
            {seasonMode ? `${year} 火锅季还没有记录` : `${year} 年还没有火锅记录`}
          </div>
          <div className="tiny" style={{ marginTop: 6, lineHeight: 1.6 }}>
            记下第一锅，这里会自动长出你的口味图鉴、常去店铺与专属年度洞察。
          </div>
          <button type="button" className="btn-primary mt16" style={{ width: '100%' }} onClick={() => openNewRecord()}>
            <Plus size={18} /> 记下第一锅
          </button>
        </div>
      ) : (
        <>
          {/* 口味与场景 */}
          <div className="section-header">
            <h3 className="section-title">口味与场景</h3>
            <span className="tiny">{seasonMode ? '火锅季口径' : '自然年口径'} · {stats.totalCount} 顿</span>
          </div>

          <div className="card">
            <div className="flex between" style={{ marginBottom: 12 }}>
              <div className="flex gap8">
                <span style={{ color: 'var(--brand)', display: 'inline-flex' }}><Store size={16} /></span>
                <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>在哪儿吃</span>
              </div>
              <span className="tiny">场景分布</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <DonutChart
                size={106}
                segments={stats.sceneDistribution.map(s => ({
                  value: s.count,
                  color: SCENE_STYLES[s.scene]?.solid || 'var(--text-3)',
                  label: SCENE_STYLES[s.scene]?.full || s.label,
                }))}
                centerLabel={String(sceneTotal)}
                centerSub="顿"
              />
              <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 9 }}>
                {stats.sceneDistribution.map(s => {
                  const meta = SCENE_STYLES[s.scene];
                  const pct = sceneTotal ? Math.round((s.count / sceneTotal) * 100) : 0;
                  return (
                    <div key={s.scene}>
                      <div className="flex between" style={{ gap: 8 }}>
                        <span className="flex" style={{ gap: 6, minWidth: 0 }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: meta?.solid || 'var(--text-3)', flexShrink: 0 }} />
                          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap' }}>{meta?.full || s.label}</span>
                        </span>
                        <span className="num" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)', whiteSpace: 'nowrap' }}>{s.count} 顿 · {pct}%</span>
                      </div>
                      <div style={{ height: 4, borderRadius: 99, background: 'var(--surface-muted)', marginTop: 5, overflow: 'hidden' }}>
                        <div style={{ width: `${Math.max(pct, 3)}%`, height: '100%', borderRadius: 99, background: meta?.solid || 'var(--text-3)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex between" style={{ marginBottom: 10 }}>
              <div className="flex gap8">
                <span style={{ color: 'var(--brand)', display: 'inline-flex' }}><Flame size={16} /></span>
                <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>辣度谱</span>
              </div>
              <span className="tiny">按顿统计</span>
            </div>
            <div style={{ display: 'flex', height: 10, borderRadius: 99, overflow: 'hidden', background: 'var(--surface-muted)', gap: 2 }}>
              {stats.spicyDistribution.filter(s => s.count > 0).map(s => (
                <span key={s.level} style={{ flex: s.count, minWidth: 3, background: SPICY_COLORS[s.level], transition: 'flex 0.4s ease' }} />
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6, marginTop: 10 }}>
              {stats.spicyDistribution.map(s => (
                <div key={s.level} style={{ textAlign: 'center', background: s.count > 0 ? 'var(--surface-muted)' : 'transparent', borderRadius: 10, padding: '6px 2px 5px', opacity: s.count > 0 ? 1 : 0.5 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, fontSize: 11, fontWeight: 700, color: 'var(--text-2)' }}>
                    <span style={{ width: 6, height: 6, borderRadius: 3, background: SPICY_COLORS[s.level], flexShrink: 0 }} />
                    {s.label}
                  </div>
                  <div className="num" style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--text)', marginTop: 2 }}>
                    {s.count}<span style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--text-3)', marginLeft: 1 }}>顿</span>
                  </div>
                  <div className="num" style={{ fontSize: 10, color: 'var(--text-3)' }}>{s.percent}%</div>
                </div>
              ))}
            </div>

            <div className="divider" style={{ margin: '16px 0 12px' }} />

            <div className="flex between" style={{ marginBottom: 2 }}>
              <div className="flex gap8">
                <span style={{ color: 'var(--brand)', display: 'inline-flex' }}><Soup size={16} /></span>
                <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>锅底偏好</span>
              </div>
              <span className="tiny">上榜 {stats.brothTop.length} 种</span>
            </div>
            {stats.brothTop.length === 0 ? (
              <EmptyHint text="这一年还没有锅底记录" />
            ) : stats.brothTop.map(b => (
              <div key={b.key} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 9 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: b.color || 'var(--brand)', flexShrink: 0 }} />
                <span style={{ width: 90, fontSize: 12.5, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flexShrink: 0 }}>{b.label}</span>
                <span style={{ flex: 1, height: 6, borderRadius: 99, background: 'var(--surface-muted)', overflow: 'hidden' }}>
                  <span style={{ display: 'block', width: `${Math.max(8, Math.round((b.count / maxBrothCount) * 100))}%`, height: '100%', borderRadius: 99, background: b.color || 'var(--brand)', opacity: 0.9 }} />
                </span>
                <span className="num" style={{ width: 34, textAlign: 'right', fontSize: 11.5, fontWeight: 700, color: 'var(--text-2)', flexShrink: 0 }}>{b.count} 次</span>
              </div>
            ))}
          </div>

          {/* 店铺排行榜 TOP5 */}
          <div className="section-header">
            <h3 className="section-title">常去店铺 TOP5</h3>
            <span className="tiny">按打卡次数</span>
          </div>
          <div className="card" style={{ padding: '6px 8px' }}>
            {topShops.length === 0 ? (
              <EmptyHint text="还没有店铺记录" icon={<Store size={16} />} />
            ) : topShops.map((shop, idx) => (
              <button
                key={shop.shopName}
                type="button"
                className="ios-row-tappable"
                onClick={() => jumpToRecords({ query: shop.shopName })}
                aria-label={`${shop.shopName}，打卡 ${shop.count} 次，查看相关记录`}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 8px', width: '100%', textAlign: 'left', borderBottom: idx < topShops.length - 1 ? '0.5px solid var(--border)' : 'none' }}
              >
                <RankBadge rank={idx + 1} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{shop.shopName}</div>
                  <div className="tiny" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="num">打卡 {shop.count} 次</span>
                    <span>·</span>
                    <span className="flex" style={{ gap: 2 }}>
                      <Star size={11} color="#F2B84B" fill="#F2B84B" />
                      <span className="num">{shop.avgRating.toFixed(1)}</span>
                    </span>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div className="num" style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>{formatYuan(shop.totalCents)}</div>
                  <div className="tiny" style={{ marginTop: 2 }}>累计消费</div>
                </div>
              </button>
            ))}
          </div>

          {/* 涮菜图鉴 */}
          <div className="section-header">
            <h3 className="section-title">涮菜图鉴</h3>
            <span className="tiny num">已解锁 {unlockedAtlas} / {totalAtlas}</span>
          </div>
          <div className="card">
            <div className="flex between" style={{ gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
                  今年解锁了 <span className="num" style={{ color: 'var(--brand)', fontSize: 19, fontWeight: 800 }}>{unlockedAtlas}</span> 种食材
                </div>
                <div className="tiny" style={{ marginTop: 3 }}>
                  {unlockedAtlas === 0 ? '还没有解锁任何食材，吃一顿火锅就有了' : `图鉴收集进度 ${atlasPercent}% · 还有 ${totalAtlas - unlockedAtlas} 种等你解锁`}
                </div>
              </div>
              <div className="num" style={{ fontSize: 24, fontWeight: 800, color: 'var(--brand)', letterSpacing: -0.6, flexShrink: 0 }}>{atlasPercent}<span style={{ fontSize: 12, fontWeight: 700 }}>%</span></div>
            </div>
            <div style={{ height: 8, borderRadius: 99, background: 'var(--surface-muted)', overflow: 'hidden', marginTop: 10 }}>
              <div style={{ width: `${atlasPercent}%`, height: '100%', borderRadius: 99, background: 'linear-gradient(90deg, #F49A7F, var(--brand))', transition: 'width 0.5s ease' }} />
            </div>

            <div className="chip-scroll" style={{ marginTop: 14 }} role="tablist" aria-label="食材分组">
              <button
                type="button"
                role="tab"
                aria-selected={groupKey === 'all'}
                className={`chip${groupKey === 'all' ? ' active-solid' : ''}`}
                onClick={() => setGroupKey('all')}
                style={{ flexShrink: 0 }}
              >
                全部
                <span className="num" style={{ fontSize: 11, opacity: 0.75 }}>{unlockedAtlas}</span>
              </button>
              {INGREDIENT_GROUPS.map(g => (
                <button
                  key={g.key}
                  type="button"
                  role="tab"
                  aria-selected={groupKey === g.key}
                  className={`chip${groupKey === g.key ? ' active-solid' : ''}`}
                  onClick={() => setGroupKey(g.key)}
                  style={{ flexShrink: 0 }}
                >
                  {GROUP_SHORT_LABELS[g.key] || g.label}
                  <span className="num" style={{ fontSize: 11, opacity: 0.75 }}>{groupUnlocked[g.key] ?? 0}</span>
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 12 }}>
              {visibleAtlas.map(item => {
                const count = ingredientCounts.get(item.key) ?? 0;
                const unlocked = count > 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleAtlasClick(item, count)}
                    aria-label={unlocked ? `${item.name}，解锁 ${count} 次，点击查看吃过它的记录` : `${item.name}，尚未解锁`}
                    style={{
                      position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between',
                      minHeight: 62, padding: '9px 10px 8px', borderRadius: 14, textAlign: 'left',
                      background: unlocked ? 'linear-gradient(150deg, var(--brand-soft-strong), var(--brand-soft))' : 'var(--surface-muted)',
                      border: unlocked ? '1px solid var(--brand-soft-strong)' : '1px solid transparent',
                      opacity: unlocked ? 1 : 0.82,
                    }}
                  >
                    {unlocked && <span aria-hidden="true" style={{ position: 'absolute', top: 8, right: 8, width: 6, height: 6, borderRadius: '50%', background: 'var(--brand)' }} />}
                    <span style={{ fontSize: 13, fontWeight: 700, color: unlocked ? 'var(--brand)' : 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{item.name}</span>
                    <span className="num" style={{ fontSize: 11.5, fontWeight: 700, color: unlocked ? 'var(--brand)' : 'var(--text-3)', marginTop: 6, opacity: unlocked ? 0.95 : 0.65 }}>
                      {unlocked ? `×${count}次` : '未解锁'}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="tiny" style={{ marginTop: 10, lineHeight: 1.55 }}>点击已解锁的食材，可查看吃过它的火锅记录。</div>
          </div>

          {/* 高频食材 TOP10 */}
          <div className="section-header">
            <h3 className="section-title">高频涮菜 TOP10</h3>
            <span className="tiny">被点次数</span>
          </div>
          <div className="card">
            {stats.ingredientTop.length === 0 ? (
              <EmptyHint text="记录里还没有涮菜，下次记一锅时勾选食材吧" />
            ) : (
              <div style={{ display: 'grid', gap: 11 }}>
                {stats.ingredientTop.map((item, idx) => {
                  const widthPct = Math.max(8, Math.round((item.count / maxIngredientCount) * 100));
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => jumpToRecords({ ingredient: item.key })}
                      aria-label={`${item.label}，吃了 ${item.count} 次，点击查看记录`}
                      style={{ display: 'grid', gridTemplateColumns: '22px 62px minmax(0, 1fr) 42px', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left' }}
                    >
                      <span className="num" style={{ fontSize: 12, fontWeight: 800, color: idx < 3 ? 'var(--brand)' : 'var(--text-3)' }}>{String(idx + 1).padStart(2, '0')}</span>
                      <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
                      <span style={{ height: 8, borderRadius: 99, background: 'var(--surface-muted)', overflow: 'hidden', display: 'block' }}>
                        <span style={{ display: 'block', width: `${widthPct}%`, height: '100%', borderRadius: 99, background: idx === 0 ? 'var(--brand)' : 'linear-gradient(90deg, #F6A98F, var(--brand))' }} />
                      </span>
                      <span className="num" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-2)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {item.count}<span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-3)' }}> 次</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
