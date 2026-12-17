import React from 'react';
import { motion } from 'framer-motion';
import { Lightbulb, LightbulbOff, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleButtonProps {
  compact?: boolean;
  showLabel?: boolean;
  className?: string;
}

export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({
  compact = false,
  showLabel = true,
  className = '',
}) => {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Mode Gelap' : 'Mode Terang';
  const title = isDark
    ? 'Lampu Mati (Crimson Noir) — Klik untuk Mode Terang'
    : 'Lampu Menyala (Neumorphism Terang) — Klik untuk Crimson Noir';

  return (
    <motion.button
      type="button"
      onClick={toggleTheme}
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      title={title}
      aria-label={title}
      aria-pressed={!isDark}
      className={`no-print relative flex items-center justify-center gap-1.5 rounded-xl border cursor-pointer transition-colors duration-300 select-none ${
        compact ? 'min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-[11px]' : 'min-h-[38px] px-3 py-2 text-xs'
      } ${
        isDark
          ? 'border-[#C50337]/50 text-rose-100 hover:border-[#F43F5E]/70'
          : 'border-amber-300/60 text-amber-50 hover:border-amber-200/80'
      } font-bold shrink-0 ${className}`}
      style={{
        background: isDark
          ? 'linear-gradient(145deg, rgba(28, 4, 14, 0.92), rgba(2, 6, 14, 0.95))'
          : 'linear-gradient(145deg, rgba(139, 0, 0, 0.85), rgba(74, 0, 0, 0.92))',
        boxShadow: isDark
          ? '0 6px 14px -4px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
          : '0 6px 14px -4px rgba(15, 23, 42, 0.42), inset 0 -2px 4px rgba(15, 23, 42, 0.3)',
      }}
    >
      <motion.span
        key={isDark ? 'lamp-off' : 'lamp-on'}
        initial={{ rotate: -25, scale: 0.75, opacity: 0 }}
        animate={{ rotate: 0, scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 20 }}
        className="flex items-center justify-center gap-1"
      >
        {isDark ? (
          <>
            <LightbulbOff className="w-4 h-4 text-rose-300 shrink-0" />
            <Moon className="w-3 h-3 text-slate-300 hidden sm:inline shrink-0" />
          </>
        ) : (
          <>
            <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 drop-shadow-[0_0_6px_rgba(252,211,77,0.75)]" />
            <Sun className="w-3 h-3 text-amber-200 hidden sm:inline shrink-0" />
          </>
        )}
      </motion.span>
      {showLabel && (
        <span className="hidden xl:inline whitespace-nowrap">{label}</span>
      )}
    </motion.button>
  );
};
