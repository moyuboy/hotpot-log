import { useEffect, useRef, useState } from 'react';
import { LayoutGrid, NotebookText, UserRound, Plus, PartyPopper, RotateCcw, Sparkles } from 'lucide-react';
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

  // 回到前台或加载时检查 PWA 更新：有新版本且未在填写弹层时自动刷新一次，避免长期停留在旧界面
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let pendingReload = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    const reloadIfIdle = () => {
      if (!pendingReload || document.querySelector('.sheet')) return;
      pendingReload = false;
      window.location.reload();
    };
    const onControllerChange = () => {
      if (!hadController) return;
      pendingReload = true;
      reloadIfIdle();
    };
    const checkUpdate = () => {
      if (document.visibilityState !== 'visible') return;
      reloadIfIdle();
      navigator.serviceWorker.getRegistration()
        .then(reg => { if (reg) void reg.update().catch(() => undefined); })
        .catch(() => undefined);
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    document.addEventListener('visibilitychange', checkUpdate);
    checkUpdate();
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', checkUpdate);
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    applyThemeDom();
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeDom();
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [theme, loaded, applyThemeDom]);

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
      const t = setTimeout(() => setUndoAvailable(false), 3600);
      return () => clearTimeout(t);
    }
    setUndoAvailable(false);
  }, [lastDeleted, toast]);

  if (!loaded) {
    return (
      <div className="desktop-backdrop">
        <div className="phone-stage" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <HotpotIllustration size={160} />
          <h1 style={{ fontSize: 26, fontWeight: 600, color: 'var(--brand)', letterSpacing: -0.5 }}>锅记</h1>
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
        <header className="ios-nav glass">
          <div className="ios-nav-inner">
            <div className="ios-brand">
              <span className="ios-brand-mark" aria-hidden="true">
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M4 11h16c0 4.5-3.5 8-8 8s-8-3.5-8-8Z" fill="#fff" opacity="0.95" />
                  <path d="M2 11h20" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M9 7c-1-1.2 1-2.2 0-3.5M13.5 7c-1-1.2 1-2.2 0-3.5" stroke="#FFE0B2" strokeWidth="1.7" strokeLinecap="round" />
                </svg>
              </span>
              <span className="ios-brand-name">锅记</span>
              <span className="ios-brand-sub">年度火锅手账</span>
            </div>
            <button type="button" className="ios-nav-action" onClick={() => openNewRecord()} aria-label="顶部记一笔">
              <Sparkles size={14} /> 拍照 / 记账
            </button>
          </div>
        </header>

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
              <button key={t.id} type="button" className={'tabbar-item' + (active ? ' active' : '')} onClick={() => setTab(t.id)} aria-current={active ? 'page' : undefined} data-testid={'tab-' + t.id}>
                <Icon size={22} strokeWidth={active ? 2.2 : 1.8} />
                <span>{t.label}</span>
              </button>
            );
          })}
          <div className="tabbar-plus-wrap">
            <button type="button" className="tabbar-plus" onClick={() => openNewRecord()} aria-label="记一锅" data-testid="fab-add">
              <Plus size={25} strokeWidth={2.4} />
            </button>
            <span className="tabbar-plus-label">记一锅</span>
          </div>
          {tabs.slice(2).map(t => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button key={t.id} type="button" className={'tabbar-item' + (active ? ' active' : '')} onClick={() => setTab(t.id)} aria-current={active ? 'page' : undefined} data-testid={'tab-' + t.id}>
                <Icon size={22} strokeWidth={active ? 2.2 : 1.8} />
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
                <button type="button" onClick={() => undoDelete()} style={{ color: 'var(--toast-link)', fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 3, minHeight: 28, padding: '0 4px' }}>
                  <RotateCcw size={13} /> 撤销
                </button>
              )}
            </div>
          </div>
        )}

        <Sheet open={Boolean(celebration)} onClose={closeCelebration} title="解锁新成就" left={<span aria-hidden="true" />}>
          <div className="celebration">
            <div className="celebration-kicker"><PartyPopper size={15} /> 新成就解锁</div>
            <div className="celebration-medals">
              {(celebration?.badgeIds || []).map(id => {
                const def = BADGES.find(b => b.id === id);
                return (
                  <div key={id} className="celebration-medal">
                    <div className="medal-pop"><BadgeMedallion badgeId={id} unlocked size={92} /></div>
                    <div className="celebration-name">{def?.name}</div>
                    <div className="celebration-desc">{def?.desc}</div>
                  </div>
                );
              })}
            </div>
            <button type="button" className="btn-primary" style={{ width: '100%', marginTop: 22 }} onClick={closeCelebration}>太棒啦，继续涮锅</button>
          </div>
        </Sheet>
      </div>
    </div>
  );
}
