import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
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
  const [radialOpen, setRadialOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  useEffect(() => {
    if (!radialOpen && !settingsModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRadialOpen(false);
        setSettingsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [radialOpen, settingsModalOpen]);

  const homeModule = useMemo(() => {
    return (
      allowedNavItems.find((item) => item.id === 'dashboard' || item.id === 'dashboard_karyawan') ||
      allowedNavItems[0]
    );
  }, [allowedNavItems]);

  // 5-Tab Mobile Floating Capsule (Kiri -> Kanan):
  // 1. Material | 2. Armada | 3. Settings (Tengah) | 4. Arus Kas | 5. Dashboard Utama
  // Tetap mematuhi hak akses RBAC peran yang login.
  const mobileSlots = useMemo<MobileBarSlot[]>(() => {
    const byId = (id: ModuleId) => allowedNavItems.find((item) => item.id === id);
    const usedIds = new Set<ModuleId>();

    // Slot 5 (Paling Kanan): Dashboard Utama peran
    const slot5Item = homeModule;
    if (slot5Item) usedIds.add(slot5Item.id);

    // Slot 1 (Paling Kiri): Material
    const materialItem = byId('material');
    const slot1Item =
      materialItem && !usedIds.has(materialItem.id)
        ? materialItem
        : allowedNavItems.find((i) => !usedIds.has(i.id));
    if (slot1Item) usedIds.add(slot1Item.id);

    // Slot 2 (Kiri Kedua): Armada
    const armadaItem = byId('armada');
    const slot2Item =
      armadaItem && !usedIds.has(armadaItem.id)
        ? armadaItem
        : allowedNavItems.find((i) => !usedIds.has(i.id));
    if (slot2Item) usedIds.add(slot2Item.id);

    // Slot 4 (Kanan Kedua): Arus Kas
    const arusKasItem = byId('arus_kas');
    const slot4Item =
      arusKasItem && !usedIds.has(arusKasItem.id)
        ? arusKasItem
        : allowedNavItems.find((i) => !usedIds.has(i.id));
    if (slot4Item) usedIds.add(slot4Item.id);

    return [
      slot1Item
        ? {
            key: `slot-1-${slot1Item.id}`,
            label: slot1Item.id === 'material' ? 'Material' : slot1Item.shortLabel,
            icon: slot1Item.id === 'material' ? Package : slot1Item.icon,
            moduleId: slot1Item.id,
          }
        : {
            key: 'slot-1-absen',
            label: 'Absensi',
            icon: UserCheck,
            moduleId: homeModule?.id,
          },
      slot2Item
        ? {
            key: `slot-2-${slot2Item.id}`,
            label: slot2Item.id === 'armada' ? 'Armada' : slot2Item.shortLabel,
            icon: slot2Item.id === 'armada' ? Truck : slot2Item.icon,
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
            label: slot4Item.id === 'arus_kas' ? 'Arus Kas' : slot4Item.shortLabel,
            icon: slot4Item.id === 'arus_kas' ? Wallet : slot4Item.icon,
            moduleId: slot4Item.id,
          }
        : {
            key: 'slot-4-sync',
            label: 'Sinkron',
            icon: RefreshCw,
            isSync: true,
          },
      {
        key: `slot-5-${slot5Item?.id || 'home'}`,
        label: slot5Item?.id === 'dashboard' ? 'Dashboard' : slot5Item?.shortLabel || 'Dashboard',
        icon: LayoutDashboard,
        moduleId: slot5Item?.id,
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

  // Formasi 360° Circle Ring: angle = (index / totalItems) * 2 * Math.PI - Math.PI / 2, radius = 115px
  const radialPositions = useMemo(() => {
    const totalItems = radialItems.length;
    const radius = 115;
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
            onClick={() => homeModule && handleDesktopNavClick(homeModule.id)}
            aria-label="Dashboard Utama PT SMSI"
            className="w-full flex items-center gap-3 px-0.5 cursor-pointer text-left"
          >
            <div className="w-10 h-10 rounded-full bg-[#F4F6FA] border border-slate-300/80 shadow-md flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
              <CompanyLogo size="sm" className="!h-7 !w-7" />
            </div>
            <div className="opacity-0 group-hover:opacity-100 whitespace-nowrap transition-opacity duration-200 min-w-0">
              <p className="font-display font-extrabold text-sm text-white leading-tight">
                PT SMSI
              </p>
              <p className="text-[10px] font-medium text-red-100/85 leading-tight">
                Sistem Operasional PLN
              </p>
            </div>
          </button>

          <div className="w-full h-px bg-black/45 my-0.5" aria-hidden="true" />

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
                      ? 'pill-item-active text-white'
                      : 'text-red-100/85 hover:text-white hover:bg-black/35'
                  }`}
                >
                  <span className="relative w-6 h-6 flex items-center justify-center shrink-0">
                    <Icon className="w-[18px] h-[18px]" />
                    {showBadge && (
                      <span className="group-hover:opacity-0 transition-opacity duration-150 absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold font-mono-num flex items-center justify-center border border-[#2B0000]">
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

          <div className="w-full h-px bg-black/45 my-0.5" aria-hidden="true" />

          {/* Bagian Bawah Kapsul: Pengaturan & Logout */}
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              aria-label="Pengaturan & Profil Akun"
              className="w-full h-9 px-2.5 rounded-full text-red-100/85 hover:text-white hover:bg-black/35 flex items-center gap-3 cursor-pointer transition-colors"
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
              className="w-full h-9 px-2.5 rounded-full text-red-200/90 hover:text-white hover:bg-red-900/60 flex items-center gap-3 cursor-pointer transition-colors"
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

      {/* 2. MOBILE: 360° CIRCULAR RADIAL MENU (TERBUKA DARI TOMBOL SETTINGS TENGAH) */}
      <AnimatePresence>
        {radialOpen && (
          <>
            <motion.div
              key="radial-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={() => setRadialOpen(false)}
              className="md:hidden fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm no-print"
            />

            <div
              role="dialog"
              aria-label="Menu Radial Fitur Lainnya"
              className="md:hidden fixed bottom-[252px] left-1/2 -translate-x-1/2 z-50 no-print"
            >
              {/* Lingkaran Pandu Halus 360° */}
              <motion.div
                initial={{ scale: 0.3, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.3, opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="pointer-events-none absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 w-[230px] h-[230px] rounded-full border border-red-200/15"
              />

              {/* Tombol Tutup (X) Merah Maroon 3D di Titik Tengah Lingkaran */}
              <motion.button
                type="button"
                onClick={() => setRadialOpen(false)}
                aria-label="Tutup Menu Radial"
                initial={{ scale: 0.4, opacity: 0, rotate: -90 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                exit={{ scale: 0.4, opacity: 0, rotate: 90 }}
                transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                className="relative -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full flex items-center justify-center text-white cursor-pointer active:scale-95"
                style={{
                  background: 'linear-gradient(145deg, #8B0000, #5C0000)',
                  border: '2px solid rgba(15, 23, 42, 0.65)',
                  boxShadow:
                    '0 14px 28px -6px rgba(15, 23, 42, 0.65), 0 4px 12px -2px rgba(15, 23, 42, 0.45)',
                }}
              >
                <X className="w-6 h-6 shrink-0" />
              </motion.button>

              {/* Item-item Melingkar 360° (Radius 115px) */}
              {radialItems.map((rItem, idx) => {
                const Icon = rItem.icon;
                const pos = radialPositions[idx] || { x: 0, y: -115 };
                return (
                  <motion.div
                    key={rItem.key}
                    initial={{ x: 0, y: 0, scale: 0.2, opacity: 0 }}
                    animate={{ x: pos.x, y: pos.y, scale: 1, opacity: 1 }}
                    exit={{ x: 0, y: 0, scale: 0.2, opacity: 0 }}
                    transition={{
                      type: 'spring',
                      stiffness: 380,
                      damping: 24,
                      delay: idx * 0.03,
                    }}
                    className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
                  >
                    <button
                      type="button"
                      onClick={rItem.onClick}
                      aria-label={rItem.label}
                      className="relative w-12 h-12 rounded-full flex items-center justify-center text-white cursor-pointer active:scale-95 transition-transform"
                      style={{
                        background: rItem.isLogout
                          ? 'linear-gradient(145deg, #991B1B, #450A0A)'
                          : 'linear-gradient(145deg, #8B0000, #5C0000)',
                        border: '1px solid rgba(15, 23, 42, 0.6)',
                        boxShadow:
                          '0 10px 22px -4px rgba(15, 23, 42, 0.6), 0 4px 10px -2px rgba(15, 23, 42, 0.42)',
                      }}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      {rItem.badge && rItem.badge > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-extrabold font-mono-num flex items-center justify-center border border-[#2B0000]">
                          {rItem.badge}
                        </span>
                      )}
                    </button>
                    <span className="px-2 py-0.5 rounded-full bg-[#2B0000]/95 text-white text-[10px] font-bold border border-red-950/80 shadow-md whitespace-nowrap">
                      {rItem.label}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </>
        )}
      </AnimatePresence>

      {/* 3. MOBILE: FLOATING CAPSULE BOTTOM TAB BAR (5 SLOT) */}
      <nav
        aria-label="Navigasi Bawah Mobile"
        className="flex md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 w-[92%] max-w-md h-16 rounded-full z-50 no-print select-none"
        style={{
          background: 'linear-gradient(135deg, #6B0000 0%, #3A0000 100%)',
          border: '1px solid rgba(15, 23, 42, 0.6)',
          boxShadow:
            '0 14px 28px -6px rgba(15, 23, 42, 0.45), 0 6px 14px -3px rgba(15, 23, 42, 0.32)',
        }}
      >
        <div className="relative w-full h-full grid grid-cols-5 items-center px-1.5">
          {/* Animated Active Pill / Notch Indicator di Dalam Kapsul (Kecuali Slot Tengah Settings) */}
          {activeSlotIndex !== 2 && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-12px)/5)] rounded-full"
              animate={{ x: `${activeSlotIndex * 100}%` }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              style={{
                background: 'linear-gradient(145deg, #990000, #5C0000)',
                border: '1px solid rgba(15, 23, 42, 0.45)',
                boxShadow:
                  '0 8px 16px -4px rgba(15, 23, 42, 0.55), inset 0 -2px 5px rgba(15, 23, 42, 0.4)',
              }}
            />
          )}

          {mobileSlots.map((slot, idx) => {
            const Icon = slot.icon;
            const isActive = idx === activeSlotIndex;
            const showSettingsBadge =
              slot.isSettings && pendingUserCount > 0 && !radialOpen;

            const handleSlotClick = () => {
              if (slot.isSettings) {
                setRadialOpen((prev) => !prev);
                return;
              }
              setRadialOpen(false);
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
                <div key={slot.key} className="relative z-10 flex flex-col items-center justify-center">
                  <button
                    type="button"
                    onClick={handleSlotClick}
                    aria-label="Settings dan Menu Lainnya"
                    aria-expanded={radialOpen}
                    className="-mt-5 w-14 h-14 rounded-full flex items-center justify-center text-white cursor-pointer transition-transform active:scale-95"
                    style={{
                      background: 'linear-gradient(145deg, #8B0000, #5C0000)',
                      border: '2px solid #2B0000',
                      boxShadow:
                        '0 12px 24px -4px rgba(15, 23, 42, 0.58), 0 4px 10px -2px rgba(15, 23, 42, 0.42)',
                    }}
                  >
                    {radialOpen ? (
                      <X className="w-6 h-6 shrink-0" />
                    ) : (
                      <Settings className="w-6 h-6 shrink-0" />
                    )}
                    {showSettingsBadge && (
                      <span className="absolute -top-0.5 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold font-mono-num flex items-center justify-center border border-[#2B0000]">
                        {pendingUserCount}
                      </span>
                    )}
                  </button>
                  <span className="text-[9px] font-bold text-red-100/90 leading-none mt-1">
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
                className={`relative z-10 h-12 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  isActive ? 'text-white font-extrabold' : 'text-red-100/75 hover:text-white'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${
                    isActive ? '-translate-y-0.5 scale-105' : ''
                  } ${slot.isSync && loadingData ? 'animate-spin' : ''}`}
                />
                <span className="text-[9.5px] leading-none truncate max-w-[60px]">
                  {slot.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* MODAL PENGATURAN & PROFIL AKUN */}
      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div className="w-full max-w-md maroon-frame-3d" onClick={(e) => e.stopPropagation()}>
            <div className="neu-surface p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#8B0000] to-[#5C0000] text-white flex items-center justify-center shadow-md shrink-0">
                    <Settings className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Pengaturan &amp; Profil Akun</h3>
                    <p className="text-xs text-slate-500">Informasi sesi aktif &amp; akses cepat</p>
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
                <p className="text-sm font-extrabold text-slate-900">{user.nama_lengkap}</p>
                <p className="font-bold text-[#8B0000]">
                  {ROLE_LABELS[user.role]} · {user.jabatan}
                </p>
                <p className="text-slate-600">{user.email}</p>
                <p className="text-[11px] font-semibold text-emerald-700">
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
                    <Shield className="w-4 h-4 text-[#8B0000] shrink-0" />
                    <span>Kelola Pengguna &amp; RBAC</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDesktopNavClick('pengaturan_absensi')}
                    className="btn-neu min-h-[44px] px-3.5 py-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-[#8B0000] shrink-0" />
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
                  <RefreshCw className={`w-4 h-4 text-[#8B0000] ${loadingData ? 'animate-spin' : ''}`} />
                  <span>Sinkronkan Data</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalOpen(false);
                    onLogout();
                  }}
                  className="btn-maroon-3d min-h-[44px] px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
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
