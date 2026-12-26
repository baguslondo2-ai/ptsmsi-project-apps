import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  PackagePlus,
  Plus,
  ShoppingBag,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  isFullAccessRole,
  type AppDataset,
  type PengajuanAlat,
  type PengajuanAlatStatus,
  type UserProfile,
} from '../../types';
import { formatRupiah, formatTanggal } from '../../utils/format';
import { AlatDibawaPanel } from '../AlatDibawaPanel';
import { FeatureHeader } from '../FeatureHeader';

interface GudangPengajuanModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const STATUS_STYLE: Record<PengajuanAlatStatus, string> = {
  'Menunggu Persetujuan': 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  'Disetujui Keuangan': 'bg-sky-500/15 text-sky-400 border-sky-500/35',
  'Disetujui Direktur': 'bg-indigo-500/15 text-indigo-400 border-indigo-500/35',
  Dibeli: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  Ditolak: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
};

const PRIORITAS_STYLE: Record<PengajuanAlat['prioritas'], string> = {
  Normal: 'text-slate-300',
  Mendesak: 'text-amber-400',
  Kritis: 'text-rose-400',
};

export const GudangPengajuanModule: React.FC<GudangPengajuanModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const list = useMemo(() => data.pengajuan_alat || [], [data.pengajuan_alat]);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [namaAlat, setNamaAlat] = useState('');
  const [kategori, setKategori] = useState('Alat Kerja Jaringan');
  const [qty, setQty] = useState('1');
  const [satuan, setSatuan] = useState('Unit');
  const [hargaSatuan, setHargaSatuan] = useState('');
  const [proyekTerkait, setProyekTerkait] = useState(data.proyek?.[0]?.nama_proyek || '');
  const [prioritas, setPrioritas] = useState<PengajuanAlat['prioritas']>('Mendesak');
  const [keterangan, setKeterangan] = useState('');

  const canRequest =
    isFullAccessRole(user.role) || user.role === 'kepala_gudang';
  const canApprove =
    isFullAccessRole(user.role) || user.role === 'direktur_keuangan';

  const stats = useMemo(() => {
    const menunggu = list.filter((i) => i.status === 'Menunggu Persetujuan').length;
    const totalNominal = list
      .filter((i) => i.status !== 'Ditolak')
      .reduce((acc, i) => acc + (Number(i.total_estimasi) || 0), 0);
    const dibeli = list.filter((i) => i.status === 'Dibeli').length;
    return { menunggu, totalNominal, dibeli };
  }, [list]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numQty = Number(qty);
    const numHarga = Number(hargaSatuan);
    if (!namaAlat.trim() || numQty <= 0 || numHarga <= 0) {
      onNotify('Nama alat, jumlah, dan estimasi harga satuan wajib valid.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/pengajuan-alat', {
        method: 'POST',
        token,
        body: {
          nama_alat: namaAlat.trim(),
          kategori,
          qty: numQty,
          satuan: satuan.trim() || 'Unit',
          estimasi_harga_satuan: numHarga,
          proyek_terkait: proyekTerkait.trim() || 'Operasional Gudang',
          prioritas,
          keterangan: keterangan.trim(),
        },
      });
      setNamaAlat('');
      setQty('1');
      setHargaSatuan('');
      setKeterangan('');
      setShowForm(false);
      await onRefresh();
      onNotify('Pengajuan alat baru terkirim ke Direktur Keuangan & Direktur Utama.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (id: string, status: PengajuanAlatStatus) => {
    setSaving(true);
    try {
      await apiFetch(`/api/pengajuan-alat/${id}`, {
        method: 'PATCH',
        token,
        body: { status },
      });
      await onRefresh();
      onNotify(`Status pengajuan berhasil diubah menjadi "${status}".`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <FeatureHeader
        title="Pengajuan & Pembelian Alat"
        subtitle="Permintaan alat baru oleh Kepala Gudang · Alur persetujuan ke Direktur Keuangan & Direktur Utama"
        icon={PackagePlus}
        user={user}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="silver-frame-3d">
          <div className="neu-surface p-5 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              Menunggu Persetujuan
            </p>
            <p className="text-2xl font-extrabold text-amber-400">{stats.menunggu}</p>
            <p className="text-[11px] text-[#94A3B8]">Perlu tinjauan DirKeu / DirUt</p>
          </div>
        </div>
        <div className="silver-frame-3d">
          <div className="neu-surface p-5 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              Total Estimasi Aktif
            </p>
            <p className="text-2xl font-extrabold text-[#F8FAFC]">
              {formatRupiah(stats.totalNominal)}
            </p>
            <p className="text-[11px] text-[#94A3B8]">Tidak termasuk pengajuan ditolak</p>
          </div>
        </div>
        <div className="silver-frame-3d">
          <div className="neu-surface p-5 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              Sudah Dibeli
            </p>
            <p className="text-2xl font-extrabold text-emerald-400">{stats.dibeli}</p>
            <p className="text-[11px] text-[#94A3B8]">Pengadaan selesai diproses</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-extrabold text-[#F8FAFC]">
          Daftar Permintaan Alat ({list.length})
        </h2>
        {canRequest && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="btn-silver-neu-3d min-h-[42px] px-4 py-2 !rounded-xl flex items-center gap-2 text-xs font-extrabold cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? 'Tutup Form' : 'Ajukan Alat Baru'}</span>
          </button>
        )}
      </div>

      {showForm && canRequest && (
        <div className="silver-frame-3d">
          <form onSubmit={handleSubmit} className="neu-surface p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#F8FAFC]">
              Formulir Permintaan Pembelian Alat
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Nama Alat / Barang *</label>
                <input
                  value={namaAlat}
                  onChange={(e) => setNamaAlat(e.target.value)}
                  placeholder="Contoh: Hydraulic Crimping Tool 400mm²"
                  required
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Kategori</label>
                <select
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none bg-transparent"
                >
                  <option className="bg-slate-900">Alat Kerja Jaringan</option>
                  <option className="bg-slate-900">K3 & Safety</option>
                  <option className="bg-slate-900">Alat Ukur & Listrik</option>
                  <option className="bg-slate-900">Fasilitas Gudang</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Jumlah *</label>
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Satuan</label>
                <input
                  value={satuan}
                  onChange={(e) => setSatuan(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Estimasi Harga Satuan (Rp) *</label>
                <input
                  type="number"
                  min={1}
                  value={hargaSatuan}
                  onChange={(e) => setHargaSatuan(e.target.value)}
                  placeholder="4500000"
                  required
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Proyek Terkait</label>
                <input
                  value={proyekTerkait}
                  onChange={(e) => setProyekTerkait(e.target.value)}
                  placeholder="Nama proyek atau gudang"
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Prioritas</label>
                <select
                  value={prioritas}
                  onChange={(e) => setPrioritas(e.target.value as PengajuanAlat['prioritas'])}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none bg-transparent"
                >
                  <option value="Normal" className="bg-slate-900">Normal</option>
                  <option value="Mendesak" className="bg-slate-900">Mendesak</option>
                  <option value="Kritis" className="bg-slate-900">Kritis</option>
                </select>
              </div>
              <div className="md:col-span-3 space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Keterangan / Alasan Kebutuhan</label>
                <textarea
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none resize-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-[#94A3B8]">
                Total Estimasi:{' '}
                <strong className="text-sky-400">
                  {formatRupiah((Number(qty) || 0) * (Number(hargaSatuan) || 0))}
                </strong>
              </p>
              <button
                type="submit"
                disabled={saving}
                className="btn-silver-neu-3d px-5 py-2 !rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Mengirim...' : 'Kirim Pengajuan'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="space-y-3">
        {list.length === 0 ? (
          <div className="silver-frame-3d">
            <div className="neu-surface p-8 text-center text-sm text-[#94A3B8]">
              Belum ada pengajuan alat baru.
            </div>
          </div>
        ) : (
          list.map((item) => (
            <div key={item.id} className="silver-frame-3d">
              <div className="neu-surface p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-extrabold text-sky-400">
                      {item.kode_pengajuan}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                        STATUS_STYLE[item.status]
                      }`}
                    >
                      {item.status}
                    </span>
                    <span className={`text-[10px] font-bold ${PRIORITAS_STYLE[item.prioritas]}`}>
                      Prioritas: {item.prioritas}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                    {item.nama_alat} ({item.qty} {item.satuan})
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    {item.kategori} · Proyek: {item.proyek_terkait} · Diajukan {item.diajukan_oleh} ({formatTanggal(item.tanggal)})
                  </p>
                  {item.keterangan && (
                    <p className="text-xs text-slate-300">{item.keterangan}</p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end gap-2.5 shrink-0">
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] text-[#94A3B8] font-semibold">Total Estimasi</p>
                    <p className="text-base font-extrabold text-[#F8FAFC]">
                      {formatRupiah(item.total_estimasi)}
                    </p>
                  </div>

                  {canApprove && item.status !== 'Dibeli' && item.status !== 'Ditolak' && (
                    <div className="flex flex-wrap gap-2">
                      {item.status === 'Menunggu Persetujuan' && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            handleStatusUpdate(
                              item.id,
                              user.role === 'direktur_keuangan'
                                ? 'Disetujui Keuangan'
                                : 'Disetujui Direktur'
                            )
                          }
                          className="btn-neu px-3 py-1.5 !rounded-xl text-[11px] font-bold text-emerald-400 flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Setujui</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleStatusUpdate(item.id, 'Dibeli')}
                        className="btn-silver-neu-3d px-3 py-1.5 !rounded-xl text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Tandai Dibeli</span>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleStatusUpdate(item.id, 'Ditolak')}
                        className="btn-neu px-3 py-1.5 !rounded-xl text-[11px] font-bold text-rose-400 flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <AlatDibawaPanel
        data={data}
        token={token}
        mode={isFullAccessRole(user.role) || user.role === 'kepala_gudang' ? 'kepala_gudang' : 'readonly'}
        title="Konfirmasi Keluar-Masuk Alat Lapangan (Input Laden)"
        subtitle="Kepala Gudang dapat mengonfirmasi alat keluar proyek dan mencatat pengembalian."
        onRefresh={onRefresh}
        onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
      />
    </div>
  );
};
