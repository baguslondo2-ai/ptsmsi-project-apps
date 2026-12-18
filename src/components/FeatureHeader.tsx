import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { RefreshCw, type LucideIcon } from 'lucide-react';
import { ROLE_LABELS, type UserProfile } from '../types';
import { COMPANY_FULL_NAME } from '../utils/format';
import { CompanyLogo } from './CompanyLogo';
import { ThemeToggleButton } from './ThemeToggleButton';

interface FeatureHeaderProps {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  user?: UserProfile | null;
  className?: string;
}

export const FeatureHeader: React.FC<FeatureHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  user,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [syncSpinning, setSyncSpinning] = useState(false);

  useEffect(() => {
    const onSyncState = (ev: Event) => {
      const detail = (ev as CustomEvent<{ loading?: boolean }>).detail;
      if (typeof detail?.loading === 'boolean') {
        setSyncSpinning(detail.loading);
      }
    };
    window.addEventListener('ptsmsi-sync-state', onSyncState);
    return () => window.removeEventListener('ptsmsi-sync-state', onSyncState);
  }, []);

  const triggerSync = () => {
    window.dispatchEvent(new CustomEvent('ptsmsi-sync-request'));
  };

  return (
    <header
      className={`maroon-banner-3d min-h-[96px] px-5 py-4 sm:px-6 sm:py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-white ${className}`}
    >
      <div className="flex items-center gap-4 min-w-0">
        <div
          className="bg-[#F8FAFC] p-2 rounded-2xl shrink-0 border border-[#CBD5E1] flex items-center justify-center"
          style={{
            boxShadow: '0 8px 18px -4px rgba(15, 23, 42, 0.35)',
          }}
        >
          <CompanyLogo size="sm" className="!h-11 !w-11 sm:!h-12 sm:!w-12" />
        </div>

        <motion.div
          key={title}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="min-w-0"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200 leading-none mb-1 truncate">
            {COMPANY_FULL_NAME} (PT SMSI)
          </p>
          <h1 className="font-display text-lg sm:text-xl md:text-[22px] font-extrabold text-white tracking-tight truncate leading-snug">
            {title}
          </h1>
          <p className="text-xs text-red-100/90 font-medium truncate mt-0.5">
            {subtitle}
          </p>
        </motion.div>
      </div>

      <div className="flex flex-wrap items-center gap-2 self-start md:self-center shrink-0 max-w-full">
        {user && (
          <div
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-black/25 max-w-full"
            style={{
              background: 'rgba(15, 23, 42, 0.28)',
              boxShadow: 'inset 0 2px 4px rgba(15, 23, 42, 0.32)',
            }}
          >
            <Icon className="w-4 h-4 text-amber-200 shrink-0" />
            <span className="text-xs font-semibold text-white truncate">
              {ROLE_LABELS[user.role]} · {user.nama_lengkap}
            </span>
          </div>
        )}

        <ThemeToggleButton />

        <button
          type="button"
          onClick={triggerSync}
          disabled={syncSpinning}
          title="Sinkronkan Data Cloud"
          aria-label="Sinkronkan Data Cloud"
          className="no-print min-h-[38px] min-w-[38px] px-2.5 py-2 rounded-xl border border-black/25 flex items-center justify-center gap-1.5 text-xs font-bold text-white cursor-pointer transition-colors hover:bg-black/30 disabled:opacity-60"
          style={{
            background: 'rgba(15, 23, 42, 0.28)',
            boxShadow: 'inset 0 2px 4px rgba(15, 23, 42, 0.32)',
          }}
        >
          <RefreshCw className={`w-4 h-4 text-amber-200 shrink-0 ${syncSpinning ? 'animate-spin' : ''}`} />
          <span className="hidden xl:inline whitespace-nowrap">Sinkron</span>
        </button>
      </div>
    </header>
  );
};
