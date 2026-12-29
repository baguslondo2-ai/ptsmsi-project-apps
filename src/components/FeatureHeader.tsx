import React, { useEffect, useState } from 'react';
import { Lightbulb, type LucideIcon } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { useTheme } from '../context/ThemeContext';
import type { RealtimeSyncStatus } from '../hooks/useSupabaseRealtimeSync';
import { isSupabaseConfigured } from '../lib/supabase';
import { ROLE_LABELS, type UserProfile } from '../types';
import { COMPANY_FULL_NAME } from '../utils/format';
import { CompanyLogo } from './CompanyLogo';
import { NotificationCenter } from './NotificationCenter';
import { PWAInstallButton } from './PWAInstallButton';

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
  const { isDark, toggleTheme } = useTheme();
  const { role: notifRole, notifications } = useNotifications();
  const [syncActive, setSyncActive] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeSyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'fallback'
  );

  useEffect(() => {
    const onSyncState = (ev: Event) => {
      const detail = (ev as CustomEvent<{ loading?: boolean }>).detail;
      if (typeof detail?.loading === 'boolean') {
        setSyncActive(detail.loading);
      }
    };
    const onRealtimeStatus = (ev: Event) => {
      const detail = (ev as CustomEvent<{ status?: RealtimeSyncStatus }>).detail;
      if (detail?.status) {
        setRealtimeStatus(detail.status);
      }
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => {
      setIsOnline(false);
      setRealtimeStatus('offline');
    };

    window.addEventListener('ptsmsi-sync-state', onSyncState);
    window.addEventListener('ptsmsi-realtime-status', onRealtimeStatus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('ptsmsi-sync-state', onSyncState);
      window.removeEventListener('ptsmsi-realtime-status', onRealtimeStatus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const isLiveConnected = isSupabaseConfigured && isOnline && realtimeStatus === 'live';

  const statusTitle = !isOnline
    ? 'Live Sync: Koneksi offline, menunggu jaringan aktif kembali'
    : isLiveConnected
      ? 'Live Sync aktif (WebSocket Real-Time terhubung ke Supabase)'
      : 'Live Sync mode cadangan (Polling otomatis aktif setiap 12 detik)';

  return (
    <div className={`silver-frame-3d ${className}`}>
      <header className="fanta-banner-3d min-h-[92px] px-4 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 text-[#F8FAFC]">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 relative z-[3]">
          <div
            className="header-logo-pod p-2 rounded-2xl shrink-0 border border-slate-200/35 flex items-center justify-center"
            style={{
              boxShadow: isDark
                ? '0 10px 22px -6px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                : '5px 5px 14px rgba(148, 163, 184, 0.35), -4px -4px 10px rgba(255, 255, 255, 0.9)',
            }}
          >
            <CompanyLogo
              size="sm"
              className="!h-10 !w-10 sm:!h-12 sm:!w-12 drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]"
            />
          </div>

          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] leading-none mb-1 truncate">
              {COMPANY_FULL_NAME} (PT SMSI)
            </p>
            <h1 className="font-display text-lg sm:text-xl md:text-[22px] font-extrabold text-white tracking-tight truncate leading-snug">
              {title}
            </h1>
            <p className="text-xs text-[#94A3B8] font-medium truncate mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between sm:justify-end gap-2 shrink-0 max-w-full relative z-[3]">
          {user && (
            <div
              className="header-role-pill flex items-center gap-2 px-3 py-2 rounded-xl border min-w-0 max-w-[220px] sm:max-w-[270px]"
              style={{
                boxShadow: isDark
                  ? 'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 6px 14px -4px rgba(0, 0, 0, 0.75)'
                  : '4px 4px 10px rgba(148, 163, 184, 0.25), -3px -3px 8px rgba(255, 255, 255, 0.85)',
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
              role="status"
              aria-live="polite"
              aria-label={statusTitle}
              title={statusTitle}
              className={`no-print min-h-[38px] inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap select-none ${
                isLiveConnected
                  ? isDark
                    ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : isDark
                    ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
              style={{
                boxShadow: isDark
                  ? 'inset 0 2px 4px rgba(0, 0, 0, 0.45)'
                  : 'inset 2px 2px 5px rgba(148, 163, 184, 0.2)',
              }}
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                {(isLiveConnected || syncActive) && (
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      isLiveConnected ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'
                    }`}
                  />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    isLiveConnected ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'
                  }`}
                />
              </span>
              <span>Live Sync</span>
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Aktifkan Mode Terang (Putih Neumorphism)' : 'Aktifkan Mode Gelap (Obsidian Silver)'}
              aria-label={isDark ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
              aria-pressed={!isDark}
              className="no-print btn-neu min-h-[38px] min-w-[38px] px-2.5 py-1.5 !rounded-xl flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-bold cursor-pointer shrink-0"
            >
              <Lightbulb
                className={`w-4 h-4 shrink-0 ${
                  isDark ? 'text-amber-300' : 'text-amber-600'
                }`}
              />
              <span className="hidden sm:inline whitespace-nowrap">
                {isDark ? 'Terang' : 'Gelap'}
              </span>
            </button>

            <PWAInstallButton />

            <NotificationCenter
              role={user?.role || notifRole}
              notifications={notifications}
            />
          </div>
        </div>
      </header>
    </div>
  );
};
