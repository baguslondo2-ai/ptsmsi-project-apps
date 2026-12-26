import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Wrench,
  X,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  isFullAccessRole,
  type AppDataset,
  type InventarisFasilitas,
  type KondisiFasilitas,
  type UserProfile,
} from '../../types';
import { formatTanggal } from '../../utils/format';
import { AlatDibawaPanel } from '../AlatDibawaPanel';
import { FeatureHeader } from '../FeatureHeader';

interface InventarisFasilitasModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const KONDISI_STYLE: Record<KondisiFasilitas, string> = {
  Baik: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  'Perlu Perawatan': 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  Rusak: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
};

export const InventarisFasilitasModule: React.FC<InventarisFasilitasModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const list = useMemo(() => data.inventaris_fasilitas || [], [data.inventaris_fasilitas]);
  const [filterKondisi, setFilterKondisi] = useState<'Semua' | KondisiFasilitas>('Semua');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [namaItem, setNamaItem] = useState('');
  const [kategori, setKategori] = useState<InventarisFasilitas['kategori']>('Alat Kerja');
  const [lokasi, setLokasi] = useState('Gudang Utama PT SMSI');
  const [jumlah, setJumlah] = useState('1');
  const [kondisi, setKondisi] = useState<KondisiFasilitas>('Baik');
  const [jadwalCek, setJadwalCek] = useState(() => new Date().toISOString().slice(0, 10));
  const [catatan, setCatatan] = useState('');

  const canManage =
    isFullAccessRole(user.role) ||
    user.role === 'kepala_gudang' ||
    user.role === 'staf_gudang';

  const filtered = useMemo(
    () =>
      filterKondisi === 'Semua'
        ? list
        : list.filter((i) => i.kondisi === filterKondisi),
    [list, filterKondisi]
  );

  const counts = useMemo(
    () => ({
      baik: list.filter((i) => i.kondisi === 'Baik').length,
      perawatan: list.filter((i) => i.kondisi === 'Perlu Perawatan').length,
      rusak: list.filter((i) => i.kondisi === 'Rusak').length,
    }),
    [list]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaItem.trim()) {
      onNotify('Nama alat / fasilitas wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/inventaris-fasilitas', {
        method: 'POST',
        token,
        body: {
          nama_item: namaItem.trim(),
          kategori,
          lokasi: lokasi.trim() || 'Gudang Utama',
          jumlah: Math.max(1, Number(jumlah) || 1),
          kondisi,
          jadwal_cek_berikutnya: jadwalCek,
          catatan: catatan.trim(),
        },
      });
      setNamaItem('');
      setJumlah('1');
      setCatatan('');
      setShowForm(false);
      await onRefresh();
      onNotify('Data inventaris & fasilitas berhasil ditambahkan.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickKondisi = async (id: string, nextKondisi: KondisiFasilitas) => {
    setSaving(true);
    try {
      await apiFetch(`/api/inventaris-fasilitas/${id}`, {
        method: 'PATCH',
        token,
        body: {
          kondisi: nextKondisi,
          terakhir_dicek: new Date().toISOString().slice(0, 10),
        },
      });
      await onRefresh();
      onNotify(`Kondisi diperbarui menjadi "${nextKondisi}".`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <FeatureHeader
        title="Inventaris & Pemeliharaan Fasilitas"
        subtitle="Pendataan kondisi alat kerja, fasilitas kantor, K3 & genset oleh Staf Gudang"
        icon={ClipboardCheck}
        user={user}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="silver-frame-3d">
          <div className="neu-surface p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#94A3B8]">Kondisi Baik</p>
              <p className="text-2xl font-extrabold text-emerald-400">{counts.baik}</p>
            </div>
            <CheckCircle2 className="w-7 h-7 text-emerald-400/80" />
          </div>
        </div>
        <div className="silver-frame-3d">
          <div className="neu-surface p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#94A3B8]">Perlu Perawatan</p>
              <p className="text-2xl font-extrabold text-amber-400">{counts.perawatan}</p>
            </div>
            <Wrench className="w-7 h-7 text-amber-400/80" />
          </div>
        </div>
        <div className="silver-frame-3d">
          <div className="neu-surface p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#94A3B8]">Rusak</p>
              <p className="text-2xl font-extrabold text-rose-400">{counts.rusak}</p>
            </div>
            <AlertTriangle className="w-7 h-7 text-rose-400/80" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['Semua', 'Baik', 'Perlu Perawatan', 'Rusak'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilterKondisi(status)}
              className={`min-h-[38px] px-3.5 py-1.5 !rounded-xl text-xs font-bold cursor-pointer ${
                filterKondisi === status ? 'btn-silver-neu-3d' : 'btn-neu'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="btn-silver-neu-3d min-h-[40px] px-4 py-2 !rounded-xl flex items-center gap-2 text-xs font-extrabold cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? 'Tutup Form' : 'Tambah Inventaris'}</span>
          </button>
        )}
      </div>

      {showForm && canManage && (
        <div className="silver-frame-3d">
          <form onSubmit={handleAdd} className="neu-surface p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#F8FAFC]">
              Catat Fasilitas / Alat Perusahaan
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Nama Item *</label>
                <input
                  value={namaItem}
                  onChange={(e) => setNamaItem(e.target.value)}
                  placeholder="Contoh: Genset Portable 5 kVA"
                  required
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Kategori</label>
                <select
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value as InventarisFasilitas['kategori'])}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none bg-transparent"
                >
                  <option className="bg-slate-900">Alat Kerja</option>
                  <option className="bg-slate-900">Fasilitas Kantor</option>
                  <option className="bg-slate-900">Gudang</option>
                  <option className="bg-slate-900">K3 & Safety</option>
                  <option className="bg-slate-900">Listrik & Genset</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Lokasi</label>
                <input
                  value={lokasi}
                  onChange={(e) => setLokasi(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Jumlah</label>
                <input
                  type="number"
                  min={1}
                  value={jumlah}
                  onChange={(e) => setJumlah(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Kondisi</label>
                <select
                  value={kondisi}
                  onChange={(e) => setKondisi(e.target.value as KondisiFasilitas)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none bg-transparent"
                >
                  <option value="Baik" className="bg-slate-900">Baik</option>
                  <option value="Perlu Perawatan" className="bg-slate-900">Perlu Perawatan</option>
                  <option value="Rusak" className="bg-slate-900">Rusak</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Jadwal Cek Berikutnya</label>
                <input
                  type="date"
                  value={jadwalCek}
                  onChange={(e) => setJadwalCek(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Catatan</label>
                <input
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Hasil pengecekan terakhir..."
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="btn-silver-neu-3d px-5 py-2 !rounded-xl text-xs font-extrabold cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Data'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => (
          <div key={item.id} className="silver-frame-3d">
            <div className="neu-surface p-4 space-y-3 h-full flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-sky-400">
                    {item.kode_inventaris}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-lg border ${
                      KONDISI_STYLE[item.kondisi]
                    }`}
                  >
                    {item.kondisi}
                  </span>
                </div>
                <h3 className="text-sm font-extrabold text-[#F8FAFC]">{item.nama_item}</h3>
                <p className="text-xs text-[#94A3B8]">
                  {item.kategori} · {item.jumlah} Unit · Lokasi: {item.lokasi}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Terakhir dicek: {formatTanggal(item.terakhir_dicek)} · Cek berikutnya:{' '}
                  {formatTanggal(item.jadwal_cek_berikutnya)}
                </p>
                {item.catatan && <p className="text-xs text-slate-300">{item.catatan}</p>}
              </div>

              {canManage && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-700/40">
                  {(['Baik', 'Perlu Perawatan', 'Rusak'] as KondisiFasilitas[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      disabled={saving || item.kondisi === k}
                      onClick={() => handleQuickKondisi(item.id, k)}
                      className={`px-2.5 py-1 !rounded-lg text-[10px] font-bold cursor-pointer disabled:opacity-45 ${
                        item.kondisi === k ? 'btn-silver-neu-3d' : 'btn-neu'
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <AlatDibawaPanel
        data={data}
        token={token}
        mode={canManage ? 'staf_gudang' : 'readonly'}
        title="Pemantauan Kondisi Alat Lapangan (Input Laden)"
        subtitle="Staf Gudang dapat memperbarui kondisi terkini setiap alat saat keluar maupun kembali dari lapangan."
        onRefresh={onRefresh}
        onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
      />
    </div>
  );
};
