import React, { useId } from 'react';

export const MASCOT_OPTIONS = [
  {
    id: 'flame',
    name: 'Bé Lửa',
    fullName: 'Bé Lửa Học Bá',
    pillCls: null // Dùng màu tiến hóa theo streak
  },
  {
    id: 'robot',
    name: 'Robot AI',
    fullName: 'Bé Robot AI',
    pillCls:
      'bg-indigo-50 hover:bg-indigo-100/90 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 border-indigo-200/90 dark:border-indigo-400/35 text-indigo-700 dark:text-indigo-300'
  },
  {
    id: 'owl',
    name: 'Cú Mèo',
    fullName: 'Cú Mèo Học Đêm',
    pillCls:
      'bg-violet-50 hover:bg-violet-100/90 dark:bg-violet-500/15 dark:hover:bg-violet-500/25 border-violet-200/90 dark:border-violet-400/35 text-violet-700 dark:text-violet-300'
  },
  {
    id: 'cat',
    name: 'Mèo',
    fullName: 'Mèo Tri Thức',
    pillCls:
      'bg-pink-50 hover:bg-pink-100/90 dark:bg-pink-500/15 dark:hover:bg-pink-500/25 border-pink-200/90 dark:border-pink-400/35 text-pink-700 dark:text-pink-300'
  },
  {
    id: 'dragon',
    name: 'Rồng Con',
    fullName: 'Rồng Con Phun Lửa',
    pillCls:
      'bg-emerald-50 hover:bg-emerald-100/90 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border-emerald-200/90 dark:border-emerald-400/35 text-emerald-700 dark:text-emerald-300'
  },
  {
    id: 'slime',
    name: 'Slime',
    fullName: 'Slime Ánh Sáng',
    pillCls:
      'bg-cyan-50 hover:bg-cyan-100/90 dark:bg-cyan-500/15 dark:hover:bg-cyan-500/25 border-cyan-200/90 dark:border-cyan-400/35 text-cyan-700 dark:text-cyan-300'
  }
];

export function getFlameTier(streakDays = 1) {
  const days = Math.max(1, Number(streakDays) || 1);
  if (days >= 14) {
    return {
      level: 4,
      name: 'Lửa Huyền Thoại',
      nextTarget: null,
      nextName: null,
      outerTop: '#67e8f9',
      outerMid: '#38bdf8',
      outerBottom: '#4f46e5',
      inner: '#e0f2fe',
      spark: '#7dd3fc',
      aura: '#38bdf8',
      mouth: '#1e1b4b',
      crown: true,
      pillCls:
        'bg-sky-50 hover:bg-sky-100/90 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 border-sky-200/90 dark:border-sky-400/35 text-sky-700 dark:text-sky-300'
    };
  }
  if (days >= 7) {
    return {
      level: 3,
      name: 'Lửa Học Bá',
      nextTarget: 14,
      nextName: 'Lửa Huyền Thoại',
      outerTop: '#f472b6',
      outerMid: '#a855f7',
      outerBottom: '#6366f1',
      inner: '#fce7f3',
      spark: '#f0abfc',
      aura: '#a855f7',
      mouth: '#3b0764',
      crown: false,
      pillCls:
        'bg-fuchsia-50 hover:bg-fuchsia-100/90 dark:bg-fuchsia-500/15 dark:hover:bg-fuchsia-500/25 border-fuchsia-200/90 dark:border-fuchsia-400/35 text-fuchsia-700 dark:text-fuchsia-300'
    };
  }
  if (days >= 3) {
    return {
      level: 2,
      name: 'Lửa Chăm Chỉ',
      nextTarget: 7,
      nextName: 'Lửa Học Bá',
      outerTop: '#fde047',
      outerMid: '#f97316',
      outerBottom: '#dc2626',
      inner: '#fef9c3',
      spark: '#fb923c',
      aura: '#f97316',
      mouth: '#7c2d12',
      crown: false,
      pillCls:
        'bg-orange-50 hover:bg-orange-100/90 dark:bg-orange-500/15 dark:hover:bg-orange-500/25 border-orange-200/90 dark:border-orange-400/35 text-orange-700 dark:text-orange-300'
    };
  }
  return {
    level: 1,
    name: 'Lửa Khởi Đầu',
    nextTarget: 3,
    nextName: 'Lửa Chăm Chỉ',
    outerTop: '#fde047',
    outerMid: '#fb923c',
    outerBottom: '#ea580c',
    inner: '#fef08a',
    spark: '#fbbf24',
    aura: '#fb923c',
    mouth: '#7c2d12',
    crown: false,
    pillCls:
      'bg-amber-50 hover:bg-amber-100/90 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border-amber-200/90 dark:border-amber-400/35 text-amber-700 dark:text-amber-300'
  };
}

export function getMascotPillClass(mascotId, streak = 1) {
  const opt = MASCOT_OPTIONS.find((m) => m.id === mascotId);
  if (opt?.pillCls) return opt.pillCls;
  return getFlameTier(streak).pillCls;
}

export default function FlameMascot({
  mascot = 'flame',
  streak = 1,
  className = 'w-6 h-6',
  celebrate = false
}) {
  const uid = useId().replace(/:/g, '');
  const tier = getFlameTier(streak);

  const renderSvg = () => {
    switch (mascot) {
      case 'robot':
        return (
          <svg viewBox="0 0 48 48" className="w-full h-full overflow-visible" aria-hidden="true">
            <g className="mascot-float">
              <line x1="24" y1="13" x2="24" y2="7" stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="24" cy="6" r="3" fill="#38bdf8" className="flame-aura" />
              <rect x="9" y="13" width="30" height="24" rx="9" fill="#6366f1" />
              <rect x="13" y="18" width="22" height="14" rx="5" fill="#0f172a" />
              <g className="flame-eyes">
                <rect x="17" y="22.5" width="4.5" height="5" rx="2" fill="#38bdf8" />
                <rect x="26.5" y="22.5" width="4.5" height="5" rx="2" fill="#38bdf8" />
              </g>
              <path d="M21 29.2 Q24 31.2 27 29.2" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" fill="none" />
              <rect x="6" y="21" width="3.5" height="8" rx="1.7" fill="#a5b4fc" />
              <rect x="38.5" y="21" width="3.5" height="8" rx="1.7" fill="#a5b4fc" />
            </g>
            <ellipse cx="24" cy="43" rx="9" ry="2" fill="#6366f1" opacity="0.3" className="flame-aura" />
          </svg>
        );

      case 'owl':
        return (
          <svg viewBox="0 0 48 48" className="w-full h-full overflow-visible" aria-hidden="true">
            <g className="mascot-float">
              <path d="M12 22 C7 24, 7 33, 12 34 Z" fill="#6d28d9" className="mascot-wing-l" />
              <path d="M36 22 C41 24, 41 33, 36 34 Z" fill="#6d28d9" className="mascot-wing-r" />
              <path d="M15 11 L19 16 L13 17 Z" fill="#7c3aed" />
              <path d="M33 11 L29 16 L35 17 Z" fill="#7c3aed" />
              <ellipse cx="24" cy="26" rx="13.5" ry="14.5" fill="#8b5cf6" />
              <ellipse cx="24" cy="31" rx="8.5" ry="8" fill="#ede9fe" />
              <circle cx="18.5" cy="22" r="5" fill="#ffffff" stroke="#fbbf24" strokeWidth="1.8" />
              <circle cx="29.5" cy="22" r="5" fill="#ffffff" stroke="#fbbf24" strokeWidth="1.8" />
              <line x1="23.5" y1="22" x2="24.5" y2="22" stroke="#fbbf24" strokeWidth="1.8" />
              <g className="flame-eyes">
                <circle cx="18.5" cy="22" r="2.2" fill="#1e1b4b" />
                <circle cx="29.5" cy="22" r="2.2" fill="#1e1b4b" />
                <circle cx="19.2" cy="21.2" r="0.7" fill="#ffffff" />
                <circle cx="30.2" cy="21.2" r="0.7" fill="#ffffff" />
              </g>
              <path d="M22 26 L26 26 L24 29.5 Z" fill="#f59e0b" />
            </g>
          </svg>
        );

      case 'cat':
        return (
          <svg viewBox="0 0 48 48" className="w-full h-full overflow-visible" aria-hidden="true">
            <path d="M34 36 Q43 32 40 23" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" fill="none" className="mascot-tail" />
            <g className="mascot-float">
              <path d="M13 18 L14 9 L21 15 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
              <path d="M35 18 L34 9 L27 15 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
              <path d="M14.5 16.5 L15.2 11.5 L19 15 Z" fill="#fda4af" />
              <path d="M33.5 16.5 L32.8 11.5 L29 15 Z" fill="#fda4af" />
              <ellipse cx="24" cy="27" rx="13.5" ry="12.5" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.2" />
              <polygon points="24,6 34,10 24,14 14,10" fill="#312e81" />
              <line x1="33" y1="10" x2="34.5" y2="15" stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round" />
              <circle cx="34.5" cy="15.5" r="1.3" fill="#fbbf24" />
              <g className="flame-eyes">
                <circle cx="19" cy="26" r="2.2" fill="#0f172a" />
                <circle cx="29" cy="26" r="2.2" fill="#0f172a" />
              </g>
              <circle cx="15.5" cy="29.5" r="2" fill="#fda4af" opacity="0.7" />
              <circle cx="32.5" cy="29.5" r="2" fill="#fda4af" opacity="0.7" />
              <path d="M22.5 29 L24 30.5 L25.5 29" stroke="#fb7185" strokeWidth="1.6" strokeLinecap="round" fill="none" />
            </g>
          </svg>
        );

      case 'dragon':
        return (
          <svg viewBox="0 0 48 48" className="w-full h-full overflow-visible" aria-hidden="true">
            <g className="mascot-float">
              <path d="M13 24 C6 19, 6 29, 12 31 Z" fill="#059669" className="mascot-wing-l" />
              <path d="M31 24 C38 19, 38 29, 32 31 Z" fill="#059669" className="mascot-wing-r" />
              <path d="M16 14 L14 8 L20 13 Z" fill="#fbbf24" />
              <path d="M28 14 L30 8 L24 13 Z" fill="#fbbf24" />
              <ellipse cx="22" cy="26" rx="12" ry="13" fill="#10b981" />
              <ellipse cx="22" cy="31" rx="7.5" ry="7" fill="#a7f3d0" />
              <g className="flame-eyes">
                <circle cx="18" cy="22.5" r="2.2" fill="#064e3b" />
                <circle cx="26.5" cy="22.5" r="2.2" fill="#064e3b" />
                <circle cx="18.7" cy="21.8" r="0.7" fill="#ffffff" />
                <circle cx="27.2" cy="21.8" r="0.7" fill="#ffffff" />
              </g>
              <path d="M20 27 Q22.5 29 25 27" stroke="#065f46" strokeWidth="1.6" strokeLinecap="round" fill="none" />
              <g className="mascot-puff">
                <circle cx="35" cy="26" r="3" fill="#f97316" />
                <circle cx="38.5" cy="25" r="2" fill="#fde047" />
              </g>
            </g>
          </svg>
        );

      case 'slime':
        return (
          <svg viewBox="0 0 48 48" className="w-full h-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id={`slimeGrad_${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#c084fc" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
            <g className="mascot-orbit">
              <circle cx="24" cy="6" r="2.2" fill="#fde047" />
              <circle cx="41" cy="27" r="1.6" fill="#38bdf8" />
            </g>
            <g className="mascot-slime">
              <path
                d="M10 33 C10 21, 16 14, 24 14 C32 14, 38 21, 38 33 C38 38.5, 33 41, 24 41 C15 41, 10 38.5, 10 33 Z"
                fill={`url(#slimeGrad_${uid})`}
              />
              <ellipse cx="18" cy="21" rx="3.5" ry="2" fill="#ffffff" opacity="0.45" transform="rotate(-25 18 21)" />
              <g className="flame-eyes">
                <circle cx="19" cy="28.5" r="2.2" fill="#1e1b4b" />
                <circle cx="29" cy="28.5" r="2.2" fill="#1e1b4b" />
                <circle cx="19.7" cy="27.8" r="0.7" fill="#ffffff" />
                <circle cx="29.7" cy="27.8" r="0.7" fill="#ffffff" />
              </g>
              <path d="M21.5 32.5 Q24 35 26.5 32.5" stroke="#1e1b4b" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            </g>
          </svg>
        );

      case 'flame':
      default:
        return (
          <svg viewBox="0 0 48 48" className="w-full h-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id={`flameGrad_${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={tier.outerTop} />
                <stop offset="55%" stopColor={tier.outerMid} />
                <stop offset="100%" stopColor={tier.outerBottom} />
              </linearGradient>
            </defs>
            <circle cx="24" cy="29" r="15" fill={tier.aura} className="flame-aura" />
            <circle cx="12" cy="15" r="2.1" fill={tier.spark} className="flame-spark-1" />
            <circle cx="36" cy="12" r="1.8" fill={tier.outerTop} className="flame-spark-2" />
            {tier.level >= 2 && (
              <circle cx="25" cy="7" r="1.5" fill={tier.inner} className="flame-spark-3" />
            )}
            <g className="flame-body">
              <path
                d="M24 5 C29.5 13, 38 18.5, 37.2 29.2 C36.5 37.2, 31 42.5, 24 42.5 C17 42.5, 11.5 37.2, 10.8 29.2 C10.2 21, 16 16, 19.2 12 C19.8 16, 22.2 15, 24 5 Z"
                fill={`url(#flameGrad_${uid})`}
              />
              <path
                d="M24 19 C28 24, 31 28, 30.5 34 C30 38.2, 27.5 40.5, 24 40.5 C20.5 40.5, 18 38.2, 17.5 34 C17 28, 20 24, 24 19 Z"
                fill={tier.inner}
                opacity="0.88"
              />
              {tier.crown && (
                <path
                  d="M17.5 11.5 L19 6.5 L24 9.5 L29 6.5 L30.5 11.5 Z"
                  fill="#fde047"
                  stroke="#ca8a04"
                  strokeWidth="1"
                  strokeLinejoin="round"
                />
              )}
              <g className="flame-eyes">
                <circle cx="19.3" cy="30" r="2.2" fill="#1e1b4b" />
                <circle cx="28.7" cy="30" r="2.2" fill="#1e1b4b" />
                <circle cx="20" cy="29.2" r="0.75" fill="#ffffff" />
                <circle cx="29.4" cy="29.2" r="0.75" fill="#ffffff" />
              </g>
              <circle cx="15.8" cy="33" r="1.6" fill="#fb7185" opacity="0.55" />
              <circle cx="32.2" cy="33" r="1.6" fill="#fb7185" opacity="0.55" />
              <path
                d="M21.4 34.2 Q24 36.8 26.6 34.2"
                stroke={tier.mouth}
                strokeWidth="1.9"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </svg>
        );
    }
  };

  return (
    <span className={`inline-flex items-center justify-center shrink-0 ${className} ${celebrate ? 'flame-celebrate' : ''}`}>
      {renderSvg()}
    </span>
  );
}
