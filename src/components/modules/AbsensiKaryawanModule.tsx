import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  Clock,
  Filter,
  MapPin,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
  UserX,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { AbsensiRecord, AppDataset, Karyawan, UserProfile } from '../../types';
import { formatJamWib, formatTanggal } from '../../utils/format';
import { BentoCard, BentoContainer } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { ToastContainer, useToast } from '../ToastNotification';

interface AbsensiKaryawanModuleProps {
  data: AppDataset;
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

type CanonicalAttendanceStatus = 'Hadir' | 'Terlambat' | 'Izin/Sakit' | 'Belum Absen';

type StatusFilter = 'Semua' | CanonicalAttendanceStatus;

interface AttendanceDisplayRow {
  key: string;
  karyawanId?: string;
  userId?: string;
  namaKaryawan: string;
  divisi: string;
  jamMasuk: string;
  jamPulang: string;
  lokasi: string;
  lokasiPulang?: string;
  status: CanonicalAttendanceStatus;
  rawStatusLabel: string;
  jarakMasukMeter?: number;
  modeSimulasi?: boolean;
  sortOrder: number;
}

function getTodayWibDate(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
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
  const lokasiPulang = row.lokasi_pulang ? String(row.lokasi_pulang) : undefined;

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
    lokasi_pulang: lokasiPulang,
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
    const label = lower.includes('sakit') && !lower.includes('izin')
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

const STATUS_BADGE_CLASSES: Record<CanonicalAttendanceStatus, string> = {
  Hadir:
    'bg-emerald-500/15 text-emerald-400 border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300',
  Terlambat:
    'bg-amber-500/15 text-amber-500 border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300',
  'Izin/Sakit':
    'bg-sky-500/15 text-sky-500 border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300',
  'Belum Absen':
    'bg-slate-500/15 text-slate-500 border-slate-500/30 dark:bg-slate-400/10 dark:text-slate-300',
};

export const AbsensiKaryawanModule: React.FC<AbsensiKaryawanModuleProps> = ({
  data,
  user,
  onRefresh,
}) => {
  const todayWib = useMemo(() => getTodayWibDate(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayWib);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);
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

  // Subscription Real-Time Supabase ke tabel public.absensi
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
      .channel('realtime-absensi')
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
            if (updated.tanggal === selectedDateRef.current) {
              if (updated.jam_pulang) {
                showToast(
                  'success',
                  `${updated.nama_karyawan} baru saja Absen Pulang pukul ${formatJamWib(updated.jam_pulang)} WIB.`,
                  'Pembaruan Absensi'
                );
              } else {
                showToast(
                  'info',
                  `Data absensi ${updated.nama_karyawan} telah diperbarui.`,
                  'Pembaruan Absensi'
                );
              }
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
      .subscribe();

    return () => {
      window.clearTimeout(refreshTimer);
      void client.removeChannel(channel);
    };
  }, [showToast]);

  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await onRefresh();
      showToast('success', 'Data kehadiran terbaru telah dimuat.', 'Sinkronisasi Selesai');
    } catch (err) {
      showToast('error', (err as Error).message || 'Gagal memuat data absensi terbaru.');
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh, showToast]);

  const { allRows, stats } = useMemo(() => {
    const recordsOnDate = liveAbsensi.filter(
      (a) => normalizeDateKey(a.tanggal) === selectedDate
    );

    const recordByKarId = new Map<string, AbsensiRecord>();
    const unmatchedRecords: AbsensiRecord[] = [];
    const activeEmployees = data.karyawan.filter((k) => k.status_aktif !== false);
    const activeByName = new Map<string, Karyawan>();
    for (const emp of activeEmployees) {
      activeByName.set(emp.nama.trim().toLowerCase(), emp);
    }

    for (const rec of recordsOnDate) {
      if (rec.karyawan_id && karyawanById.has(rec.karyawan_id)) {
        const existing = recordByKarId.get(rec.karyawan_id);
        if (!existing || rec.created_at > existing.created_at) {
          recordByKarId.set(rec.karyawan_id, rec);
        }
      } else {
        const byName = activeByName.get(rec.nama_karyawan.trim().toLowerCase());
        if (byName) {
          const existing = recordByKarId.get(byName.id);
          if (!existing || rec.created_at > existing.created_at) {
            recordByKarId.set(byName.id, rec);
          }
        } else {
          unmatchedRecords.push(rec);
        }
      }
    }

    const rows: AttendanceDisplayRow[] = [];
    let countTepatWaktu = 0;
    let countTerlambat = 0;
    let countIzinSakit = 0;
    let countBelumAbsen = 0;

    for (const emp of activeEmployees) {
      const rec = recordByKarId.get(emp.id);
      if (rec) {
        const { bucket, label } = classifyAttendanceStatus(rec);
        if (bucket === 'Hadir') countTepatWaktu += 1;
        else if (bucket === 'Terlambat') countTerlambat += 1;
        else if (bucket === 'Izin/Sakit') countIzinSakit += 1;
        else countBelumAbsen += 1;

        rows.push({
          key: `rec-${rec.id}`,
          karyawanId: emp.id,
          userId: rec.user_id,
          namaKaryawan: emp.nama || rec.nama_karyawan,
          divisi: emp.divisi || rec.divisi || '-',
          jamMasuk: formatJamWib(rec.jam_masuk),
          jamPulang: formatJamWib(rec.jam_pulang),
          lokasi: formatRecordLokasi(rec),
          lokasiPulang: rec.lokasi_pulang,
          status: bucket,
          rawStatusLabel: label,
          jarakMasukMeter: rec.jarak_masuk_meter,
          modeSimulasi: rec.mode_simulasi,
          sortOrder: bucket === 'Belum Absen' ? 3 : bucket === 'Izin/Sakit' ? 2 : 0,
        });
      } else {
        countBelumAbsen += 1;
        rows.push({
          key: `absent-${emp.id}`,
          karyawanId: emp.id,
          namaKaryawan: emp.nama,
          divisi: emp.divisi || '-',
          jamMasuk: '-',
          jamPulang: '-',
          lokasi: '-',
          status: 'Belum Absen',
          rawStatusLabel: 'Belum Absen',
          sortOrder: 4,
        });
      }
    }

    for (const rec of unmatchedRecords) {
      const { bucket, label } = classifyAttendanceStatus(rec);
      if (bucket === 'Hadir') countTepatWaktu += 1;
      else if (bucket === 'Terlambat') countTerlambat += 1;
      else if (bucket === 'Izin/Sakit') countIzinSakit += 1;
      else countBelumAbsen += 1;

      rows.push({
        key: `unmatched-${rec.id}`,
        karyawanId: rec.karyawan_id || undefined,
        userId: rec.user_id,
        namaKaryawan: rec.nama_karyawan || 'Karyawan',
        divisi: rec.divisi || '-',
        jamMasuk: formatJamWib(rec.jam_masuk),
        jamPulang: formatJamWib(rec.jam_pulang),
        lokasi: formatRecordLokasi(rec),
        lokasiPulang: rec.lokasi_pulang,
        status: bucket,
        rawStatusLabel: label,
        jarakMasukMeter: rec.jarak_masuk_meter,
        modeSimulasi: rec.mode_simulasi,
        sortOrder: bucket === 'Belum Absen' ? 3 : bucket === 'Izin/Sakit' ? 2 : 0,
      });
    }

    rows.sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      if (a.jamMasuk !== '-' && b.jamMasuk !== '-') {
        return b.jamMasuk.localeCompare(a.jamMasuk);
      }
      return a.namaKaryawan.localeCompare(b.namaKaryawan, 'id-ID');
    });

    const totalHadir = countTepatWaktu + countTerlambat;

    return {
      allRows: rows,
      stats: {
        totalHadir,
        tepatWaktu: countTepatWaktu,
        terlambat: countTerlambat,
        izinSakit: countIzinSakit,
        belumAbsen: countBelumAbsen,
        totalKaryawan: rows.length,
      },
    };
  }, [liveAbsensi, data.karyawan, karyawanById, selectedDate]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((row) => {
      if (statusFilter !== 'Semua' && row.status !== statusFilter) return false;
      if (
        q &&
        !row.namaKaryawan.toLowerCase().includes(q) &&
        !row.divisi.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allRows, statusFilter, searchQuery]);

  const statCards = [
    {
      label: 'Total Hadir',
      value: stats.totalHadir,
      subtitle: `${stats.tepatWaktu} tepat waktu dari ${stats.totalKaryawan} karyawan`,
      icon: UserCheck,
      accent: 'text-emerald-400',
    },
    {
      label: 'Terlambat',
      value: stats.terlambat,
      subtitle: 'Melewati batas toleransi jam masuk',
      icon: Clock,
      accent: 'text-amber-400',
    },
    {
      label: 'Izin / Sakit',
      value: stats.izinSakit,
      subtitle: 'Tidak masuk dengan keterangan resmi',
      icon: UserMinus,
      accent: 'text-sky-400',
    },
    {
      label: 'Belum Absen',
      value: stats.belumAbsen,
      subtitle: `Belum tercatat pada ${formatTanggal(selectedDate)}`,
      icon: UserX,
      accent: 'text-slate-300',
    },
  ];

  return (
    <BentoContainer className="space-y-6">
      <ToastContainer toasts={toasts} onDismiss={dismiss} />

      <BentoCard>
        <FeatureHeader
          icon={CalendarCheck}
          title="Absensi Karyawan"
          subtitle="Pemantauan kehadiran harian secara real-time untuk seluruh tim operasional"
          user={user}
        />
      </BentoCard>

      {/* 4 Kartu Statistik Harian (Dark Metallic Card 3D di Mode Gelap) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <BentoCard key={card.label}>
              <div className="dark-metallic-card p-5 sm:p-6 h-full flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs sm:text-sm font-semibold text-[#94A3B8]">
                    {card.label}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-slate-400/20 flex items-center justify-center shrink-0">
                    <Icon className={`w-4.5 h-4.5 ${card.accent}`} />
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-4xl sm:text-[42px] leading-none tracking-tight text-balance-silver">
                    {card.value}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#94A3B8]">{card.subtitle}</p>
                </div>
              </div>
            </BentoCard>
          );
        })}
      </div>

      {/* Panel Filter & Tabel Kehadiran Real-Time */}
      <BentoCard>
        <div className="dark-metallic-card p-5 sm:p-6 space-y-5">
          {/* Baris Filter */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 flex-1">
              {/* Filter Tanggal */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#94A3B8] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Tanggal</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value || todayWib)}
                    className="neu-inset w-full px-3.5 py-2.5 text-xs font-semibold text-[#F8FAFC] outline-none"
                  />
                  {selectedDate !== todayWib && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(todayWib)}
                      className="btn-neu px-3 py-2.5 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                    >
                      Hari Ini
                    </button>
                  )}
                </div>
              </div>

              {/* Filter Status */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#94A3B8] flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5" />
                  <span>Status Kehadiran</span>
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="neu-inset w-full px-3.5 py-2.5 text-xs font-semibold text-[#F8FAFC] outline-none cursor-pointer"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Hadir">Hadir</option>
                  <option value="Terlambat">Terlambat</option>
                  <option value="Izin/Sakit">Izin / Sakit</option>
                  <option value="Belum Absen">Belum Absen</option>
                </select>
              </div>

              {/* Kolom Pencarian Nama Karyawan */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#94A3B8] flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5" />
                  <span>Cari Nama Karyawan</span>
                </label>
                <div className="neu-inset flex items-center gap-2 px-3.5 py-2.5">
                  <Search className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ketik nama atau divisi..."
                    className="w-full bg-transparent text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/70 outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-2 text-xs text-[#94A3B8] shrink-0">
              <div className="lg:text-right">
                <p className="font-semibold text-[#F8FAFC]">{formatTanggal(selectedDate)}</p>
                <p>
                  Menampilkan <span className="font-mono-num font-bold">{filteredRows.length}</span>{' '}
                  dari <span className="font-mono-num font-bold">{allRows.length}</span> data
                </p>
              </div>
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="btn-neu px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Segarkan</span>
              </button>
            </div>
          </div>

          {/* Tabel Desktop */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8] uppercase tracking-wider">
                  <th className="py-3.5 pr-4">Nama Karyawan</th>
                  <th className="py-3.5 px-4">Divisi</th>
                  <th className="py-3.5 px-4">Jam Masuk</th>
                  <th className="py-3.5 px-4">Jam Pulang</th>
                  <th className="py-3.5 px-4">Lokasi</th>
                  <th className="py-3.5 pl-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/15 text-xs">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#94A3B8]">
                      Tidak ada data kehadiran yang cocok dengan filter tanggal atau pencarian Anda.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr
                      key={row.key}
                      className="hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3.5 pr-4 font-bold text-[#F8FAFC] whitespace-nowrap">
                        {row.namaKaryawan}
                      </td>
                      <td className="py-3.5 px-4 text-[#CBD5E1] whitespace-nowrap">
                        {row.divisi}
                      </td>
                      <td className="py-3.5 px-4 font-mono-num font-bold text-[#F8FAFC] whitespace-nowrap">
                        {row.jamMasuk !== '-' ? `${row.jamMasuk} WIB` : '-'}
                      </td>
                      <td className="py-3.5 px-4 font-mono-num font-semibold text-[#CBD5E1] whitespace-nowrap">
                        {row.jamPulang !== '-' ? `${row.jamPulang} WIB` : '-'}
                      </td>
                      <td className="py-3.5 px-4 max-w-[280px]">
                        {row.lokasi !== '-' ? (
                          <div className="space-y-0.5">
                            <p className="text-[#CBD5E1] flex items-start gap-1.5 leading-snug">
                              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#94A3B8]" />
                              <span className="truncate" title={row.lokasi}>
                                {row.lokasi}
                              </span>
                            </p>
                            {row.lokasiPulang && row.lokasiPulang !== row.lokasi && (
                              <p
                                className="text-[10px] text-[#94A3B8] pl-5 truncate"
                                title={`Pulang: ${row.lokasiPulang}`}
                              >
                                Pulang: {row.lokasiPulang}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">-</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold ${STATUS_BADGE_CLASSES[row.status]}`}
                        >
                          {row.rawStatusLabel}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Tampilan Kartu Responsif Mobile */}
          <div className="md:hidden space-y-3">
            {filteredRows.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#94A3B8]">
                Tidak ada data kehadiran yang cocok dengan filter Anda.
              </p>
            ) : (
              filteredRows.map((row) => (
                <div
                  key={row.key}
                  className="neu-inset p-4 space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#F8FAFC] truncate">{row.namaKaryawan}</p>
                      <p className="text-[11px] text-[#94A3B8] truncate">{row.divisi}</p>
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${STATUS_BADGE_CLASSES[row.status]}`}
                    >
                      {row.rawStatusLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-400/15">
                    <div>
                      <p className="text-[10px] text-[#94A3B8]">Jam Masuk</p>
                      <p className="font-mono-num font-bold text-[#F8FAFC]">
                        {row.jamMasuk !== '-' ? `${row.jamMasuk} WIB` : '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#94A3B8]">Jam Pulang</p>
                      <p className="font-mono-num font-semibold text-[#CBD5E1]">
                        {row.jamPulang !== '-' ? `${row.jamPulang} WIB` : '-'}
                      </p>
                    </div>
                  </div>
                  {row.lokasi !== '-' && (
                    <p className="text-[11px] text-[#94A3B8] flex items-start gap-1.5 pt-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span className="break-words">{row.lokasi}</span>
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </BentoCard>
    </BentoContainer>
  );
};
