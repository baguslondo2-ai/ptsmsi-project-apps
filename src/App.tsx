import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  Car,
  FileText,
  Fuel,
  LayoutDashboard,
  Loader2,
  MapPin,
  Package,
  Receipt,
  Shield,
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
import { AbsensiKaryawanModule } from './components/modules/AbsensiKaryawanModule';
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
  const [showLaunchSplash, setShowLaunchSplash] = useState(true);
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
        (allowed.includes(item.id) ||
          (user.role === 'direktur' && item.id === 'absensi_karyawan'))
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
      className="bg-[#16181E]/95 border-b border-amber-400/35 text-amber-200 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print backdrop-blur-md"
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

  const pendingUserCount = user.role === 'admin_aplikasi' ? data?.pending_user_count ?? 0 : 0;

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
    <BentoRevealContext.Provider value={true}>
      {quotaBanner}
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
        />

        {/* Main Content Area: FeatureHeader langsung menempel di paling atas halaman */}
        <div className="flex-1 flex flex-col">
        <main className="flex-1 md:pl-24 pb-24 md:pb-8">
          <div className="max-w-[1440px] mx-auto p-4 sm:p-6 space-y-6">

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
        </div>
      </div>
    </BentoRevealContext.Provider>
  );
}
