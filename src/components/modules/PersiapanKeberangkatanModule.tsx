import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  Clock,
  HardHat,
  Loader2,
  Minus,
  Package,
  Plus,
  Send,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  ROLE_LABELS,
  isFullAccessRole,
  type AppDataset,
  type PersiapanKeberangkatan,
  type PersiapanKeberangkatanItem,
  type UserProfile,
} from '../../types';
import { formatTanggal } from '../../utils/format';
import { FeatureHeader } from '../FeatureHeader';

interface PersiapanKeberangkatanModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface SelectableMaterial {
  key: string;
  nama: string;
  qtyLabel: string;
  satuan?: string;
  tipe: 'material_proyek' | 'material_gudang';
  source_id?: string;
  maxStock?: number;
}

interface SelectableTool {
  key: string;
  nama: string;
  satuan: string;
  stok: number;
  source_id: string;
}

export const PersiapanKeberangkatanModule: React.FC<PersiapanKeberangkatanModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const effectiveRole = user.peran_hari_ini || user.role;
  const canSubmit =
    user.role === 'laden' ||
    effectiveRole === 'laden' ||
    user.role === 'mandor' ||
    effectiveRole === 'mandor' ||
    isFullAccessRole(user.role);

  const proyekList = useMemo(() => {
    const all = data.proyek || [];
    const active = all.filter((p) => p.status !== 'Selesai' && p.status !== 'Ditolak');
    return active.length > 0 ? active : all;
  }, [data.proyek]);

  const reports = useMemo<PersiapanKeberangkatan[]>(
    () => data.persiapan_keberangkatan || [],
    [data.persiapan_keberangkatan]
  );

  // Kumpulkan daftar personel Mandor, Driver, Laden & Karyawan Lapangan secara dinamis dari data real
  const { mandorOptions, driverOptions, ladenOptions, workerOptions } = useMemo(() => {
    const workers = data.pekerja_lapangan || [];
    const anggota = data.rotasi_mandor?.anggota || [];
    const karyawan = data.karyawan || [];

    const mandorSet = new Set<string>();
    const driverSet = new Set<string>();
    const ladenSet = new Set<string>();
    const workerSet = new Set<string>();

    for (const w of workers) {
      if (!w.nama) continue;
      if (w.peran_hari_ini === 'mandor' || w.base_role === 'mandor') mandorSet.add(w.nama);
      if (w.peran_hari_ini === 'driver' || w.base_role === 'driver') driverSet.add(w.nama);
      if (w.peran_hari_ini === 'laden' || w.base_role === 'laden') ladenSet.add(w.nama);
      workerSet.add(w.nama);
    }

    for (const a of anggota) {
      if (!a.nama) continue;
      if (a.is_mandor_aktif || a.peran_hari_ini === 'mandor' || a.peran_normal === 'mandor') {
        mandorSet.add(a.nama);
      }
      if (a.peran_hari_ini === 'driver' || a.peran_normal === 'driver') {
        driverSet.add(a.nama);
      }
      if (a.peran_hari_ini === 'laden' || a.peran_normal === 'laden') {
        ladenSet.add(a.nama);
      }
      workerSet.add(a.nama);
    }

    for (const k of karyawan) {
      if (!k.nama) continue;
      const jab = String(k.jabatan || '').toLowerCase();
      if (jab.includes('mandor')) mandorSet.add(k.nama);
      if (jab.includes('driver') || jab.includes('sopir') || jab.includes('supir')) {
        driverSet.add(k.nama);
      }
      if (jab.includes('laden')) ladenSet.add(k.nama);
      workerSet.add(k.nama);
    }

    if (user.role === 'laden' || effectiveRole === 'laden') {
      ladenSet.add(user.nama_lengkap);
    }

    for (const p of proyekList) {
      if (p.mandor_ditugaskan) mandorSet.add(p.mandor_ditugaskan);
    }

    const mandorArr = Array.from(mandorSet);
    const driverArr = Array.from(driverSet);
    const ladenArr = Array.from(ladenSet);
    const workerArr = Array.from(workerSet);

    return {
      mandorOptions: mandorArr.length > 0 ? mandorArr : workerArr,
      driverOptions: driverArr.length > 0 ? driverArr : workerArr,
      ladenOptions: ladenArr.length > 0 ? ladenArr : workerArr,
      workerOptions: workerArr,
    };
  }, [data.pekerja_lapangan, data.rotasi_mandor?.anggota, data.karyawan, proyekList, user.role, user.nama_lengkap, effectiveRole]);

  const [selectedProyekId, setSelectedProyekId] = useState<string>(proyekList[0]?.id || '');
  const selectedProyek = useMemo(
    () => proyekList.find((p) => p.id === selectedProyekId) || proyekList[0] || null,
    [proyekList, selectedProyekId]
  );

  const [mandorNama, setMandorNama] = useState<string>('');
  const [driverNama, setDriverNama] = useState<string>('');
  const [ladenNama, setLadenNama] = useState<string>(() =>
    user.role === 'laden' || effectiveRole === 'laden' ? user.nama_lengkap : ''
  );
  const [armadaId, setArmadaId] = useState<string>(data.armada?.[0]?.id || '');
  const [selectedWorkers, setSelectedWorkers] = useState<string[]>([]);
  const [pickedMatKeys, setPickedMatKeys] = useState<Record<string, boolean>>({});
  const [matQtyMap, setMatQtyMap] = useState<Record<string, number>>({});
  const [toolQtyMap, setToolQtyMap] = useState<Record<string, number>>({});
  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resolvedMandor = mandorNama || selectedProyek?.mandor_ditugaskan || mandorOptions[0] || '';
  const resolvedDriver = driverNama || driverOptions[0] || '';
  const resolvedLaden = ladenNama || ladenOptions[0] || user.nama_lengkap || '';
  const selectedArmada = useMemo(
    () => (data.armada || []).find((a) => a.id === armadaId) || null,
    [data.armada, armadaId]
  );

  // Material dari daftar Material PLN proyek terpilih + stok material gudang
  const projectMaterialOptions = useMemo<SelectableMaterial[]>(() => {
    const list: SelectableMaterial[] = [];
    for (const [idx, m] of (selectedProyek?.material_pln || []).entries()) {
      if (!m?.nama_material) continue;
      list.push({
        key: `pry:${selectedProyek?.id || 'x'}:${m.id || idx}`,
        nama: m.nama_material,
        qtyLabel: m.jumlah || '1 Set',
        tipe: 'material_proyek',
        source_id: m.id,
      });
    }
    return list;
  }, [selectedProyek]);

  const warehouseMaterialOptions = useMemo<SelectableMaterial[]>(() => {
    return (data.material || [])
      .filter((m) => Number(m.stok_saat_ini || 0) > 0)
      .map((m) => ({
        key: `whm:${m.id}`,
        nama: m.nama_material,
        qtyLabel: `${m.stok_saat_ini} ${m.satuan || 'Unit'}`,
        satuan: m.satuan || 'Unit',
        tipe: 'material_gudang' as const,
        source_id: m.id,
        maxStock: Number(m.stok_saat_ini || 0),
      }));
  }, [data.material]);

  const toolOptions = useMemo<SelectableTool[]>(() => {
    return (data.inventaris_fasilitas || [])
      .filter((i) => Number(i.jumlah || 0) > 0 && i.kondisi !== 'Rusak')
      .map((i) => ({
        key: `inv:${i.id}`,
        nama: i.nama_item,
        satuan: 'Unit',
        stok: Number(i.jumlah || 0),
        source_id: i.id,
      }));
  }, [data.inventaris_fasilitas]);

  const toggleWorker = (name: string) => {
    setSelectedWorkers((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const toggleProjectMaterial = (key: string) => {
    setPickedMatKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const adjustWarehouseMatQty = (opt: SelectableMaterial, delta: number) => {
    setMatQtyMap((prev) => {
      const next = Math.max(0, Math.min(opt.maxStock || 999, (prev[opt.key] || 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[opt.key];
        return copy;
      }
      return { ...prev, [opt.key]: next };
    });
  };

  const adjustToolQty = (opt: SelectableTool, delta: number) => {
    setToolQtyMap((prev) => {
      const next = Math.max(0, Math.min(opt.stok, (prev[opt.key] || 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[opt.key];
        return copy;
      }
      return { ...prev, [opt.key]: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProyek) {
      onNotify('Pilih pekerjaan / proyek tujuan terlebih dahulu.', 'error');
      return;
    }
    if (!resolvedMandor) {
      onNotify('Pilih nama Mandor yang bertugas.', 'error');
      return;
    }
    if (!resolvedDriver) {
      onNotify('Pilih nama Driver yang bertugas.', 'error');
      return;
    }

    const materialList: PersiapanKeberangkatanItem[] = [];
    for (const pm of projectMaterialOptions) {
      if (pickedMatKeys[pm.key]) {
        materialList.push({
          nama: pm.nama,
          qty: pm.qtyLabel,
          tipe: 'material_proyek',
          source_id: pm.source_id,
        });
      }
    }
    for (const wm of warehouseMaterialOptions) {
      const q = matQtyMap[wm.key] || 0;
      if (q > 0) {
        materialList.push({
          nama: wm.nama,
          qty: `${q} ${wm.satuan || 'Unit'}`,
          satuan: wm.satuan,
          tipe: 'material_gudang',
          source_id: wm.source_id,
        });
      }
    }

    const alatList: PersiapanKeberangkatanItem[] = [];
    for (const t of toolOptions) {
      const q = toolQtyMap[t.key] || 0;
      if (q > 0) {
        alatList.push({
          nama: t.nama,
          qty: `${q} ${t.satuan}`,
          satuan: t.satuan,
          tipe: 'alat_gudang',
          source_id: t.source_id,
        });
      }
    }

    setSubmitting(true);
    try {
      await apiFetch<PersiapanKeberangkatan>('/api/persiapan-keberangkatan', {
        method: 'POST',
        token,
        body: {
          proyek_id: selectedProyek.id,
          nama_proyek: selectedProyek.nama_pelanggan
            ? `${selectedProyek.nama_pelanggan} · ${selectedProyek.nama_proyek}`
            : selectedProyek.nama_proyek,
          pemberi_kerja: selectedProyek.pemberi_kerja || undefined,
          mandor_nama: resolvedMandor,
          driver_nama: resolvedDriver,
          laden_nama: resolvedLaden,
          armada_id: selectedArmada?.id || undefined,
          nama_armada: selectedArmada
            ? `${selectedArmada.kode_unit} (${selectedArmada.plat_nomor})`
            : '-',
          karyawan_list: selectedWorkers,
          material_list: materialList,
          alat_list: alatList,
          catatan: catatan.trim(),
        },
      });
      setSelectedWorkers([]);
      setPickedMatKeys({});
      setMatQtyMap({});
      setToolQtyMap({});
      setCatatan('');
      await onRefresh();
      onNotify(
        'Persiapan Keberangkatan terkirim! Rotasi tim disinkronkan ke Staf & Manager Teknik, stok gudang otomatis berkurang untuk Kepala/Staf Gudang, dan masuk rekap Admin Kantor.'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <FeatureHeader
        icon={Truck}
        title="Persiapan Keberangkatan"
        subtitle={
          canSubmit
            ? 'Laporkan pekerjaan tujuan, Mandor, Driver, karyawan lapangan, serta material & alat yang dibawa sebelum berangkat ke lokasi.'
            : 'Pantau real-time seluruh laporan persiapan keberangkatan tim lapangan dari akun Laden.'
        }
        user={user}
      />

      {canSubmit && (
        <form onSubmit={handleSubmit} className="dark-metallic-card p-4 sm:p-6 space-y-5">
          <div className="relative z-10 border-b border-slate-400/20 pb-3">
            <h2 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Form Cepat Persiapan Keberangkatan</span>
            </h2>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              Pilih rotasi tim, material &amp; alat sebelum berangkat — otomatis memperbarui rotasi Staf &amp; Manager Teknik, mengurangi stok Gudang, dan masuk rekap Word/PDF/Excel Admin Kantor.
            </p>
          </div>

          <div className="relative z-10 space-y-5">
            {/* 1. Pekerjaan / Proyek Tujuan */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-[#E2E8F0] block">
                1. Pekerjaan / Proyek Tujuan
              </label>
              {proyekList.length === 0 ? (
                <div className="neu-inset rounded-xl p-3 text-xs text-[#94A3B8]">
                  Belum ada pekerjaan aktif terdaftar.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {proyekList.map((p) => {
                    const active = selectedProyek?.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedProyekId(p.id);
                          setPickedMatKeys({});
                          if (p.mandor_ditugaskan) setMandorNama(p.mandor_ditugaskan);
                        }}
                        className={`min-h-[48px] px-3.5 py-2.5 !rounded-2xl text-left cursor-pointer transition-transform active:scale-[0.98] ${
                          active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        <div className="text-[10px] font-mono-num font-extrabold opacity-80">
                          {p.kode_proyek}
                          {p.pemberi_kerja ? ` · ${p.pemberi_kerja}` : ''}
                        </div>
                        <div className="text-xs font-extrabold break-words">
                          {p.nama_pelanggan || p.nama_proyek}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Susunan Rotasi Tim Hari Ini (Mandor, Driver, Laden & Armada) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#E2E8F0] flex items-center gap-1.5">
                  <HardHat className="w-3.5 h-3.5 text-amber-400" />
                  <span>2. Mandor Bertugas</span>
                </label>
                <select
                  value={resolvedMandor}
                  onChange={(e) => setMandorNama(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-500/40 text-xs font-bold text-[#F8FAFC] outline-none focus:border-slate-200"
                >
                  {mandorOptions.length === 0 ? (
                    <option value="">Belum ada data Mandor</option>
                  ) : (
                    mandorOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#E2E8F0] flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>3. Driver Bertugas</span>
                </label>
                <select
                  value={resolvedDriver}
                  onChange={(e) => setDriverNama(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-500/40 text-xs font-bold text-[#F8FAFC] outline-none focus:border-slate-200"
                >
                  {driverOptions.length === 0 ? (
                    <option value="">Belum ada data Driver</option>
                  ) : (
                    driverOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#E2E8F0] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-300" />
                  <span>Laden Bertugas</span>
                </label>
                <select
                  value={resolvedLaden}
                  onChange={(e) => setLadenNama(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-500/40 text-xs font-bold text-[#F8FAFC] outline-none focus:border-slate-200"
                >
                  {ladenOptions.length === 0 ? (
                    <option value={user.nama_lengkap}>{user.nama_lengkap}</option>
                  ) : (
                    ladenOptions.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#E2E8F0] flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-sky-400" />
                  <span>Unit Armada</span>
                </label>
                <select
                  value={armadaId}
                  onChange={(e) => setArmadaId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-500/40 text-xs font-bold text-[#F8FAFC] outline-none focus:border-slate-200"
                >
                  <option value="">Tanpa Armada Khusus</option>
                  {(data.armada || []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.kode_unit} · {a.nama_unit} ({a.plat_nomor})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 4. Multi-Select Karyawan Lapangan */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold uppercase tracking-wider text-[#E2E8F0] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-400" />
                  <span>4. Karyawan Lapangan yang Berangkat</span>
                </label>
                <span className="font-mono-num text-xs font-extrabold dark-metallic-number">
                  {selectedWorkers.length} Dipilih
                </span>
              </div>
              {workerOptions.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">Belum ada daftar karyawan lapangan.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {workerOptions.map((name) => {
                    const checked = selectedWorkers.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => toggleWorker(name)}
                        className={`min-h-[40px] px-3 py-2 !rounded-xl text-xs font-bold flex items-center gap-2 text-left cursor-pointer ${
                          checked ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-md flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'border-slate-500/60'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="truncate">{name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 5A. Material PLN dari Proyek Terpilih */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-[#E2E8F0] flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-emerald-400" />
                <span>5. Material Proyek &amp; Material Gudang yang Dibawa</span>
              </label>

              {projectMaterialOptions.length > 0 && (
                <div className="neu-inset rounded-2xl p-3 space-y-2">
                  <p className="text-[11px] font-bold text-sky-300">
                    Daftar Material PLN · {selectedProyek?.nama_pelanggan || selectedProyek?.nama_proyek}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {projectMaterialOptions.map((pm) => {
                      const active = Boolean(pickedMatKeys[pm.key]);
                      return (
                        <button
                          key={pm.key}
                          type="button"
                          onClick={() => toggleProjectMaterial(pm.key)}
                          className={`min-h-[40px] px-3 py-2 !rounded-xl text-xs font-bold flex items-center justify-between gap-2 text-left cursor-pointer ${
                            active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          <span className="truncate">{pm.nama}</span>
                          <span className="font-mono-num text-[11px] opacity-85 shrink-0">
                            {pm.qtyLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {warehouseMaterialOptions.length > 0 && (
                <div className="neu-inset rounded-2xl p-3 space-y-2">
                  <p className="text-[11px] font-bold text-[#94A3B8]">
                    Material Tambahan dari Stok Gudang
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-1">
                    {warehouseMaterialOptions.map((wm) => {
                      const qty = matQtyMap[wm.key] || 0;
                      return (
                        <div
                          key={wm.key}
                          className="rounded-xl bg-slate-900/70 border border-slate-600/30 p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#F8FAFC] truncate">{wm.nama}</p>
                            <p className="text-[10px] text-emerald-400 font-mono-num">
                              Stok {wm.qtyLabel}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => adjustWarehouseMatQty(wm, -1)}
                              disabled={qty <= 0}
                              className="btn-neu w-8 h-8 !rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-40"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="min-w-[24px] text-center font-mono-num text-xs font-extrabold dark-metallic-number">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustWarehouseMatQty(wm, 1)}
                              className={`w-8 h-8 !rounded-lg flex items-center justify-center cursor-pointer ${
                                qty > 0 ? 'btn-silver-neu-3d' : 'btn-neu text-[#F8FAFC]'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* 5B. Alat Kerja dari Inventaris Gudang */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-[#E2E8F0] flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-amber-300" />
                <span>6. Alat Kerja dari Gudang yang Dibawa</span>
              </label>
              {toolOptions.length === 0 ? (
                <div className="neu-inset rounded-xl p-3 text-xs text-[#94A3B8]">
                  Belum ada inventaris alat aktif di Gudang &amp; Fasilitas.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-1">
                  {toolOptions.map((tool) => {
                    const qty = toolQtyMap[tool.key] || 0;
                    return (
                      <div
                        key={tool.key}
                        className="neu-inset rounded-xl p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F8FAFC] truncate">{tool.nama}</p>
                          <p className="text-[10px] text-emerald-400 font-mono-num">
                            Tersedia {tool.stok} {tool.satuan}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustToolQty(tool, -1)}
                            disabled={qty <= 0}
                            className="btn-neu w-8 h-8 !rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-40"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-[24px] text-center font-mono-num text-xs font-extrabold dark-metallic-number">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustToolQty(tool, 1)}
                            className={`w-8 h-8 !rounded-lg flex items-center justify-center cursor-pointer ${
                              qty > 0 ? 'btn-silver-neu-3d' : 'btn-neu text-[#F8FAFC]'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Catatan Tambahan */}
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-[#E2E8F0]">
                Catatan Keberangkatan (Opsional)
              </label>
              <textarea
                rows={2}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: Berangkat pukul 08.00 dari gudang utama, ambil tambahan kabel di lokasi..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-600/40 text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/50 outline-none focus:border-slate-300"
              />
            </div>

            {/* Submit Button (Putih 3D Neumorphism) */}
            <button
              type="submit"
              disabled={submitting || !selectedProyek}
              className="w-full btn-silver-neu-3d min-h-[46px] px-5 py-2.5 !rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>
                {submitting
                  ? 'Mengirim Laporan...'
                  : 'Kirim Laporan Persiapan Keberangkatan'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Riwayat Real-Time Persiapan Keberangkatan */}
      <section className="dark-metallic-card p-4 sm:p-5 space-y-3.5">
        <div className="relative z-10 flex items-center justify-between gap-2 border-b border-slate-400/20 pb-2.5">
          <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
            Riwayat Laporan Persiapan Keberangkatan (Real-Time)
          </h3>
          <span className="font-mono-num text-sm font-extrabold dark-metallic-number">
            {reports.length} Laporan
          </span>
        </div>

        {reports.length === 0 ? (
          <div className="relative z-10 neu-inset rounded-2xl p-8 text-center text-xs text-[#94A3B8]">
            Belum ada laporan persiapan keberangkatan yang dikirim dari akun Laden.
          </div>
        ) : (
          <div className="relative z-10 grid grid-cols-1 gap-3.5">
            {reports.map((rep) => (
              <article
                key={rep.id}
                className="neu-inset rounded-2xl p-4 space-y-3 border border-slate-400/15"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    {rep.pemberi_kerja && (
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                        {rep.pemberi_kerja}
                      </p>
                    )}
                    <h4 className="text-sm font-extrabold text-[#F8FAFC] break-words">
                      {rep.nama_proyek}
                    </h4>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#94A3B8] shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    {formatTanggal(rep.tanggal)} · {rep.waktu}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl bg-slate-900/60 border border-slate-600/25 p-2.5">
                    <span className="text-[10px] text-[#94A3B8] block">Mandor</span>
                    <strong className="text-[#F8FAFC]">{rep.mandor_nama}</strong>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 border border-slate-600/25 p-2.5">
                    <span className="text-[10px] text-[#94A3B8] block">Driver &amp; Armada</span>
                    <strong className="text-[#F8FAFC]">
                      {rep.driver_nama}
                      {rep.nama_armada && rep.nama_armada !== '-' ? ` · ${rep.nama_armada}` : ''}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 border border-slate-600/25 p-2.5">
                    <span className="text-[10px] text-[#94A3B8] block">Laden</span>
                    <strong className="text-[#F8FAFC]">
                      {rep.laden_nama || rep.pelapor_nama}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 border border-slate-600/25 p-2.5">
                    <span className="text-[10px] text-[#94A3B8] block">Pelapor</span>
                    <strong className="text-[#F8FAFC]">
                      {rep.pelapor_nama} ({ROLE_LABELS[rep.pelapor_role] || rep.pelapor_role})
                    </strong>
                  </div>
                </div>

                {rep.karyawan_list.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-extrabold text-[#CBD5E1] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-sky-400" />
                      Karyawan Lapangan ({rep.karyawan_list.length}):
                    </span>
                    <p className="text-xs text-[#E2E8F0] leading-relaxed">
                      {rep.karyawan_list.join(', ')}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-extrabold text-[#CBD5E1] flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-emerald-400" />
                      Material Dibawa ({rep.material_list.length})
                    </span>
                    {rep.material_list.length === 0 ? (
                      <p className="text-[11px] text-[#94A3B8]">Tidak ada material dicatat.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-[#E2E8F0]">
                        {rep.material_list.map((m, idx) => (
                          <li key={`${m.nama}-${idx}`} className="flex justify-between gap-2">
                            <span className="truncate">{m.nama}</span>
                            <span className="font-mono-num text-[#94A3B8] shrink-0">{m.qty}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-extrabold text-[#CBD5E1] flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-amber-300" />
                      Alat Dibawa ({rep.alat_list.length})
                    </span>
                    {rep.alat_list.length === 0 ? (
                      <p className="text-[11px] text-[#94A3B8]">Tidak ada alat dicatat.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-[#E2E8F0]">
                        {rep.alat_list.map((a, idx) => (
                          <li key={`${a.nama}-${idx}`} className="flex justify-between gap-2">
                            <span className="truncate">{a.nama}</span>
                            <span className="font-mono-num text-[#94A3B8] shrink-0">{a.qty}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {rep.catatan && (
                  <p className="text-xs text-[#CBD5E1] pt-2 border-t border-slate-400/15">
                    Catatan: {rep.catatan}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
