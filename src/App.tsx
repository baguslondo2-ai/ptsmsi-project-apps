import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  MapPin,
  Package,
  Receipt,
  Shield,
  Sliders,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { AppNavbar, type NavItem } from './components/AppNavbar';
import { BentoRevealContext } from './components/BentoMotion';
import { LoginPage } from './components/LoginPage';
import {
  PostLoginTransition,
  SPLIT_PRIORITY_TIMEOUT_MS,
  type SplitTransitionPhase,
} from './components/PostLoginTransition';
import { NotificationProvider } from './context/NotificationContext';
import { getDynamicIcon } from './components/dynamic/DynamicIcon';
import { DynamicConfigProvider, useDynamicConfig } from './context/DynamicConfigContext';
import { GlobalSupabaseSyncProvider } from './context/DataContext';
import { apiFetch } from './lib/api';

const DriverArmadaGate = lazy(() =>
  import('./components/DriverArmadaGate').then((m) => ({ default: m.DriverArmadaGate }))
);
const ArmadaPerawatanModule = lazy(() =>
  import('./components/modules/ArmadaPerawatanModule').then((m) => ({
    default: m.ArmadaPerawatanModule,
  }))
);
const ArusKasModule = lazy(() =>
  import('./components/modules/ArusKasModule').then((m) => ({ default: m.ArusKasModule }))
);
const DashboardKaryawanModule = lazy(() =>
  import('./components/modules/DashboardKaryawanModule').then((m) => ({
    default: m.DashboardKaryawanModule,
  }))
);
const DashboardModule = lazy(() =>
  import('./components/modules/DashboardModule').then((m) => ({ default: m.DashboardModule }))
);
const GajiMakanBbmModule = lazy(() =>
  import('./components/modules/GajiMakanBbmModule').then((m) => ({
    default: m.GajiMakanBbmModule,
  }))
);
const GudangFasilitasModule = lazy(() =>
  import('./components/modules/GudangFasilitasModule').then((m) => ({
    default: m.GudangFasilitasModule,
  }))
);
const GudangPengajuanModule = lazy(() =>
  import('./components/modules/GudangPengajuanModule').then((m) => ({
    default: m.GudangPengajuanModule,
  }))
);
const KelolaPenggunaModule = lazy(() =>
  import('./components/modules/KelolaPenggunaModule').then((m) => ({
    default: m.KelolaPenggunaModule,
  }))
);
const PengaturanAbsensiModule = lazy(() =>
  import('./components/modules/PengaturanAbsensiModule').then((m) => ({
    default: m.PengaturanAbsensiModule,
  }))
);
const PengeluaranModule = lazy(() =>
  import('./components/modules/PengeluaranModule').then((m) => ({
    default: m.PengeluaranModule,
  }))
);
const PiutangModule = lazy(() =>
  import('./components/modules/PiutangModule').then((m) => ({ default: m.PiutangModule }))
);
const PersiapanKeberangkatanModule = lazy(() =>
  import('./components/modules/PersiapanKeberangkatanModule').then((m) => ({
    default: m.PersiapanKeberangkatanModule,
  }))
);
const ProgresPekerjaanModule = lazy(() =>
  import('./components/modules/ProgresPekerjaanModule').then((m) => ({
    default: m.ProgresPekerjaanModule,
  }))
);
const ProyekModule = lazy(() =>
  import('./components/modules/ProyekModule').then((m) => ({ default: m.ProyekModule }))
);
const SystemBuilderModule = lazy(() =>
  import('./components/modules/SystemBuilderModule').then((m) => ({
    default: m.SystemBuilderModule,
  }))
);
const TimAbsensiModule = lazy(() =>
  import('./components/modules/TimAbsensiModule').then((m) => ({ default: m.TimAbsensiModule }))
);
const DynamicWidgetRenderer = lazy(() =>
  import('./components/dynamic/DynamicWidgetRenderer').then((m) => ({
    default: m.DynamicWidgetRenderer,
  }))
);

const ModuleChunkFallback: React.FC = () => (
  <div className="space-y-4 animate-pulse" aria-label="Memuat modul ruang kerja">
    <div className="dark-metallic-card p-5 rounded-3xl flex items-center justify-between gap-4">
      <div className="space-y-2 flex-1">
        <div className="h-5 w-44 max-w-full rounded-lg bg-white/10" />
        <div className="h-3 w-64 max-w-full rounded-md bg-white/5" />
      </div>
      <div className="h-9 w-24 rounded-xl bg-white/10 shrink-0" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="dark-metallic-card p-5 rounded-2xl h-36 bg-white/5" />
      <div className="dark-metallic-card p-5 rounded-2xl h-36 bg-white/5" />
    </div>
  </div>
);
import {
  clearActiveMemoryUser,
  createEmptyAppDataset,
  setActiveMemoryUser,
} from './lib/supabaseData';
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
import { getTodayWibDateStr, resolveEffectiveDailyRole } from './utils/dailyRole';

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard & Laporan', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'proyek', label: 'Penambahan Pekerjaan', shortLabel: 'Pekerjaan', icon: Briefcase },
  { id: 'progres_pekerjaan', label: 'Progres Pekerjaan', shortLabel: 'Progres', icon: TrendingUp },
  { id: 'persiapan_keberangkatan', label: 'Persiapan Keberangkatan', shortLabel: 'Berangkat', icon: ClipboardCheck },
  { id: 'arus_kas', label: 'Arus Kas Rekening', shortLabel: 'Arus Kas', icon: Wallet },
  { id: 'pengeluaran', label: 'Pengeluaran', shortLabel: 'Pengeluaran', icon: FileText },
  { id: 'material', label: 'Gudang & Fasilitas', shortLabel: 'Gudang', icon: Package },
  { id: 'gudang_pengajuan', label: 'Pengajuan', shortLabel: 'Pengajuan', icon: CheckCircle2 },
  { id: 'rotasi_mandor', label: 'Tim & Absensi', shortLabel: 'Tim/Absen', icon: Users },
  { id: 'driver_armada', label: 'Armada & Perawatan', shortLabel: 'Armada', icon: Truck },
  { id: 'payroll', label: 'Gaji, Makan & BBM', shortLabel: 'Gaji/BBM', icon: Users },
  { id: 'piutang', label: 'Piutang & Tempo', shortLabel: 'Piutang', icon: Receipt },
  { id: 'dashboard_karyawan', label: 'Dashboard Karyawan', shortLabel: 'Absen', icon: UserCheck },
  { id: 'kelola_pengguna', label: 'Kelola Pengguna & RBAC', shortLabel: 'Pengguna', icon: Shield },
  { id: 'pengaturan_absensi', label: 'Pengaturan Absensi & Geofencing', shortLabel: 'Geofence', icon: MapPin },
  { id: 'system_builder', label: 'System & UI Builder', shortLabel: 'Builder', icon: Sliders },
];

const DynamicNavbarBridge: React.FC<{
  user: UserProfile;
  baseAllowedNavItems: NavItem[];
  activeModule: ModuleId;
  pendingUserCount: number;
  loadingData: boolean;
  onSelectModule: (id: ModuleId) => void;
  onSyncData: () => void;
  onLogout: () => void;
  dailyRole?: ReturnType<typeof normalizeDailyFieldRole>;
}> = (props) => {
  const { config } = useDynamicConfig();
  const effectiveItems = useMemo<NavItem[]>(() => {
    const overrides = config.roleMenus[props.user.role];
    if (!overrides || overrides.length === 0) return props.baseAllowedNavItems;
    const baseById = new Map(props.baseAllowedNavItems.map((i) => [i.id as string, i]));
    const result: NavItem[] = [];
    const sorted = [...overrides].sort((a, b) => a.order - b.order);
    for (const ov of sorted) {
      if (ov.hidden) continue;
      if (ov.id === 'system_builder' && props.user.role !== 'admin_aplikasi') continue;
      if (
        (props.user.role === 'mandor' || props.dailyRole === 'mandor') &&
        ov.id !== 'progres_pekerjaan' &&
        ov.id !== 'dashboard_karyawan'
      ) {
        continue;
      }
      const base = baseById.get(ov.id);
      if (base) {
        result.push({
          ...base,
          label: ov.label || base.label,
          shortLabel: ov.shortLabel || base.shortLabel,
          icon: ov.icon ? getDynamicIcon(ov.icon) : base.icon,
        });
      } else if (ov.isCustom) {
        result.push({
          id: ov.id as ModuleId,
          label: ov.label,
          shortLabel: ov.shortLabel || ov.label.slice(0, 10),
          icon: getDynamicIcon(ov.icon),
        });
      }
    }
    // Pastikan Admin Aplikasi selalu tetap punya akses ke System & UI Builder & Kelola Pengguna
    if (props.user.role === 'admin_aplikasi') {
      for (const criticalId of ['system_builder', 'kelola_pengguna'] as const) {
        if (!result.some((r) => r.id === criticalId)) {
          const base = baseById.get(criticalId);
          if (base) result.push(base);
        }
      }
    }
    return result.length > 0 ? result : props.baseAllowedNavItems;
  }, [config.roleMenus, props.user.role, props.dailyRole, props.baseAllowedNavItems]);

  return (
    <AppNavbar
      user={props.user}
      allowedNavItems={effectiveItems}
      activeModule={props.activeModule}
      pendingUserCount={props.pendingUserCount}
      loadingData={props.loadingData}
      onSelectModule={props.onSelectModule}
      onSyncData={props.onSyncData}
      onLogout={props.onLogout}
      dailyRole={props.dailyRole}
    />
  );
};

const DynamicWidgetsSlot: React.FC<{
  user: UserProfile;
  data: AppDataset;
  activeModule: ModuleId;
  onNavigate: (id: ModuleId) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  builtInModuleIds: Set<string>;
}> = ({ user, data, activeModule, onNavigate, onNotify, builtInModuleIds }) => {
  const { config, getWidgetsForTab } = useDynamicConfig();
  const widgets = getWidgetsForTab(user.role, activeModule);
  const isBuiltIn = builtInModuleIds.has(activeModule);
  const customTabMeta = (config.roleMenus[user.role] || []).find((t) => t.id === activeModule);

  if (isBuiltIn && widgets.length === 0) return null;

  return (
    <DynamicWidgetRenderer
      widgets={widgets}
      user={user}
      data={data}
      tabId={activeModule}
      onNavigate={onNavigate}
      onNotify={onNotify}
      isCustomTab={!isBuiltIn}
      tabTitle={customTabMeta?.label}
    />
  );
};

const BUILT_IN_MODULE_IDS = new Set<string>(NAV_ITEMS.map((n) => n.id));

const DashboardMountObserver: React.FC<{
  active: boolean;
  onMounted: () => void;
}> = ({ active, onMounted }) => {
  useEffect(() => {
    if (active) {
      onMounted();
    }
  }, [active, onMounted]);
  return null;
};

function normalizeRolePermissions(
  raw?: Record<UserRole, ModuleId[]>
): Record<UserRole, ModuleId[]> {
  if (!raw) return DEFAULT_ROLE_PERMISSIONS;
  const result = { ...DEFAULT_ROLE_PERMISSIONS };
  for (const roleKey of Object.keys(raw) as UserRole[]) {
    const list = Array.isArray(raw[roleKey]) ? raw[roleKey] : [];
    const normalized = Array.from(
      new Set(
        list.map((mod) => {
          const s = mod as string;
          if (s === 'inventaris_fasilitas') return 'material' as ModuleId;
          if (s === 'absensi_karyawan') return 'rotasi_mandor' as ModuleId;
          if (s === 'armada') return 'driver_armada' as ModuleId;
          if (s === 'makan_bbm') return 'payroll' as ModuleId;
          if (s === 'laporan_laden') return 'proyek' as ModuleId;
          return mod;
        })
      )
    );
    if (roleKey === 'mandor') {
      result[roleKey] = ['progres_pekerjaan', 'dashboard_karyawan'];
      continue;
    }
    if (normalized.includes('proyek') && !normalized.includes('progres_pekerjaan')) {
      const idx = normalized.indexOf('proyek');
      normalized.splice(idx + 1, 0, 'progres_pekerjaan');
    }
    if (
      ['admin_aplikasi', 'admin_kantor', 'direktur_utama', 'manager_teknik', 'staf_teknik', 'laden'].includes(roleKey) &&
      !normalized.includes('persiapan_keberangkatan')
    ) {
      const idx = normalized.indexOf('progres_pekerjaan');
      if (idx !== -1) {
        normalized.splice(idx + 1, 0, 'persiapan_keberangkatan');
      } else {
        normalized.push('persiapan_keberangkatan');
      }
    }
    result[roleKey] = normalized;
  }
  return result;
}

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

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    window.clearTimeout(toastTimerRef.current);
    setToast({ msg, type });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);
  const [splitPhase, setSplitPhase] = useState<SplitTransitionPhase>('idle');
  const [isDataReady, setIsDataReady] = useState(false);
  const [isDashboardMounted, setIsDashboardMounted] = useState(false);
  const [isInitialSyncDone, setIsInitialSyncDone] = useState(false);
  const prepStartedAtRef = useRef<number>(0);
  const isMountedRef = useRef(true);
  const inFlightFetchRef = useRef<{ token: string; promise: Promise<void> } | null>(null);
  const tokenRef = useRef<string | null>(null);
  const activeModuleRef = useRef<ModuleId>('dashboard');
  const hasHydratedFullRef = useRef<string | null>(null);
  tokenRef.current = token;
  activeModuleRef.current = activeModule;
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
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
      const base = NAV_ITEMS.filter((item) => item.id !== 'dashboard_karyawan');
      const idxExp = base.findIndex((i) => i.id === 'pengeluaran');
      const idxPengajuan = base.findIndex((i) => i.id === 'gudang_pengajuan');
      if (idxExp !== -1 && idxPengajuan !== -1 && idxPengajuan !== idxExp + 1) {
        const ordered = [...base];
        const [pengajuanItem] = ordered.splice(idxPengajuan, 1);
        const newExpIdx = ordered.findIndex((i) => i.id === 'pengeluaran');
        ordered.splice(newExpIdx + 1, 0, pengajuanItem);
        return ordered;
      }
      return base;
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
        const progItem = NAV_ITEMS.find((i) => i.id === 'progres_pekerjaan');
        if (progItem) items.push({ ...progItem, label: 'Progres Pekerjaan', shortLabel: 'Progres' });
      } else if (activeRole === 'laden') {
        const pkbItem = NAV_ITEMS.find((i) => i.id === 'persiapan_keberangkatan');
        const pryItem = NAV_ITEMS.find((i) => i.id === 'proyek');
        const progItem = NAV_ITEMS.find((i) => i.id === 'progres_pekerjaan');
        if (pkbItem) {
          items.push({ ...pkbItem, label: 'Persiapan Keberangkatan', shortLabel: 'Berangkat' });
        }
        if (pryItem) {
          items.push({ ...pryItem, label: 'Penambahan Pekerjaan', shortLabel: 'Pekerjaan' });
        }
        if (progItem) {
          items.push({ ...progItem, label: 'Progres Pekerjaan', shortLabel: 'Progres' });
        }
      } else if (activeRole === 'driver') {
        const drvItem = NAV_ITEMS.find((i) => i.id === 'driver_armada');
        const pengajuanItem = NAV_ITEMS.find((i) => i.id === 'gudang_pengajuan');
        const payItem = NAV_ITEMS.find((i) => i.id === 'payroll');
        if (drvItem) {
          items.push({ ...drvItem, label: 'Armada & Perawatan', shortLabel: 'Armada' });
        }
        if (pengajuanItem) {
          items.push(pengajuanItem);
        }
        if (payItem) {
          items.push({ ...payItem, label: 'Gaji, Makan & BBM', shortLabel: 'Makan/BBM' });
        }
      }
      return items;
    }

    const allowed = rolePermissions[user.role] || DEFAULT_ROLE_PERMISSIONS[user.role];
    if (user.role === 'admin_kantor') {
      return NAV_ITEMS.filter(
        (item) =>
          item.id !== 'kelola_pengguna' &&
          item.id !== 'pengaturan_absensi' &&
          item.id !== 'system_builder' &&
          item.id !== 'dashboard_karyawan' &&
          (item.id === 'dashboard' || allowed.includes(item.id))
      );
    }
    return NAV_ITEMS.filter(
      (item) =>
        item.id !== 'kelola_pengguna' &&
        item.id !== 'pengaturan_absensi' &&
        item.id !== 'system_builder' &&
        (allowed.includes(item.id) ||
          (isDirectorRole(user.role) && item.id === 'rotasi_mandor') ||
          (user.role === 'manager_teknik' && item.id === 'gudang_pengajuan'))
    );
  }, [user, rolePermissions, effectiveDailyRole]);

  useEffect(() => {
    if (!user || allowedNavItems.length === 0) return;
    if (String(activeModule).startsWith('custom_')) return;
    if (!allowedNavItems.some((item) => item.id === activeModule)) {
      setActiveModule(allowedNavItems[0].id);
    }
  }, [user, allowedNavItems, activeModule]);

  const fetchData = useCallback(async (authToken: string) => {
    if (inFlightFetchRef.current && inFlightFetchRef.current.token === authToken) {
      return inFlightFetchRef.current.promise;
    }

    lastSyncAtRef.current = Date.now();
    if (isMountedRef.current) {
      setLoadingData(true);
      setDataError(null);
    }
    window.dispatchEvent(new CustomEvent('ptsmsi-sync-state', { detail: { loading: true } }));

    let promiseRef: Promise<void> | null = null;
    const isInitialLoadForToken = hasHydratedFullRef.current !== authToken;
    const priorityMod = activeModuleRef.current;

    const promise = (async () => {
      try {
        if (isInitialLoadForToken) {
          try {
            const priorityDataset = await apiFetch<AppDataset>(
              `/api/data?scope=priority&module=${encodeURIComponent(priorityMod)}`,
              { token: authToken }
            );
            if (isMountedRef.current && tokenRef.current === authToken && priorityDataset) {
              setData(priorityDataset);
              if (priorityDataset.role_permissions) {
                setRolePermissions(normalizeRolePermissions(priorityDataset.role_permissions));
              }
            }
          } catch (priorityErr) {
            console.warn('[PT SMSI] Sync prioritas tab aktif gagal, lanjut background sync:', priorityErr);
          } finally {
            if (isMountedRef.current && tokenRef.current === authToken) {
              setIsInitialSyncDone(true);
              setIsDataReady(true);
            }
          }
        }

        const dataset = await apiFetch<AppDataset>('/api/data', { token: authToken });
        if (!isMountedRef.current || tokenRef.current !== authToken || !dataset) return;
        hasHydratedFullRef.current = authToken;
        setData(dataset);
        if (dataset.role_permissions) {
          setRolePermissions(normalizeRolePermissions(dataset.role_permissions));
        }
      } catch (err) {
        if (!isMountedRef.current || tokenRef.current !== authToken) return;
        console.warn('[PT SMSI] Sync dataset latar belakang gagal:', (err as Error)?.message || err);
        // Jangan blokir layar dashboard apabila salah satu tabel gagal dimuat
        setData((prev) => prev || createEmptyAppDataset());
      } finally {
        if (promiseRef && inFlightFetchRef.current?.promise === promiseRef) {
          inFlightFetchRef.current = null;
        }
        if (isMountedRef.current) {
          setLoadingData(false);
          setIsInitialSyncDone(true);
          setIsDataReady(true);
        }
        window.dispatchEvent(new CustomEvent('ptsmsi-sync-state', { detail: { loading: false } }));
      }
    })();

    promiseRef = promise;
    inFlightFetchRef.current = { token: authToken, promise };
    return promise;
  }, []);

  const handleAuthenticated = useCallback(
    (
      newToken: string,
      newUser: UserProfile,
      serverPermissions?: Record<UserRole, ModuleId[]>
    ) => {
      const effectivePermissions = normalizeRolePermissions(serverPermissions);
      setRolePermissions(effectivePermissions);
      const safeRole = normalizeRole(newUser.role);
      const safeUser: UserProfile =
        safeRole === 'admin_kantor'
          ? { ...newUser, role: 'admin_kantor', peran_hari_ini: 'admin_kantor' }
          : { ...newUser, role: safeRole };

      let targetModule: ModuleId = 'dashboard';
      if (safeRole === 'admin_kantor' || isGlobalViewerRole(safeRole)) {
        targetModule = 'dashboard';
      } else if (isFieldWorkerRole(safeRole)) {
        const chosenRole = normalizeDailyFieldRole(safeUser.peran_hari_ini) || safeRole;
        if (chosenRole === 'driver') {
          targetModule = 'driver_armada';
        } else if (chosenRole === 'laden') {
          targetModule = 'persiapan_keberangkatan';
        } else if (chosenRole === 'mandor') {
          targetModule = 'progres_pekerjaan';
        } else {
          targetModule = 'dashboard_karyawan';
        }
      } else if (safeRole === 'staf_teknik') {
        targetModule = 'rotasi_mandor';
      } else {
        const allowed = (
          effectivePermissions[safeRole] || DEFAULT_ROLE_PERMISSIONS[safeRole]
        ).filter((id) => id !== 'kelola_pengguna' && id !== 'pengaturan_absensi');
        targetModule = allowed[0] || 'dashboard';
      }

      hasHydratedFullRef.current = null;
      tokenRef.current = newToken;
      activeModuleRef.current = targetModule;
      setActiveMemoryUser(safeUser, newToken);
      setToken(newToken);
      setUser(safeUser);
      setActiveModule(targetModule);
      setDataError(null);
      setData((prev) => prev || createEmptyAppDataset(effectivePermissions));
      setIsDesktopViewport(typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
      setIsDashboardMounted(false);
      setIsInitialSyncDone(false);
      setIsDataReady(false);
      prepStartedAtRef.current = performance.now();
      setSplitPhase('preparing');
    },
    []
  );

  const handleProfileSynced = useCallback(
    (
      expectedToken: string,
      syncedToken: string,
      syncedUser: UserProfile,
      serverPermissions?: Record<UserRole, ModuleId[]>
    ) => {
      if (!isMountedRef.current || tokenRef.current !== expectedToken) return;
      const safeRole = normalizeRole(syncedUser.role);
      const safeUser: UserProfile =
        safeRole === 'admin_kantor'
          ? { ...syncedUser, role: 'admin_kantor', peran_hari_ini: 'admin_kantor' }
          : { ...syncedUser, role: safeRole };
      if (serverPermissions) {
        setRolePermissions(normalizeRolePermissions(serverPermissions));
      }
      if (hasHydratedFullRef.current === expectedToken) {
        hasHydratedFullRef.current = syncedToken;
      }
      setActiveMemoryUser(safeUser, syncedToken);
      tokenRef.current = syncedToken;
      setToken(syncedToken);
      setUser(safeUser);
    },
    []
  );

  const handleDashboardMounted = useCallback(() => {
    setIsDashboardMounted(true);
  }, []);

  const handleSplitComplete = useCallback(() => {
    setSplitPhase('idle');
  }, []);

  // Batas tunggu maksimal 1.5 detik untuk pengambilan data prioritas agar transisi tidak pernah macet
  useEffect(() => {
    if (splitPhase !== 'preparing' || isInitialSyncDone) return;

    const maxWaitTimer = window.setTimeout(() => {
      setIsInitialSyncDone(true);
      setIsDataReady(true);
    }, SPLIT_PRIORITY_TIMEOUT_MS);

    return () => window.clearTimeout(maxWaitTimer);
  }, [splitPhase, isInitialSyncDone]);

  // Tahan belahan sampai Dashboard Utama selesai ter-render di DOM (isDashboardMounted)
  // DAN pengambilan data prioritas selesai / timeout 1.5s tercapai (isInitialSyncDone),
  // lalu tunggu 2 frame requestAnimationFrame agar kartu/angka/grafik ter-paint utuh sebelum terbelah 1.4s.
  useEffect(() => {
    if (splitPhase !== 'preparing' || !isDashboardMounted || !isInitialSyncDone) return;

    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setSplitPhase('splitting');
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [splitPhase, isDashboardMounted, isInitialSyncDone]);

  const activeUserId = user?.id || null;
  useEffect(() => {
    if (token && activeUserId) {
      fetchData(token);
    }
  }, [token, activeUserId, fetchData]);

  // Global Real-Time Sync aktif melalui GlobalSupabaseSyncProvider di bawah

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

  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifSeededForUserRef = useRef<string | null>(null);

  // Notifikasi Real-Time & Push OS ke Staf Teknik, Manager Teknik, Kepala/Staf Gudang, Mandor & Admin Kantor
  useEffect(() => {
    if (!user || !data) return;
    const allNotifs = data.notifikasi || [];
    if (notifSeededForUserRef.current !== user.id) {
      notifSeededForUserRef.current = user.id;
      seenNotifIdsRef.current = new Set(allNotifs.map((n) => n.id));
      // Tetap kirim Push OS untuk ARMADA_DIPAKAI terbaru bila ada
      if (user.role === 'staf_teknik' || user.role === 'manager_teknik') {
        const fleetUsed = allNotifs.filter(
          (n) =>
            n.tipe === 'ARMADA_DIPAKAI' &&
            !n.is_read &&
            Array.isArray(n.target_roles) &&
            n.target_roles.includes(user.role)
        );
        for (const notif of fleetUsed.slice(0, 3)) {
          void showOsNotification({
            id: notif.id,
            title: notif.judul || 'Armada Digunakan Driver',
            body: notif.pesan,
            tag: notif.id,
          });
        }
      }
      return;
    }

    const activeRoles = new Set<UserRole>([user.role]);
    if (effectiveDailyRole) activeRoles.add(effectiveDailyRole);

    const freshNotifs = allNotifs.filter((n) => {
      if (!n?.id || seenNotifIdsRef.current.has(n.id)) return false;
      seenNotifIdsRef.current.add(n.id);
      if (n.is_read) return false;
      return (
        Array.isArray(n.target_roles) && n.target_roles.some((r) => activeRoles.has(r))
      );
    });

    for (const notif of freshNotifs.slice(0, 3)) {
      void showOsNotification({
        id: notif.id,
        title: notif.judul || 'Notifikasi PT SMSI',
        body: notif.pesan,
        tag: notif.id,
      });
    }
    if (freshNotifs.length > 0) {
      const top = freshNotifs[0];
      showToast(`${top.judul}: ${top.pesan}`, 'success');
    }
  }, [user, effectiveDailyRole, data, showToast]);

  const todayWib = useMemo(() => getTodayWibDateStr(), []);

  const isEffectiveDriver = useMemo(() => {
    if (!user || user.role === 'admin_kantor') return false;
    return (
      user.role === 'driver' ||
      effectiveDailyRole === 'driver' ||
      normalizeDailyFieldRole(user.peran_hari_ini) === 'driver'
    );
  }, [user, effectiveDailyRole]);

  const activeDriverArmadaLog = useMemo(() => {
    if (!user || !data || !isEffectiveDriver) return null;
    return (
      (data.log_pemakaian_armada || []).find(
        (log) =>
          log.driver_id === user.id &&
          log.tanggal === todayWib &&
          log.status === 'Sedang Dipakai'
      ) || null
    );
  }, [user, data, isEffectiveDriver, todayWib]);

  const driverSelectedArmadaId = useMemo(() => {
    if (!user || !data || !isEffectiveDriver) return null;
    const candidateId =
      (user.tanggal_armada_aktif === todayWib && user.armada_aktif_id
        ? user.armada_aktif_id
        : null) ||
      activeDriverArmadaLog?.armada_id ||
      null;
    if (!candidateId) return null;
    const exists = (data.armada || []).some(
      (a) => a.id === candidateId || a.kode_unit === candidateId
    );
    return exists ? candidateId : null;
  }, [user, data, isEffectiveDriver, todayWib, activeDriverArmadaLog]);

  const showDriverArmadaGate = Boolean(
    user && data && isEffectiveDriver && !driverSelectedArmadaId
  );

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
    inFlightFetchRef.current = null;
    hasHydratedFullRef.current = null;
    tokenRef.current = null;
    clearActiveMemoryUser();
    setSplitPhase('idle');
    setIsDashboardMounted(false);
    setIsInitialSyncDone(false);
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
        <LoginPage
          onAuthenticated={handleAuthenticated}
          onProfileSynced={handleProfileSynced}
          heroRevealReady={true}
        />
      </>
    );
  }

  const pendingUserCount = isFullAccessRole(user.role) ? data?.pending_user_count ?? 0 : 0;

  const dashboardScaleStyle: React.CSSProperties = {
    opacity: 1,
    visibility: 'visible',
    transform: 'none',
    willChange: 'auto',
    pointerEvents: splitPhase === 'idle' ? 'auto' : 'none',
  };

  return (
    <GlobalSupabaseSyncProvider
      token={token}
      user={user}
      data={data}
      loadingData={loadingData}
      dataError={dataError}
      fetchData={fetchData}
      lastSyncAtRef={lastSyncAtRef}
      setUser={setUser}
      setToken={setToken}
      setData={setData}
      setIsDataReady={setIsDataReady}
      setSplitPhase={setSplitPhase}
      onToast={showToast}
    >
      {showDriverArmadaGate && data ? (
        <NotificationProvider role={user.role} notifications={combinedNotifications}>
          <BentoRevealContext.Provider value={true}>
            {quotaBanner}
            {toast && (
              <div
                role="status"
                className={`fixed bottom-6 right-4 sm:right-6 z-[70] px-4 py-3 rounded-2xl border text-xs font-bold shadow-2xl max-w-sm ${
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
            <DashboardMountObserver
              active={splitPhase === 'preparing'}
              onMounted={handleDashboardMounted}
            />
            <Suspense fallback={<ModuleChunkFallback />}>
              <DriverArmadaGate
                token={token}
                user={user}
                data={data}
                todayWib={todayWib}
                onSelected={async (updatedUser) => {
                  setUser(updatedUser);
                  setActiveModule('driver_armada');
                  await fetchData(token);
                }}
                onLogout={handleLogout}
                onNotify={showToast}
              />
            </Suspense>
          </BentoRevealContext.Provider>
        </NotificationProvider>
      ) : (
        <DynamicConfigProvider token={token} user={user} data={data} onNotify={showToast}>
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
        <DashboardMountObserver
          active={splitPhase === 'preparing'}
          onMounted={handleDashboardMounted}
        />
        {/* Floating Vertical Pill Navbar (Desktop md+) & Floating Bottom Tab Bar (Mobile) */}
        <DynamicNavbarBridge
          user={user}
          baseAllowedNavItems={allowedNavItems}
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
        <main className="flex-1 md:pl-20 pb-28 md:pb-8">
          <div className="max-w-[1440px] mx-auto px-4 pt-4 pb-4 sm:px-6 md:pt-6 md:pb-6 space-y-6">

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
            <div className="space-y-5 animate-pulse" aria-label="Menyiapkan dashboard PT SMSI">
              <div className="dark-metallic-card p-5 rounded-3xl flex items-center justify-between gap-4">
                <div className="space-y-2.5 flex-1">
                  <div className="h-5 w-48 max-w-full rounded-lg bg-white/10" />
                  <div className="h-3 w-72 max-w-full rounded-md bg-white/5" />
                </div>
                <div className="h-10 w-28 rounded-xl bg-white/10 shrink-0" />
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="dark-metallic-card p-4 sm:p-5 rounded-2xl space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3 w-20 rounded bg-white/10" />
                      <div className="h-7 w-7 rounded-lg bg-white/5" />
                    </div>
                    <div className="h-7 w-28 max-w-full rounded-lg bg-white/10" />
                    <div className="h-2.5 w-16 rounded bg-white/5" />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="dark-metallic-card p-5 rounded-3xl space-y-4">
                  <div className="h-4 w-44 rounded bg-white/10" />
                  <div className="h-56 w-full rounded-2xl bg-white/5" />
                </div>
                <div className="dark-metallic-card p-5 rounded-3xl space-y-4">
                  <div className="h-4 w-40 rounded bg-white/10" />
                  <div className="h-56 w-full rounded-2xl bg-white/5" />
                </div>
              </div>
            </div>
          ) : data ? (
            <Suspense fallback={<ModuleChunkFallback />}>
              {(activeModule === 'dashboard' ||
                (user.role === 'admin_kantor' && activeModule === 'dashboard_karyawan')) && (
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
              {activeModule === 'progres_pekerjaan' && (
                <ProgresPekerjaanModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                />
              )}
              {activeModule === 'persiapan_keberangkatan' && (
                <PersiapanKeberangkatanModule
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
                  onNotify={showToast}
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
              {activeModule === 'material' && (
                <GudangFasilitasModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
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
              {activeModule === 'rotasi_mandor' && (
                <TimAbsensiModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                  effectiveDailyRole={effectiveDailyRole}
                />
              )}
              {activeModule === 'driver_armada' && (
                <ArmadaPerawatanModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
                  effectiveDailyRole={effectiveDailyRole}
                  activeDriverArmadaId={driverSelectedArmadaId || undefined}
                  onUserUpdated={(updated) => setUser(updated)}
                  onArmadaReleased={() => void fetchData(token)}
                />
              )}
              {activeModule === 'payroll' && (
                <GajiMakanBbmModule
                  data={data}
                  token={token}
                  user={user}
                  onRefresh={() => fetchData(token)}
                  onNotify={showToast}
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
              {activeModule === 'dashboard_karyawan' && user.role !== 'admin_kantor' && (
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
              {activeModule === 'system_builder' && user.role === 'admin_aplikasi' && (
                <SystemBuilderModule
                  token={token}
                  user={user}
                  data={data}
                  baseNavItems={NAV_ITEMS.map((n) => ({
                    id: n.id,
                    label: n.label,
                    shortLabel: n.shortLabel,
                  }))}
                  rolePermissions={rolePermissions}
                  onRbacSaved={(updated) => setRolePermissions(normalizeRolePermissions(updated))}
                  onNotify={showToast}
                />
              )}

              {/* Renderer Dinamis Real-Time (KPI, Form, Tabel Editable, Tombol Aksi / Tab Kustom) */}
              {activeModule !== 'system_builder' && (
                <DynamicWidgetsSlot
                  user={user}
                  data={data}
                  activeModule={activeModule}
                  onNavigate={handleSelectModule}
                  onNotify={showToast}
                  builtInModuleIds={BUILT_IN_MODULE_IDS}
                />
              )}
            </Suspense>
          ) : null}
        </div>
        </main>
        </div>
      </div>
        </BentoRevealContext.Provider>
        </NotificationProvider>
        </DynamicConfigProvider>
      )}
    </GlobalSupabaseSyncProvider>
  );
}
