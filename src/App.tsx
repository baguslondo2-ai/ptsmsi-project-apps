import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  FileText,
  LayoutDashboard,
  Loader2,
  MapPin,
  Package,
  Receipt,
  Shield,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { AppLaunchSplash } from './components/AppLaunchSplash';
import { AppNavbar, type NavItem } from './components/AppNavbar';
import { BentoRevealContext } from './components/BentoMotion';
import { DriverArmadaGate } from './components/DriverArmadaGate';
import { LoginPage } from './components/LoginPage';
import {
  DASHBOARD_ZOOM_OUT_DURATION_MS,
  PostLoginTransition,
  SPLIT_CURTAIN_EASING_CSS,
  SPLIT_MIN_PREP_MS,
  type SplitTransitionPhase,
} from './components/PostLoginTransition';
import { NotificationProvider } from './context/NotificationContext';
import { ArmadaPerawatanModule } from './components/modules/ArmadaPerawatanModule';
import { ArusKasModule } from './components/modules/ArusKasModule';
import { DashboardKaryawanModule } from './components/modules/DashboardKaryawanModule';
import { DashboardModule } from './components/modules/DashboardModule';
import { GajiMakanBbmModule } from './components/modules/GajiMakanBbmModule';
import { GudangFasilitasModule } from './components/modules/GudangFasilitasModule';
import { GudangPengajuanModule } from './components/modules/GudangPengajuanModule';
import { KelolaPenggunaModule } from './components/modules/KelolaPenggunaModule';
import { PengaturanAbsensiModule } from './components/modules/PengaturanAbsensiModule';
import { PengeluaranModule } from './components/modules/PengeluaranModule';
import { PiutangModule } from './components/modules/PiutangModule';
import { ProyekModule } from './components/modules/ProyekModule';
import { TimAbsensiModule } from './components/modules/TimAbsensiModule';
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
import { getTodayWibDateStr, resolveEffectiveDailyRole } from './utils/dailyRole';

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard & Laporan', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'proyek', label: 'Proyek & Sub-Pekerjaan', shortLabel: 'Proyek', icon: Briefcase },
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
];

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
        const timItem = NAV_ITEMS.find((i) => i.id === 'rotasi_mandor');
        const pryItem = NAV_ITEMS.find((i) => i.id === 'proyek');
        const payItem = NAV_ITEMS.find((i) => i.id === 'payroll');
        if (timItem) items.push({ ...timItem, label: 'Tim & Absensi', shortLabel: 'Tim/Absen' });
        if (pryItem) items.push({ ...pryItem, label: 'Proyek & Progres', shortLabel: 'Proyek' });
        if (payItem) items.push({ ...payItem, label: 'Gaji, Makan & BBM', shortLabel: 'Makan/BBM' });
      } else if (activeRole === 'laden') {
        const pryItem = NAV_ITEMS.find((i) => i.id === 'proyek');
        if (pryItem) {
          items.push({ ...pryItem, label: 'Proyek & Progres Lapangan', shortLabel: 'Progres' });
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
          item.id !== 'dashboard_karyawan' &&
          (item.id === 'dashboard' || allowed.includes(item.id))
      );
    }
    return NAV_ITEMS.filter(
      (item) =>
        item.id !== 'kelola_pengguna' &&
        item.id !== 'pengaturan_absensi' &&
        (allowed.includes(item.id) ||
          (isDirectorRole(user.role) && item.id === 'rotasi_mandor') ||
          (user.role === 'direktur_teknik' && item.id === 'gudang_pengajuan'))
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
        setRolePermissions(normalizeRolePermissions(dataset.role_permissions));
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
      const effectivePermissions = normalizeRolePermissions(serverPermissions);
      setRolePermissions(effectivePermissions);
      const safeRole = normalizeRole(newUser.role);
      const safeUser: UserProfile =
        safeRole === 'admin_kantor'
          ? { ...newUser, role: 'admin_kantor', peran_hari_ini: 'admin_kantor' }
          : { ...newUser, role: safeRole };
      setToken(newToken);
      setUser(safeUser);
      if (safeRole === 'admin_kantor' || isGlobalViewerRole(safeRole)) {
        setActiveModule('dashboard');
      } else if (isFieldWorkerRole(safeRole)) {
        const chosenRole = normalizeDailyFieldRole(safeUser.peran_hari_ini) || safeRole;
        if (chosenRole === 'driver') {
          setActiveModule('driver_armada');
        } else if (chosenRole === 'laden') {
          setActiveModule('proyek');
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
      }, 200);
    };

    const realtimeTables = [
      'armada',
      'proyek',
      'absensi',
      'absensi_karyawan',
      'gudang_alat',
      'servis_armada',
      'perawatan_armada',
      'rekening',
      'arus_kas',
      'pengeluaran',
      'pemasukan',
      'termin_proyek',
      'material',
      'material_transaksi',
      'karyawan',
      'makan_bbm',
      'payroll',
      'piutang',
      'log_pemakaian_armada',
      'notifikasi',
      'audit_logs',
      'rbac_settings',
    ];

    let channel = client.channel('ptsmsi-cloud-sync');
    for (const tableName of realtimeTables) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tableName },
        triggerRefresh
      );
    }
    channel.subscribe();

    const profilesChannel = client
      .channel('profiles-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, async (payload) => {
        triggerRefresh();
        if (payload.eventType === 'DELETE') {
          const oldId = (payload.old as { id?: string } | null)?.id;
          if (oldId && oldId === user.id) {
            setSplitPhase('idle');
            setIsDataReady(false);
            setToken(null);
            setUser(null);
            setData(null);
            return;
          }
        }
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
            setUser((prev) => {
              if (!prev) return prev;
              const liveRole = normalizeRole(liveProfile.role || prev.role);
              const keepAdminKantor =
                prev.role === 'admin_kantor' &&
                (liveRole === 'karyawan_lapangan' ||
                  String(prev.email || '').toLowerCase() === 'admin@smsi.co.id');
              const keepAdminAplikasi =
                prev.role === 'admin_aplikasi' &&
                (token.endsWith(':admin_aplikasi') ||
                  String(prev.email || '').toLowerCase() === 'superadmin@smsi.co.id');
              const keepDirtek =
                prev.role === 'direktur_teknik' &&
                (token.endsWith(':direktur_teknik') ||
                  String(prev.email || '').toLowerCase() === 'dirtek@smsi.co.id');
              const resolvedRole = keepAdminAplikasi
                ? 'admin_aplikasi'
                : keepDirtek
                  ? 'direktur_teknik'
                  : keepAdminKantor
                    ? 'admin_kantor'
                    : liveRole;
              return {
                ...prev,
                email: String(liveProfile.email || prev.email),
                nama_lengkap: String(liveProfile.nama_lengkap || prev.nama_lengkap),
                role: resolvedRole,
                jabatan: String(liveProfile.jabatan || prev.jabatan),
                peran_hari_ini:
                  resolvedRole === 'admin_kantor'
                    ? 'admin_kantor'
                    : normalizeDailyFieldRole(liveProfile.peran_hari_ini) || prev.peran_hari_ini,
                armada_aktif_id:
                  liveProfile.armada_aktif_id === null || liveProfile.armada_aktif_id === ''
                    ? undefined
                    : liveProfile.armada_aktif_id !== undefined
                      ? String(liveProfile.armada_aktif_id)
                      : prev.armada_aktif_id,
                tanggal_armada_aktif:
                  liveProfile.tanggal_armada_aktif === null ||
                  liveProfile.tanggal_armada_aktif === ''
                    ? undefined
                    : liveProfile.tanggal_armada_aktif !== undefined
                      ? String(liveProfile.tanggal_armada_aktif)
                      : prev.tanggal_armada_aktif,
                status_akun: 'Aktif',
              };
            });
          }
        } catch {
          // Abaikan kesalahan refresh profil parsial
        }
      })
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

  // Notifikasi Real-Time & Push OS ke Kepala Mandor & Direktur Teknik saat Driver memilih armada hari ini
  useEffect(() => {
    if (!user || !data) return;
    if (user.role !== 'kepala_mandor' && user.role !== 'direktur_teknik') return;
    const list = (data.notifikasi || []).filter(
      (n) =>
        n.tipe === 'ARMADA_DIPAKAI' &&
        !n.is_read &&
        Array.isArray(n.target_roles) &&
        n.target_roles.includes(user.role)
    );
    for (const notif of list.slice(0, 5)) {
      void showOsNotification({
        id: notif.id,
        title: notif.judul || 'Armada Digunakan Driver',
        body: notif.pesan,
        tag: notif.id,
      });
    }
  }, [user, data]);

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

  if (showDriverArmadaGate && data) {
    return (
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
        </BentoRevealContext.Provider>
      </NotificationProvider>
    );
  }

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
            <div className="silver-frame-3d">
              <div className="neu-surface p-16 flex flex-col items-center justify-center gap-3 text-[#94A3B8]">
                <Loader2 className="w-7 h-7 animate-spin text-[#F8FAFC]" />
                <p className="text-sm font-semibold text-[#F8FAFC]">Memuat data operasional PT SMSI...</p>
              </div>
            </div>
          ) : data ? (
            <>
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
