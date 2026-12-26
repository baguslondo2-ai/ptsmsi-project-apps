import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Plus,
  Send,
  Trash2,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  ROLE_LABELS,
  type AlatDibawaKondisi,
  type AppDataset,
  type UserProfile,
} from '../../types';
import { formatTanggal } from '../../utils/format';
import { AlatDibawaPanel } from '../AlatDibawaPanel';
import { FeatureHeader } from '../FeatureHeader';
import { ReceiptUpload } from '../ReceiptUpload';

interface LaporanLadenModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const LaporanLadenModule: React.FC<LaporanLadenModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const proyekList = useMemo(() => data.proyek || [], [data.proyek]);
  const reports = useMemo(() => data.laporan_laden || [], [data.laporan_laden]);

  const [selectedProyekId, setSelectedProyekId] = useState(proyekList[0]?.id || '');
  const selectedProyek = useMemo(
    () => proyekList.find((p) => p.id === selectedProyekId) || proyekList[0],
    [proyekList, selectedProyekId]
  );
  const subs = selectedProyek?.sub_pekerjaan || [];
  const [selectedSubId, setSelectedSubId] = useState(subs[0]?.id || '');
  const activeSub = subs.find((s) => s.id === selectedSubId) || subs[0];

  const [activeTab, setActiveTab] = useState<'progres' | 'alat'>('progres');
  const [progres, setProgres] = useState<number>(activeSub?.progres_persen ?? 50);
  const [catatan, setCatatan] = useState('');
  const [fotoUrl, setFotoUrl] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  // State Input Alat yang Dibawa ke Lapangan
  const [alatProyekId, setAlatProyekId] = useState(proyekList[0]?.id || '');
  const [alatArmadaNama, setAlatArmadaNama] = useState(
    data.armada[0] ? `${data.armada[0].nama_unit} (${data.armada[0].plat_nomor})` : ''
  );
  const [alatMandorNama, setAlatMandorNama] = useState(
    data.rotasi_mandor?.anggota?.find((a) => a.is_mandor_aktif)?.nama || ''
  );
  const [alatCatatan, setAlatCatatan] = useState('');
  const [alatRows, setAlatRows] = useState<
    Array<{ nama_alat: string; qty: number; satuan: string; kondisi_awal: AlatDibawaKondisi }>
  >([{ nama_alat: '', qty: 1, satuan: 'Unit', kondisi_awal: 'Baik' }]);
  const [savingAlat, setSavingAlat] = useState(false);

  const handleAddAlatRow = () => {
    setAlatRows((prev) => [
      ...prev,
      { nama_alat: '', qty: 1, satuan: 'Unit', kondisi_awal: 'Baik' },
    ]);
  };

  const handleUpdateAlatRow = (
    idx: number,
    patch: Partial<{ nama_alat: string; qty: number; satuan: string; kondisi_awal: AlatDibawaKondisi }>
  ) => {
    setAlatRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleRemoveAlatRow = (idx: number) => {
    setAlatRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSubmitAlat = async (e: React.FormEvent) => {
    e.preventDefault();
    const proyek = proyekList.find((p) => p.id === alatProyekId) || proyekList[0];
    const cleanItems = alatRows.filter((r) => r.nama_alat.trim());
    if (!proyek || cleanItems.length === 0) {
      onNotify('Pilih proyek tujuan dan isi minimal 1 nama alat yang dibawa.', 'error');
      return;
    }
    setSavingAlat(true);
    try {
      await apiFetch('/api/alat-dibawa', {
        method: 'POST',
        token,
        body: {
          proyek_id: proyek.id,
          nama_proyek: proyek.nama_proyek,
          armada_nama: alatArmadaNama.trim() || '-',
          mandor_nama: alatMandorNama.trim() || '-',
          catatan: alatCatatan.trim(),
          items: cleanItems.map((it) => ({
            nama_alat: it.nama_alat.trim(),
            qty: Math.max(1, Number(it.qty) || 1),
            satuan: it.satuan.trim() || 'Unit',
            kondisi_awal: it.kondisi_awal,
          })),
        },
      });
      setAlatCatatan('');
      setAlatRows([{ nama_alat: '', qty: 1, satuan: 'Unit', kondisi_awal: 'Baik' }]);
      await onRefresh();
      onNotify(
        'Daftar alat dibawa terkirim real-time ke Kepala Gudang, Staf Gudang & Mandor!'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSavingAlat(false);
    }
  };

  const handleProyekChange = (pid: string) => {
    setSelectedProyekId(pid);
    const p = proyekList.find((x) => x.id === pid);
    const firstSub = p?.sub_pekerjaan?.[0];
    setSelectedSubId(firstSub?.id || '');
    if (firstSub) setProgres(firstSub.progres_persen);
  };

  const handleSubChange = (sid: string) => {
    setSelectedSubId(sid);
    const s = subs.find((x) => x.id === sid);
    if (s) setProgres(s.progres_persen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProyek || !activeSub) {
      onNotify('Pilih proyek dan sub-pekerjaan terlebih dahulu.', 'error');
      return;
    }
    if (!catatan.trim()) {
      onNotify('Catatan progres lapangan wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/laporan-laden', {
        method: 'POST',
        token,
        body: {
          proyek_id: selectedProyek.id,
          sub_pekerjaan_id: activeSub.id,
          progres_persen: Math.min(100, Math.max(0, Number(progres) || 0)),
          catatan: catatan.trim(),
          foto_url: fotoUrl,
        },
      });
      setCatatan('');
      setFotoUrl(undefined);
      await onRefresh();
      onNotify(
        'Laporan progres terkirim ke Kepala Mandor & Direktur Teknik. Progres proyek otomatis diperbarui!'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <FeatureHeader
        title="Dashboard Laden · Progres & Alat Lapangan"
        subtitle="Laporan progres real-time (ke Kepala Mandor, DirTek & DirUt) serta input alat dibawa (ke Kepala & Staf Gudang)"
        icon={ClipboardList}
        user={user}
      />

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('progres')}
          className={`${activeTab === 'progres' ? 'btn-silver-neu-3d' : 'btn-neu'} min-h-[40px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Laporan Progres Lapangan ({reports.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('alat')}
          className={`${activeTab === 'alat' ? 'btn-silver-neu-3d' : 'btn-neu'} min-h-[40px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer`}
        >
          <Wrench className="w-4 h-4" />
          <span>Alat yang Dibawa ke Lapangan ({data.alat_dibawa?.length || 0})</span>
        </button>
      </div>

      {activeTab === 'alat' ? (
        <div className="space-y-6">
          <div className="silver-frame-3d">
            <form onSubmit={handleSubmitAlat} className="neu-surface p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-sky-400" />
                    <span>Input Daftar Alat yang Dibawa ke Lapangan</span>
                  </h2>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Otomatis masuk ke Kepala Gudang (konfirmasi keluar/kembali), Staf Gudang (cek kondisi), dan Mandor.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddAlatRow}
                  className="btn-neu min-h-[38px] px-3.5 py-1.5 !rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Baris Alat</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#94A3B8]">Proyek Tujuan *</label>
                  <select
                    value={alatProyekId}
                    onChange={(e) => setAlatProyekId(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 neu-inset text-xs font-semibold text-[#F8FAFC] outline-none bg-transparent"
                  >
                    {proyekList.map((p) => (
                      <option key={p.id} value={p.id} className="bg-slate-900">
                        {p.kode_proyek} — {p.nama_proyek}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#94A3B8]">Armada Pembawa</label>
                  <input
                    value={alatArmadaNama}
                    onChange={(e) => setAlatArmadaNama(e.target.value)}
                    placeholder="Contoh: Truk Crane Hino 500"
                    className="w-full min-h-[42px] px-3 py-2 neu-inset text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none bg-transparent"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#94A3B8]">Mandor Penanggung Jawab</label>
                  <input
                    value={alatMandorNama}
                    onChange={(e) => setAlatMandorNama(e.target.value)}
                    placeholder="Nama Mandor aktif"
                    className="w-full min-h-[42px] px-3 py-2 neu-inset text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none bg-transparent"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {alatRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="neu-inset rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                  >
                    <input
                      value={row.nama_alat}
                      onChange={(e) => handleUpdateAlatRow(idx, { nama_alat: e.target.value })}
                      placeholder="Nama alat (mis. Hydraulic Crimper 240mm²)"
                      required
                      className="sm:col-span-5 h-10 px-3 neu-inset text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none bg-transparent"
                    />
                    <input
                      type="number"
                      min={1}
                      value={row.qty}
                      onChange={(e) =>
                        handleUpdateAlatRow(idx, { qty: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="sm:col-span-2 h-10 px-3 neu-inset text-xs font-semibold text-[#F8FAFC] outline-none bg-transparent"
                    />
                    <input
                      value={row.satuan}
                      onChange={(e) => handleUpdateAlatRow(idx, { satuan: e.target.value })}
                      placeholder="Unit / Set"
                      className="sm:col-span-2 h-10 px-3 neu-inset text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none bg-transparent"
                    />
                    <select
                      value={row.kondisi_awal}
                      onChange={(e) =>
                        handleUpdateAlatRow(idx, {
                          kondisi_awal: e.target.value as AlatDibawaKondisi,
                        })
                      }
                      className="sm:col-span-2 h-10 px-2.5 neu-inset text-xs font-semibold text-[#F8FAFC] outline-none bg-transparent"
                    >
                      <option value="Baik" className="bg-slate-900">Baik</option>
                      <option value="Perlu Dicek" className="bg-slate-900">Perlu Dicek</option>
                      <option value="Rusak" className="bg-slate-900">Rusak</option>
                    </select>
                    <button
                      type="button"
                      disabled={alatRows.length <= 1}
                      onClick={() => handleRemoveAlatRow(idx)}
                      aria-label="Hapus baris alat"
                      className="sm:col-span-1 h-10 btn-neu !rounded-xl flex items-center justify-center text-rose-400 cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Catatan Pengambilan</label>
                <input
                  value={alatCatatan}
                  onChange={(e) => setAlatCatatan(e.target.value)}
                  placeholder="Contoh: Dibawa Tim A untuk stringing segmen 3"
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none bg-transparent"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingAlat}
                  className="btn-silver-neu-3d min-h-[42px] px-5 py-2 !rounded-xl flex items-center gap-2 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>{savingAlat ? 'Mengirim...' : 'Kirim Daftar Alat Dibawa'}</span>
                </button>
              </div>
            </form>
          </div>

          <AlatDibawaPanel
            data={data}
            token={token}
            mode="readonly"
            onRefresh={onRefresh}
            onToast={(_type, text) => onNotify(text, _type === 'error' ? 'error' : 'success')}
          />
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Form Input */}
        <div className="lg:col-span-2 silver-frame-3d h-fit">
          <form onSubmit={handleSubmit} className="neu-surface p-5 space-y-4">
            <h2 className="text-sm font-extrabold text-[#F8FAFC] flex items-center gap-2">
              <Camera className="w-4 h-4 text-sky-400" />
              <span>Kirim Laporan Progres Real-Time</span>
            </h2>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#94A3B8]">Pilih Proyek *</label>
              <select
                value={selectedProyek?.id || ''}
                onChange={(e) => handleProyekChange(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none bg-transparent"
              >
                {proyekList.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900">
                    {p.kode_proyek} — {p.nama_proyek}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#94A3B8]">Sub-Pekerjaan *</label>
              <select
                value={activeSub?.id || ''}
                onChange={(e) => handleSubChange(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none bg-transparent"
              >
                {subs.length === 0 ? (
                  <option value="" className="bg-slate-900">Belum ada sub-pekerjaan</option>
                ) : (
                  subs.map((s) => (
                    <option key={s.id} value={s.id} className="bg-slate-900">
                      {s.nama_sub} (Saat ini {s.progres_persen}%)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[#94A3B8]">Capaian Progres Terbaru</span>
                <span className="text-emerald-400 text-base">{progres}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={progres}
                onChange={(e) => setProgres(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
              <div className="flex justify-between text-[10px] text-[#94A3B8]">
                <span>0%</span>
                <span>25%</span>
                <span>50%</span>
                <span>75%</span>
                <span>100%</span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#94A3B8]">Catatan Pekerjaan *</label>
              <textarea
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                rows={3}
                required
                placeholder="Contoh: Pemasangan 6 tiang beton & travo distribusi selesai di segmen B."
                className="w-full px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none resize-none"
              />
            </div>

            <ReceiptUpload
              token={token}
              value={fotoUrl}
              onChange={setFotoUrl}
              label="Foto Bukti Lapangan (Opsional)"
            />

            <button
              type="submit"
              disabled={saving || !selectedProyek || !activeSub}
              className="w-full btn-silver-neu-3d min-h-[44px] px-4 py-2.5 !rounded-xl flex items-center justify-center gap-2 text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{saving ? 'Mengirim Laporan...' : 'Kirim Laporan Progres'}</span>
            </button>
          </form>
        </div>

        {/* Live Feed */}
        <div className="lg:col-span-3 space-y-3">
          <h2 className="text-sm font-extrabold text-[#F8FAFC]">
            Feed Laporan Progres Terbaru ({reports.length})
          </h2>

          {reports.length === 0 ? (
            <div className="silver-frame-3d">
              <div className="neu-surface p-8 text-center text-sm text-[#94A3B8]">
                Belum ada laporan progres lapangan yang masuk.
              </div>
            </div>
          ) : (
            reports.map((rep) => (
              <div key={rep.id} className="silver-frame-3d">
                <div className="neu-surface p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-sky-400 truncate">
                        {rep.nama_proyek}
                      </p>
                      <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                        {rep.nama_sub}
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 text-xs font-extrabold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {rep.progres_persen}%
                    </span>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed">{rep.catatan}</p>

                  {rep.foto_url && (
                    <img
                      src={rep.foto_url}
                      alt="Dokumentasi Progres"
                      className="w-full max-h-56 object-cover rounded-xl border border-slate-600/40"
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8] pt-1 border-t border-slate-700/40">
                    <span>
                      Pelapor: <strong className="text-[#F8FAFC]">{rep.pelapor_nama}</strong> (
                      {ROLE_LABELS[rep.pelapor_role] || rep.pelapor_role})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatTanggal(rep.tanggal)} · {rep.waktu} WIB
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      )}
    </div>
  );
};
