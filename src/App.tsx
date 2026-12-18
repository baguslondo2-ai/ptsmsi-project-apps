import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Car,
  Cloud,
  FileText,
  Fuel,
  HardDrive,
  LayoutDashboard,
  Loader2,
  MapPin,
  Package,
  Receipt,
  RefreshCw,
  Shield,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { AppLaunchSplash } from './components/AppLaunchSplash';
import { AppNavbar, type NavItem } from './components/AppNavbar';
import { BentoRevealContext } from './components/BentoMotion';
import { CompanyLogo } from './components/CompanyLogo';
import { LoginPage } from './components/LoginPage';
import { ThemeToggleButton } from './components/ThemeToggleButton';
import {
  PostLoginTransition,
  measureNavbarLogoTarget,
  type LoginTransitionStage,
  type LogoFlightTarget,
} from './components/PostLoginTransition';
import { ArmadaModule } from './components/modules/ArmadaModule';
import { ArusKasModule } from './components/modules/ArusKasModule';
import { DashboardKaryawanModule } from './components/modules/DashboardKaryawanModule';
import { DashboardModule } from './components/modules/DashboardModule';
import { KelolaPenggunaModule } from './components/modules/KelolaPenggunaModule';
import { MakanBbmModule } from './components/modules/MakanBbmModule';
import { MaterialModule } from './components/modules/MaterialModule';
import { PayrollModule } from './components/modules/PayrollModule';
import { PengaturanAbsensiModule } from './components/modules/PengaturanAbsensiModule';
import { PengeluaranModule } from './components/modules/PengeluaranModule';
import { PiutangModule } from './components/modules/PiutangModule';
import { apiFetch } from './lib/api';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_LABELS,
  type AppDataset,
  type ModuleId,
  type UserProfile,
  type UserRole,
} from './types';

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard & Laporan', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'arus_kas', label: 'Arus Kas Rekening', shortLabel: 'Arus Kas', icon: Wallet },
  { id: 'pengeluaran', label: 'Pengeluaran & Approval', shortLabel: 'Pengeluaran', icon: FileText },
  { id: 'makan_bbm', label: 'Uang Makan & BBM', shortLabel: 'Makan/BBM', icon: Fuel },
  { id: 'material', label: 'Material Jaringan', shortLabel: 'Material', icon: Package },
  { id: 'armada', label: 'Armada & Alat Kerja', shortLabel: 'Armada', icon: Car },
  { id: 'payroll', label: 'Gaji & Karyawan', shortLabel: 'Payroll', icon: Users },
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
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const lastSyncAtRef = useRef<number>(0);

  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [showLaunchSplash, setShowLaunchSplash] = useState(true);
  const [splashFadingOut, setSplashFadingOut] = useState(false);
  const [transitionStage, setTransitionStage] = useState<LoginTransitionStage>('idle');
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [flightTarget, setFlightTarget] = useState<LogoFlightTarget>({
    deltaX: -520,
    deltaY: -180,
    originX: 50,
    originY: 180,
    scale: 0.42,
  });

  useEffect(() => {
    const updateViewport = () => setIsDesktopViewport(window.innerWidth >= 768);
    window.addEventListener('resize', updateViewport, { passive: true });
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  const maxRevealRadiusPx = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const dx = Math.max(flightTarget.originX, vw - flightTarget.originX);
    const dy = Math.max(flightTarget.originY, vh - flightTarget.originY);
    return Math.ceil(Math.hypot(dx, dy) * 1.15);
  }, [flightTarget.originX, flightTarget.originY]);

  useEffect(() => {
    const handleQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const allowedNavItems = useMemo(() => {
    if (!user) return [];
    if (user.role === 'admin_aplikasi') {
      return NAV_ITEMS.filter((item) => item.id !== 'dashboard_karyawan');
    }
    const allowed = rolePermissions[user.role] || DEFAULT_ROLE_PERMISSIONS[user.role];
    return NAV_ITEMS.filter(
      (item) =>
        item.id !== 'kelola_pengguna' &&
        item.id !== 'pengaturan_absensi' &&
        allowed.includes(item.id)
    );
  }, [user, rolePermissions]);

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
      setToken(newToken);
      setUser(newUser);
      if (newUser.role === 'admin_aplikasi') {
        setActiveModule('dashboard');
      } else {
        const allowed = (
          effectivePermissions[newUser.role] || DEFAULT_ROLE_PERMISSIONS[newUser.role]
        ).filter((id) => id !== 'kelola_pengguna' && id !== 'pengaturan_absensi');
        setActiveModule(allowed[0] || (newUser.role === 'karyawan' ? 'dashboard_karyawan' : 'pengeluaran'));
      }
      setIsDesktopViewport(typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
      setTransitionStage('curtain_in');
    },
    []
  );

  const handleAdvanceTransitionStage = useCallback((next: LoginTransitionStage) => {
    if (next === 'split_flight' && typeof window !== 'undefined' && window.innerWidth >= 768) {
      setFlightTarget(measureNavbarLogoTarget());
    }
    setTransitionStage(next);
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (token && user) {
        fetchData(token);
      }
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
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
              setTransitionStage('idle');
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
                    role: (liveProfile.role as UserRole) || prev.role,
                    jabatan: String(liveProfile.jabatan || prev.jabatan),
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

  const handleLogout = () => {
    setTransitionStage('idle');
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
      className="bg-amber-50 dark:bg-amber-950/90 border-b border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print backdrop-blur-md"
    >
      Google Maps demo quota exceeded. To resolve, configure your own API key via Applet Secrets or{' '}
      <a
        href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
        target="_blank"
        rel="noopener noreferrer"
        className="underline font-bold text-[#8B0000] dark:text-rose-300 hover:text-[#5C0000] dark:hover:text-rose-200"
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
        <motion.div
          initial={false}
          animate={
            showLaunchSplash && !splashFadingOut
              ? { opacity: 1, scale: 0.985 }
              : { opacity: 1, scale: 1 }
          }
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          style={{ willChange: showLaunchSplash ? 'transform' : 'auto' }}
        >
          <LoginPage onAuthenticated={handleAuthenticated} />
        </motion.div>
      </>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule);
  const pendingUserCount = user.role === 'admin_aplikasi' ? data?.pending_user_count ?? 0 : 0;

  const isPreReveal =
    transitionStage === 'curtain_in' ||
    transitionStage === 'loading_ring' ||
    transitionStage === 'split_flight';

  const hideNavbarDuringCurtain =
    transitionStage === 'curtain_in' || transitionStage === 'loading_ring';

  const isBentoRevealed = !isPreReveal;

  return (
    <BentoRevealContext.Provider value={isBentoRevealed}>
      {quotaBanner}
      <PostLoginTransition
        stage={transitionStage}
        target={flightTarget}
        isDesktop={isDesktopViewport}
        onAdvanceStage={handleAdvanceTransitionStage}
      />
      <div className="min-h-screen bg-architectural-canvas text-slate-900 dark:text-slate-50 flex flex-col">
        {/* Floating Vertical Pill Navbar (Desktop md+) & Floating Bottom Tab Bar (Mobile) */}
        <motion.div
          initial={false}
          animate={{ opacity: hideNavbarDuringCurtain ? 0 : 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          style={{
            willChange: transitionStage !== 'idle' ? 'opacity' : 'auto',
            pointerEvents: hideNavbarDuringCurtain ? 'none' : 'auto',
          }}
        >
          <AppNavbar
            user={user}
            allowedNavItems={allowedNavItems}
            activeModule={activeModule}
            pendingUserCount={pendingUserCount}
            loadingData={loadingData}
            onSelectModule={handleSelectModule}
            onSyncData={() => fetchData(token)}
            onLogout={handleLogout}
          />
        </motion.div>

        {/* Konten Dashboard Pre-Rendered + Desktop Circular Reveal / Mobile Direct Staggered Bento Cascade */}
        <motion.div
          className="flex-1 flex flex-col"
          initial={false}
          animate={
            !isDesktopViewport
              ? hideNavbarDuringCurtain
                ? { opacity: 0, scale: 0.99, clipPath: 'none' }
                : { opacity: 1, scale: 1, clipPath: 'none' }
              : isPreReveal
                ? {
                    clipPath: `circle(24px at ${flightTarget.originX}px ${flightTarget.originY}px)`,
                    opacity: 0,
                    scale: 0.985,
                  }
                : transitionStage === 'circle_reveal'
                  ? {
                      clipPath: `circle(${maxRevealRadiusPx}px at ${flightTarget.originX}px ${flightTarget.originY}px)`,
                      opacity: 1,
                      scale: 1,
                    }
                  : {
                      clipPath: 'none',
                      opacity: 1,
                      scale: 1,
                    }
          }
          transition={
            !isDesktopViewport
              ? { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
              : transitionStage === 'circle_reveal'
                ? {
                    clipPath: { duration: 0.78, ease: [0.22, 1, 0.36, 1] },
                    scale: { duration: 0.78, ease: [0.22, 1, 0.36, 1] },
                    opacity: { duration: 0.28, ease: 'easeOut' },
                  }
                : { duration: 0 }
          }
          style={
            {
              '--logo-x': `${flightTarget.originX}px`,
              '--logo-y': `${flightTarget.originY}px`,
              transformOrigin: isDesktopViewport
                ? `${flightTarget.originX}px ${flightTarget.originY}px`
                : 'center center',
              willChange: transitionStage !== 'idle' ? 'transform, clip-path, opacity' : 'auto',
              pointerEvents: isPreReveal ? 'none' : 'auto',
            } as React.CSSProperties
          }
        >
        {/* Mobile Compact Top Header (<= 52px) */}
        <header className="md:hidden sticky top-0 z-30 h-13 bg-[#EAEFF5]/95 dark:bg-[#14040C]/92 backdrop-blur-md border-b border-[#CBD5E1] dark:border-rose-900/45 px-4 flex items-center justify-between gap-2 no-print transition-colors duration-300">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1 rounded-xl bg-gradient-to-br from-[#7A0000] to-[#4A0000] dark:from-[#C50337] dark:to-[#3A0212] shadow-sm shrink-0">
              <div className="bg-[#F8FAFC] rounded-lg p-0.5 border border-[#CBD5E1]">
                <CompanyLogo size="sm" className="!h-7 !w-7" />
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                {currentNav?.shortLabel || 'PT SMSI'}
              </p>
              <p className="text-[10px] font-semibold text-[#8B0000] dark:text-rose-300 truncate">
                {user.nama_lengkap} · {ROLE_LABELS[user.role]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border ${
                isSupabaseConfigured && isOnline
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/40'
                  : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/40'
              }`}
              title={
                isSupabaseConfigured && isOnline
                  ? 'Tersinkronisasi langsung dengan database Supabase Cloud'
                  : 'Berjalan menggunakan penyimpanan lokal perangkat'
              }
            >
              {isSupabaseConfigured && isOnline ? (
                <>
                  <Cloud className="w-3 h-3 shrink-0" />
                  <span className="hidden xs:inline">Cloud</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3 h-3 shrink-0" />
                  <span className="hidden xs:inline">Lokal</span>
                </>
              )}
            </span>
            <ThemeToggleButton compact showLabel={false} />
            <button
              type="button"
              onClick={() => fetchData(token)}
              disabled={loadingData}
              className="btn-neu min-h-[38px] px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              aria-label="Sinkronkan Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#8B0000] dark:text-rose-400 ${loadingData ? 'animate-spin' : ''}`} />
              <span>Sinkron</span>
            </button>
          </div>
        </header>

        {/* Main Content Area (Expansive width on desktop, pb-24 on mobile for floating capsule) */}
        <main className="flex-1 md:pl-24 pb-24 md:pb-8">
          <div className="max-w-[1440px] mx-auto p-4 sm:p-6 space-y-6">
            {/* Desktop Top Context Strip */}
            <div className="hidden md:flex items-center justify-between gap-4 no-print">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-300">
                  PT Sentosa Makmur Sejahtera Indonesia (PT SMSI) ·{' '}
                  <span className="font-semibold text-slate-700 dark:text-slate-50">{currentNav?.label}</span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 hidden sm:inline">
                  {user.nama_lengkap} ·{' '}
                  <span className="text-[#8B0000] dark:text-rose-300 font-bold">{ROLE_LABELS[user.role]}</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                    isSupabaseConfigured && isOnline
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/40'
                      : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/40'
                  }`}
                  title={
                    isSupabaseConfigured && isOnline
                      ? 'Tersinkronisasi langsung dengan database Supabase Cloud'
                      : 'Berjalan menggunakan penyimpanan lokal perangkat'
                  }
                >
                  {isSupabaseConfigured && isOnline ? (
                    <>
                      <Cloud className="w-3.5 h-3.5 shrink-0" />
                      <span>Cloud Sync Aktif</span>
                    </>
                  ) : (
                    <>
                      <HardDrive className="w-3.5 h-3.5 shrink-0" />
                      <span>Mode Lokal</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => fetchData(token)}
                  disabled={loadingData}
                  className="btn-neu px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                  <span>Sinkronkan Data</span>
                </button>
              </div>
            </div>

          {/* Error & Loading State */}
          {dataError && (
            <div className="neu-surface p-4 border border-red-300 dark:border-rose-500/50 flex items-center gap-3 text-xs font-semibold text-red-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{dataError}</span>
            </div>
          )}

          {!data && loadingData ? (
            <div className="neu-surface p-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-300">
              <Loader2 className="w-7 h-7 animate-spin text-[#8B0000] dark:text-rose-400" />
              <p className="text-sm font-semibold">Memuat data operasional PT SMSI...</p>
            </div>
          ) : data ? (
            <>
              {activeModule === 'dashboard' && (
                <DashboardModule
                  data={data}
                  user={user}
                  onNavigate={handleSelectModule}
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
              {activeModule === 'armada' && (
                <ArmadaModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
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
                />
              )}
              {activeModule === 'kelola_pengguna' && user.role === 'admin_aplikasi' && (
                <KelolaPenggunaModule
                  token={token}
                  user={user}
                  currentUserId={user.id}
                  onRbacSaved={(updated) => setRolePermissions(updated)}
                  onUsersChanged={() => fetchData(token)}
                />
              )}
              {activeModule === 'pengaturan_absensi' && user.role === 'admin_aplikasi' && (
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
        </motion.div>
      </div>
    </BentoRevealContext.Provider>
  );
}
