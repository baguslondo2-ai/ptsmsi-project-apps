import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Briefcase,
  ClipboardList,
  Download,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Package,
  PackagePlus,
  Printer,
  Receipt,
  RefreshCcw,
  Truck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import type { AppDataset, KinerjaKaryawan, ModuleId, UserProfile } from '../../types';
import {
  ROLE_LABELS,
  isDirectorRole,
  isExecutiveReportOnly,
  isGlobalViewerRole,
  isOfficeOrSuperAdmin,
} from '../../types';
import {
  exportLaporanBulananExcel,
  exportLaporanBulananPdf,
  exportLaporanGabunganDivisiExcel,
  exportLaporanGabunganDivisiPdf,
} from '../../utils/export';
import { evaluateFleetHealth } from '../../utils/fleetMaintenance';
import {
  NAMA_BULAN,
  formatRupiah,
  formatTanggal,
  formatWaktu,
  getDaysUntil,
} from '../../utils/format';
import { computeEmployeePerformance } from '../../utils/kinerja';
import {
  CandlestickCashChart,
  CashFlowLine3DChart,
  ExpensePie3DChart,
  ModuleComparisonBar3DChart,
} from '../charts/FinancialCharts3D';
import { AdminKantorDashboard } from '../AdminKantorDashboard';
import { AnimatedRupiahCounter } from '../AnimatedRupiahCounter';
import { BentoCard, BentoContainer, BentoFrameGroup } from '../BentoMotion';
import { CompanyLogo } from '../CompanyLogo';
import { DirectorCompactDashboard } from '../DirectorCompactDashboard';
import { FeatureHeader } from '../FeatureHeader';
import { AlatDibawaPanel } from '../AlatDibawaPanel';
import { DonutRing3DChart } from '../DonutRing3DChart';
import { ManifestTimPanel } from '../ManifestTimPanel';
import { PenugasanHarianPanel } from '../PenugasanHarianPanel';
import { ProjectApprovalWorkflowPanel } from '../ProjectApprovalWorkflowPanel';
import { StatusLabel } from '../StatusLabel';
import { TiltCard3D } from '../TiltCard3D';

interface DashboardModuleProps {
  data: AppDataset;
  user: UserProfile;
  onNavigate: (mod: ModuleId) => void;
  token?: string;
  onRefresh?: () => Promise<void>;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const EXPENSE_CATEGORIES = [
  'Proyek',
  'Jaringan',
  'Instalasi',
  'Kantor',
  'Makan & BBM',
  'Material',
  'Armada',
  'Gaji',
  'Lain-lain',
];

function mapCategoryBucket(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('proyek') || lower.includes('modal kerja')) return 'Proyek';
  if (lower.includes('jaringan')) return 'Jaringan';
  if (lower.includes('instalasi')) return 'Instalasi';
  if (lower.includes('kantor')) return 'Kantor';
  if (lower.includes('makan') || lower.includes('bbm')) return 'Makan & BBM';
  if (lower.includes('material') || lower.includes('alat')) return 'Material';
  if (lower.includes('armada') || lower.includes('servis')) return 'Armada';
  if (lower.includes('gaji') || lower.includes('payroll')) return 'Gaji';
  return 'Lain-lain';
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  data,
  user,
  onNavigate,
  token,
  onRefresh,
  onNotify,
}) => {
  const now = new Date();
  const [bulan, setBulan] = useState<number>(now.getMonth() + 1);
  const [tahun, setTahun] = useState<number>(now.getFullYear());

  const monthPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;

  const totalSaldo = useMemo(
    () => data.rekening.reduce((acc, r) => acc + r.saldo_berjalan, 0),
    [data.rekening]
  );

  const arusKasBulan = useMemo(
    () => data.arus_kas.filter((k) => k.tanggal.startsWith(monthPrefix)),
    [data.arus_kas, monthPrefix]
  );

  const pemasukanBulan = useMemo(
    () =>
      arusKasBulan
        .filter((k) => k.tipe === 'MASUK')
        .reduce((acc, k) => acc + k.nominal, 0),
    [arusKasBulan]
  );

  const pengeluaranBulan = useMemo(
    () =>
      arusKasBulan
        .filter((k) => k.tipe === 'KELUAR')
        .reduce((acc, k) => acc + k.nominal, 0),
    [arusKasBulan]
  );

  const totalPiutangBelumLunas = useMemo(
    () =>
      data.piutang
        .filter((p) => p.status !== 'Lunas')
        .reduce((acc, p) => acc + p.sisa_piutang, 0),
    [data.piutang]
  );

  const urgentPiutang = useMemo(
    () =>
      data.piutang.filter((p) => {
        if (p.status === 'Lunas') return false;
        return getDaysUntil(p.jatuh_tempo) <= 7;
      }),
    [data.piutang]
  );

  const categoryChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const cat of EXPENSE_CATEGORIES) map.set(cat, 0);

    for (const trx of arusKasBulan.filter((k) => k.tipe === 'KELUAR')) {
      const bucket = mapCategoryBucket(trx.kategori);
      map.set(bucket, (map.get(bucket) || 0) + trx.nominal);
    }

    return Array.from(map.entries()).map(([name, total]) => ({
      name,
      total,
    }));
  }, [arusKasBulan]);

  const pendingApprovals = useMemo(
    () => data.pengeluaran.filter((e) => e.status === 'Diajukan'),
    [data.pengeluaran]
  );

  const kinerjaStats = useMemo(() => {
    const map = new Map<string, KinerjaKaryawan>();
    for (const k of data.kinerja_karyawan || []) map.set(k.karyawan_id, k);

    const list = (data.karyawan || [])
      .map((kar) => computeEmployeePerformance(kar, data.absensi || [], map))
      .sort((a, b) => b.total_skor - a.total_skor);

    const avgSkor =
      list.length > 0
        ? Math.round((list.reduce((s, item) => s + item.total_skor, 0) / list.length) * 10) / 10
        : 0;

    const todayWib = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    const tepatWaktuHariIni = (data.absensi || []).filter(
      (a) => a.tanggal === todayWib && a.status_masuk === 'Tepat Waktu'
    ).length;

    return { list, avgSkor, tepatWaktuHariIni, todayWib };
  }, [data.karyawan, data.absensi, data.kinerja_karyawan]);

  const kpiMetrics = useMemo(() => {
    const netCashflow = pemasukanBulan - pengeluaranBulan;
    const liquidityDeltaPct =
      totalSaldo > 0 ? Math.round((netCashflow / totalSaldo) * 1000) / 10 : 0;
    const netFlowMarginPct =
      pemasukanBulan > 0
        ? Math.round((netCashflow / pemasukanBulan) * 1000) / 10
        : pengeluaranBulan > 0
          ? -100
          : 0;
    const expenseBurnPct =
      pemasukanBulan > 0
        ? Math.round((pengeluaranBulan / pemasukanBulan) * 1000) / 10
        : totalSaldo > 0
          ? Math.round((pengeluaranBulan / totalSaldo) * 1000) / 10
          : 0;
    const totalTagihanPiutang = data.piutang.reduce((acc, p) => acc + p.total_piutang, 0);
    const activePiutangPct =
      totalTagihanPiutang > 0
        ? Math.round((totalPiutangBelumLunas / totalTagihanPiutang) * 1000) / 10
        : 0;

    const budgetPool = Math.max(totalSaldo + pemasukanBulan, pemasukanBulan, 1);
    const budgetEfficiencyPct =
      pemasukanBulan === 0 && pengeluaranBulan === 0 && totalSaldo === 0
        ? 0
        : Math.max(
            0,
            Math.min(100, Math.round(((budgetPool - pengeluaranBulan) / budgetPool) * 1000) / 10)
          );

    return {
      netCashflow,
      liquidityDeltaPct,
      netFlowMarginPct,
      expenseBurnPct,
      activePiutangPct,
      budgetEfficiencyPct,
    };
  }, [pemasukanBulan, pengeluaranBulan, totalSaldo, data.piutang, totalPiutangBelumLunas]);

  const proyekSummary = useMemo(() => {
    const list = data.proyek || [];
    const totalNilai = list.reduce((s, p) => s + (p.nilai_kontrak || 0), 0);
    const totalDana = list.reduce((s, p) => s + (p.dana_terpakai || 0), 0);
    const sisa = Math.max(0, totalNilai - totalDana);
    const avgPct =
      list.length > 0
        ? Math.round(
            list.reduce((acc, p) => {
              const subs = p.sub_pekerjaan || [];
              const tb = subs.reduce((sb, x) => sb + (x.bobot_persen || 0), 0);
              const pct =
                tb > 0
                  ? subs.reduce(
                      (sb, x) => sb + (x.progres_persen || 0) * (x.bobot_persen || 0),
                      0
                    ) / tb
                  : 0;
              return acc + pct;
            }, 0) / list.length
          )
        : 0;
    return { count: list.length, totalNilai, totalDana, sisa, avgPct };
  }, [data.proyek]);

  const fleetAlerts = useMemo(
    () =>
      evaluateFleetHealth(data.armada || []).filter(
        (h) => h.hasH7Alert || h.hasCraneAlert
      ),
    [data.armada]
  );

  const activeMandor = useMemo(
    () => (data.rotasi_mandor?.anggota || []).find((a) => a.is_mandor_aktif) || null,
    [data.rotasi_mandor]
  );

  const recentLaden = useMemo(
    () => (data.laporan_laden || []).slice(0, 4),
    [data.laporan_laden]
  );

  const formatMiliar = (val: number) =>
    Math.abs(val) >= 1_000_000_000
      ? `Rp ${(val / 1_000_000_000).toFixed(2).replace('.', ',')} M`
      : formatRupiah(val);

  if (user.role === 'admin_kantor') {
    return (
      <AdminKantorDashboard
        data={data}
        user={user}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />
    );
  }

  if (
    user.role === 'direktur_utama' ||
    user.role === 'admin_aplikasi' ||
    user.role === 'direktur_teknik' ||
    user.role === 'direktur_keuangan'
  ) {
    return (
      <DirectorCompactDashboard
        data={data}
        user={user}
        bulan={bulan}
        tahun={tahun}
        onChangeBulan={setBulan}
        onChangeTahun={setTahun}
        onNavigate={onNavigate}
        categoryChartData={categoryChartData}
        kinerjaStats={kinerjaStats}
        totalSaldo={totalSaldo}
        pemasukanBulan={pemasukanBulan}
        pengeluaranBulan={pengeluaranBulan}
        totalPiutangBelumLunas={totalPiutangBelumLunas}
        arusKasCount={arusKasBulan.length}
        pendingApprovalExpenses={pendingApprovals.length}
        token={token}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />
    );
  }

  return (
    <BentoContainer className="space-y-6">
      {/* Kop Laporan Resmi PT SMSI (khusus cetak/PDF) */}
      <div className="print-only pb-4 mb-4 border-b-2 border-[#0F172A]">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <CompanyLogo size="lg" />
            <div>
              <h1 className="text-xl font-extrabold text-[#090A0F] uppercase tracking-tight">
                PT Sentosa Makmur Sejahtera Indonesia (PT SMSI)
              </h1>
              <p className="text-xs text-[#475569]">
                Vendor &amp; Kontraktor Konstruksi Jaringan Distribusi PLN
              </p>
              <p className="text-xs font-semibold text-[#0F172A] mt-1">
                Laporan Eksekutif Keuangan Bulanan · Periode {NAMA_BULAN[bulan - 1]} {tahun}
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-[#475569]">
            <p>Dicetak oleh: {user.nama_lengkap}</p>
            <p>Tanggal Cetak: {formatTanggal(new Date().toISOString())}</p>
          </div>
        </div>
      </div>

      {/* Fanta Black & Silver 3D Feature Header Banner + Logo PT SMSI */}
      <BentoCard className="no-print">
        <FeatureHeader
          icon={LayoutDashboard}
          title={
            isExecutiveReportOnly(user.role)
              ? 'Executive Report View · Direktur Utama'
              : 'Dashboard & Laporan Eksekutif'
          }
          subtitle={`Periode ${NAMA_BULAN[bulan - 1]} ${tahun} · ${data.rekening.length} rekening aktif · ${arusKasBulan.length} mutasi kas bulan ini`}
          user={user}
        />
      </BentoCard>

      {/* Toolbar Filter Periode & Export Laporan dalam Frame 3D Silver */}
      <BentoCard className="silver-frame-3d no-print">
        <div className="dark-metallic-card neu-surface p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              Periode Laporan
            </span>
            <div className="neu-inset px-3.5 py-2 flex items-center gap-2">
              <select
                value={bulan}
                onChange={(e) => setBulan(Number(e.target.value))}
                aria-label="Filter Bulan"
                className="bg-transparent text-xs sm:text-sm font-bold text-[#F8FAFC] outline-none cursor-pointer"
              >
                {NAMA_BULAN.map((nama, idx) => (
                  <option key={nama} value={idx + 1}>
                    {nama}
                  </option>
                ))}
              </select>
              <span className="text-slate-500">/</span>
              <select
                value={tahun}
                onChange={(e) => setTahun(Number(e.target.value))}
                aria-label="Filter Tahun"
                className="bg-transparent text-xs sm:text-sm font-bold text-[#F8FAFC] outline-none cursor-pointer font-mono-num"
              >
                {[tahun - 1, tahun, tahun + 1].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => exportLaporanBulananExcel(data, bulan, tahun, 'xlsx')}
              className="btn-silver-neu-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Export Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => exportLaporanBulananExcel(data, bulan, tahun, 'csv')}
              className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-[#F8FAFC] shrink-0" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => exportLaporanBulananPdf(data, bulan, tahun)}
              className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-[#F8FAFC] shrink-0" />
              <span>Unduh PDF</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="btn-silver-neu-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>Cetak Laporan PDF</span>
            </button>

            {isGlobalViewerRole(user.role) && (
              <>
                <button
                  type="button"
                  onClick={() => exportLaporanGabunganDivisiExcel(data)}
                  className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 border-sky-400/35"
                >
                  <FileSpreadsheet className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Rekap Semua Divisi (Excel)</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportLaporanGabunganDivisiPdf(data)}
                  className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 border-sky-400/35"
                >
                  <Download className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Rekap Semua Divisi (PDF)</span>
                </button>
              </>
            )}
          </div>
        </div>
      </BentoCard>

      {/* 4 Kartu Ringkasan Keuangan 3D — Tata Letak 2 Kolom x 2 Baris dengan TiltCard3D & Rolling Counter */}
      <BentoFrameGroup className="silver-frame-3d">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          <BentoCard className="h-full" hoverLift={false}>
            <TiltCard3D className="h-full" maxTilt={6}>
              <div className="dark-metallic-card neu-surface h-full p-6 sm:p-7 flex flex-col justify-between gap-4">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-start justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                    <Wallet className="w-4 h-4 text-[#CBD5E1] shrink-0" />
                    <span>Total Saldo Seluruh Rekening</span>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-extrabold whitespace-nowrap shrink-0 border ${
                      kpiMetrics.liquidityDeltaPct >= 0
                        ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                        : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35'
                    }`}
                  >
                    {kpiMetrics.liquidityDeltaPct >= 0 ? '+' : ''}
                    {kpiMetrics.liquidityDeltaPct.toFixed(1)}% Arus
                  </span>
                </motion.div>
                <p className="text-2xl sm:text-3xl xl:text-[34px] font-extrabold dark-metallic-number text-balance-silver tracking-tight leading-tight">
                  <AnimatedRupiahCounter value={totalSaldo} duration={2.0} />
                </p>
                <p className="text-xs text-[#94A3B8] truncate">
                  {data.rekening.map((r) => `${r.nama_bank}`).join(' · ')}
                </p>
              </div>
            </TiltCard3D>
          </BentoCard>

          <BentoCard className="h-full" hoverLift={false}>
            <TiltCard3D className="h-full" maxTilt={6}>
              <div className="dark-metallic-card neu-surface h-full p-6 sm:p-7 flex flex-col justify-between gap-4">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1], delay: 0.08 }}
                  className="flex items-start justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                    <ArrowUpRight className="w-4 h-4 text-[#22C55E] shrink-0" />
                    <span>Pemasukan Bulan Ini</span>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-extrabold whitespace-nowrap shrink-0 border ${
                      kpiMetrics.netFlowMarginPct >= 0
                        ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                        : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35'
                    }`}
                  >
                    {kpiMetrics.netFlowMarginPct >= 0 ? '+' : ''}
                    {kpiMetrics.netFlowMarginPct.toFixed(1)}% Margin
                  </span>
                </motion.div>
                <p className="text-2xl sm:text-3xl xl:text-[34px] font-bold dark-metallic-number text-rupiah-metallic tracking-tight leading-tight">
                  <AnimatedRupiahCounter value={pemasukanBulan} duration={2.0} />
                </p>
                <p className="text-xs text-[#94A3B8]">
                  Periode {NAMA_BULAN[bulan - 1]} {tahun}
                </p>
              </div>
            </TiltCard3D>
          </BentoCard>

          <BentoCard className="h-full" hoverLift={false}>
            <TiltCard3D className="h-full" maxTilt={6}>
              <div className="dark-metallic-card neu-surface h-full p-6 sm:p-7 flex flex-col justify-between gap-4">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1], delay: 0.14 }}
                  className="flex items-start justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                    <ArrowDownRight className="w-4 h-4 text-[#EF4444] shrink-0" />
                    <span>Pengeluaran Bulan Ini</span>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-extrabold whitespace-nowrap shrink-0 border ${
                      kpiMetrics.expenseBurnPct <= 85
                        ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35'
                        : 'bg-[#EF4444]/25 text-[#F87171] border-[#EF4444]/50'
                    }`}
                  >
                    {kpiMetrics.expenseBurnPct.toFixed(1)}% Serapan
                  </span>
                </motion.div>
                <p className="text-2xl sm:text-3xl xl:text-[34px] font-bold dark-metallic-number text-rupiah-metallic tracking-tight leading-tight">
                  <AnimatedRupiahCounter value={pengeluaranBulan} duration={2.0} />
                </p>
                <p className="text-xs text-[#94A3B8]">
                  Selisih Kas:{' '}
                  <span className="font-mono-num tabular-nums font-bold dark-metallic-number text-rupiah-metallic">
                    {formatRupiah(kpiMetrics.netCashflow)}
                  </span>
                </p>
              </div>
            </TiltCard3D>
          </BentoCard>

          <BentoCard className="h-full" hoverLift={false}>
            <TiltCard3D className="h-full" maxTilt={6}>
              <div className="dark-metallic-card neu-surface h-full p-6 sm:p-7 flex flex-col justify-between gap-4">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
                  className="flex items-start justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                    <Receipt className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    <span>Total Piutang Aktif</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-extrabold whitespace-nowrap shrink-0 border bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35">
                    {kpiMetrics.activePiutangPct.toFixed(1)}% Tertunggak
                  </span>
                </motion.div>
                <p className="text-2xl sm:text-3xl xl:text-[34px] font-bold dark-metallic-number text-rupiah-metallic tracking-tight leading-tight">
                  <AnimatedRupiahCounter value={totalPiutangBelumLunas} duration={2.0} />
                </p>
                <p className="text-xs text-[#94A3B8]">
                  {data.piutang.filter((p) => p.status !== 'Lunas').length} tagihan aktif
                </p>
              </div>
            </TiltCard3D>
          </BentoCard>
        </div>
      </BentoFrameGroup>

      {/* 3D Donut Ring Charts — Indikator Kinerja Tim & Efisiensi Anggaran Proyek PLN */}
      <BentoFrameGroup className="silver-frame-3d">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          <BentoCard className="h-full" hoverLift={false}>
            <TiltCard3D className="h-full" maxTilt={5}>
              <DonutRing3DChart
                value={kinerjaStats.avgSkor}
                title="Persentase Kinerja Karyawan"
                subtitle="Akumulasi skor absensi GPS, produktivitas lapangan, & kepatuhan K3 seluruh tim"
                statusLabel={
                  kinerjaStats.avgSkor >= 85
                    ? 'Optimal'
                    : kinerjaStats.avgSkor >= 70
                      ? 'Stabil'
                      : 'Perlu Evaluasi'
                }
                accentTone={
                  kinerjaStats.avgSkor >= 85
                    ? 'emerald'
                    : kinerjaStats.avgSkor >= 70
                      ? 'amber'
                      : 'maroon'
                }
                breakdown={[
                  {
                    label: 'Karyawan Dinilai',
                    value: `${kinerjaStats.list.length} Personel`,
                  },
                  {
                    label: 'Hadir Tepat Waktu Hari Ini',
                    value: `${kinerjaStats.tepatWaktuHariIni} / ${kinerjaStats.list.length}`,
                  },
                  {
                    label: 'Menunggu Approval Pengeluaran',
                    value: `${pendingApprovals.length} Pengajuan`,
                  },
                ]}
              />
            </TiltCard3D>
          </BentoCard>

          <BentoCard className="h-full" hoverLift={false}>
            <TiltCard3D className="h-full" maxTilt={5}>
              <DonutRing3DChart
                value={kpiMetrics.budgetEfficiencyPct}
                title="Efisiensi Anggaran Proyek PLN"
                subtitle={`Ketahanan kas periode ${NAMA_BULAN[bulan - 1]} ${tahun} terhadap total pengeluaran`}
                statusLabel={
                  kpiMetrics.budgetEfficiencyPct >= 80
                    ? 'Sehat'
                    : kpiMetrics.budgetEfficiencyPct >= 60
                      ? 'Terkendali'
                      : 'Waspada'
                }
                accentTone={
                  kpiMetrics.budgetEfficiencyPct >= 80
                    ? 'emerald'
                    : kpiMetrics.budgetEfficiencyPct >= 60
                      ? 'amber'
                      : 'maroon'
                }
                breakdown={[
                  {
                    label: 'Pemasukan Periode',
                    value: formatRupiah(pemasukanBulan),
                  },
                  {
                    label: 'Pengeluaran Periode',
                    value: formatRupiah(pengeluaranBulan),
                  },
                  {
                    label: 'Surplus / Selisih Kas',
                    value: formatRupiah(kpiMetrics.netCashflow),
                  },
                ]}
              />
            </TiltCard3D>
          </BentoCard>
        </div>
      </BentoFrameGroup>

      {/* 1. Candlestick 2D Keuangan Perusahaan (Ala MetaTrader / MT4-MT5) dalam TiltCard3D */}
      <BentoCard hoverLift={false}>
        <TiltCard3D maxTilt={4} hoverScale={1.005}>
          <CandlestickCashChart data={data} bulan={bulan} tahun={tahun} />
        </TiltCard3D>
      </BentoCard>

      {/* 2. Line Chart 3D & 3. Pie Chart 3D dalam Grid Seimbang dengan TiltCard3D */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <BentoCard className="h-full" hoverLift={false}>
          <TiltCard3D className="h-full" maxTilt={5} hoverScale={1.008}>
            <CashFlowLine3DChart data={data} bulan={bulan} tahun={tahun} />
          </TiltCard3D>
        </BentoCard>
        <BentoCard className="h-full" hoverLift={false}>
          <TiltCard3D className="h-full" maxTilt={5} hoverScale={1.008}>
            <ExpensePie3DChart slices={categoryChartData} bulan={bulan} tahun={tahun} />
          </TiltCard3D>
        </BentoCard>
      </div>

      {/* 4. Diagram / Bar Chart 3D Isometrik (Perbandingan per Modul / Rekening) dengan TiltCard3D */}
      <BentoCard hoverLift={false}>
        <TiltCard3D maxTilt={4} hoverScale={1.005}>
          <ModuleComparisonBar3DChart data={data} />
        </TiltCard3D>
      </BentoCard>

      {/* Antrean Persetujuan & Jejak Audit dalam Metallic Silver Outer Frame */}
      <BentoFrameGroup className="silver-frame-3d">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {/* Antrean Approval Pengeluaran */}
          <BentoCard className="h-full no-print">
            <div className="dark-metallic-card neu-surface h-full p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#F8FAFC]">
                  Menunggu Persetujuan ({pendingApprovals.length})
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  Pengajuan pengeluaran lapangan yang perlu ditindaklanjuti
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('pengeluaran')}
                className="btn-silver-neu-3d px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                Kelola Semua
              </button>
            </div>

            {pendingApprovals.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-6 text-center">
                Semua pengajuan pengeluaran sudah diproses.
              </p>
            ) : (
              <div className="divide-y divide-slate-400/15">
                {pendingApprovals.slice(0, 5).map((item) => (
                  <div key={item.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F8FAFC] truncate">{item.uraian}</p>
                      <p className="text-xs text-[#94A3B8] truncate">
                        {item.kategori} · {item.lokasi_proyek} · {item.created_by_name}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold dark-metallic-number text-rupiah-metallic font-mono-num">
                        {formatRupiah(item.nominal)}
                      </p>
                      <StatusLabel status={item.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>
          </BentoCard>

          {/* Tabel Jejak Audit (Audit Trail) */}
          <BentoCard className="h-full">
            <div className="dark-metallic-card neu-surface h-full p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                <History className="w-4 h-4 text-[#CBD5E1] shrink-0" />
                <span>Tabel Jejak Audit (Audit Trail)</span>
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Rekam otomatis setiap aksi penginputan, persetujuan, penolakan, dan jam kejadian
              </p>
            </div>

            <div className="max-h-72 overflow-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                    <th className="py-3.5 pr-4">Waktu</th>
                    <th className="py-3.5 px-4">Pengguna</th>
                    <th className="py-3.5 px-4">Aksi</th>
                    <th className="py-3.5 pl-4">Ringkasan Aktivitas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-400/15 text-xs">
                  {data.audit_logs.slice(0, 15).map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-3.5 pr-4 font-mono-num text-[11px] text-[#94A3B8] whitespace-nowrap">
                        {formatWaktu(log.waktu)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-bold text-[#F8FAFC]">{log.user_name}</span>
                        <span className="block text-[10px] text-[#94A3B8]">
                          {ROLE_LABELS[log.user_role] || log.user_role}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#CBD5E1] whitespace-nowrap">
                        {log.aksi}
                      </td>
                      <td className="py-3.5 pl-4 text-[#94A3B8]">
                        <span className="font-semibold text-[#F8FAFC]">{log.modul}:</span> {log.ringkasan}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </div>
          </BentoCard>
        </div>
      </BentoFrameGroup>

      {/* Monitoring Kinerja & Kedisiplinan Karyawan dalam Metallic Silver Outer Frame */}
      {kinerjaStats.list.length > 0 && (
        <BentoCard className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#CBD5E1] shrink-0" />
                  <span>Monitoring Kinerja &amp; Kedisiplinan Karyawan</span>
                </h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Rekap real-time absensi GPS (40%), produktivitas lapangan (35%), dan kepatuhan K3 / nota (25%)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="neu-inset px-4 py-2 text-xs">
                  <span className="text-[#94A3B8]">Rata-rata Kinerja Tim: </span>
                  <span className="font-mono-num font-bold text-sm dark-metallic-number text-pct-metallic">
                    {kinerjaStats.avgSkor.toFixed(1)}%
                  </span>
                </div>
                <div className="neu-inset px-4 py-2 text-xs flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#22C55E] shrink-0" />
                  <span className="text-[#94A3B8]">Hadir Tepat Waktu Hari Ini: </span>
                  <span className="font-mono-num font-extrabold text-sm text-[#22C55E]">
                    {kinerjaStats.tepatWaktuHariIni} / {kinerjaStats.list.length}
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                    <th className="py-3.5 pr-4">Peringkat &amp; Karyawan</th>
                    <th className="py-3.5 px-4 text-right">Disiplin (40%)</th>
                    <th className="py-3.5 px-4 text-right">Produktivitas (35%)</th>
                    <th className="py-3.5 px-4 text-right">K3 &amp; Nota (25%)</th>
                    <th className="py-3.5 px-4 text-right">Total Kinerja</th>
                    <th className="py-3.5 pl-4 text-right">Kategori</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-400/15 text-xs">
                  {kinerjaStats.list.map((item, idx) => {
                    const initials = item.karyawan.nama
                      .split(' ')
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() || '')
                      .join('');
                    return (
                      <tr key={item.karyawan.id} className="hover:bg-white/[0.04] transition-colors">
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3">
                            <span className="font-mono-num font-extrabold text-[#94A3B8] w-5">
                              #{idx + 1}
                            </span>
                            <div className="w-9 h-9 rounded-xl neu-inset overflow-hidden flex items-center justify-center bg-[#0A0B0F] shrink-0">
                              {item.karyawan.foto_profil_url ? (
                                <img
                                  src={item.karyawan.foto_profil_url}
                                  alt={item.karyawan.nama}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-xs font-bold text-[#F8FAFC]">{initials}</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-[#F8FAFC] truncate">{item.karyawan.nama}</p>
                              <p className="text-[11px] text-[#94A3B8] truncate">
                                {item.karyawan.nik} · {item.karyawan.jabatan}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-bold text-pct-metallic whitespace-nowrap">
                          {item.kedisiplinan.toFixed(1)}%
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-bold text-pct-metallic whitespace-nowrap">
                          {item.produktivitas.toFixed(1)}%
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-bold text-pct-metallic whitespace-nowrap">
                          {item.k3_nota.toFixed(1)}%
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-bold text-pct-metallic whitespace-nowrap">
                          {item.total_skor.toFixed(1)}%
                        </td>
                        <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                              item.badge_variant === 'green'
                                ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                                : item.badge_variant === 'yellow'
                                  ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35'
                                  : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35'
                            }`}
                          >
                            {item.kategori} ({item.total_skor >= 85 ? 'Hijau' : item.total_skor >= 70 ? 'Kuning' : 'Merah'})
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </BentoCard>
      )}

      {isExecutiveReportOnly(user.role) && (
        <BentoCard className="silver-frame-3d no-print">
          <div className="dark-metallic-card neu-surface px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="font-bold text-[#F8FAFC]">
              Mode Laporan Eksekutif &amp; Approval Final Direktur Utama
            </p>
            <p className="text-[#94A3B8]">
              Ringkasan proyek miliaran, validasi akhir proyek yang sudah disetujui Dir. Keuangan &amp; feed real-time seluruh divisi.
            </p>
          </div>
        </BentoCard>
      )}

      {/* Pusat Navigasi Terpadu Multi-Divisi (DirUt, Admin Aplikasi & Admin Kantor) */}
      {(isGlobalViewerRole(user.role) || isDirectorRole(user.role)) && (
        <BentoCard className="silver-frame-3d no-print">
          <div className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                Akses Cepat Terpadu Multi-Divisi
              </p>
              {activeMandor && (
                <span className="text-[11px] font-bold text-amber-400">
                  Mandor Aktif Hari Ini: {activeMandor.nama}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {[
                { id: 'proyek' as ModuleId, label: 'Proyek & Progres', icon: Briefcase, badge: `${proyekSummary.count} Proyek` },
                { id: 'payroll' as ModuleId, label: 'Gaji, Makan & BBM', icon: ClipboardList, badge: `${(data.payroll || []).length + (data.makan_bbm || []).length} Data` },
                { id: 'rotasi_mandor' as ModuleId, label: 'Tim & Absensi', icon: RefreshCcw, badge: `${(data.pekerja_lapangan || []).length || (data.rotasi_mandor?.anggota || []).length} Personel` },
                { id: 'gudang_pengajuan' as ModuleId, label: 'Pengajuan', icon: PackagePlus, badge: `${(data.pengajuan_alat || []).filter((a) => a.status === 'Menunggu Persetujuan').length} Baru` },
                { id: 'material' as ModuleId, label: 'Gudang & Fasilitas', icon: Package, badge: `${data.material.length + (data.inventaris_fasilitas || []).length} Item` },
                { id: 'driver_armada' as ModuleId, label: 'Armada & Perawatan', icon: Truck, badge: fleetAlerts.length > 0 ? `${fleetAlerts.length} Alert` : 'Normal' },
              ].map(({ id, label, icon: IconComp, badge }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  className="neu-inset p-3 rounded-2xl text-left hover:border-sky-400/50 border border-slate-700/40 cursor-pointer flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-1">
                    <IconComp className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="text-[10px] font-extrabold text-[#94A3B8] truncate">{badge}</span>
                  </div>
                  <span className="text-xs font-extrabold text-[#F8FAFC] truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </BentoCard>
      )}

      {/* Panel Penugasan Harian Tim Lapangan (Admin Aplikasi & Admin Kantor) */}
      {isOfficeOrSuperAdmin(user.role) &&
        token &&
        onRefresh &&
        onNotify && (
          <BentoCard className="no-print">
            <PenugasanHarianPanel
              token={token}
              user={user}
              data={data}
              onRefresh={onRefresh}
              onNotify={onNotify}
              compact
            />
          </BentoCard>
        )}

      {/* Ringkasan KPI Proyek Skala Rp Miliar */}
      {proyekSummary.count > 0 && (
        <BentoCard className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">Total Nilai Proyek</p>
              <p className="text-xl font-extrabold dark-metallic-number">{formatMiliar(proyekSummary.totalNilai)}</p>
              <p className="text-[11px] text-[#94A3B8]">{proyekSummary.count} kontrak aktif</p>
            </div>
          </div>
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">% Progres Fisik</p>
              <p className="text-xl font-extrabold dark-metallic-number">{proyekSummary.avgPct}%</p>
              <div className="w-full h-2 rounded-full bg-slate-800/80 overflow-hidden">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${proyekSummary.avgPct}%` }} />
              </div>
            </div>
          </div>
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">Dana Terpakai</p>
              <p className="text-xl font-extrabold dark-metallic-number">{formatMiliar(proyekSummary.totalDana)}</p>
              <p className="text-[11px] text-[#94A3B8]">Realisasi kumulatif</p>
            </div>
          </div>
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">Sisa Anggaran</p>
              <p className="text-xl font-extrabold dark-metallic-number">{formatMiliar(proyekSummary.sisa)}</p>
              <p className="text-[11px] text-[#94A3B8]">Saldo kontrak tersisa</p>
            </div>
          </div>
        </BentoCard>
      )}

      {/* Panel Alur Persetujuan Proyek Berjenjang (Dirtek -> Dirkeu -> Dirut -> Kepala Mandor -> Mandor -> Laden) */}
      {token &&
        onRefresh &&
        onNotify &&
        (isDirectorRole(user.role) ||
          isOfficeOrSuperAdmin(user.role) ||
          user.role === 'kepala_mandor' ||
          user.role === 'mandor') && (
          <div id="approval-dirut-section" className="no-print scroll-mt-6">
            <BentoCard>
              <ProjectApprovalWorkflowPanel
                data={data}
                user={user}
                token={token}
                onRefresh={onRefresh}
                onNotify={onNotify}
                compact
                defaultOpenForm={false}
                onOpenProyek={() => onNavigate('proyek')}
              />
            </BentoCard>
          </div>
        )}

      {/* Peringatan Armada H-7 & Kondisi Crane (3 Direktur + Admin Aplikasi & Admin Kantor) */}
      {(isDirectorRole(user.role) || isOfficeOrSuperAdmin(user.role)) && fleetAlerts.length > 0 && (
        <BentoCard className="silver-frame-3d no-print">
          <div className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-3 border-amber-500/35">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Truck className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold text-amber-400">
                    Peringatan Armada H-7 &amp; Crane ({fleetAlerts.length} Unit)
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    Dikirim otomatis ke Direktur Keuangan, Direktur Utama &amp; Direktur Teknik
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('driver_armada')}
                className="btn-neu px-3 py-1.5 !rounded-xl text-xs font-bold cursor-pointer"
              >
                Buka Armada &amp; Perawatan
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {fleetAlerts.map((h) => (
                <div key={h.unit.id} className="neu-inset p-3 rounded-xl border border-rose-500/35 space-y-1">
                  <p className="text-xs font-extrabold text-[#F8FAFC]">
                    {h.unit.kode_unit} · {h.unit.plat_nomor}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] truncate">{h.unit.nama_unit}</p>
                  <p className="text-[11px] font-bold text-rose-400">
                    {h.urgentReasons.join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </BentoCard>
      )}

      {/* Preview Laporan Progres Laden Terbaru */}
      {recentLaden.length > 0 && (
        <BentoCard className="silver-frame-3d no-print">
          <div className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-sky-400" />
                <p className="text-sm font-extrabold text-[#F8FAFC]">Laporan Progres Laden Terbaru</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('proyek')}
                className="btn-neu px-3 py-1.5 !rounded-xl text-xs font-bold cursor-pointer"
              >
                Buka Proyek &amp; Progres
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {recentLaden.map((rep) => (
                <div key={rep.id} className="neu-inset p-3 rounded-xl space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#F8FAFC] truncate">{rep.nama_sub}</span>
                    <span className="text-xs font-extrabold text-emerald-400 shrink-0">{rep.progres_persen}%</span>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] truncate">{rep.catatan}</p>
                  <p className="text-[10px] text-slate-400">{rep.pelapor_nama} · {formatTanggal(rep.tanggal)} {rep.waktu}</p>
                </div>
              ))}
            </div>
          </div>
        </BentoCard>
      )}

      {/* Sinkronisasi Real-Time Manifest Tim & Alat yang Dibawa ke Lapangan */}
      {token && onRefresh && (
        <BentoCard className="no-print">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ManifestTimPanel
              data={data}
              user={user}
              token={token}
              canCreate={isOfficeOrSuperAdmin(user.role)}
              canUpdateStatus={isOfficeOrSuperAdmin(user.role)}
              compact
              title="Manifest Keberangkatan Hari Ini"
              subtitle="Update real-time Driver, Mandor & Laden di lapangan."
              onRefresh={onRefresh}
              onToast={(type, text) => onNotify?.(text, type === 'error' ? 'error' : 'success')}
            />
            <AlatDibawaPanel
              data={data}
              token={token}
              mode={isOfficeOrSuperAdmin(user.role) ? 'kepala_gudang' : 'readonly'}
              compact
              title="Alat Dibawa ke Lapangan (Terbaru)"
              subtitle="Rekap alat proyek yang dibawa tim dari input Laden."
              onRefresh={onRefresh}
              onToast={(type, text) => onNotify?.(text, type === 'error' ? 'error' : 'success')}
            />
          </div>
        </BentoCard>
      )}

      {/* Peringatan Jatuh Tempo Piutang */}
      {urgentPiutang.length > 0 && (
        <BentoCard className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[#EF4444]/35">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/40 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#EF4444]">
                  Peringatan Jatuh Tempo Piutang ({urgentPiutang.length} Tagihan)
                </p>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {urgentPiutang
                    .map((p) => {
                      const days = getDaysUntil(p.jatuh_tempo);
                      const label =
                        days < 0 ? `lewat ${Math.abs(days)} hari` : days === 0 ? 'hari ini' : `${days} hari lagi`;
                      return `${p.nomor_invoice} (${p.nama_pihak}: ${formatRupiah(p.sisa_piutang)}, ${label})`;
                    })
                    .join(' · ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('piutang')}
              className="btn-silver-neu-3d px-4 py-2.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer no-print"
            >
              Tindak Lanjuti Piutang
            </button>
          </div>
        </BentoCard>
      )}

      {/* Blok Tanda Tangan Resmi Direktur PT SMSI (khusus cetak/PDF) */}
      <div className="print-only pt-10">
        <div className="flex justify-end">
          <div className="text-center w-72 text-xs text-slate-800">
            <p>Mengetahui / Menyetujui,</p>
            <p className="font-semibold">Direktur / Owner PT Sentosa Makmur Sejahtera Indonesia</p>
            <div className="h-16" />
            <p className="font-bold underline uppercase tracking-wide">Direktur Utama</p>
          </div>
        </div>
      </div>
    </BentoContainer>
  );
};
