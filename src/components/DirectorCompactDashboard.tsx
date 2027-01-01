import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  Fuel,
  Gauge,
  LayoutDashboard,
  MapPin,
  PackagePlus,
  Printer,
  Receipt,
  Shield,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { AppDataset, ModuleId, UserProfile } from '../types';
import { isGlobalViewerRole } from '../types';
import {
  exportLaporanBulananExcel,
  exportLaporanBulananPdf,
  exportLaporanGabunganDivisiExcel,
  exportLaporanGabunganDivisiPdf,
} from '../utils/export';
import { evaluateFleetHealth } from '../utils/fleetMaintenance';
import { NAMA_BULAN, formatRupiah, formatTanggal } from '../utils/format';
import { calcProjectProgress } from '../utils/projectWorkflow';
import { AnimatedRupiahCounter } from './AnimatedRupiahCounter';
import type { CategorySlice } from './charts/FinancialCharts3D';
import { FinancialChartsWideStack } from './charts/FinancialChartsWideStack';
import { CompanyLogo } from './CompanyLogo';
import { ExcelImportModalButton } from './ExcelImportModalButton';
import { FeatureHeader } from './FeatureHeader';
import { PersiapanKeberangkatanFeedCard } from './PersiapanKeberangkatanFeedCard';
import { SuratJalanPdfFeedCard } from './SuratJalanPdfFeedCard';

interface DirectorCompactDashboardProps {
  data: AppDataset;
  user: UserProfile;
  bulan: number;
  tahun: number;
  onChangeBulan: (bulan: number) => void;
  onChangeTahun: (tahun: number) => void;
  onNavigate: (mod: ModuleId) => void;
  categoryChartData: CategorySlice[];
  kinerjaStats: {
    list: ReturnType<typeof import('../utils/kinerja').computeEmployeePerformance>[];
    avgSkor: number;
    tepatWaktuHariIni: number;
    todayWib: string;
  };
  totalSaldo: number;
  pemasukanBulan: number;
  pengeluaranBulan: number;
  totalPiutangBelumLunas: number;
  arusKasCount: number;
  pendingApprovalExpenses: number;
  token?: string;
  onRefresh?: () => Promise<void>;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

function formatCompactRp(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs === 0) return 'Rp 0';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  return formatRupiah(val);
}

export const DirectorCompactDashboard: React.FC<DirectorCompactDashboardProps> = ({
  data,
  user,
  bulan,
  tahun,
  onChangeBulan,
  onChangeTahun,
  onNavigate,
  kinerjaStats,
  totalSaldo,
  pemasukanBulan,
  pengeluaranBulan,
  totalPiutangBelumLunas,
  arusKasCount,
  token,
  onRefresh,
  onNotify,
}) => {
  const isAdminApp = user.role === 'admin_aplikasi';
  const isAdminKantor = user.role === 'admin_kantor';
  const isManagerTeknik = user.role === 'manager_teknik';
  const isDirkeu = user.role === 'direktur_keuangan';

  const [selectedExpenseCategory, setSelectedExpenseCategory] = useState<string | null>(null);

  const proyekList = useMemo(() => data.proyek || [], [data.proyek]);
  const monthPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;

  const proyekSummary = useMemo(() => {
    const totalNilai = proyekList.reduce((s, p) => s + (Number(p.nilai_kontrak) || 0), 0);
    const totalDana = proyekList.reduce((s, p) => s + (Number(p.dana_terpakai) || 0), 0);
    const sisa = Math.max(0, totalNilai - totalDana);
    const avgPct =
      proyekList.length > 0
        ? Math.round(
            proyekList.reduce((acc, p) => acc + calcProjectProgress(p), 0) / proyekList.length
          )
        : 0;
    const waitingDirkeuCount = proyekList.filter((p) => p.status === 'Menunggu Dirkeu').length;
    const waitingDirutCount = proyekList.filter((p) => p.status === 'Menunggu Dirut').length;
    const revisiCount = proyekList.filter((p) => p.status === 'Perlu Revisi').length;
    return {
      count: proyekList.length,
      totalNilai,
      totalDana,
      sisa,
      avgPct,
      waitingDirkeuCount,
      waitingDirutCount,
      revisiCount,
    };
  }, [proyekList]);

  const netCashflow = pemasukanBulan - pengeluaranBulan;

  const fleetAlerts = useMemo(
    () => evaluateFleetHealth(data.armada || []).filter((h) => h.hasH7Alert || h.hasCraneAlert),
    [data.armada]
  );

  const servisBulanIni = useMemo(() => {
    const list = (data.servis_armada || []).filter((s) =>
      (s.tanggal || '').startsWith(monthPrefix)
    );
    const totalBiaya = list.reduce((acc, s) => acc + (Number(s.biaya) || 0), 0);
    return { list, totalBiaya };
  }, [data.servis_armada, monthPrefix]);

  const pendingPengajuanAlat = useMemo(
    () =>
      (data.pengajuan_alat || []).filter(
        (p) =>
          p.status === 'Menunggu Persetujuan' ||
          p.status === 'Disetujui Keuangan' ||
          p.status === 'Perlu Revisi'
      ),
    [data.pengajuan_alat]
  );

  const sdmSummary = useMemo(() => {
    const payrollList = (data.payroll || []).filter(
      (p) => p.bulan === bulan && p.tahun === tahun
    );
    const makanList = (data.makan_bbm || []).filter((m) =>
      (m.tanggal || '').startsWith(monthPrefix)
    );
    const totalPayroll = payrollList.reduce((s, p) => s + (Number(p.total_bersih) || 0), 0);
    const totalMakan = makanList.reduce((s, m) => s + (Number(m.nominal) || 0), 0);
    return {
      totalSdm: totalPayroll + totalMakan,
    };
  }, [data.payroll, data.makan_bbm, bulan, tahun, monthPrefix]);

  const rekeningBreakdown = useMemo(() => {
    if (!data.rekening || data.rekening.length === 0) return 'Belum ada rekening aktif di database';
    return data.rekening.map((r) => `${r.nama_bank}: ${formatCompactRp(r.saldo_berjalan)}`).join(' · ');
  }, [data.rekening]);

  // Data perbandingan anggaran vs realisasi proyek (100% murni dari DB)
  const budgetBars = useMemo(() => {
    const items = proyekList.slice(0, 6).map((p) => ({
      id: p.id,
      kode: p.kode_proyek,
      nama: p.nama_proyek,
      anggaran: Number(p.nilai_kontrak) || 0,
      realisasi: Number(p.dana_terpakai) || 0,
      progres: calcProjectProgress(p),
    }));
    const maxVal = Math.max(
      1,
      ...items.map((x) => Math.max(x.anggaran, x.realisasi))
    );
    return { items, maxVal };
  }, [proyekList]);

  // Data distribusi anggaran & modal kerja untuk 3D Pie Chart (100% real-time Supabase)
  const budgetDistributionSlices = useMemo<CategorySlice[]>(
    () => [
      { name: 'Anggaran Proyek Terpakai', total: proyekSummary.totalDana },
      { name: 'Sisa Anggaran Kontrak', total: proyekSummary.sisa },
      { name: 'Saldo Kas Rekening', total: Math.max(0, totalSaldo) },
      { name: 'Beban Tim & Payroll', total: sdmSummary.totalSdm },
      { name: 'Perawatan Armada', total: servisBulanIni.totalBiaya },
    ],
    [
      proyekSummary.totalDana,
      proyekSummary.sisa,
      totalSaldo,
      sdmSummary.totalSdm,
      servisBulanIni.totalBiaya,
    ]
  );

  const headerInfo = useMemo(() => {
    if (isAdminApp) {
      return {
        title: 'Super Admin Control Center · Admin Aplikasi',
        subtitle: `Periode ${NAMA_BULAN[bulan - 1]} ${tahun} · ${data.rekening.length} rekening aktif · Akses penuh input manual, edit data & RBAC`,
        modeText: 'Akses Penuh Super Admin & Manajemen Data',
      };
    }
    if (isAdminKantor) {
      return {
        title: 'Rekap & Verifikasi Semua Divisi · Admin Kantor',
        subtitle: `Periode ${NAMA_BULAN[bulan - 1]} ${tahun} · Rekap Proyek, Pengeluaran, Pengajuan, Gudang, Tim & Armada Real-Time`,
        modeText: 'Rekap Multi-Divisi & Export Laporan Resmi',
      };
    }
    if (isManagerTeknik) {
      return {
        title: 'Dashboard Teknis & Lapangan · Manager Teknik',
        subtitle: `Periode ${NAMA_BULAN[bulan - 1]} ${tahun} · ${proyekSummary.count} pekerjaan terdaftar · ${(data.armada || []).length} unit armada · Real-time Supabase`,
        modeText: 'Monitoring Pekerjaan Teknis, Material PLN & Armada',
      };
    }
    if (isDirkeu) {
      return {
        title: 'Dashboard Keuangan Eksekutif · Direktur Keuangan',
        subtitle: `Periode ${NAMA_BULAN[bulan - 1]} ${tahun} · ${data.rekening.length} rekening kas · ${arusKasCount} mutasi · ACC biaya & SDM`,
        modeText: 'Validasi Biaya Tahap 2A, Arus Kas & Kontrol Pengeluaran',
      };
    }
    return {
      title: 'Executive Report View · Direktur Utama',
      subtitle: `Periode ${NAMA_BULAN[bulan - 1]} ${tahun} · ${data.rekening.length} rekening aktif · ${arusKasCount} mutasi bulan ini · Real-time Supabase`,
      modeText: 'Mode Baca Eksekutif & Validasi Final Proyek',
    };
  }, [isAdminApp, isAdminKantor, isManagerTeknik, isDirkeu, bulan, tahun, data.rekening.length, data.armada, proyekSummary.count, arusKasCount]);

  const roleQuickNavPills = useMemo<
    Array<{ id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }>
  >(() => {
    if (isAdminApp) {
      return [
        {
          id: 'kelola_pengguna',
          label: 'Kelola Pengguna & RBAC',
          icon: Shield,
          badge: data.pending_user_count || 0,
        },
        { id: 'pengaturan_absensi', label: 'Geofencing & Absensi', icon: MapPin },
        { id: 'arus_kas', label: 'Input Arus Kas', icon: Wallet },
        { id: 'pengeluaran', label: 'Input Pengeluaran', icon: FileText },
        { id: 'proyek', label: 'Edit Proyek & Sub', icon: Briefcase },
      ];
    }
    if (isManagerTeknik) {
      return [
        { id: 'proyek', label: 'Penambahan Pekerjaan', icon: Briefcase },
        { id: 'proyek', label: 'Progres Lapangan', icon: ClipboardList },
        { id: 'driver_armada', label: 'Armada & Blueprint CAD', icon: Truck },
        { id: 'rotasi_mandor', label: 'Tim & Absensi', icon: Users },
        { id: 'gudang_pengajuan', label: 'Pengajuan Teknis', icon: PackagePlus },
      ];
    }
    if (isDirkeu) {
      return [
        { id: 'arus_kas', label: 'Arus Kas 5 Rekening', icon: Wallet },
        { id: 'pengeluaran', label: 'Pengeluaran', icon: FileText },
        { id: 'gudang_pengajuan', label: 'Pengajuan & ACC', icon: PackagePlus },
        { id: 'payroll', label: 'Gaji, Makan & BBM', icon: Fuel },
        { id: 'driver_armada', label: 'Biaya Servis H-7', icon: Wrench },
      ];
    }
    if (isAdminKantor) {
      return [
        { id: 'proyek', label: 'Penambahan Pekerjaan', icon: Briefcase },
        { id: 'pengeluaran', label: 'Pengeluaran', icon: FileText },
        {
          id: 'gudang_pengajuan',
          label: 'Pengajuan',
          icon: PackagePlus,
          badge: pendingPengajuanAlat.length,
        },
        { id: 'material', label: 'Gudang', icon: Building2 },
        { id: 'rotasi_mandor', label: 'Tim & Absensi', icon: Users },
        {
          id: 'driver_armada',
          label: 'Armada',
          icon: Truck,
          badge: fleetAlerts.length,
        },
      ];
    }
    return [];
  }, [isAdminApp, isAdminKantor, isManagerTeknik, isDirkeu, data.pending_user_count, pendingPengajuanAlat.length, fleetAlerts.length]);

  return (
    <div className="space-y-4">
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
                {headerInfo.title} · Periode {NAMA_BULAN[bulan - 1]} {tahun}
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-[#475569]">
            <p>Dicetak oleh: {user.nama_lengkap}</p>
            <p>Tanggal Cetak: {formatTanggal(new Date().toISOString())}</p>
          </div>
        </div>
      </div>

      {/* HEADER EKSEKUTIF */}
      <div className="no-print">
        <FeatureHeader
          icon={LayoutDashboard}
          title={headerInfo.title}
          subtitle={headerInfo.subtitle}
          user={user}
        />
      </div>

      {/* TOOLBAR PERIODE & EXPORT RINGKAS */}
      <section className="dark-metallic-card p-3.5 sm:px-5 sm:py-3.5 flex flex-col gap-3 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              Periode
            </span>
            <div className="neu-inset px-3 py-1.5 flex items-center gap-1.5">
              <select
                value={bulan}
                onChange={(e) => onChangeBulan(Number(e.target.value))}
                aria-label="Filter Bulan"
                className="bg-transparent text-xs font-bold text-[#F8FAFC] outline-none cursor-pointer"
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
                onChange={(e) => onChangeTahun(Number(e.target.value))}
                aria-label="Filter Tahun"
                className="bg-transparent text-xs font-bold text-[#F8FAFC] outline-none cursor-pointer font-mono-num"
              >
                {[tahun - 1, tahun, tahun + 1].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-[11px] text-[#94A3B8] hidden sm:inline">
              {headerInfo.modeText}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExcelImportModalButton
              user={user}
              token={token}
              onRefresh={onRefresh}
              onNotify={onNotify}
              compact
            />
            <button
              type="button"
              onClick={() => exportLaporanBulananExcel(data, bulan, tahun, 'xlsx')}
              className="btn-silver-neu-3d min-h-[36px] px-3 py-1.5 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportLaporanBulananExcel(data, bulan, tahun, 'csv')}
              className="btn-neu min-h-[36px] px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#F8FAFC] shrink-0" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => exportLaporanBulananPdf(data, bulan, tahun)}
              className="btn-neu min-h-[36px] px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#F8FAFC] shrink-0" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-silver-neu-3d min-h-[36px] px-3 py-1.5 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Cetak</span>
            </button>
            {isGlobalViewerRole(user.role) && (
              <>
                <button
                  type="button"
                  onClick={() => exportLaporanGabunganDivisiExcel(data)}
                  className="btn-neu min-h-[36px] px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" />
                  <span>Rekap Divisi</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportLaporanGabunganDivisiPdf(data)}
                  className="btn-neu min-h-[36px] px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" />
                  <span>PDF Divisi</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Strip Akses Cepat Khusus Peran (Admin Aplikasi / Dirtek / Dirkeu) */}
        {roleQuickNavPills.length > 0 && (
          <div className="pt-2.5 border-t border-slate-400/15 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8] mr-1">
              {isAdminApp
                ? 'Akses Penuh Admin:'
                : isAdminKantor
                  ? 'Rekap Multi-Divisi:'
                  : isManagerTeknik
                    ? 'Fokus Teknis:'
                    : 'Fokus Keuangan:'}
            </span>
            {roleQuickNavPills.map((pill, idx) => {
              const IconComp = pill.icon;
              return (
                <button
                  key={`${pill.id}-${idx}`}
                  type="button"
                  onClick={() => onNavigate(pill.id)}
                  className="btn-neu min-h-[34px] px-3 py-1.5 !rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <IconComp className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                  <span>{pill.label}</span>
                  {typeof pill.badge === 'number' && pill.badge > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono-num font-extrabold">
                      {pill.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 8 KARTU STATISTIK KPI UTAMA (1 KOLOM MOBILE -> 2 KOLOM TABLET -> 4 KOLOM DESKTOP) */}
      {isManagerTeknik ? (
        (() => {
          const allJobs = data.proyek || [];
          const plnUp3Jobs = allJobs.filter(
            (p) =>
              p.pemberi_kerja === 'PLN UP3 Pekalongan' ||
              String(p.klien || '').toLowerCase().includes('pekalongan') ||
              (p.sumber_klien === 'PLN' && !p.pemberi_kerja)
          );
          const runningJobs = allJobs.filter((p) => {
            const pct = Number(p.progres_total_persen ?? 0);
            return p.status !== 'Selesai' && p.status !== 'Ditolak' && (p.status === 'Berjalan' || p.status === 'Diserahkan ke Lapangan' || (pct > 0 && pct < 100));
          });
          const completedJobs = allJobs.filter(
            (p) => p.status === 'Selesai' || Number(p.progres_total_persen ?? 0) >= 100
          );
          const activeFleetReady = Math.max(0, (data.armada || []).length - fleetAlerts.length);
          return (
            <section
              aria-label="4 Kartu KPI Pekerjaan Teknis Manager Teknik"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
            >
              {/* Card 1 — Total Pekerjaan Terdaftar */}
              <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                    <span>Total Pekerjaan Terdaftar</span>
                  </span>
                </div>
                <p className="text-2xl sm:text-3xl lg:text-[26px] xl:text-[30px] font-bold dark-metallic-number tracking-tight leading-tight">
                  {allJobs.length}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Seluruh paket pekerjaan aktif di database
                </p>
              </div>

              {/* Card 2 — Pekerjaan PLN UP3 Pekalongan */}
              <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Pekerjaan PLN UP3 Pekalongan</span>
                  </span>
                </div>
                <p className="text-2xl sm:text-3xl lg:text-[26px] xl:text-[30px] font-bold dark-metallic-number tracking-tight leading-tight">
                  {plnUp3Jobs.length}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  {plnUp3Jobs.filter((p) => p.sub_kategori === 'PB/PD').length} PB/PD ·{' '}
                  {plnUp3Jobs.filter((p) => p.sub_kategori === 'HAR').length} HAR ·{' '}
                  {plnUp3Jobs.filter((p) => p.sub_kategori === 'AI').length} AI
                </p>
              </div>

              {/* Card 3 — Pekerjaan Sedang Berjalan */}
              <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Pekerjaan Sedang Berjalan</span>
                  </span>
                </div>
                <p className="text-2xl sm:text-3xl lg:text-[26px] xl:text-[30px] font-bold dark-metallic-number tracking-tight leading-tight">
                  {runningJobs.length}
                </p>
                <div className="space-y-1">
                  <div className="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#CBD5E1] to-[#FFFFFF]"
                      style={{ width: `${Math.min(100, Math.max(0, proyekSummary.avgPct))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#94A3B8]">
                    Rata-rata progres lapangan {proyekSummary.avgPct}%
                  </p>
                </div>
              </div>

              {/* Card 4 — Pekerjaan Selesai 100% */}
              <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                    <span>Pekerjaan Selesai 100%</span>
                  </span>
                </div>
                <p className="text-2xl sm:text-3xl lg:text-[26px] xl:text-[30px] font-bold dark-metallic-number tracking-tight leading-tight">
                  {completedJobs.length}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Armada siap {activeFleetReady}/{(data.armada || []).length} · Tim hadir {kinerjaStats.tepatWaktuHariIni}/{kinerjaStats.list.length}
                </p>
              </div>
            </section>
          );
        })()
      ) : (
        <section
          aria-label="8 Kartu KPI Utama"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
        >
          {/* Kartu 1 — Total Saldo Seluruh Rekening */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5 min-w-0">
                <Wallet className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                <span>Total Saldo Rekening</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              <AnimatedRupiahCounter value={totalSaldo} duration={1.4} />
            </p>
            <p className="text-[11px] text-[#94A3B8] break-words" title={rekeningBreakdown}>
              {rekeningBreakdown}
            </p>
          </div>

          {/* Kartu 2 — Pemasukan (Masuk) */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5 min-w-0">
                <ArrowUpRight className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                <span>Pemasukan (Masuk)</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              <AnimatedRupiahCounter value={pemasukanBulan} duration={1.4} />
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {NAMA_BULAN[bulan - 1]} {tahun} ·{' '}
              {data.arus_kas.filter((k) => k.tanggal.startsWith(monthPrefix) && k.tipe === 'MASUK').length}{' '}
              mutasi
            </p>
          </div>

          {/* Kartu 3 — Pengeluaran (Keluar) */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5 min-w-0">
                <ArrowDownRight className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
                <span>Pengeluaran (Keluar)</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              <AnimatedRupiahCounter value={pengeluaranBulan} duration={1.4} />
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              Selisih: <span className="dark-metallic-number font-bold">{formatCompactRp(netCashflow)}</span>
            </p>
          </div>

          {/* Kartu 4 — Total Piutang / Kinerja Tim */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5 min-w-0">
                <Receipt className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <span>Piutang &amp; Kinerja</span>
              </span>
              <span className="text-[11px] font-extrabold dark-metallic-number shrink-0">
                {kinerjaStats.avgSkor.toFixed(0)}%
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              <AnimatedRupiahCounter value={totalPiutangBelumLunas} duration={1.4} />
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {data.piutang.filter((p) => p.status !== 'Lunas').length} tagihan · Hadir{' '}
              {kinerjaStats.tepatWaktuHariIni}/{kinerjaStats.list.length}
            </p>
          </div>

          {/* Kartu 5 — Total Nilai Proyek */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5 min-w-0">
                <Briefcase className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                <span>Total Nilai Proyek</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {proyekSummary.totalNilai > 0 ? formatCompactRp(proyekSummary.totalNilai) : 'Rp 0'}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {proyekSummary.count > 0 ? `${proyekSummary.count} proyek aktif` : 'Rp 0 · 0 Proyek aktif'}
            </p>
          </div>

          {/* Kartu 6 — % Progres Fisik */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5 min-w-0">
                <Gauge className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                <span>% Progres Fisik</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {proyekSummary.avgPct}%
            </p>
            <div className="space-y-1">
              <div className="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#CBD5E1] to-[#FFFFFF]"
                  style={{ width: `${Math.min(100, Math.max(0, proyekSummary.avgPct))}%` }}
                />
              </div>
              <p className="text-[11px] text-[#94A3B8]">Sinkron laporan lapangan</p>
            </div>
          </div>

          {/* Kartu 7 — Dana Terpakai */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5 min-w-0">
                <Coins className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <span>Dana Terpakai</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {proyekSummary.totalDana > 0 ? formatCompactRp(proyekSummary.totalDana) : 'Rp 0'}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {proyekSummary.totalNilai > 0
                ? `Serapan ${Math.round((proyekSummary.totalDana / proyekSummary.totalNilai) * 100)}%`
                : 'Realisasi kumulatif Rp 0'}
            </p>
          </div>

          {/* Kartu 8 — Sisa Anggaran */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5 min-w-0">
                <Wallet className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" />
                <span>Sisa Anggaran</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {proyekSummary.sisa > 0 ? formatCompactRp(proyekSummary.sisa) : 'Rp 0'}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {proyekSummary.totalNilai > 0 ? 'Saldo kontrak tersisa' : 'Belum ada sisa kontrak'}
            </p>
          </div>
        </section>
      )}

      {/* BARIS 2: VISUALISASI 4 GRAFIK PERSEGI PANJANG PENUH (1 GRAFIK PER BARIS) */}
      <section
        aria-label="Visualisasi Keuangan dan Anggaran Proyek"
        className="w-full grid grid-cols-1 gap-5"
      >
        {isManagerTeknik ? (
          <div className="w-full dark-metallic-card !rounded-[32px] p-5 sm:p-6 flex flex-col gap-4">
            <div className="relative z-10 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                    Progres &amp; Distribusi Pekerjaan Teknis
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Rata-rata progres {proyekSummary.avgPct}% dari {proyekSummary.count} pekerjaan terdaftar · Pemantauan armada &amp; tim lapangan
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('proyek')}
                  className="btn-silver-neu-3d min-h-[36px] px-4 py-1.5 text-xs font-extrabold cursor-pointer shrink-0"
                >
                  Buka Penambahan Pekerjaan
                </button>
              </div>

              {budgetBars.items.length === 0 ? (
                <div className="neu-inset rounded-2xl min-h-[200px] p-6 flex flex-col items-center justify-center text-center gap-2">
                  <Gauge className="w-8 h-8 text-[#94A3B8]" />
                  <p className="text-sm font-extrabold text-[#F8FAFC]">
                    Belum Ada Pekerjaan Terdaftar
                  </p>
                  <p className="text-xs text-[#94A3B8] max-w-sm">
                    Klik tombol Buka Penambahan Pekerjaan untuk mencatat pekerjaan PLN UP3 Pekalongan, Key Point, Pelanggan, atau mitra lainnya.
                  </p>
                </div>
              ) : (
                <div className="neu-inset rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between text-xs text-[#94A3B8] font-bold">
                    <span>Progres Real-Time per Pekerjaan</span>
                    <span className="dark-metallic-number text-xs">{budgetBars.items.length} Pekerjaan</span>
                  </div>
                  <div className="space-y-3 overflow-y-auto max-h-[260px] pr-1">
                    {budgetBars.items.map((row) => (
                      <div key={row.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#F8FAFC] truncate">
                            {row.kode} · {row.nama}
                          </span>
                          <span className="dark-metallic-number text-xs font-extrabold shrink-0">
                            {row.progres}%
                          </span>
                        </div>
                        <div className="w-full h-3 rounded-full bg-slate-800/90 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#CBD5E1] to-[#FFFFFF]"
                            style={{ width: `${Math.min(100, Math.max(2, row.progres))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <FinancialChartsWideStack
            data={data}
            bulan={bulan}
            tahun={tahun}
            totalSaldo={totalSaldo}
            pengeluaranBulan={pengeluaranBulan}
            budgetDistributionSlices={budgetDistributionSlices}
            selectedCategory={selectedExpenseCategory}
            onSelectCategory={setSelectedExpenseCategory}
            onNavigateProyek={() => onNavigate('proyek')}
            onNavigatePengeluaran={() => onNavigate('pengeluaran')}
          />
        )}
      </section>

      {/* Feed Real-Time Dokumen Scan Surat Jalan (PDF -> Admin Kantor & Manager Teknik) */}
      {(isManagerTeknik || isAdminKantor || isAdminApp) && (
        <div className="no-print">
          <SuratJalanPdfFeedCard
            notifications={data.notifikasi || []}
            proyekList={data.proyek || []}
            onOpenProyek={() => onNavigate('proyek')}
          />
        </div>
      )}

      {/* Feed Real-Time Laporan Persiapan Keberangkatan (Laden -> Staf Teknik, Manager Teknik, Admin Kantor, Admin Aplikasi) */}
      <div className="no-print">
        <PersiapanKeberangkatanFeedCard
          items={data.persiapan_keberangkatan || []}
          maxItems={4}
          onOpenAll={() => onNavigate('persiapan_keberangkatan')}
        />
      </div>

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
    </div>
  );
};
