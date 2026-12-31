import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Crown,
  Fuel,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RefreshCw,
  Send,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  DAILY_FIELD_ROLES,
  DAILY_FIELD_ROLE_LABELS,
  isFieldWorkerRole,
  type AbsensiRecord,
  type AppDataset,
  type DailyFieldRole,
  type KinerjaKaryawan,
  type MakanBbm,
  type ModuleId,
  type PenugasanHarianEntry,
  type UserProfile,
} from '../../types';
import {
  DAILY_ROLE_BADGE_STYLES,
  DAILY_ROLE_DESCRIPTIONS,
  DAILY_ROLE_SOURCE_LABELS,
  resolveEffectiveDailyRole,
} from '../../utils/dailyRole';
import { formatJamWib, formatRupiah, formatTanggal, NAMA_BULAN } from '../../utils/format';
import { calculateHaversineDistanceMeters } from '../../utils/geofencing';
import { computeEmployeePerformance } from '../../utils/kinerja';
import {
  PROYEK_STATUS_BADGE,
  calcProjectProgress,
  isFieldActiveProject,
} from '../../utils/projectWorkflow';
import { BentoCard, BentoContainer, BentoFrameGroup } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { DonutRing3DChart } from '../DonutRing3DChart';
import { ReceiptUpload } from '../ReceiptUpload';
import { StatusLabel } from '../StatusLabel';
import { ToastContainer, useToast } from '../ToastNotification';

interface DashboardKaryawanModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
  onUserUpdated: (updated: UserProfile) => void;
  effectiveDailyRole?: DailyFieldRole;
  dailyRoleEntry?: PenugasanHarianEntry;
  onNavigate?: (mod: ModuleId) => void;
}

function getWibClockInfo(): { dateStr: string; timeStr: string } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    timeStr: `${hour}:${map.minute}:${map.second}`,
  };
}

export const DashboardKaryawanModule: React.FC<DashboardKaryawanModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
  onUserUpdated,
  effectiveDailyRole: propDailyRole,
  dailyRoleEntry: propDailyRoleEntry,
  onNavigate,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [clock, setClock] = useState(getWibClockInfo);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(
    null
  );
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [simulasiKantor, setSimulasiKantor] = useState(false);

  const [absenBusy, setAbsenBusy] = useState<'IN' | 'OUT' | null>(null);
  const [localTodayOverride, setLocalTodayOverride] = useState<AbsensiRecord | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [historyTab, setHistoryTab] = useState<'GAJI' | 'MAKAN_BBM'>('GAJI');
  const [showClaimPanel, setShowClaimPanel] = useState(false);
  const [claimJenis, setClaimJenis] = useState<MakanBbm['jenis']>('Uang Makan');
  const [claimNominal, setClaimNominal] = useState<number>(50000);
  const [claimLokasi, setClaimLokasi] = useState<string>('');
  const [claimKetPreset, setClaimKetPreset] = useState<string>('Makan siang tim lapangan');
  const [claimNotaUrl, setClaimNotaUrl] = useState<string | undefined>(undefined);
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const { toasts, showToast, dismiss } = useToast();

  const resolvedDaily = useMemo(
    () =>
      propDailyRole
        ? { role: propDailyRole, entry: propDailyRoleEntry }
        : resolveEffectiveDailyRole(user, data.rotasi_mandor, data.pekerja_lapangan),
    [propDailyRole, propDailyRoleEntry, user, data.rotasi_mandor, data.pekerja_lapangan]
  );
  const activeDailyRole = resolvedDaily.role;
  const activeDailyEntry = resolvedDaily.entry;
  const isFieldWorker = isFieldWorkerRole(user.role);

  const [selectedDailyRole, setSelectedDailyRole] = useState<DailyFieldRole>(activeDailyRole);
  const [savingSelfRole, setSavingSelfRole] = useState(false);

  useEffect(() => {
    setSelectedDailyRole(activeDailyRole);
  }, [activeDailyRole]);

  const handleApplySelfDailyRole = async () => {
    if (!isFieldWorker || selectedDailyRole === activeDailyRole) return;
    setSavingSelfRole(true);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/penugasan-harian', {
        method: 'POST',
        token,
        body: {
          peran_hari_ini: selectedDailyRole,
          mode: 'self_assign',
          catatan: 'Pergantian tugas cepat oleh pekerja lapangan',
        },
      });
      onUserUpdated({ ...user, peran_hari_ini: selectedDailyRole });
      await onRefresh();
      const msg = `Peran tugas hari ini diperbarui menjadi ${DAILY_FIELD_ROLE_LABELS[selectedDailyRole]}. Tab dashboard otomatis menyesuaikan!`;
      setFeedback(msg);
      showToast('success', msg, 'Peran Harian Diperbarui');
    } catch (err) {
      const msg = (err as Error).message || 'Gagal memperbarui peran tugas hari ini.';
      setError(msg);
      showToast('error', msg, 'Gagal Ubah Peran');
    } finally {
      setSavingSelfRole(false);
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(getWibClockInfo());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const fetchGpsPosition = () => {
    if (!navigator.geolocation) {
      setGpsError('Browser tidak mendukung GPS. Aktifkan Mode Simulasi Lokasi Kantor untuk demo.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === 1
            ? 'Izin lokasi GPS ditolak perangkat. Izinkan lokasi atau aktifkan Mode Simulasi Lokasi Kantor.'
            : 'Gagal mendapatkan sinyal GPS akurat. Anda dapat mengaktifkan Mode Simulasi Lokasi Kantor.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  useEffect(() => {
    fetchGpsPosition();
  }, []);

  const myKaryawan = useMemo(() => {
    if (user.karyawan_id) {
      const byId = data.karyawan.find((k) => k.id === user.karyawan_id);
      if (byId) return byId;
    }
    const byName = data.karyawan.find(
      (k) => k.nama.trim().toLowerCase() === user.nama_lengkap.trim().toLowerCase()
    );
    return byName || data.karyawan[0] || null;
  }, [data.karyawan, user]);

  const activeClaimLocations = useMemo(() => {
    const projectLocs = (data.proyek || [])
      .filter((p) => p.status !== 'Ditolak' && p.status !== 'Selesai')
      .map((p) => p.lokasi || p.nama_proyek)
      .filter(Boolean);
    return Array.from(new Set([...projectLocs, 'Operasional Harian PT SMSI'])).slice(0, 6);
  }, [data.proyek]);

  const handleSubmitMakanBbmClaim = async () => {
    if (!myKaryawan) {
      const msg = 'Data master karyawan akun Anda belum terhubung.';
      setError(msg);
      showToast('error', msg, 'Gagal Kirim Klaim');
      return;
    }
    const targetLokasi = claimLokasi || activeClaimLocations[0] || 'Operasional Harian PT SMSI';
    setSubmittingClaim(true);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/makan-bbm', {
        method: 'POST',
        token,
        body: {
          tanggal: clock.dateStr,
          karyawan_id: myKaryawan.id,
          jenis: claimJenis,
          nominal: claimNominal,
          lokasi_proyek: targetLokasi,
          keterangan: claimKetPreset,
          foto_nota_url: claimNotaUrl,
        },
      });
      setClaimNotaUrl(undefined);
      setShowClaimPanel(false);
      setHistoryTab('MAKAN_BBM');
      await onRefresh();
      const msg = `Klaim ${claimJenis} (${formatRupiah(claimNominal)}) terkirim real-time ke Keuangan!`;
      setFeedback(msg);
      showToast('success', msg, 'Klaim Terkirim');
    } catch (err) {
      const msg = (err as Error).message || 'Gagal mengirim klaim Makan & BBM.';
      setError(msg);
      showToast('error', msg, 'Gagal Kirim Klaim');
    } finally {
      setSubmittingClaim(false);
    }
  };

  const settings = data.pengaturan_absensi || {
    jam_masuk: '08:00',
    toleransi_terlambat_menit: 15,
    jam_pulang: '17:00',
    nama_lokasi: 'Kantor Pusat & Gudang PT SMSI (Cikokol)',
    latitude: -6.178306,
    longitude: 106.631889,
    radius_meter: 150,
    updated_at: '',
  };

  const jarakAktualMeter = useMemo(() => {
    if (simulasiKantor) return 0;
    if (!gpsCoords) return null;
    return calculateHaversineDistanceMeters(
      gpsCoords.lat,
      gpsCoords.lng,
      settings.latitude,
      settings.longitude
    );
  }, [gpsCoords, settings.latitude, settings.longitude, simulasiKantor]);

  const isWithinGeofence =
    simulasiKantor || (jarakAktualMeter !== null && jarakAktualMeter <= settings.radius_meter);

  const myAbsensi = useMemo(() => {
    const matched = data.absensi.filter(
      (a) =>
        (Boolean(a.user_id) && a.user_id === user.id) ||
        (Boolean(myKaryawan) && a.karyawan_id === myKaryawan?.id)
    );
    if (!localTodayOverride) return matched;
    const idx = matched.findIndex(
      (a) => a.id === localTodayOverride.id || a.tanggal === localTodayOverride.tanggal
    );
    if (idx === -1) return [localTodayOverride, ...matched];
    const next = [...matched];
    next[idx] = { ...next[idx], ...localTodayOverride };
    return next;
  }, [data.absensi, myKaryawan, user.id, localTodayOverride]);

  const todayRecord = useMemo(
    () => myAbsensi.find((a) => a.tanggal === clock.dateStr) || null,
    [myAbsensi, clock.dateStr]
  );

  useEffect(() => {
    if (!localTodayOverride) return;
    const synced = data.absensi.find(
      (a) => a.id === localTodayOverride.id || a.tanggal === localTodayOverride.tanggal
    );
    if (
      synced &&
      Boolean(synced.jam_masuk) === Boolean(localTodayOverride.jam_masuk) &&
      Boolean(synced.jam_pulang) === Boolean(localTodayOverride.jam_pulang)
    ) {
      setLocalTodayOverride(null);
    }
  }, [data.absensi, localTodayOverride]);

  const perfSummary = useMemo(() => {
    if (!myKaryawan) return null;
    const map = new Map<string, KinerjaKaryawan>();
    for (const k of data.kinerja_karyawan || []) map.set(k.karyawan_id, k);
    return computeEmployeePerformance(myKaryawan, data.absensi || [], map);
  }, [myKaryawan, data.absensi, data.kinerja_karyawan]);

  const myPayroll = useMemo(() => {
    if (!myKaryawan) return [];
    return (data.payroll || []).filter((p) => p.karyawan_id === myKaryawan.id);
  }, [data.payroll, myKaryawan]);

  const myMakanBbm = useMemo(() => {
    if (!myKaryawan) return [];
    return (data.makan_bbm || []).filter((m) => m.karyawan_id === myKaryawan.id);
  }, [data.makan_bbm, myKaryawan]);

  const myFieldProjects = useMemo(() => {
    const active = (data.proyek || []).filter(
      (p) => isFieldActiveProject(p) && p.status !== 'Selesai'
    );
    const fullName = (myKaryawan?.nama || user.nama_lengkap || '').trim().toLowerCase();
    const matched = active.filter((p) => {
      if (p.mandor_ditugaskan?.trim().toLowerCase() === fullName) return true;
      if ((p.karyawan_ditugaskan || []).some((n) => n.trim().toLowerCase() === fullName)) {
        return true;
      }
      return p.sub_pekerjaan.some(
        (s) =>
          s.mandor_nama?.trim().toLowerCase() === fullName ||
          (s.karyawan_list || []).some((n) => n.trim().toLowerCase() === fullName)
      );
    });
    return {
      isDirectMatch: matched.length > 0,
      items: matched.length > 0 ? matched : active.slice(0, 2),
    };
  }, [data.proyek, myKaryawan?.nama, user.nama_lengkap]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFeedback(null);
    if (!file.type.startsWith('image/')) {
      setError('Foto profil harus berupa gambar JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran foto profil maksimal 5 MB.');
      return;
    }
    setUploadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
        reader.readAsDataURL(file);
      });
      const uploadRes = await apiFetch<{ url: string }>('/api/upload', {
        method: 'POST',
        token,
        body: { dataUrl },
      });
      const profileRes = await apiFetch<{ user: UserProfile }>('/api/profil/foto', {
        method: 'POST',
        token,
        body: { foto_profil_url: uploadRes.url },
      });
      onUserUpdated(profileRes.user);
      const msg = 'Foto profil karyawan berhasil diperbarui.';
      setFeedback(msg);
      showToast('success', msg, 'Foto Profil');
      await onRefresh();
    } catch (err) {
      const msg = (err as Error).message || 'Gagal mengunggah foto profil.';
      setError(msg);
      showToast('error', msg, 'Upload Gagal');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const getCurrentGpsPosition = (): Promise<{ lat: number; lng: number; accuracy?: number }> =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(
          new Error(
            'Browser tidak mendukung GPS. Aktifkan Mode Simulasi Lokasi Kantor untuk demo.'
          )
        );
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
          });
        },
        (err) => {
          reject(
            new Error(
              err.code === 1
                ? 'Izin lokasi GPS ditolak perangkat. Izinkan lokasi atau aktifkan Mode Simulasi Lokasi Kantor.'
                : err.code === 3
                  ? 'Waktu pencarian sinyal GPS habis (timeout 10 detik). Pastikan GPS aktif di area terbuka atau gunakan Mode Simulasi Lokasi Kantor.'
                  : 'Gagal mendapatkan sinyal GPS akurat. Anda dapat mengaktifkan Mode Simulasi Lokasi Kantor.'
            )
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });

  const buildLokasiLabel = (
    coords: { lat: number; lng: number } | null,
    jarak: number | null
  ): string | undefined => {
    if (simulasiKantor) {
      return `${settings.nama_lokasi} (Simulasi · 0 m · ${settings.latitude.toFixed(5)}, ${settings.longitude.toFixed(5)})`;
    }
    if (!coords) return undefined;
    if (jarak !== null && jarak <= settings.radius_meter) {
      return `${settings.nama_lokasi} (${jarak} m · ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`;
    }
    return `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}${jarak !== null ? ` (${jarak} m)` : ''}`;
  };

  const resolveFreshCoordsAndValidate = async (): Promise<{
    lat: number;
    lng: number;
    jarak: number;
    lokasiLabel?: string;
  } | null> => {
    if (simulasiKantor) {
      return {
        lat: settings.latitude,
        lng: settings.longitude,
        jarak: 0,
        lokasiLabel: buildLokasiLabel({ lat: settings.latitude, lng: settings.longitude }, 0),
      };
    }

    setGpsLoading(true);
    setGpsError(null);
    let freshCoords: { lat: number; lng: number; accuracy?: number };
    try {
      freshCoords = await getCurrentGpsPosition();
      setGpsCoords(freshCoords);
    } catch (gpsErr) {
      const gpsMsg = (gpsErr as Error).message || 'Gagal mengambil koordinat GPS terkini.';
      setGpsError(gpsMsg);
      setError(gpsMsg);
      showToast('error', gpsMsg, 'Validasi GPS Gagal');
      return null;
    } finally {
      setGpsLoading(false);
    }

    const jarak = calculateHaversineDistanceMeters(
      freshCoords.lat,
      freshCoords.lng,
      settings.latitude,
      settings.longitude
    );
    if (jarak > settings.radius_meter) {
      const msg = `Posisi Anda ${jarak.toLocaleString('id-ID')} meter dari ${settings.nama_lokasi} (batas ${settings.radius_meter} meter). Dekati area kantor atau aktifkan Mode Simulasi Lokasi Kantor.`;
      setError(msg);
      showToast('warning', msg, 'Di Luar Radius Absensi');
      return null;
    }

    return {
      lat: freshCoords.lat,
      lng: freshCoords.lng,
      jarak,
      lokasiLabel: buildLokasiLabel(freshCoords, jarak),
    };
  };

  const handleCheckIn = async () => {
    setError(null);
    setFeedback(null);
    if (todayRecord?.jam_masuk) {
      const msg = `Anda sudah melakukan Absen Masuk hari ini pada pukul ${formatJamWib(todayRecord.jam_masuk)} WIB.`;
      setError(msg);
      showToast('info', msg, 'Sudah Absen Masuk');
      return;
    }
    setAbsenBusy('IN');
    try {
      const geo = await resolveFreshCoordsAndValidate();
      if (!geo) return;

      const res = await apiFetch<AbsensiRecord>('/api/absensi/check-in', {
        method: 'POST',
        token,
        body: {
          latitude: geo.lat,
          longitude: geo.lng,
          lokasi: geo.lokasiLabel,
          mode_simulasi: simulasiKantor,
          peran_hari_ini: isFieldWorker ? selectedDailyRole : undefined,
        },
      });
      if (isFieldWorker) {
        onUserUpdated({ ...user, peran_hari_ini: selectedDailyRole });
      }
      const updatedRecord: AbsensiRecord = {
        ...res,
        tanggal: res.tanggal || clock.dateStr,
        karyawan_id: res.karyawan_id || myKaryawan?.id || '',
        user_id: res.user_id || user.id,
        nama_karyawan: res.nama_karyawan || myKaryawan?.nama || user.nama_lengkap,
        status: res.status || (res.status_masuk === 'Terlambat' ? 'Terlambat' : 'Hadir'),
        status_masuk: res.status_masuk || 'Tepat Waktu',
        lokasi_masuk: res.lokasi_masuk || geo.lokasiLabel,
        jarak_masuk_meter:
          res.jarak_masuk_meter !== undefined ? res.jarak_masuk_meter : geo.jarak,
        peran_hari_ini: res.peran_hari_ini || (isFieldWorker ? selectedDailyRole : undefined),
        created_at: res.created_at || new Date().toISOString(),
      };
      setLocalTodayOverride(updatedRecord);
      const displayStatus = updatedRecord.status || updatedRecord.status_masuk || 'Hadir';
      const jarakText =
        updatedRecord.jarak_masuk_meter !== undefined
          ? `, jarak ${updatedRecord.jarak_masuk_meter} meter`
          : '';
      const roleText =
        isFieldWorker && updatedRecord.peran_hari_ini
          ? ` · Tugas: ${DAILY_FIELD_ROLE_LABELS[updatedRecord.peran_hari_ini]}`
          : '';
      const msg = `Absen Masuk berhasil tercatat pukul ${formatJamWib(updatedRecord.jam_masuk)} WIB (${displayStatus}${jarakText}${roleText}).`;
      setFeedback(msg);
      showToast('success', msg, 'Absen Masuk Berhasil');
      void onRefresh();
    } catch (err) {
      const msg = (err as Error).message || 'Terjadi kesalahan saat menyimpan Absen Masuk.';
      setError(msg);
      showToast('error', msg, 'Gagal Absen Masuk');
    } finally {
      setAbsenBusy(null);
    }
  };

  const handleCheckOut = async () => {
    setError(null);
    setFeedback(null);
    if (!todayRecord?.jam_masuk) {
      const msg = 'Silakan lakukan Absen Masuk terlebih dahulu sebelum Absen Pulang.';
      setError(msg);
      showToast('warning', msg, 'Belum Absen Masuk');
      return;
    }
    if (todayRecord.jam_pulang) {
      const msg = `Anda sudah melakukan Absen Pulang hari ini pada pukul ${formatJamWib(todayRecord.jam_pulang)} WIB.`;
      setError(msg);
      showToast('info', msg, 'Sudah Absen Pulang');
      return;
    }
    setAbsenBusy('OUT');
    try {
      const geo = await resolveFreshCoordsAndValidate();
      if (!geo) return;

      const res = await apiFetch<AbsensiRecord>('/api/absensi/check-out', {
        method: 'POST',
        token,
        body: {
          latitude: geo.lat,
          longitude: geo.lng,
          lokasi: geo.lokasiLabel,
          mode_simulasi: simulasiKantor,
        },
      });
      const updatedRecord: AbsensiRecord = {
        ...todayRecord,
        ...res,
        jam_masuk: res.jam_masuk || todayRecord.jam_masuk,
        jam_pulang: res.jam_pulang,
        lokasi_pulang: res.lokasi_pulang || geo.lokasiLabel,
        jarak_pulang_meter:
          res.jarak_pulang_meter !== undefined ? res.jarak_pulang_meter : geo.jarak,
      };
      setLocalTodayOverride(updatedRecord);
      const jarakText =
        updatedRecord.jarak_pulang_meter !== undefined
          ? ` (jarak ${updatedRecord.jarak_pulang_meter} meter)`
          : '';
      const msg = `Absen Pulang berhasil tercatat pukul ${formatJamWib(updatedRecord.jam_pulang)} WIB${jarakText}.`;
      setFeedback(msg);
      showToast('success', msg, 'Absen Pulang Berhasil');
      void onRefresh();
    } catch (err) {
      const msg = (err as Error).message || 'Terjadi kesalahan saat menyimpan Absen Pulang.';
      setError(msg);
      showToast('error', msg, 'Gagal Absen Pulang');
    } finally {
      setAbsenBusy(null);
    }
  };

  const avatarUrl = user.foto_profil_url || myKaryawan?.foto_profil_url;
  const initials = (myKaryawan?.nama || user.nama_lengkap)
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <BentoContainer className="space-y-6">
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
      <BentoCard>
        <FeatureHeader
          icon={UserCheck}
          title="Dashboard Karyawan & Absensi GPS"
          subtitle="Absensi geofencing 1-klik, indikator kinerja pribadi, serta riwayat gaji & uang operasional"
          user={user}
        />
      </BentoCard>

      {/* Banner Dinamis: Peran Tugas Hari Ini & Akses Cepat Fitur Aktif */}
      {isFieldWorker && (
        <BentoCard className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${DAILY_ROLE_BADGE_STYLES[activeDailyRole]}`}
              >
                {activeDailyRole === 'mandor' ? (
                  <Crown className="w-5 h-5" />
                ) : activeDailyRole === 'laden' ? (
                  <ClipboardList className="w-5 h-5" />
                ) : activeDailyRole === 'driver' ? (
                  <Truck className="w-5 h-5" />
                ) : (
                  <UserCheck className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                    Peran Tugas Hari Ini
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-extrabold ${DAILY_ROLE_BADGE_STYLES[activeDailyRole]}`}
                  >
                    {DAILY_FIELD_ROLE_LABELS[activeDailyRole]}
                  </span>
                  {activeDailyEntry?.source && (
                    <span className="text-[10px] text-[#94A3B8]">
                      · Diatur oleh {DAILY_ROLE_SOURCE_LABELS[activeDailyEntry.source]}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#CBD5E1]">
                  {DAILY_ROLE_DESCRIPTIONS[activeDailyRole]}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Fitur dasar Absensi Harian, Uang Makan, dan Gaji Bulanan selalu aktif untuk akun Anda.
                </p>
              </div>
            </div>

            {onNavigate && activeDailyRole !== 'karyawan_lapangan' && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeDailyRole === 'mandor' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('rotasi_mandor')}
                      className="btn-silver-neu-3d min-h-[40px] px-3.5 py-2 !rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Users className="w-4 h-4 shrink-0" />
                      <span>Tim &amp; Absensi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('proyek')}
                      className="btn-neu min-h-[40px] px-3.5 py-2 !rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <ClipboardList className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Penambahan Pekerjaan</span>
                    </button>
                  </>
                )}
                {activeDailyRole === 'laden' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('proyek')}
                    className="btn-silver-neu-3d min-h-[40px] px-3.5 py-2 !rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ClipboardList className="w-4 h-4 shrink-0" />
                    <span>Penambahan Pekerjaan</span>
                  </button>
                )}
                {activeDailyRole === 'driver' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('driver_armada')}
                    className="btn-silver-neu-3d min-h-[40px] px-3.5 py-2 !rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Truck className="w-4 h-4 shrink-0" />
                    <span>Armada &amp; Perawatan</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </BentoCard>
      )}

      {/* 1. Kartu Profil & Foto Karyawan */}
      <BentoCard className="silver-frame-3d">
        <div className="dark-metallic-card neu-surface p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4 sm:gap-5">
          <div className="relative shrink-0">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl neu-inset overflow-hidden flex items-center justify-center bg-[#0A0B0F] border border-slate-400/25">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={myKaryawan?.nama || user.nama_lengkap}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-2xl font-extrabold text-[#CBD5E1] font-display">
                  {initials || 'KR'}
                </span>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingPhoto}
              className="absolute -bottom-2 -right-2 w-9 h-9 btn-silver-neu-3d rounded-xl flex items-center justify-center cursor-pointer"
              title="Ganti Foto Profil"
              aria-label="Ganti Foto Profil"
            >
              {uploadingPhoto ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="space-y-1 min-w-0">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#F8FAFC] truncate">
              {myKaryawan?.nama || user.nama_lengkap}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-[#CBD5E1]">
              {myKaryawan?.jabatan || user.jabatan}
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#94A3B8]">
              <span className="font-mono-num font-bold">NIK: {myKaryawan?.nik || '-'}</span>
              <span aria-hidden="true">·</span>
              <span>Divisi: {myKaryawan?.divisi || 'Operasional Jaringan PLN'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-bold text-[#22C55E]">
                {myKaryawan?.status_aktif !== false ? 'Status Aktif' : 'Nonaktif'}
              </span>
            </div>
          </div>
        </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingPhoto}
            className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 self-start md:self-center cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-[#CBD5E1] shrink-0" />
            <span>{uploadingPhoto ? 'Mengunggah...' : 'Upload / Ganti Foto'}</span>
          </button>
        </div>
      </BentoCard>

      {error && (
        <div className="dark-metallic-card neu-surface p-4 border border-[#EF4444]/35 bg-[#EF4444]/10 text-xs font-semibold text-[#EF4444] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="dark-metallic-card neu-surface p-4 border border-[#22C55E]/35 bg-[#22C55E]/10 text-xs font-semibold text-[#22C55E] flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Grid Utama: Absensi GPS (Kiri/Atas) & Kinerja Pribadi (Kanan/Bawah) */}
      <BentoFrameGroup id="karyawan-absen" className="silver-frame-3d scroll-mt-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {/* 2. Tombol Absensi Berbasis GPS Geofencing (1-Klik) */}
          <BentoCard className="h-full">
            <div className="dark-metallic-card neu-surface h-full p-5 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#F8FAFC] flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#CBD5E1]" />
                <span>Absensi GPS Geofencing (1-Klik)</span>
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {settings.nama_lokasi} · Radius maks. {settings.radius_meter} meter
              </p>
            </div>
            <button
              type="button"
              onClick={fetchGpsPosition}
              disabled={gpsLoading}
              className="btn-neu px-3 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
              <span>Cek GPS</span>
            </button>
          </div>

          {/* Jam Digital & Jadwal */}
          <div className="neu-inset p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#94A3B8] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#CBD5E1]" />
                <span>{formatTanggal(clock.dateStr)}</span>
              </p>
              <p className="text-3xl font-extrabold dark-metallic-number font-mono-num tracking-tight mt-0.5">
                {clock.timeStr} <span className="text-sm font-bold text-[#94A3B8]">WIB</span>
              </p>
            </div>
            <div className="text-xs text-[#94A3B8] space-y-1 sm:text-right">
              <p>
                Jadwal Masuk:{' '}
                <span className="font-mono-num font-bold text-[#F8FAFC]">{settings.jam_masuk}</span>{' '}
                <span className="text-[#94A3B8]">(+{settings.toleransi_terlambat_menit} mnt)</span>
              </p>
              <p>
                Jadwal Pulang:{' '}
                <span className="font-mono-num font-bold text-[#F8FAFC]">{settings.jam_pulang}</span>
              </p>
            </div>
          </div>

          {/* Status Koordinat & Jarak Haversine */}
          <div className="space-y-3">
            <div className="neu-surface-sm p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <p className="font-bold text-[#F8FAFC] flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-[#CBD5E1]" />
                  <span>
                    {simulasiKantor
                      ? 'Mode Simulasi Lokasi Kantor Aktif'
                      : gpsCoords
                        ? `Koordinat GPS: ${gpsCoords.lat.toFixed(6)}, ${gpsCoords.lng.toFixed(6)}`
                        : gpsLoading
                          ? 'Mendeteksi koordinat GPS perangkat...'
                          : 'Koordinat GPS belum tersedia'}
                  </span>
                </p>
                {jarakAktualMeter !== null && (
                  <p className="text-[#94A3B8]">
                    Jarak aktual dari titik lokasi:{' '}
                    <span
                      className={`font-mono-num font-extrabold ${
                        isWithinGeofence ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {jarakAktualMeter.toLocaleString('id-ID')} meter
                    </span>{' '}
                    (batas {settings.radius_meter} meter)
                  </p>
                )}
                {gpsError && !simulasiKantor && (
                  <p className="text-[#EF4444] font-semibold">{gpsError}</p>
                )}
              </div>

              <label className="flex items-center gap-2 font-semibold text-[#F8FAFC] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={simulasiKantor}
                  onChange={(e) => setSimulasiKantor(e.target.checked)}
                  className="accent-white w-4 h-4"
                />
                <span>Mode Simulasi Lokasi Kantor</span>
              </label>
            </div>

            {!simulasiKantor && jarakAktualMeter !== null && jarakAktualMeter > settings.radius_meter && (
              <div className="rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/35 p-3.5 text-xs text-[#EF4444] font-semibold flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                <span>
                  Peringatan Geofencing: Posisi Anda saat ini berjarak{' '}
                  <span className="font-mono-num font-extrabold">
                    {jarakAktualMeter.toLocaleString('id-ID')} meter
                  </span>{' '}
                  dari titik kantor (melebihi batas radius {settings.radius_meter} meter). Dekati area kerja atau aktifkan Mode Simulasi Lokasi Kantor untuk pengujian.
                </span>
              </div>
            )}
          </div>

          {/* Pilihan Tugas Cepat saat Absen Masuk (Self-Assign) */}
          {isFieldWorker && (
            <div className="neu-inset p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                    Peran Tugas Hari Ini (Self-Assign)
                  </p>
                  <p className="text-[10px] text-[#94A3B8]">
                    Default mengikuti penugasan Staf Teknik · dapat disesuaikan jika ada pergantian mendadak
                  </p>
                </div>
                {selectedDailyRole !== activeDailyRole && (
                  <button
                    type="button"
                    disabled={savingSelfRole}
                    onClick={handleApplySelfDailyRole}
                    className="btn-silver-neu-3d px-3 py-1.5 !rounded-xl text-[11px] font-extrabold cursor-pointer flex items-center gap-1.5"
                  >
                    {savingSelfRole && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Terapkan Peran</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {DAILY_FIELD_ROLES.map((rOpt) => {
                  const isSelected = selectedDailyRole === rOpt;
                  return (
                    <button
                      key={rOpt}
                      type="button"
                      onClick={() => setSelectedDailyRole(rOpt)}
                      className={`min-h-[38px] px-2.5 py-1.5 !rounded-xl text-[11px] font-extrabold cursor-pointer text-center ${
                        isSelected ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {DAILY_FIELD_ROLE_LABELS[rOpt]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2 Tombol Besar White Neumorphism 3D */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              disabled={absenBusy !== null || Boolean(todayRecord?.jam_masuk)}
              onClick={handleCheckIn}
              className="btn-silver-neu-3d min-h-[54px] px-4 py-3 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              {absenBusy === 'IN' ? (
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              ) : (
                <LogIn className="w-5 h-5 shrink-0" />
              )}
              <span>
                {todayRecord?.jam_masuk
                  ? `Masuk (${formatJamWib(todayRecord.jam_masuk)} WIB)`
                  : 'ABSEN MASUK'}
              </span>
            </button>

            <button
              type="button"
              disabled={
                absenBusy !== null ||
                !todayRecord?.jam_masuk ||
                Boolean(todayRecord?.jam_pulang)
              }
              onClick={handleCheckOut}
              className="btn-silver-neu-3d min-h-[54px] px-4 py-3 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              {absenBusy === 'OUT' ? (
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              ) : (
                <LogOut className="w-5 h-5 shrink-0" />
              )}
              <span>
                {todayRecord?.jam_pulang
                  ? `Pulang (${formatJamWib(todayRecord.jam_pulang)} WIB)`
                  : 'ABSEN PULANG'}
              </span>
            </button>
          </div>

          {/* Ringkasan Absensi Hari Ini */}
          <div className="neu-inset p-3.5 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[#94A3B8]">Status Hari Ini: </span>
                {todayRecord?.jam_masuk ? (
                  <span
                    className={`font-bold ${
                      todayRecord.status === 'Terlambat' || todayRecord.status_masuk === 'Terlambat'
                        ? 'text-[#F59E0B]'
                        : 'text-[#22C55E]'
                    }`}
                  >
                    {todayRecord.status || todayRecord.status_masuk || 'Hadir'} · Masuk{' '}
                    {formatJamWib(todayRecord.jam_masuk)} WIB
                    {todayRecord.jam_pulang
                      ? ` · Pulang ${formatJamWib(todayRecord.jam_pulang)} WIB`
                      : ' · Belum Pulang'}
                  </span>
                ) : (
                  <span className="font-semibold text-[#F8FAFC]">Belum absen masuk hari ini</span>
                )}
              </div>
              {todayRecord?.jarak_masuk_meter !== undefined && (
                <span className="font-mono-num text-[#94A3B8]">
                  Jarak: {todayRecord.jarak_masuk_meter}m
                </span>
              )}
            </div>
            {(todayRecord?.lokasi_masuk || todayRecord?.lokasi_pulang) && (
              <div className="text-[11px] text-[#94A3B8] flex flex-col gap-0.5">
                {todayRecord?.lokasi_masuk && (
                  <span>Lokasi Masuk: {todayRecord.lokasi_masuk}</span>
                )}
                {todayRecord?.lokasi_pulang && (
                  <span>Lokasi Pulang: {todayRecord.lokasi_pulang}</span>
                )}
              </div>
            )}
          </div>
          </div>
          </BentoCard>

          {/* 3. Ringkasan Kinerja Pribadi & Indikator Penilaian */}
          <BentoCard className="h-full">
            <div className="dark-metallic-card neu-surface h-full p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#F8FAFC] flex items-center gap-2">
                <Award className="w-5 h-5 text-[#CBD5E1]" />
                <span>Ringkasan Kinerja Pribadi</span>
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Tersinkronisasi otomatis dengan rekap absensi &amp; penilaian Admin Aplikasi
              </p>
            </div>
            {perfSummary && (
              <span
                className={`px-3 py-1 rounded-xl text-xs font-extrabold whitespace-nowrap border ${
                  perfSummary.badge_variant === 'green'
                    ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                    : perfSummary.badge_variant === 'yellow'
                      ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35'
                      : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35'
                }`}
              >
                {perfSummary.kategori}
              </span>
            )}
          </div>

          {perfSummary ? (
            <>
              <DonutRing3DChart
                compact
                variant="inset"
                value={perfSummary.total_skor}
                title="Persentase Kinerja Pribadi"
                subtitle="Indeks gabungan absensi GPS, progres proyek jaringan, & kepatuhan K3"
                statusLabel={perfSummary.kategori}
                accentTone={
                  perfSummary.badge_variant === 'green'
                    ? 'emerald'
                    : perfSummary.badge_variant === 'yellow'
                      ? 'amber'
                      : 'maroon'
                }
                breakdown={[
                  {
                    label: 'Hadir Tepat Waktu',
                    value: `${perfSummary.tepat_waktu_count} / ${perfSummary.total_hadir} hari`,
                  },
                  {
                    label: 'Terlambat',
                    value: `${perfSummary.terlambat_count} hari`,
                  },
                ]}
              />

              <div className="space-y-4">
                {[
                  {
                    label: 'Kedisiplinan & Ketepatan Absensi (40%)',
                    score: perfSummary.kedisiplinan,
                    desc: 'Otomatis dihitung dari rasio hadir tepat waktu',
                  },
                  {
                    label: 'Produktivitas & Penyelesaian Pekerjaan Lapangan (35%)',
                    score: perfSummary.produktivitas,
                    desc: 'Target penyelesaian proyek jaringan & gardu PLN',
                  },
                  {
                    label: 'Kepatuhan K3 & Ketertiban Laporan Nota (25%)',
                    score: perfSummary.k3_nota,
                    desc: 'Kelengkapan APD K3 & foto bukti nota operasional',
                  },
                ].map((ind) => (
                  <div key={ind.label} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#F8FAFC]">{ind.label}</span>
                      <span className="font-mono-num font-extrabold text-[#CBD5E1]">
                        {ind.score.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-3.5 neu-inset p-0.5 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-150"
                        style={{
                          width: `${Math.min(100, Math.max(0, ind.score))}%`,
                          background: 'linear-gradient(90deg, #94A3B8, #FFFFFF)',
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-[#94A3B8]">{ind.desc}</p>
                  </div>
                ))}
              </div>

              {perfSummary.catatan_penilai && (
                <div className="neu-inset p-3 text-xs text-[#94A3B8]">
                  <span className="font-bold text-[#F8FAFC]">Catatan Evaluasi: </span>
                  {perfSummary.catatan_penilai}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-[#94A3B8]">Data kinerja karyawan belum tersedia.</p>
          )}
            </div>
          </BentoCard>
        </div>
      </BentoFrameGroup>

      {/* Tugas Proyek & Distribusi Mandor Lapangan (Read-Only) */}
      {isFieldWorker && myFieldProjects.items.length > 0 && (
        <BentoCard className="dark-metallic-card p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  {myFieldProjects.isDirectMatch
                    ? 'Proyek & Tugas Lapangan Anda Hari Ini'
                    : 'Proyek Aktif di Lapangan'}
                </span>
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                Terdistribusi dari Staf Teknik &amp; Mandor Aktif · tersinkronisasi dengan progres Mandor real-time
              </p>
            </div>
            {onNavigate && activeDailyRole === 'laden' && (
              <button
                type="button"
                onClick={() => onNavigate('persiapan_keberangkatan')}
                className="btn-silver-neu-3d px-3 py-1.5 !rounded-xl text-[11px] font-extrabold cursor-pointer"
              >
                Persiapan Keberangkatan
              </button>
            )}
            {onNavigate && activeDailyRole === 'mandor' && (
              <button
                type="button"
                onClick={() => onNavigate('progres_pekerjaan')}
                className="btn-silver-neu-3d px-3 py-1.5 !rounded-xl text-[11px] font-extrabold cursor-pointer"
              >
                Update Progres Pekerjaan
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {myFieldProjects.items.map((pry) => {
              const pct = calcProjectProgress(pry);
              return (
                <div key={pry.id} className="neu-inset rounded-2xl p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-extrabold font-mono-num text-sky-400">
                      {pry.kode_proyek}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                        PROYEK_STATUS_BADGE[pry.status] || PROYEK_STATUS_BADGE.Berjalan
                      }`}
                    >
                      {pry.status}
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-[#F8FAFC]">{pry.nama_proyek}</p>
                  <p className="text-[11px] text-[#94A3B8]">
                    Mandor:{' '}
                    <strong className="text-[#F8FAFC]">
                      {pry.mandor_ditugaskan || 'Staf Teknik'}
                    </strong>
                    {pry.lokasi ? ` · ${pry.lokasi}` : ''}
                  </p>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-bold">
                      <span className="text-[#94A3B8]">Progres Fisik</span>
                      <span className="text-emerald-300 font-mono-num">{pct}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-800/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </BentoCard>
      )}

      {/* Indikator Ringkas Validasi GPS Geofencing (Tanpa Peta Visual agar Ringan di HP RAM 4GB) */}
      <BentoCard className="silver-frame-3d">
        <div className="dark-metallic-card neu-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
                jarakAktualMeter !== null
                  ? isWithinGeofence
                    ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]'
                    : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]'
                  : 'bg-white/[0.06] border-slate-400/25 text-sky-300'
              }`}
            >
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <h3 className="text-sm sm:text-base font-bold text-[#F8FAFC]">
                Status Lokasi Geofencing Absensi
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Validasi koordinat GPS berjalan otomatis di latar belakang saat tombol Absen ditekan ({settings.nama_lokasi} · radius {settings.radius_meter}m).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {jarakAktualMeter !== null ? (
              <span
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold font-mono-num border inline-flex items-center gap-1.5 ${
                  isWithinGeofence
                    ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40'
                    : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/40'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isWithinGeofence ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                  }`}
                />
                <span>
                  {isWithinGeofence
                    ? `Lokasi Terverifikasi · Dalam Radius (${jarakAktualMeter.toLocaleString('id-ID')}m)`
                    : `Di Luar Radius Kantor/Proyek (${jarakAktualMeter.toLocaleString('id-ID')}m)`}
                </span>
              </span>
            ) : (
              <span className="px-3.5 py-1.5 rounded-full text-xs font-bold border border-slate-400/30 bg-white/[0.05] text-[#CBD5E1] inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                <span>
                  {simulasiKantor
                    ? 'Lokasi Terverifikasi (Mode Simulasi Kantor)'
                    : 'Siap Verifikasi GPS Saat Absen'}
                </span>
              </span>
            )}
          </div>
        </div>
      </BentoCard>

      {/* 4. Klaim Cepat Makan & BBM + Riwayat Slip Gaji + Log Absensi */}
      <BentoFrameGroup id="karyawan-makan-bbm" className="silver-frame-3d scroll-mt-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          <BentoCard id="karyawan-slip-gaji" className="h-full lg:col-span-2 scroll-mt-6">
            <div className="dark-metallic-card neu-surface h-full p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">
                    Slip Gaji Bulanan &amp; Klaim Makan / BBM
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    Ajukan klaim uang makan/BBM beserta foto nota &amp; pantau slip gaji resmi Anda
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowClaimPanel((v) => !v)}
                    className="btn-silver-neu-3d px-3.5 py-1.5 text-xs font-extrabold !rounded-full flex items-center gap-1.5 cursor-pointer"
                  >
                    <Fuel className="w-3.5 h-3.5 shrink-0" />
                    <span>{showClaimPanel ? 'Tutup Form Klaim' : '+ Klaim Makan / BBM'}</span>
                  </button>
                  <div className="neu-inset p-1 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setHistoryTab('GAJI')}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer ${
                        historyTab === 'GAJI' ? 'btn-silver-neu-3d' : 'text-[#94A3B8]'
                      }`}
                    >
                      <Wallet className="w-3.5 h-3.5 shrink-0" />
                      <span>Slip Gaji ({myPayroll.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryTab('MAKAN_BBM')}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer ${
                        historyTab === 'MAKAN_BBM' ? 'btn-silver-neu-3d' : 'text-[#94A3B8]'
                      }`}
                    >
                      <Fuel className="w-3.5 h-3.5 shrink-0" />
                      <span>Makan/BBM ({myMakanBbm.length})</span>
                    </button>
                  </div>
                </div>
              </div>

              {showClaimPanel && (
                <div className="dark-metallic-card neu-inset rounded-2xl p-4 space-y-3.5 border border-slate-400/25">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#F8FAFC] flex items-center gap-1.5">
                      <Fuel className="w-4 h-4 text-sky-400 shrink-0" />
                      <span>Klaim Cepat Uang Makan &amp; BBM (1-Klik + Nota)</span>
                    </p>
                    <span className="text-base font-mono-num font-extrabold dark-metallic-number">
                      {formatRupiah(claimNominal)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[#94A3B8] block">
                      1. Pilih Paket / Jenis Klaim
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { jenis: 'Uang Makan' as const, defaultNom: 50000, ket: 'Makan harian tim lapangan' },
                          { jenis: 'BBM' as const, defaultNom: 50000, ket: 'BBM operasional kendaraan lapangan' },
                          { jenis: 'Uang Makan & BBM' as const, defaultNom: 150000, ket: 'Paket makan & BBM tugas lapangan' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.jenis}
                          type="button"
                          onClick={() => {
                            setClaimJenis(opt.jenis);
                            setClaimNominal(opt.defaultNom);
                            setClaimKetPreset(opt.ket);
                          }}
                          className={`min-h-[38px] px-3 py-1.5 !rounded-xl text-xs font-extrabold cursor-pointer ${
                            claimJenis === opt.jenis ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {opt.jenis}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[#94A3B8] block">
                      2. Nominal Cepat &amp; Stepper (± Rp 25 rb)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[35000, 50000, 100000, 150000, 250000].map((nom) => (
                        <button
                          key={nom}
                          type="button"
                          onClick={() => setClaimNominal(nom)}
                          className={`min-h-[34px] px-3 py-1 !rounded-full text-[11px] font-extrabold font-mono-num cursor-pointer ${
                            claimNominal === nom ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {formatRupiah(nom)}
                        </button>
                      ))}
                      <div className="flex items-center gap-1 ml-auto">
                        <button
                          type="button"
                          onClick={() => setClaimNominal((v) => Math.max(10000, v - 25000))}
                          className="btn-neu w-8 h-8 !rounded-full flex items-center justify-center cursor-pointer"
                          aria-label="Kurangi nominal 25 ribu"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setClaimNominal((v) => v + 25000)}
                          className="btn-neu w-8 h-8 !rounded-full flex items-center justify-center cursor-pointer"
                          aria-label="Tambah nominal 25 ribu"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[#94A3B8] block">
                      3. Lokasi Proyek / Tugas
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {activeClaimLocations.map((loc) => {
                        const isPicked = (claimLokasi || activeClaimLocations[0]) === loc;
                        return (
                          <button
                            key={loc}
                            type="button"
                            onClick={() => setClaimLokasi(loc)}
                            className={`px-3 py-1.5 !rounded-full text-[11px] font-bold cursor-pointer ${
                              isPicked ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                            }`}
                          >
                            {loc}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <ReceiptUpload
                    token={token}
                    value={claimNotaUrl}
                    onChange={setClaimNotaUrl}
                    label="4. Foto Bukti Nota / Struk BBM atau Makan (Opsional)"
                  />

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={submittingClaim}
                      onClick={handleSubmitMakanBbmClaim}
                      className="btn-silver-neu-3d min-h-[40px] px-5 py-2 !rounded-full text-xs font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {submittingClaim ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>
                        {submittingClaim ? 'Mengirim Klaim...' : `Kirim Klaim (${formatRupiah(claimNominal)})`}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {historyTab === 'GAJI' ? (
                <>
                  {/* Kartu 1 Kolom Mobile untuk Slip Gaji Bulanan */}
                  <div className="md:hidden grid grid-cols-1 gap-3">
                    {myPayroll.length === 0 ? (
                      <p className="py-8 text-center text-xs text-[#94A3B8]">
                        Belum ada riwayat slip gaji untuk akun Anda.
                      </p>
                    ) : (
                      myPayroll.map((p) => (
                        <div key={`mob-${p.id}`} className="dark-metallic-card p-3.5 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[#F8FAFC]">
                              {NAMA_BULAN[p.bulan - 1]} {p.tahun}
                            </span>
                            <StatusLabel status={p.status === 'Dibayar' ? 'Dibayar' : 'Diproses'} />
                          </div>
                          <p className="text-xl font-bold font-mono-num dark-metallic-number tracking-tight">
                            {formatRupiah(p.total_bersih)}
                          </p>
                          <div className="space-y-1 pt-2 border-t border-slate-400/15 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#94A3B8]">Gaji Pokok</span>
                              <span className="font-mono-num font-bold text-[#F8FAFC]">
                                {formatRupiah(p.gaji_pokok)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#94A3B8]">Lembur + Tunjangan</span>
                              <span className="font-mono-num font-bold text-[#22C55E]">
                                +{formatRupiah(p.lembur + p.tunjangan)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#94A3B8]">Potongan</span>
                              <span className="font-mono-num font-bold text-[#EF4444]">
                                -{formatRupiah(p.potongan)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Tabel Desktop Slip Gaji Bulanan */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                          <th className="py-3.5 pr-4">Periode</th>
                          <th className="py-3.5 px-4 text-right">Gaji Pokok</th>
                          <th className="py-3.5 px-4 text-right">Lembur + Tunj.</th>
                          <th className="py-3.5 px-4 text-right">Potongan</th>
                          <th className="py-3.5 px-4 text-right">Total Diterima</th>
                          <th className="py-3.5 pl-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-400/15 text-xs">
                        {myPayroll.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-[#94A3B8]">
                              Belum ada riwayat slip gaji untuk akun Anda.
                            </td>
                          </tr>
                        ) : (
                          myPayroll.map((p) => (
                            <tr key={p.id}>
                              <td className="py-3.5 pr-4 font-bold text-[#F8FAFC] whitespace-nowrap">
                                {NAMA_BULAN[p.bulan - 1]} {p.tahun}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono-num font-bold text-rupiah-metallic">
                                {formatRupiah(p.gaji_pokok)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#22C55E]">
                                +{formatRupiah(p.lembur + p.tunjangan)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#EF4444]">
                                -{formatRupiah(p.potongan)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono-num font-bold text-rupiah-metallic">
                                {formatRupiah(p.total_bersih)}
                              </td>
                              <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                                <StatusLabel status={p.status === 'Dibayar' ? 'Dibayar' : 'Diproses'} />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <>
                  {/* Kartu 1 Kolom Mobile untuk Riwayat Makan & BBM */}
                  <div className="md:hidden grid grid-cols-1 gap-3">
                    {myMakanBbm.length === 0 ? (
                      <p className="py-8 text-center text-xs text-[#94A3B8]">
                        Belum ada catatan uang makan &amp; BBM untuk Anda.
                      </p>
                    ) : (
                      myMakanBbm.map((m) => (
                        <div key={`mob-${m.id}`} className="dark-metallic-card p-3.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-extrabold text-[#F8FAFC]">{m.jenis}</p>
                              <p className="text-[11px] font-mono-num text-[#94A3B8]">
                                {formatTanggal(m.tanggal)}
                              </p>
                            </div>
                            <StatusLabel status={m.status_bayar === 'Dibayar' ? 'Dibayar' : 'Diproses'} />
                          </div>
                          <p className="text-lg font-bold font-mono-num dark-metallic-number">
                            {formatRupiah(m.nominal)}
                          </p>
                          <p className="text-[11px] text-[#94A3B8] break-words">
                            {m.lokasi_proyek}
                            {m.keterangan ? ` · ${m.keterangan}` : ''}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Tabel Desktop Makan & BBM */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                          <th className="py-3.5 pr-4">Tanggal</th>
                          <th className="py-3.5 px-4">Jenis &amp; Proyek</th>
                          <th className="py-3.5 px-4 text-right">Nominal</th>
                          <th className="py-3.5 pl-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-400/15 text-xs">
                        {myMakanBbm.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-[#94A3B8]">
                              Belum ada catatan uang makan &amp; BBM untuk Anda.
                            </td>
                          </tr>
                        ) : (
                          myMakanBbm.map((m) => (
                            <tr key={m.id}>
                              <td className="py-3.5 pr-4 font-mono-num text-[#94A3B8] whitespace-nowrap">
                                {formatTanggal(m.tanggal)}
                              </td>
                              <td className="py-3.5 px-4">
                                <p className="font-bold text-[#F8FAFC]">{m.jenis}</p>
                                <p className="text-[11px] text-[#94A3B8]">
                                  {m.lokasi_proyek}
                                  {m.keterangan ? ` · ${m.keterangan}` : ''}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono-num font-bold text-rupiah-metallic">
                                {formatRupiah(m.nominal)}
                              </td>
                              <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                                <StatusLabel status={m.status_bayar === 'Dibayar' ? 'Dibayar' : 'Diproses'} />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </BentoCard>

          {/* Riwayat Absensi Terbaru */}
          <BentoCard className="h-full">
            <div className="dark-metallic-card neu-surface h-full p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#F8FAFC]">Riwayat Absensi Terakhir</h3>
              <p className="text-xs text-[#94A3B8]">Log kehadiran GPS Anda</p>
            </div>
            <div className="divide-y divide-slate-400/15 max-h-72 overflow-y-auto">
              {myAbsensi.length === 0 ? (
                <p className="text-xs text-[#94A3B8] py-6 text-center">Belum ada data absensi.</p>
              ) : (
                myAbsensi.slice(0, 10).map((abs) => (
                  <div key={abs.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#F8FAFC]">{formatTanggal(abs.tanggal)}</p>
                      <p className="font-mono-num text-[11px] text-[#94A3B8]">
                        Masuk: {abs.jam_masuk ? `${formatJamWib(abs.jam_masuk)} WIB` : '-'} · Pulang:{' '}
                        {abs.jam_pulang ? `${formatJamWib(abs.jam_pulang)} WIB` : '-'}
                      </p>
                      {(abs.lokasi_masuk || abs.lokasi) && (
                        <p className="text-[10px] text-[#94A3B8] truncate max-w-[200px]">
                          {abs.lokasi_masuk || abs.lokasi}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-bold ${
                          abs.status === 'Terlambat' || abs.status_masuk === 'Terlambat'
                            ? 'text-[#F59E0B]'
                            : 'text-[#22C55E]'
                        }`}
                      >
                        {abs.status || abs.status_masuk || '-'}
                      </span>
                      {abs.jarak_masuk_meter !== undefined && (
                        <p className="font-mono-num text-[10px] text-[#94A3B8]">
                          {abs.jarak_masuk_meter}m{abs.mode_simulasi ? ' (Simulasi)' : ''}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
            </div>
          </BentoCard>
        </div>
      </BentoFrameGroup>
    </BentoContainer>
  );
};
