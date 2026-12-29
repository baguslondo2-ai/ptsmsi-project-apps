import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { SplitTransitionPhase } from '../components/PostLoginTransition';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  normalizeDailyFieldRole,
  normalizeRole,
  type AppDataset,
  type UserProfile,
} from '../types';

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
  // 12. Pengaturan Absensi & Geofencing + WA Teknisi
  'pengaturan_sistem',
  'pengaturan_absensi',
  'lokasi_perusahaan',
  // Notifikasi & Audit
  'notifikasi',
  'audit_logs',
  'audit_trail',
] as const;

export interface UseSupabaseRealtimeSyncParams {
  token: string | null;
  user: UserProfile | null;
  fetchData: (activeToken: string) => Promise<void>;
  lastSyncAtRef: MutableRefObject<number>;
  setUser: Dispatch<SetStateAction<UserProfile | null>>;
  setToken: Dispatch<SetStateAction<string | null>>;
  setData: Dispatch<SetStateAction<AppDataset | null>>;
  setIsDataReady: Dispatch<SetStateAction<boolean>>;
  setSplitPhase: Dispatch<SetStateAction<SplitTransitionPhase>>;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}

/**
 * Centralized Global Real-Time Sync Engine:
 * - Subscribe ke seluruh perubahan postgres_changes (INSERT/UPDATE/DELETE) untuk 12 modul
 * - Auto-refetch instan saat window focus, visibilitychange (buka PWA/tab), online, & manual sync
 * - Menampilkan toast singkat otomatis saat pembaruan proyek real-time diterima dari perangkat lain
 * - Sinkronisasi live status akun & role dari tabel public.profiles
 */
export function useSupabaseRealtimeSync({
  token,
  user,
  fetchData,
  lastSyncAtRef,
  setUser,
  setToken,
  setData,
  setIsDataReady,
  setSplitPhase,
  onToast,
}: UseSupabaseRealtimeSyncParams): void {
  const lastLocalProyekWriteRef = useRef<number>(0);
  const lastRemoteProyekToastRef = useRef<number>(0);

  // Catat timestamp penulisan proyek dari tab aktif agar tidak memicu toast duplikat lokal
  useEffect(() => {
    const markLocalProyekWrite = () => {
      lastLocalProyekWriteRef.current = Date.now();
    };
    window.addEventListener('ptsmsi-local-proyek-write', markLocalProyekWrite);
    return () => {
      window.removeEventListener('ptsmsi-local-proyek-write', markLocalProyekWrite);
    };
  }, []);

  // Auto-refetch on focus / visibilitychange / online / manual sync
  useEffect(() => {
    if (!token || !user) return;

    const triggerFocusSync = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastSyncAtRef.current < 400) return;
      void fetchData(token);
    };

    const triggerImmediateSync = () => {
      void fetchData(token);
    };

    window.addEventListener('focus', triggerFocusSync);
    document.addEventListener('visibilitychange', triggerFocusSync);
    window.addEventListener('online', triggerImmediateSync);
    window.addEventListener('ptsmsi-sync-request', triggerImmediateSync);

    return () => {
      window.removeEventListener('focus', triggerFocusSync);
      document.removeEventListener('visibilitychange', triggerFocusSync);
      window.removeEventListener('online', triggerImmediateSync);
      window.removeEventListener('ptsmsi-sync-request', triggerImmediateSync);
    };
  }, [token, user, fetchData, lastSyncAtRef]);

  // Global Supabase Realtime subscription (postgres_changes INSERT/UPDATE/DELETE)
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client || !token || !user) return;

    let timer: number | undefined;
    const triggerRefresh = (tableName: string, payload?: { new?: Record<string, unknown>; old?: Record<string, unknown> }) => {
      const isProyekTable =
        tableName === 'proyek' ||
        tableName === 'sub_pekerjaan' ||
        tableName === 'proyek_sub_pekerjaan' ||
        (tableName === 'pengaturan_sistem' &&
          (payload?.new?.kunci === 'doc:proyek' || payload?.old?.kunci === 'doc:proyek'));

      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void fetchData(token);
        if (isProyekTable && onToast) {
          const now = Date.now();
          const isOwnRecentWrite = now - lastLocalProyekWriteRef.current < 2200;
          const isToastCoolingDown = now - lastRemoteProyekToastRef.current < 3000;
          if (!isOwnRecentWrite && !isToastCoolingDown) {
            lastRemoteProyekToastRef.current = now;
            onToast('Data proyek diperbarui otomatis secara real-time.', 'success');
          }
        }
      }, 150);
    };

    let channel = client.channel('global-smsi-sync');
    for (const tableName of REALTIME_SYNC_TABLES) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tableName },
        (payload) =>
          triggerRefresh(tableName, {
            new: (payload.new as Record<string, unknown> | null) ?? undefined,
            old: (payload.old as Record<string, unknown> | null) ?? undefined,
          })
      );
    }
    channel.subscribe();

    const profilesChannel = client
      .channel('ptsmsi-profiles-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        async (payload) => {
          triggerRefresh('profiles');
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
          } catch {
            // Abaikan error refresh profil parsial
          }
        }
      )
      .subscribe();

    return () => {
      window.clearTimeout(timer);
      client.removeChannel(channel);
      client.removeChannel(profilesChannel);
    };
  }, [
    token,
    user,
    fetchData,
    setUser,
    setToken,
    setData,
    setIsDataReady,
    setSplitPhase,
    onToast,
  ]);
}
