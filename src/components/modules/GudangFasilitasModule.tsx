import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  isExecutiveReportOnly,
  isFullAccessRole,
  type AlatDibawaStatus,
  type AppDataset,
  type InventarisFasilitas,
  type KondisiFasilitas,
  type MaterialTransaksiTipe,
  type UserProfile,
} from '../../types';
import { saveLocalPhotoOverride } from '../../utils/assetMedia';
import { formatRupiah, formatTanggal } from '../../utils/format';
import { AlatDibawaPanel } from '../AlatDibawaPanel';
import { FeatureHeader } from '../FeatureHeader';
import { ReceiptUpload } from '../ReceiptUpload';

interface GudangFasilitasModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

type GudangSubTab = 'STOK' | 'FASILITAS' | 'LAPANGAN';

const KONDISI_STYLE: Record<KondisiFasilitas, string> = {
  Baik: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  'Perlu Perawatan': 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  Rusak: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
};

const KATEGORI_FASILITAS: InventarisFasilitas['kategori'][] = [
  'Alat Kerja',
  'Fasilitas Kantor',
  'Gudang',
  'K3 & Safety',
  'Listrik & Genset',
];

const SATUAN_PRESETS = ['Meter', 'Batang', 'Unit', 'Set', 'Pcs', 'Roll', 'Box'];
const LOKASI_PRESETS = ['Gudang Utama Cikokol', 'Gudang Lapangan', 'Gudang Operasional PT SMSI'];
const QTY_PRESETS = [1, 5, 10, 25, 50, 100];

export const GudangFasilitasModule: React.FC<GudangFasilitasModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
  onNotify,
}) => {
  const isSupervisorOnly = user.role === 'kepala_mandor' || user.role === 'mandor';
  const isReadOnly = isExecutiveReportOnly(user.role);
  const canManageMaster = !isSupervisorOnly && !isReadOnly;
  const canTransaksiMaterial = !isReadOnly;

  const notify = (msg: string, type: 'success' | 'error' = 'success') => {
    if (onNotify) onNotify(msg, type);
  };

  // Sub-Tab Utama: Stok Material | Inventaris & Fasilitas | Alat di Lapangan
  const [subTab, setSubTab] = useState<GudangSubTab>('STOK');

  // Filter berbasis tombol pill (tanpa pengetikan)
  const [stokFilter, setStokFilter] = useState<'Semua' | 'Stok Aman' | 'Stok Menipis'>('Semua');
  const [lokasiFilter, setLokasiFilter] = useState<string>('Semua Lokasi');
  const [riwayatFilter, setRiwayatFilter] = useState<'SEMUA' | MaterialTransaksiTipe>('SEMUA');
  const [fasilitasKondisiFilter, setFasilitasKondisiFilter] = useState<'Semua' | KondisiFasilitas>('Semua');
  const [fasilitasKategoriFilter, setFasilitasKategoriFilter] = useState<
    'Semua Kategori' | InventarisFasilitas['kategori']
  >('Semua Kategori');
  const [lapanganStatusFilter, setLapanganStatusFilter] = useState<'Semua' | AlatDibawaStatus>('Semua');

  // Panel Transaksi Material 100% Berbasis Klik Tombol
  const [trxMode, setTrxMode] = useState<MaterialTransaksiTipe | null>(null);
  const [trxMaterialId, setTrxMaterialId] = useState<string>(data.material[0]?.id || '');
  const [trxQty, setTrxQty] = useState<number>(1);
  const [trxProyek, setTrxProyek] = useState<string>('Operasional Gudang');
  const [trxRekeningId, setTrxRekeningId] = useState<string>(data.rekening[0]?.id || '');
  const [trxHargaCustom, setTrxHargaCustom] = useState<string>('');
  const trxPanelRef = useRef<HTMLDivElement>(null);

  // Panel Tambah Master Material (opsional saat DB kosong / item baru)
  const [showAddMaterial, setShowAddMaterial] = useState(false);
  const [kodeMaterial, setKodeMaterial] = useState('');
  const [namaMaterial, setNamaMaterial] = useState('');
  const [satuan, setSatuan] = useState('Meter');
  const [stokAwal, setStokAwal] = useState(0);
  const [stokMin, setStokMin] = useState(10);
  const [hargaSatuanMaster, setHargaSatuanMaster] = useState('');
  const [lokasiGudang, setLokasiGudang] = useState('Gudang Utama Cikokol');
  const [fotoMatUpload, setFotoMatUpload] = useState<string | undefined>(undefined);

  // Panel Tambah Inventaris & Fasilitas (opsional saat DB kosong / item baru)
  const [showAddFasilitas, setShowAddFasilitas] = useState(false);
  const [fasNama, setFasNama] = useState('');
  const [fasKategori, setFasKategori] = useState<InventarisFasilitas['kategori']>('Alat Kerja');
  const [fasLokasi, setFasLokasi] = useState('Gudang Utama Cikokol');
  const [fasJumlah, setFasJumlah] = useState(1);
  const [fasKondisi, setFasKondisi] = useState<KondisiFasilitas>('Baik');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const materials = useMemo(() => data.material || [], [data.material]);
  const fasilitasList = useMemo(() => data.inventaris_fasilitas || [], [data.inventaris_fasilitas]);
  const alatLogs = useMemo(() => data.alat_dibawa || [], [data.alat_dibawa]);

  // 4 Ringkasan KPI Terpadu
  const lowStockCount = useMemo(
    () => materials.filter((m) => m.stok_saat_ini <= m.stok_minimum).length,
    [materials]
  );

  const fasilitasCounts = useMemo(
    () => ({
      baik: fasilitasList.filter((i) => i.kondisi === 'Baik').length,
      perawatan: fasilitasList.filter((i) => i.kondisi === 'Perlu Perawatan').length,
      rusak: fasilitasList.filter((i) => i.kondisi === 'Rusak').length,
    }),
    [fasilitasList]
  );

  const alatLapanganAktifCount = useMemo(
    () => alatLogs.filter((l) => l.status !== 'Dikembalikan').length,
    [alatLogs]
  );

  const lokasiOptions = useMemo(() => {
    const uniq = Array.from(new Set(materials.map((m) => m.lokasi_gudang).filter(Boolean)));
    return ['Semua Lokasi', ...uniq];
  }, [materials]);

  const proyekPillOptions = useMemo(() => {
    const names = (data.proyek || []).map((p) => p.nama_proyek).filter(Boolean);
    return Array.from(new Set(['Operasional Gudang', ...names]));
  }, [data.proyek]);

  const filteredMaterials = useMemo(() => {
    return materials.filter((m) => {
      const isLow = m.stok_saat_ini <= m.stok_minimum;
      if (stokFilter === 'Stok Aman' && isLow) return false;
      if (stokFilter === 'Stok Menipis' && !isLow) return false;
      if (lokasiFilter !== 'Semua Lokasi' && m.lokasi_gudang !== lokasiFilter) return false;
      return true;
    });
  }, [materials, stokFilter, lokasiFilter]);

  const filteredTransaksi = useMemo(() => {
    const list = data.material_transaksi || [];
    if (riwayatFilter === 'SEMUA') return list;
    return list.filter((t) => t.tipe === riwayatFilter);
  }, [data.material_transaksi, riwayatFilter]);

  const filteredFasilitas = useMemo(() => {
    return fasilitasList.filter((item) => {
      if (fasilitasKondisiFilter !== 'Semua' && item.kondisi !== fasilitasKondisiFilter) {
        return false;
      }
      if (
        fasilitasKategoriFilter !== 'Semua Kategori' &&
        item.kategori !== fasilitasKategoriFilter
      ) {
        return false;
      }
      return true;
    });
  }, [fasilitasList, fasilitasKondisiFilter, fasilitasKategoriFilter]);

  const selectedMat = useMemo(
    () => materials.find((m) => m.id === trxMaterialId) || materials[0],
    [materials, trxMaterialId]
  );

  const openQuickTransaksi = (materialId: string, tipe: MaterialTransaksiTipe) => {
    if (isSupervisorOnly && tipe !== 'PEMAKAIAN') return;
    const found = materials.find((m) => m.id === materialId);
    setTrxMaterialId(materialId);
    setTrxMode(tipe);
    setTrxQty(1);
    setTrxHargaCustom(found ? String(found.harga_satuan_terakhir || 0) : '0');
    if (!trxRekeningId && data.rekening[0]?.id) {
      setTrxRekeningId(data.rekening[0].id);
    }
    window.setTimeout(() => {
      trxPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const handleSubmitTransaksi = async () => {
    if (!trxMode || !selectedMat) {
      notify('Pilih material dan jenis transaksi terlebih dahulu.', 'error');
      return;
    }
    const cleanQty = Math.max(1, Number(trxQty) || 1);
    const unitPrice =
      trxHargaCustom !== ''
        ? Math.max(0, Number(trxHargaCustom) || 0)
        : Number(selectedMat.harga_satuan_terakhir || 0);

    setSubmitting(true);
    try {
      await apiFetch('/api/material/transaksi', {
        method: 'POST',
        token,
        body: {
          tanggal: new Date().toISOString().slice(0, 10),
          material_id: selectedMat.id,
          tipe: trxMode,
          qty: cleanQty,
          harga_satuan: unitPrice,
          proyek_jaringan: trxProyek,
          pembeli_supplier:
            trxMode === 'PEMAKAIAN' ? `${user.nama_lengkap} (${user.jabatan})` : 'Gudang PT SMSI',
          rekening_id: trxMode === 'PEMAKAIAN' ? undefined : trxRekeningId || undefined,
          keterangan: `${trxMode.replace('_', ' ')} cepat ${cleanQty} ${selectedMat.satuan} · ${trxProyek}`,
        },
      });
      setTrxMode(null);
      setTrxQty(1);
      await onRefresh();
      notify(
        trxMode === 'PEMBELIAN'
          ? `Pembelian ${cleanQty} ${selectedMat.satuan} ${selectedMat.nama_material} berhasil dicatat.`
          : trxMode === 'PEMAKAIAN'
            ? `Pemakaian ${cleanQty} ${selectedMat.satuan} ${selectedMat.nama_material} berhasil dicatat.`
            : `Penjualan sisa ${cleanQty} ${selectedMat.satuan} ${selectedMat.nama_material} berhasil dicatat.`
      );
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kodeMaterial.trim() || !namaMaterial.trim()) {
      notify('Kode dan nama material wajib diisi.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/material', {
        method: 'POST',
        token,
        body: {
          kode_material: kodeMaterial.trim(),
          nama_material: namaMaterial.trim(),
          satuan,
          stok_saat_ini: Math.max(0, stokAwal),
          stok_minimum: Math.max(0, stokMin),
          harga_satuan_terakhir: Math.max(0, Number(hargaSatuanMaster) || 0),
          lokasi_gudang: lokasiGudang,
          foto_url: fotoMatUpload,
        },
      });
      if (fotoMatUpload) {
        saveLocalPhotoOverride('material', kodeMaterial, fotoMatUpload);
      }
      setKodeMaterial('');
      setNamaMaterial('');
      setStokAwal(0);
      setStokMin(10);
      setHargaSatuanMaster('');
      setFotoMatUpload(undefined);
      setShowAddMaterial(false);
      await onRefresh();
      notify('Master material baru berhasil disimpan ke database.');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddFasilitas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fasNama.trim()) {
      notify('Nama alat / fasilitas wajib diisi.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/inventaris-fasilitas', {
        method: 'POST',
        token,
        body: {
          nama_item: fasNama.trim(),
          kategori: fasKategori,
          lokasi: fasLokasi,
          jumlah: Math.max(1, fasJumlah),
          kondisi: fasKondisi,
          jadwal_cek_berikutnya: new Date().toISOString().slice(0, 10),
        },
      });
      setFasNama('');
      setFasJumlah(1);
      setShowAddFasilitas(false);
      await onRefresh();
      notify('Inventaris & fasilitas baru berhasil disimpan ke database.');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateFasilitas = async (
    item: InventarisFasilitas,
    patch: { kondisi?: KondisiFasilitas; jumlah?: number }
  ) => {
    setBusyId(item.id);
    try {
      await apiFetch(`/api/inventaris-fasilitas/${item.id}`, {
        method: 'PATCH',
        token,
        body: {
          ...patch,
          terakhir_dicek: new Date().toISOString().slice(0, 10),
        },
      });
      await onRefresh();
      if (patch.kondisi) {
        notify(`Kondisi "${item.nama_item}" diubah menjadi ${patch.kondisi}.`);
      } else {
        notify(`Jumlah "${item.nama_item}" diperbarui menjadi ${patch.jumlah} Unit.`);
      }
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const panelAlatMode: 'kepala_gudang' | 'staf_gudang' | 'readonly' =
    isReadOnly || isSupervisorOnly
      ? 'readonly'
      : isFullAccessRole(user.role) ||
          user.role === 'kepala_gudang' ||
          user.role === 'admin_kantor'
        ? 'kepala_gudang'
        : user.role === 'staf_gudang'
          ? 'staf_gudang'
          : 'readonly';

  return (
    <div className="space-y-5">
      {/* Header Modul Terpadu */}
      <FeatureHeader
        icon={Package}
        title="Gudang & Fasilitas"
        subtitle="Stok material jaringan, kondisi inventaris fasilitas & monitoring alat lapangan 100% real-time"
        user={user}
      />

      {/* Baris Atas: 4 Kartu Ringkasan Terpadu (Grid 1 Baris Rapi) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-4 sm:p-5 h-full flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#94A3B8] truncate">
                Total Material Jaringan
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono-num dark-metallic-number mt-1">
                {materials.length}
              </p>
              <p className="text-[11px] text-[#94A3B8] mt-1 truncate">
                {materials.length} Item aktif dari database
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl neu-inset flex items-center justify-center shrink-0 text-sky-400">
              <Package className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-4 sm:p-5 h-full flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#94A3B8] truncate">
                Fasilitas Kondisi Baik
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono-num dark-metallic-number mt-1">
                {fasilitasCounts.baik}
              </p>
              <p className="text-[11px] text-emerald-400/90 font-semibold mt-1 truncate">
                {fasilitasCounts.baik} Unit siap pakai
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl neu-inset flex items-center justify-center shrink-0 text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-4 sm:p-5 h-full flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#94A3B8] truncate">
                Perlu Perawatan / Servis
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono-num dark-metallic-number mt-1">
                {fasilitasCounts.perawatan + fasilitasCounts.rusak}
              </p>
              <p className="text-[11px] text-amber-400/90 font-semibold mt-1 truncate">
                {fasilitasCounts.perawatan} servis · {fasilitasCounts.rusak} rusak
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl neu-inset flex items-center justify-center shrink-0 text-amber-400">
              <Wrench className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-4 sm:p-5 h-full flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#94A3B8] truncate">
                Alat Sedang di Lapangan
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono-num dark-metallic-number mt-1">
                {alatLapanganAktifCount}
              </p>
              <p className="text-[11px] text-[#94A3B8] mt-1 truncate">
                {alatLapanganAktifCount} Catatan aktif dari input Laden
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl neu-inset flex items-center justify-center shrink-0 text-sky-300">
              <ClipboardCheck className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Baris Tengah: Bar Navigasi Sub-Tab Horizontal Berbasis Tombol Pill */}
      <div className="silver-frame-3d">
        <div className="dark-metallic-card neu-surface p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('STOK')}
              className={`min-h-[42px] px-4 py-2 !rounded-full text-xs font-extrabold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                subTab === 'STOK' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
              }`}
            >
              <Package className="w-4 h-4 shrink-0" />
              <span>Stok Material Jaringan ({materials.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('FASILITAS')}
              className={`min-h-[42px] px-4 py-2 !rounded-full text-xs font-extrabold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                subTab === 'FASILITAS' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
              }`}
            >
              <Wrench className="w-4 h-4 shrink-0" />
              <span>Inventaris &amp; Kondisi Fasilitas ({fasilitasList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('LAPANGAN')}
              className={`min-h-[42px] px-4 py-2 !rounded-full text-xs font-extrabold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                subTab === 'LAPANGAN' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
              }`}
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>Alat Dibawa ke Lapangan (Input Laden) ({alatLogs.length})</span>
            </button>
          </div>

          {canManageMaster && subTab !== 'LAPANGAN' && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {subTab === 'STOK' && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAddMaterial((v) => !v);
                    setShowAddFasilitas(false);
                  }}
                  className="btn-silver-neu-3d min-h-[40px] px-4 py-2 !rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {showAddMaterial ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>{showAddMaterial ? 'Tutup Form' : 'Material Baru'}</span>
                </button>
              )}
              {subTab === 'FASILITAS' && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAddFasilitas((v) => !v);
                    setShowAddMaterial(false);
                  }}
                  className="btn-silver-neu-3d min-h-[40px] px-4 py-2 !rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {showAddFasilitas ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>{showAddFasilitas ? 'Tutup Form' : 'Fasilitas Baru'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Peringatan Stok Menipis */}
      {subTab === 'STOK' && lowStockCount > 0 && (
        <div className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-3.5 sm:p-4 flex items-center gap-3 border border-amber-500/35">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/35 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-amber-300">
              Peringatan Gudang: {lowStockCount} item material berada di batas atau di bawah stok minimum.
            </p>
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 1: STOK MATERIAL JARINGAN ===================== */}
      {subTab === 'STOK' && (
        <div className="space-y-5">
          {/* Form Tambah Material Baru (Opsional, Pilihan Satuan & Lokasi Pill + Stepper) */}
          {showAddMaterial && canManageMaster && (
            <div className="silver-frame-3d">
              <form
                onSubmit={handleAddMaterial}
                className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                    Tambah Master Material Jaringan
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddMaterial(false)}
                    className="btn-neu w-8 h-8 flex items-center justify-center cursor-pointer"
                    aria-label="Tutup form material"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">Kode Material *</label>
                    <input
                      type="text"
                      required
                      value={kodeMaterial}
                      onChange={(e) => setKodeMaterial(e.target.value)}
                      placeholder="PLN-KBL-01"
                      className="w-full min-h-[42px] neu-inset px-3 py-2 text-sm font-mono-num text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">Nama Material *</label>
                    <input
                      type="text"
                      required
                      value={namaMaterial}
                      onChange={(e) => setNamaMaterial(e.target.value)}
                      placeholder="Kabel SR Twisted 2x10"
                      className="w-full min-h-[42px] neu-inset px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">Harga Satuan (Rp)</label>
                    <input
                      type="number"
                      min={0}
                      value={hargaSatuanMaster}
                      onChange={(e) => setHargaSatuanMaster(e.target.value)}
                      placeholder="0"
                      className="w-full min-h-[42px] neu-inset px-3 py-2 text-sm font-mono-num text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                    />
                  </div>
                </div>

                {/* Pilih Satuan via Pill */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[#94A3B8]">Satuan Material (Klik Pilih)</p>
                  <div className="flex flex-wrap gap-2">
                    {SATUAN_PRESETS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSatuan(s)}
                        className={`min-h-[34px] px-3 py-1 !rounded-full text-xs font-bold cursor-pointer ${
                          satuan === s ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Pilih Lokasi via Pill + Stepper Stok Awal & Min */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#94A3B8]">Lokasi Gudang</p>
                    <div className="flex flex-wrap gap-2">
                      {LOKASI_PRESETS.map((loc) => (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => setLokasiGudang(loc)}
                          className={`min-h-[34px] px-3 py-1 !rounded-full text-xs font-bold cursor-pointer ${
                            lokasiGudang === loc ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {loc}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#94A3B8]">Stok Awal ({satuan})</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setStokAwal((v) => Math.max(0, v - 10))}
                        className="btn-neu min-h-[36px] px-2.5 text-xs font-bold cursor-pointer"
                      >
                        -10
                      </button>
                      <button
                        type="button"
                        onClick={() => setStokAwal((v) => Math.max(0, v - 1))}
                        className="btn-neu w-9 h-9 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="min-w-[54px] text-center font-mono-num text-base font-extrabold dark-metallic-number">
                        {stokAwal}
                      </span>
                      <button
                        type="button"
                        onClick={() => setStokAwal((v) => v + 1)}
                        className="btn-neu w-9 h-9 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setStokAwal((v) => v + 10)}
                        className="btn-neu min-h-[36px] px-2.5 text-xs font-bold cursor-pointer"
                      >
                        +10
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#94A3B8]">Batas Stok Minimum</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setStokMin((v) => Math.max(0, v - 5))}
                        className="btn-neu min-h-[36px] px-2.5 text-xs font-bold cursor-pointer"
                      >
                        -5
                      </button>
                      <span className="min-w-[54px] text-center font-mono-num text-base font-extrabold dark-metallic-number">
                        {stokMin}
                      </span>
                      <button
                        type="button"
                        onClick={() => setStokMin((v) => v + 5)}
                        className="btn-neu min-h-[36px] px-2.5 text-xs font-bold cursor-pointer"
                      >
                        +5
                      </button>
                    </div>
                  </div>
                </div>

                <ReceiptUpload
                  token={token}
                  value={fotoMatUpload}
                  onChange={setFotoMatUpload}
                  label="Upload Foto Material (Opsional)"
                />

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddMaterial(false)}
                    className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-silver-neu-3d px-5 py-2 !rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Simpan Material</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Panel Transaksi Cepat Material (100% Klik Tombol Pill & Stepper Qty) */}
          {trxMode && canTransaksiMaterial && materials.length > 0 && (
            <div ref={trxPanelRef} className="silver-frame-3d">
              <div className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                      {trxMode === 'PEMBELIAN'
                        ? 'Catat Pembelian Material (Stok Bertambah)'
                        : trxMode === 'PEMAKAIAN'
                          ? 'Catat Pemakaian Material Proyek (Stok Berkurang)'
                          : 'Catat Penjualan Material Sisa (Stok Berkurang + Kas Masuk)'}
                    </h3>
                    <p className="text-[11px] text-[#94A3B8]">
                      Pengoperasian cepat berbasis tombol klik tanpa perlu mengetik panjang
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTrxMode(null)}
                    className="btn-neu w-8 h-8 flex items-center justify-center cursor-pointer"
                    aria-label="Tutup panel transaksi"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Pilihan Jenis Transaksi Pill */}
                <div className="flex flex-wrap gap-2">
                  {!isSupervisorOnly && (
                    <button
                      type="button"
                      onClick={() => setTrxMode('PEMBELIAN')}
                      className={`min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                        trxMode === 'PEMBELIAN' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Pembelian (+ Stok)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTrxMode('PEMAKAIAN')}
                    className={`min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                      trxMode === 'PEMAKAIAN' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Pemakaian (- Stok)</span>
                  </button>
                  {!isSupervisorOnly && (
                    <button
                      type="button"
                      onClick={() => setTrxMode('PENJUALAN_SISA')}
                      className={`min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                        trxMode === 'PENJUALAN_SISA'
                          ? 'btn-silver-neu-3d'
                          : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Jual Sisa (- Stok)</span>
                    </button>
                  )}
                </div>

                {/* Pilih Material via Pill */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[#94A3B8]">1. Pilih Material</p>
                  <div className="flex flex-wrap gap-2">
                    {materials.map((m) => {
                      const active = selectedMat?.id === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setTrxMaterialId(m.id);
                            setTrxHargaCustom(String(m.harga_satuan_terakhir || 0));
                          }}
                          className={`min-h-[36px] px-3 py-1.5 !rounded-xl text-xs font-bold cursor-pointer text-left ${
                            active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {m.nama_material} ({m.stok_saat_ini} {m.satuan})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Stepper Jumlah & Preset Qty */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold text-[#94A3B8]">
                      2. Jumlah ({selectedMat?.satuan || 'Unit'})
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTrxQty((v) => Math.max(1, v - 10))}
                        className="btn-neu min-h-[38px] px-3 text-xs font-extrabold cursor-pointer"
                      >
                        -10
                      </button>
                      <button
                        type="button"
                        onClick={() => setTrxQty((v) => Math.max(1, v - 1))}
                        className="btn-neu w-10 h-10 flex items-center justify-center cursor-pointer"
                        aria-label="Kurangi jumlah"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="min-w-[68px] text-center font-mono-num text-xl font-extrabold dark-metallic-number">
                        {trxQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTrxQty((v) => v + 1)}
                        className="btn-neu w-10 h-10 flex items-center justify-center cursor-pointer"
                        aria-label="Tambah jumlah"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTrxQty((v) => v + 10)}
                        className="btn-neu min-h-[38px] px-3 text-xs font-extrabold cursor-pointer"
                      >
                        +10
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QTY_PRESETS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setTrxQty(q)}
                          className={`px-2.5 py-1 !rounded-full text-[11px] font-bold cursor-pointer ${
                            trxQty === q ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {q} {selectedMat?.satuan || ''}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Tujuan / Proyek Pill */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold text-[#94A3B8]">
                      3. Tujuan Proyek / Area
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {proyekPillOptions.map((pname) => (
                        <button
                          key={pname}
                          type="button"
                          onClick={() => setTrxProyek(pname)}
                          className={`min-h-[34px] px-3 py-1 !rounded-full text-xs font-bold cursor-pointer ${
                            trxProyek === pname ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {pname}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Pilihan Rekening (Untuk Pembelian & Penjualan Sisa) */}
                {trxMode !== 'PEMAKAIAN' && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold text-[#94A3B8]">
                      4. {trxMode === 'PEMBELIAN' ? 'Rekening Sumber Pembayaran' : 'Rekening Penerima Dana'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setTrxRekeningId('')}
                        className={`min-h-[36px] px-3 py-1.5 !rounded-full text-xs font-bold cursor-pointer ${
                          trxRekeningId === '' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        Tanpa Mutasi Kas
                      </button>
                      {data.rekening.map((rek) => (
                        <button
                          key={rek.id}
                          type="button"
                          onClick={() => setTrxRekeningId(rek.id)}
                          className={`min-h-[36px] px-3 py-1.5 !rounded-full text-xs font-bold cursor-pointer ${
                            trxRekeningId === rek.id ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {rek.nama_bank} ({formatRupiah(rek.saldo_berjalan)})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-400/20">
                  <div className="text-xs text-[#94A3B8]">
                    Estimasi Nilai:{' '}
                    <span className="font-mono-num font-extrabold text-sm dark-metallic-number">
                      {formatRupiah(
                        trxQty *
                          (trxHargaCustom !== ''
                            ? Number(trxHargaCustom) || 0
                            : selectedMat?.harga_satuan_terakhir || 0)
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTrxMode(null)}
                      className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSubmitTransaksi}
                      className="btn-silver-neu-3d min-h-[42px] px-5 py-2 !rounded-full text-xs font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {trxMode === 'PEMBELIAN'
                          ? 'Simpan Pembelian (+ Stok)'
                          : trxMode === 'PEMAKAIAN'
                            ? 'Catat Pemakaian (- Stok)'
                            : 'Simpan Penjualan Sisa'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Filter Stok Material (100% Pill Klik Tanpa Ketik) */}
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-3.5 sm:p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(['Semua', 'Stok Aman', 'Stok Menipis'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStokFilter(status)}
                    className={`min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer ${
                      stokFilter === status ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {status}
                  </button>
                ))}
                {lokasiOptions.length > 2 &&
                  lokasiOptions.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => setLokasiFilter(loc)}
                      className={`min-h-[36px] px-3 py-1.5 !rounded-full text-xs font-bold cursor-pointer ${
                        lokasiFilter === loc ? 'btn-silver-neu-3d' : 'btn-neu text-[#94A3B8]'
                      }`}
                    >
                      {loc}
                    </button>
                  ))}
              </div>
            </div>
          </div>

          {/* Tabel Stok Material Jaringan */}
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                    Daftar Stok Material Jaringan
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    Data real-time dari tabel material &amp; material_jaringan
                  </p>
                </div>
                <span className="text-xs font-mono-num font-bold text-[#CBD5E1]">
                  {filteredMaterials.length} Item
                </span>
              </div>

              {filteredMaterials.length === 0 ? (
                <div className="neu-inset rounded-2xl p-8 text-center">
                  <Package className="w-7 h-7 text-[#94A3B8] mx-auto mb-2" />
                  <p className="text-xs font-bold text-[#CBD5E1]">
                    Belum ada data stok material jaringan di database
                  </p>
                  <p className="text-[11px] text-[#94A3B8] mt-1">
                    Item akan tampil otomatis dari Supabase (0 Item aktif saat ini).
                  </p>
                </div>
              ) : (
                <>
                  {/* Kartu 1 Kolom Mobile untuk Stok Material */}
                  <div className="md:hidden grid grid-cols-1 gap-3">
                    {filteredMaterials.map((m) => {
                      const isLow = m.stok_saat_ini <= m.stok_minimum;
                      return (
                        <div key={`mob-${m.id}`} className="dark-metallic-card p-3.5 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-mono-num font-extrabold text-sky-400">
                                {m.kode_material}
                              </span>
                              <p className="font-extrabold text-[#F8FAFC] break-words">
                                {m.nama_material}
                              </p>
                              <p className="text-[11px] text-[#94A3B8]">{m.lokasi_gudang}</p>
                            </div>
                            <span
                              className={`text-xs font-mono-num font-extrabold shrink-0 ${
                                isLow ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              {m.stok_saat_ini.toLocaleString('id-ID')} {m.satuan}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-400/15 text-[11px]">
                            <span className="text-[#94A3B8]">
                              Min: {m.stok_minimum.toLocaleString('id-ID')} {m.satuan}
                            </span>
                            <span className="font-mono-num font-bold dark-metallic-number">
                              {formatRupiah(m.harga_satuan_terakhir)}
                            </span>
                          </div>
                          {canTransaksiMaterial && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {!isSupervisorOnly && (
                                <button
                                  type="button"
                                  onClick={() => openQuickTransaksi(m.id, 'PEMBELIAN')}
                                  className="btn-silver-neu-3d px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer"
                                >
                                  + Beli
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openQuickTransaksi(m.id, 'PEMAKAIAN')}
                                className="btn-neu px-3 py-1.5 !rounded-full text-[11px] font-bold text-[#F8FAFC] cursor-pointer"
                              >
                                - Pakai
                              </button>
                              {!isSupervisorOnly && (
                                <button
                                  type="button"
                                  onClick={() => openQuickTransaksi(m.id, 'PENJUALAN_SISA')}
                                  className="btn-neu px-3 py-1.5 !rounded-full text-[11px] font-bold text-[#CBD5E1] cursor-pointer"
                                >
                                  Jual Sisa
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Tabel Desktop untuk Stok Material */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                          <th className="py-3 px-3">Kode</th>
                          <th className="py-3 px-3">Nama Material</th>
                          <th className="py-3 px-3">Lokasi Gudang</th>
                          <th className="py-3 px-3 text-right">Stok Saat Ini</th>
                          <th className="py-3 px-3 text-right">Min. Stok</th>
                          <th className="py-3 px-3 text-right">Harga Satuan</th>
                          {canTransaksiMaterial && (
                            <th className="py-3 px-3 text-right">Aksi Cepat</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-400/15 text-xs">
                        {filteredMaterials.map((m) => {
                          const isLow = m.stok_saat_ini <= m.stok_minimum;
                          return (
                            <tr key={m.id} className="hover:bg-white/[0.04] transition-colors">
                              <td className="py-3 px-3 font-mono-num font-bold text-[#F8FAFC] whitespace-nowrap">
                                {m.kode_material}
                              </td>
                              <td className="py-3 px-3 font-semibold text-[#F8FAFC]">
                                {m.nama_material}
                              </td>
                              <td className="py-3 px-3 text-[#94A3B8]">{m.lokasi_gudang}</td>
                              <td
                                className={`py-3 px-3 text-right font-mono-num font-extrabold whitespace-nowrap ${
                                  isLow ? 'text-rose-400' : 'text-emerald-400'
                                }`}
                              >
                                {m.stok_saat_ini.toLocaleString('id-ID')} {m.satuan}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-num text-[#94A3B8] whitespace-nowrap">
                                {m.stok_minimum.toLocaleString('id-ID')} {m.satuan}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-num font-bold dark-metallic-number whitespace-nowrap">
                                {formatRupiah(m.harga_satuan_terakhir)}
                              </td>
                              {canTransaksiMaterial && (
                                <td className="py-3 px-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {!isSupervisorOnly && (
                                      <button
                                        type="button"
                                        onClick={() => openQuickTransaksi(m.id, 'PEMBELIAN')}
                                        className="btn-silver-neu-3d px-2.5 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer"
                                      >
                                        + Beli
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => openQuickTransaksi(m.id, 'PEMAKAIAN')}
                                      className="btn-neu px-2.5 py-1 !rounded-full text-[11px] font-bold text-[#F8FAFC] cursor-pointer"
                                    >
                                      - Pakai
                                    </button>
                                    {!isSupervisorOnly && (
                                      <button
                                        type="button"
                                        onClick={() => openQuickTransaksi(m.id, 'PENJUALAN_SISA')}
                                        className="btn-neu px-2.5 py-1 !rounded-full text-[11px] font-bold text-[#CBD5E1] cursor-pointer"
                                      >
                                        Jual Sisa
                                      </button>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Riwayat Pergerakan Material */}
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                  Riwayat Pergerakan Material
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {(['SEMUA', 'PEMBELIAN', 'PEMAKAIAN', 'PENJUALAN_SISA'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setRiwayatFilter(t)}
                      className={`px-3 py-1 !rounded-full text-[11px] font-bold cursor-pointer ${
                        riwayatFilter === t ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {t === 'SEMUA' ? 'Semua' : t.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTransaksi.length === 0 ? (
                <div className="neu-inset rounded-2xl p-6 text-center text-xs text-[#94A3B8]">
                  Belum ada riwayat transaksi keluar-masuk material.
                </div>
              ) : (
                <>
                  {/* Kartu 1 Kolom Mobile untuk Riwayat Pergerakan Material */}
                  <div className="md:hidden grid grid-cols-1 gap-2.5">
                    {filteredTransaksi.map((trx) => (
                      <div key={`mob-${trx.id}`} className="dark-metallic-card p-3.5 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${
                                trx.tipe === 'PEMBELIAN'
                                  ? 'text-sky-300'
                                  : trx.tipe === 'PENJUALAN_SISA'
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                              }`}
                            >
                              {trx.tipe === 'PEMBELIAN' ? (
                                <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                              )}
                              {trx.tipe.replace('_', ' ')}
                            </span>
                            <p className="font-extrabold text-[#F8FAFC] break-words">
                              {trx.nama_material}
                            </p>
                          </div>
                          <span className="font-mono-num text-[11px] text-[#94A3B8] shrink-0">
                            {formatTanggal(trx.tanggal)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#94A3B8] break-words">
                          {trx.proyek_jaringan || '-'}
                          {trx.pembeli_supplier ? ` · ${trx.pembeli_supplier}` : ''}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-400/15">
                          <span className="font-mono-num font-bold text-[#F8FAFC]">
                            {trx.tipe === 'PEMBELIAN' ? '+' : '-'} {trx.qty} {trx.satuan || ''}
                          </span>
                          <span className="font-mono-num font-bold dark-metallic-number">
                            {formatRupiah(trx.total_nilai)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Tabel Desktop untuk Riwayat Pergerakan Material */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                          <th className="py-3 px-3">Tanggal</th>
                          <th className="py-3 px-3">Jenis</th>
                          <th className="py-3 px-3">Material</th>
                          <th className="py-3 px-3">Proyek / Pihak</th>
                          <th className="py-3 px-3 text-right">Qty</th>
                          <th className="py-3 px-3 text-right">Total Nilai</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-400/15 text-xs">
                        {filteredTransaksi.map((trx) => (
                          <tr key={trx.id} className="hover:bg-white/[0.04] transition-colors">
                            <td className="py-3 px-3 font-mono-num text-[#94A3B8] whitespace-nowrap">
                              {formatTanggal(trx.tanggal)}
                            </td>
                            <td className="py-3 px-3 font-bold whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  trx.tipe === 'PEMBELIAN'
                                    ? 'text-sky-300'
                                    : trx.tipe === 'PENJUALAN_SISA'
                                      ? 'text-emerald-400'
                                      : 'text-rose-400'
                                }`}
                              >
                                {trx.tipe === 'PEMBELIAN' ? (
                                  <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                                )}
                                {trx.tipe.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-semibold text-[#F8FAFC]">
                              {trx.nama_material}
                            </td>
                            <td className="py-3 px-3 text-[#94A3B8]">
                              {trx.proyek_jaringan || '-'}
                              {trx.pembeli_supplier ? ` · ${trx.pembeli_supplier}` : ''}
                            </td>
                            <td className="py-3 px-3 text-right font-mono-num font-bold text-[#F8FAFC] whitespace-nowrap">
                              {trx.tipe === 'PEMBELIAN' ? '+' : '-'} {trx.qty} {trx.satuan || ''}
                            </td>
                            <td className="py-3 px-3 text-right font-mono-num font-bold dark-metallic-number whitespace-nowrap">
                              {formatRupiah(trx.total_nilai)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 2: INVENTARIS & KONDISI FASILITAS ===================== */}
      {subTab === 'FASILITAS' && (
        <div className="space-y-5">
          {/* Form Tambah Fasilitas Baru (Opsional, Pill Kategori/Lokasi/Kondisi + Stepper) */}
          {showAddFasilitas && canManageMaster && (
            <div className="silver-frame-3d">
              <form
                onSubmit={handleAddFasilitas}
                className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                    Catat Fasilitas / Alat Gudang Baru
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddFasilitas(false)}
                    className="btn-neu w-8 h-8 flex items-center justify-center cursor-pointer"
                    aria-label="Tutup form fasilitas"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">
                      Nama Alat / Fasilitas *
                    </label>
                    <input
                      value={fasNama}
                      onChange={(e) => setFasNama(e.target.value)}
                      placeholder="Masukkan nama alat / fasilitas..."
                      required
                      className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#94A3B8]">Jumlah Unit</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFasJumlah((v) => Math.max(1, v - 1))}
                        className="btn-neu w-10 h-10 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="min-w-[54px] text-center font-mono-num text-lg font-extrabold dark-metallic-number">
                        {fasJumlah}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFasJumlah((v) => v + 1)}
                        className="btn-neu w-10 h-10 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[#94A3B8]">Kategori Fasilitas</p>
                  <div className="flex flex-wrap gap-2">
                    {KATEGORI_FASILITAS.map((kat) => (
                      <button
                        key={kat}
                        type="button"
                        onClick={() => setFasKategori(kat)}
                        className={`min-h-[34px] px-3 py-1 !rounded-full text-xs font-bold cursor-pointer ${
                          fasKategori === kat ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {kat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#94A3B8]">Lokasi Penempatan</p>
                    <div className="flex flex-wrap gap-2">
                      {LOKASI_PRESETS.map((loc) => (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => setFasLokasi(loc)}
                          className={`min-h-[34px] px-3 py-1 !rounded-full text-xs font-bold cursor-pointer ${
                            fasLokasi === loc ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {loc}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#94A3B8]">Kondisi Awal</p>
                    <div className="flex flex-wrap gap-2">
                      {(['Baik', 'Perlu Perawatan', 'Rusak'] as KondisiFasilitas[]).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setFasKondisi(k)}
                          className={`min-h-[34px] px-3 py-1 !rounded-full text-xs font-bold cursor-pointer ${
                            fasKondisi === k ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddFasilitas(false)}
                    className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-silver-neu-3d px-5 py-2 !rounded-full text-xs font-extrabold cursor-pointer"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Fasilitas'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Filter Kondisi & Kategori (100% Pill Klik) */}
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-3.5 sm:p-4 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {(['Semua', 'Baik', 'Perlu Perawatan', 'Rusak'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setFasilitasKondisiFilter(status)}
                    className={`min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer ${
                      fasilitasKondisiFilter === status
                        ? 'btn-silver-neu-3d'
                        : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['Semua Kategori', ...KATEGORI_FASILITAS] as const).map((kat) => (
                  <button
                    key={kat}
                    type="button"
                    onClick={() => setFasilitasKategoriFilter(kat)}
                    className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-bold cursor-pointer ${
                      fasilitasKategoriFilter === kat
                        ? 'btn-silver-neu-3d'
                        : 'btn-neu text-[#94A3B8]'
                    }`}
                  >
                    {kat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Daftar Kartu Fasilitas (Semua memakai .dark-metallic-card & tombol 1-klik kondisi) */}
          {filteredFasilitas.length === 0 ? (
            <div className="silver-frame-3d">
              <div className="dark-metallic-card neu-surface p-8 text-center">
                <Wrench className="w-7 h-7 text-[#94A3B8] mx-auto mb-2" />
                <p className="text-xs font-bold text-[#CBD5E1]">
                  Belum ada data inventaris &amp; fasilitas di database
                </p>
                <p className="text-[11px] text-[#94A3B8] mt-1">
                  Data dari tabel public.gudang_alat &amp; inventaris fasilitas tampil otomatis di sini.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredFasilitas.map((item) => {
                const isBusy = busyId === item.id;
                return (
                  <div key={item.id} className="silver-frame-3d">
                    <div className="dark-metallic-card neu-surface p-4 sm:p-5 h-full flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono-num font-extrabold text-sky-400">
                            {item.kode_inventaris}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                              KONDISI_STYLE[item.kondisi]
                            }`}
                          >
                            {item.kondisi}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                          {item.nama_item}
                        </h3>
                        <p className="text-xs text-[#94A3B8]">
                          {item.kategori} · Lokasi: {item.lokasi}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <p className="text-[11px] text-[#94A3B8]">
                            Dicek: {formatTanggal(item.terakhir_dicek)} · Berikutnya:{' '}
                            {formatTanggal(item.jadwal_cek_berikutnya)}
                          </p>
                          <span className="text-sm font-mono-num font-extrabold dark-metallic-number">
                            {item.jumlah} Unit
                          </span>
                        </div>
                        {item.catatan && (
                          <p className="text-xs text-[#CBD5E1] pt-0.5">{item.catatan}</p>
                        )}
                      </div>

                      {canManageMaster && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-400/20">
                          <div className="flex flex-wrap gap-1.5">
                            {(['Baik', 'Perlu Perawatan', 'Rusak'] as KondisiFasilitas[]).map(
                              (k) => (
                                <button
                                  key={k}
                                  type="button"
                                  disabled={isBusy || item.kondisi === k}
                                  onClick={() => handleUpdateFasilitas(item, { kondisi: k })}
                                  className={`min-h-[32px] px-2.5 py-1 !rounded-full text-[10px] font-extrabold cursor-pointer disabled:opacity-50 ${
                                    item.kondisi === k
                                      ? 'btn-silver-neu-3d'
                                      : 'btn-neu text-[#CBD5E1]'
                                  }`}
                                >
                                  {k}
                                </button>
                              )
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy || item.jumlah <= 0}
                              onClick={() =>
                                handleUpdateFasilitas(item, {
                                  jumlah: Math.max(0, item.jumlah - 1),
                                })
                              }
                              aria-label={`Kurangi unit ${item.nama_item}`}
                              className="btn-neu w-8 h-8 flex items-center justify-center cursor-pointer disabled:opacity-45"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="min-w-[28px] text-center text-xs font-mono-num font-extrabold text-[#F8FAFC]">
                              {item.jumlah}
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdateFasilitas(item, { jumlah: item.jumlah + 1 })
                              }
                              aria-label={`Tambah unit ${item.nama_item}`}
                              className="btn-neu w-8 h-8 flex items-center justify-center cursor-pointer disabled:opacity-45"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================== SUB-TAB 3: ALAT DIBAWA KE LAPANGAN (INPUT LADEN) ===================== */}
      {subTab === 'LAPANGAN' && (
        <div className="space-y-4">
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-3.5 sm:p-4 flex flex-wrap items-center gap-2">
              {(['Semua', 'Menunggu Konfirmasi', 'Keluar di Lapangan', 'Dikembalikan'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setLapanganStatusFilter(st)}
                    className={`min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer ${
                      lapanganStatusFilter === st ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </div>

          <AlatDibawaPanel
            data={data}
            token={token}
            mode={panelAlatMode}
            statusFilter={lapanganStatusFilter}
            title="Alat Dibawa ke Lapangan (Input Laden)"
            subtitle="Sinkron real-time dari laporan Laden. Klik tombol kondisi alat atau konfirmasi keluar/kembali tanpa mengetik."
            onRefresh={onRefresh}
            onToast={(type, text) => notify(text, type === 'error' ? 'error' : 'success')}
          />
        </div>
      )}
    </div>
  );
};
