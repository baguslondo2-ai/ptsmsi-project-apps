import React, { useMemo, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Network,
  Receipt,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { AppDataset, Pengeluaran, PengeluaranStatus, UserProfile } from '../types';
import {
  EXPENSE_DIVISION_META,
  classifyExpenseDivision,
  type ExpenseDivisionId,
} from '../utils/expenseCategory';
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

type CategoryFilter = 'semua' | ExpenseDivisionId;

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
  { id: 'jaringan', label: 'Jaringan' },
  { id: 'instalasi', label: 'Instalasi' },
  { id: 'kantor', label: 'Kantor' },
];

const STATUS_BADGE: Record<PengeluaranStatus, string> = {
  Diajukan: 'border-amber-400/35 bg-amber-500/12 text-amber-300',
  Disetujui: 'border-slate-300/35 bg-white/10 text-slate-200',
  Dibayar: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
  Ditolak: 'border-rose-400/35 bg-rose-500/12 text-rose-300',
};

const DIVISION_BADGE: Record<ExpenseDivisionId, string> = {
  jaringan: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
  instalasi: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
  kantor: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
};

function formatApprovalTime(item: Pengeluaran): string | null {
  const raw = item.paid_at || item.approved_at || item.created_at;
  if (!raw || !raw.includes('T')) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function getEffectiveExpenseDate(item: Pengeluaran): string {
  if (item.tanggal && /^\d{4}-\d{2}/.test(item.tanggal)) return item.tanggal.slice(0, 10);
  if (item.approved_at) return item.approved_at.slice(0, 10);
  return (item.created_at || '').slice(0, 10);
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
  const [selectedMonth, setSelectedMonth] = useState<number>(() => {
    const curM = now.getMonth() + 1;
    const curY = now.getFullYear();
    const curPrefix = `${curY}-${String(curM).padStart(2, '0')}`;
    const all = data.pengeluaran || [];
    if (all.some((p) => getEffectiveExpenseDate(p).startsWith(curPrefix)) || all.length === 0) {
      return curM;
    }
    const latest = all
      .map((p) => getEffectiveExpenseDate(p))
      .filter((d) => /^\d{4}-\d{2}/.test(d))
      .sort()
      .pop();
    return latest ? Number(latest.slice(5, 7)) || curM : curM;
  });
  const [selectedYear, setSelectedYear] = useState<number>(() => {
    const curM = now.getMonth() + 1;
    const curY = now.getFullYear();
    const curPrefix = `${curY}-${String(curM).padStart(2, '0')}`;
    const all = data.pengeluaran || [];
    if (all.some((p) => getEffectiveExpenseDate(p).startsWith(curPrefix)) || all.length === 0) {
      return curY;
    }
    const latest = all
      .map((p) => getEffectiveExpenseDate(p))
      .filter((d) => /^\d{4}-\d{2}/.test(d))
      .sort()
      .pop();
    return latest ? Number(latest.slice(0, 4)) || curY : curY;
  });
  const [periodScope, setPeriodScope] = useState<'MONTH' | 'ALL'>('MONTH');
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

  const periodExpenses = useMemo(() => {
    return (data.pengeluaran || [])
      .filter((item) => {
        if (periodScope === 'ALL') return true;
        return getEffectiveExpenseDate(item).startsWith(monthPrefix);
      })
      .sort((a, b) => {
        const keyA = a.tanggal || a.paid_at || a.approved_at || a.created_at || '';
        const keyB = b.tanggal || b.paid_at || b.approved_at || b.created_at || '';
        return keyB.localeCompare(keyA);
      });
  }, [data.pengeluaran, monthPrefix, periodScope]);

  // Hitung akurat total keseluruhan & total masing-masing 3 Divisi Pengeluaran PT SMSI (kecualikan Ditolak)
  const kpi = useMemo(() => {
    const valid = periodExpenses.filter((e) => e.status !== 'Ditolak');
    let total = 0;
    let jaringan = 0;
    let instalasi = 0;
    let kantor = 0;

    let countTotal = 0;
    let countJaringan = 0;
    let countInstalasi = 0;
    let countKantor = 0;

    valid.forEach((e) => {
      const val = Number(e.nominal) || 0;
      const div = classifyExpenseDivision(e.kategori, e.uraian, e.lokasi_proyek);
      total += val;
      countTotal += 1;
      if (div === 'instalasi') {
        instalasi += val;
        countInstalasi += 1;
      } else if (div === 'kantor') {
        kantor += val;
        countKantor += 1;
      } else {
        jaringan += val;
        countJaringan += 1;
      }
    });

    return {
      total,
      jaringan,
      instalasi,
      kantor,
      countTotal,
      countJaringan,
      countInstalasi,
      countKantor,
    };
  }, [periodExpenses]);

  const filteredLogs = useMemo(() => {
    if (activeCategory === 'semua') return periodExpenses;
    return periodExpenses.filter(
      (e) => classifyExpenseDivision(e.kategori, e.uraian, e.lokasi_proyek) === activeCategory
    );
  }, [periodExpenses, activeCategory]);

  const filteredTotal = useMemo(
    () =>
      filteredLogs
        .filter((e) => e.status !== 'Ditolak')
        .reduce((sum, e) => sum + (Number(e.nominal) || 0), 0),
    [filteredLogs]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      semua: periodExpenses.length,
      jaringan: 0,
      instalasi: 0,
      kantor: 0,
    };
    periodExpenses.forEach((e) => {
      const div = classifyExpenseDivision(e.kategori, e.uraian, e.lokasi_proyek);
      counts[div] += 1;
    });
    return counts;
  }, [periodExpenses]);

  const handlePrevMonth = () => {
    setPeriodScope('MONTH');
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    setPeriodScope('MONTH');
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const periodLabel =
    periodScope === 'ALL'
      ? 'Semua Periode'
      : `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;

  return (
    <div className="space-y-4">
      <FeatureHeader
        icon={FileText}
        title="Pengeluaran"
        subtitle="Rincian 3 Divisi Pengeluaran PT SMSI (Jaringan, Instalasi, Kantor & Aset) beserta total riil tersinkron otomatis dari Supabase."
        user={user}
      />

      {/* Toolbar Periode + Total Keseluruhan Periode */}
      <div className="dark-metallic-card rounded-2xl px-4 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="relative z-10 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Wallet className="h-4 w-4 text-slate-300 shrink-0" />
            <span className="font-semibold text-white">Total Pengeluaran ({periodLabel}):</span>
          </div>
          <span className="dark-metallic-number text-lg sm:text-xl font-extrabold font-mono-num tabular-nums">
            {formatRupiah(kpi.total)}
          </span>
          <span className="text-[11px] text-slate-400">
            ({kpi.countTotal} transaksi valid)
          </span>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          {headerActionSlot}
          <button
            type="button"
            onClick={() => setPeriodScope((p) => (p === 'ALL' ? 'MONTH' : 'ALL'))}
            className={`h-9 px-3.5 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap ${
              periodScope === 'ALL'
                ? 'btn-silver-neu-3d text-slate-950'
                : 'btn-neu text-slate-200'
            }`}
          >
            Semua Periode
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Bulan sebelumnya"
              className="btn-neu inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="dark-metallic-card rounded-xl px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap min-w-[130px] text-center">
              {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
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

      {/* Baris Atas: 3 Kartu .dark-metallic-card Rincian Divisi Pengeluaran PT SMSI */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {/* 1. Pengeluaran Jaringan */}
        <button
          type="button"
          onClick={() =>
            setActiveCategory((prev) => (prev === 'jaringan' ? 'semua' : 'jaringan'))
          }
          className={`dark-metallic-card rounded-2xl p-5 text-left flex flex-col justify-between gap-3 cursor-pointer transition-transform active:scale-[0.99] ${
            activeCategory === 'jaringan' ? 'ring-1 ring-sky-400/60' : ''
          }`}
        >
          <div className="relative z-10 flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
              {EXPENSE_DIVISION_META.jaringan.summaryTitle}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-sky-300">
              <Network className="h-4 w-4" />
            </span>
          </div>
          <div className="relative z-10 space-y-1.5">
            <p className="dark-metallic-number text-2xl sm:text-3xl font-bold tracking-tight font-mono-num tabular-nums leading-tight">
              {formatRupiah(kpi.jaringan)}
            </p>
            <p className="text-[11px] text-slate-300 font-semibold">
              {kpi.countJaringan} transaksi ·{' '}
              {kpi.total > 0 ? Math.round((kpi.jaringan / kpi.total) * 100) : 0}% dari total
            </p>
            <p className="text-[10.5px] text-slate-400 leading-relaxed">
              {EXPENSE_DIVISION_META.jaringan.subCategories}
            </p>
          </div>
        </button>

        {/* 2. Pengeluaran Instalasi */}
        <button
          type="button"
          onClick={() =>
            setActiveCategory((prev) => (prev === 'instalasi' ? 'semua' : 'instalasi'))
          }
          className={`dark-metallic-card rounded-2xl p-5 text-left flex flex-col justify-between gap-3 cursor-pointer transition-transform active:scale-[0.99] ${
            activeCategory === 'instalasi' ? 'ring-1 ring-amber-400/60' : ''
          }`}
        >
          <div className="relative z-10 flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
              {EXPENSE_DIVISION_META.instalasi.summaryTitle}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-amber-300">
              <Wrench className="h-4 w-4" />
            </span>
          </div>
          <div className="relative z-10 space-y-1.5">
            <p className="dark-metallic-number text-2xl sm:text-3xl font-bold tracking-tight font-mono-num tabular-nums leading-tight">
              {formatRupiah(kpi.instalasi)}
            </p>
            <p className="text-[11px] text-slate-300 font-semibold">
              {kpi.countInstalasi} transaksi ·{' '}
              {kpi.total > 0 ? Math.round((kpi.instalasi / kpi.total) * 100) : 0}% dari total
            </p>
            <p className="text-[10.5px] text-slate-400 leading-relaxed">
              {EXPENSE_DIVISION_META.instalasi.subCategories}
            </p>
          </div>
        </button>

        {/* 3. Pengeluaran Kantor & Aset */}
        <button
          type="button"
          onClick={() =>
            setActiveCategory((prev) => (prev === 'kantor' ? 'semua' : 'kantor'))
          }
          className={`dark-metallic-card rounded-2xl p-5 text-left flex flex-col justify-between gap-3 cursor-pointer transition-transform active:scale-[0.99] ${
            activeCategory === 'kantor' ? 'ring-1 ring-emerald-400/60' : ''
          }`}
        >
          <div className="relative z-10 flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
              {EXPENSE_DIVISION_META.kantor.summaryTitle}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-emerald-300">
              <Building2 className="h-4 w-4" />
            </span>
          </div>
          <div className="relative z-10 space-y-1.5">
            <p className="dark-metallic-number text-2xl sm:text-3xl font-bold tracking-tight font-mono-num tabular-nums leading-tight">
              {formatRupiah(kpi.kantor)}
            </p>
            <p className="text-[11px] text-slate-300 font-semibold">
              {kpi.countKantor} transaksi ·{' '}
              {kpi.total > 0 ? Math.round((kpi.kantor / kpi.total) * 100) : 0}% dari total
            </p>
            <p className="text-[10.5px] text-slate-400 leading-relaxed">
              {EXPENSE_DIVISION_META.kantor.subCategories}
            </p>
          </div>
        </button>
      </div>

      {extraTopContent}

      {/* Bagian Bawah: Pill Filter Cepat (Semua, Jaringan, Instalasi, Kantor) + Log Pengeluaran */}
      <div className="dark-metallic-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Receipt className="h-4 w-4 text-slate-300 shrink-0" />
            <h3 className="text-sm font-bold text-white tracking-wide">
              Log Detail Pengeluaran
            </h3>
            <span className="rounded-lg border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-slate-300 tabular-nums">
              {filteredLogs.length} item
            </span>
          </div>
          <div className="text-xs font-semibold text-slate-300">
            Subtotal Filter:{' '}
            <span className="dark-metallic-number font-extrabold font-mono-num tabular-nums">
              {formatRupiah(filteredTotal)}
            </span>
          </div>
        </div>

        {/* 4 Tombol Pill Filter Cepat (Semua, Jaringan, Instalasi, Kantor) */}
        <div className="relative z-10 flex flex-wrap items-center gap-2">
          {CATEGORY_PILLS.map((pill) => {
            const isActive = activeCategory === pill.id;
            const count = categoryCounts[pill.id];
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActiveCategory(pill.id)}
                className={`inline-flex items-center gap-1.5 !rounded-full px-4 py-2 text-xs font-extrabold transition-transform cursor-pointer active:scale-[0.98] ${
                  isActive
                    ? 'btn-silver-neu-3d text-slate-950'
                    : 'btn-neu text-slate-300 hover:text-white'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-mono-num tabular-nums ${
                    isActive ? 'bg-black/15 text-slate-950' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Daftar Log Pengeluaran */}
        {filteredLogs.length === 0 ? (
          <div className="relative z-10 rounded-xl border border-white/10 bg-black/30 px-5 py-10 text-center">
            <FileText className="mx-auto h-7 w-7 text-slate-500" />
            <p className="mt-2.5 text-sm font-semibold text-slate-200">
              Belum ada pengeluaran tercatat
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Tidak ditemukan data pengeluaran untuk {periodLabel} pada divisi ini.
            </p>
          </div>
        ) : (
          <>
            {/* Kartu Mobile 1 Kolom (grid-cols-1) */}
            <div className="relative z-10 md:hidden grid grid-cols-1 gap-3">
              {filteredLogs.map((item) => {
                const div = classifyExpenseDivision(
                  item.kategori,
                  item.uraian,
                  item.lokasi_proyek
                );
                const sumberRek = item.rekening_id
                  ? rekeningMap.get(item.rekening_id) || item.rekening_id
                  : 'Belum Dibayar';
                return (
                  <div key={item.id} className="dark-metallic-card p-4 space-y-2.5">
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="text-xs font-mono-num text-slate-300">
                        {formatTanggal(item.tanggal)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${DIVISION_BADGE[div]}`}
                        >
                          {EXPENSE_DIVISION_META[div].shortLabel}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${
                            STATUS_BADGE[item.status] ||
                            'border-white/15 bg-white/10 text-slate-200'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                    </div>

                    <div className="relative z-10 space-y-1">
                      <p className="text-sm font-bold text-white leading-snug">{item.uraian}</p>
                      <p className="text-[11px] text-slate-400">
                        {item.kategori} · {item.lokasi_proyek || '-'} · {sumberRek}
                      </p>
                    </div>

                    <div className="relative z-10 flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <span className="dark-metallic-number text-base font-extrabold font-mono-num tabular-nums">
                        {formatRupiah(Number(item.nominal) || 0)}
                      </span>
                      {showActionColumn && renderRowActions?.(item)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Tabel Desktop */}
            <div className="relative z-10 hidden md:block overflow-x-auto rounded-xl border border-white/10 bg-black/25">
              <table className="w-full min-w-[780px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-white/[0.03] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">Tanggal &amp; Jam</th>
                    <th className="px-4 py-3">Divisi / Kategori</th>
                    <th className="px-4 py-3">Keterangan / Keperluan Pengeluaran</th>
                    <th className="px-4 py-3">Sumber Rekening</th>
                    <th className="px-4 py-3 text-right">Nominal (Rp)</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    {showActionColumn && <th className="px-4 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {filteredLogs.map((item) => {
                    const div = classifyExpenseDivision(
                      item.kategori,
                      item.uraian,
                      item.lokasi_proyek
                    );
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
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[10px] font-extrabold ${DIVISION_BADGE[div]}`}
                            >
                              {EXPENSE_DIVISION_META[div].shortLabel}
                            </span>
                            {item.kategori.toLowerCase() !==
                              EXPENSE_DIVISION_META[div].shortLabel.toLowerCase() && (
                              <span className="text-[10px] text-slate-400">{item.kategori}</span>
                            )}
                          </div>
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
          </>
        )}
      </div>
    </div>
  );
};
