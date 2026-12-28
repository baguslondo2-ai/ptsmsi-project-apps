import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { SplitTransitionPhase } from '../components/PostLoginTransition';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  normalizeDailyFieldRole,
  normalizeRole,
  type AppDataset,
  type UserProfile,
} from '../types';

/**
 * Daftar lengkap seluruh tabel Supabase across 12 modul PT SMSI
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
  'material_jaringan',
  'material',
  'material_transaksi',
  'inventaris_fasilitas',
  // 7. Tim & Absensi
  'absensi',
  'absensi_karyawan',
  'tim_lapangan',
  'karyawan',
  // 8. Armada & Perawatan
  'armada',
  'log_pemakaian_armada',
  'servis_armada',
  'perawatan_armada',
  // 9. Gaji, Makan & BBM
  'gaji_karyawan',
  'payroll',
  'klaim_makan_bbm',
  'makan_bbm',
  // 10. Piutang & Tempo
  'piutang',
  // 11. Kelola Pengguna & RBAC + Cloud Module Store
  'rbac_settings',
  // 12. Pengaturan Absensi & Geofencing + WA Teknisi
  'lokasi_perusahaan',
  'pengaturan_sistem',
  'pengaturan_absensi',
  // Notifikasi & Audit Trail
  'notifikasi',
  'audit_trail',
  'audit_logs',
] as const;

interface UseSupabaseRealtimeSyncParams {
  token: string | null;
  user: UserProfile | null;
  syncAllModules: (activeToken: string) => Promise<void>;
  lastSyncAtRef: MutableRefObject<number>;
  setUser: Dispatch<SetStateAction<UserProfile | null>>;
  setToken: Dispatch<SetStateAction<string | null>>;
  setData: Dispatch<SetStateAction<AppDataset | null>>;
  setIsDataReady: Dispatch<SetStateAction<boolean>>;
  setSplitPhase: Dispatch<SetStateAction<SplitTransitionPhase>>;
}

/**
 * Centralized Global Real-Time Sync Engine:
 * - Subscribe channel 'global-smsi-sync' ke seluruh perubahan postgres_changes (INSERT/UPDATE/DELETE) untuk 12 modul
 * - Auto-refetch instan via syncAllModules() saat window focus, visibilitychange (buka PWA/tab), online, & manual sync
 * - Sinkronisasi live status akun & role dari tabel public.profiles
 */
export function useSupabaseRealtimeSync({
  token,
  user,
  syncAllModules,
  lastSyncAtRef,
  setUser,
  setToken,
  setData,
  setIsDataReady,
  setSplitPhase,
}: UseSupabaseRealtimeSyncParams): void {
  useEffect(() => {
    if (!token || !user) return;

    const triggerFocusSync = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastSyncAtRef.current < 400) return;
      void syncAllModules(token);
    };

    const triggerImmediateSync = () => {
      void syncAllModules(token);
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
  }, [token, user, syncAllModules, lastSyncAtRef]);

  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client || !token || !user) return;

    let timer: number | undefined;
    const triggerRefresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void syncAllModules(token);
      }, 150);
    };

    let channel = client.channel('global-smsi-sync');
    for (const tableName of REALTIME_SYNC_TABLES) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tableName },
        triggerRefresh
      );
    }
    channel.subscribe();

    const profilesChannel = client
      .channel('ptsmsi-profiles-sync')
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
  }, [token, user, syncAllModules, setUser, setToken, setData, setIsDataReady, setSplitPhase]);
}
