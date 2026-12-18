import React, { useEffect, useId, useRef, useState } from 'react';
import { animate, motion, useReducedMotion } from 'framer-motion';
import { PieChart } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export interface DonutRingBreakdownItem {
  label: string;
  value: string;
}

interface DonutRing3DChartProps {
  value: number;
  title: string;
  subtitle: string;
  statusLabel: string;
  accentTone?: 'maroon' | 'emerald' | 'amber';
  breakdown?: DonutRingBreakdownItem[];
  compact?: boolean;
  variant?: 'surface' | 'inset';
}

export const DonutRing3DChart: React.FC<DonutRing3DChartProps> = ({
  value,
  title,
  subtitle,
  statusLabel,
  accentTone = 'maroon',
  breakdown = [],
  compact = false,
  variant = 'surface',
}) => {
  const uid = useId().replace(/:/g, '');
  const { isDark } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [inspectExpanded, setInspectExpanded] = useState(false);

  const clampedValue = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const [displayPct, setDisplayPct] = useState<number>(prefersReducedMotion ? clampedValue : 0);
  const prevPctRef = useRef<number>(prefersReducedMotion ? clampedValue : 0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayPct(clampedValue);
      prevPctRef.current = clampedValue;
      return;
    }
    const from = prevPctRef.current;
    const controls = animate(from, clampedValue, {
      duration: 2.0,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplayPct(latest),
      onComplete: () => {
        setDisplayPct(clampedValue);
        prevPctRef.current = clampedValue;
      },
    });
    return () => controls.stop();
  }, [clampedValue, prefersReducedMotion]);

  const ringRadius = 70;
  const ringStrokeWidth = 22;
  const circumference = 2 * Math.PI * ringRadius;
  const filledLength = (clampedValue / 100) * circumference;

  const palette =
    accentTone === 'emerald'
      ? {
          gradStart: '#4ADE80',
          gradEnd: '#22C55E',
          depthRim: '#14532D',
          centerLabelColor: 'text-[#22C55E]',
          badgeClasses: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35',
        }
      : accentTone === 'amber'
        ? {
            gradStart: '#FFFFFF',
            gradEnd: '#94A3B8',
            depthRim: '#334155',
            centerLabelColor: 'text-[#CBD5E1]',
            badgeClasses: 'bg-white/10 text-[#F8FAFC] border-slate-300/35',
          }
        : {
            gradStart: '#F87171',
            gradEnd: '#EF4444',
            depthRim: '#7F1D1D',
            centerLabelColor: 'text-[#EF4444]',
            badgeClasses: 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35',
          };

  return (
    <div
      className={`${
        variant === 'inset' ? 'neu-inset p-4 sm:p-5' : 'neu-surface h-full p-5 sm:p-6'
      } flex flex-col justify-between gap-4`}
    >
      <div className="flex items-start justify-between gap-3">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="min-w-0"
        >
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC] flex items-center gap-1.5">
            <PieChart className="w-3.5 h-3.5 shrink-0 text-[#94A3B8]" />
            <span className="truncate">{title}</span>
          </p>
          <p className="text-xs text-[#94A3B8] mt-0.5 leading-snug">{subtitle}</p>
        </motion.div>

        <span
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold whitespace-nowrap shrink-0 ${palette.badgeClasses}`}
        >
          {statusLabel}
        </span>
      </div>

      {/* 3D Donut Ring Chart + Breakdown */}
      <div className="flex flex-col sm:flex-row items-center gap-5">
        <motion.button
          type="button"
          onClick={() => setInspectExpanded((prev) => !prev)}
          whileHover={{ scale: 1.025 }}
          whileTap={{ scale: 0.975 }}
          transition={{ type: 'spring', stiffness: 300, damping: 22 }}
          aria-label={`${title}: ${clampedValue.toFixed(1)} persen (${statusLabel})`}
          className={`relative shrink-0 rounded-full flex items-center justify-center cursor-pointer focus:outline-none ${
            compact ? 'w-40 h-40' : 'w-48 h-48 sm:w-52 sm:h-52'
          }`}
          style={{
            background: isDark
              ? 'linear-gradient(160deg, #16181E 0%, #090A0D 100%)'
              : 'linear-gradient(145deg, #FFFFFF 0%, #E8EDF4 100%)',
            border: isDark
              ? '1.5px solid rgba(226, 232, 240, 0.28)'
              : '1px solid rgba(255, 255, 255, 0.92)',
            boxShadow: isDark
              ? '0 14px 28px -6px rgba(0, 0, 0, 0.85), inset 0 1px 1px rgba(255, 255, 255, 0.28), inset 0 -2px 5px rgba(148, 163, 184, 0.16)'
              : '10px 10px 24px rgba(148, 163, 184, 0.35), -8px -8px 20px rgba(255, 255, 255, 0.95)',
          }}
        >
          <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible p-1.5">
            <defs>
              <linearGradient id={`donutGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={palette.gradStart} />
                <stop offset="100%" stopColor={palette.gradEnd} />
              </linearGradient>

              <linearGradient id={`donutTrack-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={isDark ? '#1E222D' : '#CBD5E1'} />
                <stop offset="100%" stopColor={isDark ? '#111318' : '#E2E8F0'} />
              </linearGradient>

              <filter id={`donutDropShadow-${uid}`} x="-20%" y="-20%" width="140%" height="145%">
                <feDropShadow
                  dx="0"
                  dy="6"
                  stdDeviation="4"
                  floodColor="#000000"
                  floodOpacity="0.65"
                />
              </filter>
            </defs>

            {/* Jalur Cincin 3D Bawah (Kedalaman Ekstrusi) */}
            <circle
              cx="100"
              cy="104"
              r={ringRadius}
              fill="none"
              stroke={isDark ? '#050507' : '#94A3B8'}
              strokeOpacity={isDark ? '0.85' : '0.35'}
              strokeWidth={ringStrokeWidth}
            />

            {/* Jalur Cincin Utama */}
            <circle
              cx="100"
              cy="100"
              r={ringRadius}
              fill="none"
              stroke={`url(#donutTrack-${uid})`}
              strokeWidth={ringStrokeWidth}
            />

            {/* Lapisan Ekstrusi 3D Gelap di Bawah Cincin Aktif */}
            {clampedValue > 0 && (
              <motion.circle
                cx="100"
                cy="103.5"
                r={ringRadius}
                fill="none"
                stroke={palette.depthRim}
                strokeWidth={ringStrokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${circumference} ${circumference}`}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: circumference - filledLength }}
                transition={{ duration: 2.0, ease: [0.16, 1, 0.3, 1] }}
                transform="rotate(-90 100 103.5)"
              />
            )}

            {/* Cincin Aktif Utama 3D Tebal */}
            {clampedValue > 0 && (
              <motion.circle
                cx="100"
                cy="100"
                r={ringRadius}
                fill="none"
                stroke={`url(#donutGrad-${uid})`}
                strokeWidth={ringStrokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${circumference} ${circumference}`}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: circumference - filledLength }}
                transition={{ duration: 2.0, ease: [0.16, 1, 0.3, 1] }}
                transform="rotate(-90 100 100)"
                filter={`url(#donutDropShadow-${uid})`}
              />
            )}

            {/* Lubang Tengah Dual-Theme */}
            <circle
              cx="100"
              cy="100"
              r={ringRadius - ringStrokeWidth / 2 - 4}
              fill={isDark ? '#090A0D' : '#EDF1F6'}
              stroke={isDark ? 'rgba(226, 232, 240, 0.22)' : 'rgba(148, 163, 184, 0.35)'}
              strokeWidth="1"
            />
          </svg>

          {/* Angka Persentase Besar + Label Kategori di Tengah Lubang Lingkaran */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
            <span
              className={`font-mono-num tabular-nums font-bold text-pct-metallic tracking-tight leading-none ${
                compact ? 'text-2xl sm:text-3xl' : 'text-3xl'
              }`}
            >
              {displayPct.toFixed(1)}%
            </span>
            <span
              className={`mt-1 text-[11px] font-extrabold uppercase tracking-wider leading-tight ${palette.centerLabelColor}`}
            >
              {statusLabel}
            </span>
          </div>
        </motion.button>

        {/* Breakdown & Detail List */}
        <div className="flex-1 w-full space-y-2.5">
          {breakdown.length > 0 && (
            <div className="space-y-2">
              {breakdown.map((item) => (
                <div
                  key={item.label}
                  className="neu-inset px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-[#94A3B8] font-medium truncate">
                    {item.label}
                  </span>
                  <span className="font-mono-num tabular-nums font-bold text-rupiah-metallic whitespace-nowrap">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setInspectExpanded((prev) => !prev)}
            className="text-[11px] font-bold text-[#CBD5E1] hover:text-white hover:underline cursor-pointer"
          >
            {inspectExpanded
              ? 'Sembunyikan ambang penilaian'
              : 'Klik cincin 3D untuk ambang penilaian'}
          </button>

          {inspectExpanded && (
            <div className="neu-inset px-3 py-2 text-[11px] text-[#94A3B8] leading-relaxed">
              Zona optimal berada pada rentang{' '}
              <span className="font-bold text-[#22C55E]">85% – 100%</span>, zona pantau{' '}
              <span className="font-bold text-[#F8FAFC]">70% – 84.9%</span>, dan prioritas evaluasi di bawah{' '}
              <span className="font-bold text-[#EF4444]">70%</span>.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
