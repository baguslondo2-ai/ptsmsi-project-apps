import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Image as ImageIcon,
  Loader2,
  Package,
  Plus,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, MaterialTransaksiTipe, UserProfile } from '../../types';
import { resolveMaterialImage, saveLocalPhotoOverride } from '../../utils/assetMedia';
import { formatRupiah, formatTanggal } from '../../utils/format';
import { BentoCard, BentoContainer, BentoFrameGroup } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { ReceiptUpload } from '../ReceiptUpload';
import { TiltCard3D } from '../TiltCard3D';

interface MaterialModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

export const MaterialModule: React.FC<MaterialModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
}) => {
  const isSupervisorOnly = user.role === 'supervisor';
  const canManageMaster = !isSupervisorOnly;

  const [activeTab, setActiveTab] = useState<'STOK' | MaterialTransaksiTipe>(
    isSupervisorOnly ? 'PEMAKAIAN' : 'STOK'
  );

  const [showAddMaterial, setShowAddMaterial] = useState(false);
  const [kodeMaterial, setKodeMaterial] = useState('');
  const [namaMaterial, setNamaMaterial] = useState('');
  const [satuan, setSatuan] = useState('Meter');
  const [stokAwal, setStokAwal] = useState('0');
  const [stokMin, setStokMin] = useState('10');
  const [hargaSatuanMaster, setHargaSatuanMaster] = useState('');
  const [lokasiGudang, setLokasiGudang] = useState('Gudang Utama Cikokol');
  const [fotoMatUpload, setFotoMatUpload] = useState<string | undefined>(undefined);
  const [fotoMatUrlInput, setFotoMatUrlInput] = useState('');

  const [trxTanggal, setTrxTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [trxMaterialId, setTrxMaterialId] = useState(data.material[0]?.id || '');
  const [trxQty, setTrxQty] = useState('');
  const [trxHarga, setTrxHarga] = useState('');
  const [trxProyek, setTrxProyek] = useState('');
  const [trxPihak, setTrxPihak] = useState('');
  const [trxRekeningId, setTrxRekeningId] = useState(data.rekening[0]?.id || '');
  const [trxKeterangan, setTrxKeterangan] = useState('');

  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trxFormRef = useRef<HTMLDivElement>(null);

  const selectedMat = useMemo(
    () => data.material.find((m) => m.id === trxMaterialId) || data.material[0],
    [data.material, trxMaterialId]
  );

  const lowStockCount = useMemo(
    () => data.material.filter((m) => m.stok_saat_ini <= m.stok_minimum).length,
    [data.material]
  );

  const filteredTransaksi = useMemo(() => {
    if (activeTab === 'STOK') return data.material_transaksi;
    return data.material_transaksi.filter((t) => t.tipe === activeTab);
  }, [data.material_transaksi, activeTab]);

  const handleQuickTransaksi = (materialId: string, tipe: MaterialTransaksiTipe) => {
    const found = data.material.find((m) => m.id === materialId);
    setTrxMaterialId(materialId);
    if (found) setTrxHarga(String(found.harga_satuan_terakhir));
    setActiveTab(tipe);
    window.setTimeout(() => {
      trxFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const resolvedFoto = fotoMatUpload || (fotoMatUrlInput.trim() ? fotoMatUrlInput.trim() : undefined);
    try {
      await apiFetch('/api/material', {
        method: 'POST',
        token,
        body: {
          kode_material: kodeMaterial,
          nama_material: namaMaterial,
          satuan,
          stok_saat_ini: Number(stokAwal || 0),
          stok_minimum: Number(stokMin || 0),
          harga_satuan_terakhir: Number(hargaSatuanMaster || 0),
          lokasi_gudang: lokasiGudang,
          foto_url: resolvedFoto,
        },
      });
      if (resolvedFoto) {
        saveLocalPhotoOverride('material', kodeMaterial, resolvedFoto);
      }
      setKodeMaterial('');
      setNamaMaterial('');
      setStokAwal('0');
      setHargaSatuanMaster('');
      setFotoMatUpload(undefined);
      setFotoMatUrlInput('');
      setShowAddMaterial(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitTransaksi = async (e: React.FormEvent, tipe: MaterialTransaksiTipe) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/material/transaksi', {
        method: 'POST',
        token,
        body: {
          tanggal: trxTanggal,
          material_id: trxMaterialId || data.material[0]?.id,
          tipe,
          qty: Number(trxQty),
          harga_satuan: trxHarga ? Number(trxHarga) : selectedMat?.harga_satuan_terakhir || 0,
          proyek_jaringan: trxProyek,
          pembeli_supplier: trxPihak,
          rekening_id: tipe === 'PEMAKAIAN' ? undefined : trxRekeningId || undefined,
          keterangan: trxKeterangan,
        },
      });
      setTrxQty('');
      setTrxHarga('');
      setTrxProyek('');
      setTrxPihak('');
      setTrxKeterangan('');
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const previewMaterialPhoto = fotoMatUpload || fotoMatUrlInput.trim();

  return (
    <BentoContainer className="space-y-6">
      <BentoCard>
        <FeatureHeader
          icon={Package}
          title="Material Jaringan PLN (Beli / Pakai / Jual Sisa)"
          subtitle="Stok gudang otomatis bertambah saat pembelian dan berkurang saat pemakaian atau penjualan sisa"
          user={user}
        />
      </BentoCard>

      {/* Toolbar Navigasi Tab & Tambah Material */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('STOK')}
              className={`min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'STOK' ? 'btn-maroon-3d' : 'btn-neu'
              }`}
            >
              <Package className="w-4 h-4 shrink-0" />
              <span>Master Stok ({data.material.length})</span>
            </button>

            {!isSupervisorOnly && (
              <button
                type="button"
                onClick={() => setActiveTab('PEMBELIAN')}
                className={`min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeTab === 'PEMBELIAN' ? 'btn-maroon-3d' : 'btn-neu'
                }`}
              >
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span>Pembelian Material</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('PEMAKAIAN')}
              className={`min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'PEMAKAIAN' ? 'btn-maroon-3d' : 'btn-neu'
              }`}
            >
              <Wrench className="w-4 h-4 shrink-0" />
              <span>Pemakaian Proyek</span>
            </button>

            {!isSupervisorOnly && (
              <button
                type="button"
                onClick={() => setActiveTab('PENJUALAN_SISA')}
                className={`min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeTab === 'PENJUALAN_SISA' ? 'btn-maroon-3d' : 'btn-neu'
                }`}
              >
                <ArrowUpRight className="w-4 h-4 shrink-0" />
                <span>Penjualan Material Sisa</span>
              </button>
            )}
          </div>

          {canManageMaster && (
            <button
              type="button"
              onClick={() => setShowAddMaterial((s) => !s)}
              className="btn-maroon-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Tambah Material Baru</span>
            </button>
          )}
        </div>
      </BentoCard>

      {lowStockCount > 0 && (
        <BentoCard className="maroon-frame-3d">
          <div className="neu-surface p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-300">
              Peringatan Stok Gudang: {lowStockCount} item material berada di batas atau di bawah stok minimum. Segera lakukan pengadaan ulang.
            </p>
          </div>
        </BentoCard>
      )}

      {/* Form Master Material + Upload Foto Material */}
      {showAddMaterial && canManageMaster && (
        <BentoCard className="maroon-frame-3d">
          <form onSubmit={handleAddMaterial} className="neu-surface p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">Tambah Master Material Baru</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Kode Material</label>
                <input
                  type="text"
                  required
                  value={kodeMaterial}
                  onChange={(e) => setKodeMaterial(e.target.value)}
                  placeholder="PLN-KBL-35"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nama Material</label>
                <input
                  type="text"
                  required
                  value={namaMaterial}
                  onChange={(e) => setNamaMaterial(e.target.value)}
                  placeholder="Kabel SR Twisted 2x10 mm"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Satuan</label>
                <input
                  type="text"
                  required
                  value={satuan}
                  onChange={(e) => setSatuan(e.target.value)}
                  placeholder="Meter / Batang / Unit / Pcs"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Stok Awal</label>
                <input
                  type="number"
                  min={0}
                  value={stokAwal}
                  onChange={(e) => setStokAwal(e.target.value)}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Stok Minimum</label>
                <input
                  type="number"
                  min={0}
                  value={stokMin}
                  onChange={(e) => setStokMin(e.target.value)}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Harga Satuan (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={hargaSatuanMaster}
                  onChange={(e) => setHargaSatuanMaster(e.target.value)}
                  placeholder="25000"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Lokasi Gudang</label>
                <input
                  type="text"
                  value={lokasiGudang}
                  onChange={(e) => setLokasiGudang(e.target.value)}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Pratinjau URL Foto Material (Opsional)
                </label>
                <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                  <ImageIcon className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                  <input
                    type="url"
                    value={fotoMatUrlInput}
                    onChange={(e) => setFotoMatUrlInput(e.target.value)}
                    placeholder="https://.../foto-material.jpg"
                    className="w-full bg-transparent text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <ReceiptUpload
                  token={token}
                  value={fotoMatUpload}
                  onChange={setFotoMatUpload}
                  label="Upload Foto Material (Untuk Katalog Gudang & Lapangan)"
                />
              </div>

              {previewMaterialPhoto && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Pratinjau Foto Material</label>
                  <div className="aspect-[4/3] max-h-28 rounded-xl overflow-hidden border border-slate-300 dark:border-rose-900/50 bg-slate-100 dark:bg-black/40">
                    <img
                      src={previewMaterialPhoto}
                      alt="Pratinjau Material"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}
            </div>
            {error && <p className="text-xs font-semibold text-red-700 dark:text-rose-400">{error}</p>}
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
                className="btn-maroon-3d px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Simpan Material</span>
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* Form Transaksi Material (Pembelian / Pemakaian / Penjualan Sisa) */}
      {activeTab !== 'STOK' && (
        <div ref={trxFormRef}>
          <BentoCard className="maroon-frame-3d">
            <form
              onSubmit={(e) => handleSubmitTransaksi(e, activeTab)}
              className="neu-surface p-5 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                {activeTab === 'PEMBELIAN'
                  ? 'Catat Pembelian Material (Stok Bertambah + Kas Keluar)'
                  : activeTab === 'PEMAKAIAN'
                    ? 'Catat Pemakaian Material Proyek PLN (Stok Berkurang)'
                    : 'Catat Penjualan Material Sisa (Stok Berkurang + Kas Masuk)'}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={trxTanggal}
                    onChange={(e) => setTrxTanggal(e.target.value)}
                    className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Pilih Material</label>
                  <select
                    required
                    value={trxMaterialId}
                    onChange={(e) => {
                      setTrxMaterialId(e.target.value);
                      const found = data.material.find((m) => m.id === e.target.value);
                      if (found) setTrxHarga(String(found.harga_satuan_terakhir));
                    }}
                    className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                  >
                    {data.material.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.kode_material} — {m.nama_material} (Stok: {m.stok_saat_ini} {m.satuan})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Jumlah ({selectedMat?.satuan || 'Unit'})
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    required
                    value={trxQty}
                    onChange={(e) => setTrxQty(e.target.value)}
                    placeholder="100"
                    className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>

                {activeTab !== 'PEMAKAIAN' && (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Harga Satuan (Rp)</label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={trxHarga}
                        onChange={(e) => setTrxHarga(e.target.value)}
                        placeholder={String(selectedMat?.harga_satuan_terakhir || 0)}
                        className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {activeTab === 'PEMBELIAN' ? 'Rekening Sumber Pembayaran' : 'Rekening Penerima Dana'}
                      </label>
                      <select
                        value={trxRekeningId}
                        onChange={(e) => setTrxRekeningId(e.target.value)}
                        className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                      >
                        <option value="">Tanpa Mutasi Kas Otomatis</option>
                        {data.rekening.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.nama_bank} ({formatRupiah(r.saldo_berjalan)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Proyek Jaringan PLN</label>
                  <input
                    type="text"
                    required={activeTab === 'PEMAKAIAN'}
                    value={trxProyek}
                    onChange={(e) => setTrxProyek(e.target.value)}
                    placeholder="Contoh: PLN UP3 Cikokol — SUTM Sektor 2"
                    className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {activeTab === 'PEMBELIAN'
                      ? 'Nama Supplier / Toko'
                      : activeTab === 'PENJUALAN_SISA'
                        ? 'Nama Pembeli'
                        : 'Penanggung Jawab Tim'}
                  </label>
                  <input
                    type="text"
                    value={trxPihak}
                    onChange={(e) => setTrxPihak(e.target.value)}
                    placeholder={
                      activeTab === 'PEMBELIAN'
                        ? 'PT Kabelindo Murni'
                        : activeTab === 'PENJUALAN_SISA'
                          ? 'CV Mitra Energi'
                          : 'Tim Lapangan Budi Santoso'
                    }
                    className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Keterangan</label>
                  <input
                    type="text"
                    value={trxKeterangan}
                    onChange={(e) => setTrxKeterangan(e.target.value)}
                    placeholder="Catatan pengiriman / nomor surat jalan..."
                    className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              {error && <p className="text-xs font-semibold text-red-700 dark:text-rose-400">{error}</p>}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-maroon-3d min-h-[48px] px-6 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {activeTab === 'PEMBELIAN'
                      ? 'Simpan Pembelian & Tambah Stok'
                      : activeTab === 'PEMAKAIAN'
                        ? 'Catat Pemakaian & Kurangi Stok'
                        : 'Simpan Penjualan Sisa & Catat Kas Masuk'}
                  </span>
                </button>
              </div>
            </form>
          </BentoCard>
        </div>
      )}

      {/* Katalog Stock Material Jaringan PLN (Grid Kartu 3D Bergambar) */}
      <BentoFrameGroup className="maroon-frame-3d">
        <div className="neu-surface p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Katalog Visual Stock Material Jaringan PLN
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Identifikasi cepat fisik material kelistrikan, status stok gudang, dan aksi cepat beli atau pakai
              </p>
            </div>
            <span className="text-xs font-mono-num font-bold text-[#8B0000] dark:text-rose-400">
              {data.material.length} Item Aktif
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            {data.material.map((m) => {
              const isLow = m.stok_saat_ini <= m.stok_minimum;
              const imgSrc = resolveMaterialImage(m);
              const isBroken = Boolean(brokenImages[m.id]);

              return (
                <BentoCard key={m.id} className="h-full" hoverLift={false}>
                  <TiltCard3D className="h-full" maxTilt={5}>
                    <div className="group neu-surface-sm h-full overflow-hidden flex flex-col justify-between">
                      <div>
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-200 dark:bg-[#19050E]">
                          {isBroken ? (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#7A0000]/15 to-slate-200 dark:from-[#C50337]/25 dark:to-[#02060E] text-slate-500 dark:text-rose-200/80 p-4">
                              <Package className="w-10 h-10" />
                              <span className="text-xs font-bold text-center">{m.nama_material}</span>
                            </div>
                          ) : (
                            <img
                              src={imgSrc}
                              alt={m.nama_material}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [m.id]: true }))
                              }
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          )}

                          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />

                          <div className="absolute top-2.5 right-2.5">
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border shadow-sm backdrop-blur-sm ${
                                isLow
                                  ? 'bg-red-600/90 text-white border-red-300/60'
                                  : 'bg-emerald-600/90 text-white border-emerald-300/60'
                              }`}
                            >
                              {isLow ? 'Stok Menipis' : 'Stok Aman'}
                            </span>
                          </div>

                          <div className="absolute bottom-2.5 left-3 right-3">
                            <span className="font-mono-num text-xs font-extrabold tracking-wide text-white drop-shadow">
                              {m.kode_material}
                            </span>
                          </div>
                        </div>

                        <div className="p-4 pb-3 space-y-1.5">
                          <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-50 leading-snug">
                            {m.nama_material}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-300 truncate">
                            {m.lokasi_gudang}
                          </p>
                        </div>
                      </div>

                      <div className="px-4 pb-4 pt-2 border-t border-slate-300/60 dark:border-rose-900/45 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              Sisa Stok (Min {m.stok_minimum})
                            </p>
                            <p
                              className={`text-sm font-mono-num font-extrabold ${
                                isLow
                                  ? 'text-red-700 dark:text-rose-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {m.stok_saat_ini.toLocaleString('id-ID')} {m.satuan}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              Harga Terakhir
                            </p>
                            <p className="text-xs font-mono-num font-extrabold text-slate-900 dark:text-slate-50">
                              {formatRupiah(m.harga_satuan_terakhir)}
                            </p>
                          </div>
                        </div>

                        <div className={`grid gap-2 ${isSupervisorOnly ? 'grid-cols-1' : 'grid-cols-2'}`}>
                          {!isSupervisorOnly && (
                            <button
                              type="button"
                              onClick={() => handleQuickTransaksi(m.id, 'PEMBELIAN')}
                              className="btn-neu min-h-[38px] px-3 py-1.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <ShoppingCart className="w-3.5 h-3.5 text-[#8B0000] dark:text-rose-400 shrink-0" />
                              <span>Beli</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleQuickTransaksi(m.id, 'PEMAKAIAN')}
                            className="btn-maroon-3d min-h-[38px] px-3 py-1.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Wrench className="w-3.5 h-3.5 shrink-0" />
                            <span>Pakai</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </TiltCard3D>
                </BentoCard>
              );
            })}
          </div>
        </div>
      </BentoFrameGroup>

      {/* Tabel Master Stok Material */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Stok Gudang Material Jaringan</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300/70 dark:border-rose-900/45 text-[11px] font-bold text-slate-500 dark:text-slate-300">
                  <th className="py-3.5 px-4">Kode</th>
                  <th className="py-3.5 px-4">Nama Material</th>
                  <th className="py-3.5 px-4">Lokasi Gudang</th>
                  <th className="py-3.5 px-4 text-right">Stok Saat Ini</th>
                  <th className="py-3.5 px-4 text-right">Min. Stok</th>
                  <th className="py-3.5 px-4 text-right">Harga Satuan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/50 dark:divide-rose-900/35 text-xs">
                {data.material.map((m) => {
                  const isLow = m.stok_saat_ini <= m.stok_minimum;
                  return (
                    <tr key={m.id} className="hover:bg-white/50 dark:hover:bg-rose-950/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono-num font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {m.kode_material}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">{m.nama_material}</td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{m.lokasi_gudang}</td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono-num font-extrabold whitespace-nowrap ${
                          isLow ? 'text-red-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {m.stok_saat_ini.toLocaleString('id-ID')} {m.satuan}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {m.stok_minimum.toLocaleString('id-ID')} {m.satuan}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {formatRupiah(m.harga_satuan_terakhir)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </BentoCard>

      {/* Riwayat Transaksi Material */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Riwayat Pergerakan Material</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300/70 dark:border-rose-900/45 text-[11px] font-bold text-slate-500 dark:text-slate-300">
                  <th className="py-3.5 px-4">Tanggal</th>
                  <th className="py-3.5 px-4">Jenis</th>
                  <th className="py-3.5 px-4">Material</th>
                  <th className="py-3.5 px-4">Proyek / Pihak</th>
                  <th className="py-3.5 px-4 text-right">Qty</th>
                  <th className="py-3.5 px-4 text-right">Total Nilai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/50 dark:divide-rose-900/35 text-xs">
                {filteredTransaksi.map((trx) => (
                  <tr key={trx.id} className="hover:bg-white/50 dark:hover:bg-rose-950/30 transition-colors">
                    <td className="py-3.5 px-4 font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatTanggal(trx.tanggal)}
                    </td>
                    <td className="py-3.5 px-4 font-bold whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          trx.tipe === 'PEMBELIAN'
                            ? 'text-blue-700 dark:text-sky-400'
                            : trx.tipe === 'PENJUALAN_SISA'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-[#8B0000] dark:text-rose-400'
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
                    <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">{trx.nama_material}</td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                      {trx.proyek_jaringan || '-'}
                      {trx.pembeli_supplier ? ` · ${trx.pembeli_supplier}` : ''}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-bold dark:text-slate-100 whitespace-nowrap">
                      {trx.tipe === 'PEMBELIAN' ? '+' : '-'} {trx.qty} {trx.satuan || ''}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatRupiah(trx.total_nilai)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </BentoCard>
    </BentoContainer>
  );
};
