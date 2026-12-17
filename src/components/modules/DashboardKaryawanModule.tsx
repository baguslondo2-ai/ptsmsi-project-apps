import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Fuel,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  RefreshCw,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, KinerjaKaryawan, UserProfile } from '../../types';
import { formatRupiah, formatTanggal, NAMA_BULAN } from '../../utils/format';
import { calculateHaversineDistanceMeters } from '../../utils/geofencing';
import { computeEmployeePerformance } from '../../utils/kinerja';
import { BentoCard, BentoContainer, BentoFrameGroup } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { GeofenceGoogleMap } from '../GeofenceGoogleMap';
import { DonutRing3DChart } from '../DonutRing3DChart';
import { StatusLabel } from '../StatusLabel';

interface DashboardKaryawanModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
  onUserUpdated: (updated: UserProfile) => void;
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
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [historyTab, setHistoryTab] = useState<'GAJI' | 'MAKAN_BBM'>('GAJI');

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
    if (!myKaryawan) return [];
    return data.absensi.filter((a) => a.karyawan_id === myKaryawan.id);
  }, [data.absensi, myKaryawan]);

  const todayRecord = useMemo(
    () => myAbsensi.find((a) => a.tanggal === clock.dateStr) || null,
    [myAbsensi, clock.dateStr]
  );

  const perfSummary = useMemo(() => {
    if (!myKaryawan) return null;
    const map = new Map<string, KinerjaKaryawan>();
    for (const k of data.kinerja_karyawan) map.set(k.karyawan_id, k);
    return computeEmployeePerformance(myKaryawan, data.absensi, map);
  }, [myKaryawan, data.absensi, data.kinerja_karyawan]);

  const myPayroll = useMemo(() => {
    if (!myKaryawan) return [];
    return data.payroll.filter((p) => p.karyawan_id === myKaryawan.id);
  }, [data.payroll, myKaryawan]);

  const myMakanBbm = useMemo(() => {
    if (!myKaryawan) return [];
    return data.makan_bbm.filter((m) => m.karyawan_id === myKaryawan.id);
  }, [data.makan_bbm, myKaryawan]);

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
      setFeedback('Foto profil karyawan berhasil diperbarui.');
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCheckIn = async () => {
    setError(null);
    setFeedback(null);
    if (!simulasiKantor && !gpsCoords) {
      setError('Lokasi GPS belum terdeteksi. Klik Perbarui GPS atau aktifkan Mode Simulasi.');
      return;
    }
    setAbsenBusy('IN');
    try {
      const res = await apiFetch<{ jam_masuk: string; status_masuk: string; jarak_masuk_meter: number }>(
        '/api/absensi/check-in',
        {
          method: 'POST',
          token,
          body: {
            latitude: simulasiKantor ? settings.latitude : gpsCoords?.lat,
            longitude: simulasiKantor ? settings.longitude : gpsCoords?.lng,
            mode_simulasi: simulasiKantor,
          },
        }
      );
      setFeedback(
        `Absen Masuk tercatat pukul ${res.jam_masuk} WIB (${res.status_masuk}, jarak ${res.jarak_masuk_meter} meter).`
      );
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAbsenBusy(null);
    }
  };

  const handleCheckOut = async () => {
    setError(null);
    setFeedback(null);
    if (!simulasiKantor && !gpsCoords) {
      setError('Lokasi GPS belum terdeteksi. Klik Perbarui GPS atau aktifkan Mode Simulasi.');
      return;
    }
    setAbsenBusy('OUT');
    try {
      const res = await apiFetch<{ jam_pulang: string; jarak_pulang_meter: number }>(
        '/api/absensi/check-out',
        {
          method: 'POST',
          token,
          body: {
            latitude: simulasiKantor ? settings.latitude : gpsCoords?.lat,
            longitude: simulasiKantor ? settings.longitude : gpsCoords?.lng,
            mode_simulasi: simulasiKantor,
          },
        }
      );
      setFeedback(
        `Absen Pulang tercatat pukul ${res.jam_pulang} WIB (jarak ${res.jarak_pulang_meter} meter).`
      );
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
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
      <BentoCard>
        <FeatureHeader
          icon={UserCheck}
          title="Dashboard Karyawan & Absensi GPS"
          subtitle="Absensi geofencing 1-klik, indikator kinerja pribadi, serta riwayat gaji & uang operasional"
          user={user}
        />
      </BentoCard>

      {/* 1. Kartu Profil & Foto Karyawan */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4 sm:gap-5">
          <div className="relative shrink-0">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl neu-inset overflow-hidden flex items-center justify-center bg-[#8B0000]/10 dark:bg-rose-950/50">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={myKaryawan?.nama || user.nama_lengkap}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-2xl font-extrabold text-[#8B0000] dark:text-rose-300 font-display">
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
              className="absolute -bottom-2 -right-2 w-9 h-9 btn-maroon-3d rounded-xl flex items-center justify-center cursor-pointer"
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
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-50 truncate">
              {myKaryawan?.nama || user.nama_lengkap}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-[#8B0000] dark:text-rose-400">
              {myKaryawan?.jabatan || user.jabatan}
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-mono-num font-bold">NIK: {myKaryawan?.nik || '-'}</span>
              <span aria-hidden="true">·</span>
              <span>Divisi: {myKaryawan?.divisi || 'Operasional Jaringan PLN'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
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
            <Camera className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
            <span>{uploadingPhoto ? 'Mengunggah...' : 'Upload / Ganti Foto'}</span>
          </button>
        </div>
      </BentoCard>

      {error && (
        <div className="neu-surface p-4 border border-red-300 dark:border-rose-500/45 text-xs font-semibold text-red-700 dark:text-rose-300 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="neu-surface p-4 border border-emerald-300 dark:border-emerald-500/45 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Grid Utama: Absensi GPS (Kiri/Atas) & Kinerja Pribadi (Kanan/Bawah) */}
      <BentoFrameGroup className="maroon-frame-3d">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {/* 2. Tombol Absensi Berbasis GPS Geofencing (1-Klik) */}
          <BentoCard className="h-full">
            <div className="neu-surface h-full p-5 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#8B0000] dark:text-rose-400" />
                <span>Absensi GPS Geofencing (1-Klik)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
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
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#8B0000] dark:text-rose-400" />
                <span>{formatTanggal(clock.dateStr)}</span>
              </p>
              <p className="text-3xl font-extrabold text-slate-900 dark:text-slate-50 font-mono-num tracking-tight mt-0.5">
                {clock.timeStr} <span className="text-sm font-bold text-slate-500 dark:text-slate-400">WIB</span>
              </p>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 sm:text-right">
              <p>
                Jadwal Masuk:{' '}
                <span className="font-mono-num font-bold text-slate-900 dark:text-slate-50">{settings.jam_masuk}</span>{' '}
                <span className="text-slate-500 dark:text-slate-400">(+{settings.toleransi_terlambat_menit} mnt)</span>
              </p>
              <p>
                Jadwal Pulang:{' '}
                <span className="font-mono-num font-bold text-slate-900 dark:text-slate-50">{settings.jam_pulang}</span>
              </p>
            </div>
          </div>

          {/* Status Koordinat & Jarak Haversine */}
          <div className="space-y-3">
            <div className="neu-surface-sm p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <p className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-[#8B0000] dark:text-rose-400" />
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
                  <p className="text-slate-600 dark:text-slate-300">
                    Jarak aktual dari titik lokasi:{' '}
                    <span
                      className={`font-mono-num font-extrabold ${
                        isWithinGeofence ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-rose-400'
                      }`}
                    >
                      {jarakAktualMeter.toLocaleString('id-ID')} meter
                    </span>{' '}
                    (batas {settings.radius_meter} meter)
                  </p>
                )}
                {gpsError && !simulasiKantor && (
                  <p className="text-red-700 dark:text-rose-400 font-semibold">{gpsError}</p>
                )}
              </div>

              <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={simulasiKantor}
                  onChange={(e) => setSimulasiKantor(e.target.checked)}
                  className="accent-[#8B0000] w-4 h-4"
                />
                <span>Mode Simulasi Lokasi Kantor</span>
              </label>
            </div>

            {!simulasiKantor && jarakAktualMeter !== null && jarakAktualMeter > settings.radius_meter && (
              <div className="rounded-2xl bg-red-50/90 dark:bg-rose-950/60 border border-red-300 dark:border-rose-500/45 p-3.5 text-xs text-red-800 dark:text-rose-200 font-semibold flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-700 dark:text-rose-400 shrink-0 mt-0.5" />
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

          {/* 2 Tombol Besar Merah Maroon 3D */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              disabled={absenBusy !== null || Boolean(todayRecord?.jam_masuk) || !isWithinGeofence}
              onClick={handleCheckIn}
              className="btn-maroon-3d min-h-[54px] px-4 py-3 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              {absenBusy === 'IN' ? (
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              ) : (
                <LogIn className="w-5 h-5 shrink-0" />
              )}
              <span>
                {todayRecord?.jam_masuk ? `Masuk (${todayRecord.jam_masuk})` : 'ABSEN MASUK'}
              </span>
            </button>

            <button
              type="button"
              disabled={
                absenBusy !== null ||
                !todayRecord?.jam_masuk ||
                Boolean(todayRecord?.jam_pulang) ||
                !isWithinGeofence
              }
              onClick={handleCheckOut}
              className="btn-maroon-3d min-h-[54px] px-4 py-3 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              {absenBusy === 'OUT' ? (
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              ) : (
                <LogOut className="w-5 h-5 shrink-0" />
              )}
              <span>
                {todayRecord?.jam_pulang ? `Pulang (${todayRecord.jam_pulang})` : 'ABSEN PULANG'}
              </span>
            </button>
          </div>

          {/* Ringkasan Absensi Hari Ini */}
          <div className="neu-inset p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Status Hari Ini: </span>
              {todayRecord?.jam_masuk ? (
                <span
                  className={`font-bold ${
                    todayRecord.status_masuk === 'Tepat Waktu'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {todayRecord.status_masuk} · Masuk {todayRecord.jam_masuk}
                  {todayRecord.jam_pulang ? ` · Pulang ${todayRecord.jam_pulang}` : ' · Belum Pulang'}
                </span>
              ) : (
                <span className="font-semibold text-slate-700 dark:text-slate-200">Belum absen masuk hari ini</span>
              )}
            </div>
            {todayRecord?.jarak_masuk_meter !== undefined && (
              <span className="font-mono-num text-slate-500 dark:text-slate-400">
                Jarak: {todayRecord.jarak_masuk_meter}m
              </span>
            )}
          </div>
          </div>
          </BentoCard>

          {/* 3. Ringkasan Kinerja Pribadi & Indikator Penilaian */}
          <BentoCard className="h-full">
            <div className="neu-surface h-full p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <Award className="w-5 h-5 text-[#8B0000] dark:text-rose-400" />
                <span>Ringkasan Kinerja Pribadi</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tersinkronisasi otomatis dengan rekap absensi &amp; penilaian Admin Aplikasi
              </p>
            </div>
            {perfSummary && (
              <span
                className={`px-3 py-1 rounded-xl text-xs font-extrabold whitespace-nowrap ${
                  perfSummary.badge_variant === 'green'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : perfSummary.badge_variant === 'yellow'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                      : 'bg-red-100 text-red-800 dark:bg-rose-950/70 dark:text-rose-300'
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
                      <span className="font-bold text-slate-800 dark:text-slate-100">{ind.label}</span>
                      <span className="font-mono-num font-extrabold text-[#8B0000] dark:text-rose-400">
                        {ind.score.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-3.5 neu-inset p-0.5 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.max(0, ind.score))}%`,
                          background: 'linear-gradient(90deg, #8B0000, #B91C1C)',
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{ind.desc}</p>
                  </div>
                ))}
              </div>

              {perfSummary.catatan_penilai && (
                <div className="neu-inset p-3 text-xs text-slate-700 dark:text-slate-200">
                  <span className="font-bold text-slate-900 dark:text-slate-50">Catatan Evaluasi: </span>
                  {perfSummary.catatan_penilai}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">Data kinerja karyawan belum tersedia.</p>
          )}
            </div>
          </BentoCard>
        </div>

        {/* Peta Live Geofencing Lokasi Kantor & Posisi GPS Karyawan */}
        <BentoCard className="mt-5">
          <div className="neu-surface p-5 sm:p-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#8B0000] dark:text-rose-400 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Peta Lokasi Geofencing &amp; Posisi GPS Anda (Google Maps)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pantau posisi perangkat Anda terhadap zona radius absensi {settings.nama_lokasi}
                </p>
              </div>
            </div>
            {jarakAktualMeter !== null && (
              <span
                className={`px-3 py-1 rounded-xl text-xs font-extrabold font-mono-num self-start sm:self-center ${
                  isWithinGeofence
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : 'bg-red-100 text-red-800 dark:bg-rose-950/70 dark:text-rose-300'
                }`}
              >
                {isWithinGeofence ? 'Dalam Zona Geofence' : 'Di Luar Zona'} ({jarakAktualMeter.toLocaleString('id-ID')}m)
              </span>
            )}
          </div>

          <GeofenceGoogleMap
            officeLat={settings.latitude}
            officeLng={settings.longitude}
            officeName={settings.nama_lokasi}
            radiusMeter={settings.radius_meter}
            editable={false}
            employeeCoords={
              simulasiKantor
                ? { lat: settings.latitude, lng: settings.longitude }
                : gpsCoords
            }
            employeeLabel={
              simulasiKantor
                ? 'Posisi Simulasi Kantor'
                : myKaryawan?.nama || user.nama_lengkap
            }
            distanceMeter={jarakAktualMeter}
            isWithinGeofence={isWithinGeofence}
            heightClassName="h-[300px] sm:h-[340px]"
          />
          </div>
        </BentoCard>
      </BentoFrameGroup>

      {/* 4. Riwayat Penerimaan Gaji & Uang Makan / BBM + Log Absensi Terakhir */}
      <BentoFrameGroup className="maroon-frame-3d">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          <BentoCard className="h-full lg:col-span-2">
            <div className="neu-surface h-full p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Riwayat Penerimaan Gaji &amp; Uang Makan / BBM
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Rincian penghasilan dan uang operasional lapangan khusus milik Anda
                </p>
              </div>
              <div className="neu-inset p-1 flex items-center gap-1 self-start">
                <button
                  type="button"
                  onClick={() => setHistoryTab('GAJI')}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer ${
                    historyTab === 'GAJI' ? 'btn-maroon-3d' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5 shrink-0" />
                  <span>Gaji Bulanan ({myPayroll.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab('MAKAN_BBM')}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer ${
                    historyTab === 'MAKAN_BBM' ? 'btn-maroon-3d' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Fuel className="w-3.5 h-3.5 shrink-0" />
                  <span>Makan &amp; BBM ({myMakanBbm.length})</span>
                </button>
              </div>
            </div>

            {historyTab === 'GAJI' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300/70 dark:border-rose-900/45 text-[11px] font-bold text-slate-500 dark:text-slate-300">
                      <th className="py-3.5 pr-4">Periode</th>
                      <th className="py-3.5 px-4 text-right">Gaji Pokok</th>
                      <th className="py-3.5 px-4 text-right">Lembur + Tunj.</th>
                      <th className="py-3.5 px-4 text-right">Potongan</th>
                      <th className="py-3.5 px-4 text-right">Total Diterima</th>
                      <th className="py-3.5 pl-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300/50 dark:divide-rose-900/35 text-xs">
                    {myPayroll.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                          Belum ada riwayat slip gaji untuk akun Anda.
                        </td>
                      </tr>
                    ) : (
                      myPayroll.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3.5 pr-4 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {NAMA_BULAN[p.bulan - 1]} {p.tahun}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-num dark:text-slate-200">
                            {formatRupiah(p.gaji_pokok)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                            +{formatRupiah(p.lembur + p.tunjangan)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-num text-red-700 dark:text-rose-400">
                            -{formatRupiah(p.potongan)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-num font-extrabold text-slate-900 dark:text-slate-50">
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
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300/70 dark:border-rose-900/45 text-[11px] font-bold text-slate-500 dark:text-slate-300">
                      <th className="py-3.5 pr-4">Tanggal</th>
                      <th className="py-3.5 px-4">Jenis &amp; Proyek</th>
                      <th className="py-3.5 px-4 text-right">Nominal</th>
                      <th className="py-3.5 pl-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300/50 dark:divide-rose-900/35 text-xs">
                    {myMakanBbm.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500 dark:text-slate-400">
                          Belum ada catatan uang makan &amp; BBM untuk Anda.
                        </td>
                      </tr>
                    ) : (
                      myMakanBbm.map((m) => (
                        <tr key={m.id}>
                          <td className="py-3.5 pr-4 font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatTanggal(m.tanggal)}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-900 dark:text-slate-100">{m.jenis}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {m.lokasi_proyek}
                              {m.keterangan ? ` · ${m.keterangan}` : ''}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-num font-extrabold text-[#8B0000] dark:text-rose-400">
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
            )}
            </div>
          </BentoCard>

          {/* Riwayat Absensi Terbaru */}
          <BentoCard className="h-full">
            <div className="neu-surface h-full p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Riwayat Absensi Terakhir</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Log kehadiran GPS Anda</p>
            </div>
            <div className="divide-y divide-slate-300/60 dark:divide-rose-900/40 max-h-72 overflow-y-auto">
              {myAbsensi.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">Belum ada data absensi.</p>
              ) : (
                myAbsensi.slice(0, 10).map((abs) => (
                  <div key={abs.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-100">{formatTanggal(abs.tanggal)}</p>
                      <p className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                        Masuk: {abs.jam_masuk || '-'} · Pulang: {abs.jam_pulang || '-'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`font-bold ${
                          abs.status_masuk === 'Tepat Waktu'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {abs.status_masuk || '-'}
                      </span>
                      {abs.jarak_masuk_meter !== undefined && (
                        <p className="font-mono-num text-[10px] text-slate-500 dark:text-slate-400">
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
