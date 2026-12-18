import React, { useMemo, useRef, useState } from 'react';
import { Car, Eye, Image as ImageIcon, Loader2, Plus, Wrench, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, UserProfile } from '../../types';
import { resolveArmadaImage, saveLocalPhotoOverride } from '../../utils/assetMedia';
import { NAMA_BULAN, formatRupiah, formatTanggal } from '../../utils/format';
import { BentoCard, BentoContainer, BentoFrameGroup } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { ReceiptUpload } from '../ReceiptUpload';
import { StatusLabel } from '../StatusLabel';
import { TiltCard3D } from '../TiltCard3D';

interface ArmadaModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

export const ArmadaModule: React.FC<ArmadaModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
}) => {
  const canAddUnit = user.role !== 'supervisor';
  const now = new Date();
  const [bulan, setBulan] = useState(now.getMonth() + 1);
  const [tahun, setTahun] = useState(now.getFullYear());

  const [showAddUnit, setShowAddUnit] = useState(false);
  const [kodeUnit, setKodeUnit] = useState('');
  const [namaUnit, setNamaUnit] = useState('');
  const [jenisUnit, setJenisUnit] = useState<'Kendaraan Operasional' | 'Alat Kerja Jaringan'>('Kendaraan Operasional');
  const [platNomor, setPlatNomor] = useState('');
  const [pemegang, setPemegang] = useState('');
  const [fotoUnitUpload, setFotoUnitUpload] = useState<string | undefined>(undefined);
  const [fotoUnitUrlInput, setFotoUnitUrlInput] = useState('');

  const [showAddServis, setShowAddServis] = useState(false);
  const [srvTanggal, setSrvTanggal] = useState(now.toISOString().slice(0, 10));
  const [srvArmadaId, setSrvArmadaId] = useState(data.armada[0]?.id || '');
  const [srvJenis, setSrvJenis] = useState('');
  const [srvBengkel, setSrvBengkel] = useState('');
  const [srvBiaya, setSrvBiaya] = useState('');
  const [srvKondisi, setSrvKondisi] = useState<'Baik' | 'Perlu Servis' | 'Dalam Perbaikan'>('Baik');
  const [srvRekeningId, setSrvRekeningId] = useState(data.rekening[0]?.id || '');
  const [srvKet, setSrvKet] = useState('');
  const [srvNota, setSrvNota] = useState<string | undefined>(undefined);

  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [notaPreview, setNotaPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const servisFormRef = useRef<HTMLDivElement>(null);

  const monthPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;

  const rekapPerUnit = useMemo(() => {
    return data.armada.map((unit) => {
      const servisBulan = data.servis_armada.filter(
        (s) => s.armada_id === unit.id && s.tanggal.startsWith(monthPrefix)
      );
      const totalBiaya = servisBulan.reduce((acc, s) => acc + s.biaya, 0);
      return { unit, count: servisBulan.length, totalBiaya };
    });
  }, [data.armada, data.servis_armada, monthPrefix]);

  const handleQuickServis = (unitId: string) => {
    setSrvArmadaId(unitId);
    setShowAddServis(true);
    window.setTimeout(() => {
      servisFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const resolvedFoto = fotoUnitUpload || (fotoUnitUrlInput.trim() ? fotoUnitUrlInput.trim() : undefined);
    try {
      await apiFetch('/api/armada', {
        method: 'POST',
        token,
        body: {
          kode_unit: kodeUnit,
          nama_unit: namaUnit,
          jenis: jenisUnit,
          plat_nomor: platNomor,
          pemegang,
          kondisi: 'Baik',
          foto_url: resolvedFoto,
        },
      });
      if (resolvedFoto) {
        saveLocalPhotoOverride('armada', kodeUnit, resolvedFoto);
      }
      setKodeUnit('');
      setNamaUnit('');
      setPlatNomor('');
      setPemegang('');
      setFotoUnitUpload(undefined);
      setFotoUnitUrlInput('');
      setShowAddUnit(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddServis = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/servis-armada', {
        method: 'POST',
        token,
        body: {
          tanggal: srvTanggal,
          armada_id: srvArmadaId || data.armada[0]?.id,
          jenis_servis: srvJenis,
          bengkel_vendor: srvBengkel,
          biaya: Number(srvBiaya),
          keterangan: srvKet,
          foto_nota_url: srvNota,
          rekening_id: user.role === 'supervisor' ? undefined : srvRekeningId || undefined,
          kondisi_terbaru: srvKondisi,
        },
      });
      setSrvJenis('');
      setSrvBengkel('');
      setSrvBiaya('');
      setSrvKet('');
      setSrvNota(undefined);
      setShowAddServis(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const previewUnitPhoto = fotoUnitUpload || fotoUnitUrlInput.trim();

  return (
    <BentoContainer className="space-y-6">
      <BentoCard>
        <FeatureHeader
          icon={Car}
          title="Perawatan Armada & Alat Kerja Jaringan"
          subtitle="Master kendaraan operasional, peralatan kerja PLN, riwayat servis & rekap biaya bulanan"
          user={user}
        />
      </BentoCard>

      {/* Toolbar Aksi */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {data.armada.length} unit terdaftar · {data.servis_armada.length} riwayat perawatan
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {canAddUnit && (
              <button
                type="button"
                onClick={() => setShowAddUnit((s) => !s)}
                className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Car className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                <span>Tambah Armada Baru</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddServis((s) => !s)}
              className="btn-maroon-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Catat Servis / Perawatan</span>
            </button>
          </div>
        </div>
      </BentoCard>

      {/* Form Tambah Unit Armada + Upload Foto Armada */}
      {showAddUnit && canAddUnit && (
        <BentoCard className="maroon-frame-3d">
          <form onSubmit={handleAddUnit} className="neu-surface p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">Tambah Kendaraan / Alat Kerja Baru</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Kode Unit</label>
                <input
                  type="text"
                  required
                  value={kodeUnit}
                  onChange={(e) => setKodeUnit(e.target.value)}
                  placeholder="ARM-03 / ALT-02"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nama Kendaraan / Alat</label>
                <input
                  type="text"
                  required
                  value={namaUnit}
                  onChange={(e) => setNamaUnit(e.target.value)}
                  placeholder="Truk Skylift 14m / Earth Tester"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Kategori Unit</label>
                <select
                  value={jenisUnit}
                  onChange={(e) => setJenisUnit(e.target.value as 'Kendaraan Operasional' | 'Alat Kerja Jaringan')}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                >
                  <option value="Kendaraan Operasional">Kendaraan Operasional</option>
                  <option value="Alat Kerja Jaringan">Alat Kerja Jaringan</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nomor Polisi / Seri</label>
                <input
                  type="text"
                  value={platNomor}
                  onChange={(e) => setPlatNomor(e.target.value)}
                  placeholder="B 9901 SMS"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Penanggung Jawab</label>
                <input
                  type="text"
                  value={pemegang}
                  onChange={(e) => setPemegang(e.target.value)}
                  placeholder="Nama driver / teknisi"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Pratinjau URL Foto Armada (Opsional)
                </label>
                <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                  <ImageIcon className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                  <input
                    type="url"
                    value={fotoUnitUrlInput}
                    onChange={(e) => setFotoUnitUrlInput(e.target.value)}
                    placeholder="https://.../foto-armada.jpg"
                    className="w-full bg-transparent text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <ReceiptUpload
                  token={token}
                  value={fotoUnitUpload}
                  onChange={setFotoUnitUpload}
                  label="Upload Foto Armada (Kendaraan / Alat Kerja)"
                />
              </div>

              {previewUnitPhoto && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Pratinjau Foto Unit</label>
                  <div className="aspect-[4/3] max-h-28 rounded-xl overflow-hidden border border-slate-300 dark:border-rose-900/50 bg-slate-100 dark:bg-black/40">
                    <img
                      src={previewUnitPhoto}
                      alt="Pratinjau Armada"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}
            </div>
            {error && <p className="text-xs font-semibold text-red-700 dark:text-rose-400">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddUnit(false)} className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={submitting} className="btn-maroon-3d px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Simpan Unit Armada</span>
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* Form Catat Servis */}
      {showAddServis && (
        <div ref={servisFormRef}>
          <BentoCard className="maroon-frame-3d">
            <form onSubmit={handleAddServis} className="neu-surface p-5 space-y-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Catat Riwayat Servis &amp; Nota Bengkel</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tanggal Servis</label>
                  <input
                    type="date"
                    required
                    value={srvTanggal}
                    onChange={(e) => setSrvTanggal(e.target.value)}
                    className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Pilih Unit Armada / Alat</label>
                  <select
                    required
                    value={srvArmadaId}
                    onChange={(e) => setSrvArmadaId(e.target.value)}
                    className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                  >
                    {data.armada.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.kode_unit} — {a.nama_unit}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Jenis Servis / Perbaikan</label>
                  <input
                    type="text"
                    required
                    value={srvJenis}
                    onChange={(e) => setSrvJenis(e.target.value)}
                    placeholder="Ganti oli & servis rem"
                    className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Bengkel / Vendor</label>
                  <input
                    type="text"
                    required
                    value={srvBengkel}
                    onChange={(e) => setSrvBengkel(e.target.value)}
                    placeholder="Auto2000 / Bengkel Resmi"
                    className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Biaya (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={srvBiaya}
                    onChange={(e) => setSrvBiaya(e.target.value)}
                    placeholder="850000"
                    className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Update Kondisi Unit</label>
                  <select
                    value={srvKondisi}
                    onChange={(e) => setSrvKondisi(e.target.value as 'Baik' | 'Perlu Servis' | 'Dalam Perbaikan')}
                    className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                  >
                    <option value="Baik">Baik (Siap Operasi)</option>
                    <option value="Perlu Servis">Perlu Servis Lanjutan</option>
                    <option value="Dalam Perbaikan">Dalam Perbaikan</option>
                  </select>
                </div>

                {user.role !== 'supervisor' && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Rekening Pembayaran</label>
                    <select
                      value={srvRekeningId}
                      onChange={(e) => setSrvRekeningId(e.target.value)}
                      className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                    >
                      <option value="">Catat Saja (Tanpa Potong Kas)</option>
                      {data.rekening.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nama_bank} ({formatRupiah(r.saldo_berjalan)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Keterangan Tambahan</label>
                  <input
                    type="text"
                    value={srvKet}
                    onChange={(e) => setSrvKet(e.target.value)}
                    placeholder="Detail suku cadang..."
                    className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                  />
                </div>

                <div>
                  <ReceiptUpload
                    token={token}
                    value={srvNota}
                    onChange={setSrvNota}
                    label="Foto Nota Bengkel"
                  />
                </div>
              </div>

              {error && <p className="text-xs font-semibold text-red-700 dark:text-rose-400">{error}</p>}

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddServis(false)} className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer">
                  Batal
                </button>
                <button type="submit" disabled={submitting} className="btn-maroon-3d px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Catatan Servis</span>
                </button>
              </div>
            </form>
          </BentoCard>
        </div>
      )}

      {/* Grid Kartu 3D Bergambar Armada & Alat Kerja */}
      <BentoFrameGroup className="maroon-frame-3d">
        <div className="neu-surface p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Armada &amp; Alat Kerja Operasional · {NAMA_BULAN[bulan - 1]} {tahun}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Katalog visual unit kendaraan, kondisi kesiapan, dan total biaya servis bulan ini
              </p>
            </div>
            <div className="neu-inset px-3.5 py-2 flex items-center gap-2 self-start">
              <select value={bulan} onChange={(e) => setBulan(Number(e.target.value))} className="bg-transparent text-xs font-bold outline-none dark:text-slate-100">
                {NAMA_BULAN.map((n, i) => (
                  <option key={n} value={i + 1}>{n}</option>
                ))}
              </select>
              <select value={tahun} onChange={(e) => setTahun(Number(e.target.value))} className="bg-transparent text-xs font-bold font-mono-num outline-none dark:text-slate-100">
                {[tahun - 1, tahun, tahun + 1].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            {rekapPerUnit.map(({ unit, count, totalBiaya }) => {
              const imgSrc = resolveArmadaImage(unit);
              const isBroken = Boolean(brokenImages[unit.id]);
              return (
                <BentoCard key={unit.id} className="h-full" hoverLift={false}>
                  <TiltCard3D className="h-full" maxTilt={5}>
                    <div className="group neu-surface-sm h-full overflow-hidden flex flex-col justify-between">
                      {/* Foto 4:3 Kendaraan / Alat Kerja */}
                      <div>
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-200 dark:bg-[#19050E]">
                          {isBroken ? (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#7A0000]/15 to-slate-200 dark:from-[#C50337]/25 dark:to-[#02060E] text-slate-500 dark:text-rose-200/80 p-4">
                              <Car className="w-10 h-10" />
                              <span className="text-xs font-bold text-center">{unit.nama_unit}</span>
                            </div>
                          ) : (
                            <img
                              src={imgSrc}
                              alt={unit.nama_unit}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [unit.id]: true }))
                              }
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          )}

                          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />

                          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
                            <span className="font-mono-num text-xs font-extrabold tracking-wide text-white drop-shadow">
                              {unit.kode_unit} · {unit.plat_nomor || '-'}
                            </span>
                            <StatusLabel status={unit.kondisi} />
                          </div>
                        </div>

                        <div className="p-4 pb-3 space-y-1.5">
                          <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-50 leading-snug">
                            {unit.nama_unit}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-300">
                            {unit.jenis} · Pemegang:{' '}
                            <span className="font-semibold text-slate-700 dark:text-slate-100">
                              {unit.pemegang || '-'}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="px-4 pb-4 pt-2 border-t border-slate-300/60 dark:border-rose-900/45 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              Biaya Servis Bulan Ini
                            </p>
                            <p className="text-sm font-extrabold text-[#8B0000] dark:text-rose-400 font-mono-num">
                              {formatRupiah(totalBiaya)}
                            </p>
                          </div>
                          <span className="text-[11px] font-mono-num font-bold text-slate-600 dark:text-slate-300">
                            {count}x servis
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleQuickServis(unit.id)}
                          className="btn-maroon-3d w-full min-h-[40px] px-3.5 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5 shrink-0" />
                          <span>Catat Servis</span>
                        </button>
                      </div>
                    </div>
                  </TiltCard3D>
                </BentoCard>
              );
            })}
          </div>
        </div>
      </BentoFrameGroup>

      {/* Riwayat Servis */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Riwayat Servis &amp; Perawatan</h3>
          <div className="divide-y divide-slate-300/50 dark:divide-rose-900/35">
            {data.servis_armada.map((srv) => (
              <div key={srv.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                    {formatTanggal(srv.tanggal)} · <span className="font-sans font-semibold text-slate-700 dark:text-slate-200">{srv.bengkel_vendor}</span>
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    {srv.nama_unit} — {srv.jenis_servis}
                  </p>
                  {srv.keterangan && <p className="text-xs text-slate-600 dark:text-slate-300">{srv.keterangan}</p>}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-base font-extrabold text-[#8B0000] dark:text-rose-400 font-mono-num">
                    {formatRupiah(srv.biaya)}
                  </span>
                  {srv.foto_nota_url && (
                    <button
                      type="button"
                      onClick={() => setNotaPreview(srv.foto_nota_url!)}
                      className="btn-neu px-3 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span>Nota</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </BentoCard>

      {notaPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNotaPreview(null)}
        >
          <div className="neu-surface p-4 max-w-lg w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50">Nota Bengkel / Perawatan</h4>
              <button type="button" onClick={() => setNotaPreview(null)} className="btn-neu p-2">
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={notaPreview} alt="Nota Bengkel" className="w-full max-h-[70vh] object-contain rounded-xl" />
          </div>
        </div>
      )}
    </BentoContainer>
  );
};
