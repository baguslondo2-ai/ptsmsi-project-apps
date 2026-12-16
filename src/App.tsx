import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Car,
  FileText,
  Fuel,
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
import { AppNavbar, type NavItem } from './components/AppNavbar';
import { CompanyLogo } from './components/CompanyLogo';
import { LoginPage } from './components/LoginPage';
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

  const [quotaExceeded, setQuotaExceeded] = useState(false);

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
    setLoadingData(true);
    setDataError(null);
    try {
      const dataset = await apiFetch<AppDataset>('/api/data', { token: authToken });
      setData(dataset);
      if (dataset.role_permissions) {
        setRolePermissions(dataset.role_permissions);
      }
      try {
        localStorage.setItem('ptsmsi_operational_data', JSON.stringify(dataset));
      } catch {
        // Ignore storage quota errors
      }
    } catch (err) {
      setDataError((err as Error).message);
    } finally {
      setLoadingData(false);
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
    },
    []
  );

  useEffect(() => {
    if (token && user) {
      fetchData(token);
    }
  }, [token, user, fetchData]);

  const handleLogout = () => {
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
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print"
    >
      Google Maps demo quota exceeded. To resolve, configure your own API key via Applet Secrets or{' '}
      <a
        href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
        target="_blank"
        rel="noopener noreferrer"
        className="underline font-bold text-[#8B0000] hover:text-[#5C0000]"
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
        <LoginPage onAuthenticated={handleAuthenticated} />
      </>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule);
  const pendingUserCount = user.role === 'admin_aplikasi' ? data?.pending_user_count ?? 0 : 0;

  return (
    <>
      {quotaBanner}
      <div className="min-h-screen bg-[#ECEFF4] text-slate-900 flex flex-col">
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

        {/* Mobile Compact Top Header (<= 52px) */}
        <header className="md:hidden sticky top-0 z-30 h-13 bg-[#ECEFF4]/95 backdrop-blur-md border-b border-slate-300/60 px-4 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1 rounded-xl bg-gradient-to-br from-[#8B0000] to-[#5C0000] shadow-sm shrink-0">
              <div className="bg-[#F4F6FA] rounded-lg p-0.5">
                <CompanyLogo size="sm" className="!h-7 !w-7" />
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-900 truncate">
                {currentNav?.shortLabel || 'PT SMSI'}
              </p>
              <p className="text-[10px] font-semibold text-[#8B0000] truncate">
                {user.nama_lengkap} · {ROLE_LABELS[user.role]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fetchData(token)}
            disabled={loadingData}
            className="btn-neu min-h-[38px] px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            aria-label="Sinkronkan Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#8B0000] ${loadingData ? 'animate-spin' : ''}`} />
            <span>Sinkron</span>
          </button>
        </header>

        {/* Main Content Area (Expansive width on desktop, pb-24 on mobile for floating capsule) */}
        <main className="flex-1 md:pl-24 pb-24 md:pb-8">
          <div className="max-w-[1440px] mx-auto p-4 sm:p-6 space-y-6">
            {/* Desktop Top Context Strip */}
            <div className="hidden md:flex items-center justify-between gap-4 no-print">
              <div>
                <p className="text-xs text-slate-500">
                  PT SMSI · <span className="font-semibold text-slate-700">{currentNav?.label}</span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-600 hidden sm:inline">
                  {user.nama_lengkap} ·{' '}
                  <span className="text-[#8B0000] font-bold">{ROLE_LABELS[user.role]}</span>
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
            <div className="neu-surface p-4 border border-red-300 flex items-center gap-3 text-xs font-semibold text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{dataError}</span>
            </div>
          )}

          {!data && loadingData ? (
            <div className="neu-surface p-16 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-[#8B0000]" />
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
      </div>
    </>
  );
}
