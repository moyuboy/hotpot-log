import { Sparkles } from 'lucide-react';

export function DemoBanner({ count, onExit }: { count: number; onExit: () => void }) {
  return (
    <div className="demo-banner" role="status">
      <Sparkles size={15} className="demo-banner-icon" aria-hidden="true" />
      <div className="demo-banner-text">示例预览中 · 含 {count} 条示例记录</div>
      <button type="button" className="demo-banner-btn" onClick={onExit}>退出预览</button>
    </div>
  );
}
