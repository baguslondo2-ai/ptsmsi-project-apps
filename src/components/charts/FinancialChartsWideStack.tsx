import React, { useMemo, useRef, useState } from 'react';
import { FileText, Filter, Receipt } from 'lucide-react';
import type { AppDataset } from '../../types';
import {
  buildRealtimeExpenseSlices,
  buildUnifiedExpenseLog,
  matchesExpenseCategory,
} from '../../utils/expenseCategory';
import { formatRupiah, formatTanggal, NAMA_BULAN } from '../../utils/format';
import {
  CandlestickCashChart,
  CashFlowLine3DChart,
  ExecutiveBar3DChart,
  ExpensePie3DChart,
  type CategorySlice,
} from './FinancialCharts3D';

interface FinancialChartsWideStackProps {
  data: AppDataset;
  bulan: number;
  tahun: number;
  totalSaldo: number;
  pengeluaranBulan: number;
  budgetDistributionSlices?: CategorySlice[];
  onNavigateProyek?: () => void;
  onNavigatePengeluaran?: () => void;
  selectedCategory?: string | null;
  onSelectCategory?: (category: string | null) => void;
  defaultPieScope?: 'MONTH' | 'ALL';
  showExpenseLog?: boolean;
}

function expenseStatusTone(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('dibayar') || s.includes('lunas') || s.includes('disetujui') || s.includes('tercatat')) {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
  }
  if (s.includes('tolak')) {
    return 'bg-rose-500/20 text-rose-300 border-rose-500/45';
  }
  return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
}

export const FinancialChartsWideStack: React.FC<FinancialChartsWideStackProps> = ({
  data,
  bulan,
  tahun,
  totalSaldo,
  pengeluaranBulan,
  budgetDistributionSlices,
  onNavigateProyek,
  onNavigatePengeluaran,
  selectedCategory: externalCategory,
  onSelectCategory: externalOnSelectCategory,
  defaultPieScope = 'MONTH',
  showExpenseLog = true,
}) => {
  const [internalCategory, setInternalCategory] = useState<string | null>(null);
  const [pieScope, setPieScope] = useState<'MONTH' | 'ALL'>(defaultPieScope);
  const logSectionRef = useRef<HTMLDivElement | null>(null);

  const selectedCategory =
    externalCategory !== undefined ? externalCategory : internalCategory;

  const setSelectedCategory = (cat: string | null) => {
    if (externalOnSelectCategory) externalOnSelectCategory(cat);
    else setInternalCategory(cat);
  };

  // Sinkron real-time langsung dari public.pengeluaran & public.arus_kas (tanpa data dummy)
  const unifiedLogs = useMemo(
    () => buildUnifiedExpenseLog(data, bulan, tahun, pieScope),
    [data, bulan, tahun, pieScope]
  );

  const pieSlices = useMemo(
    () => buildRealtimeExpenseSlices(data, bulan, tahun, pieScope),
    [data, bulan, tahun, pieScope]
  );

  const filteredLogs = useMemo(
    () => unifiedLogs.filter((row) => matchesExpenseCategory(row.kategori, selectedCategory)),
    [unifiedLogs, selectedCategory]
  );

  const filteredTotal = useMemo(
    () =>
      filteredLogs
        .filter((row) => row.status.toLowerCase() !== 'ditolak')
        .reduce((sum, row) => sum + row.nominal, 0),
    [filteredLogs]
  );

  const scrollToLog = () => {
    logSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="w-full grid grid-cols-1 gap-5">
      {/* Baris 1: 3D Exploded Pie Chart — Lebar Penuh dengan L-Shaped Callout Kiri & Kanan */}
      <ExpensePie3DChart
        slices={pieSlices}
        budgetSlices={budgetDistributionSlices}
        bulan={bulan}
        tahun={tahun}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        pieScope={pieScope}
        onChangePieScope={(next) => {
          setPieScope(next);
          setSelectedCategory(null);
        }}
        onScrollToLog={showExpenseLog ? scrollToLog : undefined}
      />

      {/* Baris 2: Diagram Batang 3D — Perbandingan Anggaran & Realisasi Keuangan */}
      <ExecutiveBar3DChart
        data={data}
        bulan={bulan}
        tahun={tahun}
        totalSaldo={totalSaldo}
        pengeluaranBulan={pengeluaranBulan}
        onNavigateProyek={onNavigateProyek}
      />

      {/* Baris 3: Line Chart 3D — Tren Kas Masuk vs Keluar */}
      <CashFlowLine3DChart data={data} bulan={bulan} tahun={tahun} />

      {/* Baris 4: Candlestick Pergerakan Saldo Kas Perusahaan (MT5 Terminal) */}
      <CandlestickCashChart data={data} bulan={bulan} tahun={tahun} />

      {/* Log Pengeluaran Real-Time (Otomatis Terfilter saat Irisan 3D Pie Chart Diklik/Di-tap) */}
      {showExpenseLog && (
        <div
          id="log-pengeluaran-filtered"
          ref={logSectionRef}
          className="w-full dark-metallic-card !rounded-[32px] p-5 sm:p-6 scroll-mt-6"
        >
          <div className="relative z-10 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-400/15">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#16181E] text-[#F8FAFC] border border-slate-300/35 flex items-center justify-center shrink-0 shadow-[0_5px_12px_-3px_rgba(0,0,0,0.6)]">
                  <Receipt className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold text-[#F8FAFC] flex flex-wrap items-center gap-2">
                    <span>Log Pengeluaran</span>
                    {selectedCategory && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white/15 border border-white/40 text-xs font-extrabold text-white">
                        <Filter className="w-3 h-3 shrink-0" />
                        <span>{selectedCategory}</span>
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    {selectedCategory
                      ? `Filter kategori aktif: ${selectedCategory} · ${filteredLogs.length} transaksi · Subtotal ${formatRupiah(filteredTotal)}`
                      : `${pieScope === 'ALL' ? 'Semua Periode' : `${NAMA_BULAN[bulan - 1]} ${tahun}`} · ${filteredLogs.length} transaksi · Total ${formatRupiah(filteredTotal)} (public.pengeluaran & public.arus_kas)`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    className="btn-silver-neu-3d min-h-[38px] px-4 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    Tampilkan Semua Kategori
                  </button>
                )}
                {onNavigatePengeluaran && (
                  <button
                    type="button"
                    onClick={onNavigatePengeluaran}
                    className={`${selectedCategory ? 'btn-neu' : 'btn-silver-neu-3d'} min-h-[38px] px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap`}
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span>Kelola Pengeluaran</span>
                  </button>
                )}
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="neu-inset rounded-2xl p-8 text-center space-y-2">
                <p className="text-xs text-[#94A3B8]">
                  {selectedCategory
                    ? `Tidak ada transaksi pengeluaran untuk kategori "${selectedCategory}" pada periode ini.`
                    : `Belum ada transaksi pengeluaran pada ${pieScope === 'ALL' ? 'database Supabase' : `${NAMA_BULAN[bulan - 1]} ${tahun}`}.`}
                </p>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    className="btn-silver-neu-3d min-h-[34px] px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
                  >
                    Tampilkan Semua Kategori
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile Cards (HP RAM 4GB Friendly) */}
                <div className="md:hidden grid grid-cols-1 gap-3 max-h-[420px] overflow-y-auto pr-0.5">
                  {filteredLogs.slice(0, 40).map((row) => (
                    <div
                      key={row.id}
                      className="neu-inset rounded-2xl p-3.5 space-y-2 border border-slate-400/15"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono-num text-[#94A3B8]">
                          {formatTanggal(row.tanggal)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${expenseStatusTone(row.status)}`}
                        >
                          {row.status}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#F8FAFC]">{row.uraian}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCategory(
                              selectedCategory === row.kategori ? null : row.kategori
                            )
                          }
                          className="px-2 py-0.5 rounded-md bg-white/[0.07] border border-slate-300/25 font-bold text-[#E2E8F0] cursor-pointer"
                        >
                          {row.kategori}
                        </button>
                        <span className="truncate">{row.lokasi}</span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-400/15">
                        <span className="text-[10px] text-[#94A3B8]">
                          {row.pengaju} · {row.source === 'pengeluaran' ? 'Pengeluaran' : 'Arus Kas'}
                        </span>
                        <span className="text-sm font-bold dark-metallic-number font-mono-num">
                          {formatRupiah(row.nominal)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Wide Table */}
                <div className="hidden md:block overflow-x-auto max-h-[420px] overflow-y-auto neu-inset rounded-2xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 bg-[#10131A] z-10">
                      <tr className="border-b border-slate-400/20 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                        <th className="py-3 px-4 font-extrabold">Tanggal</th>
                        <th className="py-3 px-4 font-extrabold">Uraian &amp; Lokasi</th>
                        <th className="py-3 px-4 font-extrabold">Kategori</th>
                        <th className="py-3 px-4 font-extrabold">Pengaju / Sumber</th>
                        <th className="py-3 px-4 font-extrabold text-right">Nominal</th>
                        <th className="py-3 px-4 font-extrabold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-400/15">
                      {filteredLogs.slice(0, 60).map((row) => {
                        const isCatMatch =
                          selectedCategory !== null &&
                          matchesExpenseCategory(row.kategori, selectedCategory);
                        return (
                          <tr
                            key={row.id}
                            className={`transition-colors ${
                              isCatMatch ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="py-3 px-4 font-mono-num text-[#CBD5E1] whitespace-nowrap">
                              {formatTanggal(row.tanggal)}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-bold text-[#F8FAFC]">{row.uraian}</p>
                              <p className="text-[11px] text-[#94A3B8]">{row.lokasi}</p>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedCategory(
                                    selectedCategory === row.kategori ? null : row.kategori
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                                  isCatMatch
                                    ? 'bg-white/20 border-white text-white'
                                    : 'bg-white/[0.05] border-slate-400/25 text-[#E2E8F0] hover:bg-white/10'
                                }`}
                              >
                                {row.kategori}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-[#CBD5E1] whitespace-nowrap">
                              <span>{row.pengaju}</span>
                              <span className="block text-[10px] text-[#94A3B8]">
                                {row.source === 'pengeluaran' ? 'public.pengeluaran' : 'public.arus_kas'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono-num font-bold dark-metallic-number whitespace-nowrap">
                              {formatRupiah(row.nominal)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-md text-[10px] font-extrabold border ${expenseStatusTone(row.status)}`}
                              >
                                {row.status}
                              </span>
                            </td>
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
      )}
    </div>
  );
};
