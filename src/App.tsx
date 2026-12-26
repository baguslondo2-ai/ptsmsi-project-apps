import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CalendarCheck,
  Car,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Fuel,
  LayoutDashboard,
  Loader2,
  MapPin,
  Package,
  PackagePlus,
  Receipt,
  RefreshCcw,
  Shield,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { AppLaunchSplash } from './components/AppLaunchSplash';
import { AppNavbar, type NavItem } from './components/AppNavbar';
import { BentoRevealContext } from './components/BentoMotion';
import { LoginPage } from './components/LoginPage';
import {
  DASHBOARD_ZOOM_OUT_DURATION_MS,
  PostLoginTransition,
  SPLIT_CURTAIN_EASING_CSS,
  SPLIT_MIN_PREP_MS,
  type SplitTransitionPhase,
} from './components/PostLoginTransition';
import { NotificationProvider } from './context/NotificationContext';
import { AbsensiKaryawanModule } from './components/modules/AbsensiKaryawanModule';
import { ArmadaModule } from './components/modules/ArmadaModule';
import { ArusKasModule } from './components/modules/ArusKasModule';
import { DashboardKaryawanModule } from './components/modules/DashboardKaryawanModule';
import { DashboardModule } from './components/modules/DashboardModule';
import { DriverArmadaModule } from './components/modules/DriverArmadaModule';
import { GudangPengajuanModule } from './components/modules/GudangPengajuanModule';
import { InventarisFasilitasModule } from './components/modules/InventarisFasilitasModule';
import { KelolaPenggunaModule } from './components/modules/KelolaPenggunaModule';
import { LaporanLadenModule } from './components/modules/LaporanLadenModule';
import { MakanBbmModule } from './components/modules/MakanBbmModule';
import { MaterialModule } from './components/modules/MaterialModule';
import { PayrollModule } from './components/modules/PayrollModule';
import { PengaturanAbsensiModule } from './components/modules/PengaturanAbsensiModule';
import { PengeluaranModule } from './components/modules/PengeluaranModule';
import { PiutangModule } from './components/modules/PiutangModule';
import { ProyekModule } from './components/modules/ProyekModule';
import { RotasiMandorModule } from './components/modules/RotasiMandorModule';
import { apiFetch } from './lib/api';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { buildFleetAlerts } from './utils/fleetMaintenance';
import { showOsNotification } from './utils/pushNotifications';
import {
  DAILY_FIELD_ROLE_LABELS,
  DEFAULT_ROLE_PERMISSIONS,
  isDirectorRole,
  isFieldWorkerRole,
  isFleetAlertRecipient,
  isFullAccessRole,
  isGlobalViewerRole,
  normalizeDailyFieldRole,
  normalizeRole,
  type AppDataset,
  type ModuleId,
  type UserProfile,
  type UserRole,
} from './types';
import { resolveEffectiveDailyRole } from './utils/dailyRole';

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard & Laporan', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'proyek', label: 'Proyek & Sub-Pekerjaan', shortLabel: 'Proyek', icon: Briefcase },
  { id: 'arus_kas', label: 'Arus Kas Rekening', shortLabel: 'Arus Kas', icon: Wallet },
  { id: 'pengeluaran', label: 'Pengeluaran & Approval', shortLabel: 'Pengeluaran', icon: FileText },
  { id: 'makan_bbm', label: 'Uang Makan & BBM', shortLabel: 'Makan/BBM', icon: Fuel },
  { id: 'material', label: 'Material Jaringan', shortLabel: 'Material', icon: Package },
  { id: 'gudang_pengajuan', label: 'Pengajuan & Beli Alat', shortLabel: 'Beli Alat', icon: PackagePlus },
  { id: 'inventaris_fasilitas', label: 'Inventaris & Fasilitas', shortLabel: 'Inventaris', icon: ClipboardCheck },
  { id: 'rotasi_mandor', label: 'Rotasi Mandor (8 Org)', shortLabel: 'Rotasi', icon: RefreshCcw },
  { id: 'laporan_laden', label: 'Laporan Progres Laden', shortLabel: 'Laden', icon: ClipboardList },
  { id: 'armada', label: 'Armada & Alat Kerja', shortLabel: 'Armada', icon: Car },
  { id: 'driver_armada', label: 'Driver & 12 Armada H-7', shortLabel: 'Driver', icon: Truck },
  { id: 'payroll', label: 'Gaji & Karyawan', shortLabel: 'Payroll', icon: Users },
  { id: 'absensi_karyawan', label: 'Absensi Karyawan', shortLabel: 'Absensi', icon: CalendarCheck },
  { id: 'piutang', label: 'Piutang & Tempo', shortLabel: 'Piutang', icon: Receipt },
  { id: 'dashboard_karyawan', label: 'Dashboard Karyawan', shortLabel: 'Absen', icon: UserCheck },
  { id: 'kelola_pengguna', label: 'Kelola Pengguna & RBAC', shortLabel: 'Pengguna', icon: Shield },
  { id: 'pengaturan_absensi', label: 'Pengaturan Absensi & Geofencing', shortLabel: 'Geofence', icon: MapPin },
];

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [rolePermissions, setRolePermissions] = useState<Record<UserRole, ModuleId[]>>(
    DEFAULT_ROLE_PERMISSIONS
  );
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [data, setData] = useState<AppDataset | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const lastSyncAtRef = useRef<number>(0);

  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const [showLaunchSplash, setShowLaunchSplash] = useState(true);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    window.clearTimeout(toastTimerRef.current);
    setToast({ msg, type });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);
  const [splashFadingOut, setSplashFadingOut] = useState(false);
  const [splitPhase, setSplitPhase] = useState<SplitTransitionPhase>('idle');
  const [isDataReady, setIsDataReady] = useState(false);
  const prepStartedAtRef = useRef<number>(0);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  useEffect(() => {
    const updateViewport = () => setIsDesktopViewport(window.innerWidth >= 768);
    window.addEventListener('resize', updateViewport, { passive: true });
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    const handleQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const dailyRoleState = useMemo(() => {
    if (!user || !isFieldWorkerRole(user.role)) return null;
    return resolveEffectiveDailyRole(user, data?.rotasi_mandor, data?.pekerja_lapangan);
  }, [user, data?.rotasi_mandor, data?.pekerja_lapangan]);

  const effectiveDailyRole = dailyRoleState?.role;
  const prevDailyRoleRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user || !isFieldWorkerRole(user.role) || !effectiveDailyRole) {
      prevDailyRoleRef.current = null;
      return;
    }
    if (prevDailyRoleRef.current && prevDailyRoleRef.current !== effectiveDailyRole) {
      showToast(
        `Peran tugas hari ini diperbarui menjadi ${DAILY_FIELD_ROLE_LABELS[effectiveDailyRole]}.`,
        'success'
      );
    }
    prevDailyRoleRef.current = effectiveDailyRole;
  }, [user, effectiveDailyRole, showToast]);

  const allowedNavItems = useMemo(() => {
    if (!user) return [];
    if (isFullAccessRole(user.role)) {
      return NAV_ITEMS.filter((item) => item.id !== 'dashboard_karyawan');
    }
    // Pekerja lapangan: fitur dasar Absensi, Uang Makan & Gaji Bulanan selalu aktif,
    // sementara tab tambahan mengikuti field peran_hari_ini secara dinamis & real-time.
    if (isFieldWorkerRole(user.role)) {
      const activeRole = effectiveDailyRole || user.role;
      const baseItem = NAV_ITEMS.find((i) => i.id === 'dashboard_karyawan');
      const items: NavItem[] = baseItem
        ? [{ ...baseItem, label: 'Absensi, Makan & Gaji', shortLabel: 'Absen' }]
        : [];
      if (activeRole === 'mandor') {
        const timItem = NAV_ITEMS.find((i) => i.id === 'rotasi_mandor');
        const lapItem = NAV_ITEMS.find((i) => i.id === 'laporan_laden');
        if (timItem) items.push({ ...timItem, label: 'Kelola Tim (8 Orang)', shortLabel: 'Tim 8 Org' });
        if (lapItem) items.push({ ...lapItem, label: 'Laporan Mandor', shortLabel: 'Laporan' });
      } else if (activeRole === 'laden') {
        const lapItem = NAV_ITEMS.find((i) => i.id === 'laporan_laden');
        if (lapItem) {
          items.push({ ...lapItem, label: 'Laporan Progres Proyek', shortLabel: 'Progres' });
        }
      } else if (activeRole === 'driver') {
        const drvItem = NAV_ITEMS.find((i) => i.id === 'driver_armada');
        if (drvItem) {
          items.push({ ...drvItem, label: 'Armada & Oli/Ban/Crane', shortLabel: 'Armada' });
        }
      }
      return items;
    }

    const allowed = rolePermissions[user.role] || DEFAULT_ROLE_PERMISSIONS[user.role];
    return NAV_ITEMS.filter(
      (item) =>
        item.id !== 'kelola_pengguna' &&
        item.id !== 'pengaturan_absensi' &&
        (allowed.includes(item.id) ||
          (isDirectorRole(user.role) && item.id === 'absensi_karyawan'))
    );
  }, [user, rolePermissions, effectiveDailyRole]);

  useEffect(() => {
    if (!user || allowedNavItems.length === 0) return;
    if (!allowedNavItems.some((item) => item.id === activeModule)) {
      setActiveModule(allowedNavItems[0].id);
    }
  }, [user, allowedNavItems, activeModule]);

  const fetchData = useCallback(async (authToken: string) => {
    lastSyncAtRef.current = Date.now();
    setLoadingData(true);
    window.dispatchEvent(new CustomEvent('ptsmsi-sync-state', { detail: { loading: true } }));
    setDataError(null);
    try {
      const dataset = await apiFetch<AppDataset>('/api/data', { token: authToken });
      setData(dataset);
      if (dataset.role_permissions) {
        setRolePermissions(dataset.role_permissions);
      }
      if (!isSupabaseConfigured) {
        try {
          localStorage.setItem('ptsmsi_operational_data', JSON.stringify(dataset));
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch (err) {
      setDataError((err as Error).message);
    } finally {
      setLoadingData(false);
      setIsDataReady(true);
      window.dispatchEvent(new CustomEvent('ptsmsi-sync-state', { detail: { loading: false } }));
    }
  }, []);

  const handleAuthenticated = useCallback(
    (
      newToken: string,
      newUser: UserProfile,
      serverPermissions?: Record<UserRole, ModuleId[]>
    ) => {
      const effectivePermissions = serverPermissions || DEFAULT_ROLE_PERMISSIONS;
      setRolePermissions(effectivePermissions);
      const safeRole = normalizeRole(newUser.role);
      const safeUser: UserProfile = { ...newUser, role: safeRole };
      setToken(newToken);
      setUser(safeUser);
      if (isGlobalViewerRole(safeRole)) {
        setActiveModule('dashboard');
      } else if (isFieldWorkerRole(safeRole)) {
        const chosenRole = normalizeDailyFieldRole(safeUser.peran_hari_ini) || safeRole;
        if (chosenRole === 'driver') {
          setActiveModule('driver_armada');
        } else if (chosenRole === 'laden') {
          setActiveModule('laporan_laden');
        } else if (chosenRole === 'mandor') {
          setActiveModule('rotasi_mandor');
        } else {
          setActiveModule('dashboard_karyawan');
        }
      } else if (safeRole === 'kepala_mandor') {
        setActiveModule('rotasi_mandor');
      } else {
        const allowed = (
          effectivePermissions[safeRole] || DEFAULT_ROLE_PERMISSIONS[safeRole]
        ).filter((id) => id !== 'kelola_pengguna' && id !== 'pengaturan_absensi');
        setActiveModule(allowed[0] || 'dashboard');
      }
      setIsDesktopViewport(typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
      setIsDataReady(false);
      prepStartedAtRef.current = performance.now();
      setSplitPhase('preparing');
    },
    []
  );

  const handleSplitComplete = useCallback(() => {
    setSplitPhase('idle');
  }, []);

  // Tahan tirai login sampai sinkronisasi data selesai (isDataReady === true),
  // lalu tunggu 2 frame requestAnimationFrame agar seluruh DOM/layout Dashboard Utama stabil sebelum terbelah.
  useEffect(() => {
    if (splitPhase !== 'preparing' || !isDataReady) return;

    const elapsed = performance.now() - prepStartedAtRef.current;
    const remainingMs = Math.max(0, SPLIT_MIN_PREP_MS - elapsed);

    let raf1 = 0;
    let raf2 = 0;
    const timer = window.setTimeout(() => {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setSplitPhase('splitting');
        });
      });
    }, remainingMs);

    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [splitPhase, isDataReady]);

  useEffect(() => {
    const handleOnline = () => {
      if (token && user) {
        fetchData(token);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [token, user, fetchData]);

  useEffect(() => {
    if (token && user) {
      fetchData(token);
    }
  }, [token, user, fetchData]);

  // Auto-Sync saat pengguna membuka kembali tab/PWA di HP atau Laptop, serta tombol Sinkron header
  useEffect(() => {
    if (!token || !user) return;
    const triggerFocusSync = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastSyncAtRef.current < 1500) return;
      fetchData(token);
    };
    const triggerManualSync = () => {
      fetchData(token);
    };
    window.addEventListener('focus', triggerFocusSync);
    document.addEventListener('visibilitychange', triggerFocusSync);
    window.addEventListener('ptsmsi-sync-request', triggerManualSync);
    return () => {
      window.removeEventListener('focus', triggerFocusSync);
      document.removeEventListener('visibilitychange', triggerFocusSync);
      window.removeEventListener('ptsmsi-sync-request', triggerManualSync);
    };
  }, [token, user, fetchData]);

  // Sinkronisasi Real-Time antar perangkat via Supabase Realtime
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client || !token || !user) return;
    let timer: number | undefined;
    const triggerRefresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        fetchData(token);
      }, 300);
    };

    const channel = client
      .channel('ptsmsi-cloud-sync')
      .on('postgres_changes', { event: '*', schema: 'public' }, triggerRefresh)
      .subscribe();

    const profilesChannel = client
      .channel('profiles-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, async () => {
        triggerRefresh();
        try {
          const { data: liveProfile } = await client
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle();
          if (liveProfile) {
            const nextStatus = String(liveProfile.status_akun || 'Aktif').trim().toLowerCase();
            if (nextStatus !== 'aktif') {
              setSplitPhase('idle');
              setIsDataReady(false);
              setToken(null);
              setUser(null);
              setData(null);
              return;
            }
            setUser((prev) =>
              prev
                ? {
                    ...prev,
                    email: String(liveProfile.email || prev.email),
                    nama_lengkap: String(liveProfile.nama_lengkap || prev.nama_lengkap),
                    role: normalizeRole(liveProfile.role || prev.role),
                    jabatan: String(liveProfile.jabatan || prev.jabatan),
                    peran_hari_ini:
                      normalizeDailyFieldRole(liveProfile.peran_hari_ini) || prev.peran_hari_ini,
                    status_akun: 'Aktif',
                  }
                : prev
            );
          }
        } catch {
          // Abaikan kesalahan refresh profil parsial
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rbac_settings' }, triggerRefresh)
      .subscribe();

    return () => {
      window.clearTimeout(timer);
      client.removeChannel(channel);
      client.removeChannel(profilesChannel);
    };
  }, [token, user, fetchData]);

  // Notifikasi Push OS otomatis untuk 3 Direktur saat ada peringatan H-7 Oli/Ban atau Crane Perlu Servis/Kritis
  useEffect(() => {
    if (!user || !data || !isFleetAlertRecipient(user.role)) return;
    const fleetAlerts = buildFleetAlerts(data.armada || []);
    for (const alert of fleetAlerts.slice(0, 3)) {
      void showOsNotification({
        title: alert.judul,
        body: alert.pesan,
        tag: alert.id,
      });
    }
  }, [user, data]);

  const combinedNotifications = useMemo(() => {
    if (!data) return [];
    const liveFleet = buildFleetAlerts(data.armada || []);
    const existingIds = new Set((data.notifikasi || []).map((n) => n.id));
    return [
      ...liveFleet.filter((a) => !existingIds.has(a.id)),
      ...(data.notifikasi || []),
    ];
  }, [data]);

  const handleLogout = () => {
    setSplitPhase('idle');
    setIsDataReady(false);
    setToken(null);
    setUser(null);
    setData(null);
  };

  const handleSelectModule = (modId: ModuleId) => {
    if (!user) return;
    if (!allowedNavItems.some((item) => item.id === modId)) return;
    setActiveModule(modId);
  };

  const quotaBanner = quotaExceeded ? (
    <div
      role="alert"
      className="bg-[#16181E] border-b border-amber-400/35 text-amber-200 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print"
    >
      Google Maps demo quota exceeded. To resolve, configure your own API key via Applet Secrets or{' '}
      <a
        href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
        target="_blank"
        rel="noopener noreferrer"
        className="underline font-bold text-white hover:text-slate-200"
      >
        view quota documentation
      </a>
      .
    </div>
  ) : null;

  if (!token || !user) {
    return (
      <>
        {quotaBanner}
        {showLaunchSplash && (
          <AppLaunchSplash
            onStartCrossFade={() => setSplashFadingOut(true)}
            onComplete={() => setShowLaunchSplash(false)}
          />
        )}
        <LoginPage
          onAuthenticated={handleAuthenticated}
          heroRevealReady={!showLaunchSplash || splashFadingOut}
        />
      </>
    );
  }

  const pendingUserCount = isFullAccessRole(user.role) ? data?.pending_user_count ?? 0 : 0;

  const dashboardScaleStyle: React.CSSProperties =
    splitPhase === 'preparing'
      ? {
          opacity: 1,
          visibility: 'visible',
          transform: 'scale(1.02) translateZ(0)',
          transformOrigin: 'center center',
          transition: 'none',
          willChange: 'transform',
          pointerEvents: 'none',
        }
      : splitPhase === 'splitting'
        ? {
            opacity: 1,
            visibility: 'visible',
            transform: 'scale(1) translateZ(0)',
            transformOrigin: 'center center',
            transition: `transform ${DASHBOARD_ZOOM_OUT_DURATION_MS}ms ${SPLIT_CURTAIN_EASING_CSS}`,
            willChange: 'transform',
            pointerEvents: 'none',
          }
        : {
            opacity: 1,
            visibility: 'visible',
            transform: 'none',
            willChange: 'auto',
            pointerEvents: 'auto',
          };

  return (
    <NotificationProvider role={user.role} notifications={combinedNotifications}>
    <BentoRevealContext.Provider value={true}>
      {quotaBanner}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-24 md:bottom-6 right-4 sm:right-6 z-[70] px-4 py-3 rounded-2xl border text-xs font-bold shadow-2xl max-w-sm ${
            toast.type === 'error'
              ? 'bg-rose-950 border-rose-500/60 text-rose-200'
              : 'bg-emerald-950 border-emerald-500/60 text-emerald-200'
          }`}
        >
          {toast.msg}
        </div>
      )}
      <PostLoginTransition
        phase={splitPhase}
        isDesktop={isDesktopViewport}
        onComplete={handleSplitComplete}
      />
      <div
        key="dashboard-stage"
        style={dashboardScaleStyle}
        className="relative z-10 min-h-screen bg-architectural-canvas text-[#F8FAFC] flex flex-col"
      >
        {/* Floating Vertical Pill Navbar (Desktop md+) & Floating Bottom Tab Bar (Mobile) */}
        <AppNavbar
          user={user}
          allowedNavItems={allowedNavItems}
          activeModule={activeModule}
          pendingUserCount={pendingUserCount}
          loadingData={loadingData}
          onSelectModule={handleSelectModule}
          onSyncData={() => fetchData(token)}
          onLogout={handleLogout}
          dailyRole={effectiveDailyRole}
        />

        {/* Main Content Area: FeatureHeader langsung menempel di paling atas halaman */}
        <div className="flex-1 flex flex-col">
        <main className="flex-1 md:pl-20 pb-24 md:pb-8">
          <div className="max-w-[1440px] mx-auto px-4 pt-[92px] pb-4 sm:px-6 md:pt-6 md:pb-6 space-y-6">

          {/* Error & Loading State */}
          {dataError && (
            <div className="silver-frame-3d">
              <div className="neu-surface p-4 border border-[#EF4444]/40 flex items-center gap-3 text-xs font-semibold text-[#EF4444]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{dataError}</span>
              </div>
            </div>
          )}

          {!data && loadingData ? (
            <div className="silver-frame-3d">
              <div className="neu-surface p-16 flex flex-col items-center justify-center gap-3 text-[#94A3B8]">
                <Loader2 className="w-7 h-7 animate-spin text-[#F8FAFC]" />
                <p className="text-sm font-semibold text-[#F8FAFC]">Memuat data operasional PT SMSI...</p>
              </div>
            </div>
          ) : data ? (
            <>
              {activeModule === 'dashboard' && (
                <DashboardModule
                  data={data}
                  user={user}
                  onNavigate={handleSelectModule}
                  token={token}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                />
              )}
              {activeModule === 'proyek' && (
                <ProyekModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                />
              )}
              {activeModule === 'arus_kas' && (
                <ArusKasModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                />
              )}
              {activeModule === 'pengeluaran' && (
                <PengeluaranModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                />
              )}
              {activeModule === 'makan_bbm' && (
                <MakanBbmModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                />
              )}
              {activeModule === 'material' && (
                <MaterialModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                />
              )}
              {activeModule === 'gudang_pengajuan' && (
                <GudangPengajuanModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                />
              )}
              {activeModule === 'inventaris_fasilitas' && (
                <InventarisFasilitasModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                />
              )}
              {activeModule === 'rotasi_mandor' && (
                <RotasiMandorModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                  effectiveDailyRole={effectiveDailyRole}
                />
              )}
              {activeModule === 'laporan_laden' && (
                <LaporanLadenModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                />
              )}
              {activeModule === 'armada' && (
                <ArmadaModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                />
              )}
              {activeModule === 'driver_armada' && (
                <DriverArmadaModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                />
              )}
              {activeModule === 'payroll' && (
                <PayrollModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                />
              )}
              {activeModule === 'absensi_karyawan' && (
                <AbsensiKaryawanModule
                  data={data}
                  user={user}
                  onRefresh={() => fetchData(token)}
                />
              )}
              {activeModule === 'piutang' && (
                <PiutangModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                />
              )}
              {activeModule === 'dashboard_karyawan' && (
                <DashboardKaryawanModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onUserUpdated={(updated) => setUser(updated)}
                  effectiveDailyRole={effectiveDailyRole}
                  dailyRoleEntry={dailyRoleState?.entry}
                  onNavigate={handleSelectModule}
                />
              )}
              {activeModule === 'kelola_pengguna' && isFullAccessRole(user.role) && (
                <KelolaPenggunaModule
                  token={token}
                  user={user}
                  currentUserId={user.id}
                  onRbacSaved={(updated) => setRolePermissions(updated)}
                  onUsersChanged={() => fetchData(token)}
                />
              )}
              {activeModule === 'pengaturan_absensi' && isFullAccessRole(user.role) && (
                <PengaturanAbsensiModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                />
              )}
            </>
          ) : null}
        </div>
        </main>
        </div>
      </div>
    </BentoRevealContext.Provider>
    </NotificationProvider>
  );
}
