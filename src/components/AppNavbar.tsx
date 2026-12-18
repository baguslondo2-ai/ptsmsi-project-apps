import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  Settings,
  Shield,
  Truck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { ROLE_LABELS, type ModuleId, type UserProfile } from '../types';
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
}

interface MobileBarSlot {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  moduleId?: ModuleId;
  isSettings?: boolean;
  isSync?: boolean;
}

interface RadialActionItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  badge?: number;
  isLogout?: boolean;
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
}) => {
  const { isDark } = useTheme();
  const [radialOpen, setRadialOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [mobileBarVisible, setMobileBarVisible] = useState(true);
  const [isSettingsPulsing, setIsSettingsPulsing] = useState(false);

  const hideTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const pulseResetTimerRef = useRef<number | null>(null);
  const radialOpenRef = useRef(radialOpen);
  const settingsModalOpenRef = useRef(settingsModalOpen);
  radialOpenRef.current = radialOpen;
  settingsModalOpenRef.current = settingsModalOpen;

  const scheduleAutoHide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setMobileBarVisible(true);

    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (
        !radialOpenRef.current &&
        !settingsModalOpenRef.current &&
        window.scrollY >= 40
      ) {
        setMobileBarVisible(false);
      }
    }, 2200);
  }, []);

  const closeRadialWithPulse = useCallback(() => {
    setRadialOpen((prev) => {
      if (!prev) return false;
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      if (pulseResetTimerRef.current !== null) window.clearTimeout(pulseResetTimerRef.current);
      pulseTimerRef.current = window.setTimeout(() => {
        setIsSettingsPulsing(true);
        pulseResetTimerRef.current = window.setTimeout(() => {
          setIsSettingsPulsing(false);
        }, 420);
      }, 240);
      return false;
    });
  }, []);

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
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      if (pulseResetTimerRef.current !== null) window.clearTimeout(pulseResetTimerRef.current);
    };
  }, [scheduleAutoHide]);

  useEffect(() => {
    if (radialOpen || settingsModalOpen) {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      setMobileBarVisible(true);
    } else if (typeof window !== 'undefined' && window.scrollY >= 40) {
      scheduleAutoHide();
    }
  }, [radialOpen, settingsModalOpen, scheduleAutoHide]);

  useEffect(() => {
    if (!radialOpen && !settingsModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeRadialWithPulse();
        setSettingsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [radialOpen, settingsModalOpen, closeRadialWithPulse]);

  const homeModule = useMemo(() => {
    return (
      allowedNavItems.find((item) => item.id === 'dashboard' || item.id === 'dashboard_karyawan') ||
      allowedNavItems[0]
    );
  }, [allowedNavItems]);

  // 5-Tab Mobile Floating Capsule (Kiri -> Kanan):
  // 1. Dashboard Utama | 2. Arus Kas | 3. Settings (Tengah) | 4. Material | 5. Armada
  // Tetap mematuhi hak akses RBAC peran yang login.
  const mobileSlots = useMemo<MobileBarSlot[]>(() => {
    const byId = (id: ModuleId) => allowedNavItems.find((item) => item.id === id);
    const reservedPreferred = new Set<ModuleId>();

    // Slot 1 (Paling Kiri): Dashboard Utama
    const slot1Primary = homeModule;
    if (slot1Primary) reservedPreferred.add(slot1Primary.id);

    // Slot 2 (Kiri Kedua): Arus Kas
    const arusKasPrimary = byId('arus_kas');
    if (arusKasPrimary && !reservedPreferred.has(arusKasPrimary.id)) {
      reservedPreferred.add(arusKasPrimary.id);
    }

    // Slot 4 (Kanan Kedua): Material
    const materialPrimary = byId('material');
    if (materialPrimary && !reservedPreferred.has(materialPrimary.id)) {
      reservedPreferred.add(materialPrimary.id);
    }

    // Slot 5 (Paling Kanan): Armada
    const armadaPrimary = byId('armada');
    if (armadaPrimary && !reservedPreferred.has(armadaPrimary.id)) {
      reservedPreferred.add(armadaPrimary.id);
    }

    const usedIds = new Set<ModuleId>(reservedPreferred);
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
            icon: LayoutDashboard,
            moduleId: slot1Item.id,
          }
        : {
            key: 'slot-1-sync',
            label: 'Sinkron',
            icon: RefreshCw,
            isSync: true,
          },
      slot2Item
        ? {
            key: `slot-2-${slot2Item.id}`,
            label: slot2Item.id === 'arus_kas' ? 'Arus Kas' : slot2Item.shortLabel,
            icon: slot2Item.id === 'arus_kas' ? Wallet : slot2Item.icon,
            moduleId: slot2Item.id,
          }
        : {
            key: 'slot-2-sync',
            label: 'Sinkron',
            icon: RefreshCw,
            isSync: true,
          },
      {
        key: 'slot-3-settings',
        label: 'Settings',
        icon: Settings,
        isSettings: true,
      },
      slot4Item
        ? {
            key: `slot-4-${slot4Item.id}`,
            label: slot4Item.id === 'material' ? 'Material' : slot4Item.shortLabel,
            icon: slot4Item.id === 'material' ? Package : slot4Item.icon,
            moduleId: slot4Item.id,
          }
        : {
            key: 'slot-4-sync',
            label: 'Sinkron',
            icon: RefreshCw,
            isSync: true,
          },
      slot5Item
        ? {
            key: `slot-5-${slot5Item.id}`,
            label: slot5Item.id === 'armada' ? 'Armada' : slot5Item.shortLabel,
            icon: slot5Item.id === 'armada' ? Truck : slot5Item.icon,
            moduleId: slot5Item.id,
          }
        : {
            key: 'slot-5-sync',
            label: 'Sinkron',
            icon: RefreshCw,
            isSync: true,
          },
    ];
  }, [allowedNavItems, homeModule]);

  // Seluruh sisa fitur/modul RBAC + Profil & Logout untuk 360° Circular Radial Menu
  const radialItems = useMemo<RadialActionItem[]>(() => {
    const directIds = new Set<ModuleId>(
      mobileSlots.map((s) => s.moduleId).filter((id): id is ModuleId => Boolean(id))
    );

    const remainingModules = allowedNavItems
      .filter((item) => !directIds.has(item.id))
      .map<RadialActionItem>((item) => ({
        key: item.id,
        label: item.shortLabel,
        icon: item.icon,
        badge: item.id === 'kelola_pengguna' && pendingUserCount > 0 ? pendingUserCount : undefined,
        onClick: () => {
          onSelectModule(item.id);
          setRadialOpen(false);
        },
      }));

    return [
      ...remainingModules,
      {
        key: 'profil-akun',
        label: 'Profil',
        icon: User,
        onClick: () => {
          setRadialOpen(false);
          setSettingsModalOpen(true);
        },
      },
      {
        key: 'logout-akun',
        label: 'Logout',
        icon: LogOut,
        isLogout: true,
        onClick: () => {
          setRadialOpen(false);
          onLogout();
        },
      },
    ];
  }, [allowedNavItems, mobileSlots, pendingUserCount, onSelectModule, onLogout]);

  // Formasi 360° Circle Ring: angle = (index / totalItems) * 2 * Math.PI - Math.PI / 2, radius = 110px
  const radialPositions = useMemo(() => {
    const totalItems = radialItems.length;
    const radius = 110;
    return radialItems.map((_, index) => {
      const angle = (index / totalItems) * 2 * Math.PI - Math.PI / 2;
      return {
        x: Math.round(Math.cos(angle) * radius),
        y: Math.round(Math.sin(angle) * radius),
      };
    });
  }, [radialItems]);

  const activeSlotIndex = useMemo(() => {
    if (radialOpen) return 2;
    const exactIdx = mobileSlots.findIndex((s) => s.moduleId && s.moduleId === activeModule);
    return exactIdx !== -1 ? exactIdx : 2;
  }, [mobileSlots, activeModule, radialOpen]);

  const isCompactDesktop = allowedNavItems.length >= 9;

  const handleDesktopNavClick = (id: ModuleId) => {
    onSelectModule(id);
    setRadialOpen(false);
    setSettingsModalOpen(false);
  };

  return (
    <>
      {/* 1. DESKTOP / LAPTOP: FLOATING VERTICAL PILL NAVBAR (EXPAND ON HOVER) */}
      <aside
        aria-label="Navigasi Utama Desktop"
        className="hidden md:flex fixed left-4 top-1/2 -translate-y-1/2 z-50 no-print"
      >
        <div className="group w-16 hover:w-60 transition-all duration-300 ease-out pill-nav-3d rounded-[32px] py-3.5 px-2.5 flex flex-col justify-between gap-2.5 overflow-hidden">
          {/* Header Logo Mini PT SMSI */}
          <button
            type="button"
            data-smsi-nav-logo="desktop"
            onClick={() => homeModule && handleDesktopNavClick(homeModule.id)}
            aria-label="Dashboard Utama PT SMSI"
            className="w-full flex items-center gap-3 px-0.5 cursor-pointer text-left"
          >
            <div
              className={`w-10 h-10 rounded-full border shadow-md flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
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
            <div className="opacity-0 group-hover:opacity-100 whitespace-nowrap transition-opacity duration-200 min-w-0">
              <p className={`font-display font-extrabold text-sm leading-tight ${isDark ? 'text-white' : 'text-[#050507]'}`}>
                PT SMSI
              </p>
              <p className={`text-[10px] font-medium leading-tight ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                Sistem Operasional PLN
              </p>
            </div>
          </button>

          <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-400/45 to-transparent my-0.5" aria-hidden="true" />

          {/* Daftar Menu RBAC */}
          <nav
            aria-label="Menu Modul RBAC"
            className={`flex flex-col ${isCompactDesktop ? 'gap-1.5' : 'gap-2.5'}`}
          >
            {allowedNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              const showBadge = item.id === 'kelola_pengguna' && pendingUserCount > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleDesktopNavClick(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full ${
                    isCompactDesktop ? 'h-9' : 'h-10'
                  } px-2.5 rounded-full flex items-center gap-3 cursor-pointer transition-all duration-200 ${
                    isActive
                      ? 'pill-item-active font-extrabold'
                      : isDark
                        ? 'text-slate-300 hover:text-white hover:bg-white/10'
                        : 'text-slate-700 hover:text-[#050507] hover:bg-slate-900/5'
                  }`}
                >
                  <span className="relative w-6 h-6 flex items-center justify-center shrink-0">
                    <Icon className="w-[18px] h-[18px]" />
                    {showBadge && (
                      <span className="group-hover:opacity-0 transition-opacity duration-150 absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold font-mono-num flex items-center justify-center border border-[#08080A]">
                        {pendingUserCount}
                      </span>
                    )}
                  </span>
                  <span className="opacity-0 group-hover:opacity-100 whitespace-nowrap transition-opacity duration-200 text-xs font-bold flex-1 text-left truncate">
                    {item.label}
                  </span>
                  {showBadge && (
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-extrabold font-mono-num shrink-0">
                      {pendingUserCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-400/45 to-transparent my-0.5" aria-hidden="true" />

          {/* Bagian Bawah Kapsul: Pengaturan & Logout */}
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              aria-label="Pengaturan & Profil Akun"
              className={`w-full h-9 px-2.5 rounded-full flex items-center gap-3 cursor-pointer transition-colors ${
                isDark
                  ? 'text-slate-300 hover:text-white hover:bg-white/10'
                  : 'text-slate-700 hover:text-[#050507] hover:bg-slate-900/5'
              }`}
            >
              <span className="w-6 h-6 flex items-center justify-center shrink-0">
                <Settings className="w-[18px] h-[18px]" />
              </span>
              <span className="opacity-0 group-hover:opacity-100 whitespace-nowrap transition-opacity duration-200 text-xs font-bold">
                Pengaturan &amp; Profil
              </span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              aria-label="Logout"
              className={`w-full h-9 px-2.5 rounded-full flex items-center gap-3 cursor-pointer transition-colors ${
                isDark
                  ? 'text-red-300 hover:text-white hover:bg-red-600/30'
                  : 'text-red-600 hover:text-red-700 hover:bg-red-50'
              }`}
            >
              <span className="w-6 h-6 flex items-center justify-center shrink-0">
                <LogOut className="w-[18px] h-[18px]" />
              </span>
              <span className="opacity-0 group-hover:opacity-100 whitespace-nowrap transition-opacity duration-200 text-xs font-bold">
                Logout
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* 2. MOBILE: ORBITAL ROTARY RADIAL MENU MELAYANG & BERPUTAR KONSTAN DI UDARA */}
      <AnimatePresence>
        {radialOpen && (
          <>
            <motion.div
              key="radial-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.38 } }}
              transition={{ duration: 0.25 }}
              onClick={closeRadialWithPulse}
              className="md:hidden fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm no-print"
            />

            {/* Pusat Ring 360° melayang tinggi di atas Bottom Tab Bar (radius 110px) agar bebas tabrakan */}
            <div
              role="dialog"
              aria-label="Menu Radial Fitur Lainnya"
              className="md:hidden fixed bottom-[256px] left-1/2 -translate-x-1/2 z-[45] no-print pointer-events-none"
            >
              {/* Layer A: Launch & Spin Into Air (scale 0.15->1, y 160->0, rotate -180->0, 0.7s) & Implode Exit */}
              <motion.div
                initial={{ y: 160, rotate: -180, scale: 0.15, opacity: 0 }}
                animate={{ y: 0, rotate: 0, scale: 1, opacity: 1 }}
                exit={{
                  y: 160,
                  rotate: 180,
                  scale: 0.1,
                  opacity: 0,
                  transition: { duration: 0.58, ease: [0.32, 0, 0.67, 0] },
                }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                style={{ willChange: 'transform, opacity', transformOrigin: 'center center' }}
                className="relative w-0 h-0"
              >
                {/* Lingkaran Pandu Orbit 360° (diameter 220px = radius 110px) */}
                <div className="pointer-events-none absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 w-[220px] h-[220px] rounded-full border border-slate-300/25" />

                {/* Emblem PT SMSI di pusat orbit (Counter-rotate fase launch agar tetap tegak) */}
                <div className="pointer-events-none absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2">
                  <motion.div
                    initial={{ rotate: 180 }}
                    animate={{ rotate: 0 }}
                    exit={{
                      rotate: -180,
                      transition: { duration: 0.58, ease: [0.32, 0, 0.67, 0] },
                    }}
                    transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                    className="w-12 h-12 rounded-full border-2 border-slate-200/50 flex items-center justify-center p-1.5"
                    style={{
                      background: 'radial-gradient(circle at 50% 45%, #1E222D 0%, #090A0D 78%)',
                      boxShadow:
                        '0 12px 24px -6px rgba(0, 0, 0, 0.85), 0 0 14px rgba(226, 232, 240, 0.25)',
                    }}
                  >
                    <CompanyLogo size="sm" className="!h-8 !w-8" />
                  </motion.div>
                </div>

                {/* Layer B: Cincin Formasi Mengorbit Konstan 360° di Udara (22 detik per putaran) */}
                <motion.div
                  initial={{ rotate: 0 }}
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 22, ease: 'linear' }}
                  style={{ willChange: 'transform', transformOrigin: 'center center' }}
                  className="relative w-0 h-0"
                >
                  {radialItems.map((rItem, idx) => {
                    const Icon = rItem.icon;
                    const pos = radialPositions[idx] || { x: 0, y: -110 };
                    return (
                      <div
                        key={rItem.key}
                        style={{ left: pos.x, top: pos.y }}
                        className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
                      >
                        {/* Counter-Rotation 1: Menetralkan putaran Launch/Exit (-180->0 / 0->180) */}
                        <motion.div
                          initial={{ rotate: 180 }}
                          animate={{ rotate: 0 }}
                          exit={{
                            rotate: -180,
                            transition: { duration: 0.58, ease: [0.32, 0, 0.67, 0] },
                          }}
                          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                          style={{ willChange: 'transform', transformOrigin: 'center center' }}
                        >
                          {/* Counter-Rotation 2: Menetralkan putaran Orbit Konstan (360deg -> -360deg) agar ikon & label selalu tegak lurus 0° */}
                          <motion.div
                            initial={{ rotate: 0 }}
                            animate={{ rotate: -360 }}
                            transition={{ repeat: Infinity, duration: 22, ease: 'linear' }}
                            style={{ willChange: 'transform', transformOrigin: 'center center' }}
                            className="flex flex-col items-center gap-1"
                          >
                            <motion.button
                              type="button"
                              onClick={() => {
                                closeRadialWithPulse();
                                rItem.onClick();
                              }}
                              whileHover={{
                                scale: 1.12,
                                boxShadow:
                                  '0 14px 28px -4px rgba(0, 0, 0, 0.8), 0 0 14px rgba(226, 232, 240, 0.35)',
                              }}
                              whileTap={{
                                scale: 1.12,
                                boxShadow:
                                  '0 14px 28px -4px rgba(0, 0, 0, 0.8), 0 0 14px rgba(226, 232, 240, 0.35)',
                              }}
                              transition={{ type: 'spring', stiffness: 380, damping: 22 }}
                              aria-label={rItem.label}
                              className="relative w-12 h-12 rounded-full flex items-center justify-center text-white cursor-pointer"
                              style={{
                                background: rItem.isLogout
                                  ? 'linear-gradient(145deg, #DC2626, #7F1D1D)'
                                  : 'linear-gradient(145deg, #1E222D 0%, #08080A 100%)',
                                border: rItem.isLogout
                                  ? '1.5px solid rgba(248, 113, 113, 0.65)'
                                  : '1.5px solid rgba(203, 213, 225, 0.72)',
                                boxShadow:
                                  '0 10px 22px -4px rgba(0, 0, 0, 0.75), 0 0 12px rgba(226, 232, 240, 0.16)',
                              }}
                            >
                              <Icon className="w-5 h-5 shrink-0" />
                              {rItem.badge && rItem.badge > 0 && (
                                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-extrabold font-mono-num flex items-center justify-center border border-[#08080A]">
                                  {rItem.badge}
                                </span>
                              )}
                            </motion.button>
                            <span className="px-2 py-0.5 rounded-full bg-[#0D0F14]/95 text-white text-[10px] font-bold border border-slate-300/45 shadow-md whitespace-nowrap">
                              {rItem.label}
                            </span>
                          </motion.div>
                        </motion.div>
                      </div>
                    );
                  })}
                </motion.div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Zona Sentuh Tepi Bawah untuk Memunculkan Kembali Capsule Bar saat Auto-Hide */}
      {!mobileBarVisible && !radialOpen && (
        <button
          type="button"
          aria-label="Tampilkan Navigasi Bawah"
          onClick={scheduleAutoHide}
          className="md:hidden fixed bottom-0 inset-x-0 h-12 z-40 bg-transparent no-print"
        />
      )}

      {/* 3. MOBILE: KAPSUL FANTA BLACK METALIK BERBINGKAI SILVER MENYALA + GELEMBUNG PUTIH NEUMORPHISM 3D */}
      <div className="flex md:hidden fixed bottom-4 inset-x-0 justify-center z-50 pointer-events-none no-print">
        <motion.nav
          aria-label="Navigasi Bawah Mobile"
          initial={false}
          animate={
            mobileBarVisible || radialOpen
              ? { y: 0, opacity: 1 }
              : { y: 110, opacity: 0 }
          }
          transition={
            mobileBarVisible || radialOpen
              ? { type: 'spring', stiffness: 280, damping: 28 }
              : { duration: 0.65, ease: [0.22, 1, 0.36, 1] }
          }
          className="w-[92%] max-w-md rounded-full p-[1.5px] select-none"
          style={{
            background: isDark
              ? 'linear-gradient(135deg, #F1F5F9 0%, #94A3B8 35%, #334155 50%, #CBD5E1 80%, #FFFFFF 100%)'
              : 'linear-gradient(135deg, rgba(255,255,255,0.98) 0%, rgba(203,213,225,0.55) 50%, rgba(255,255,255,0.95) 100%)',
            boxShadow: isDark
              ? '0 20px 40px -10px rgba(0, 0, 0, 0.88), 0 0 18px rgba(226, 232, 240, 0.16)'
              : '10px 12px 28px rgba(148, 163, 184, 0.42), -6px -6px 18px rgba(255, 255, 255, 0.92)',
            willChange: 'transform, opacity',
            pointerEvents: mobileBarVisible || radialOpen ? 'auto' : 'none',
          }}
        >
          {/* Lapisan Dalam: Kapsul Dual-Theme */}
          <LayoutGroup id="mobile-capsule-nav">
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
                const isActive = idx === activeSlotIndex && !radialOpen;
                const showSettingsBadge =
                  slot.isSettings && pendingUserCount > 0 && !radialOpen;

                const handleSlotClick = () => {
                  scheduleAutoHide();
                  if (slot.isSettings) {
                    if (radialOpen) {
                      closeRadialWithPulse();
                    } else {
                      setRadialOpen(true);
                    }
                    return;
                  }
                  closeRadialWithPulse();
                  if (slot.isSync) {
                    onSyncData();
                    return;
                  }
                  if (slot.moduleId) {
                    onSelectModule(slot.moduleId);
                  }
                };

                if (slot.isSettings) {
                  return (
                    <div
                      key={slot.key}
                      className="relative z-10 flex flex-col items-center justify-center"
                    >
                      <motion.button
                        type="button"
                        data-smsi-nav-logo="mobile"
                        onClick={handleSlotClick}
                        aria-label="Settings dan Menu Lainnya"
                        aria-expanded={radialOpen}
                        animate={{
                          scale: isSettingsPulsing ? [1, 1.18, 0.94, 1] : 1,
                        }}
                        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                        whileTap={{ scale: 0.94 }}
                        className="-mt-6 w-14 h-14 rounded-full flex items-center justify-center text-white cursor-pointer"
                        style={{
                          background: 'linear-gradient(145deg, #1E222D 0%, #08080A 100%)',
                          border: '2px solid #CBD5E1',
                          boxShadow:
                            '0 12px 24px -4px rgba(0, 0, 0, 0.8), 0 0 12px rgba(226, 232, 240, 0.25)',
                          willChange: 'transform',
                        }}
                      >
                        <motion.span
                          animate={{ rotate: radialOpen ? 90 : 0 }}
                          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                          className="flex items-center justify-center"
                        >
                          <Settings className="w-6 h-6 shrink-0" />
                        </motion.span>
                        {showSettingsBadge && (
                          <span className="absolute -top-0.5 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold font-mono-num flex items-center justify-center border border-[#08080A]">
                            {pendingUserCount}
                          </span>
                        )}
                      </motion.button>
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
                    className={`relative z-10 h-11 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                      isActive
                        ? isDark
                          ? 'text-[#050507] font-extrabold'
                          : 'text-white font-extrabold'
                        : isDark
                          ? 'text-slate-300 hover:text-white font-semibold'
                          : 'text-slate-600 hover:text-[#050507] font-semibold'
                    }`}
                  >
                    {/* Gelembung Geser Aktif: Putih Metalik 3D (Dark) / Hitam Metalik 3D (Light) */}
                    {isActive && (
                      <motion.span
                        layoutId="mobileNavBubble"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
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
                      className={`relative z-10 w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${
                        isActive ? '-translate-y-0.5 scale-105' : ''
                      } ${slot.isSync && loadingData ? 'animate-spin' : ''}`}
                    />
                    <span className="relative z-10 text-[9.5px] leading-none truncate max-w-[60px]">
                      {slot.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        </motion.nav>
      </div>

      {/* MODAL PENGATURAN & PROFIL AKUN */}
      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 no-print"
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
                  {ROLE_LABELS[user.role]} · {user.jabatan}
                </p>
                <p className="text-[#94A3B8]">{user.email}</p>
                <p className="text-[11px] font-semibold text-[#22C55E]">
                  Status Akun: {user.status_akun}
                </p>
              </div>

              {user.role === 'admin_aplikasi' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDesktopNavClick('kelola_pengguna')}
                    className="btn-neu min-h-[44px] px-3.5 py-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Shield className="w-4 h-4 text-[#F8FAFC] shrink-0" />
                    <span>Kelola Pengguna &amp; RBAC</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDesktopNavClick('pengaturan_absensi')}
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
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
