import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Crown,
  History,
  Loader2,
  MapPin,
  RefreshCw,
  Truck,
  UserCheck,
  UserMinus,
  UserX,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import {
  DAILY_FIELD_ROLES,
  DAILY_FIELD_ROLE_LABELS,
  isOfficeOrSuperAdmin,
  type AbsensiRecord,
  type AppDataset,
  type DailyFieldRole,
  type FieldWorkerAssignment,
  type Karyawan,
  type UserProfile,
} from '../../types';
import {
  DAILY_ROLE_SOURCE_LABELS,
  buildFieldWorkerRoster,
  getTodayWibDateStr,
} from '../../utils/dailyRole';
import { PersiapanKeberangkatanFeedCard } from '../PersiapanKeberangkatanFeedCard';
import { formatJamWib, formatTanggal } from '../../utils/format';
import { AlatDibawaPanel } from '../AlatDibawaPanel';
import { BentoCard, BentoContainer } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { ManifestTimPanel } from '../ManifestTimPanel';
import { ToastContainer, useToast } from '../ToastNotification';

interface TimAbsensiModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  effectiveDailyRole?: DailyFieldRole;
}

type SubView = 'SEMUA' | 'ROTASI' | 'MANIFEST' | 'ABSENSI';
type QuickFilter =
  | 'Semua'
  | 'Hadir'
  | 'Belum Absen'
  | 'mandor'
  | 'laden'
  | 'driver'
  | 'karyawan_lapangan';
type CanonicalAttendanceStatus = 'Hadir' | 'Terlambat' | 'Izin/Sakit' | 'Belum Absen';

interface UnifiedWorkerRow {
  key: string;
  nama: string;
  email: string;
  divisiJabatan: string;
  profileId?: string;
  anggotaId?: string;
  karyawanId?: string;
  peranHariIni?: DailyFieldRole;
  isFieldRoster: boolean;
  roleSource?: FieldWorkerAssignment['source'];
  roleUpdatedAt?: string;
  attendanceStatus: CanonicalAttendanceStatus;
  rawStatusLabel: string;
  jamMasuk: string;
  jamPulang: string;
  lokasi: string;
  lokasiPulang?: string;
  sortOrder: number;
}

const SHORT_ROLE_LABELS: Record<DailyFieldRole, string> = {
  mandor: 'Mandor',
  laden: 'Laden',
  driver: 'Driver',
  karyawan_lapangan: 'Karyawan',
};

const ROLE_ICON_MAP: Record<DailyFieldRole, React.ComponentType<{ className?: string }>> = {
  mandor: Crown,
  laden: ClipboardList,
  driver: Truck,
  karyawan_lapangan: UserCheck,
};

const STATUS_BADGE_CLASSES: Record<CanonicalAttendanceStatus, string> = {
  Hadir: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  Terlambat: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  'Izin/Sakit': 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  'Belum Absen': 'bg-slate-500/15 text-slate-300 border-slate-500/30',
};

function shiftWibDate(baseDateStr: string, offsetDays: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function normalizeDateKey(raw: string | undefined): string {
  if (!raw) return '';
  return raw.slice(0, 10);
}

function mapRawRowToAbsensi(
  row: Record<string, unknown>,
  karyawanById: Map<string, Karyawan>
): AbsensiRecord {
  const karId = String(row.karyawan_id || '');
  const kar = karyawanById.get(karId);
  const rawStatusMasuk = row.status_masuk ? String(row.status_masuk) : undefined;
  const rawStatus = row.status ? String(row.status) : undefined;
  const normalizedStatus = (rawStatus ||
    (rawStatusMasuk === 'Tepat Waktu' ? 'Hadir' : rawStatusMasuk)) as
    | AbsensiRecord['status']
    | undefined;
  const normalizedStatusMasuk = (rawStatusMasuk ||
    (rawStatus === 'Hadir' ? 'Tepat Waktu' : rawStatus)) as
    | AbsensiRecord['status_masuk']
    | undefined;
  const lokasiMasuk = row.lokasi_masuk
    ? String(row.lokasi_masuk)
    : row.lokasi
      ? String(row.lokasi)
      : undefined;

  return {
    id: String(row.id || `tmp-${Date.now()}`),
    tanggal: normalizeDateKey(String(row.tanggal || '')),
    karyawan_id: karId,
    user_id: row.user_id ? String(row.user_id) : undefined,
    nama_karyawan: kar?.nama || String(row.nama_karyawan || 'Karyawan'),
    divisi: kar?.divisi || (row.divisi ? String(row.divisi) : undefined),
    jam_masuk: row.jam_masuk ? String(row.jam_masuk) : undefined,
    jam_pulang: row.jam_pulang ? String(row.jam_pulang) : undefined,
    lat_masuk:
      row.lat_masuk !== null && row.lat_masuk !== undefined ? Number(row.lat_masuk) : undefined,
    lng_masuk:
      row.lng_masuk !== null && row.lng_masuk !== undefined ? Number(row.lng_masuk) : undefined,
    jarak_masuk_meter:
      row.jarak_masuk_meter !== null && row.jarak_masuk_meter !== undefined
        ? Number(row.jarak_masuk_meter)
        : undefined,
    lat_pulang:
      row.lat_pulang !== null && row.lat_pulang !== undefined ? Number(row.lat_pulang) : undefined,
    lng_pulang:
      row.lng_pulang !== null && row.lng_pulang !== undefined ? Number(row.lng_pulang) : undefined,
    jarak_pulang_meter:
      row.jarak_pulang_meter !== null && row.jarak_pulang_meter !== undefined
        ? Number(row.jarak_pulang_meter)
        : undefined,
    lokasi_masuk: lokasiMasuk,
    lokasi_pulang: row.lokasi_pulang ? String(row.lokasi_pulang) : undefined,
    lokasi: row.lokasi ? String(row.lokasi) : lokasiMasuk,
    mode_simulasi: Boolean(row.mode_simulasi),
    status: normalizedStatus,
    status_masuk: normalizedStatusMasuk,
    catatan: row.catatan
      ? String(row.catatan)
      : row.keterangan
        ? String(row.keterangan)
        : undefined,
    keterangan: row.keterangan ? String(row.keterangan) : undefined,
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

function classifyAttendanceStatus(record: AbsensiRecord): {
  bucket: CanonicalAttendanceStatus;
  label: string;
} {
  const combined = String(record.status || record.status_masuk || '').trim();
  const lower = combined.toLowerCase();
  if (lower.includes('izin') || lower.includes('sakit') || lower.includes('cuti')) {
    const label =
      lower.includes('sakit') && !lower.includes('izin')
        ? 'Sakit'
        : lower.includes('izin') && !lower.includes('sakit')
          ? 'Izin'
          : 'Izin/Sakit';
    return { bucket: 'Izin/Sakit', label };
  }
  if (lower.includes('terlambat')) {
    return { bucket: 'Terlambat', label: 'Terlambat' };
  }
  if (record.jam_masuk || lower.includes('hadir') || lower.includes('tepat waktu')) {
    return {
      bucket: 'Hadir',
      label: lower.includes('tepat waktu') ? 'Hadir' : combined || 'Hadir',
    };
  }
  return { bucket: 'Belum Absen', label: 'Belum Absen' };
}

function formatRecordLokasi(record: AbsensiRecord): string {
  if (record.lokasi_masuk) return record.lokasi_masuk;
  if (record.lokasi) return record.lokasi;
  if (record.lat_masuk !== undefined && record.lng_masuk !== undefined) {
    return `${record.lat_masuk.toFixed(5)}, ${record.lng_masuk.toFixed(5)}${record.mode_simulasi ? ' (Simulasi)' : ''}`;
  }
  if (record.mode_simulasi) return 'Lokasi Kantor (Simulasi)';
  return '-';
}

export const TimAbsensiModule: React.FC<TimAbsensiModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
  effectiveDailyRole,
}) => {
  const todayWib = useMemo(() => getTodayWibDateStr(), []);
  const yesterdayWib = useMemo(() => shiftWibDate(todayWib, -1), [todayWib]);
  const tomorrowWib = useMemo(() => shiftWibDate(todayWib, 1), [todayWib]);

  const [subView, setSubView] = useState<SubView>('SEMUA');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('Semua');
  const [selectedDate, setSelectedDate] = useState<string>(todayWib);
  const [refreshing, setRefreshing] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [optimisticRoles, setOptimisticRoles] = useState<Record<string, DailyFieldRole>>({});
  const [liveAbsensi, setLiveAbsensi] = useState<AbsensiRecord[]>(data.absensi);
  const { toasts, showToast, dismiss } = useToast();

  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;

  const karyawanById = useMemo(() => {
    const map = new Map<string, Karyawan>();
    for (const k of data.karyawan) map.set(k.id, k);
    return map;
  }, [data.karyawan]);

  const karyawanByIdRef = useRef(karyawanById);
  karyawanByIdRef.current = karyawanById;

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    setLiveAbsensi(data.absensi);
  }, [data.absensi]);

  // Real-time Supabase subscriptions ke public.absensi & public.tim_lapangan
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) return;

    let refreshTimer: number | undefined;
    const scheduleBackgroundRefresh = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void onRefreshRef.current();
      }, 600);
    };

    const channel = client
      .channel('realtime-tim-absensi')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'absensi' },
        (payload) => {
          const eventType = payload.eventType;
          if (eventType === 'INSERT' && payload.new) {
            const incoming = mapRawRowToAbsensi(
              payload.new as Record<string, unknown>,
              karyawanByIdRef.current
            );
            setLiveAbsensi((prev) => {
              const filtered = prev.filter((item) => item.id !== incoming.id);
              return [incoming, ...filtered];
            });
            if (incoming.tanggal === selectedDateRef.current) {
              const statusText = classifyAttendanceStatus(incoming).label;
              showToast(
                'info',
                `${incoming.nama_karyawan} tercatat ${statusText}${incoming.jam_masuk ? ` pukul ${formatJamWib(incoming.jam_masuk)} WIB` : ''}.`,
                'Pembaruan Absensi'
              );
            }
          } else if (eventType === 'UPDATE' && payload.new) {
            const updated = mapRawRowToAbsensi(
              payload.new as Record<string, unknown>,
              karyawanByIdRef.current
            );
            setLiveAbsensi((prev) => {
              const idx = prev.findIndex((item) => item.id === updated.id);
              if (idx === -1) return [updated, ...prev];
              const next = [...prev];
              next[idx] = { ...next[idx], ...updated };
              return next;
            });
            if (updated.tanggal === selectedDateRef.current && updated.jam_pulang) {
              showToast(
                'success',
                `${updated.nama_karyawan} baru saja Absen Pulang pukul ${formatJamWib(updated.jam_pulang)} WIB.`,
                'Pembaruan Absensi'
              );
            }
          } else if (eventType === 'DELETE' && payload.old) {
            const deletedId = String((payload.old as Record<string, unknown>).id || '');
            if (deletedId) {
              setLiveAbsensi((prev) => prev.filter((item) => item.id !== deletedId));
            }
          }
          scheduleBackgroundRefresh();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tim_lapangan' },
        () => {
          scheduleBackgroundRefresh();
        }
      )
      .subscribe();

    return () => {
      window.clearTimeout(refreshTimer);
      void client.removeChannel(channel);
    };
  }, [showToast]);

  const canManageRoles =
    isOfficeOrSuperAdmin(user.role) ||
    user.role === 'staf_teknik' ||
    user.role === 'mandor' ||
    effectiveDailyRole === 'mandor';

  const canManageManifest =
    canManageRoles || user.role === 'driver' || effectiveDailyRole === 'driver';

  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await onRefresh();
      showToast('success', 'Data Tim & Absensi terbaru telah dimuat.', 'Sinkronisasi Selesai');
    } catch (err) {
      showToast('error', (err as Error).message || 'Gagal memuat data Tim & Absensi.');
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh, showToast]);

  const { unifiedRows, stats, roleCounts, activeMandors } = useMemo(() => {
    const baseRoster = buildFieldWorkerRoster(data).map((w) =>
      optimisticRoles[w.key]
        ? { ...w, peran_hari_ini: optimisticRoles[w.key] }
        : w
    );

    const recordsOnDate = liveAbsensi.filter(
      (a) => normalizeDateKey(a.tanggal) === selectedDate
    );

    // Map absensi by userId, karyawanId, and lowercase name
    const absenByUserId = new Map<string, AbsensiRecord>();
    const absenByKarId = new Map<string, AbsensiRecord>();
    const absenByName = new Map<string, AbsensiRecord>();
    const matchedRecordIds = new Set<string>();

    const sortedRecords = [...recordsOnDate].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
    for (const rec of sortedRecords) {
      if (rec.user_id && !absenByUserId.has(rec.user_id)) {
        absenByUserId.set(rec.user_id, rec);
      }
      if (rec.karyawan_id && !absenByKarId.has(rec.karyawan_id)) {
        absenByKarId.set(rec.karyawan_id, rec);
      }
      const nKey = rec.nama_karyawan.trim().toLowerCase();
      if (nKey && !absenByName.has(nKey)) {
        absenByName.set(nKey, rec);
      }
    }

    const activeEmployees = data.karyawan.filter((k) => k.status_aktif !== false);
    const empByName = new Map<string, Karyawan>();
    const matchedEmpIds = new Set<string>();
    for (const emp of activeEmployees) {
      empByName.set(emp.nama.trim().toLowerCase(), emp);
    }

    const rows: UnifiedWorkerRow[] = [];

    const resolveAbsensi = (
      profileId?: string,
      karyawanId?: string,
      nama?: string
    ): AbsensiRecord | undefined => {
      const rec =
        (profileId ? absenByUserId.get(profileId) : undefined) ||
        (karyawanId ? absenByKarId.get(karyawanId) : undefined) ||
        (nama ? absenByName.get(nama.trim().toLowerCase()) : undefined);
      if (rec) matchedRecordIds.add(rec.id);
      return rec;
    };

    // 1. Field worker roster (profiles + tim_lapangan + penugasan_harian)
    for (const w of baseRoster) {
      const normName = w.nama.trim().toLowerCase();
      const matchedEmp = empByName.get(normName);
      if (matchedEmp) matchedEmpIds.add(matchedEmp.id);

      const rec = resolveAbsensi(w.profile_id, matchedEmp?.id, w.nama);
      const cls = rec ? classifyAttendanceStatus(rec) : { bucket: 'Belum Absen' as const, label: 'Belum Absen' };
      rows.push({
        key: w.key,
        nama: w.nama,
        email: w.email || '-',
        divisiJabatan: w.keahlian || matchedEmp?.jabatan || matchedEmp?.divisi || 'Tim Lapangan',
        profileId: w.profile_id,
        anggotaId: w.anggota_id,
        karyawanId: matchedEmp?.id,
        peranHariIni: w.peran_hari_ini,
        isFieldRoster: true,
        roleSource: w.source,
        roleUpdatedAt: w.updated_at,
        attendanceStatus: cls.bucket,
        rawStatusLabel: cls.label,
        jamMasuk: rec ? formatJamWib(rec.jam_masuk) : '-',
        jamPulang: rec ? formatJamWib(rec.jam_pulang) : '-',
        lokasi: rec ? formatRecordLokasi(rec) : '-',
        lokasiPulang: rec?.lokasi_pulang,
        sortOrder: cls.bucket === 'Belum Absen' ? 3 : cls.bucket === 'Izin/Sakit' ? 2 : 0,
      });
    }

    // 2. Active employees not yet in field roster
    for (const emp of activeEmployees) {
      if (matchedEmpIds.has(emp.id)) continue;
      const rec = resolveAbsensi(undefined, emp.id, emp.nama);
      const cls = rec ? classifyAttendanceStatus(rec) : { bucket: 'Belum Absen' as const, label: 'Belum Absen' };
      const empKey = (emp.nama || emp.id).trim().toLowerCase();
      const assignedRole = optimisticRoles[empKey];
      rows.push({
        key: `emp-${emp.id}`,
        nama: emp.nama,
        email: emp.no_hp || '-',
        divisiJabatan: [emp.jabatan, emp.divisi].filter(Boolean).join(' · ') || '-',
        karyawanId: emp.id,
        peranHariIni: assignedRole,
        isFieldRoster: Boolean(assignedRole),
        attendanceStatus: cls.bucket,
        rawStatusLabel: cls.label,
        jamMasuk: rec ? formatJamWib(rec.jam_masuk) : '-',
        jamPulang: rec ? formatJamWib(rec.jam_pulang) : '-',
        lokasi: rec ? formatRecordLokasi(rec) : '-',
        lokasiPulang: rec?.lokasi_pulang,
        sortOrder: cls.bucket === 'Belum Absen' ? 4 : cls.bucket === 'Izin/Sakit' ? 2 : 1,
      });
    }

    // 3. Unmatched attendance records on selectedDate
    for (const rec of sortedRecords) {
      if (matchedRecordIds.has(rec.id)) continue;
      matchedRecordIds.add(rec.id);
      const cls = classifyAttendanceStatus(rec);
      rows.push({
        key: `abs-${rec.id}`,
        nama: rec.nama_karyawan || 'Karyawan',
        email: '-',
        divisiJabatan: rec.divisi || 'Operasional',
        profileId: rec.user_id,
        karyawanId: rec.karyawan_id || undefined,
        isFieldRoster: false,
        attendanceStatus: cls.bucket,
        rawStatusLabel: cls.label,
        jamMasuk: formatJamWib(rec.jam_masuk),
        jamPulang: formatJamWib(rec.jam_pulang),
        lokasi: formatRecordLokasi(rec),
        lokasiPulang: rec.lokasi_pulang,
        sortOrder: cls.bucket === 'Belum Absen' ? 4 : cls.bucket === 'Izin/Sakit' ? 2 : 1,
      });
    }

    rows.sort((a, b) => {
      if (a.isFieldRoster !== b.isFieldRoster) return a.isFieldRoster ? -1 : 1;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.nama.localeCompare(b.nama, 'id-ID');
    });

    let tepatWaktu = 0;
    let terlambat = 0;
    let izinSakit = 0;
    let belumAbsen = 0;
    for (const r of rows) {
      if (r.attendanceStatus === 'Hadir') tepatWaktu += 1;
      else if (r.attendanceStatus === 'Terlambat') terlambat += 1;
      else if (r.attendanceStatus === 'Izin/Sakit') izinSakit += 1;
      else belumAbsen += 1;
    }

    const rCounts: Record<DailyFieldRole, number> = {
      mandor: 0,
      laden: 0,
      driver: 0,
      karyawan_lapangan: 0,
    };
    for (const w of baseRoster) {
      rCounts[w.peran_hari_ini] += 1;
    }

    const mandors = rows.filter((r) => r.peranHariIni === 'mandor');

    return {
      unifiedRows: rows,
      stats: {
        tepatWaktu,
        terlambat,
        izinSakit,
        belumAbsen,
        totalHadir: tepatWaktu + terlambat,
        totalPersonel: rows.length,
        totalTimAktif: baseRoster.length,
      },
      roleCounts: rCounts,
      activeMandors: mandors,
    };
  }, [data, liveAbsensi, selectedDate, optimisticRoles]);

  const filteredRows = useMemo(() => {
    return unifiedRows.filter((row) => {
      if (subView === 'ROTASI' && !row.isFieldRoster && !row.peranHariIni) {
        return false;
      }
      if (quickFilter === 'Semua') return true;
      if (quickFilter === 'Hadir') {
        return row.attendanceStatus === 'Hadir' || row.attendanceStatus === 'Terlambat';
      }
      if (quickFilter === 'Belum Absen') {
        return row.attendanceStatus === 'Belum Absen';
      }
      return row.peranHariIni === quickFilter;
    });
  }, [unifiedRows, subView, quickFilter]);

  const handleAssignDailyRole = async (row: UnifiedWorkerRow, nextRole: DailyFieldRole) => {
    if (!canManageRoles || row.peranHariIni === nextRole) return;
    setSavingKey(row.key);
    setOptimisticRoles((prev) => ({ ...prev, [row.key]: nextRole }));
    try {
      await apiFetch('/api/penugasan-harian', {
        method: 'POST',
        token,
        body: {
          email: row.email !== '-' ? row.email : '',
          profile_id: row.profileId || '',
          anggota_id: row.anggotaId || '',
          nama: row.nama,
          peran_hari_ini: nextRole,
          mode: 'assign',
        },
      });
      await onRefresh();
      setOptimisticRoles((prev) => {
        const copy = { ...prev };
        delete copy[row.key];
        return copy;
      });
      onNotify(
        `${row.nama} kini bertugas sebagai ${DAILY_FIELD_ROLE_LABELS[nextRole]} (sinkron real-time).`
      );
    } catch (err) {
      setOptimisticRoles((prev) => {
        const copy = { ...prev };
        delete copy[row.key];
        return copy;
      });
      onNotify((err as Error).message || 'Gagal memperbarui peran harian.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const riwayatRotasi = useMemo(() => data.rotasi_mandor?.riwayat || [], [data.rotasi_mandor?.riwayat]);

  const kpiCards = [
    {
      label: 'Hadir Hari Ini',
      value: `${stats.tepatWaktu} / ${stats.totalPersonel}`,
      subtitle: `${stats.totalHadir} total hadir termasuk terlambat`,
      icon: UserCheck,
      accent: 'text-emerald-400',
    },
    {
      label: 'Terlambat / Izin',
      value: String(stats.terlambat + stats.izinSakit),
      subtitle: `${stats.terlambat} terlambat · ${stats.izinSakit} izin/sakit`,
      icon: UserMinus,
      accent: 'text-amber-400',
    },
    {
      label: 'Belum Absen',
      value: String(stats.belumAbsen),
      subtitle: `Belum absen pada ${formatTanggal(selectedDate)}`,
      icon: UserX,
      accent: 'text-slate-300',
    },
    {
      label: 'Komposisi Tim Aktif',
      value: String(stats.totalTimAktif),
      subtitle: `${roleCounts.mandor} Mandor · ${roleCounts.laden} Laden · ${roleCounts.driver} Driver · ${roleCounts.karyawan_lapangan} Karyawan`,
      icon: Users,
      accent: 'text-sky-400',
    },
  ];

  const subViewOptions: { id: SubView; label: string }[] = [
    { id: 'SEMUA', label: 'Semua Tim & Absensi' },
    { id: 'ROTASI', label: 'Rotasi Peran (8 Anggota)' },
    { id: 'MANIFEST', label: 'Manifest Armada & Alat' },
    { id: 'ABSENSI', label: 'Log Kehadiran' },
  ];

  const quickFilterOptions: { id: QuickFilter; label: string }[] = [
    { id: 'Semua', label: 'Semua' },
    { id: 'Hadir', label: 'Hadir' },
    { id: 'Belum Absen', label: 'Belum Absen' },
    { id: 'mandor', label: 'Mandor' },
    { id: 'laden', label: 'Laden' },
    { id: 'driver', label: 'Driver' },
    { id: 'karyawan_lapangan', label: 'Karyawan Lapangan' },
  ];

  const dateButtons = [
    { label: 'Kemarin', value: yesterdayWib },
    { label: 'Hari Ini', value: todayWib },
    { label: 'Besok', value: tomorrowWib },
  ];

  return (
    <BentoContainer className="space-y-5">
      <ToastContainer toasts={toasts} onDismiss={dismiss} />

      <BentoCard>
        <FeatureHeader
          icon={Users}
          title="Tim & Absensi"
          subtitle="Rotasi peran harian, daftar tim lapangan, manifest armada berangkat & kehadiran real-time 100% berbasis tombol"
          user={user}
        />
      </BentoCard>

      {/* BARIS ATAS — 4 Kartu Ringkasan Terpadu (100% .dark-metallic-card & .dark-metallic-number) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <BentoCard key={card.label}>
              <div className="dark-metallic-card p-4 sm:p-5 h-full flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-[#94A3B8]">{card.label}</span>
                  <div className="w-8 h-8 rounded-xl bg-white/[0.05] border border-slate-400/20 flex items-center justify-center shrink-0">
                    <Icon className={`w-4 h-4 ${card.accent}`} />
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-2xl sm:text-3xl leading-none tracking-tight dark-metallic-number font-mono-num">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] leading-snug">{card.subtitle}</p>
                </div>
              </div>
            </BentoCard>
          );
        })}
      </div>

      {/* BARIS TENGAH — Navigasi Sub-Tampilan & Filter Cepat 100% Tombol (Tanpa Kolom Ketik / Dropdown) */}
      <BentoCard>
        <div className="dark-metallic-card p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Sub-Tampilan Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {subViewOptions.map((tab) => {
                const isActive = subView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSubView(tab.id)}
                    className={`min-h-[38px] px-3.5 py-2 !rounded-full text-xs font-extrabold cursor-pointer transition-transform active:scale-95 ${
                      isActive ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tanggal Cepat & Segarkan */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#94A3B8] mr-1">
                <Calendar className="w-3.5 h-3.5 text-sky-400" />
                <span>{formatTanggal(selectedDate)}</span>
              </div>
              {dateButtons.map((d) => {
                const isSelected = selectedDate === d.value;
                return (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => setSelectedDate(d.value)}
                    className={`min-h-[34px] px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                      isSelected ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="btn-silver-neu-3d min-h-[34px] px-3.5 py-1.5 !rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Segarkan</span>
              </button>
            </div>
          </div>

          {/* Filter Status & Peran Cepat (1-Klik) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-400/15">
            <div className="flex flex-wrap items-center gap-1.5">
              {quickFilterOptions.map((f) => {
                const isActive = quickFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setQuickFilter(f.id)}
                    className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                      isActive ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-bold text-[#94A3B8]">
              Menampilkan <span className="dark-metallic-number font-mono-num text-sm">{filteredRows.length}</span>{' '}
              dari <span className="dark-metallic-number font-mono-num text-sm">{unifiedRows.length}</span> personel
            </span>
          </div>
        </div>
      </BentoCard>

      {/* Highlight Mandor Aktif Hari Ini (ditampilkan pada sub-tampilan Rotasi Peran) */}
      {subView === 'ROTASI' && (
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400">
                  Mandor Aktif Hari Ini · {data.rotasi_mandor?.nama_tim || 'Tim Lapangan'}
                </p>
                <p className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                  {activeMandors.length > 0
                    ? activeMandors.map((m) => m.nama).join(', ')
                    : 'Belum ada Mandor ditunjuk'}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Klik tombol peran pada baris anggota di bawah untuk memindahkan peran harian secara real-time.
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <span className="text-[11px] text-[#94A3B8] block">Total Mandor Ditunjuk</span>
              <span className="text-2xl dark-metallic-number font-mono-num">{roleCounts.mandor}</span>
            </div>
          </div>
        </BentoCard>
      )}

      {/* BARIS BAWAH 1 — Tabel / Kartu Gabungan Personel, Kehadiran & Rotasi Peran */}
      {subView !== 'MANIFEST' && (
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                  {subView === 'ABSENSI'
                    ? 'Log Kehadiran Karyawan & Tim Lapangan'
                    : 'Personel, Kehadiran & Rotasi Peran Harian'}
                </h3>
              </div>
              <span className="text-[11px] text-[#94A3B8]">
                {canManageRoles
                  ? 'Klik langsung tombol Mandor / Laden / Driver / Karyawan untuk ganti peran 1-klik'
                  : 'Mode pantau real-time'}
              </span>
            </div>

            {/* Tabel Desktop */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8] uppercase tracking-wider">
                    <th className="py-3 pr-4">Nama &amp; Jabatan</th>
                    <th className="py-3 px-3">Status &amp; Jam Absensi</th>
                    <th className="py-3 px-3">Lokasi</th>
                    <th className="py-3 pl-3 text-right">
                      {subView === 'ABSENSI' ? 'Peran / Divisi' : 'Peran Tugas Hari Ini'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-400/15 text-xs">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-[#94A3B8]">
                        Belum ada data personel atau kehadiran untuk filter yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const isSaving = savingKey === row.key;
                      return (
                        <tr key={row.key} className="hover:bg-white/[0.02] transition-colors">
                          <td className="py-3 pr-4 align-middle">
                            <div className="flex items-center gap-2">
                              {row.peranHariIni === 'mandor' && (
                                <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              )}
                              <div>
                                <p className="font-extrabold text-[#F8FAFC] whitespace-nowrap">
                                  {row.nama}
                                </p>
                                <p className="text-[11px] text-[#94A3B8] truncate max-w-[230px]">
                                  {row.divisiJabatan}
                                  {row.email !== '-' ? ` · ${row.email}` : ''}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${STATUS_BADGE_CLASSES[row.attendanceStatus]}`}
                                >
                                  {row.rawStatusLabel}
                                </span>
                                {row.jamMasuk !== '-' && (
                                  <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[#F8FAFC]">
                                    <Clock className="w-3 h-3 text-emerald-400" />
                                    {row.jamMasuk}
                                    {row.jamPulang !== '-' ? ` – ${row.jamPulang}` : ''} WIB
                                  </span>
                                )}
                              </div>
                              {row.roleSource && (
                                <span className="text-[10px] text-[#94A3B8]">
                                  Tugas: {DAILY_ROLE_SOURCE_LABELS[row.roleSource]}
                                  {row.roleUpdatedAt ? ` · ${formatJamWib(row.roleUpdatedAt)} WIB` : ''}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 align-middle max-w-[220px]">
                            {row.lokasi !== '-' ? (
                              <div className="space-y-0.5">
                                <p className="text-[11px] text-[#CBD5E1] flex items-start gap-1">
                                  <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-sky-400" />
                                  <span className="truncate" title={row.lokasi}>
                                    {row.lokasi}
                                  </span>
                                </p>
                                {row.lokasiPulang && row.lokasiPulang !== row.lokasi && (
                                  <p
                                    className="text-[10px] text-[#94A3B8] pl-4 truncate"
                                    title={`Pulang: ${row.lokasiPulang}`}
                                  >
                                    Pulang: {row.lokasiPulang}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#94A3B8]">-</span>
                            )}
                          </td>

                          <td className="py-3 pl-3 align-middle text-right whitespace-nowrap">
                            {subView === 'ABSENSI' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/[0.05] border border-slate-400/25 text-[#E2E8F0]">
                                {row.peranHariIni
                                  ? DAILY_FIELD_ROLE_LABELS[row.peranHariIni]
                                  : row.divisiJabatan}
                              </span>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 justify-end">
                                {isSaving && (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400 mr-1" />
                                )}
                                {DAILY_FIELD_ROLES.map((roleOpt) => {
                                  const isSelected = row.peranHariIni === roleOpt;
                                  const RIcon = ROLE_ICON_MAP[roleOpt];
                                  return (
                                    <button
                                      key={roleOpt}
                                      type="button"
                                      disabled={!canManageRoles || isSaving || isSelected}
                                      onClick={() => handleAssignDailyRole(row, roleOpt)}
                                      className={`min-h-[30px] px-2.5 py-1 !rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 transition-transform ${
                                        isSelected
                                          ? 'btn-silver-neu-3d'
                                          : 'btn-neu text-[#CBD5E1]'
                                      } ${canManageRoles ? 'cursor-pointer active:scale-95' : 'cursor-default opacity-80'}`}
                                    >
                                      <RIcon className="w-3 h-3" />
                                      <span>{SHORT_ROLE_LABELS[roleOpt]}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Kartu Responsif Mobile & Tablet */}
            <div className="lg:hidden space-y-3">
              {filteredRows.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#94A3B8]">
                  Belum ada data personel atau kehadiran untuk filter yang dipilih.
                </p>
              ) : (
                filteredRows.map((row) => {
                  const isSaving = savingKey === row.key;
                  return (
                    <div key={row.key} className="dark-metallic-card p-3.5 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {row.peranHariIni === 'mandor' && (
                              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <p className="font-extrabold text-[#F8FAFC] truncate">{row.nama}</p>
                          </div>
                          <p className="text-[11px] text-[#94A3B8] truncate">{row.divisiJabatan}</p>
                        </div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-extrabold shrink-0 ${STATUS_BADGE_CLASSES[row.attendanceStatus]}`}
                        >
                          {row.rawStatusLabel}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-400/15">
                        <div>
                          <span className="text-[10px] text-[#94A3B8] block">Jam Masuk</span>
                          <span className="font-mono-num font-bold text-[#F8FAFC]">
                            {row.jamMasuk !== '-' ? `${row.jamMasuk} WIB` : '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-[#94A3B8] block">Jam Pulang</span>
                          <span className="font-mono-num font-semibold text-[#CBD5E1]">
                            {row.jamPulang !== '-' ? `${row.jamPulang} WIB` : '-'}
                          </span>
                        </div>
                      </div>

                      {row.lokasi !== '-' && (
                        <p className="text-[11px] text-[#94A3B8] flex items-start gap-1.5">
                          <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-sky-400" />
                          <span className="break-words">{row.lokasi}</span>
                        </p>
                      )}

                      {subView !== 'ABSENSI' && (
                        <div className="pt-2 border-t border-slate-400/15 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-[#94A3B8]">
                              Peran Tugas Hari Ini
                            </span>
                            {isSaving && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-sky-400">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Menyimpan...
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {DAILY_FIELD_ROLES.map((roleOpt) => {
                              const isSelected = row.peranHariIni === roleOpt;
                              return (
                                <button
                                  key={roleOpt}
                                  type="button"
                                  disabled={!canManageRoles || isSaving || isSelected}
                                  onClick={() => handleAssignDailyRole(row, roleOpt)}
                                  className={`min-h-[32px] px-1.5 py-1 !rounded-full text-[10px] font-extrabold text-center truncate ${
                                    isSelected
                                      ? 'btn-silver-neu-3d'
                                      : 'btn-neu text-[#CBD5E1]'
                                  } ${canManageRoles ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                                >
                                  {SHORT_ROLE_LABELS[roleOpt]}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </BentoCard>
      )}

      {/* BARIS BAWAH 2 — Manifest Keberangkatan & Alat Dibawa (berdampingan 2 kartu .dark-metallic-card) */}
      {(subView === 'SEMUA' || subView === 'MANIFEST') && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ManifestTimPanel
            data={data}
            user={user}
            token={token}
            canCreate={canManageManifest}
            canUpdateStatus={canManageManifest}
            compact={subView === 'SEMUA'}
            title="Armada & Tim Berangkat Hari Ini"
            subtitle="Tersinkron real-time dengan input Manifest Driver & Mandor."
            onRefresh={onRefresh}
            onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
          />
          <AlatDibawaPanel
            data={data}
            token={token}
            mode="readonly"
            compact={subView === 'SEMUA'}
            title="Alat Dibawa ke Lapangan (Input Laden)"
            subtitle="Daftar alat kerja yang dibawa tim hari ini."
            onRefresh={onRefresh}
            onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
          />
        </div>
      )}

      {/* Riwayat Rotasi & Penugasan Harian (ditampilkan pada sub-tampilan Rotasi Peran) */}
      {subView === 'ROTASI' && (
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                  Riwayat Pergantian Peran &amp; Mandor
                </h3>
              </div>
              <span className="text-[11px] text-[#94A3B8]">
                <span className="dark-metallic-number font-mono-num">{riwayatRotasi.length}</span> catatan
              </span>
            </div>
            {riwayatRotasi.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">Belum ada riwayat rotasi atau penugasan peran.</p>
            ) : (
              <div className="space-y-2">
                {riwayatRotasi.slice(0, 10).map((log) => (
                  <div
                    key={log.id}
                    className="dark-metallic-card px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs"
                  >
                    <div>
                      <span className="font-bold text-amber-400">{log.mandor_baru_nama}</span>{' '}
                      <span className="text-[#94A3B8]">sebelumnya</span>{' '}
                      <span className="font-semibold text-[#F8FAFC]">{log.mandor_sebelumnya_nama}</span>
                      {log.catatan && (
                        <p className="text-[11px] text-[#94A3B8] mt-0.5">{log.catatan}</p>
                      )}
                    </div>
                    <div className="text-[11px] text-[#94A3B8] inline-flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>
                        {formatTanggal(log.tanggal)} · oleh {log.ditunjuk_oleh}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </BentoCard>
      )}

      {/* Feed Real-Time Laporan Persiapan Keberangkatan (Laden -> Staf Teknik) */}
      {(user.role === 'staf_teknik' || isOfficeOrSuperAdmin(user.role)) && (
        <BentoCard>
          <PersiapanKeberangkatanFeedCard
            items={data.persiapan_keberangkatan || []}
            maxItems={4}
          />
        </BentoCard>
      )}
    </BentoContainer>
  );
};
