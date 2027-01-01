import React from 'react';
import { Flame, Sparkles, Trophy, Crown, Heart, CalendarCheck, User, Store, Users, Compass, Star, UtensilsCrossed } from 'lucide-react';
import { BADGES, SPICY_LABELS } from '../domain/constants';
import type { SpicyLevel } from '../domain/types';

// 自绘铜锅/鸳鸯锅矢量插画（不用 emoji 充当主视觉）
export function HotpotIllustration({ size = 150, variant = 'yuanyang' }: { size?: number; variant?: 'yuanyang' | 'red' | 'pot' }) {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg width={size} height={size * 0.86} viewBox="0 0 200 172" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={`soupR-${uid}`} cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#FF8A4C" />
          <stop offset="1%" stopColor="#D92616" />
        </radialGradient>
        <radialGradient id={`soupT-${uid}`} cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#FFB185" />
          <stop offset="100%" stopColor="#F26B4F" />
        </radialGradient>
        <linearGradient id={`metal-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF7EA" />
          <stop offset="50%" stopColor="#E5D4B8" />
          <stop offset="100%" stopColor="#BFA582" />
        </linearGradient>
      </defs>
      {/* 蒸汽 */}
      <g stroke="#F2C9B8" strokeWidth="4" strokeLinecap="round" fill="none">
        <path className="steam-line" d="M66 44 C60 34, 72 28, 66 16" />
        <path className="steam-line" d="M100 38 C94 26, 108 20, 100 8" />
        <path className="steam-line" d="M134 44 C128 34, 140 28, 134 16" />
      </g>
      {/* 炭火炉座 */}
      <path d="M74 128 L68 156 Q100 164 132 156 L126 128 Z" fill={`url(#metal-${uid})`} />
      <rect x="62" y="153" width="76" height="9" rx="4.5" fill="#C7AE89" />
      <rect x="88" y="135" width="24" height="14" rx="6" fill="#5A3222" />
      <path d="M96 145 Q100 136 104 145" stroke="#FF8A3D" strokeWidth="3" strokeLinecap="round" />
      {/* 锅耳 */}
      <path d="M28 78 H14 Q8 78 8 86 Q8 94 14 94 H30" stroke="#C7AE89" strokeWidth="7" strokeLinecap="round" />
      <path d="M172 78 H186 Q192 78 192 86 Q192 94 186 94 H170" stroke="#C7AE89" strokeWidth="7" strokeLinecap="round" />
      {/* 锅身 */}
      <path d="M26 78 Q28 134 62 136 L138 136 Q172 134 174 78 Z" fill={`url(#metal-${uid})`} />
      <ellipse cx="100" cy="78" rx="74" ry="28" fill="#D9C7A7" />
      {variant === 'red' ? (
        <ellipse cx="100" cy="78" rx="67" ry="23" fill={`url(#soupR-${uid})`} />
      ) : (
        <g>
          <path d="M33 78 A67 23 0 0 1 167 78 C150 64, 136 92, 120 78 C106 66, 94 90, 78 78 C62 66, 50 92, 33 78 Z" fill={`url(#soupR-${uid})`} />
          <path d="M33 78 A67 23 0 0 0 167 78 C150 64, 136 92, 120 78 C106 66, 94 90, 78 78 C62 66, 50 92, 33 78 Z" fill={`url(#soupT-${uid})`} />
        </g>
      )}
      {/* 辣椒花椒点缀 */}
      <ellipse cx="62" cy="74" rx="7" ry="2.6" fill="#7A120B" transform="rotate(12 62 74)" />
      <ellipse cx="128" cy="73" rx="6" ry="2.4" fill="#8A1B10" transform="rotate(-15 128 73)" />
      <circle cx="80" cy="71" r="2.2" fill="#F9D89C" />
      <circle cx="116" cy="86" r="2.2" fill="#F9D89C" />
      {/* 香菜葱花 */}
      <circle cx="78" cy="85" r="4.5" fill="#63A24B" />
      <circle cx="124" cy="83" r="4" fill="#6CB352" />
      <circle cx="104" cy="68" r="3" fill="#FBEAD0" />
    </svg>
  );
}

const BADGE_ICON_MAP: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
  sparkles: Sparkles, pot: Flame, crown: Crown, trophy: Trophy, flame: Flame, heart: Heart,
  'calendar-check': CalendarCheck, user: User, store: Store, users: Users, compass: Compass, star: Star,
};

export function BadgeMedallion({ badgeId, unlocked, size = 52 }: { badgeId: string; unlocked: boolean; size?: number }) {
  const def = BADGES.find(b => b.id === badgeId) || BADGES[0];
  const Icon = BADGE_ICON_MAP[def.icon] || UtensilsCrossed;
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0,
      background: unlocked ? `linear-gradient(145deg, ${def.color}22, ${def.color}3D)` : 'var(--surface-muted)',
      border: unlocked ? `1.5px solid ${def.color}66` : '1.5px dashed var(--border-strong)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      filter: unlocked ? `drop-shadow(0 3px 8px ${def.color}30)` : 'grayscale(1)', opacity: unlocked ? 1 : 0.5,
    }}>
      <Icon size={Math.round(size * 0.46)} color={unlocked ? def.color : 'var(--text-3)'} />
    </div>
  );
}

export function SpicyPeppers({ level, size = 13 }: { level: SpicyLevel | number; size?: number }) {
  if (level <= 0) return <span style={{ fontSize: 11.5, color: 'var(--green)', fontWeight: 600 }}>不辣</span>;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }} title={SPICY_LABELS[level as SpicyLevel] || ''}>
      {Array.from({ length: Math.min(4, level) }, (_, i) => <Flame key={i} size={size} color="#E23E22" fill="#E23E22" />)}
    </span>
  );
}

export function StarRow({ value, onChange, size = 24 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <div style={{ display: 'inline-flex', gap: 4 }}>
      {[1, 2, 3, 4, 5].map(n => (
        onChange ? (
          <button key={n} type="button" aria-label={`${n}星`} onClick={() => onChange(n)} style={{ minWidth: 32, minHeight: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: 'none' }}>
            <Star size={size} color="#F2B84B" fill={n <= value ? '#F2B84B' : 'none'} />
          </button>
        ) : (
          <Star key={n} size={size * 0.62} color="#F2B84B" fill={n <= value ? '#F2B84B' : 'none'} />
        )
      ))}
    </div>
  );
}
