import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

function useModalBehavior(open: boolean, onClose: () => void) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    const scroller = document.querySelector<HTMLElement>('.phone-scroll-area');
    const scrollerOverflow = scroller ? scroller.style.overflowY : '';
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (scroller) scroller.style.overflowY = 'hidden';
    const focusTimer = window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'))
        .filter(el => el.offsetParent !== null);
      if (nodes.length === 0) { e.preventDefault(); panel.focus({ preventScroll: true }); return; }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || active === panel || !panel.contains(active)) { e.preventDefault(); last.focus(); }
      } else if (active === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
      if (scroller) scroller.style.overflowY = scrollerOverflow;
      if (prevFocus && document.contains(prevFocus)) prevFocus.focus({ preventScroll: true });
    };
  }, [open]);
  return panelRef;
}

export function Sheet({ open, onClose, title, children, right, left }: {
  open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode;
  right?: React.ReactNode; left?: React.ReactNode;
}) {
  const panelRef = useModalBehavior(open, onClose);
  const dragRef = useRef<{ pointerId: number; startY: number; lastY: number; startTime: number; dy: number; active: boolean } | null>(null);

  const beginDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea, select')) return;
    const panel = panelRef.current;
    if (!panel) return;
    dragRef.current = { pointerId: e.pointerId, startY: e.clientY, lastY: e.clientY, startTime: performance.now(), dy: 0, active: true };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ }
    panel.classList.add('is-dragging');
    panel.style.transition = 'none';
  };
  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    const panel = panelRef.current;
    if (!d || !d.active || d.pointerId !== e.pointerId || !panel) return;
    const raw = e.clientY - d.startY;
    d.dy = raw > 0 ? raw : raw * 0.16;
    d.lastY = e.clientY;
    panel.style.transform = 'translateY(' + d.dy.toFixed(1) + 'px)';
  };
  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    const panel = panelRef.current;
    if (!d || !d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    const elapsed = Math.max(1, performance.now() - d.startTime);
    const velocity = (d.lastY - d.startY) / elapsed;
    const shouldClose = d.dy > 110 || (d.dy > 24 && velocity > 0.55);
    dragRef.current = null;
    if (!panel) return;
    panel.classList.remove('is-dragging');
    if (shouldClose) {
      panel.style.transition = 'transform 0.2s ease-in';
      panel.style.transform = 'translateY(110%)';
      window.setTimeout(() => onClose(), 160);
    } else {
      panel.style.transition = 'transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)';
      panel.style.transform = 'translateY(0px)';
      window.setTimeout(() => { if (panelRef.current) { panelRef.current.style.transition = ''; panelRef.current.style.transform = ''; } }, 300);
    }
  };

  if (!open) return null;
  return createPortal(
    <div className="overlay-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panelRef} className="sheet" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : '弹窗'} tabIndex={-1} style={{ outline: 'none' }}>
        <div className="sheet-grabber" aria-hidden="true" onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} />
        <div className="sheet-header" onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
          <div style={{ minWidth: 70, minHeight: 44, display: 'flex', alignItems: 'center' }}>{left || <button type="button" onClick={onClose} className="sheet-cancel">取消</button>}</div>
          <div className="sheet-title" style={{ textAlign: 'center', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</div>
          <div style={{ minWidth: 70, minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>{right || <button type="button" onClick={onClose} className="icon-btn" style={{ width: 32, height: 32, background: 'var(--surface-muted)', color: 'var(--text-2)' }} aria-label="关闭"><X size={18} /></button>}</div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}

export function ActionSheet({ open, title, message, actions, cancelText = '取消', onCancel }: {
  open: boolean; title?: string; message?: string; cancelText?: string;
  actions: { label: string; destructive?: boolean; onClick: () => void }[];
  onCancel: () => void;
}) {
  const panelRef = useModalBehavior(open, onCancel);
  if (!open) return null;
  return createPortal(
    <div className="overlay-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div ref={panelRef} className="actionsheet" role="alertdialog" aria-modal="true" tabIndex={-1} style={{ outline: 'none' }}>
        <div className="actionsheet-group">
          {(title || message) && <div className="actionsheet-msg">{title && <div style={{ fontWeight: 600, color: 'var(--text)', marginBottom: message ? 4 : 0 }}>{title}</div>}{message}</div>}
          {actions.map((a, idx) => (
            <button key={idx} type="button" className={'actionsheet-btn' + (a.destructive ? ' destructive' : '')} onClick={() => { onCancel(); a.onClick(); }}>{a.label}</button>
          ))}
        </div>
        <button type="button" className="actionsheet-btn cancel" onClick={onCancel}>{cancelText}</button>
      </div>
    </div>,
    document.body
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label || '开关'} onClick={() => onChange(!checked)}
      style={{ width: 50, height: 30, borderRadius: 999, background: checked ? 'var(--switch-on)' : 'var(--switch-off)', border: checked ? '1px solid transparent' : '1px solid var(--border-strong)', padding: 2, transition: 'background 0.2s', flexShrink: 0, minHeight: 30 }}>
      <span style={{ display: 'block', width: 26, height: 26, borderRadius: '50%', background: '#fff', boxShadow: '0 2px 5px rgba(0,0,0,0.22)', transform: checked ? 'translateX(20px)' : 'translateX(0)', transition: 'transform 0.2s cubic-bezier(0.32, 0.72, 0, 1)' }} />
    </button>
  );
}
