import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  History,
  Loader2,
  Plus,
  ShieldAlert,
  Trash2,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  isExecutiveReportOnly,
  type AppDataset,
  type CraneCondition,
  type FleetCategory,
  type UserProfile,
} from '../../types';
import { evaluateFleetHealth } from '../../utils/fleetMaintenance';
import { getTodayWibDateStr } from '../../utils/dailyRole';
import { formatRupiah, formatTanggal } from '../../utils/format';
import {
  getNotificationPermission,
  requestOsNotificationPermission,
  showOsNotification,
} from '../../utils/pushNotifications';
import { BentoCard, BentoContainer } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { FleetBlueprintViewer } from '../FleetBlueprintViewer';
import { ManifestTimPanel } from '../ManifestTimPanel';

interface ArmadaPerawatanModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type SubView = 'MONITOR' | 'MANIFEST' | 'SERVIS';
type CategoryFilter = 'SEMUA' | 'TRUK' | 'PICKUP' | 'LCGC' | 'INNOVA_YARIS';

const JENIS_SERVIS_PRESETS = [
  'Ganti Oli Mesin & Filter',
  'Ganti Oli Gardan / Transmisi',
  'Penggantian Ban Unit',
  'Servis Hidrolik Crane & Boom',
  'Servis Rem, Kopling & Kaki-Kaki',
  'Tune Up & Inspeksi Berkala',
];

const BENGKEL_PRESETS = [
  'Auto2000 / Dealer Resmi',
  'Bengkel Mitra PT SMSI',
  'Astra Hino / Isuzu Resmi',
  'Spesialis Hidrolik & Crane',
  'Toko Ban & Spooring',
];

const BIAYA_PRESETS = [
  { label: 'Rp 0 (Swadaya)', value: 0 },
  { label: 'Rp 350 rb', value: 350_000 },
  { label: 'Rp 750 rb', value: 750_000 },
  { label: 'Rp 1,5 jt', value: 1_500_000 },
  { label: 'Rp 2,5 jt', value: 2_500_000 },
  { label: 'Rp 5 jt', value: 5_000_000 },
];

const KONDISI_OPTIONS: Array<'Baik' | 'Perlu Servis' | 'Dalam Perbaikan'> = [
  'Baik',
  'Perlu Servis',
  'Dalam Perbaikan',
];

function matchCategoryFilter(cat: FleetCategory | undefined, nama: string, filter: CategoryFilter): boolean {
  if (filter === 'SEMUA') return true;
  if (filter === 'TRUK') return cat === 'Truk' || /truk/i.test(nama);
  if (filter === 'PICKUP') return cat === 'Pick Up' || /pick\s*up|granmax/i.test(nama);
  if (filter === 'LCGC') return cat === 'LCGC' || /lcgc|agya|ayla|brio/i.test(nama);
  if (filter === 'INNOVA_YARIS') {
    return cat === 'Innova B' || cat === 'Innova G' || cat === 'Yaris' || /innova|yaris/i.test(nama);
  }
  return true;
}

export const ArmadaPerawatanModule: React.FC<ArmadaPerawatanModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const healthList = useMemo(() => evaluateFleetHealth(data.armada || []), [data.armada]);
  const [subView, setSubView] = useState<SubView>('MONITOR');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('SEMUA');
  const [selectedId, setSelectedId] = useState<string>('');
  const [showQuickServis, setShowQuickServis] = useState(false);
  const [historyScope, setHistoryScope] = useState<'UNIT' | 'SEMUA'>('SEMUA');
  const [notaPreview, setNotaPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission());

  // Quick 1-click Servis & Pengajuan state (tanpa pengetikan)
  const [srvJenis, setSrvJenis] = useState<string>(JENIS_SERVIS_PRESETS[0]);
  const [srvBengkel, setSrvBengkel] = useState<string>(BENGKEL_PRESETS[0]);
  const [srvBiaya, setSrvBiaya] = useState<number>(750_000);
  const [srvKondisi, setSrvKondisi] = useState<'Baik' | 'Perlu Servis' | 'Dalam Perbaikan'>('Baik');
  const [srvRekeningId, setSrvRekeningId] = useState<string>('');

  const readOnlyExec = isExecutiveReportOnly(user.role);
  const isFieldOnly =
    user.role === 'kepala_mandor' || user.role === 'mandor' || user.role === 'driver';
  const canUseRekening = !readOnlyExec && !isFieldOnly;
  const canManageFleet = user.role === 'admin_aplikasi' || user.role === 'direktur_teknik';

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingUnit, setEditingUnit] = useState<any | null>(null);
  const [formKode, setFormKode] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formJenis, setFormJenis] = useState<string>('Truk');
  const [formPlat, setFormPlat] = useState('');
  const [formPemegang, setFormPemegang] = useState('');
  const [formKondisi, setFormKondisi] = useState<'Baik' | 'Perlu Servis' | 'Dalam Perbaikan'>('Baik');

  const openAddModal = () => {
    setEditingUnit(null);
    setFormKode('TRK-' + Math.floor(10 + Math.random() * 90));
    setFormNama('Truk Operasional Baru');
    setFormJenis('Truk');
    setFormPlat('B ' + Math.floor(1000 + Math.random() * 9000) + ' XYZ');
    setFormPemegang(user.nama_lengkap);
    setFormKondisi('Baik');
    setShowAddModal(true);
  };

  const openEditModal = (unit: any) => {
    setEditingUnit(unit);
    setFormKode(unit.kode_unit);
    setFormNama(unit.nama_unit);
    setFormJenis(unit.kategori_armada || unit.jenis || 'Truk');
    setFormPlat(unit.plat_nomor || '');
    setFormPemegang(unit.pemegang || '');
    setFormKondisi(unit.kondisi || 'Baik');
    setShowAddModal(true);
  };

  const handleSaveArmada = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFleet) return;
    setSaving(true);
    try {
      if (editingUnit) {
        await apiFetch(`/api/armada/${editingUnit.id}`, {
          method: 'PATCH',
          token,
          body: {
            kode_unit: formKode,
            nama_unit: formNama,
            jenis: formJenis,
            plat_nomor: formPlat,
            pemegang: formPemegang,
            kondisi: formKondisi,
          },
        });
        onNotify(`Unit armada ${formKode} berhasil diperbarui.`);
      } else {
        await apiFetch('/api/armada', {
          method: 'POST',
          token,
          body: {
            kode_unit: formKode,
            nama_unit: formNama,
            jenis: formJenis,
            plat_nomor: formPlat,
            pemegang: formPemegang,
            kondisi: formKondisi,
          },
        });
        onNotify(`Unit armada baru ${formKode} berhasil ditambahkan.`);
      }
      setShowAddModal(false);
      setEditingUnit(null);
      await onRefresh();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteArmada = async (unitId: string, kode: string) => {
    if (!canManageFleet) return;
    if (!window.confirm(`Yakin ingin menghapus unit armada ${kode}?`)) return;
    setSaving(true);
    try {
      await apiFetch(`/api/armada/${unitId}`, {
        method: 'DELETE',
        token,
      });
      onNotify(`Unit armada ${kode} berhasil dihapus.`);
      await onRefresh();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const todayWib = useMemo(() => getTodayWibDateStr(), []);
  const currentMonthPrefix = todayWib.slice(0, 7);

  const filteredHealth = useMemo(
    () =>
      healthList.filter((h) =>
        matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, categoryFilter)
      ),
    [healthList, categoryFilter]
  );

  const active = useMemo(() => {
    return (
      filteredHealth.find((h) => h.unit.id === selectedId) ||
      healthList.find((h) => h.unit.id === selectedId) ||
      filteredHealth[0] ||
      healthList[0]
    );
  }, [filteredHealth, healthList, selectedId]);

  // Biaya servis bulan ini per unit & total akumulasi
  const { biayaPerUnitMap, totalBiayaBulanIni, totalTransaksiBulanIni } = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    let totalAll = 0;
    let countAll = 0;

    for (const s of data.servis_armada || []) {
      if (!s.tanggal.startsWith(currentMonthPrefix)) continue;
      totalAll += Number(s.biaya || 0);
      countAll += 1;

      const matchedUnit = healthList.find(
        (h) =>
          h.unit.id === s.armada_id ||
          (s.nama_unit && h.unit.nama_unit.toLowerCase() === s.nama_unit.toLowerCase())
      );
      if (matchedUnit) {
        const cur = map.get(matchedUnit.unit.id) || { total: 0, count: 0 };
        cur.total += Number(s.biaya || 0);
        cur.count += 1;
        map.set(matchedUnit.unit.id, cur);
      }
    }

    return {
      biayaPerUnitMap: map,
      totalBiayaBulanIni: totalAll,
      totalTransaksiBulanIni: countAll,
    };
  }, [data.servis_armada, healthList, currentMonthPrefix]);

  const categoryCounts = useMemo(() => {
    return {
      SEMUA: healthList.length,
      TRUK: healthList.filter((h) => matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, 'TRUK')).length,
      PICKUP: healthList.filter((h) => matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, 'PICKUP')).length,
      LCGC: healthList.filter((h) => matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, 'LCGC')).length,
      INNOVA_YARIS: healthList.filter((h) => matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, 'INNOVA_YARIS')).length,
    };
  }, [healthList]);

  const alertCount = useMemo(
    () => healthList.filter((h) => h.hasH7Alert || h.hasCraneAlert).length,
    [healthList]
  );

  const manifestHariIniCount = useMemo(() => {
    const todayManifests = (data.manifest_keberangkatan || []).filter(
      (m) => m.tanggal === todayWib && m.status !== 'Kembali'
    );
    return todayManifests.length > 0
      ? todayManifests.length
      : (data.manifest_keberangkatan || []).filter((m) => m.status === 'Di Lapangan').length;
  }, [data.manifest_keberangkatan, todayWib]);

  const visibleServisLogs = useMemo(() => {
    const all = data.servis_armada || [];
    if (historyScope === 'SEMUA' || !active) return all;
    return all.filter(
      (s) =>
        s.armada_id === active.unit.id ||
        s.nama_unit.toLowerCase() === active.unit.nama_unit.toLowerCase()
    );
  }, [data.servis_armada, historyScope, active]);

  const handleRequestPush = async () => {
    const res = await requestOsNotificationPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      await showOsNotification({
        title: 'Notifikasi Armada PT SMSI Aktif',
        body: 'Peringatan H-7 oli/ban & kondisi crane akan tampil otomatis di HP/Laptop.',
        tag: 'ptsmsi-driver-enabled',
        force: true,
      });
      onNotify('Notifikasi HP/Laptop berhasil diaktifkan.');
    } else {
      onNotify('Izin notifikasi belum diberikan di browser Anda.', 'error');
    }
  };

  const handleQuickFleetUpdate = async (
    overrides: Partial<{
      tgl_ganti_oli_mesin: string;
      tgl_ganti_oli_gardan: string;
      tgl_ganti_ban: string;
      kondisi_crane: CraneCondition;
    }>
  ) => {
    if (!active || readOnlyExec) return;
    setSaving(true);
    try {
      await apiFetch(`/api/driver-armada/${active.unit.kode_unit || active.unit.id}`, {
        method: 'PATCH',
        token,
        body: {
          tgl_ganti_oli_mesin: overrides.tgl_ganti_oli_mesin || active.oliMesin.lastReplacedDate,
          tgl_ganti_oli_gardan: overrides.tgl_ganti_oli_gardan || active.oliGardan.lastReplacedDate,
          tgl_ganti_ban: overrides.tgl_ganti_ban || active.ban.lastReplacedDate,
          kondisi_crane: overrides.kondisi_crane || active.craneCondition,
          driver_aktif: user.nama_lengkap,
        },
      });
      await onRefresh();
      onNotify(
        overrides.kondisi_crane && overrides.kondisi_crane !== 'Normal' && active.hasCrane
          ? `Unit ${active.unit.kode_unit} diperbarui & notifikasi Crane dikirim ke 3 Direktur.`
          : `Data perawatan ${active.unit.kode_unit} berhasil disinkronkan real-time.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSaveServis = async () => {
    if (!active || readOnlyExec) return;
    setSaving(true);
    try {
      await apiFetch('/api/servis-armada', {
        method: 'POST',
        token,
        body: {
          tanggal: todayWib,
          armada_id: active.unit.id,
          kode_unit: active.unit.kode_unit,
          jenis_servis: srvJenis,
          bengkel_vendor: srvBengkel,
          biaya: srvBiaya,
          keterangan: `Pencatatan cepat ${active.unit.kode_unit} oleh ${user.nama_lengkap}`,
          rekening_id: canUseRekening && srvRekeningId ? srvRekeningId : undefined,
          kondisi_terbaru: srvKondisi,
        },
      });
      setShowQuickServis(false);
      await onRefresh();
      onNotify(`Servis ${active.unit.kode_unit} (${srvJenis}) berhasil dicatat ke database.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPengajuanServis = async () => {
    if (!active || readOnlyExec) return;
    const nominalAjuan = srvBiaya > 0 ? srvBiaya : 1_500_000;
    setSaving(true);
    try {
      await apiFetch('/api/pengajuan-alat', {
        method: 'POST',
        token,
        body: {
          nama_alat: `${srvJenis} · ${active.unit.nama_unit} (${active.unit.plat_nomor})`,
          kategori: 'Servis Kendaraan',
          qty: 1,
          satuan: 'Paket',
          estimasi_harga_satuan: nominalAjuan,
          proyek_terkait: `${active.unit.kode_unit} · ${active.unit.plat_nomor}`,
          prioritas: active.hasH7Alert || active.hasCraneAlert ? 'Kritis' : 'Mendesak',
          keterangan: `Estimasi vendor ${srvBengkel} · Diajukan 1-klik oleh ${user.nama_lengkap}`,
        },
      });
      setShowQuickServis(false);
      await onRefresh();
      onNotify(`Pengajuan servis ${active.unit.kode_unit} terkirim ke Tab Pengajuan (DirKeu & DirUt).`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const kpiCards = [
    {
      label: 'Total Armada Operasional',
      value: `${healthList.length} Unit`,
      subtitle: `${healthList.length - alertCount} siap operasi · terdaftar di Supabase`,
      icon: Truck,
      accent: 'text-sky-400',
    },
    {
      label: 'Unit Perlu Perhatian (H-7 / Crane)',
      value: String(alertCount),
      subtitle:
        alertCount > 0
          ? `${alertCount} unit jatuh tempo oli/ban atau crane`
          : 'Semua unit dalam kondisi normal',
      icon: alertCount > 0 ? ShieldAlert : CheckCircle2,
      accent: alertCount > 0 ? 'text-rose-400' : 'text-emerald-400',
    },
    {
      label: 'Total Biaya Servis Bulan Ini',
      value: formatRupiah(totalBiayaBulanIni),
      subtitle: `${totalTransaksiBulanIni} riwayat servis bulan berjalan`,
      icon: Wrench,
      accent: 'text-amber-400',
    },
    {
      label: 'Manifest Keberangkatan Hari Ini',
      value: String(manifestHariIniCount),
      subtitle: `${(data.manifest_keberangkatan || []).length} total manifest tercatat`,
      icon: ClipboardList,
      accent: 'text-emerald-400',
    },
  ];

  const categoryButtons: { id: CategoryFilter; label: string }[] = [
    { id: 'SEMUA', label: `Semua (${categoryCounts.SEMUA})` },
    { id: 'TRUK', label: `Truk (${categoryCounts.TRUK})` },
    { id: 'PICKUP', label: `Pick Up (${categoryCounts.PICKUP})` },
    { id: 'LCGC', label: `LCGC (${categoryCounts.LCGC})` },
    { id: 'INNOVA_YARIS', label: `Innova & Yaris (${categoryCounts.INNOVA_YARIS})` },
  ];

  const renderQuickServisPanel = () => {
    if (!active || readOnlyExec) return null;
    return (
      <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-400/20">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
              Catat Servis Cepat 1-Klik · {active.unit.kode_unit} ({active.unit.plat_nomor})
            </p>
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
              {active.unit.nama_unit}
            </h3>
          </div>
          {subView === 'MONITOR' && (
            <button
              type="button"
              onClick={() => setShowQuickServis(false)}
              className="btn-neu px-3 py-1.5 !rounded-full text-[11px] font-bold self-start cursor-pointer"
            >
              Tutup Panel
            </button>
          )}
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-[#94A3B8] block">1. Jenis Servis / Perawatan</span>
            <div className="flex flex-wrap gap-1.5">
              {JENIS_SERVIS_PRESETS.map((j) => (
                <button
                  key={j}
                  type="button"
                  onClick={() => setSrvJenis(j)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                    srvJenis === j ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {j}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-bold text-[#94A3B8] block">2. Bengkel / Vendor Pelaksana</span>
            <div className="flex flex-wrap gap-1.5">
              {BENGKEL_PRESETS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setSrvBengkel(b)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                    srvBengkel === b ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-bold text-[#94A3B8] block">3. Nominal Biaya Servis</span>
            <div className="flex flex-wrap gap-1.5">
              {BIAYA_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setSrvBiaya(p.value)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold font-mono-num cursor-pointer ${
                    srvBiaya === p.value ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-bold text-[#94A3B8] block">4. Update Kondisi Unit</span>
            <div className="flex flex-wrap gap-1.5">
              {KONDISI_OPTIONS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSrvKondisi(k)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                    srvKondisi === k ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>

        {canUseRekening && data.rekening.length > 0 && (
          <div className="relative z-10 space-y-2 pt-1">
            <span className="text-[11px] font-bold text-[#94A3B8] block">
              5. Rekening Pembayaran (Opsional)
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSrvRekeningId('')}
                className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                  srvRekeningId === '' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                Catat Saja (Tanpa Potong Kas)
              </button>
              {data.rekening.map((rek) => (
                <button
                  key={rek.id}
                  type="button"
                  onClick={() => setSrvRekeningId(rek.id)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                    srvRekeningId === rek.id ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {rek.nama_bank} ({formatRupiah(rek.saldo_berjalan)})
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="relative z-10 flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-400/20">
          <button
            type="button"
            disabled={saving}
            onClick={handleQuickPengajuanServis}
            className="btn-neu min-h-[38px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Ajukan ke Tab Pengajuan (ACC)</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleQuickSaveServis}
            className="btn-silver-neu-3d min-h-[38px] px-5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
            <span>{saving ? 'Menyimpan...' : 'Simpan Catatan Servis Unit Ini'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <BentoContainer className="space-y-5">
      <BentoCard>
        <FeatureHeader
          icon={Truck}
          title="Armada & Perawatan"
          subtitle="Monitoring 12 armada operasional, Blueprint CAD interaktif, jadwal H-7 oli/ban/crane, manifest keberangkatan & biaya servis real-time"
          user={user}
        />
      </BentoCard>

      {/* BARIS ATAS — 4 Kartu Ringkasan Armada & Biaya Servis (1 kolom mobile, 4 kolom desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <BentoCard key={card.label}>
              <div className="dark-metallic-card p-4 sm:p-5 h-full flex flex-col justify-between gap-3">
                <div className="relative z-10 flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-[#94A3B8]">{card.label}</span>
                  <div className="w-8 h-8 rounded-xl bg-white/[0.05] border border-slate-400/20 flex items-center justify-center shrink-0">
                    <Icon className={`w-4 h-4 ${card.accent}`} />
                  </div>
                </div>
                <div className="relative z-10 space-y-1">
                  <p className="text-2xl sm:text-3xl leading-none tracking-tight dark-metallic-number font-mono-num">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] leading-snug">{card.subtitle}</p>
                </div>
              </div>
            </BentoCard>
          );
        })}
      </div>

      {/* BARIS TENGAH — Sub-Tab, Filter Kategori & Selector 12 Armada 1-Klik (Tunggal, Tanpa Daftar Ganda) */}
      <BentoCard>
        <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
          <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Sub-Tampilan Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'MONITOR', label: 'Monitor & Blueprint CAD', icon: Truck },
                  {
                    id: 'MANIFEST',
                    label: `Manifest Keberangkatan (${data.manifest_keberangkatan?.length || 0})`,
                    icon: ClipboardList,
                  },
                  {
                    id: 'SERVIS',
                    label: `Riwayat & Catat Servis (${data.servis_armada.length})`,
                    icon: History,
                  },
                ] as const
              ).map(({ id, label, icon: TabIcon }) => {
                const isActive = subView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSubView(id)}
                    className={`min-h-[38px] px-3.5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                      isActive ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canManageFleet && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="btn-silver-neu-3d min-h-[38px] px-4 py-2 !rounded-full flex items-center gap-2 text-xs font-extrabold cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Tambah Armada Baru</span>
                </button>
              )}
              {/* Tombol Notifikasi HP/Laptop */}
              <button
                type="button"
                onClick={handleRequestPush}
                className="btn-silver-neu-3d min-h-[38px] px-4 py-2 !rounded-full flex items-center gap-2 text-xs font-extrabold cursor-pointer shrink-0"
              >
                <BellRing className="w-4 h-4 shrink-0" />
                <span>
                  {notifPerm === 'granted'
                    ? 'Notifikasi HP/Laptop Aktif'
                    : 'Aktifkan Notifikasi HP/Laptop'}
                </span>
              </button>
            </div>
          </div>

          {/* Filter Kategori + 12 Kartu Selector Armada 1-Klik */}
          {subView !== 'MANIFEST' && (
            <>
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-400/15">
                <div className="flex flex-wrap items-center gap-1.5">
                  {categoryButtons.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        categoryFilter === cat.id ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-bold text-[#94A3B8]">
                  Pilih 1 unit untuk melihat Blueprint CAD &amp; aksi servis cepat
                </span>
              </div>

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {filteredHealth.map((h) => {
                  const isSelected = active?.unit.id === h.unit.id;
                  const urgent = h.hasH7Alert || h.hasCraneAlert;
                  const unitStats = biayaPerUnitMap.get(h.unit.id) || { total: 0, count: 0 };
                  return (
                    <button
                      key={h.unit.id}
                      type="button"
                      onClick={() => setSelectedId(h.unit.id)}
                      className={`p-3 !rounded-2xl text-left cursor-pointer transition-transform active:scale-[0.99] flex flex-col justify-between gap-1.5 ${
                        isSelected
                          ? 'btn-silver-neu-3d'
                          : urgent
                            ? 'dark-metallic-card border border-rose-500/50'
                            : 'dark-metallic-card'
                      }`}
                    >
                      <div className="relative z-10 flex items-center justify-between gap-2 w-full">
                        <span
                          className={`text-[11px] font-extrabold font-mono-num ${
                            isSelected ? 'text-[#0F172A]' : 'text-sky-400'
                          }`}
                        >
                          {h.unit.kode_unit} · {h.unit.plat_nomor}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                            urgent
                              ? isSelected
                                ? 'bg-rose-600 text-white'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : isSelected
                                ? 'bg-emerald-700 text-white'
                                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                          }`}
                        >
                          {urgent ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          <span>{urgent ? 'Perlu Servis' : 'Baik'}</span>
                        </span>
                      </div>

                      <div className="relative z-10">
                        <p
                          className={`text-xs font-extrabold truncate ${
                            isSelected ? 'text-[#050507]' : 'text-[#F8FAFC]'
                          }`}
                        >
                          {h.unit.nama_unit}
                        </p>
                        <p
                          className={`text-[10px] truncate ${
                            isSelected ? 'text-slate-700 font-semibold' : 'text-[#94A3B8]'
                          }`}
                        >
                          Pemegang: {h.unit.driver_aktif || h.unit.pemegang || '-'}
                          {h.hasCrane ? ' · CRANE' : ''}
                        </p>
                      </div>

                      <div
                        className={`relative z-10 flex items-center justify-between text-[10px] pt-1 border-t ${
                          isSelected ? 'border-slate-900/15 text-slate-800' : 'border-slate-400/15 text-[#94A3B8]'
                        }`}
                      >
                        <span>Servis Bln Ini ({unitStats.count}x)</span>
                        <span
                          className={`font-mono-num font-extrabold ${
                            isSelected ? 'text-[#050507]' : 'dark-metallic-number text-xs'
                          }`}
                        >
                          {formatRupiah(unitStats.total)}
                        </span>
                      </div>

                      {canManageFleet && (
                        <div
                          className={`relative z-10 flex items-center justify-end gap-1.5 pt-1.5 border-t ${
                            isSelected ? 'border-slate-900/15' : 'border-slate-400/15'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(h.unit);
                            }}
                            className={`px-2.5 py-1 !rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                              isSelected ? 'btn-neu text-slate-900 bg-white/40' : 'btn-silver-neu-3d text-slate-900'
                            }`}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteArmada(h.unit.id, h.unit.kode_unit);
                            }}
                            className={`px-2.5 py-1 !rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                              isSelected ? 'btn-neu text-rose-800 bg-rose-500/20' : 'btn-neu text-rose-300 bg-rose-500/15'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </BentoCard>

      {/* BARIS BAWAH 1 — Sub-Tampilan MANIFEST KEBERANGKATAN */}
      {subView === 'MANIFEST' && (
        <ManifestTimPanel
          data={data}
          user={user}
          token={token}
          canCreate={!readOnlyExec}
          canUpdateStatus={!readOnlyExec}
          onRefresh={onRefresh}
          onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
        />
      )}

      {/* BARIS BAWAH 2 — Sub-Tampilan MONITOR & BLUEPRINT CAD INTERAKTIF */}
      {subView === 'MONITOR' && active && (
        <div className="space-y-4">
          <FleetBlueprintViewer
            key={active.unit.id}
            health={active}
            saving={saving}
            readOnly={readOnlyExec}
            onQuickCraneUpdate={(status) => handleQuickFleetUpdate({ kondisi_crane: status })}
            onQuickReplaceToday={(field) => handleQuickFleetUpdate({ [field]: todayWib })}
            onOpenQuickService={
              !readOnlyExec ? () => setShowQuickServis((v) => !v) : undefined
            }
          />

          {showQuickServis && renderQuickServisPanel()}
        </div>
      )}

      {/* BARIS BAWAH 3 — Sub-Tampilan RIWAYAT & CATAT SERVIS */}
      {subView === 'SERVIS' && (
        <div className="space-y-4">
          {renderQuickServisPanel()}

          <BentoCard>
            <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                    Riwayat Servis &amp; Perawatan Armada
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    Data riil biaya perawatan &amp; nota bengkel dari database Supabase
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHistoryScope('SEMUA')}
                    className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                      historyScope === 'SEMUA' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    Semua Unit ({data.servis_armada.length})
                  </button>
                  {active && (
                    <button
                      type="button"
                      onClick={() => setHistoryScope('UNIT')}
                      className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        historyScope === 'UNIT' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      Khusus {active.unit.kode_unit}
                    </button>
                  )}
                </div>
              </div>

              {visibleServisLogs.length === 0 ? (
                <div className="relative z-10 neu-inset rounded-2xl p-8 text-center text-xs text-[#94A3B8]">
                  Belum ada riwayat servis tercatat untuk pilihan armada ini.
                </div>
              ) : (
                <div className="relative z-10 divide-y divide-slate-400/15">
                  {visibleServisLogs.map((srv) => (
                    <div
                      key={srv.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-xs text-[#94A3B8] font-mono-num">
                          {formatTanggal(srv.tanggal)} ·{' '}
                          <span className="font-sans font-semibold text-[#F8FAFC]">
                            {srv.bengkel_vendor}
                          </span>
                        </p>
                        <p className="text-sm font-bold text-[#F8FAFC]">
                          {srv.nama_unit} — {srv.jenis_servis}
                        </p>
                        {srv.keterangan && (
                          <p className="text-xs text-[#94A3B8]">{srv.keterangan}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-base sm:text-lg font-bold dark-metallic-number font-mono-num">
                          {formatRupiah(srv.biaya)}
                        </span>
                        {srv.foto_nota_url && (
                          <button
                            type="button"
                            onClick={() => setNotaPreview(srv.foto_nota_url!)}
                            className="btn-silver-neu-3d px-3 py-1.5 !rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>Nota</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </BentoCard>
        </div>
      )}

      {notaPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setNotaPreview(null)}
        >
          <div className="silver-frame-3d max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <div className="dark-metallic-card p-4 w-full space-y-3">
              <div className="relative z-10 flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#F8FAFC]">Nota Bengkel / Perawatan</h4>
                <button
                  type="button"
                  onClick={() => setNotaPreview(null)}
                  className="btn-neu p-2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <img
                src={notaPreview}
                alt="Nota Bengkel"
                className="relative z-10 w-full max-h-[70vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
        >
          <div className="silver-frame-3d max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <div className="dark-metallic-card p-5 w-full space-y-4">
              <div className="relative z-10 flex items-center justify-between pb-2 border-b border-slate-400/20">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                    {editingUnit ? 'Edit Unit Armada' : 'Tambah Unit Armada Baru'}
                  </p>
                  <h3 className="text-base font-extrabold text-[#F8FAFC]">
                    {editingUnit ? editingUnit.kode_unit : 'Registrasi Armada SMSI'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn-neu p-2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveArmada} className="relative z-10 space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#94A3B8]">Kode Unit (e.g. TRK-05 / CRN-02)</label>
                  <input
                    type="text"
                    required
                    value={formKode}
                    onChange={(e) => setFormKode(e.target.value)}
                    className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    placeholder="TRK-05"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#94A3B8]">Nama Unit / Kendaraan</label>
                  <input
                    type="text"
                    required
                    value={formNama}
                    onChange={(e) => setFormNama(e.target.value)}
                    className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white"
                    placeholder="Truk Crane Hino Dutro"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">Kategori / Jenis</label>
                    <select
                      value={formJenis}
                      onChange={(e) => setFormJenis(e.target.value)}
                      className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="Truk">Truk</option>
                      <option value="Pick Up">Pick Up</option>
                      <option value="LCGC">LCGC</option>
                      <option value="Innova B">Innova B</option>
                      <option value="Innova G">Innova G</option>
                      <option value="Yaris">Yaris</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">Plat Nomor</label>
                    <input
                      type="text"
                      required
                      value={formPlat}
                      onChange={(e) => setFormPlat(e.target.value)}
                      className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white font-mono"
                      placeholder="B 1234 ABC"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">Pemegang / Driver</label>
                    <input
                      type="text"
                      required
                      value={formPemegang}
                      onChange={(e) => setFormPemegang(e.target.value)}
                      className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white"
                      placeholder="Nama Driver"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">Kondisi Awal</label>
                    <select
                      value={formKondisi}
                      onChange={(e) => setFormKondisi(e.target.value as any)}
                      className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="Baik">Baik</option>
                      <option value="Perlu Servis">Perlu Servis</option>
                      <option value="Dalam Perbaikan">Dalam Perbaikan</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-400/20">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="btn-neu px-4 py-2 !rounded-full text-xs font-bold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-silver-neu-3d px-5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{saving ? 'Menyimpan...' : editingUnit ? 'Simpan Perubahan' : 'Tambah Armada'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </BentoContainer>
  );
};
