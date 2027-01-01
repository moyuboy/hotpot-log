import { useEffect, useRef, useState } from 'react';
import { LayoutGrid, NotebookText, UserRound, Plus, Sparkles, PartyPopper, RotateCcw } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { DashboardPage } from './pages/DashboardPage';
import { RecordsPage } from './pages/RecordsPage';
import { ProfilePage } from './pages/ProfilePage';
import { RecordFormSheet } from './pages/RecordFormSheet';
import { RecordDetailSheet } from './components/RecordDetailSheet';
import { Sheet } from './components/Overlay';
import { HotpotIllustration, BadgeMedallion } from './components/Artwork';
import { BADGES } from './domain/constants';
import type { TabId } from './domain/types';

export function App() {
  const loaded = useAppStore(s => s.loaded);
  const init = useAppStore(s => s.init);
  const activeTab = useAppStore(s => s.activeTab);
  const setTab = useAppStore(s => s.setTab);
  const openNewRecord = useAppStore(s => s.openNewRecord);
  const detailRecordId = useAppStore(s => s.detailRecordId);
  const recordFormOpen = useAppStore(s => s.recordFormOpen);
  const toast = useAppStore(s => s.toast);
  const lastDeleted = useAppStore(s => s.lastDeleted);
  const undoDelete = useAppStore(s => s.undoDelete);
  const celebration = useAppStore(s => s.celebration);
  const closeCelebration = useAppStore(s => s.closeCelebration);
  const theme = useAppStore(s => s.settings.theme);
  const applyThemeDom = useAppStore(s => s.applyThemeDom);

  const scrollRef = useRef<HTMLDivElement>(null);
  const lastTabRef = useRef<TabId>(activeTab);
  const [undoAvailable, setUndoAvailable] = useState(false);

  useEffect(() => { init(); }, [init]);

  useEffect(() => {
    applyThemeDom();
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeDom();
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [theme, applyThemeDom]);

  useEffect(() => {
    if (lastTabRef.current !== activeTab) {
      lastTabRef.current = activeTab;
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      window.scrollTo({ top: 0, left: 0 });
    }
  }, [activeTab]);

  useEffect(() => {
    if (lastDeleted && toast) {
      setUndoAvailable(true);
      const t = setTimeout(() => setUndoAvailable(false), 3200);
      return () => clearTimeout(t);
    }
    setUndoAvailable(false);
  }, [lastDeleted, toast]);

  if (!loaded) {
    return (
      <div className="desktop-backdrop">
        <div className="phone-stage" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <HotpotIllustration size={170} />
          <h1 style={{ fontSize: 26, fontWeight: 800, color: 'var(--brand)', letterSpacing: -0.5 }}>锅记</h1>
          <p className="muted" style={{ fontSize: 13 }}>正在预热锅底，打开你的年度手账…</p>
        </div>
      </div>
    );
  }

  const tabs: { id: TabId; label: string; icon: typeof LayoutGrid }[] = [
    { id: 'dashboard', label: '看板', icon: LayoutGrid },
    { id: 'records', label: '记录', icon: NotebookText },
    { id: 'profile', label: '我的', icon: UserRound },
  ];

  return (
    <div className="desktop-backdrop">
      <div className="phone-stage">
        <div className="ios-nav glass">
          <div className="ios-nav-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 30, height: 30, borderRadius: 9, background: 'var(--brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 10px rgba(226,62,34,0.25)' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M4 11h16c0 4.5-3.5 8-8 8s-8-3.5-8-8Z" fill="#fff" opacity="0.95" />
                  <path d="M2 11h20" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M9 7c-1-1.2 1-2.2 0-3.5M13.5 7c-1-1.2 1-2.2 0-3.5" stroke="#FFE0B2" strokeWidth="1.7" strokeLinecap="round" />
                </svg>
              </span>
              <span style={{ fontWeight: 800, fontSize: 17, letterSpacing: -0.3 }}>锅记</span>
            </div>
            <button type="button" className="chip active" style={{ minHeight: 32, padding: '4px 12px', fontSize: 12.5 }} onClick={() => openNewRecord()} aria-label="顶部记一笔">
              <Sparkles size={13} /> 拍照 / 记账
            </button>
          </div>
        </div>

        <div className="phone-scroll-area" ref={scrollRef}>
          <div style={{ display: activeTab === 'dashboard' ? 'block' : 'none' }}><DashboardPage /></div>
          <div style={{ display: activeTab === 'records' ? 'block' : 'none' }}><RecordsPage /></div>
          <div style={{ display: activeTab === 'profile' ? 'block' : 'none' }}><ProfilePage /></div>
        </div>

        <nav className="tabbar glass" aria-label="底部导航">
          {tabs.slice(0, 2).map(t => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button key={t.id} type="button" className={`tabbar-item${active ? ' active' : ''}`} onClick={() => setTab(t.id)} aria-current={active ? 'page' : undefined} data-testid={`tab-${t.id}`}>
                <Icon size={22} strokeWidth={active ? 2.4 : 1.9} />
                <span>{t.label}</span>
              </button>
            );
          })}
          <div className="tabbar-plus-wrap">
            <button type="button" className="tabbar-plus" onClick={() => openNewRecord()} aria-label="记一锅" data-testid="fab-add">
              <Plus size={26} strokeWidth={2.8} />
            </button>
            <span className="tabbar-plus-label">记一锅</span>
          </div>
          {tabs.slice(2).map(t => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button key={t.id} type="button" className={`tabbar-item${active ? ' active' : ''}`} onClick={() => setTab(t.id)} aria-current={active ? 'page' : undefined} data-testid={`tab-${t.id}`}>
                <Icon size={22} strokeWidth={active ? 2.4 : 1.9} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        <RecordFormSheet />
        <RecordDetailSheet recordId={detailRecordId} />

        {toast && (
          <div className="toast-wrap">
            <div className="toast" style={{ display: 'flex', alignItems: 'center', gap: 10 }} role="status">
              <span>{toast.text}</span>
              {undoAvailable && lastDeleted && (
                <button type="button" onClick={() => undoDelete()} style={{ color: '#FFB49A', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 3, minHeight: 24, padding: '0 4px' }}>
                  <RotateCcw size={13} /> 撤销
                </button>
              )}
            </div>
          </div>
        )}

        <Sheet open={Boolean(celebration)} onClose={closeCelebration} title={celebration?.title || '解锁新成就'}
          right={<button type="button" onClick={closeCelebration} style={{ color: 'var(--brand)', fontWeight: 700, fontSize: 15, minHeight: 36 }}>收下</button>}>
          <div style={{ textAlign: 'center', padding: '14px 0 10px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--brand)', fontWeight: 700, fontSize: 14, marginBottom: 14 }}>
              <PartyPopper size={18} /> 锅里又有新惊喜！
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
              {(celebration?.badgeIds || []).map(id => {
                const def = BADGES.find(b => b.id === id);
                return (
                  <div key={id} style={{ width: 132, background: 'var(--card-solid)', border: '1px solid var(--border)', borderRadius: 20, padding: 16, animation: 'popIn 0.45s ease-out' }}>
                    <div style={{ display: 'flex', justifyContent: 'center' }}><BadgeMedallion badgeId={id} unlocked size={72} /></div>
                    <div style={{ fontWeight: 800, fontSize: 15, marginTop: 10 }}>{def?.name}</div>
                    <div className="tiny" style={{ marginTop: 5, lineHeight: 1.4 }}>{def?.desc}</div>
                  </div>
                );
              })}
            </div>
            <button type="button" className="btn-primary" style={{ width: '100%', marginTop: 22 }} onClick={closeCelebration}>太棒啦，继续涮锅！</button>
          </div>
        </Sheet>
      </div>
    </div>
  );
}
