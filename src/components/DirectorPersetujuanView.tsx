import React, { useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Clock,
  Loader2,
  PackagePlus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  isFullAccessRole,
  type AppDataset,
  type PengajuanAlat,
  type Pengeluaran,
  type UserProfile,
} from '../types';
import { formatRupiah, formatTanggal } from '../utils/format';
import { FeatureHeader } from './FeatureHeader';

interface DirectorPersetujuanViewProps {
  token: string;
  data: AppDataset;
  user: UserProfile;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type ApprovalCategory = 'beli_alat' | 'servis_kendaraan' | 'pembelian_armada' | 'lainnya';
type ApprovalFilter = 'semua' | 'beli_alat' | 'servis_kendaraan' | 'pembelian_armada';
type DecisionAction = 'ACC' | 'REJECT' | 'HOLD';
type SubmitType = 'beli_alat' | 'servis_kendaraan' | 'pembelian_armada';

interface UnifiedApprovalItem {
  uid: string;
  source: 'pengajuan_alat' | 'pengeluaran';
  sourceId: string;
  category: ApprovalCategory;
  categoryLabel: string;
  kode: string;
  judul: string;
  detail: string;
  proyekAtauLokasi: string;
  pengaju: string;
  tanggal: string;
  prioritas?: 'Normal' | 'Mendesak' | 'Kritis';
  nominal: number;
  status: string;
  isPending: boolean;
  disetujuiOleh?: string;
}

const FILTER_PILLS: Array<{ id: ApprovalFilter; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'beli_alat', label: 'Beli Alat' },
  { id: 'servis_kendaraan', label: 'Servis Kendaraan' },
  { id: 'pembelian_armada', label: 'Pembelian Armada' },
];

function classifyByKeywords(
  text: string,
  fallback: ApprovalCategory
): { category: ApprovalCategory; label: string } {
  const lower = text.toLowerCase();
  if (
    /pembelian armada|beli armada|armada baru|unit baru|beli truk|beli mobil|truk baru|mobil baru|pick up baru|innova baru|pengadaan armada|pengadaan kendaraan/.test(
      lower
    )
  ) {
    return { category: 'pembelian_armada', label: 'Pembelian Armada' };
  }
  if (
    /servis|service|ganti oli|oli mesin|oli gardan|ganti ban|ban baru|crane|bengkel|perbaikan kendaraan|perbaikan armada|armada|kendaraan|truk|mobil/.test(
      lower
    )
  ) {
    return { category: 'servis_kendaraan', label: 'Servis Kendaraan' };
  }
  if (fallback === 'beli_alat') {
    return { category: 'beli_alat', label: 'Beli Alat' };
  }
  if (
    /alat|perkakas|pengadaan|pembelian|material|gudang|k3|safety|kabel|genset|crimper|tester|harness/.test(
      lower
    )
  ) {
    return { category: 'beli_alat', label: 'Beli Alat' };
  }
  return { category: 'lainnya', label: 'Pengajuan Lainnya' };
}

function isPengajuanAlatPending(item: PengajuanAlat): boolean {
  return (
    item.status === 'Menunggu Persetujuan' ||
    item.status === 'Disetujui Keuangan' ||
    item.status === 'Perlu Revisi'
  );
}

const STATUS_BADGE_STYLE: Record<string, string> = {
  'Menunggu Persetujuan': 'border-amber-400/35 bg-amber-500/12 text-amber-300',
  'Disetujui Keuangan': 'border-slate-300/35 bg-white/10 text-slate-200',
  'Disetujui Direktur': 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
  'Perlu Revisi': 'border-amber-300/35 bg-amber-500/15 text-amber-200',
  Diajukan: 'border-amber-400/35 bg-amber-500/12 text-amber-300',
  Disetujui: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
  Dibeli: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
  Dibayar: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
  Ditolak: 'border-rose-400/35 bg-rose-500/12 text-rose-300',
};

const PRIORITAS_BADGE_STYLE: Record<string, string> = {
  Kritis: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  Mendesak: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  Normal: 'border-white/15 bg-white/[0.06] text-slate-300',
};

export const DirectorPersetujuanView: React.FC<DirectorPersetujuanViewProps> = ({
  token,
  data,
  user,
  onRefresh,
  onNotify,
}) => {
  const [activeFilter, setActiveFilter] = useState<ApprovalFilter>('semua');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  // Hak akses persetujuan & pengajuan lintas 12 role
  const canApprove = isFullAccessRole(user.role) || user.role === 'direktur_keuangan';
  const canSubmit =
    isFullAccessRole(user.role) ||
    ['kepala_gudang', 'direktur_teknik', 'driver', 'admin_kantor'].includes(user.role);
  const canMarkBought =
    isFullAccessRole(user.role) ||
    ['kepala_gudang', 'direktur_keuangan', 'admin_kantor'].includes(user.role);

  const defaultSubmitType: SubmitType =
    user.role === 'driver' || user.role === 'direktur_teknik' ? 'servis_kendaraan' : 'beli_alat';
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitType, setSubmitType] = useState<SubmitType>(defaultSubmitType);
  const [selectedArmadaId, setSelectedArmadaId] = useState<string>(data.armada?.[0]?.id || '');
  const [namaItem, setNamaItem] = useState('');
  const [subKategoriAlat, setSubKategoriAlat] = useState('Alat Kerja Jaringan');
  const [qty, setQty] = useState('1');
  const [satuan, setSatuan] = useState('Unit');
  const [hargaSatuan, setHargaSatuan] = useState('');
  const [proyekTerkait, setProyekTerkait] = useState(
    data.proyek?.[0]?.nama_proyek || 'Operasional PT SMSI'
  );
  const [prioritas, setPrioritas] = useState<PengajuanAlat['prioritas']>('Mendesak');
  const [keterangan, setKeterangan] = useState('');

  const allItems = useMemo<UnifiedApprovalItem[]>(() => {
    const unified: UnifiedApprovalItem[] = [];

    (data.pengajuan_alat || []).forEach((item: PengajuanAlat) => {
      const { category, label } = classifyByKeywords(
        `${item.kategori} ${item.nama_alat} ${item.keterangan}`,
        'beli_alat'
      );
      unified.push({
        uid: `alat:${item.id}`,
        source: 'pengajuan_alat',
        sourceId: item.id,
        category,
        categoryLabel: label,
        kode: item.kode_pengajuan,
        judul: item.nama_alat,
        detail: `${item.qty} ${item.satuan} · ${formatRupiah(Number(item.estimasi_harga_satuan) || 0)} / ${item.satuan}${item.keterangan ? ` — ${item.keterangan}` : ''}`,
        proyekAtauLokasi: item.proyek_terkait || 'Operasional Gudang',
        pengaju: item.diajukan_oleh || 'Tim Operasional',
        tanggal: item.tanggal,
        prioritas: item.prioritas,
        nominal: Number(item.total_estimasi) || 0,
        status: item.status,
        isPending: isPengajuanAlatPending(item),
        disetujuiOleh: item.disetujui_oleh,
      });
    });

    (data.pengeluaran || []).forEach((item: Pengeluaran) => {
      const { category, label } = classifyByKeywords(
        `${item.kategori} ${item.uraian}`,
        'lainnya'
      );
      // Tampilkan hanya item pengeluaran yang masih menunggu ACC (Diajukan) agar tidak menduplikasi histori ACC otomatis
      if (item.status !== 'Diajukan') return;

      unified.push({
        uid: `exp:${item.id}`,
        source: 'pengeluaran',
        sourceId: item.id,
        category,
        categoryLabel: category === 'lainnya' ? item.kategori : label,
        kode: `EXP-${item.id.slice(0, 6).toUpperCase()}`,
        judul: item.uraian,
        detail: item.catatan_approval
          ? `Catatan terakhir: ${item.catatan_approval}`
          : `Kategori: ${item.kategori}`,
        proyekAtauLokasi: item.lokasi_proyek || 'Operasional Kantor / Lapangan',
        pengaju: item.created_by_name || 'Staf Operasional',
        tanggal: item.tanggal,
        nominal: Number(item.nominal) || 0,
        status: item.status,
        isPending: true,
        disetujuiOleh: item.approved_by_name,
      });
    });

    return unified.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [data.pengajuan_alat, data.pengeluaran]);

  const pendingItems = useMemo(() => allItems.filter((i) => i.isPending), [allItems]);
  const historyItems = useMemo(() => allItems.filter((i) => !i.isPending), [allItems]);

  const summary = useMemo(() => {
    const beliAlat = pendingItems.filter((i) => i.category === 'beli_alat');
    const servis = pendingItems.filter((i) => i.category === 'servis_kendaraan');
    const armadaBaru = pendingItems.filter((i) => i.category === 'pembelian_armada');

    return {
      beliAlatTotal: beliAlat.reduce((acc, i) => acc + i.nominal, 0),
      beliAlatCount: beliAlat.length,
      servisTotal: servis.reduce((acc, i) => acc + i.nominal, 0),
      servisCount: servis.length,
      armadaTotal: armadaBaru.reduce((acc, i) => acc + i.nominal, 0),
      armadaCount: armadaBaru.length,
    };
  }, [pendingItems]);

  const filterCounts = useMemo(() => {
    return {
      semua: pendingItems.length,
      beli_alat: summary.beliAlatCount,
      servis_kendaraan: summary.servisCount,
      pembelian_armada: summary.armadaCount,
    };
  }, [pendingItems.length, summary]);

  const visiblePending = useMemo(() => {
    if (activeFilter === 'semua') return pendingItems;
    return pendingItems.filter((i) => i.category === activeFilter);
  }, [pendingItems, activeFilter]);

  const visibleHistory = useMemo(() => {
    if (activeFilter === 'semua') return historyItems.slice(0, 15);
    return historyItems.filter((i) => i.category === activeFilter).slice(0, 15);
  }, [historyItems, activeFilter]);

  const handleSubmitTypeSwitch = (nextType: SubmitType) => {
    setSubmitType(nextType);
    if (nextType === 'servis_kendaraan') {
      const unit = data.armada?.find((a) => a.id === selectedArmadaId) || data.armada?.[0];
      if (unit) {
        setSelectedArmadaId(unit.id);
        setNamaItem(`Servis ${unit.nama_unit} (${unit.plat_nomor})`);
        setSatuan('Paket');
      } else {
        setSatuan('Paket');
      }
    } else if (nextType === 'pembelian_armada') {
      setNamaItem('');
      setSatuan('Unit');
    } else {
      setNamaItem('');
      setSatuan('Unit');
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const numQty = Number(qty);
    const numHarga = Number(hargaSatuan);
    if (!namaItem.trim() || numQty <= 0 || numHarga <= 0) {
      onNotify('Nama pengajuan, jumlah, dan estimasi harga satuan wajib valid.', 'error');
      return;
    }

    const kategoriPayload =
      submitType === 'servis_kendaraan'
        ? 'Servis Kendaraan'
        : submitType === 'pembelian_armada'
        ? 'Pembelian Armada'
        : subKategoriAlat;

    setSubmitting(true);
    try {
      await apiFetch('/api/pengajuan-alat', {
        method: 'POST',
        token,
        body: {
          nama_alat: namaItem.trim(),
          kategori: kategoriPayload,
          qty: numQty,
          satuan: satuan.trim() || 'Unit',
          estimasi_harga_satuan: numHarga,
          proyek_terkait: proyekTerkait.trim() || 'Operasional PT SMSI',
          prioritas,
          keterangan: keterangan.trim(),
        },
      });
      setNamaItem('');
      setQty('1');
      setHargaSatuan('');
      setKeterangan('');
      setShowForm(false);
      await onRefresh();
      onNotify(
        `Pengajuan "${kategoriPayload}" berhasil dikirim real-time ke Direktur Keuangan & Direktur Utama.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (item: UnifiedApprovalItem, action: DecisionAction) => {
    setBusyUid(item.uid);
    const approverLabel =
      user.role === 'direktur_keuangan'
        ? 'Direktur Keuangan'
        : user.role === 'admin_aplikasi'
        ? 'Admin Aplikasi'
        : 'Direktur Utama';

    try {
      if (item.source === 'pengajuan_alat') {
        const nextStatus =
          action === 'ACC'
            ? user.role === 'direktur_keuangan'
              ? 'Disetujui Keuangan'
              : 'Disetujui Direktur'
            : action === 'REJECT'
            ? 'Ditolak'
            : 'Perlu Revisi';

        const note =
          action === 'ACC'
            ? `Disetujui (ACC) oleh ${approverLabel}`
            : action === 'REJECT'
            ? `Ditolak oleh ${approverLabel}`
            : `Ditunda / perlu revisi oleh ${approverLabel}`;

        await apiFetch(`/api/pengajuan-alat/${item.sourceId}`, {
          method: 'PATCH',
          token,
          body: {
            status: nextStatus,
            catatan_keuangan: note,
            auto_sync_expense: action === 'ACC',
            auto_pay: action === 'ACC',
          },
        });
      } else {
        const workflowAction =
          action === 'ACC' ? 'APPROVE' : action === 'REJECT' ? 'REJECT' : 'HOLD';
        const note =
          action === 'ACC'
            ? `Disetujui (ACC) oleh ${approverLabel}`
            : action === 'REJECT'
            ? `Ditolak oleh ${approverLabel}`
            : `Ditunda / perlu revisi oleh ${approverLabel}`;

        await apiFetch(`/api/pengeluaran/${item.sourceId}/workflow`, {
          method: 'PATCH',
          token,
          body: {
            action: workflowAction,
            catatan_approval: note,
            auto_pay: action === 'ACC',
          },
        });
      }

      await onRefresh();
      const labelAksi =
        action === 'ACC'
          ? 'disetujui (ACC) & otomatis masuk ke catatan Pengeluaran'
          : action === 'REJECT'
          ? 'ditolak'
          : 'ditandai Tunda / Revisi';
      onNotify(`${item.kode} (${item.judul}) berhasil ${labelAksi}.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleMarkBought = async (item: UnifiedApprovalItem) => {
    setBusyUid(item.uid);
    try {
      await apiFetch(`/api/pengajuan-alat/${item.sourceId}`, {
        method: 'PATCH',
        token,
        body: {
          status: 'Dibeli',
          catatan_keuangan: `Sudah direalisasikan / dibeli (${user.nama_lengkap})`,
        },
      });
      await onRefresh();
      onNotify(`${item.kode} (${item.judul}) ditandai Sudah Dibeli.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const getCategoryIcon = (cat: ApprovalCategory) => {
    if (cat === 'servis_kendaraan') return Wrench;
    if (cat === 'pembelian_armada') return Car;
    return PackagePlus;
  };

  return (
    <div className="space-y-4">
      <FeatureHeader
        icon={CheckCircle2}
        title="Pengajuan"
        subtitle="Pusat pengajuan & persetujuan satu klik untuk Beli Alat, Servis Kendaraan, dan Pembelian Armada — otomatis masuk ke Pengeluaran & saldo kas setelah di-ACC."
        user={user}
      />

      {/* Baris Atas: 3 Kartu Estimasi Pengajuan Sejajar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="dark-metallic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Estimasi Pengajuan Beli Alat
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-slate-200">
              <PackagePlus className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="dark-metallic-number text-2xl sm:text-3xl font-bold tracking-tight tabular-nums leading-tight">
              {formatRupiah(summary.beliAlatTotal)}
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
              {summary.beliAlatCount} pengajuan aktif dari Kepala Gudang
            </p>
          </div>
        </div>

        <div className="dark-metallic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Estimasi Servis Kendaraan / Armada
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-slate-200">
              <Wrench className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="dark-metallic-number text-2xl sm:text-3xl font-bold tracking-tight tabular-nums leading-tight">
              {formatRupiah(summary.servisTotal)}
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
              {summary.servisCount} pengajuan oli, ban, crane &amp; perbaikan
            </p>
          </div>
        </div>

        <div className="dark-metallic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Estimasi Pembelian Armada Baru
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-slate-200">
              <Truck className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="dark-metallic-number text-2xl sm:text-3xl font-bold tracking-tight tabular-nums leading-tight">
              {formatRupiah(summary.armadaTotal)}
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
              {summary.armadaCount} pengajuan pengadaan unit armada baru
            </p>
          </div>
        </div>
      </div>

      {/* Bar Filter Pill Horizontal + Ajukan Baru + Toggle Riwayat */}
      <div className="dark-metallic-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {FILTER_PILLS.map((pill) => {
            const isActive = activeFilter === pill.id;
            const count = filterCounts[pill.id];
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActiveFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-bold transition-transform cursor-pointer active:scale-[0.98] ${
                  isActive
                    ? 'btn-silver-neu-3d text-slate-950'
                    : 'btn-neu text-slate-300 hover:text-white'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${
                    isActive ? 'bg-black/15 text-slate-900' : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {canSubmit && (
            <button
              type="button"
              onClick={() => setShowForm((prev) => !prev)}
              className="btn-silver-neu-3d inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-extrabold text-slate-950 cursor-pointer"
            >
              {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showForm ? 'Tutup Form' : 'Ajukan Baru'}</span>
            </button>
          )}
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-[11px] font-bold text-slate-200 whitespace-nowrap">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-300" />
            <span className="tabular-nums">{pendingItems.length} Menunggu</span>
          </div>
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-bold cursor-pointer ${
              showHistory ? 'btn-silver-neu-3d text-slate-950' : 'btn-neu text-slate-300'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Riwayat ({historyItems.length})</span>
          </button>
        </div>
      </div>

      {/* Form Pengajuan Lintas Divisi (Kepala Gudang, Driver, Direktur Teknik, Admin Kantor) */}
      {showForm && canSubmit && (
        <form onSubmit={handleSubmitRequest} className="dark-metallic-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-white">
                Formulir Pengajuan Baru
              </h3>
              <p className="text-[11px] text-slate-400">
                Pengajuan akan langsung masuk ke antrean Direktur Keuangan &amp; Direktur Utama.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'beli_alat', label: 'Beli Alat' },
                  { id: 'servis_kendaraan', label: 'Servis Kendaraan' },
                  { id: 'pembelian_armada', label: 'Pembelian Armada' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSubmitTypeSwitch(opt.id)}
                  className={`rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                    submitType === opt.id
                      ? 'btn-silver-neu-3d text-slate-950'
                      : 'btn-neu text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {submitType === 'servis_kendaraan' && (data.armada || []).length > 0 && (
              <div className="md:col-span-3 space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  Pilih Unit Armada yang Diservis
                </label>
                <select
                  value={selectedArmadaId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedArmadaId(id);
                    const unit = data.armada.find((a) => a.id === id);
                    if (unit) {
                      setNamaItem(`Servis ${unit.nama_unit} (${unit.plat_nomor})`);
                    }
                  }}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-white outline-none bg-transparent"
                >
                  {data.armada.map((a) => (
                    <option key={a.id} value={a.id} className="bg-slate-950">
                      {a.kode_unit} — {a.nama_unit} ({a.plat_nomor})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="md:col-span-2 space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                {submitType === 'beli_alat'
                  ? 'Nama Alat / Barang *'
                  : submitType === 'servis_kendaraan'
                  ? 'Jenis Servis / Perbaikan Kendaraan *'
                  : 'Unit Armada Baru yang Diajukan *'}
              </label>
              <input
                value={namaItem}
                onChange={(e) => setNamaItem(e.target.value)}
                placeholder={
                  submitType === 'beli_alat'
                    ? 'Contoh: Hydraulic Crimping Tool 400mm²'
                    : submitType === 'servis_kendaraan'
                    ? 'Contoh: Ganti Oli Mesin & Servis Hidrolik Crane Truk'
                    : 'Contoh: Pengadaan 1 Unit Pick Up Operasional'
                }
                required
                className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-white outline-none"
              />
            </div>

            {submitType === 'beli_alat' ? (
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">Sub-Kategori Alat</label>
                <select
                  value={subKategoriAlat}
                  onChange={(e) => setSubKategoriAlat(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-white outline-none bg-transparent"
                >
                  <option className="bg-slate-950">Alat Kerja Jaringan</option>
                  <option className="bg-slate-950">K3 &amp; Safety</option>
                  <option className="bg-slate-950">Alat Ukur &amp; Listrik</option>
                  <option className="bg-slate-950">Fasilitas Gudang</option>
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">Kategori Pengajuan</label>
                <div className="min-h-[42px] px-3 py-2 neu-inset text-sm text-slate-200 flex items-center font-semibold">
                  {submitType === 'servis_kendaraan' ? 'Servis Kendaraan' : 'Pembelian Armada'}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">Jumlah *</label>
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-white outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">Satuan</label>
              <input
                value={satuan}
                onChange={(e) => setSatuan(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-white outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                Estimasi Harga Satuan (Rp) *
              </label>
              <input
                type="number"
                min={1}
                value={hargaSatuan}
                onChange={(e) => setHargaSatuan(e.target.value)}
                placeholder="1500000"
                required
                className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-white outline-none"
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                Proyek / Unit Kerja Terkait
              </label>
              <input
                value={proyekTerkait}
                onChange={(e) => setProyekTerkait(e.target.value)}
                placeholder="Nama proyek, gudang, atau armada"
                className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-white outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">Prioritas</label>
              <select
                value={prioritas}
                onChange={(e) => setPrioritas(e.target.value as PengajuanAlat['prioritas'])}
                className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-white outline-none bg-transparent"
              >
                <option value="Normal" className="bg-slate-950">Normal</option>
                <option value="Mendesak" className="bg-slate-950">Mendesak</option>
                <option value="Kritis" className="bg-slate-950">Kritis</option>
              </select>
            </div>

            <div className="md:col-span-3 space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                Keterangan / Rincian Kebutuhan
              </label>
              <textarea
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                rows={2}
                placeholder="Jelaskan kebutuhan operasional atau kondisi unit..."
                className="w-full px-3 py-2 neu-inset text-sm text-white outline-none resize-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-400">
              Total Estimasi:{' '}
              <strong className="dark-metallic-number text-base font-extrabold tabular-nums">
                {formatRupiah((Number(qty) || 0) * (Number(hargaSatuan) || 0))}
              </strong>
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="btn-silver-neu-3d px-5 py-2.5 rounded-xl text-xs font-extrabold text-slate-950 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? 'Mengirim...' : 'Kirim Pengajuan'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Daftar Kartu Persetujuan Aktif — 100% Tombol Tanpa Input Teks */}
      {visiblePending.length === 0 ? (
        <div className="dark-metallic-card rounded-2xl px-6 py-12 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-slate-500" />
          <p className="mt-3 text-sm font-bold text-slate-100">
            Tidak ada pengajuan menunggu persetujuan
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Seluruh pengajuan beli alat, servis kendaraan, dan pembelian armada pada kategori ini sudah bersih.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {visiblePending.map((item) => {
            const Icon = getCategoryIcon(item.category);
            const isBusy = busyUid === item.uid;
            const showAccButton =
              canApprove &&
              (item.source !== 'pengajuan_alat' ||
                item.status !== 'Disetujui Keuangan' ||
                user.role !== 'direktur_keuangan');
            const showBoughtButton =
              canMarkBought &&
              item.source === 'pengajuan_alat' &&
              item.status === 'Disetujui Keuangan';

            return (
              <div
                key={item.uid}
                className="dark-metallic-card rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-slate-200">
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase tabular-nums">
                            {item.kode}
                          </span>
                          <span className="rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-slate-200">
                            {item.categoryLabel}
                          </span>
                          {item.prioritas && (
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                                PRIORITAS_BADGE_STYLE[item.prioritas] || PRIORITAS_BADGE_STYLE.Normal
                              }`}
                            >
                              {item.prioritas}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-sm sm:text-[15px] font-bold text-white leading-snug">
                          {item.judul}
                        </h3>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-[10px] font-bold ${
                        STATUS_BADGE_STYLE[item.status] ||
                        'border-white/15 bg-white/10 text-slate-200'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-400">Estimasi Biaya</span>
                      <span className="dark-metallic-number text-lg font-extrabold tabular-nums">
                        {formatRupiah(item.nominal)}
                      </span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{item.detail}</p>
                    <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                      <span>Pengaju: {item.pengaju}</span>
                      <span>•</span>
                      <span>{item.proyekAtauLokasi}</span>
                      <span>•</span>
                      <span className="tabular-nums">{formatTanggal(item.tanggal)}</span>
                    </div>
                  </div>
                </div>

                {/* Tombol Aksi 1 Klik — Tanpa Kolom Input Catatan */}
                {canApprove || showBoughtButton ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {showAccButton && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDecision(item, 'ACC')}
                        className="btn-silver-neu-3d flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold text-slate-950 cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>Setujui (ACC)</span>
                      </button>
                    )}

                    {showBoughtButton && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleMarkBought(item)}
                        className="btn-silver-neu-3d flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold text-slate-950 cursor-pointer disabled:opacity-60"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Tandai Dibeli</span>
                      </button>
                    )}

                    {canApprove && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecision(item, 'REJECT')}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/45 bg-gradient-to-b from-rose-950/90 to-[#140709] px-4 py-2.5 text-xs font-bold text-rose-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_12px_rgba(0,0,0,0.5)] hover:from-rose-900/90 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Tolak</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecision(item, 'HOLD')}
                          className="btn-neu inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-60"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Tunda / Revisi</span>
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300 flex items-center justify-between gap-2">
                    <span>Menunggu ACC Direktur Keuangan / Direktur Utama</span>
                    <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Riwayat Keputusan Terakhir (Opsional Toggle) */}
      {showHistory && (
        <div className="dark-metallic-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-300" />
            <h3 className="text-sm font-bold text-white">Riwayat Keputusan Terbaru</h3>
          </div>
          {visibleHistory.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              Belum ada riwayat keputusan persetujuan pada kategori ini.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/25">
              <table className="w-full min-w-[680px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-white/[0.03] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-2.5">Tanggal</th>
                    <th className="px-4 py-2.5">Kode</th>
                    <th className="px-4 py-2.5">Kategori</th>
                    <th className="px-4 py-2.5">Pengajuan</th>
                    <th className="px-4 py-2.5 text-right">Nominal (Rp)</th>
                    <th className="px-4 py-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {visibleHistory.map((h) => (
                    <tr key={h.uid} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-3 text-slate-300 tabular-nums whitespace-nowrap">
                        {formatTanggal(h.tanggal)}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-300 whitespace-nowrap">
                        {h.kode}
                      </td>
                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                        {h.categoryLabel}
                      </td>
                      <td className="px-4 py-3 text-white font-medium">{h.judul}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span className="dark-metallic-number font-bold tabular-nums">
                          {formatRupiah(h.nominal)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-lg border px-2.5 py-0.5 text-[10px] font-bold ${
                            STATUS_BADGE_STYLE[h.status] ||
                            'border-white/15 bg-white/10 text-slate-200'
                          }`}
                        >
                          {h.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
