import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { SplitTransitionPhase } from '../components/PostLoginTransition';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  normalizeDailyFieldRole,
  normalizeRole,
  type AppDataset,
  type UserProfile,
} from '../types';

export type RealtimeSyncStatus = 'live' | 'fallback' | 'offline';

const FALLBACK_POLL_INTERVAL_MS = 12_000;

/**
 * Daftar lengkap seluruh tabel & alias Supabase across 12 modul PT SMSI
 * untuk sinkronisasi real-time (INSERT, UPDATE, DELETE) Single Source of Truth.
 */
export const REALTIME_SYNC_TABLES = [
  // 1. Dashboard & Laporan / 3. Arus Kas Rekening / 4. Pengeluaran
  'rekening',
  'arus_kas',
  'pengeluaran',
  'pemasukan',
  'termin_proyek',
  'kategori_pengeluaran',
  // 2. Proyek & Sub-Pekerjaan
  'proyek',
  'log_progres_pekerjaan',
  'operasional_lapangan',
  'sub_pekerjaan',
  'proyek_sub_pekerjaan',
  // 5. Pengajuan & 6. Gudang & Fasilitas
  'pengajuan',
  'pengajuan_alat',
  'gudang_alat',
  'material',
  'material_jaringan',
  'material_transaksi',
  'inventaris_fasilitas',
  // 7. Tim & Absensi
  'karyawan',
  'tim_lapangan',
  'absensi',
  'absensi_karyawan',
  // 8. Armada & Perawatan
  'armada',
  'servis_armada',
  'perawatan_armada',
  'log_pemakaian_armada',
  // 9. Gaji, Makan & BBM
  'payroll',
  'gaji_karyawan',
  'makan_bbm',
  'klaim_makan_bbm',
  // 10. Piutang & Tempo
  'piutang',
  // 11. Kelola Pengguna & RBAC + Cloud Module Store
  'rbac_settings',
  // 12. Pengaturan Absensi & Geofencing + WA Teknisi + Dynamic UI Builder
  'pengaturan_sistem',
  'pengaturan_absensi',
  'lokasi_perusahaan',
  'app_dynamic_config',
  'app_dynamic_records',
  // Notifikasi & Audit
  'notifikasi',
  'audit_logs',
  'audit_trail',
] as const;

export interface UseSupabaseRealtimeSyncParams {
  token: string | null;
  user: UserProfile | null;
  data: AppDataset | null;
  fetchData: (activeToken: string) => Promise<void>;
  lastSyncAtRef: MutableRefObject<number>;
  setUser: Dispatch<SetStateAction<UserProfile | null>>;
  setToken: Dispatch<SetStateAction<string | null>>;
  setData: Dispatch<SetStateAction<AppDataset | null>>;
  setIsDataReady: Dispatch<SetStateAction<boolean>>;
  setSplitPhase: Dispatch<SetStateAction<SplitTransitionPhase>>;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}

function buildDatasetFingerprints(dataset: AppDataset): { proyek: string; all: string } {
  const proyekSig = (dataset.proyek || [])
    .map((p) => {
      const subsSig = (p.sub_pekerjaan || [])
        .map((s) => `${s.id}:${s.progres_persen}:${s.dana_terpakai}`)
        .join(';');
      return `${p.id}:${p.status}:${p.updated_at || ''}:${p.progres_persen ?? p.progres_total_persen ?? 0}:${p.catatan_progres_terakhir || ''}:${p.dikonfirmasi_selesai_at || ''}:${subsSig}`;
    })
    .join(',');

  const pengajuanSig = (dataset.pengajuan_alat || [])
    .map((a) => `${a.id}:${a.status}:${a.updated_at || ''}`)
    .join(',');

  const rekSig = (dataset.rekening || [])
    .map((r) => `${r.id}:${r.saldo_berjalan}`)
    .join(',');

  const otherSig = [
    (dataset.arus_kas || []).length,
    (dataset.pengeluaran || []).length,
    (dataset.pengeluaran || [])[0]?.id || '',
    (dataset.absensi || []).length,
    (dataset.absensi || [])[0]?.id || '',
    (dataset.armada || []).map((a) => `${a.id}:${a.kondisi}:${a.driver_aktif || ''}`).join(','),
    (dataset.payroll || []).map((p) => `${p.id}:${p.status}`).join(','),
    (dataset.makan_bbm || []).map((m) => `${m.id}:${m.status_bayar}`).join(','),
    (dataset.piutang || []).map((pt) => `${pt.id}:${pt.status}:${pt.terbayar}`).join(','),
    (dataset.material || []).map((m) => `${m.id}:${m.stok_saat_ini}:${m.updated_at || ''}`).join(','),
    (dataset.karyawan || []).length,
    (dataset.laporan_laden || []).length,
    (dataset.log_progres_pekerjaan || []).length,
    (dataset.notifikasi || []).length,
  ].join('|');

  return {
    proyek: proyekSig,
    all: `${proyekSig}##${pengajuanSig}##${rekSig}##${otherSig}`,
  };
}

/**
 * Centralized Global Real-Time Sync Engine:
 * - Subscribe ke seluruh perubahan postgres_changes (INSERT/UPDATE/DELETE) untuk 12 modul
 * - Polling cadangan ringan tiap 12 detik saat tab/PWA aktif & online bila WebSocket Realtime terputus
 * - Auto-refetch instan saat window focus, visibilitychange (buka PWA/tab), online, & manual sync
 * - Menampilkan toast singkat otomatis saat perubahan data diterima dari perangkat lain
 * - Sinkronisasi live status akun & role dari tabel public.profiles
 */
export function useSupabaseRealtimeSync({
  token,
  user,
  data,
  fetchData,
  lastSyncAtRef,
  setUser,
  setToken,
  setData,
  setIsDataReady,
  setSplitPhase,
  onToast,
}: UseSupabaseRealtimeSyncParams): RealtimeSyncStatus {
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeSyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'fallback'
  );
  const [reconnectTick, setReconnectTick] = useState(0);

  const lastLocalWriteRef = useRef<number>(0);
  const lastRemoteToastRef = useRef<number>(0);
  const prevFingerprintsRef = useRef<{ proyek: string; all: string } | null>(null);
  const wasSubscribedRef = useRef(false);

  // Catat timestamp mutasi lokal dari tab aktif agar tidak memicu toast duplikat untuk aksi sendiri
  useEffect(() => {
    const markLocalWrite = () => {
      lastLocalWriteRef.current = Date.now();
    };
    window.addEventListener('ptsmsi-local-proyek-write', markLocalWrite);
    window.addEventListener('ptsmsi-local-write', markLocalWrite);
    return () => {
      window.removeEventListener('ptsmsi-local-proyek-write', markLocalWrite);
      window.removeEventListener('ptsmsi-local-write', markLocalWrite);
    };
  }, []);

  // Broadcast live status koneksi ke header (indikator Live Sync hijau/kuning)
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('ptsmsi-realtime-status', { detail: { status: realtimeStatus } })
    );
  }, [realtimeStatus]);

  // Reset fingerprint saat logout
  useEffect(() => {
    if (!token || !user) {
      prevFingerprintsRef.current = null;
      wasSubscribedRef.current = false;
    }
  }, [token, user]);

  // Deteksi perubahan data lintas perangkat (baik via WebSocket Realtime maupun polling cadangan)
  useEffect(() => {
    if (!token || !user || !data) return;
    const nextFp = buildDatasetFingerprints(data);
    const prevFp = prevFingerprintsRef.current;
    prevFingerprintsRef.current = nextFp;

    if (!prevFp || prevFp.all === nextFp.all) return;

    const now = Date.now();
    const isOwnRecentWrite = now - lastLocalWriteRef.current < 2600;
    const isCoolingDown = now - lastRemoteToastRef.current < 3500;
    if (!isOwnRecentWrite && !isCoolingDown && onToast) {
      lastRemoteToastRef.current = now;
      const msg =
        prevFp.proyek !== nextFp.proyek
          ? 'Data proyek diperbarui otomatis secara real-time.'
          : 'Data diperbarui otomatis dari perangkat lain.';
      onToast(msg, 'success');
    }
  }, [data, token, user, onToast]);

  // Auto-refetch on focus / visibilitychange / online / offline
  useEffect(() => {
    if (!token || !user) return;

    const triggerFocusSync = () => {
      if (document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (Date.now() - lastSyncAtRef.current < 400) return;
      void fetchData(token);
    };

    const handleOnline = () => {
      setRealtimeStatus((prev) => (prev === 'offline' ? 'fallback' : prev));
      setReconnectTick((n) => n + 1);
      void fetchData(token);
    };

    const handleOffline = () => {
      setRealtimeStatus('offline');
    };

    const triggerImmediateSync = () => {
      void fetchData(token);
    };

    window.addEventListener('focus', triggerFocusSync);
    document.addEventListener('visibilitychange', triggerFocusSync);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('ptsmsi-sync-request', triggerImmediateSync);

    return () => {
      window.removeEventListener('focus', triggerFocusSync);
      document.removeEventListener('visibilitychange', triggerFocusSync);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('ptsmsi-sync-request', triggerImmediateSync);
    };
  }, [token, user, fetchData, lastSyncAtRef]);

  // Global Supabase Realtime subscription (postgres_changes INSERT/UPDATE/DELETE)
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client || !token || !user) return;

    let timer: number | undefined;
    let reconnectTimer: number | undefined;
    let disposed = false;

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer !== undefined) return;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = undefined;
        if (!disposed && (typeof navigator === 'undefined' || navigator.onLine)) {
          setReconnectTick((n) => n + 1);
        }
      }, 15_000);
    };

    const triggerRefresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void fetchData(token);
      }, 150);
    };

    let channel = client.channel(`global-smsi-sync-${reconnectTick}`);
    for (const tableName of REALTIME_SYNC_TABLES) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tableName },
        triggerRefresh
      );
    }
    channel.subscribe((status) => {
      if (disposed) return;
      if (status === 'SUBSCRIBED') {
        if (reconnectTimer !== undefined) {
          window.clearTimeout(reconnectTimer);
          reconnectTimer = undefined;
        }
        setRealtimeStatus('live');
        if (wasSubscribedRef.current) {
          // Catch-up sync begitu koneksi WebSocket tersambung kembali
          void fetchData(token);
        }
        wasSubscribedRef.current = true;
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        setRealtimeStatus(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'fallback'
        );
        scheduleReconnect();
      }
    });

    const profilesChannel = client
      .channel(`ptsmsi-profiles-sync-${reconnectTick}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        async (payload) => {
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
            if (!liveProfile) return;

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
              const keepManagerTeknik =
                prev.role === 'manager_teknik' &&
                (token.endsWith(':manager_teknik') ||
                  token.endsWith(':direktur_teknik') ||
                  String(prev.email || '').toLowerCase() === 'dirtek@smsi.co.id');
              const resolvedRole = keepAdminAplikasi
                ? 'admin_aplikasi'
                : keepManagerTeknik
                  ? 'manager_teknik'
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
          } catch {
            // Abaikan error refresh profil parsial
          }
        }
      )
      .subscribe();

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      client.removeChannel(channel);
      client.removeChannel(profilesChannel);
    };
  }, [
    token,
    user,
    reconnectTick,
    fetchData,
    setUser,
    setToken,
    setData,
    setIsDataReady,
    setSplitPhase,
  ]);

  // Polling cadangan ringan (tiap 12 detik) khusus saat WebSocket Realtime terputus / mode fallback
  // dan tab/PWA sedang aktif + navigator.onLine === true
  useEffect(() => {
    if (!token || !user || realtimeStatus === 'live') return;

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (Date.now() - lastSyncAtRef.current < 9_000) return;
      void fetchData(token);
    }, FALLBACK_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(pollTimer);
    };
  }, [token, user, realtimeStatus, fetchData, lastSyncAtRef]);

  return realtimeStatus;
}
