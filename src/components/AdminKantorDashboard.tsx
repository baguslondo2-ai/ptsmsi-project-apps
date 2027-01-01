import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Package,
  Printer,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import type { AppDataset, ModuleId, UserProfile } from '../types';
import {
  ADMIN_PERIOD_LABELS,
  ADMIN_TAB_LABELS,
  buildAdminReportDataset,
  exportAdminKantorExcel,
  exportAdminKantorPdf,
  exportAdminKantorWord,
  exportPersiapanKeberangkatanExcel,
  exportPersiapanKeberangkatanPdf,
  exportPersiapanKeberangkatanWord,
  getProyekProgres,
  type AdminPeriod,
  type AdminTab,
} from '../utils/adminKantorReport';
import { getTodayWibDateStr } from '../utils/dailyRole';
import { matchesExpenseCategory } from '../utils/expenseCategory';
import { formatJamWib, formatRupiah, formatTanggal } from '../utils/format';
import { BentoCard, BentoContainer } from './BentoMotion';
import { FinancialChartsWideStack } from './charts/FinancialChartsWideStack';
import { CompletedJobsLogSection } from './CompletedJobsLogSection';
import { ExcelImportModalButton } from './ExcelImportModalButton';
import { FeatureHeader } from './FeatureHeader';
import { PersiapanKeberangkatanFeedCard } from './PersiapanKeberangkatanFeedCard';
import { SuratJalanPdfFeedCard } from './SuratJalanPdfFeedCard';

interface AdminKantorDashboardProps {
  data: AppDataset;
  user: UserProfile;
  token?: string;
  onRefresh?: () => Promise<void>;
  onNavigate: (mod: ModuleId) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const PERIOD_OPTIONS: AdminPeriod[] = ['HARI_INI', 'MINGGU_INI', 'BULAN_INI', 'SEMUA'];
const TAB_OPTIONS: AdminTab[] = [
  'SEMUA',
  'PROYEK',
  'PENGELUARAN',
  'PENGAJUAN',
  'GUDANG',
  'TIM_ABSENSI',
  'ARMADA',
];

function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (
    s.includes('lunas') ||
    s.includes('selesai') ||
    s.includes('baik') ||
    s.includes('disetujui') ||
    s.includes('dibayar') ||
    s.includes('tepat waktu') ||
    s.includes('normal') ||
    s.includes('dibeli') ||
    s.includes('berjalan')
  ) {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
  }
  if (
    s.includes('menunggu') ||
    s.includes('diajukan') ||
    s.includes('sedang dipakai') ||
    s.includes('terlambat') ||
    s.includes('keluar') ||
    s.includes('perlu') ||
    s.includes('mendesak')
  ) {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
  }
  if (
    s.includes('tolak') ||
    s.includes('rusak') ||
    s.includes('kritis') ||
    s.includes('hilang')
  ) {
    return 'bg-rose-500/20 text-rose-300 border-rose-500/45';
  }
  return 'bg-white/[0.06] text-[#CBD5E1] border-slate-400/25';
}

export const AdminKantorDashboard: React.FC<AdminKantorDashboardProps> = ({
  data,
  user,
  token,
  onRefresh,
  onNavigate,
  onNotify,
}) => {
  const todayWib = useMemo(() => getTodayWibDateStr(), []);
  const [period, setPeriod] = useState<AdminPeriod>('BULAN_INI');
  const [activeTab, setActiveTab] = useState<AdminTab>('SEMUA');
  const [selectedExpenseCategory, setSelectedExpenseCategory] = useState<string | null>(null);

  const nowDate = useMemo(() => new Date(), []);
  const chartBulan = nowDate.getMonth() + 1;
  const chartTahun = nowDate.getFullYear();

  const report = useMemo(
    () => buildAdminReportDataset(data, period, todayWib),
    [data, period, todayWib]
  );

  const filteredTabPengeluaran = useMemo(
    () =>
      report.pengeluaranList.filter((e) =>
        matchesExpenseCategory(e.kategori || 'Lain-lain', selectedExpenseCategory)
      ),
    [report.pengeluaranList, selectedExpenseCategory]
  );

  const handlePrintPdf = () => {
    exportAdminKantorPdf(report, activeTab, user.nama_lengkap);
    onNotify?.(
      `PDF resmi ${ADMIN_TAB_LABELS[activeTab]} (${report.periodLabel}) berhasil diunduh.`
    );
  };

  const handleExportExcel = (format: 'xlsx' | 'xls' | 'csv') => {
    exportAdminKantorExcel(report, activeTab, format);
    onNotify?.(
      `File .${format.toUpperCase()} ${ADMIN_TAB_LABELS[activeTab]} (${report.periodLabel}) berhasil diunduh.`
    );
  };

  const handleExportWord = () => {
    exportAdminKantorWord(report, activeTab, user.nama_lengkap);
    onNotify?.(
      `Dokumen Word ${ADMIN_TAB_LABELS[activeTab]} (${report.periodLabel}) berhasil diunduh.`
    );
  };

  const kpiCards = [
    {
      label: 'Rekap Proyek Aktif',
      value: formatRupiah(report.totalNilaiKontrak),
      subtitle: `${report.proyekList.length} proyek · rata-rata progres fisik ${report.avgProgresFisik}%`,
      icon: Briefcase,
      accent: 'text-sky-400',
      targetTab: 'PROYEK' as AdminTab,
    },
    {
      label: 'Rekap Pengeluaran & Kas',
      value: formatRupiah(report.totalPengeluaran),
      subtitle: `Sisa saldo kas: ${formatRupiah(report.sisaSaldoKas)}`,
      icon: Wallet,
      accent: 'text-amber-400',
      targetTab: 'PENGELUARAN' as AdminTab,
    },
    {
      label: 'Status Pengajuan Divisi',
      value: `${report.pengajuanMenungguCount} / ${report.pengajuanDisetujuiCount}`,
      subtitle: `${report.pengajuanMenungguCount} menunggu ACC · ${report.pengajuanDisetujuiCount} disetujui`,
      icon: ClipboardList,
      accent: report.pengajuanMenungguCount > 0 ? 'text-amber-400' : 'text-emerald-400',
      targetTab: 'PENGAJUAN' as AdminTab,
    },
    {
      label: 'Rekap Gudang & Material',
      value: `${report.totalStokMaterial.toLocaleString('id-ID')} Unit`,
      subtitle: `${report.alatTersediaCount} alat tersedia · ${report.alatKeluarLapanganCount} keluar di lapangan`,
      icon: Package,
      accent: 'text-sky-400',
      targetTab: 'GUDANG' as AdminTab,
    },
    {
      label: 'Rekap Tim & Absensi',
      value: `${report.hadirHariIniCount} Hadir`,
      subtitle: `${report.terlambatHariIniCount} terlambat · ${report.timBerangkatCount} tim berangkat hari ini`,
      icon: Users,
      accent: 'text-emerald-400',
      targetTab: 'TIM_ABSENSI' as AdminTab,
    },
    {
      label: 'Rekap Armada & Pemakaian',
      value: `${report.armadaList.length} Unit`,
      subtitle: `${report.armadaDipakaiHariIniCount} dipakai hari ini · ${report.armadaAlertH7Count} peringatan H-7`,
      icon: Truck,
      accent: report.armadaAlertH7Count > 0 ? 'text-rose-400' : 'text-emerald-400',
      targetTab: 'ARMADA' as AdminTab,
    },
  ];

  const renderEmpty = (text: string) => (
    <div className="relative z-10 neu-inset rounded-2xl p-8 text-center text-xs text-[#94A3B8]">
      {text}
    </div>
  );

  return (
    <BentoContainer className="space-y-5">
      {/* Feature Header */}
      <BentoCard>
        <FeatureHeader
          icon={FileText}
          title="Pusat Laporan Admin Kantor"
          subtitle={`Rekapitulasi real-time lintas 6 divisi PT SMSI · Periode aktif: ${report.periodLabel} · Tab: ${ADMIN_TAB_LABELS[activeTab]}`}
          user={user}
        />
      </BentoCard>

      {/* Toolbar Pemilihan Periode & Tombol Cetak PDF / Export Excel 1-Klik */}
      <BentoCard>
        <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Tombol Periode 1-Klik */}
            <div className="space-y-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] block">
                Periode Laporan Cepat (1-Klik)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {PERIOD_OPTIONS.map((opt) => {
                  const active = period === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setPeriod(opt)}
                      className={`min-h-[38px] px-3.5 py-2 !rounded-full text-xs font-extrabold cursor-pointer ${
                        active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {ADMIN_PERIOD_LABELS[opt]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tombol Putih 3D Import & Ekspor Laporan */}
            <div className="flex flex-wrap items-center gap-2">
              <ExcelImportModalButton
                user={user}
                token={token}
                onRefresh={onRefresh}
                onNotify={onNotify}
                className="!rounded-full"
              />
              <button
                type="button"
                onClick={handlePrintPdf}
                className="btn-silver-neu-3d min-h-[42px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>Cetak / Unduh PDF</span>
              </button>

              <button
                type="button"
                onClick={handleExportWord}
                className="btn-silver-neu-3d min-h-[42px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>Export Word (.doc / .docx)</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportExcel('xlsx')}
                className="btn-silver-neu-3d min-h-[42px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Export Excel (.xlsx)</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportExcel('xls')}
                className="btn-silver-neu-3d min-h-[42px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Export Excel Legacy (.xls)</span>
              </button>
            </div>
          </div>
        </div>
      </BentoCard>

      {/* Baris Atas — 6 Kartu Ringkasan Lintas Divisi (grid-cols-1 di HP) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isSelected = activeTab === card.targetTab;
          return (
            <BentoCard key={card.label}>
              <button
                type="button"
                onClick={() => setActiveTab(card.targetTab)}
                className={`dark-metallic-card p-5 w-full h-full text-left flex flex-col justify-between gap-3 cursor-pointer transition-transform active:scale-[0.99] ${
                  isSelected ? 'ring-1 ring-slate-200/70' : ''
                }`}
              >
                <div className="relative z-10 flex items-start justify-between gap-2 w-full">
                  <span className="text-xs font-semibold text-[#94A3B8]">
                    {card.label}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-slate-400/20 flex items-center justify-center shrink-0">
                    <Icon className={`w-4 h-4 ${card.accent}`} />
                  </div>
                </div>
                <div className="relative z-10 space-y-1.5">
                  <p className="text-2xl sm:text-3xl font-bold tracking-tight dark-metallic-number font-mono-num break-words">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] leading-snug">
                    {card.subtitle}
                  </p>
                </div>
              </button>
            </BentoCard>
          );
        })}
      </div>

      {/* Visualisasi 4 Grafik Persegi Panjang Lebar (1 Grafik per Baris) + Filter Log Pengeluaran */}
      <FinancialChartsWideStack
        data={data}
        bulan={chartBulan}
        tahun={chartTahun}
        totalSaldo={report.sisaSaldoKas}
        pengeluaranBulan={report.totalPengeluaran}
        defaultPieScope={period === 'SEMUA' ? 'ALL' : 'MONTH'}
        selectedCategory={selectedExpenseCategory}
        onSelectCategory={setSelectedExpenseCategory}
        onNavigateProyek={() => onNavigate('proyek')}
        onNavigatePengeluaran={() => onNavigate('pengeluaran')}
      />

      {/* Navigasi 7 Pill Tab Rekap Terpadu 6 Divisi */}
      <BentoCard>
        <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
          <div className="relative z-10 flex flex-wrap items-center gap-2">
            {TAB_OPTIONS.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`min-h-[38px] px-3.5 py-2 !rounded-full text-xs font-extrabold cursor-pointer ${
                    active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {ADMIN_TAB_LABELS[tab]}
                </button>
              );
            })}
          </div>
        </div>
      </BentoCard>

      {/* Isi Tab: Semua Divisi (Ringkasan) */}
      {activeTab === 'SEMUA' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[
            {
              title: '1. Penambahan Pekerjaan',
              mod: 'proyek' as ModuleId,
              tab: 'PROYEK' as AdminTab,
              stats: [
                { k: 'Total Proyek', v: `${report.proyekList.length} Proyek` },
                { k: 'Total Nilai Kontrak', v: formatRupiah(report.totalNilaiKontrak) },
                { k: 'Dana Terpakai', v: formatRupiah(report.totalDanaTerpakai) },
                { k: 'Rata-rata Progres', v: `${report.avgProgresFisik}%` },
              ],
            },
            {
              title: '2. Pengeluaran & Kas',
              mod: 'pengeluaran' as ModuleId,
              tab: 'PENGELUARAN' as AdminTab,
              stats: [
                { k: 'Transaksi Periode', v: `${report.pengeluaranList.length} Entri` },
                { k: 'Total Pengeluaran', v: formatRupiah(report.totalPengeluaran) },
                { k: 'Sisa Saldo Kas', v: formatRupiah(report.sisaSaldoKas) },
                { k: 'Periode', v: report.periodLabel },
              ],
            },
            {
              title: '3. Pengajuan Divisi',
              mod: 'gudang_pengajuan' as ModuleId,
              tab: 'PENGAJUAN' as AdminTab,
              stats: [
                { k: 'Menunggu ACC', v: `${report.pengajuanMenungguCount} Item` },
                { k: 'Sudah Disetujui', v: `${report.pengajuanDisetujuiCount} Item` },
                { k: 'Pengajuan Alat/Servis', v: `${report.pengajuanAlatList.length} Baris` },
                { k: 'Total Estimasi', v: formatRupiah(report.totalEstimasiPengajuan) },
              ],
            },
            {
              title: '4. Gudang & Fasilitas',
              mod: 'material' as ModuleId,
              tab: 'GUDANG' as AdminTab,
              stats: [
                { k: 'Total Stok Material', v: `${report.totalStokMaterial.toLocaleString('id-ID')} Unit` },
                { k: 'Jenis Material', v: `${report.materialList.length} Item` },
                { k: 'Alat Kondisi Baik', v: `${report.alatTersediaCount} Unit` },
                { k: 'Sedang Keluar', v: `${report.alatKeluarLapanganCount} Unit` },
              ],
            },
            {
              title: '5. Tim & Absensi',
              mod: 'rotasi_mandor' as ModuleId,
              tab: 'TIM_ABSENSI' as AdminTab,
              stats: [
                { k: 'Hadir Hari Ini', v: `${report.hadirHariIniCount} Orang` },
                { k: 'Terlambat Hari Ini', v: `${report.terlambatHariIniCount} Orang` },
                { k: 'Tim Berangkat Hari Ini', v: `${report.timBerangkatCount} Tim` },
                { k: 'Total Log Absensi', v: `${report.absensiList.length} Baris` },
              ],
            },
            {
              title: '6. Armada & Log Pemakaian',
              mod: 'driver_armada' as ModuleId,
              tab: 'ARMADA' as AdminTab,
              stats: [
                { k: 'Total Armada', v: `${report.armadaList.length} Unit` },
                { k: 'Dipakai Hari Ini', v: `${report.armadaDipakaiHariIniCount} Unit` },
                { k: 'Peringatan H-7 / Crane', v: `${report.armadaAlertH7Count} Unit` },
                { k: 'Biaya Servis Periode', v: formatRupiah(report.totalBiayaServis) },
              ],
            },
          ].map((sec) => (
            <BentoCard key={sec.title}>
              <div className="dark-metallic-card p-4 sm:p-5 h-full space-y-3.5">
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
                  <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                    {sec.title}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab(sec.tab)}
                      className="btn-silver-neu-3d px-3 py-1 !rounded-full text-[10px] font-extrabold cursor-pointer"
                    >
                      Lihat Tabel
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate(sec.mod)}
                      className="btn-neu px-3 py-1 !rounded-full text-[10px] font-bold cursor-pointer text-[#CBD5E1]"
                    >
                      Buka Modul
                    </button>
                  </div>
                </div>
                <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {sec.stats.map((st) => (
                    <div key={st.k} className="neu-inset p-3 space-y-0.5">
                      <p className="text-[10px] text-[#94A3B8] font-semibold">{st.k}</p>
                      <p className="text-sm font-bold dark-metallic-number font-mono-num">
                        {st.v}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </BentoCard>
          ))}
        </div>
      )}

      {activeTab === 'SEMUA' && (
        <CompletedJobsLogSection data={data} user={user} onNotify={onNotify} />
      )}

      {/* TAB 1: PROYEK */}
      {activeTab === 'PROYEK' && (
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                  1. Rekap Penambahan Pekerjaan
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  {report.proyekList.length} proyek · Total kontrak{' '}
                  {formatRupiah(report.totalNilaiKontrak)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('proyek')}
                className="btn-silver-neu-3d px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer"
              >
                Kelola Proyek
              </button>
            </div>
            {report.proyekList.length === 0 ? (
              renderEmpty('Belum ada data proyek pada periode ini.')
            ) : (
              <>
                <div className="relative z-10 md:hidden grid grid-cols-1 gap-3">
                  {report.proyekList.map((p) => (
                    <div key={p.id} className="dark-metallic-card p-4 space-y-2">
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <span className="text-xs font-mono-num font-bold text-sky-400">
                          {p.kode_proyek}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(p.status)}`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <p className="relative z-10 text-sm font-extrabold text-[#F8FAFC]">
                        {p.nama_proyek}
                      </p>
                      <p className="relative z-10 text-[11px] text-[#94A3B8]">
                        {p.klien} · {p.lokasi}
                      </p>
                      <div className="relative z-10 flex items-center justify-between pt-2 border-t border-slate-400/15">
                        <span className="text-sm font-bold dark-metallic-number font-mono-num">
                          {formatRupiah(p.nilai_kontrak)}
                        </span>
                        <span className="text-xs font-extrabold text-emerald-300 font-mono-num">
                          {getProyekProgres(p)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="relative z-10 hidden md:block overflow-x-auto neu-inset rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-400/20 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                        <th className="py-3 px-4 font-extrabold">Kode</th>
                        <th className="py-3 px-4 font-extrabold">Nama Proyek &amp; Klien</th>
                        <th className="py-3 px-4 font-extrabold text-right">Nilai Kontrak</th>
                        <th className="py-3 px-4 font-extrabold text-right">Dana Terpakai</th>
                        <th className="py-3 px-4 font-extrabold text-right">Progres</th>
                        <th className="py-3 px-4 font-extrabold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-400/15">
                      {report.proyekList.map((p) => (
                        <tr key={p.id} className="hover:bg-white/[0.03]">
                          <td className="py-3 px-4 font-mono-num font-bold text-sky-400 whitespace-nowrap">
                            {p.kode_proyek}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-[#F8FAFC]">{p.nama_proyek}</p>
                            <p className="text-[11px] text-[#94A3B8]">
                              {p.klien} · {p.lokasi}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold dark-metallic-number whitespace-nowrap">
                            {formatRupiah(p.nilai_kontrak)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-[#CBD5E1] whitespace-nowrap">
                            {formatRupiah(p.dana_terpakai)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-extrabold text-emerald-300 whitespace-nowrap">
                            {getProyekProgres(p)}%
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(p.status)}`}
                            >
                              {p.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </BentoCard>
      )}

      {activeTab === 'PROYEK' && (
        <CompletedJobsLogSection data={data} user={user} onNotify={onNotify} />
      )}

      {/* TAB 2: PENGELUARAN */}
      {activeTab === 'PENGELUARAN' && (
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                  2. Rekap Pengeluaran ({report.periodLabel})
                  {selectedExpenseCategory ? ` · Filter: ${selectedExpenseCategory}` : ''}
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  Total: {formatRupiah(report.totalPengeluaran)} · Sisa Kas:{' '}
                  {formatRupiah(report.sisaSaldoKas)}
                  {selectedExpenseCategory
                    ? ` · Menampilkan ${filteredTabPengeluaran.length} dari ${report.pengeluaranList.length} transaksi`
                    : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedExpenseCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedExpenseCategory(null)}
                    className="btn-silver-neu-3d px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer"
                  >
                    Tampilkan Semua Kategori
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('pengeluaran')}
                  className="btn-silver-neu-3d px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer"
                >
                  Kelola Pengeluaran
                </button>
              </div>
            </div>
            {filteredTabPengeluaran.length === 0 ? (
              renderEmpty(
                selectedExpenseCategory
                  ? `Belum ada pengeluaran kategori "${selectedExpenseCategory}" pada periode ini.`
                  : 'Belum ada data pengeluaran pada periode ini.'
              )
            ) : (
              <>
                <div className="relative z-10 md:hidden grid grid-cols-1 gap-3">
                  {filteredTabPengeluaran.map((e) => (
                    <div key={e.id} className="dark-metallic-card p-4 space-y-2">
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <span className="text-xs font-mono-num text-[#94A3B8]">
                          {formatTanggal(e.tanggal)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(e.status)}`}
                        >
                          {e.status}
                        </span>
                      </div>
                      <p className="relative z-10 text-sm font-bold text-[#F8FAFC]">
                        {e.uraian}
                      </p>
                      <p className="relative z-10 text-[11px] text-[#94A3B8]">
                        {e.kategori} · {e.lokasi_proyek || '-'}
                      </p>
                      <p className="relative z-10 text-base font-bold dark-metallic-number font-mono-num pt-1 border-t border-slate-400/15">
                        {formatRupiah(e.nominal)}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="relative z-10 hidden md:block overflow-x-auto neu-inset rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-400/20 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                        <th className="py-3 px-4 font-extrabold">Tanggal</th>
                        <th className="py-3 px-4 font-extrabold">Uraian &amp; Lokasi</th>
                        <th className="py-3 px-4 font-extrabold">Kategori</th>
                        <th className="py-3 px-4 font-extrabold">Pengaju</th>
                        <th className="py-3 px-4 font-extrabold text-right">Nominal</th>
                        <th className="py-3 px-4 font-extrabold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-400/15">
                      {filteredTabPengeluaran.map((e) => (
                        <tr key={e.id} className="hover:bg-white/[0.03]">
                          <td className="py-3 px-4 font-mono-num text-[#CBD5E1] whitespace-nowrap">
                            {formatTanggal(e.tanggal)}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-[#F8FAFC]">{e.uraian}</p>
                            <p className="text-[11px] text-[#94A3B8]">
                              {e.lokasi_proyek || '-'}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-[#CBD5E1]">{e.kategori}</td>
                          <td className="py-3 px-4 text-[#CBD5E1]">{e.created_by_name}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold dark-metallic-number whitespace-nowrap">
                            {formatRupiah(e.nominal)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(e.status)}`}
                            >
                              {e.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </BentoCard>
      )}

      {/* TAB 3: PENGAJUAN */}
      {activeTab === 'PENGAJUAN' && (
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                  3. Rekap Pengajuan Alat, Servis &amp; Armada
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  Menunggu ACC: {report.pengajuanMenungguCount} · Disetujui:{' '}
                  {report.pengajuanDisetujuiCount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('gudang_pengajuan')}
                className="btn-silver-neu-3d px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer"
              >
                Kelola Pengajuan
              </button>
            </div>
            {report.pengajuanAlatList.length === 0 ? (
              renderEmpty('Belum ada pengajuan alat/servis pada periode ini.')
            ) : (
              <>
                <div className="relative z-10 md:hidden grid grid-cols-1 gap-3">
                  {report.pengajuanAlatList.map((a) => (
                    <div key={a.id} className="dark-metallic-card p-4 space-y-2">
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <span className="text-xs font-mono-num font-bold text-sky-400">
                          {a.kode_pengajuan}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(a.status)}`}
                        >
                          {a.status}
                        </span>
                      </div>
                      <p className="relative z-10 text-sm font-bold text-[#F8FAFC]">
                        {a.nama_alat}
                      </p>
                      <p className="relative z-10 text-[11px] text-[#94A3B8]">
                        {a.qty} {a.satuan} · Pengaju: {a.diajukan_oleh}
                      </p>
                      <p className="relative z-10 text-base font-bold dark-metallic-number font-mono-num pt-1 border-t border-slate-400/15">
                        {formatRupiah(a.total_estimasi)}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="relative z-10 hidden md:block overflow-x-auto neu-inset rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-400/20 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                        <th className="py-3 px-4 font-extrabold">Kode</th>
                        <th className="py-3 px-4 font-extrabold">Nama Alat / Servis</th>
                        <th className="py-3 px-4 font-extrabold text-right">Qty</th>
                        <th className="py-3 px-4 font-extrabold">Pengaju</th>
                        <th className="py-3 px-4 font-extrabold text-right">Estimasi</th>
                        <th className="py-3 px-4 font-extrabold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-400/15">
                      {report.pengajuanAlatList.map((a) => (
                        <tr key={a.id} className="hover:bg-white/[0.03]">
                          <td className="py-3 px-4 font-mono-num font-bold text-sky-400 whitespace-nowrap">
                            {a.kode_pengajuan}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-[#F8FAFC]">{a.nama_alat}</p>
                            <p className="text-[11px] text-[#94A3B8]">
                              {a.kategori} · {a.proyek_terkait || '-'}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-[#CBD5E1] whitespace-nowrap">
                            {a.qty} {a.satuan}
                          </td>
                          <td className="py-3 px-4 text-[#CBD5E1]">{a.diajukan_oleh}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold dark-metallic-number whitespace-nowrap">
                            {formatRupiah(a.total_estimasi)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(a.status)}`}
                            >
                              {a.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </BentoCard>
      )}

      {/* TAB 4: GUDANG & FASILITAS */}
      {activeTab === 'GUDANG' && (
        <div className="space-y-4">
          <BentoCard>
            <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                    4. Rekap Stok Material Jaringan
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    Total stok: {report.totalStokMaterial.toLocaleString('id-ID')} unit ·
                    Alat tersedia: {report.alatTersediaCount} · Keluar di lapangan:{' '}
                    {report.alatKeluarLapanganCount}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('material')}
                  className="btn-silver-neu-3d px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer"
                >
                  Kelola Gudang
                </button>
              </div>
              {report.materialList.length === 0 ? (
                renderEmpty('Belum ada data material terdaftar.')
              ) : (
                <>
                  <div className="relative z-10 md:hidden grid grid-cols-1 gap-3">
                    {report.materialList.map((m) => (
                      <div key={m.id} className="dark-metallic-card p-4 space-y-1.5">
                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <span className="text-xs font-mono-num text-sky-400 font-bold">
                            {m.kode_material}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              m.stok_saat_ini <= m.stok_minimum
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/45'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            }`}
                          >
                            {m.stok_saat_ini <= m.stok_minimum ? 'Menipis' : 'Aman'}
                          </span>
                        </div>
                        <p className="relative z-10 text-sm font-bold text-[#F8FAFC]">
                          {m.nama_material}
                        </p>
                        <div className="relative z-10 flex items-center justify-between text-xs pt-1 border-t border-slate-400/15">
                          <span className="font-mono-num font-bold dark-metallic-number">
                            {m.stok_saat_ini} {m.satuan}
                          </span>
                          <span className="text-[#94A3B8]">{m.lokasi_gudang || '-'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="relative z-10 hidden md:block overflow-x-auto neu-inset rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-400/20 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                          <th className="py-3 px-4 font-extrabold">Kode</th>
                          <th className="py-3 px-4 font-extrabold">Nama Material</th>
                          <th className="py-3 px-4 font-extrabold">Lokasi Gudang</th>
                          <th className="py-3 px-4 font-extrabold text-right">Stok</th>
                          <th className="py-3 px-4 font-extrabold text-right">Min</th>
                          <th className="py-3 px-4 font-extrabold text-right">Harga Satuan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-400/15">
                        {report.materialList.map((m) => (
                          <tr key={m.id} className="hover:bg-white/[0.03]">
                            <td className="py-3 px-4 font-mono-num font-bold text-sky-400 whitespace-nowrap">
                              {m.kode_material}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#F8FAFC]">
                              {m.nama_material}
                            </td>
                            <td className="py-3 px-4 text-[#CBD5E1]">
                              {m.lokasi_gudang || '-'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-num font-bold dark-metallic-number whitespace-nowrap">
                              {m.stok_saat_ini} {m.satuan}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-num text-[#94A3B8] whitespace-nowrap">
                              {m.stok_minimum}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-num text-[#CBD5E1] whitespace-nowrap">
                              {formatRupiah(m.harga_satuan_terakhir)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </BentoCard>
        </div>
      )}

      {/* TAB 5: TIM & ABSENSI */}
      {activeTab === 'TIM_ABSENSI' && (
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                  5. Rekap Tim &amp; Absensi ({report.periodLabel})
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  Hadir hari ini: {report.hadirHariIniCount} · Terlambat:{' '}
                  {report.terlambatHariIniCount} · Tim berangkat:{' '}
                  {report.timBerangkatCount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('rotasi_mandor')}
                className="btn-silver-neu-3d px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer"
              >
                Kelola Tim &amp; Absensi
              </button>
            </div>
            {report.absensiList.length === 0 ? (
              renderEmpty('Belum ada catatan absensi pada periode ini.')
            ) : (
              <>
                <div className="relative z-10 md:hidden grid grid-cols-1 gap-3">
                  {report.absensiList.map((a) => (
                    <div key={a.id} className="dark-metallic-card p-4 space-y-1.5">
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <span className="text-xs font-mono-num text-[#94A3B8]">
                          {formatTanggal(a.tanggal)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(String(a.status_masuk || a.status || 'Hadir'))}`}
                        >
                          {a.status_masuk || a.status || 'Hadir'}
                        </span>
                      </div>
                      <p className="relative z-10 text-sm font-bold text-[#F8FAFC]">
                        {a.nama_karyawan}
                      </p>
                      <p className="relative z-10 text-[11px] font-mono-num text-[#CBD5E1]">
                        Masuk: {a.jam_masuk ? `${formatJamWib(a.jam_masuk)} WIB` : '-'} ·
                        Pulang: {a.jam_pulang ? `${formatJamWib(a.jam_pulang)} WIB` : '-'}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="relative z-10 hidden md:block overflow-x-auto neu-inset rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-400/20 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                        <th className="py-3 px-4 font-extrabold">Tanggal</th>
                        <th className="py-3 px-4 font-extrabold">Nama Karyawan</th>
                        <th className="py-3 px-4 font-extrabold text-right">Masuk</th>
                        <th className="py-3 px-4 font-extrabold text-right">Pulang</th>
                        <th className="py-3 px-4 font-extrabold">Lokasi</th>
                        <th className="py-3 px-4 font-extrabold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-400/15">
                      {report.absensiList.map((a) => (
                        <tr key={a.id} className="hover:bg-white/[0.03]">
                          <td className="py-3 px-4 font-mono-num text-[#CBD5E1] whitespace-nowrap">
                            {formatTanggal(a.tanggal)}
                          </td>
                          <td className="py-3 px-4 font-bold text-[#F8FAFC]">
                            {a.nama_karyawan}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-[#CBD5E1] whitespace-nowrap">
                            {a.jam_masuk ? `${formatJamWib(a.jam_masuk)} WIB` : '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-[#CBD5E1] whitespace-nowrap">
                            {a.jam_pulang ? `${formatJamWib(a.jam_pulang)} WIB` : '-'}
                          </td>
                          <td className="py-3 px-4 text-[#94A3B8] truncate max-w-[200px]">
                            {a.lokasi_masuk || a.lokasi || '-'}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(String(a.status_masuk || a.status || 'Hadir'))}`}
                            >
                              {a.status_masuk || a.status || 'Hadir'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </BentoCard>
      )}

      {/* TAB 6: ARMADA & LOG PEMAKAIAN */}
      {activeTab === 'ARMADA' && (
        <div className="space-y-4">
          <BentoCard>
            <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                    6. Log Pemakaian Armada ({report.periodLabel})
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    {report.armadaList.length} total unit ·{' '}
                    {report.armadaDipakaiHariIniCount} dipakai hari ini ·{' '}
                    {report.armadaAlertH7Count} alert servis H-7
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('driver_armada')}
                  className="btn-silver-neu-3d px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer"
                >
                  Buka Armada &amp; Perawatan
                </button>
              </div>
              {report.logPemakaianList.length === 0 ? (
                renderEmpty('Belum ada log pemakaian armada oleh Driver pada periode ini.')
              ) : (
                <>
                  <div className="relative z-10 md:hidden grid grid-cols-1 gap-3">
                    {report.logPemakaianList.map((l) => (
                      <div key={l.id} className="dark-metallic-card p-4 space-y-1.5">
                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <span className="text-xs font-mono-num text-[#94A3B8]">
                            {formatTanggal(l.tanggal)} · {l.jam_mulai}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(l.status)}`}
                          >
                            {l.status}
                          </span>
                        </div>
                        <p className="relative z-10 text-sm font-bold text-[#F8FAFC]">
                          {l.driver_nama}
                        </p>
                        <p className="relative z-10 text-xs font-semibold text-sky-400">
                          {l.nama_armada} ({l.plat_nomor})
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="relative z-10 hidden md:block overflow-x-auto neu-inset rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-400/20 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                          <th className="py-3 px-4 font-extrabold">Tanggal</th>
                          <th className="py-3 px-4 font-extrabold">Jam Mulai</th>
                          <th className="py-3 px-4 font-extrabold">Nama Driver</th>
                          <th className="py-3 px-4 font-extrabold">Unit Armada &amp; Plat</th>
                          <th className="py-3 px-4 font-extrabold text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-400/15">
                        {report.logPemakaianList.map((l) => (
                          <tr key={l.id} className="hover:bg-white/[0.03]">
                            <td className="py-3 px-4 font-mono-num text-[#CBD5E1] whitespace-nowrap">
                              {formatTanggal(l.tanggal)}
                            </td>
                            <td className="py-3 px-4 font-mono-num font-bold text-[#F8FAFC] whitespace-nowrap">
                              {l.jam_mulai}
                              {l.jam_selesai ? ` – ${l.jam_selesai}` : ''}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#F8FAFC]">
                              {l.driver_nama}
                            </td>
                            <td className="py-3 px-4 text-[#E2E8F0]">
                              <span className="font-bold">{l.nama_armada}</span>{' '}
                              <span className="text-sky-400 font-mono-num">
                                ({l.plat_nomor})
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(l.status)}`}
                              >
                                {l.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </BentoCard>

          {/* Ringkasan Status H-7 Seluruh Unit Armada */}
          <BentoCard>
            <div className="dark-metallic-card p-4 sm:p-5 space-y-3">
              <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
                <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                  Status Peringatan Servis H-7 Armada ({report.fleetHealth.length} Unit)
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Sinkron Real-Time
                </span>
              </div>
              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {report.fleetHealth.map((h) => {
                  const alert = h.hasH7Alert || h.hasCraneAlert;
                  return (
                    <div key={h.unit.id} className="neu-inset p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono-num font-bold text-sky-400">
                          {h.unit.kode_unit} · {h.unit.plat_nomor}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            alert
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/45'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          }`}
                        >
                          {alert ? 'Perlu Cek H-7' : 'Normal'}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#F8FAFC] truncate">
                        {h.unit.nama_unit}
                      </p>
                      <p className="text-[10px] text-[#94A3B8]">
                        Oli: {h.oliMesin.dueDateFormatted} · Ban: {h.ban.dueDateFormatted}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </BentoCard>
        </div>
      )}

      {/* Feed Real-Time Dokumen Scan Surat Jalan (PDF -> Admin Kantor) */}
      <BentoCard>
        <SuratJalanPdfFeedCard
          notifications={data.notifikasi || []}
          proyekList={data.proyek || []}
          onOpenProyek={() => onNavigate('proyek')}
        />
      </BentoCard>

      {/* Feed Real-Time Laporan Keberangkatan Tim, Material & Alat dari Akun Laden (Siap Cetak Word, PDF, Excel) */}
      <BentoCard>
        <PersiapanKeberangkatanFeedCard
          items={data.persiapan_keberangkatan || []}
          maxItems={8}
          title="Laporan Keberangkatan Tim, Material & Alat (Laden)"
          subtitle="Masuk real-time dari Persiapan Keberangkatan Laden — siap cetak & ekspor ke Word, PDF, dan Excel (.xlsx)"
          onOpenAll={() => onNavigate('persiapan_keberangkatan')}
          onExportWord={() => {
            exportPersiapanKeberangkatanWord(data, user.nama_lengkap);
            onNotify?.('File Word Laporan Keberangkatan (.doc) siap diunduh.');
          }}
          onExportPdf={() => {
            exportPersiapanKeberangkatanPdf(data, user.nama_lengkap);
            onNotify?.('File PDF Laporan Keberangkatan siap diunduh / dicetak.');
          }}
          onExportExcel={() => {
            exportPersiapanKeberangkatanExcel(data, user.nama_lengkap);
            onNotify?.('File Excel Laporan Keberangkatan (.xlsx) berhasil diunduh.');
          }}
        />
      </BentoCard>
    </BentoContainer>
  );
};
