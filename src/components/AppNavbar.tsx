import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CalendarCheck,
  CheckCircle2,
  LayoutDashboard,
  LogOut,
  MapPin,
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
  isSettingsToggle?: boolean;
  isSync?: boolean;
}

interface RadialMenuItem {
  key: string;
  label: string;
  ariaLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  moduleId?: ModuleId;
  scrollTargetId?: string;
  isLogout?: boolean;
}

function getRadialOffset(index: number, total: number): { x: number; y: number } {
  if (total <= 1) return { x: 0, y: -120 };

  // Koordinat busur setengah lingkaran simetris presisi untuk 7 ikon di layar HP 360px–430px
  if (total === 7) {
    const preset: Array<{ x: number; y: number }> = [
      { x: -130, y: -52 },
      { x: -108, y: -120 },
      { x: -56, y: -168 },
      { x: 0, y: -188 },
      { x: 56, y: -168 },
      { x: 108, y: -120 },
      { x: 130, y: -52 },
    ];
    return preset[index] || { x: 0, y: -120 };
  }

  const startDeg = 162;
  const endDeg = 18;
  const deg = startDeg - (index * (startDeg - endDeg)) / (total - 1);
  const rad = (deg * Math.PI) / 180;
  const rx = 124;
  const ry = 148;
  return {
    x: Math.round(Math.cos(rad) * rx),
    y: Math.round(-Math.sin(rad) * ry - 26),
  };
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
  const [radialOpen, setRadialOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [mobileBarVisible, setMobileBarVisible] = useState(true);

  const hideTimerRef = useRef<number | null>(null);
  const radialOpenRef = useRef(radialOpen);
  const settingsModalOpenRef = useRef(settingsModalOpen);
  radialOpenRef.current = radialOpen;
  settingsModalOpenRef.current = settingsModalOpen;

  const closeRadial = useCallback(() => {
    setRadialOpen(false);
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
        !radialOpenRef.current &&
        !settingsModalOpenRef.current &&
        window.scrollY >= 40
      ) {
        setMobileBarVisible(false);
      }
    }, 2200);
  }, []);

  // Tutup dengan tombol Escape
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
      if (!radialOpenRef.current) {
        scheduleAutoHide();
      }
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

  const homeModule = useMemo(() => {
    return (
      allowedNavItems.find((item) => item.id === 'dashboard' || item.id === 'dashboard_karyawan') ||
      allowedNavItems[0]
    );
  }, [allowedNavItems]);

  // 5-Tab Mobile Floating Bottom Bar dengan tombol utama Settings di posisi tengah
  const mobileSlots = useMemo<MobileBarSlot[]>(() => {
    const byId = (id: ModuleId) => allowedNavItems.find((item) => item.id === id);
    const reserved = new Set<ModuleId>();

    const slot1Primary = homeModule;
    if (slot1Primary) reserved.add(slot1Primary.id);

    const slot2Preferred =
      user.role === 'manager_teknik' ? byId('proyek') : byId('arus_kas');
    if (slot2Preferred && !reserved.has(slot2Preferred.id)) reserved.add(slot2Preferred.id);

    const slot4Preferred =
      user.role === 'manager_teknik'
        ? byId('rotasi_mandor')
        : user.role === 'direktur_keuangan'
          ? byId('gudang_pengajuan')
          : byId('material');
    if (slot4Preferred && !reserved.has(slot4Preferred.id)) reserved.add(slot4Preferred.id);

    const slot5Preferred =
      user.role === 'direktur_keuangan' ? byId('payroll') : byId('driver_armada');
    if (slot5Preferred && !reserved.has(slot5Preferred.id)) reserved.add(slot5Preferred.id);

    const usedIds = new Set<ModuleId>(reserved);
    const pickFallback = () => {
      const next = allowedNavItems.find((item) => !usedIds.has(item.id));
      if (next) usedIds.add(next.id);
      return next;
    };

    const slot1Item = slot1Primary || pickFallback();
    const slot2Item =
      slot2Preferred && slot2Preferred.id !== slot1Item?.id ? slot2Preferred : pickFallback();
    const slot4Item =
      slot4Preferred && slot4Preferred.id !== slot1Item?.id ? slot4Preferred : pickFallback();
    const slot5Item =
      slot5Preferred && slot5Preferred.id !== slot1Item?.id ? slot5Preferred : pickFallback();

    const effectiveRoleForNav = dailyRole || user.role;
    if (effectiveRoleForNav === 'mandor') {
      const progItem = byId('progres_pekerjaan');
      const absenItem = byId('dashboard_karyawan');
      return [
        progItem
          ? {
              key: `slot-1-${progItem.id}`,
              label: progItem.shortLabel,
              icon: progItem.icon,
              moduleId: progItem.id,
            }
          : { key: 'slot-1-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
        { key: 'slot-2-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
        {
          key: 'slot-3-settings',
          label: 'Settings',
          icon: Settings,
          isSettingsToggle: true,
        },
        absenItem
          ? {
              key: `slot-4-${absenItem.id}`,
              label: absenItem.shortLabel,
              icon: absenItem.icon,
              moduleId: absenItem.id,
            }
          : { key: 'slot-4-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
        { key: 'slot-5-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
      ];
    }

    return [
      slot1Item
        ? {
            key: `slot-1-${slot1Item.id}`,
            label: slot1Item.id === 'dashboard' ? 'Ringkasan' : slot1Item.shortLabel,
            icon: slot1Item.id === 'dashboard' ? LayoutDashboard : slot1Item.icon,
            moduleId: slot1Item.id,
          }
        : { key: 'slot-1-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
      slot2Item
        ? {
            key: `slot-2-${slot2Item.id}`,
            label: slot2Item.id === 'arus_kas' ? 'Keuangan' : slot2Item.shortLabel,
            icon: slot2Item.id === 'arus_kas' ? Wallet : slot2Item.icon,
            moduleId: slot2Item.id,
          }
        : { key: 'slot-2-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
      {
        key: 'slot-3-settings',
        label: 'Settings',
        icon: Settings,
        isSettingsToggle: true,
      },
      slot4Item
        ? {
            key: `slot-4-${slot4Item.id}`,
            label: slot4Item.id === 'material' ? 'Gudang' : slot4Item.shortLabel,
            icon: slot4Item.id === 'material' ? Package : slot4Item.icon,
            moduleId: slot4Item.id,
          }
        : { key: 'slot-4-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
      slot5Item
        ? {
            key: `slot-5-${slot5Item.id}`,
            label:
              slot5Item.id === 'driver_armada'
                ? 'Armada'
                : slot5Item.shortLabel,
            icon:
              slot5Item.id === 'driver_armada'
                ? Truck
                : slot5Item.icon,
            moduleId: slot5Item.id,
          }
        : { key: 'slot-5-sync', label: 'Sinkron', icon: RefreshCw, isSync: true },
    ];
  }, [allowedNavItems, homeModule, user.role, dailyRole]);

  // Daftar ikon fitur yang melayang membentuk busur radial melingkar di atas tombol Settings tengah
  const radialItems = useMemo<RadialMenuItem[]>(() => {
    const byId = (id: ModuleId) => allowedNavItems.find((item) => item.id === id);

    if (user.role === 'direktur_utama' || user.role === 'admin_aplikasi') {
      const items: RadialMenuItem[] = [];
      const proyekItem = byId('proyek');
      const dashboardItem = byId('dashboard');
      const pengajuanItem = byId('gudang_pengajuan');
      const arusKasItem = byId('arus_kas');
      const usersOrAbsensiItem =
        user.role === 'admin_aplikasi' ? byId('kelola_pengguna') || byId('rotasi_mandor') : byId('rotasi_mandor');
      const armadaItem = byId('driver_armada');
      const gudangItem = byId('material');

      if (proyekItem) {
        items.push({
          key: 'rad-proyek',
          label: 'Proyek',
          ariaLabel: 'Ringkasan Proyek',
          icon: Briefcase,
          moduleId: proyekItem.id,
        });
      }
      if (pengajuanItem) {
        items.push({
          key: 'rad-approval',
          label: 'Pengajuan',
          ariaLabel: 'Pengajuan',
          icon: CheckCircle2,
          moduleId: pengajuanItem.id,
        });
      } else if (dashboardItem) {
        items.push({
          key: 'rad-approval',
          label: 'Dashboard',
          ariaLabel: 'Dashboard',
          icon: CheckCircle2,
          moduleId: dashboardItem.id,
        });
      }
      if (arusKasItem) {
        items.push({
          key: 'rad-keuangan',
          label: 'Keuangan',
          ariaLabel: 'Laporan Keuangan',
          icon: Wallet,
          moduleId: arusKasItem.id,
        });
      }
      if (usersOrAbsensiItem) {
        items.push({
          key: `rad-${usersOrAbsensiItem.id}`,
          label: usersOrAbsensiItem.id === 'kelola_pengguna' ? 'Pengguna' : 'Tim/Absen',
          ariaLabel: usersOrAbsensiItem.label,
          icon: usersOrAbsensiItem.id === 'kelola_pengguna' ? Shield : CalendarCheck,
          moduleId: usersOrAbsensiItem.id,
        });
      }
      if (armadaItem) {
        items.push({
          key: 'rad-armada',
          label: 'Armada',
          ariaLabel: 'Armada & Perawatan',
          icon: Truck,
          moduleId: armadaItem.id,
        });
      }
      if (gudangItem) {
        items.push({
          key: 'rad-gudang',
          label: 'Gudang',
          ariaLabel: 'Gudang & Fasilitas',
          icon: Package,
          moduleId: gudangItem.id,
        });
      }
      items.push({
        key: 'rad-logout',
        label: 'Keluar',
        ariaLabel: 'Keluar dari Aplikasi',
        icon: LogOut,
        isLogout: true,
      });
      return items;
    }

    const rolePriorities: Partial<Record<UserProfile['role'], ModuleId[]>> = {
      admin_aplikasi: [
        'dashboard',
        'system_builder',
        'proyek',
        'progres_pekerjaan',
        'persiapan_keberangkatan',
        'kelola_pengguna',
      ],
      manager_teknik: [
        'proyek',
        'progres_pekerjaan',
        'persiapan_keberangkatan',
        'gudang_pengajuan',
        'rotasi_mandor',
        'driver_armada',
        'material',
        'pengeluaran',
      ],
      staf_teknik: [
        'rotasi_mandor',
        'persiapan_keberangkatan',
        'progres_pekerjaan',
        'proyek',
        'material',
        'pengeluaran',
      ],
      mandor: ['progres_pekerjaan', 'dashboard_karyawan'],
      laden: [
        'persiapan_keberangkatan',
        'proyek',
        'progres_pekerjaan',
        'dashboard_karyawan',
      ],
      direktur_keuangan: [
        'arus_kas',
        'pengeluaran',
        'gudang_pengajuan',
        'payroll',
        'proyek',
        'progres_pekerjaan',
        'driver_armada',
      ],
    };

    const effectiveNavRole = dailyRole || user.role;
    const priorityIds: ModuleId[] = rolePriorities[effectiveNavRole] || [
      'dashboard',
      'proyek',
      'progres_pekerjaan',
      'persiapan_keberangkatan',
      'pengeluaran',
      'gudang_pengajuan',
      'rotasi_mandor',
      'material',
      'arus_kas',
      'driver_armada',
    ];
    const picked: typeof allowedNavItems = [];
    for (const pid of priorityIds) {
      const found = allowedNavItems.find((item) => item.id === pid);
      if (found && picked.length < 6) picked.push(found);
    }
    for (const item of allowedNavItems) {
      if (picked.length >= 6) break;
      if (!picked.some((p) => p.id === item.id)) picked.push(item);
    }

    const dynamicItems: RadialMenuItem[] = picked.map((item) => ({
      key: `rad-${item.id}`,
      label: item.shortLabel,
      ariaLabel: item.label,
      icon: item.icon,
      moduleId: item.id,
    }));
    dynamicItems.push({
      key: 'rad-logout',
      label: 'Keluar',
      ariaLabel: 'Keluar dari Aplikasi',
      icon: LogOut,
      isLogout: true,
    });
    return dynamicItems;
  }, [allowedNavItems, user.role, dailyRole]);

  const activeSlotIndex = useMemo(() => {
    if (radialOpen) return 2;
    const exactIdx = mobileSlots.findIndex((s) => s.moduleId && s.moduleId === activeModule);
    return exactIdx !== -1 ? exactIdx : 2;
  }, [mobileSlots, activeModule, radialOpen]);

  const handleNavClick = (id: ModuleId) => {
    onSelectModule(id);
    setRadialOpen(false);
    setSettingsModalOpen(false);
  };

  const handleRadialItemClick = (item: RadialMenuItem) => {
    setRadialOpen(false);
    if (item.isLogout) {
      onLogout();
      return;
    }
    if (item.moduleId) {
      onSelectModule(item.moduleId);
      if (item.scrollTargetId) {
        window.setTimeout(() => {
          const el = document.getElementById(item.scrollTargetId!);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 120);
      }
    }
  };

  return (
    <>
      {/* 1. MODE LAPTOP / PC (min-width: 768px): KHUSUS FLOATING PILL NAVBAR KIRI */}
      <aside
        aria-label="Navigasi Utama PT SMSI"
        className="hidden md:flex fixed left-4 top-6 z-50 no-print"
      >
        <div className="smsi-pill-capsule pill-nav-3d flex flex-col overflow-hidden">
          {/* Kepala Kapsul: Logo Bulat PT SMSI + Indikator Titik Menu Kecil */}
          <div className="shrink-0 flex items-center justify-between gap-2 p-1.5">
            <div
              data-smsi-nav-logo="capsule"
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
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

                {/* Indikator titik menu kecil di bawah logo saat kapsul diam */}
                <span
                  aria-hidden="true"
                  className="smsi-pill-dots flex items-center justify-center gap-0.5 mt-1"
                >
                  <span
                    className={`w-1 h-1 rounded-full ${
                      isDark ? 'bg-slate-300/80' : 'bg-slate-600/80'
                    }`}
                  />
                  <span
                    className={`w-1 h-1 rounded-full ${
                      isDark ? 'bg-slate-200' : 'bg-slate-800'
                    }`}
                  />
                  <span
                    className={`w-1 h-1 rounded-full ${
                      isDark ? 'bg-slate-300/80' : 'bg-slate-600/80'
                    }`}
                  />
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
                <p
                  className={`font-display font-extrabold text-sm leading-tight truncate ${
                    isDark ? 'text-white' : 'text-[#050507]'
                  }`}
                >
                  PT SMSI
                </p>
                <p
                  className={`text-[10px] font-medium leading-tight truncate ${
                    isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {isFieldWorkerRole(user.role) && dailyRole
                    ? `Tugas: ${DAILY_FIELD_ROLE_LABELS[dailyRole]}`
                    : ROLE_LABELS[user.role]}
                </p>
              </div>
            </div>
          </div>

          {/* Isi Menu yang Memanjang Halus saat Hover */}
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
                onClick={() => setSettingsModalOpen(true)}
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
                onClick={onLogout}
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

      {/* Zona Sentuh Tepi Bawah untuk Memunculkan Kembali Bottom Bar Mobile saat Auto-Hide */}
      {!mobileBarVisible && !radialOpen && (
        <button
          type="button"
          aria-label="Tampilkan Navigasi Bawah"
          onClick={scheduleAutoHide}
          className="md:hidden fixed bottom-0 inset-x-0 h-12 z-30 bg-transparent no-print"
        />
      )}

      {/* 2. MODE MOBILE / ANDROID & IPHONE (max-width: 767px): SCRIM + BOTTOM TAB BAR + RADIAL ARC MENU */}
      <div
        aria-hidden={!radialOpen}
        onClick={closeRadial}
        className={`flex md:hidden fixed inset-0 z-40 bg-black/65 smsi-radial-scrim no-print ${
          radialOpen ? 'is-open' : ''
        }`}
      />

      <div className="flex md:hidden fixed bottom-4 left-4 right-4 z-50 justify-center pointer-events-none no-print">
        <div className="relative w-full max-w-md flex justify-center">
          {/* Ikon-ikon Fitur yang Keluar Melayang Membentuk Busur Radial Melingkar ke Atas */}
          <div
            aria-label="Menu Radial Melayang"
            aria-hidden={!radialOpen}
            className="absolute inset-x-0 bottom-0 h-0 pointer-events-none z-10"
          >
            {radialItems.map((item, idx) => {
              const Icon = item.icon;
              const { x, y } = getRadialOffset(idx, radialItems.length);
              const isItemActive = !item.isLogout && item.moduleId === activeModule && !item.scrollTargetId;
              const itemStyle = {
                '--rad-x': `${x}px`,
                '--rad-y': `${y}px`,
                transitionDelay: radialOpen ? `${idx * 24}ms` : '0ms',
              } as React.CSSProperties;

              return (
                <button
                  key={item.key}
                  type="button"
                  tabIndex={radialOpen ? 0 : -1}
                  onClick={() => handleRadialItemClick(item)}
                  aria-label={item.ariaLabel}
                  style={itemStyle}
                  className={`smsi-radial-item cursor-pointer active:scale-95 ${
                    radialOpen ? 'is-open' : ''
                  }`}
                >
                  <span
                    className={`dark-metallic-card smsi-radial-node !rounded-full ${
                      item.isLogout ? 'is-danger' : isItemActive ? 'is-active' : ''
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        item.isLogout
                          ? 'text-red-400'
                          : isItemActive
                            ? 'text-white'
                            : 'text-[#E2E8F0]'
                      }`}
                    />
                  </span>
                  <span
                    className={`text-[10px] font-extrabold leading-tight tracking-tight text-center whitespace-nowrap px-1.5 py-0.5 rounded-md border ${
                      item.isLogout
                        ? 'bg-[#17090b] text-red-300 border-red-500/40'
                        : 'bg-[#090A0E] text-[#F8FAFC] border-slate-300/30'
                    }`}
                    style={{
                      boxShadow: '0 4px 10px rgba(0,0,0,0.78)',
                    }}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Kapsul Bottom Tab Bar Gelap + Lis Besi Silver 3D */}
          <nav
            aria-label="Navigasi Bawah Mobile"
            className={`relative z-20 w-full rounded-full p-[1.5px] select-none transition-[transform,opacity] duration-150 ${
              mobileBarVisible || radialOpen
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
                const isActive = idx === activeSlotIndex && !radialOpen;
                const showBadge =
                  slot.isSettingsToggle && pendingUserCount > 0 && !radialOpen;

                const handleSlotClick = () => {
                  scheduleAutoHide();
                  if (slot.isSettingsToggle) {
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

                if (slot.isSettingsToggle) {
                  return (
                    <div
                      key={slot.key}
                      className="relative z-10 flex flex-col items-center justify-center"
                    >
                      <button
                        type="button"
                        onClick={handleSlotClick}
                        aria-label={radialOpen ? 'Tutup menu radial' : 'Buka menu Settings radial'}
                        aria-expanded={radialOpen}
                        className="btn-silver-neu-3d -mt-6 w-14 h-14 !rounded-full flex items-center justify-center cursor-pointer active:scale-95"
                        style={{
                          background: isDark
                            ? 'linear-gradient(145deg, #FFFFFF 0%, #E2E8F0 52%, #94A3B8 100%)'
                            : 'linear-gradient(145deg, #1E2028 0%, #050507 100%)',
                          color: isDark ? '#090A0F' : '#F8FAFC',
                          border: isDark ? '2px solid #FFFFFF' : '2px solid #CBD5E1',
                          boxShadow: isDark
                            ? '0 12px 24px -4px rgba(0, 0, 0, 0.85), 0 0 16px rgba(255, 255, 255, 0.34), inset 0 2px 3px rgba(255, 255, 255, 1), inset 0 -3px 6px rgba(15, 23, 42, 0.25)'
                            : '0 12px 24px -4px rgba(15, 23, 42, 0.65), inset 0 1px 2px rgba(255, 255, 255, 0.28)',
                        }}
                      >
                        {radialOpen ? (
                          <X className="w-6 h-6 shrink-0" />
                        ) : (
                          <Settings className="w-6 h-6 shrink-0" />
                        )}
                        {showBadge && (
                          <span className="absolute -top-0.5 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold font-mono-num flex items-center justify-center border border-[#08080A]">
                            {pendingUserCount}
                          </span>
                        )}
                      </button>
                      <span
                        className={`text-[9px] font-extrabold leading-none mt-0.5 ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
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
      </div>

      {/* MODAL PENGATURAN & PROFIL AKUN (Mode Laptop/PC) */}
      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 no-print"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div className="w-full max-w-md silver-frame-3d" onClick={(e) => e.stopPropagation()}>
            <div className="dark-metallic-card neu-surface p-5 sm:p-6 space-y-5">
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

              {user.role === 'admin_aplikasi' && (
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
