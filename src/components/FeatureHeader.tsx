import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Cloud, HardDrive, RefreshCw, type LucideIcon } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import { ROLE_LABELS, type UserProfile } from '../types';
import { COMPANY_FULL_NAME } from '../utils/format';
import { CompanyLogo } from './CompanyLogo';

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
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onSyncState = (ev: Event) => {
      const detail = (ev as CustomEvent<{ loading?: boolean }>).detail;
      if (typeof detail?.loading === 'boolean') {
        setSyncSpinning(detail.loading);
      }
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('ptsmsi-sync-state', onSyncState);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('ptsmsi-sync-state', onSyncState);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const triggerSync = () => {
    window.dispatchEvent(new CustomEvent('ptsmsi-sync-request'));
  };

  const cloudActive = isSupabaseConfigured && isOnline;

  return (
    <div className={`silver-frame-3d ${className}`}>
      <header className="fanta-banner-3d min-h-[92px] px-4 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 text-[#F8FAFC]">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <div
            className="bg-[radial-gradient(circle,rgba(226,232,240,0.16)_0%,#090A0D_82%)] p-2 rounded-2xl shrink-0 border border-slate-200/35 flex items-center justify-center"
            style={{
              boxShadow: '0 10px 22px -6px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
            }}
          >
            <CompanyLogo size="sm" className="!h-10 !w-10 sm:!h-12 sm:!w-12 drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
          </div>

          <motion.div
            key={title}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="min-w-0"
          >
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] leading-none mb-1 truncate">
              {COMPANY_FULL_NAME} (PT SMSI)
            </p>
            <h1 className="font-display text-lg sm:text-xl md:text-[22px] font-extrabold text-white tracking-tight truncate leading-snug">
              {title}
            </h1>
            <p className="text-xs text-[#94A3B8] font-medium truncate mt-0.5">
              {subtitle}
            </p>
          </motion.div>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between sm:justify-end gap-2 shrink-0 max-w-full">
          {user && (
            <div
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300/25 min-w-0 max-w-[220px] sm:max-w-[270px]"
              style={{
                background: 'linear-gradient(160deg, rgba(22, 24, 30, 0.95), rgba(9, 10, 13, 0.98))',
                boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 6px 14px -4px rgba(0, 0, 0, 0.75)',
              }}
            >
              <Icon className="w-4 h-4 text-[#F8FAFC] shrink-0" />
              <span className="text-[11px] sm:text-xs font-semibold text-[#F8FAFC] truncate">
                {ROLE_LABELS[user.role]} · {user.nama_lengkap}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className={`no-print min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap ${
                cloudActive
                  ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                  : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35'
              }`}
              style={{
                boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.45)',
              }}
              title={
                cloudActive
                  ? 'Tersinkronisasi langsung dengan database Supabase Cloud'
                  : 'Berjalan menggunakan penyimpanan lokal perangkat'
              }
            >
              {cloudActive ? (
                <>
                  <Cloud className="w-3.5 h-3.5 shrink-0 text-[#22C55E]" />
                  <span className="hidden sm:inline">Cloud Sync</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3.5 h-3.5 shrink-0 text-[#F59E0B]" />
                  <span className="hidden sm:inline">Mode Lokal</span>
                </>
              )}
            </span>

            <button
              type="button"
              onClick={triggerSync}
              disabled={syncSpinning}
              title="Sinkronkan Data Cloud"
              aria-label="Sinkronkan Data Cloud"
              className="no-print btn-silver-neu-3d min-h-[38px] min-w-[38px] px-3 py-1.5 !rounded-xl flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-extrabold cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#050507] shrink-0 ${syncSpinning ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline whitespace-nowrap">Sinkron</span>
            </button>
          </div>
        </div>
      </header>
    </div>
  );
};
