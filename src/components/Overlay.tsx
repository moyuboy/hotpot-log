import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export function Sheet({ open, onClose, title, children, right, left }: {
  open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode;
  right?: React.ReactNode; left?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="overlay-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : '弹窗'}>
        <div className="sheet-grabber" />
        <div className="sheet-header">
          <div style={{ minWidth: 70 }}>{left || <button type="button" onClick={onClose} className="btn-danger-text" style={{ fontSize: 16, minHeight: 36 }}>取消</button>}</div>
          <div className="sheet-title" style={{ textAlign: 'center', flex: 1 }}>{title}</div>
          <div style={{ minWidth: 70, display: 'flex', justifyContent: 'flex-end' }}>{right || <button type="button" onClick={onClose} className="icon-btn" style={{ width: 32, height: 32, background: 'var(--surface-muted)', color: 'var(--text-2)' }} aria-label="关闭"><X size={18} /></button>}</div>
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
  if (!open) return null;
  return createPortal(
    <div className="overlay-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="actionsheet" role="alertdialog" aria-modal="true">
        <div className="actionsheet-group">
          {(title || message) && <div className="actionsheet-msg">{title && <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: message ? 4 : 0 }}>{title}</div>}{message}</div>}
          {actions.map((a, idx) => (
            <button key={idx} type="button" className={`actionsheet-btn${a.destructive ? ' destructive' : ''}`} onClick={() => { onCancel(); a.onClick(); }}>{a.label}</button>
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
      style={{ width: 50, height: 30, borderRadius: 999, background: checked ? '#34C759' : 'var(--surface-muted-2)', padding: 2, transition: 'background 0.2s', flexShrink: 0, minHeight: 30, transform: 'none' }}>
      <span style={{ display: 'block', width: 26, height: 26, borderRadius: '50%', background: '#fff', boxShadow: '0 2px 5px rgba(0,0,0,0.2)', transform: checked ? 'translateX(20px)' : 'translateX(0)', transition: 'transform 0.2s' }} />
    </button>
  );
}
