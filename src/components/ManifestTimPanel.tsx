import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  HardHat,
  Loader2,
  MapPin,
  Plus,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  AppDataset,
  ManifestKeberangkatan,
  ManifestStatus,
  UserProfile,
} from '../types';
import { formatTanggal } from '../utils/format';

interface ManifestTimPanelProps {
  data: AppDataset;
  user: UserProfile;
  token: string;
  canCreate?: boolean;
  canUpdateStatus?: boolean;
  compact?: boolean;
  title?: string;
  subtitle?: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const STATUS_BADGE: Record<ManifestStatus, string> = {
  'Siap Berangkat': 'bg-amber-500/15 text-amber-400 border border-amber-500/40',
  'Di Lapangan': 'bg-sky-500/15 text-sky-400 border border-sky-500/40',
  Kembali: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35',
};

export const ManifestTimPanel: React.FC<ManifestTimPanelProps> = ({
  data,
  user,
  token,
  canCreate = false,
  canUpdateStatus = false,
  compact = false,
  title = 'Manifest Keberangkatan Tim Lapangan',
  subtitle = 'Tersinkronisasi real-time antara Driver, Mandor, Laden, Kepala Mandor & Manajemen.',
  onRefresh,
  onToast,
}) => {
  const manifests = useMemo(() => data.manifest_keberangkatan || [], [data.manifest_keberangkatan]);
  const alatLogs = useMemo(() => data.alat_dibawa || [], [data.alat_dibawa]);
  const anggotaTim = data.rotasi_mandor?.anggota || [];

  const [showForm, setShowForm] = useState(false);
  const [armadaId, setArmadaId] = useState(data.armada[0]?.id || '');
  const [mandorNama, setMandorNama] = useState(
    anggotaTim.find((a) => a.is_mandor_aktif)?.nama || anggotaTim[0]?.nama || ''
  );
  const [ladenText, setLadenText] = useState(
    anggotaTim
      .filter((a) => a.peran_hari_ini === 'laden' || a.peran_normal === 'laden')
      .map((a) => a.nama)
      .slice(0, 2)
      .join(', ')
  );
  const [karyawanText, setKaryawanText] = useState(
    anggotaTim
      .filter((a) => !a.is_mandor_aktif && a.peran_normal !== 'laden')
      .map((a) => a.nama)
      .slice(0, 3)
      .join(', ')
  );
  const [proyekId, setProyekId] = useState(data.proyek[0]?.id || '');
  const [catatan, setCatatan] = useState('');
  const [statusAwal, setStatusAwal] = useState<ManifestStatus>('Siap Berangkat');
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const visibleManifests = compact ? manifests.slice(0, 4) : manifests;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const armada = data.armada.find((a) => a.id === armadaId);
    const proyek = data.proyek.find((p) => p.id === proyekId);
    if (!armada || !mandorNama.trim() || !proyek) {
      onToast('error', 'Pilih armada, isi nama Mandor, dan pilih proyek tujuan.');
      return;
    }

    setSaving(true);
    try {
      await apiFetch('/api/manifest-keberangkatan', {
        method: 'POST',
        token,
        body: {
          armada_id: armada.id,
          nama_armada: armada.nama_unit,
          plat_nomor: armada.plat_nomor,
          driver_nama: user.nama_lengkap,
          mandor_nama: mandorNama.trim(),
          laden_list: ladenText.split(',').map((s) => s.trim()).filter(Boolean),
          karyawan_list: karyawanText.split(',').map((s) => s.trim()).filter(Boolean),
          proyek_id: proyek.id,
          tujuan_proyek: proyek.nama_proyek,
          status: statusAwal,
          catatan: catatan.trim(),
        },
      });
      setCatatan('');
      setShowForm(false);
      await onRefresh();
      onToast('success', `Manifest keberangkatan ${armada.nama_unit} berhasil disimpan & disiarkan.`);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (manifest: ManifestKeberangkatan, status: ManifestStatus) => {
    setUpdatingId(manifest.id);
    try {
      await apiFetch(`/api/manifest-keberangkatan/${manifest.id}`, {
        method: 'PATCH',
        token,
        body: { status },
      });
      await onRefresh();
      onToast('success', `Status manifest ${manifest.nama_armada} diperbarui menjadi "${status}".`);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section className="silver-frame-3d">
      <div className="neu-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl neu-inset flex items-center justify-center shrink-0 text-amber-400">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-display font-extrabold text-[#F8FAFC] truncate">
                {title}
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">{subtitle}</p>
            </div>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className={`${showForm ? 'btn-neu' : 'btn-silver-neu-3d'} min-h-[38px] px-3.5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showForm ? 'Tutup Form' : 'Buat Manifest'}</span>
            </button>
          )}
        </div>

        {canCreate && showForm && (
          <form onSubmit={handleSubmit} className="neu-inset p-3.5 sm:p-4 space-y-3 rounded-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#94A3B8] mb-1">
                  Armada Berangkat
                </label>
                <select
                  value={armadaId}
                  onChange={(e) => setArmadaId(e.target.value)}
                  className="w-full h-10 rounded-xl neu-inset px-3 text-xs font-semibold text-[#F8FAFC] bg-transparent outline-none"
                >
                  {data.armada.map((a) => (
                    <option key={a.id} value={a.id} className="bg-slate-900">
                      {a.kode_unit} · {a.nama_unit} ({a.plat_nomor})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#94A3B8] mb-1">
                  Proyek Tujuan
                </label>
                <select
                  value={proyekId}
                  onChange={(e) => setProyekId(e.target.value)}
                  className="w-full h-10 rounded-xl neu-inset px-3 text-xs font-semibold text-[#F8FAFC] bg-transparent outline-none"
                >
                  {data.proyek.map((p) => (
                    <option key={p.id} value={p.id} className="bg-slate-900">
                      {p.kode_proyek} · {p.nama_proyek}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#94A3B8] mb-1">
                  Status Keberangkatan
                </label>
                <select
                  value={statusAwal}
                  onChange={(e) => setStatusAwal(e.target.value as ManifestStatus)}
                  className="w-full h-10 rounded-xl neu-inset px-3 text-xs font-semibold text-[#F8FAFC] bg-transparent outline-none"
                >
                  <option value="Siap Berangkat" className="bg-slate-900">Siap Berangkat</option>
                  <option value="Di Lapangan" className="bg-slate-900">Di Lapangan</option>
                  <option value="Kembali" className="bg-slate-900">Kembali</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#94A3B8] mb-1">
                  Mandor Pendamping
                </label>
                <input
                  type="text"
                  required
                  value={mandorNama}
                  onChange={(e) => setMandorNama(e.target.value)}
                  placeholder="Nama Mandor aktif"
                  className="w-full h-10 rounded-xl neu-inset px-3 text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 bg-transparent outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#94A3B8] mb-1">
                  Daftar Laden (pisahkan koma)
                </label>
                <input
                  type="text"
                  value={ladenText}
                  onChange={(e) => setLadenText(e.target.value)}
                  placeholder="Contoh: Slamet Riyadi, Imam Safii"
                  className="w-full h-10 rounded-xl neu-inset px-3 text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 bg-transparent outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#94A3B8] mb-1">
                  Karyawan Lapangan (pisahkan koma)
                </label>
                <input
                  type="text"
                  value={karyawanText}
                  onChange={(e) => setKaryawanText(e.target.value)}
                  placeholder="Contoh: Ahmad Fauzi, Eko Prasetyo"
                  className="w-full h-10 rounded-xl neu-inset px-3 text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 bg-transparent outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#94A3B8] mb-1">
                Catatan Muatan / Keberangkatan
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: Bawa tiang 12m, kabel AAAC & perlengkapan K3"
                className="w-full h-10 rounded-xl neu-inset px-3 text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 bg-transparent outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn-neu min-h-[38px] px-4 py-1.5 !rounded-xl text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-silver-neu-3d min-h-[38px] px-4 py-1.5 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{saving ? 'Menyimpan...' : 'Simpan Manifest'}</span>
              </button>
            </div>
          </form>
        )}

        {visibleManifests.length === 0 ? (
          <div className="neu-inset rounded-2xl p-6 text-center">
            <ClipboardList className="w-6 h-6 text-[#94A3B8] mx-auto mb-2" />
            <p className="text-xs font-bold text-[#CBD5E1]">Belum ada manifest keberangkatan tercatat</p>
            <p className="text-[11px] text-[#94A3B8] mt-1">
              Driver atau Admin Aplikasi dapat mencatat manifest keberangkatan armada &amp; tim di sini.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleManifests.map((m) => {
              const relatedAlat = alatLogs.filter(
                (a) =>
                  a.tanggal === m.tanggal &&
                  ((m.proyek_id && a.proyek_id === m.proyek_id) ||
                    a.nama_proyek.toLowerCase() === m.tujuan_proyek.toLowerCase())
              );
              const totalAlatItems = relatedAlat.reduce((sum, l) => sum + l.items.length, 0);

              return (
                <div key={m.id} className="neu-inset rounded-2xl p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-extrabold text-[#F8FAFC]">
                          {m.nama_armada}
                        </span>
                        {m.plat_nomor && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-500/15 text-slate-300 border border-slate-500/35">
                            {m.plat_nomor}
                          </span>
                        )}
                        <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${STATUS_BADGE[m.status]}`}>
                          {m.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-sky-400" />
                          <span className="text-[#CBD5E1] font-semibold">{m.tujuan_proyek}</span>
                        </span>
                        <span>· {formatTanggal(m.tanggal)} ({m.waktu_berangkat})</span>
                      </p>
                    </div>

                    {canUpdateStatus && (
                      <select
                        value={m.status}
                        disabled={updatingId === m.id}
                        onChange={(e) => handleStatusChange(m, e.target.value as ManifestStatus)}
                        className="h-8 rounded-xl neu-inset px-2.5 text-[11px] font-bold text-[#F8FAFC] bg-transparent outline-none shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <option value="Siap Berangkat" className="bg-slate-900">Siap Berangkat</option>
                        <option value="Di Lapangan" className="bg-slate-900">Di Lapangan</option>
                        <option value="Kembali" className="bg-slate-900">Kembali</option>
                      </select>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="rounded-xl border border-slate-400/15 bg-black/20 px-2.5 py-2">
                      <span className="text-[#94A3B8] font-bold block">Driver &amp; Mandor</span>
                      <span className="text-[#F8FAFC] font-semibold inline-flex items-center gap-1 mt-0.5">
                        <HardHat className="w-3 h-3 text-amber-400 shrink-0" />
                        {m.driver_nama} / {m.mandor_nama}
                      </span>
                    </div>

                    <div className="rounded-xl border border-slate-400/15 bg-black/20 px-2.5 py-2">
                      <span className="text-[#94A3B8] font-bold block">Laden</span>
                      <span className="text-[#CBD5E1] font-semibold mt-0.5 block truncate">
                        {m.laden_list.length > 0 ? m.laden_list.join(', ') : '-'}
                      </span>
                    </div>

                    <div className="rounded-xl border border-slate-400/15 bg-black/20 px-2.5 py-2">
                      <span className="text-[#94A3B8] font-bold block">Karyawan Lapangan</span>
                      <span className="text-[#CBD5E1] font-semibold inline-flex items-center gap-1 mt-0.5 truncate">
                        <Users className="w-3 h-3 text-sky-400 shrink-0" />
                        <span className="truncate">
                          {m.karyawan_list.length > 0 ? m.karyawan_list.join(', ') : '-'}
                        </span>
                      </span>
                    </div>
                  </div>

                  {totalAlatItems > 0 && (
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 flex items-start gap-2 text-[11px]">
                      <Wrench className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="text-[#CBD5E1]">
                        <span className="font-extrabold text-emerald-300">
                          Alat dibawa ({totalAlatItems} jenis):{' '}
                        </span>
                        {relatedAlat
                          .flatMap((l) => l.items.map((it) => `${it.nama_alat} (${it.qty} ${it.satuan})`))
                          .join(', ')}
                      </div>
                    </div>
                  )}

                  {m.catatan && (
                    <p className="text-[11px] text-[#94A3B8] border-t border-slate-400/15 pt-2">
                      Catatan: <span className="text-[#CBD5E1]">{m.catatan}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
