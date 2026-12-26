import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  RefreshCw,
  Settings,
  Shield,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import {
  DAILY_FIELD_ROLE_LABELS,
  ROLE_LABELS,
  isFieldWorkerRole,
  type DailyFieldRole,
  type ModuleId,
  type UserProfile,
} from '../types';
import { CompanyLogo } from './CompanyLogo';

export interface NavItem {
  id: ModuleId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface AppNavbarProps {
  user: UserProfile;
  allowedNavItems: NavItem[];
  activeModule: ModuleId;
  pendingUserCount: number;
  loadingData: boolean;
  onSelectModule: (id: ModuleId) => void;
  onSyncData: () => void;
  onLogout: () => void;
  dailyRole?: DailyFieldRole;
}

interface MobileBarSlot {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  moduleId?: ModuleId;
  isMenuToggle?: boolean;
  isSync?: boolean;
}

export const AppNavbar: React.FC<AppNavbarProps> = ({
  user,
  allowedNavItems,
  activeModule,
  pendingUserCount,
  loadingData,
  onSelectModule,
  onSyncData,
  onLogout,
  dailyRole,
}) => {
  const { isDark } = useTheme();
  const [capsuleOpen, setCapsuleOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [mobileBarVisible, setMobileBarVisible] = useState(true);

  const capsuleRef = useRef<HTMLElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const capsuleOpenRef = useRef(capsuleOpen);
  const settingsModalOpenRef = useRef(settingsModalOpen);
  capsuleOpenRef.current = capsuleOpen;
  settingsModalOpenRef.current = settingsModalOpen;

  const closeCapsule = useCallback(() => {
    setCapsuleOpen(false);
  }, []);

  const scheduleAutoHide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setMobileBarVisible(true);

    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (
        !capsuleOpenRef.current &&
        !settingsModalOpenRef.current &&
        window.scrollY >= 40
      ) {
        setMobileBarVisible(false);
      }
    }, 2200);
  }, []);

  // Tutup kapsul otomatis saat klik/tap area luar (Mobile & Desktop)
  useEffect(() => {
    if (!capsuleOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (capsuleRef.current && target && !capsuleRef.current.contains(target)) {
        setCapsuleOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [capsuleOpen]);

  // Tutup dengan tombol Escape
  useEffect(() => {
    if (!capsuleOpen && !settingsModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCapsuleOpen(false);
        setSettingsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [capsuleOpen, settingsModalOpen]);

  useEffect(() => {
    const onScroll = () => {
      if (window.scrollY < 40) {
        if (hideTimerRef.current !== null) {
          window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        setMobileBarVisible(true);
        return;
      }
      scheduleAutoHide();
    };

    const onBottomEdgeTouch = (clientY: number) => {
      if (clientY >= window.innerHeight - 96) {
        scheduleAutoHide();
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (touch) onBottomEdgeTouch(touch.clientY);
    };

    const handlePointerDown = (e: PointerEvent) => {
      onBottomEdgeTouch(e.clientY);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('pointerdown', handlePointerDown);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    };
  }, [scheduleAutoHide]);

  useEffect(() => {
    if (capsuleOpen || settingsModalOpen) {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      setMobileBarVisible(true);
    } else if (typeof window !== 'undefined' && window.scrollY >= 40) {
      scheduleAutoHide();
    }
  }, [capsuleOpen, settingsModalOpen, scheduleAutoHide]);

  const homeModule = useMemo(() => {
    return (
      allowedNavItems.find((item) => item.id === 'dashboard' || item.id === 'dashboard_karyawan') ||
      allowedNavItems[0]
    );
  }, [allowedNavItems]);

  // 5-Tab Mobile Floating Bottom Bar (ringan, tanpa radial menu padat yang tumpang tindih)
  const mobileSlots = useMemo<MobileBarSlot[]>(() => {
    const byId = (id: ModuleId) => allowedNavItems.find((item) => item.id === id);
    const reserved = new Set<ModuleId>();

    const slot1Primary = homeModule;
    if (slot1Primary) reserved.add(slot1Primary.id);

    const arusKasPrimary = byId('arus_kas');
    if (arusKasPrimary && !reserved.has(arusKasPrimary.id)) reserved.add(arusKasPrimary.id);

    const materialPrimary = byId('material');
    if (materialPrimary && !reserved.has(materialPrimary.id)) reserved.add(materialPrimary.id);

    const armadaPrimary = byId('armada') || byId('driver_armada');
    if (armadaPrimary && !reserved.has(armadaPrimary.id)) reserved.add(armadaPrimary.id);

    const usedIds = new Set<ModuleId>(reserved);
    const pickFallback = () => {
      const next = allowedNavItems.find((item) => !usedIds.has(item.id));
      if (next) usedIds.add(next.id);
      return next;
    };

    const slot1Item = slot1Primary || pickFallback();
    const slot2Item =
      arusKasPrimary && arusKasPrimary.id !== slot1Item?.id ? arusKasPrimary : pickFallback();
    const slot4Item =
      materialPrimary && materialPrimary.id !== slot1Item?.id ? materialPrimary : pickFallback();
    const slot5Item =
      armadaPrimary && armadaPrimary.id !== slot1Item?.id ? armadaPrimary : pickFallback();

    return [
      slot1Item
        ? {
            key: `slot-1-${slot1Item.id}`,
            label: slot1Item.id === 'dashboard' ? 'Dashboard' : slot1Item.shortLabel,
            icon: slot1Item.id === 'dashboard' ? LayoutDashboard : slot1Item.icon,
            moduleId: slot1Item.id,
          }
        : { key: 'slot-1-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
      slot2Item
        ? {
            key: `slot-2-${slot2Item.id}`,
            label: slot2Item.id === 'arus_kas' ? 'Arus Kas' : slot2Item.shortLabel,
            icon: slot2Item.id === 'arus_kas' ? Wallet : slot2Item.icon,
            moduleId: slot2Item.id,
          }
        : { key: 'slot-2-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
      {
        key: 'slot-3-menu',
        label: 'Menu',
        icon: Menu,
        isMenuToggle: true,
      },
      slot4Item
        ? {
            key: `slot-4-${slot4Item.id}`,
            label: slot4Item.id === 'material' ? 'Material' : slot4Item.shortLabel,
            icon: slot4Item.id === 'material' ? Package : slot4Item.icon,
            moduleId: slot4Item.id,
          }
        : { key: 'slot-4-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
      slot5Item
        ? {
            key: `slot-5-${slot5Item.id}`,
            label: slot5Item.id === 'armada' ? 'Armada' : slot5Item.shortLabel,
            icon: slot5Item.id === 'armada' || slot5Item.id === 'driver_armada' ? Truck : slot5Item.icon,
            moduleId: slot5Item.id,
          }
        : { key: 'slot-5-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
    ];
  }, [allowedNavItems, homeModule]);

  const activeSlotIndex = useMemo(() => {
    if (capsuleOpen) return 2;
    const exactIdx = mobileSlots.findIndex((s) => s.moduleId && s.moduleId === activeModule);
    return exactIdx !== -1 ? exactIdx : 2;
  }, [mobileSlots, activeModule, capsuleOpen]);

  const handleNavClick = (id: ModuleId) => {
    onSelectModule(id);
    setCapsuleOpen(false);
    setSettingsModalOpen(false);
  };

  const handleLogoClick = () => {
    // Pada HP/layar sentuh (atau klik langsung), toggle buka/tutup kapsul menu
    setCapsuleOpen((prev) => !prev);
  };

  return (
    <>
      {/* Scrim tipis (tanpa backdrop-blur!) khusus mobile saat kapsul terbuka agar tap luar terasa jelas */}
      {capsuleOpen && (
        <div
          aria-hidden="true"
          onClick={closeCapsule}
          className="md:hidden fixed inset-0 z-40 bg-black/55 no-print"
        />
      )}

      {/* 1. FLOATING PILL NAVBAR RINGKAS (KAPSUL LOGO left-4 top-6 — HOVER DI DESKTOP, TAP DI MOBILE) */}
      <aside
        ref={capsuleRef}
        aria-label="Navigasi Utama PT SMSI"
        className="fixed left-4 top-6 z-50 no-print"
      >
        <div
          className={`smsi-pill-capsule pill-nav-3d flex flex-col overflow-hidden ${
            capsuleOpen ? 'is-open' : ''
          }`}
        >
          {/* Kepala Kapsul: Logo Bulat PT SMSI + Indikator Titik Menu Kecil */}
          <div className="shrink-0 flex items-center justify-between gap-2 p-1.5">
            <button
              type="button"
              data-smsi-nav-logo="capsule"
              onClick={handleLogoClick}
              aria-expanded={capsuleOpen}
              aria-label={capsuleOpen ? 'Tutup menu navigasi PT SMSI' : 'Buka menu navigasi PT SMSI'}
              className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer text-left"
            >
              <div className="relative flex flex-col items-center shrink-0">
                <div
                  className={`w-10 h-10 rounded-full border shadow-md flex items-center justify-center shrink-0 ${
                    isDark ? 'border-slate-200/45' : 'border-slate-300/80'
                  }`}
                  style={{
                    background: isDark
                      ? 'radial-gradient(circle at 50% 45%, #1E222D 0%, #090A0D 78%)'
                      : 'linear-gradient(145deg, #FFFFFF 0%, #E2E8F0 100%)',
                  }}
                >
                  <CompanyLogo size="sm" className="!h-7 !w-7" />
                </div>

                {/* Indikator titik menu kecil di bawah logo saat kapsul diam (collapsed) */}
                <span
                  aria-hidden="true"
                  className="smsi-pill-dots flex items-center justify-center gap-0.5 mt-1"
                >
                  <span className={`w-1 h-1 rounded-full ${isDark ? 'bg-slate-300/80' : 'bg-slate-600/80'}`} />
                  <span className={`w-1 h-1 rounded-full ${isDark ? 'bg-slate-200' : 'bg-slate-800'}`} />
                  <span className={`w-1 h-1 rounded-full ${isDark ? 'bg-slate-300/80' : 'bg-slate-600/80'}`} />
                </span>

                {/* Titik notifikasi user pending saat kapsul diam */}
                {pendingUserCount > 0 && (
                  <span
                    className={`smsi-pill-dots absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold font-mono-num flex items-center justify-center border ${
                      isDark ? 'border-[#08080A]' : 'border-white'
                    }`}
                  >
                    {pendingUserCount > 9 ? '9+' : pendingUserCount}
                  </span>
                )}
              </div>

              <div className="smsi-pill-label min-w-0 flex-1 pr-1">
                <p className={`font-display font-extrabold text-sm leading-tight truncate ${isDark ? 'text-white' : 'text-[#050507]'}`}>
                  PT SMSI
                </p>
                <p className={`text-[10px] font-medium leading-tight truncate ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  {isFieldWorkerRole(user.role) && dailyRole
                    ? `Tugas: ${DAILY_FIELD_ROLE_LABELS[dailyRole]}`
                    : ROLE_LABELS[user.role]}
                </p>
              </div>
            </button>

            {capsuleOpen && (
              <button
                type="button"
                onClick={closeCapsule}
                aria-label="Tutup panel menu"
                className={`md:hidden shrink-0 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                  isDark
                    ? 'text-slate-300 hover:text-white bg-white/10'
                    : 'text-slate-700 hover:text-slate-950 bg-slate-900/10'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Isi Menu yang Muncul saat Hover (Desktop) atau Tap (Mobile) — Anti-Kepotong max-height 82vh + scrollbar-none */}
          <div className="smsi-pill-body flex flex-col px-2 pb-2.5">
            <div
              className="w-full h-px bg-gradient-to-r from-transparent via-slate-400/40 to-transparent mb-2 shrink-0"
              aria-hidden="true"
            />

            <nav
              aria-label="Menu Modul RBAC"
              className="overflow-y-auto scrollbar-none overscroll-contain flex flex-col gap-1 pr-0.5 max-h-[calc(82vh-188px)]"
            >
              {allowedNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                const showBadge = item.id === 'kelola_pengguna' && pendingUserCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative w-full min-h-[38px] px-3 py-1.5 rounded-full flex items-center gap-2.5 cursor-pointer shrink-0 ${
                      isActive
                        ? 'pill-item-active font-extrabold'
                        : isDark
                          ? 'text-slate-300 hover:text-white hover:bg-white/10'
                          : 'text-slate-700 hover:text-[#050507] hover:bg-slate-900/5'
                    }`}
                  >
                    <Icon className="w-[17px] h-[17px] shrink-0" />
                    <span className="text-xs font-bold flex-1 text-left truncate">
                      {item.label}
                    </span>
                    {showBadge && (
                      <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-extrabold font-mono-num shrink-0">
                        {pendingUserCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div
              className="w-full h-px bg-gradient-to-r from-transparent via-slate-400/40 to-transparent my-2 shrink-0"
              aria-hidden="true"
            />

            {/* Bagian Bawah Kapsul: Settings & Keluar */}
            <div className="flex flex-col gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCapsuleOpen(false);
                  setSettingsModalOpen(true);
                }}
                aria-label="Settings dan Profil Akun"
                className={`w-full min-h-[38px] px-3 py-1.5 rounded-full flex items-center gap-2.5 cursor-pointer ${
                  isDark
                    ? 'text-slate-300 hover:text-white hover:bg-white/10'
                    : 'text-slate-700 hover:text-[#050507] hover:bg-slate-900/5'
                }`}
              >
                <Settings className="w-[17px] h-[17px] shrink-0" />
                <span className="text-xs font-bold truncate">Settings &amp; Profil</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCapsuleOpen(false);
                  onLogout();
                }}
                aria-label="Keluar"
                className={`w-full min-h-[38px] px-3 py-1.5 rounded-full flex items-center gap-2.5 cursor-pointer ${
                  isDark
                    ? 'text-red-300 hover:text-white hover:bg-red-600/30'
                    : 'text-red-600 hover:text-red-700 hover:bg-red-50'
                }`}
              >
                <LogOut className="w-[17px] h-[17px] shrink-0" />
                <span className="text-xs font-bold truncate">Keluar</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Zona Sentuh Tepi Bawah untuk Memunculkan Kembali Capsule Bar Mobile saat Auto-Hide */}
      {!mobileBarVisible && !capsuleOpen && (
        <button
          type="button"
          aria-label="Tampilkan Navigasi Bawah"
          onClick={scheduleAutoHide}
          className="md:hidden fixed bottom-0 inset-x-0 h-12 z-30 bg-transparent no-print"
        />
      )}

      {/* 2. MOBILE: KAPSUL BAWAH 5-TAB RINGAN (TOMBOL TENGAH MEMBUKA KAPSUL MENU LENGKAP) */}
      <div className="flex md:hidden fixed bottom-4 inset-x-0 justify-center z-40 pointer-events-none no-print">
        <nav
          aria-label="Navigasi Bawah Mobile"
          className={`w-[92%] max-w-md rounded-full p-[1.5px] select-none transition-[transform,opacity] duration-150 ${
            mobileBarVisible || capsuleOpen
              ? 'translate-y-0 opacity-100 pointer-events-auto'
              : 'translate-y-28 opacity-0 pointer-events-none'
          }`}
          style={{
            background: isDark
              ? 'linear-gradient(135deg, #F1F5F9 0%, #94A3B8 35%, #334155 50%, #CBD5E1 80%, #FFFFFF 100%)'
              : 'linear-gradient(135deg, rgba(255,255,255,0.98) 0%, rgba(203,213,225,0.55) 50%, rgba(255,255,255,0.95) 100%)',
            boxShadow: isDark
              ? '0 20px 40px -10px rgba(0, 0, 0, 0.88), 0 0 18px rgba(226, 232, 240, 0.16)'
              : '10px 12px 28px rgba(148, 163, 184, 0.42), -6px -6px 18px rgba(255, 255, 255, 0.92)',
          }}
        >
          <div
            className="relative w-full h-14 rounded-full grid grid-cols-5 items-center px-1.5"
            style={{
              background: isDark
                ? 'linear-gradient(180deg, #181B24 0%, #08080A 100%)'
                : 'linear-gradient(180deg, #FFFFFF 0%, #E8EDF4 100%)',
              boxShadow: isDark
                ? 'inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 -3px 6px rgba(0, 0, 0, 0.65)'
                : 'inset 0 1px 0 rgba(255, 255, 255, 1), inset 0 -2px 5px rgba(148, 163, 184, 0.22)',
            }}
          >
            {mobileSlots.map((slot, idx) => {
              const Icon = slot.icon;
              const isActive = idx === activeSlotIndex && !capsuleOpen;
              const showMenuBadge =
                slot.isMenuToggle && pendingUserCount > 0 && !capsuleOpen;

              const handleSlotClick = () => {
                scheduleAutoHide();
                if (slot.isMenuToggle) {
                  setCapsuleOpen((prev) => !prev);
                  return;
                }
                setCapsuleOpen(false);
                if (slot.isSync) {
                  onSyncData();
                  return;
                }
                if (slot.moduleId) {
                  onSelectModule(slot.moduleId);
                }
              };

              if (slot.isMenuToggle) {
                return (
                  <div
                    key={slot.key}
                    className="relative z-10 flex flex-col items-center justify-center"
                  >
                    <button
                      type="button"
                      onClick={handleSlotClick}
                      aria-label={capsuleOpen ? 'Tutup semua menu' : 'Buka semua menu divisi'}
                      aria-expanded={capsuleOpen}
                      className="-mt-6 w-14 h-14 rounded-full flex items-center justify-center text-white cursor-pointer active:scale-95"
                      style={{
                        background: 'linear-gradient(145deg, #1E222D 0%, #08080A 100%)',
                        border: '2px solid #CBD5E1',
                        boxShadow:
                          '0 12px 24px -4px rgba(0, 0, 0, 0.8), 0 0 12px rgba(226, 232, 240, 0.25)',
                      }}
                    >
                      {capsuleOpen ? (
                        <X className="w-6 h-6 shrink-0" />
                      ) : (
                        <Menu className="w-6 h-6 shrink-0" />
                      )}
                      {showMenuBadge && (
                        <span className="absolute -top-0.5 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold font-mono-num flex items-center justify-center border border-[#08080A]">
                          {pendingUserCount}
                        </span>
                      )}
                    </button>
                    <span className={`text-[9px] font-extrabold leading-none mt-0.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      {slot.label}
                    </span>
                  </div>
                );
              }

              return (
                <button
                  key={slot.key}
                  type="button"
                  onClick={handleSlotClick}
                  aria-label={slot.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative z-10 h-11 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                    isActive
                      ? isDark
                        ? 'text-[#050507] font-extrabold'
                        : 'text-white font-extrabold'
                      : isDark
                        ? 'text-slate-300 hover:text-white font-semibold'
                        : 'text-slate-600 hover:text-[#050507] font-semibold'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0.5 rounded-full"
                      style={{
                        background: isDark
                          ? 'linear-gradient(145deg, #FFFFFF 0%, #CBD5E1 100%)'
                          : 'linear-gradient(145deg, #1E2028 0%, #050507 100%)',
                        border: isDark
                          ? '1px solid rgba(255, 255, 255, 0.92)'
                          : '1px solid rgba(30, 32, 40, 0.92)',
                        boxShadow: isDark
                          ? '0 8px 18px -4px rgba(0, 0, 0, 0.75), 0 0 12px rgba(255, 255, 255, 0.25), inset 0 -2px 4px rgba(148, 163, 184, 0.25)'
                          : '0 8px 18px -4px rgba(15, 23, 42, 0.55), inset 0 1px 1px rgba(255, 255, 255, 0.22)',
                      }}
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-[18px] h-[18px] shrink-0 ${
                      slot.isSync && loadingData ? 'animate-spin' : ''
                    }`}
                  />
                  <span className="relative z-10 text-[9.5px] leading-none truncate max-w-[60px]">
                    {slot.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* MODAL PENGATURAN & PROFIL AKUN */}
      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 no-print"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div className="w-full max-w-md silver-frame-3d" onClick={(e) => e.stopPropagation()}>
            <div className="neu-surface p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#181B24] to-[#08080A] border border-slate-400/50 text-white flex items-center justify-center shadow-md shrink-0">
                    <Settings className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#F8FAFC]">Pengaturan &amp; Profil Akun</h3>
                    <p className="text-xs text-[#94A3B8]">Informasi sesi aktif &amp; akses cepat</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(false)}
                  aria-label="Tutup Pengaturan"
                  className="btn-neu w-9 h-9 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="neu-inset p-4 space-y-1.5 text-xs">
                <p className="text-sm font-extrabold text-[#F8FAFC]">{user.nama_lengkap}</p>
                <p className="font-bold text-[#F8FAFC]">
                  {isFieldWorkerRole(user.role) && dailyRole
                    ? `Peran Hari Ini: ${DAILY_FIELD_ROLE_LABELS[dailyRole]}`
                    : `${ROLE_LABELS[user.role]} · ${user.jabatan}`}
                </p>
                <p className="text-[#94A3B8]">{user.email}</p>
                <p className="text-[11px] font-semibold text-[#22C55E]">
                  Status Akun: {user.status_akun}
                </p>
              </div>

              {(user.role === 'admin_kantor' || user.role === 'direktur_utama') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleNavClick('kelola_pengguna')}
                    className="btn-neu min-h-[44px] px-3.5 py-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Shield className="w-4 h-4 text-[#F8FAFC] shrink-0" />
                    <span>Kelola Pengguna &amp; RBAC</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('pengaturan_absensi')}
                    className="btn-neu min-h-[44px] px-3.5 py-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-[#F8FAFC] shrink-0" />
                    <span>Geofencing &amp; Jam</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onSyncData();
                    setSettingsModalOpen(false);
                  }}
                  disabled={loadingData}
                  className="btn-neu min-h-[44px] px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 text-[#F8FAFC] ${loadingData ? 'animate-spin' : ''}`} />
                  <span>Sinkronkan Data</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalOpen(false);
                    onLogout();
                  }}
                  className="btn-silver-neu-3d min-h-[44px] px-4 py-2 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0 text-[#DC2626]" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
