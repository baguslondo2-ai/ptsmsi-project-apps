import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  FileText,
  Receipt,
  Truck,
  Wallet,
} from 'lucide-react';
import type { AppDataset, Pengeluaran, PengeluaranStatus, UserProfile } from '../types';
import { formatRupiah, formatTanggal } from '../utils/format';
import { FeatureHeader } from './FeatureHeader';

interface DirectorPengeluaranViewProps {
  data: AppDataset;
  user?: UserProfile;
  headerActionSlot?: React.ReactNode;
  extraTopContent?: React.ReactNode;
  renderRowActions?: (item: Pengeluaran) => React.ReactNode;
  showActionColumn?: boolean;
}

type CategoryFilter =
  | 'semua'
  | 'operasional'
  | 'proyek'
  | 'armada'
  | 'material'
  | 'bbm_makan'
  | 'gaji_lainnya';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const CATEGORY_PILLS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'operasional', label: 'Operasional' },
  { id: 'proyek', label: 'Proyek' },
  { id: 'armada', label: 'Armada & Logistik' },
  { id: 'material', label: 'Material' },
  { id: 'bbm_makan', label: 'BBM & Makan' },
  { id: 'gaji_lainnya', label: 'Gaji / Lainnya' },
];

const STATUS_BADGE: Record<PengeluaranStatus, string> = {
  Diajukan: 'border-amber-400/35 bg-amber-500/12 text-amber-300',
  Disetujui: 'border-slate-300/35 bg-white/10 text-slate-200',
  Dibayar: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
  Ditolak: 'border-rose-400/35 bg-rose-500/12 text-rose-300',
};

function isArmadaLogistikCategory(item: Pengeluaran): boolean {
  const text = `${item.kategori} ${item.uraian}`.toLowerCase();
  return /armada|kendaraan|servis|oli|ban|crane|bbm|bensin|solar|logistik|pengiriman|transport|bengkel|truk|mobil/.test(
    text
  );
}

function matchCategoryFilter(item: Pengeluaran, filter: CategoryFilter): boolean {
  if (filter === 'semua') return true;
  const kat = item.kategori.toLowerCase();
  const uraian = item.uraian.toLowerCase();
  const text = `${kat} ${uraian}`;

  if (filter === 'armada') return isArmadaLogistikCategory(item);
  if (filter === 'proyek') {
    return /proyek|jaringan|instalasi|penarikan|kabel|tiang|gardu|feeder|pln/.test(text);
  }
  if (filter === 'material') {
    return /material|alat|barang|sparepart|komponen|perkakas/.test(text);
  }
  if (filter === 'bbm_makan') {
    return /bbm|bensin|solar|makan|konsumsi|snack|minum/.test(text);
  }
  if (filter === 'operasional') {
    return /operasional|kantor|listrik|internet|sewa|atk|administrasi/.test(text);
  }
  // gaji_lainnya
  return (
    /gaji|upah|lembur|payroll|honor|tunjangan|lain/.test(text) ||
    (!isArmadaLogistikCategory(item) &&
      !/proyek|jaringan|instalasi|material|bbm|makan|operasional|kantor/.test(text))
  );
}

function formatApprovalTime(item: Pengeluaran): string | null {
  const raw = item.paid_at || item.approved_at || item.created_at;
  if (!raw || !raw.includes('T')) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export const DirectorPengeluaranView: React.FC<DirectorPengeluaranViewProps> = ({
  data,
  user,
  headerActionSlot,
  extraTopContent,
  renderRowActions,
  showActionColumn = false,
}) => {
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1); // 1-12
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('semua');

  const rekeningMap = useMemo(() => {
    const map = new Map<string, string>();
    (data.rekening || []).forEach((r) => {
      map.set(r.id, r.nama_bank || r.nomor_rekening || r.id);
    });
    return map;
  }, [data.rekening]);

  const monthPrefix = useMemo(
    () => `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`,
    [selectedYear, selectedMonth]
  );

  const monthExpenses = useMemo(() => {
    return (data.pengeluaran || [])
      .filter((item) => {
        const effDate = item.approved_at ? item.approved_at.slice(0, 10) : item.tanggal;
        return (effDate || '').startsWith(monthPrefix) || (item.tanggal || '').startsWith(monthPrefix);
      })
      .sort((a, b) => {
        const keyA = a.paid_at || a.approved_at || a.created_at || a.tanggal || '';
        const keyB = b.paid_at || b.approved_at || b.created_at || b.tanggal || '';
        return keyB.localeCompare(keyA);
      });
  }, [data.pengeluaran, monthPrefix]);

  // Kecualikan pengajuan yang ditolak dari akumulasi realisasi/beban pengeluaran bulan berjalan
  const kpi = useMemo(() => {
    const valid = monthExpenses.filter((e) => e.status !== 'Ditolak');
    let total = 0;
    let armadaLogistik = 0;
    let operasionalProyek = 0;

    let countTotal = 0;
    let countArmada = 0;
    let countOps = 0;

    valid.forEach((e) => {
      const val = Number(e.nominal) || 0;
      total += val;
      countTotal += 1;
      if (isArmadaLogistikCategory(e)) {
        armadaLogistik += val;
        countArmada += 1;
      } else {
        operasionalProyek += val;
        countOps += 1;
      }
    });

    return {
      total,
      operasionalProyek,
      armadaLogistik,
      countTotal,
      countOps,
      countArmada,
    };
  }, [monthExpenses]);

  const filteredLogs = useMemo(() => {
    return monthExpenses.filter((e) => matchCategoryFilter(e, activeCategory));
  }, [monthExpenses, activeCategory]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      semua: monthExpenses.length,
      operasional: 0,
      proyek: 0,
      armada: 0,
      material: 0,
      bbm_makan: 0,
      gaji_lainnya: 0,
    };
    monthExpenses.forEach((e) => {
      if (matchCategoryFilter(e, 'operasional')) counts.operasional += 1;
      if (matchCategoryFilter(e, 'proyek')) counts.proyek += 1;
      if (matchCategoryFilter(e, 'armada')) counts.armada += 1;
      if (matchCategoryFilter(e, 'material')) counts.material += 1;
      if (matchCategoryFilter(e, 'bbm_makan')) counts.bbm_makan += 1;
      if (matchCategoryFilter(e, 'gaji_lainnya')) counts.gaji_lainnya += 1;
    });
    return counts;
  }, [monthExpenses]);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const periodLabel = `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;

  return (
    <div className="space-y-4">
      <FeatureHeader
        icon={FileText}
        title="Pengeluaran"
        subtitle="Ringkasan realisasi biaya & log pengeluaran riil seluruh divisi PT SMSI — sinkron otomatis saat pengajuan di-ACC."
        user={user}
      />

      {/* Toolbar Periode tepat di bawah header */}
      <div className="dark-metallic-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Wallet className="h-4 w-4 text-slate-300 shrink-0" />
          <span className="font-semibold text-white">Periode Laporan Pengeluaran</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {headerActionSlot}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Bulan sebelumnya"
              className="btn-neu inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="dark-metallic-card rounded-xl px-4 py-2 text-xs font-bold text-white whitespace-nowrap min-w-[136px] text-center">
              {periodLabel}
            </div>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Bulan berikutnya"
              className="btn-neu inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Baris Atas: 3 Kartu KPI Pengeluaran Sejajar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="dark-metallic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Pengeluaran Bulan Ini
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-slate-200">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="dark-metallic-number text-2xl sm:text-3xl font-bold tracking-tight tabular-nums leading-tight">
              {formatRupiah(kpi.total)}
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {kpi.countTotal} transaksi tercatat · {periodLabel}
            </p>
          </div>
        </div>

        <div className="dark-metallic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Pengeluaran Operasional &amp; Proyek
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-slate-200">
              <Briefcase className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="dark-metallic-number text-2xl sm:text-3xl font-bold tracking-tight tabular-nums leading-tight">
              {formatRupiah(kpi.operasionalProyek)}
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {kpi.countOps} transaksi proyek, alat &amp; kantor
            </p>
          </div>
        </div>

        <div className="dark-metallic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Pengeluaran Armada &amp; Logistik
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-slate-200">
              <Truck className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="dark-metallic-number text-2xl sm:text-3xl font-bold tracking-tight tabular-nums leading-tight">
              {formatRupiah(kpi.armadaLogistik)}
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {kpi.countArmada} transaksi servis, BBM &amp; armada
            </p>
          </div>
        </div>
      </div>

      {extraTopContent}

      {/* Bagian Bawah: Filter Kategori Cepat + Tabel Log Pengeluaran */}
      <div className="dark-metallic-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-slate-300 shrink-0" />
            <h3 className="text-sm font-bold text-white tracking-wide">
              Log Detail Pengeluaran
            </h3>
            <span className="rounded-lg border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-slate-300 tabular-nums">
              {filteredLogs.length} item
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Filter cepat berdasarkan kategori tanpa perlu mengetik.
          </p>
        </div>

        {/* Pill Filter Kategori */}
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORY_PILLS.map((pill) => {
            const isActive = activeCategory === pill.id;
            const count = categoryCounts[pill.id];
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActiveCategory(pill.id)}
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

        {/* Tabel Log Pengeluaran */}
        {filteredLogs.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-black/30 px-5 py-10 text-center">
            <FileText className="mx-auto h-7 w-7 text-slate-500" />
            <p className="mt-2.5 text-sm font-semibold text-slate-200">
              Belum ada pengeluaran tercatat
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Tidak ditemukan data pengeluaran untuk periode {periodLabel} pada kategori ini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/25">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.03] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Tanggal &amp; Jam</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Keterangan / Keperluan Pengeluaran</th>
                  <th className="px-4 py-3">Sumber Rekening</th>
                  <th className="px-4 py-3 text-right">Nominal (Rp)</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  {showActionColumn && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {filteredLogs.map((item) => {
                  const sumberRek = item.rekening_id
                    ? rekeningMap.get(item.rekening_id) || item.rekening_id
                    : 'Belum Dibayar';
                  const jamAcc = formatApprovalTime(item);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="px-4 py-3.5 text-slate-300 whitespace-nowrap tabular-nums">
                        <p className="font-semibold text-slate-200">
                          {formatTanggal(item.tanggal)}
                        </p>
                        {jamAcc && (
                          <p className="text-[10px] text-slate-400">{jamAcc} WIB</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold text-slate-200">
                          {item.kategori}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-100 max-w-[300px]">
                        <p className="font-semibold leading-snug">{item.uraian}</p>
                        {(item.lokasi_proyek || item.approved_by_name) && (
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {item.lokasi_proyek}
                            {item.approved_by_name ? ` · ACC: ${item.approved_by_name}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-300 whitespace-nowrap">
                        {sumberRek}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <span className="dark-metallic-number font-extrabold tabular-nums">
                          {formatRupiah(Number(item.nominal) || 0)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-[10px] font-bold ${
                            STATUS_BADGE[item.status] ||
                            'border-white/15 bg-white/10 text-slate-200'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      {showActionColumn && (
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {renderRowActions?.(item)}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
