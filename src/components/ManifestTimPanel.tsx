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
import { buildFieldWorkerRoster } from '../utils/dailyRole';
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

const STATUS_OPTIONS: ManifestStatus[] = ['Siap Berangkat', 'Di Lapangan', 'Kembali'];

const STATUS_BADGE: Record<ManifestStatus, string> = {
  'Siap Berangkat': 'bg-amber-500/15 text-amber-300 border border-amber-500/40',
  'Di Lapangan': 'bg-sky-500/15 text-sky-300 border border-sky-500/40',
  Kembali: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35',
};

const MUATAN_PRESETS = [
  'Tiang Beton, Kabel AAAC & Perlengkapan K3',
  'Material Jaringan, Isolator & Alat Kerja',
  'Perbaikan Jaringan & Inspeksi Jalur',
  'Mobilisasi Alat Berat & Tim Teknis',
];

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
  const roster = useMemo(() => buildFieldWorkerRoster(data), [data]);

  const mandorCandidates = useMemo(() => {
    const byRole = roster.filter((w) => w.peran_hari_ini === 'mandor');
    return byRole.length > 0 ? byRole : roster;
  }, [roster]);

  const ladenCandidates = useMemo(() => {
    const byRole = roster.filter((w) => w.peran_hari_ini === 'laden');
    return byRole.length > 0 ? byRole : roster;
  }, [roster]);

  const karyawanCandidates = useMemo(() => {
    const byRole = roster.filter(
      (w) => w.peran_hari_ini === 'karyawan_lapangan' || w.peran_hari_ini === 'driver'
    );
    return byRole.length > 0 ? byRole : roster;
  }, [roster]);

  const [showForm, setShowForm] = useState(false);
  const [selectedArmadaId, setSelectedArmadaId] = useState<string>('');
  const [selectedProyekId, setSelectedProyekId] = useState<string>('');
  const [selectedMandor, setSelectedMandor] = useState<string>('');
  const [selectedLadens, setSelectedLadens] = useState<string[]>([]);
  const [selectedKaryawans, setSelectedKaryawans] = useState<string[]>([]);
  const [selectedCatatan, setSelectedCatatan] = useState<string>(MUATAN_PRESETS[0]);
  const [statusAwal, setStatusAwal] = useState<ManifestStatus>('Siap Berangkat');
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const activeArmadaId = selectedArmadaId || data.armada[0]?.id || '';
  const activeProyekId = selectedProyekId || data.proyek[0]?.id || '';
  const activeMandorNama = selectedMandor || mandorCandidates[0]?.nama || user.nama_lengkap;

  const visibleManifests = compact ? manifests.slice(0, 4) : manifests;

  const toggleItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, name: string) => {
    setList((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  };

  const handleCreateManifest = async () => {
    const armada = data.armada.find((a) => a.id === activeArmadaId);
    const proyek = data.proyek.find((p) => p.id === activeProyekId);
    if (!armada || !activeMandorNama.trim() || !proyek) {
      onToast('error', 'Pastikan armada, mandor pendamping, dan proyek tujuan sudah tersedia.');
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
          mandor_nama: activeMandorNama.trim(),
          laden_list: selectedLadens,
          karyawan_list: selectedKaryawans,
          proyek_id: proyek.id,
          tujuan_proyek: proyek.nama_proyek,
          status: statusAwal,
          catatan: selectedCatatan,
        },
      });
      setShowForm(false);
      setSelectedLadens([]);
      setSelectedKaryawans([]);
      await onRefresh();
      onToast('success', `Manifest keberangkatan ${armada.nama_unit} berhasil disimpan & disiarkan.`);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (manifest: ManifestKeberangkatan, status: ManifestStatus) => {
    if (manifest.status === status) return;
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
      <div className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-4">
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

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <span className="text-[11px] font-bold font-mono-num px-3 py-1 rounded-full bg-slate-500/15 text-slate-200 border border-slate-400/35">
              <span className="dark-metallic-number">{manifests.length}</span> Manifest
            </span>
            {canCreate && (
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className={`${showForm ? 'btn-neu text-[#F8FAFC]' : 'btn-silver-neu-3d'} min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showForm ? 'Tutup' : 'Buat Manifest'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Form Pembuatan Manifest 100% Berbasis Tombol Klik */}
        {canCreate && showForm && (
          <div className="dark-metallic-card p-3.5 sm:p-4 space-y-3.5 rounded-2xl">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold text-[#94A3B8]">
                1. Pilih Armada Berangkat
              </span>
              {data.armada.length === 0 ? (
                <p className="text-[11px] text-amber-300">Belum ada unit armada terdaftar di database.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {data.armada.map((a) => {
                    const active = a.id === activeArmadaId;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelectedArmadaId(a.id)}
                        className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {a.kode_unit} · {a.nama_unit} ({a.plat_nomor})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold text-[#94A3B8]">
                2. Pilih Proyek Tujuan
              </span>
              {data.proyek.length === 0 ? (
                <p className="text-[11px] text-amber-300">Belum ada proyek aktif di database.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {data.proyek.map((p) => {
                    const active = p.id === activeProyekId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedProyekId(p.id)}
                        className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {p.kode_proyek} · {p.nama_proyek}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-[#94A3B8]">
                  3. Status Awal Keberangkatan
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_OPTIONS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusAwal(st)}
                      className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        statusAwal === st ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-[#94A3B8]">
                  4. Mandor Pendamping
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {mandorCandidates.length === 0 ? (
                    <span className="text-[11px] text-[#CBD5E1] font-bold">{activeMandorNama}</span>
                  ) : (
                    mandorCandidates.slice(0, 8).map((m) => {
                      const active = activeMandorNama === m.nama;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setSelectedMandor(m.nama)}
                          className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                            active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {m.nama}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {ladenCandidates.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-[#94A3B8]">
                  5. Pilih Laden ({selectedLadens.length} dipilih)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ladenCandidates.map((l) => {
                    const active = selectedLadens.includes(l.nama);
                    return (
                      <button
                        key={l.key}
                        type="button"
                        onClick={() => toggleItem(selectedLadens, setSelectedLadens, l.nama)}
                        className={`px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {l.nama}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {karyawanCandidates.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-[#94A3B8]">
                  6. Pilih Karyawan Lapangan ({selectedKaryawans.length} dipilih)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {karyawanCandidates.map((k) => {
                    const active = selectedKaryawans.includes(k.nama);
                    return (
                      <button
                        key={k.key}
                        type="button"
                        onClick={() => toggleItem(selectedKaryawans, setSelectedKaryawans, k.nama)}
                        className={`px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {k.nama}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold text-[#94A3B8]">
                7. Paket Muatan / Catatan Cepat
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MUATAN_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSelectedCatatan(preset)}
                    className={`px-3 py-1 !rounded-full text-[11px] font-bold cursor-pointer ${
                      selectedCatatan === preset ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-400/15">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn-neu min-h-[36px] px-4 py-1.5 !rounded-full text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving || data.armada.length === 0 || data.proyek.length === 0}
                onClick={handleCreateManifest}
                className="btn-silver-neu-3d min-h-[36px] px-4 py-1.5 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{saving ? 'Menyimpan...' : 'Simpan Manifest'}</span>
              </button>
            </div>
          </div>
        )}

        {visibleManifests.length === 0 ? (
          <div className="neu-inset rounded-2xl p-6 text-center">
            <ClipboardList className="w-6 h-6 text-[#94A3B8] mx-auto mb-2" />
            <p className="text-xs font-bold text-[#CBD5E1]">Belum ada manifest keberangkatan tercatat</p>
            <p className="text-[11px] text-[#94A3B8] mt-1">
              Driver, Mandor, atau Kepala Mandor dapat mencatat manifest armada &amp; tim melalui tombol Buat Manifest.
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
                <div key={m.id} className="dark-metallic-card rounded-2xl p-3.5 sm:p-4 space-y-2.5">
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
                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                        {STATUS_OPTIONS.map((st) => {
                          const isCurrent = m.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={updatingId === m.id || isCurrent}
                              onClick={() => handleStatusChange(m, st)}
                              className={`px-2.5 py-1 !rounded-full text-[10px] font-extrabold cursor-pointer disabled:opacity-75 ${
                                isCurrent ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                              }`}
                            >
                              {st}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="rounded-xl border border-slate-400/15 bg-black/25 px-2.5 py-2">
                      <span className="text-[#94A3B8] font-bold block">Driver &amp; Mandor</span>
                      <span className="text-[#F8FAFC] font-semibold inline-flex items-center gap-1 mt-0.5">
                        <HardHat className="w-3 h-3 text-amber-400 shrink-0" />
                        {m.driver_nama} / {m.mandor_nama}
                      </span>
                    </div>

                    <div className="rounded-xl border border-slate-400/15 bg-black/25 px-2.5 py-2">
                      <span className="text-[#94A3B8] font-bold block">Laden</span>
                      <span className="text-[#CBD5E1] font-semibold mt-0.5 block truncate">
                        {m.laden_list.length > 0 ? m.laden_list.join(', ') : '-'}
                      </span>
                    </div>

                    <div className="rounded-xl border border-slate-400/15 bg-black/25 px-2.5 py-2">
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
