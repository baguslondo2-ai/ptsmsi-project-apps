import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Crosshair,
  Loader2,
  MapPin,
  Save,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, KinerjaKaryawan, UserProfile } from '../../types';
import { computeEmployeePerformance } from '../../utils/kinerja';
import { BentoCard, BentoContainer, BentoFrameGroup } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { GeofenceGoogleMap } from '../GeofenceGoogleMap';

interface PengaturanAbsensiModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

export const PengaturanAbsensiModule: React.FC<PengaturanAbsensiModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
}) => {
  const initialCfg = data.pengaturan_absensi || {
    jam_masuk: '08:00',
    toleransi_terlambat_menit: 15,
    jam_pulang: '17:00',
    nama_lokasi: 'Kantor Pusat & Gudang PT SMSI (Cikokol)',
    latitude: -6.178306,
    longitude: 106.631889,
    radius_meter: 150,
    updated_at: '',
  };

  const [jamMasuk, setJamMasuk] = useState(initialCfg.jam_masuk);
  const [toleransiMenit, setToleransiMenit] = useState(String(initialCfg.toleransi_terlambat_menit));
  const [jamPulang, setJamPulang] = useState(initialCfg.jam_pulang);
  const [namaLokasi, setNamaLokasi] = useState(initialCfg.nama_lokasi);
  const [latitude, setLatitude] = useState(String(initialCfg.latitude));
  const [longitude, setLongitude] = useState(String(initialCfg.longitude));
  const [radiusMeter, setRadiusMeter] = useState(String(initialCfg.radius_meter));

  const [locating, setLocating] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingKarId, setSavingKarId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const kinerjaMap = useMemo(() => {
    const map = new Map<string, KinerjaKaryawan>();
    for (const k of data.kinerja_karyawan) map.set(k.karyawan_id, k);
    return map;
  }, [data.kinerja_karyawan]);

  const [scoreDrafts, setScoreDrafts] = useState<
    Record<string, { prod: string; k3: string; catatan: string }>
  >(() => {
    const init: Record<string, { prod: string; k3: string; catatan: string }> = {};
    for (const kar of data.karyawan) {
      const existing = data.kinerja_karyawan.find((k) => k.karyawan_id === kar.id);
      init[kar.id] = {
        prod: String(existing?.skor_produktivitas ?? 85),
        k3: String(existing?.skor_k3_nota ?? 85),
        catatan: existing?.catatan_penilai || '',
      };
    }
    return init;
  });

  const handleAmbilKoordinat = () => {
    if (!navigator.geolocation) {
      setError('Perangkat atau browser Anda tidak mendukung geolokasi GPS.');
      return;
    }
    setError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
        setFeedback('Koordinat GPS lokasi Anda saat ini berhasil diisikan.');
      },
      () => {
        setLocating(false);
        setError('Gagal mengambil koordinat GPS. Pastikan izin lokasi browser telah diaktifkan.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSavingConfig(true);
    try {
      await apiFetch('/api/pengaturan-absensi', {
        method: 'PUT',
        token,
        body: {
          jam_masuk: jamMasuk,
          toleransi_terlambat_menit: Number(toleransiMenit),
          jam_pulang: jamPulang,
          nama_lokasi: namaLokasi,
          latitude: Number(latitude),
          longitude: Number(longitude),
          radius_meter: Number(radiusMeter),
        },
      });
      setFeedback('Pengaturan jam absensi & koordinat geofencing berhasil disimpan dan langsung aktif.');
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveKinerja = async (karyawanId: string, nama: string) => {
    const draft = scoreDrafts[karyawanId] || { prod: '85', k3: '85', catatan: '' };
    setError(null);
    setFeedback(null);
    setSavingKarId(karyawanId);
    try {
      await apiFetch(`/api/kinerja-karyawan/${karyawanId}`, {
        method: 'PUT',
        token,
        body: {
          skor_produktivitas: Number(draft.prod),
          skor_k3_nota: Number(draft.k3),
          catatan_penilai: draft.catatan,
        },
      });
      setFeedback(
        `Skor kinerja ${nama} berhasil diperbarui & tersinkronisasi ke Dashboard Direktur serta Karyawan.`
      );
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingKarId(null);
    }
  };

  return (
    <BentoContainer className="space-y-6">
      <BentoCard>
        <FeatureHeader
          icon={MapPin}
          title="Pengaturan Absensi, Geofencing & Penilaian Kinerja"
          subtitle="Konfigurasi jam masuk/pulang, titik koordinat GPS kantor, dan skor indikator kinerja karyawan"
          user={user}
        />
      </BentoCard>

      {error && (
        <div className="neu-surface p-3.5 border border-red-300 dark:border-rose-500/45 text-xs font-semibold text-red-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {feedback && (
        <div className="neu-surface p-3.5 border border-emerald-300 dark:border-emerald-500/45 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Form Jam Absensi & Titik Koordinat Geofencing */}
      <BentoFrameGroup className="maroon-frame-3d">
        <form onSubmit={handleSaveConfig} className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          <BentoCard className="h-full">
            <div className="neu-surface h-full p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-[#8B0000] dark:text-rose-400 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Pengaturan Jam Absensi</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Menentukan status Tepat Waktu vs Terlambat secara otomatis (WIB)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Jam Masuk Normal</label>
                  <input
                    type="time"
                    required
                    value={jamMasuk}
                    onChange={(e) => setJamMasuk(e.target.value)}
                    className="w-full min-h-[44px] neu-inset px-3.5 py-2 text-sm font-mono-num outline-none dark:text-slate-50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Toleransi Terlambat (Menit)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    required
                    value={toleransiMenit}
                    onChange={(e) => setToleransiMenit(e.target.value)}
                    className="w-full min-h-[44px] neu-inset px-3.5 py-2 text-sm font-mono-num outline-none dark:text-slate-50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Jam Pulang Normal</label>
                  <input
                    type="time"
                    required
                    value={jamPulang}
                    onChange={(e) => setJamPulang(e.target.value)}
                    className="w-full min-h-[44px] neu-inset px-3.5 py-2 text-sm font-mono-num outline-none dark:text-slate-50"
                  />
                </div>
              </div>
            </div>

            <div className="neu-inset p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-bold text-slate-800 dark:text-slate-100">Ringkasan Jadwal Aktif</p>
              <p>
                Masuk <span className="font-mono-num font-bold text-[#8B0000] dark:text-rose-400">{jamMasuk} WIB</span> (toleransi{' '}
                <span className="font-mono-num font-bold">{toleransiMenit} menit</span>) · Pulang{' '}
                <span className="font-mono-num font-bold text-[#8B0000] dark:text-rose-400">{jamPulang} WIB</span>
              </p>
            </div>
            </div>
          </BentoCard>

          <BentoCard className="h-full">
            <div className="neu-surface h-full p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#8B0000] dark:text-rose-400" />
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Titik Koordinat Geofencing</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Validasi jarak Haversine untuk absensi GPS karyawan
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleAmbilKoordinat}
              disabled={locating}
              className="btn-neu min-h-[40px] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start"
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B0000] dark:text-rose-400" />
              ) : (
                <Crosshair className="w-3.5 h-3.5 text-[#8B0000] dark:text-rose-400" />
              )}
              <span>Ambil Koordinat Lokasi Saya Sekarang</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nama Lokasi Kantor / Proyek
              </label>
              <input
                type="text"
                required
                value={namaLokasi}
                onChange={(e) => setNamaLokasi(e.target.value)}
                className="w-full min-h-[44px] neu-inset px-3.5 py-2 text-sm outline-none dark:text-slate-50"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Latitude</label>
              <input
                type="number"
                step="any"
                required
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full min-h-[44px] neu-inset px-3.5 py-2 text-sm font-mono-num outline-none dark:text-slate-50"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Longitude</label>
              <input
                type="number"
                step="any"
                required
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full min-h-[44px] neu-inset px-3.5 py-2 text-sm font-mono-num outline-none dark:text-slate-50"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Radius Diizinkan (Meter)</label>
              <input
                type="number"
                min={10}
                required
                value={radiusMeter}
                onChange={(e) => setRadiusMeter(e.target.value)}
                className="w-full min-h-[44px] neu-inset px-3.5 py-2 text-sm font-mono-num outline-none dark:text-slate-50"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={savingConfig}
                className="w-full btn-maroon-3d min-h-[44px] px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingConfig ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Simpan Pengaturan Absensi</span>
              </button>
            </div>
              </div>
            </div>
          </BentoCard>
          </form>

          {/* Peta Interaktif Google Maps Pemilih Titik Geofencing */}
          <BentoCard className="mt-5">
            <div className="neu-surface p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#8B0000] dark:text-rose-400 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    Peta Lokasi &amp; Radius Geofencing (Google Maps)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Klik titik lokasi di peta atau geser pin merah untuk memperbarui Latitude &amp; Longitude sebelum menyimpan
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono-num font-bold text-[#8B0000] dark:text-rose-400">
                {Number(latitude || initialCfg.latitude).toFixed(6)},{' '}
                {Number(longitude || initialCfg.longitude).toFixed(6)} ·{' '}
                {Number(radiusMeter) || initialCfg.radius_meter}m
              </span>
            </div>

            <GeofenceGoogleMap
              officeLat={Number(latitude) || initialCfg.latitude}
              officeLng={Number(longitude) || initialCfg.longitude}
              officeName={namaLokasi}
              radiusMeter={Number(radiusMeter) || initialCfg.radius_meter}
              editable={true}
              onOfficeCoordsChange={(lat, lng) => {
                setLatitude(lat.toFixed(6));
                setLongitude(lng.toFixed(6));
              }}
              heightClassName="h-[320px] sm:h-[360px]"
            />
            </div>
          </BentoCard>
        </BentoFrameGroup>

      {/* Form Input / Penyesuaian Skor Indikator Kinerja Karyawan */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#8B0000] dark:text-rose-400 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Penilaian Indikator Kinerja Karyawan (Tersinkron ke Direktur &amp; Karyawan)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kedisiplinan Absensi (40%) dihitung otomatis · Sesuaikan skor Produktivitas (35%) &amp; Kepatuhan K3 / Nota (25%)
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300/70 dark:border-rose-900/45 text-[11px] font-bold text-slate-500 dark:text-slate-300">
                  <th className="py-3.5 pr-4">Karyawan</th>
                  <th className="py-3.5 px-4 text-center">Disiplin Absen (40%)</th>
                  <th className="py-3.5 px-4">Produktivitas (35%)</th>
                  <th className="py-3.5 px-4">K3 &amp; Nota (25%)</th>
                  <th className="py-3.5 px-4">Catatan Penilai</th>
                  <th className="py-3.5 px-4 text-center">Total Skor</th>
                  <th className="py-3.5 pl-4 text-right">Simpan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/50 dark:divide-rose-900/35 text-xs">
              {data.karyawan.map((kar) => {
                const draft = scoreDrafts[kar.id] || {
                  prod: String(kinerjaMap.get(kar.id)?.skor_produktivitas ?? 85),
                  k3: String(kinerjaMap.get(kar.id)?.skor_k3_nota ?? 85),
                  catatan: kinerjaMap.get(kar.id)?.catatan_penilai || '',
                };
                const basePerf = computeEmployeePerformance(kar, data.absensi, kinerjaMap);
                const previewProd = Math.min(100, Math.max(0, Number(draft.prod) || 0));
                const previewK3 = Math.min(100, Math.max(0, Number(draft.k3) || 0));
                const previewTotal =
                  Math.round(
                    (basePerf.kedisiplinan * 0.4 + previewProd * 0.35 + previewK3 * 0.25) * 10
                  ) / 10;

                return (
                  <tr key={kar.id} className="hover:bg-white/40 dark:hover:bg-rose-950/30 transition-colors">
                    <td className="py-3.5 pr-4">
                      <p className="font-bold text-slate-900 dark:text-slate-100">{kar.nama}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {kar.nik} · {kar.jabatan}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono-num font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {basePerf.kedisiplinan.toFixed(1)}%
                      <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        {basePerf.tepat_waktu_count}/{basePerf.total_hadir} tepat waktu
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={draft.prod}
                        onChange={(e) =>
                          setScoreDrafts((prev) => ({
                            ...prev,
                            [kar.id]: { ...draft, prod: e.target.value },
                          }))
                        }
                        aria-label={`Skor produktivitas ${kar.nama}`}
                        className="w-20 neu-inset px-2.5 py-2 text-xs font-mono-num text-center outline-none dark:text-slate-50"
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={draft.k3}
                        onChange={(e) =>
                          setScoreDrafts((prev) => ({
                            ...prev,
                            [kar.id]: { ...draft, k3: e.target.value },
                          }))
                        }
                        aria-label={`Skor K3 dan nota ${kar.nama}`}
                        className="w-20 neu-inset px-2.5 py-2 text-xs font-mono-num text-center outline-none dark:text-slate-50"
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      <input
                        type="text"
                        value={draft.catatan}
                        onChange={(e) =>
                          setScoreDrafts((prev) => ({
                            ...prev,
                            [kar.id]: { ...draft, catatan: e.target.value },
                          }))
                        }
                        placeholder="Catatan evaluasi..."
                        className="w-full min-w-[160px] neu-inset px-2.5 py-2 text-xs outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                      />
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-lg font-mono-num font-extrabold ${
                          previewTotal >= 85
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : previewTotal >= 70
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              : 'bg-red-100 text-red-800 dark:bg-rose-950/70 dark:text-rose-300'
                        }`}
                      >
                        {previewTotal.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={savingKarId === kar.id}
                        onClick={() => handleSaveKinerja(kar.id, kar.nama)}
                        className="btn-maroon-3d px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {savingKarId === kar.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Save className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>Simpan</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        </div>
      </BentoCard>
    </BentoContainer>
  );
};
