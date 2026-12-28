import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CandlestickChart,
  CheckCircle2,
  ClipboardList,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  Fuel,
  Gauge,
  History,
  LayoutDashboard,
  MapPin,
  PackagePlus,
  PieChart as PieChartIcon,
  Printer,
  Receipt,
  Shield,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { AppDataset, ModuleId, UserProfile } from '../types';
import { ROLE_LABELS, isGlobalViewerRole } from '../types';
import {
  exportLaporanBulananExcel,
  exportLaporanBulananPdf,
  exportLaporanGabunganDivisiExcel,
  exportLaporanGabunganDivisiPdf,
} from '../utils/export';
import { evaluateFleetHealth } from '../utils/fleetMaintenance';
import { NAMA_BULAN, formatRupiah, formatTanggal, formatWaktu } from '../utils/format';
import { calcProjectProgress } from '../utils/projectWorkflow';
import { AnimatedRupiahCounter } from './AnimatedRupiahCounter';
import {
  CandlestickCashChart,
  CashFlowLine3DChart,
  ExpensePie3DChart,
  type CategorySlice,
} from './charts/FinancialCharts3D';
import { CompanyLogo } from './CompanyLogo';
import { FeatureHeader } from './FeatureHeader';
import { ManifestTimPanel } from './ManifestTimPanel';
import { PenugasanHarianPanel } from './PenugasanHarianPanel';
import { ProjectApprovalWorkflowPanel } from './ProjectApprovalWorkflowPanel';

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

type CashChartTab = 'line' | 'candle';
type RightChartTab = 'anggaran' | 'pie';
type OpsTab =
  | 'approval'
  | 'rekening'
  | 'pengajuan_teknis'
  | 'sdm'
  | 'penugasan'
  | 'armada'
  | 'laden'
  | 'manifest'
  | 'audit'
  | 'kinerja';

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
  categoryChartData,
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
  const isDirtek = user.role === 'direktur_teknik';
  const isDirkeu = user.role === 'direktur_keuangan';

  const [cashChartTab, setCashChartTab] = useState<CashChartTab>('line');
  const [rightChartTab, setRightChartTab] = useState<RightChartTab>(
    isDirkeu ? 'pie' : 'anggaran'
  );
  const [activeOpsTab, setActiveOpsTab] = useState<OpsTab>('approval');
  const [showAllKinerja, setShowAllKinerja] = useState(false);

  // Dengarkan event dari navigasi radial mobile "Approval / Pengajuan"
  useEffect(() => {
    const onFocusApproval = () => setActiveOpsTab('approval');
    window.addEventListener('smsi:focus-dirut-approval', onFocusApproval);
    return () => window.removeEventListener('smsi:focus-dirut-approval', onFocusApproval);
  }, []);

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

  const pendingPengeluaran = useMemo(
    () => (data.pengeluaran || []).filter((e) => e.status === 'Diajukan'),
    [data.pengeluaran]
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
    const unpaidPayroll = payrollList.filter((p) => p.status !== 'Dibayar').length;
    const unpaidMakan = makanList.filter((m) => m.status_bayar !== 'Dibayar').length;
    return {
      payrollCount: payrollList.length,
      makanCount: makanList.length,
      totalPayroll,
      totalMakan,
      totalSdm: totalPayroll + totalMakan,
      unpaidPayroll,
      unpaidMakan,
    };
  }, [data.payroll, data.makan_bbm, bulan, tahun, monthPrefix]);

  const recentLaden = useMemo(() => (data.laporan_laden || []).slice(0, 8), [data.laporan_laden]);
  const manifestCount = (data.manifest_keberangkatan || []).length;
  const auditLogs = useMemo(() => (data.audit_logs || []).slice(0, 20), [data.audit_logs]);

  const displayedKinerja = showAllKinerja
    ? kinerjaStats.list
    : kinerjaStats.list.slice(0, 5);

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
    if (isDirtek) {
      return {
        title: 'Dashboard Teknis & Lapangan · Direktur Teknik',
        subtitle: `Periode ${NAMA_BULAN[bulan - 1]} ${tahun} · ${proyekSummary.count} proyek aktif · ${(data.armada || []).length} unit armada · Real-time Supabase`,
        modeText: 'Pengajuan Proyek Tahap 1, Progres & Armada CAD',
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
  }, [isAdminApp, isAdminKantor, isDirtek, isDirkeu, bulan, tahun, data.rekening.length, data.armada, proyekSummary.count, arusKasCount]);

  const opsTabs = useMemo<
    Array<{
      id: OpsTab;
      label: string;
      shortLabel: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      badgeTone?: 'amber' | 'rose' | 'neutral';
    }>
  >(() => {
    if (isDirtek) {
      return [
        {
          id: 'approval',
          label: 'Ajukan Proyek & Estimasi (Tahap 1)',
          shortLabel: 'Proyek & Pengajuan',
          icon: Briefcase,
          badge: proyekSummary.waitingDirkeuCount + proyekSummary.revisiCount,
          badgeTone: proyekSummary.revisiCount > 0 ? 'rose' : proyekSummary.waitingDirkeuCount > 0 ? 'amber' : 'neutral',
        },
        {
          id: 'laden',
          label: 'Laporan Progres Lapangan Real-Time',
          shortLabel: 'Progres Lapangan',
          icon: ClipboardList,
          badge: (data.laporan_laden || []).length,
          badgeTone: 'neutral',
        },
        {
          id: 'armada',
          label: 'Armada & Perawatan Blueprint CAD',
          shortLabel: 'Armada H-7',
          icon: Truck,
          badge: fleetAlerts.length,
          badgeTone: fleetAlerts.length > 0 ? 'rose' : 'neutral',
        },
        {
          id: 'manifest',
          label: 'Tim & Manifest Keberangkatan',
          shortLabel: 'Tim & Manifest',
          icon: Users,
          badge: manifestCount,
          badgeTone: 'neutral',
        },
        {
          id: 'pengajuan_teknis',
          label: 'Pengajuan Teknis & Servis',
          shortLabel: 'Pengajuan Teknis',
          icon: PackagePlus,
          badge: pendingPengajuanAlat.length,
          badgeTone: pendingPengajuanAlat.length > 0 ? 'amber' : 'neutral',
        },
        {
          id: 'kinerja',
          label: 'Kinerja Tim Lapangan',
          shortLabel: 'Kinerja Tim',
          icon: Award,
          badge: kinerjaStats.list.length,
          badgeTone: 'neutral',
        },
      ];
    }

    if (isDirkeu) {
      return [
        {
          id: 'approval',
          label: 'ACC Proyek Tahap 2A (Dirkeu)',
          shortLabel: 'ACC Tahap 2A',
          icon: CheckCircle2,
          badge: proyekSummary.waitingDirkeuCount,
          badgeTone: proyekSummary.waitingDirkeuCount > 0 ? 'amber' : 'neutral',
        },
        {
          id: 'rekening',
          label: 'Arus Kas 3 Rekening',
          shortLabel: 'Arus Kas',
          icon: Wallet,
          badge: data.rekening.length,
          badgeTone: 'neutral',
        },
        {
          id: 'pengajuan_teknis',
          label: 'Pengajuan & Beli Alat',
          shortLabel: 'Pengajuan ACC',
          icon: PackagePlus,
          badge: pendingPengajuanAlat.length + pendingPengeluaran.length,
          badgeTone: pendingPengajuanAlat.length + pendingPengeluaran.length > 0 ? 'amber' : 'neutral',
        },
        {
          id: 'sdm',
          label: 'Gaji, Makan & BBM',
          shortLabel: 'Gaji/BBM',
          icon: Fuel,
          badge: sdmSummary.unpaidPayroll + sdmSummary.unpaidMakan,
          badgeTone: sdmSummary.unpaidPayroll + sdmSummary.unpaidMakan > 0 ? 'amber' : 'neutral',
        },
        {
          id: 'armada',
          label: 'Notifikasi Biaya Servis Armada H-7',
          shortLabel: 'Servis H-7',
          icon: Truck,
          badge: fleetAlerts.length,
          badgeTone: fleetAlerts.length > 0 ? 'rose' : 'neutral',
        },
        {
          id: 'audit',
          label: 'Jejak Audit',
          shortLabel: 'Jejak Audit',
          icon: History,
          badge: (data.audit_logs || []).length,
          badgeTone: 'neutral',
        },
      ];
    }

    const dirutBase: Array<{
      id: OpsTab;
      label: string;
      shortLabel: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      badgeTone?: 'amber' | 'rose' | 'neutral';
    }> = [
      {
        id: 'approval',
        label: isAdminApp
          ? 'Approval & Input Proyek'
          : isAdminKantor
            ? 'Rekap Pipeline & Status Proyek'
            : 'Persetujuan Final Proyek Dirut',
        shortLabel: isAdminApp ? 'Proyek & ACC' : isAdminKantor ? 'Pipeline Proyek' : 'Approval Dirut',
        icon: CheckCircle2,
        badge:
          isAdminApp || isAdminKantor
            ? proyekSummary.waitingDirkeuCount + proyekSummary.waitingDirutCount
            : proyekSummary.waitingDirutCount,
        badgeTone:
          (isAdminApp || isAdminKantor
            ? proyekSummary.waitingDirkeuCount + proyekSummary.waitingDirutCount
            : proyekSummary.waitingDirutCount) > 0
            ? 'amber'
            : 'neutral',
      },
      ...(isAdminKantor
        ? [
            {
              id: 'rekening' as OpsTab,
              label: 'Rekap Saldo 3 Rekening Kas',
              shortLabel: 'Arus Kas',
              icon: Wallet,
              badge: data.rekening.length,
              badgeTone: 'neutral' as const,
            },
            {
              id: 'pengajuan_teknis' as OpsTab,
              label: 'Rekap Pengajuan Alat & Servis',
              shortLabel: 'Pengajuan',
              icon: PackagePlus,
              badge: pendingPengajuanAlat.length + pendingPengeluaran.length,
              badgeTone: (pendingPengajuanAlat.length + pendingPengeluaran.length > 0 ? 'amber' : 'neutral') as 'amber' | 'neutral',
            },
          ]
        : []),
      ...(isAdminApp
        ? [
            {
              id: 'penugasan' as OpsTab,
              label: 'Penugasan Harian Tim Lapangan',
              shortLabel: 'Penugasan',
              icon: Users,
              badge: (data.pekerja_lapangan || []).length,
              badgeTone: 'neutral' as const,
            },
          ]
        : []),
      {
        id: 'armada',
        label: 'Peringatan Armada H-7 & Crane',
        shortLabel: 'Armada H-7',
        icon: Truck,
        badge: fleetAlerts.length,
        badgeTone: fleetAlerts.length > 0 ? 'rose' : 'neutral',
      },
      {
        id: 'laden',
        label: 'Laporan Progres Laden',
        shortLabel: 'Progres Laden',
        icon: ClipboardList,
        badge: (data.laporan_laden || []).length,
        badgeTone: 'neutral',
      },
      {
        id: 'manifest',
        label: 'Manifest Keberangkatan',
        shortLabel: 'Manifest',
        icon: Truck,
        badge: manifestCount,
        badgeTone: 'neutral',
      },
      {
        id: 'audit',
        label: 'Jejak Audit',
        shortLabel: 'Jejak Audit',
        icon: History,
        badge: (data.audit_logs || []).length,
        badgeTone: 'neutral',
      },
      {
        id: 'kinerja',
        label: 'Kinerja Karyawan (Top 5)',
        shortLabel: 'Kinerja Tim',
        icon: Award,
        badge: kinerjaStats.list.length,
        badgeTone: 'neutral',
      },
    ];

    return dirutBase;
  }, [
    isDirtek,
    isDirkeu,
    isAdminApp,
    isAdminKantor,
    proyekSummary.waitingDirkeuCount,
    proyekSummary.waitingDirutCount,
    proyekSummary.revisiCount,
    data.laporan_laden,
    data.rekening.length,
    data.audit_logs,
    data.pekerja_lapangan,
    fleetAlerts.length,
    manifestCount,
    pendingPengajuanAlat.length,
    pendingPengeluaran.length,
    sdmSummary.unpaidPayroll,
    sdmSummary.unpaidMakan,
    kinerjaStats.list.length,
  ]);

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
    if (isDirtek) {
      return [
        { id: 'proyek', label: 'Proyek & Sub-Pekerjaan', icon: Briefcase },
        { id: 'proyek', label: 'Progres Lapangan', icon: ClipboardList },
        { id: 'driver_armada', label: 'Armada & Blueprint CAD', icon: Truck },
        { id: 'rotasi_mandor', label: 'Tim & Absensi', icon: Users },
        { id: 'gudang_pengajuan', label: 'Pengajuan Teknis', icon: PackagePlus },
      ];
    }
    if (isDirkeu) {
      return [
        { id: 'arus_kas', label: 'Arus Kas 3 Rekening', icon: Wallet },
        { id: 'pengeluaran', label: 'Pengeluaran', icon: FileText },
        { id: 'gudang_pengajuan', label: 'Pengajuan & ACC', icon: PackagePlus },
        { id: 'payroll', label: 'Gaji, Makan & BBM', icon: Fuel },
        { id: 'driver_armada', label: 'Biaya Servis H-7', icon: Wrench },
      ];
    }
    if (isAdminKantor) {
      return [
        { id: 'proyek', label: 'Proyek', icon: Briefcase },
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
  }, [isAdminApp, isAdminKantor, isDirtek, isDirkeu, data.pending_user_count, pendingPengajuanAlat.length, fleetAlerts.length]);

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
                  : isDirtek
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
      {isDirtek ? (
        <section
          aria-label="8 Kartu KPI Proyek dan Teknis"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
        >
          {/* Dirtek Card 1 — Total Nilai Proyek */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                <span>Total Nilai Proyek</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {proyekSummary.totalNilai > 0 ? formatCompactRp(proyekSummary.totalNilai) : 'Rp 0'}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {formatRupiah(proyekSummary.totalNilai)} · {proyekSummary.count} proyek
            </p>
          </div>

          {/* Dirtek Card 2 — % Progres Fisik */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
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
              <p className="text-[11px] text-[#94A3B8]">Rata-rata progres lapangan</p>
            </div>
          </div>

          {/* Dirtek Card 3 — Dana Terpakai Proyek */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <span>Dana Terpakai Proyek</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {proyekSummary.totalDana > 0 ? formatCompactRp(proyekSummary.totalDana) : 'Rp 0'}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {proyekSummary.totalNilai > 0
                ? `Serapan ${Math.round((proyekSummary.totalDana / proyekSummary.totalNilai) * 100)}% kontrak`
                : 'Realisasi kumulatif Rp 0'}
            </p>
          </div>

          {/* Dirtek Card 4 — Sisa Anggaran Proyek */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" />
                <span>Sisa Anggaran Proyek</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {proyekSummary.sisa > 0 ? formatCompactRp(proyekSummary.sisa) : 'Rp 0'}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {proyekSummary.totalNilai > 0 ? 'Saldo kontrak tersisa' : 'Belum ada sisa kontrak'}
            </p>
          </div>

          {/* Dirtek Card 5 — Pengajuan Proyek Tahap 1 */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <span>Proyek Menunggu / Revisi</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {proyekSummary.waitingDirkeuCount + proyekSummary.revisiCount}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {proyekSummary.waitingDirkeuCount} di Dirkeu · {proyekSummary.revisiCount} revisi
            </p>
          </div>

          {/* Dirtek Card 6 — Laporan Progres Lapangan */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                <span>Laporan Lapangan</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {(data.laporan_laden || []).length}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              Update progres fisik real-time tim
            </p>
          </div>

          {/* Dirtek Card 7 — Armada & Perawatan CAD */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" />
                <span>Armada &amp; Crane CAD</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {(data.armada || []).length} Unit
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {fleetAlerts.length > 0 ? `${fleetAlerts.length} unit alert H-7 / crane` : 'Seluruh unit kondisi siap'}
            </p>
          </div>

          {/* Dirtek Card 8 — Tim & Pengajuan Teknis */}
          <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                <span>Tim &amp; Pengajuan Teknis</span>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl lg:text-[22px] xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {kinerjaStats.tepatWaktuHariIni}/{kinerjaStats.list.length} Hadir
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {pendingPengajuanAlat.length} pengajuan alat/servis · Skor {kinerjaStats.avgSkor.toFixed(0)}%
            </p>
          </div>
        </section>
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

      {/* BARIS 2: VISUALISASI CHART RINGKAS 2 KOLOM */}
      <section
        aria-label="Visualisasi Keuangan dan Anggaran Proyek"
        className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch"
      >
        {/* Kiri: Progres Proyek (khusus Dirtek) atau Pergerakan Saldo Kas (Dirut / Admin / Dirkeu) */}
        {isDirtek ? (
          <div className="dark-metallic-card p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-[#F8FAFC]">
                  Chart Progres Fisik Proyek
                </h2>
                <p className="text-[11px] text-[#94A3B8]">
                  Rata-rata progres {proyekSummary.avgPct}% dari {proyekSummary.count} proyek aktif
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('proyek')}
                className="btn-silver-neu-3d min-h-[32px] px-3 py-1 text-[11px] font-extrabold cursor-pointer shrink-0"
              >
                Buka Proyek
              </button>
            </div>

            <div className="flex-1 min-w-0 flex flex-col">
              {budgetBars.items.length === 0 ? (
                <div className="neu-inset rounded-2xl flex-1 min-h-[260px] p-6 flex flex-col items-center justify-center text-center gap-2">
                  <Gauge className="w-8 h-8 text-[#94A3B8]" />
                  <p className="text-sm font-extrabold text-[#F8FAFC]">
                    Belum Ada Proyek Aktif (0%)
                  </p>
                  <p className="text-xs text-[#94A3B8] max-w-xs">
                    Ajukan proyek baru pada Panel Pengajuan Proyek Tahap 1 di bawah untuk mulai memantau progres fisik lapangan.
                  </p>
                </div>
              ) : (
                <div className="neu-inset rounded-2xl flex-1 min-h-[260px] p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between text-[11px] text-[#94A3B8] font-bold">
                    <span>Progres Real-Time per Proyek</span>
                    <span className="dark-metallic-number text-xs">{budgetBars.items.length} Proyek</span>
                  </div>
                  <div className="space-y-3 overflow-y-auto max-h-[250px] pr-1">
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
          <div className="dark-metallic-card p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-[#F8FAFC] truncate">
                  Pergerakan Saldo Kas
                </h2>
                <p className="text-[11px] text-[#94A3B8]">
                  {NAMA_BULAN[bulan - 1]} {tahun} · Data riil mutasi rekening Supabase
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCashChartTab('line')}
                  className={`min-h-[32px] px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    cashChartTab === 'line' ? 'btn-silver-neu-3d' : 'btn-neu'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Line</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCashChartTab('candle')}
                  className={`min-h-[32px] px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    cashChartTab === 'candle' ? 'btn-silver-neu-3d' : 'btn-neu'
                  }`}
                >
                  <CandlestickChart className="w-3.5 h-3.5" />
                  <span>Candle</span>
                </button>
              </div>
            </div>

            <div className="flex-1 min-w-0">
              {cashChartTab === 'line' ? (
                <CashFlowLine3DChart data={data} bulan={bulan} tahun={tahun} />
              ) : (
                <CandlestickCashChart data={data} bulan={bulan} tahun={tahun} />
              )}
            </div>
          </div>
        )}

        {/* Kanan: Diagram Batang Perbandingan Anggaran & Realisasi Proyek + Pie Chart Pengeluaran */}
        <div className="dark-metallic-card p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#F8FAFC] truncate">
                {rightChartTab === 'anggaran'
                  ? 'Anggaran & Realisasi Proyek'
                  : 'Proporsi Pengeluaran'}
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                {rightChartTab === 'anggaran'
                  ? `Kontrak ${formatCompactRp(proyekSummary.totalNilai)} · Sisa ${formatCompactRp(proyekSummary.sisa)}`
                  : `Distribusi beban biaya ${NAMA_BULAN[bulan - 1]} ${tahun}`}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setRightChartTab('anggaran')}
                className={`min-h-[32px] px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  rightChartTab === 'anggaran' ? 'btn-silver-neu-3d' : 'btn-neu'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Anggaran</span>
              </button>
              <button
                type="button"
                onClick={() => setRightChartTab('pie')}
                className={`min-h-[32px] px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  rightChartTab === 'pie' ? 'btn-silver-neu-3d' : 'btn-neu'
                }`}
              >
                <PieChartIcon className="w-3.5 h-3.5" />
                <span>Pie Biaya</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-w-0 flex flex-col">
            {rightChartTab === 'anggaran' ? (
              budgetBars.items.length === 0 ? (
                <div className="neu-inset rounded-2xl flex-1 min-h-[260px] p-6 flex flex-col items-center justify-center text-center gap-2">
                  <BarChart3 className="w-8 h-8 text-[#94A3B8]" />
                  <p className="text-sm font-extrabold text-[#F8FAFC]">
                    Belum Ada Proyek Aktif (Rp 0)
                  </p>
                  <p className="text-xs text-[#94A3B8] max-w-xs">
                    Total nilai kontrak, dana terpakai, dan sisa anggaran akan muncul otomatis setelah proyek nyata diajukan di database Supabase.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('proyek')}
                    className="btn-silver-neu-3d mt-2 min-h-[36px] px-4 py-1.5 text-xs font-extrabold cursor-pointer"
                  >
                    Buka Modul Proyek
                  </button>
                </div>
              ) : (
                <div className="neu-inset rounded-2xl flex-1 min-h-[260px] p-4 flex flex-col justify-between gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1.5 text-[#E2E8F0] font-bold">
                        <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-r from-[#CBD5E1] to-[#FFFFFF]" />
                        Anggaran Kontrak
                      </span>
                      <span className="flex items-center gap-1.5 text-[#94A3B8] font-bold">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#22C55E]" />
                        Realisasi Terpakai
                      </span>
                    </div>
                    <span className="dark-metallic-number text-xs">
                      {budgetBars.items.length} Proyek
                    </span>
                  </div>

                  <div className="space-y-3 overflow-y-auto max-h-[250px] pr-1">
                    {budgetBars.items.map((row) => {
                      const anggaranPct = Math.round((row.anggaran / budgetBars.maxVal) * 100);
                      const realisasiPct = Math.round((row.realisasi / budgetBars.maxVal) * 100);
                      return (
                        <div key={row.id} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#F8FAFC] truncate">
                              {row.kode} · {row.nama}
                            </span>
                            <span className="dark-metallic-number text-[11px] shrink-0">
                              {row.progres}%
                            </span>
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2.5 rounded-full bg-slate-800/90 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#94A3B8] to-[#FFFFFF]"
                                  style={{ width: `${Math.max(2, anggaranPct)}%` }}
                                />
                              </div>
                              <span className="dark-metallic-number text-[10px] w-20 text-right shrink-0">
                                {formatCompactRp(row.anggaran)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2.5 rounded-full bg-slate-800/90 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#22C55E]"
                                  style={{
                                    width: `${row.realisasi > 0 ? Math.max(2, realisasiPct) : 0}%`,
                                  }}
                                />
                              </div>
                              <span className="dark-metallic-number text-[10px] w-20 text-right shrink-0">
                                {formatCompactRp(row.realisasi)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )
            ) : (
              <ExpensePie3DChart slices={categoryChartData} bulan={bulan} tahun={tahun} />
            )}
          </div>
        </div>
      </section>

      {/* BARIS 3: PANEL TINDAK LANJUT & MONITORING TERPADU DALAM TAB */}
      <section
        id="approval-dirut-section"
        aria-label="Panel Tindak Lanjut dan Monitoring Terpadu"
        className="dark-metallic-card p-4 sm:p-5 space-y-4 scroll-mt-6 no-print"
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                {isDirtek
                  ? 'Tindak Lanjut Teknis & Pengajuan Proyek Terpadu'
                  : isDirkeu
                    ? 'Tindak Lanjut Keuangan, ACC & Arus Kas Terpadu'
                    : isAdminKantor
                      ? 'Rekapitulasi & Verifikasi Operasional Semua Divisi'
                      : 'Tindak Lanjut & Monitoring Operasional Terpadu'}
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                {isDirtek
                  ? 'Ajukan proyek baru & estimasi biaya ke Dirkeu, pantau progres lapangan, armada CAD, dan pengajuan teknis.'
                  : isDirkeu
                    ? 'Validasi proyek Tahap 2A, pantau 3 rekening kas, ACC pembelian alat/servis, gaji/BBM, serta peringatan servis H-7.'
                    : isAdminKantor
                      ? 'Pantau rekap proyek, pengeluaran, pengajuan divisi, gudang, tim & absensi, serta armada sebelum ekspor laporan PDF/Excel.'
                      : 'Pilih tab di bawah untuk meninjau persetujuan, armada, laporan lapangan, audit & kinerja tanpa scroll panjang.'}
              </p>
            </div>
          </div>

          {/* Baris Tab dengan Tombol Putih 3D Neumorphism untuk Tab Aktif */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {opsTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeOpsTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveOpsTab(tab.id)}
                  className={`min-h-[38px] px-3.5 py-2 text-xs font-extrabold flex items-center gap-2 shrink-0 whitespace-nowrap cursor-pointer ${
                    isActive ? 'btn-silver-neu-3d' : 'btn-neu'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.shortLabel}</span>
                  {typeof tab.badge === 'number' && (
                    <span
                      className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono-num font-extrabold ${
                        tab.badgeTone === 'rose'
                          ? 'bg-[#EF4444] text-white'
                          : tab.badgeTone === 'amber'
                            ? 'bg-[#F59E0B] text-[#090A0F]'
                            : isActive
                              ? 'bg-[#090A0F]/15 text-[#090A0F]'
                              : 'bg-slate-700/80 text-[#E2E8F0]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Isi Tab Aktif */}
        <div className="pt-1">
          {activeOpsTab === 'approval' &&
            (token && onRefresh && onNotify ? (
              <ProjectApprovalWorkflowPanel
                data={data}
                user={user}
                token={token}
                onRefresh={onRefresh}
                onNotify={onNotify}
                compact
                defaultOpenForm={isDirtek}
                onOpenProyek={() => onNavigate('proyek')}
              />
            ) : (
              <div className="neu-inset rounded-2xl p-6 text-center text-xs text-[#94A3B8]">
                Tidak ada antrean proyek menunggu persetujuan saat ini.
              </div>
            ))}

          {activeOpsTab === 'penugasan' &&
            isAdminApp &&
            token &&
            onRefresh &&
            onNotify && (
              <PenugasanHarianPanel
                token={token}
                user={user}
                data={data}
                onRefresh={onRefresh}
                onNotify={onNotify}
                compact
              />
            )}

          {activeOpsTab === 'rekening' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#94A3B8]">
                  Saldo real-time {data.rekening.length} rekening kas perusahaan (100% sinkron Supabase).
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('arus_kas')}
                  className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                >
                  Buka Arus Kas 3 Rekening
                </button>
              </div>
              {data.rekening.length === 0 ? (
                <div className="neu-inset rounded-2xl p-6 text-center text-xs text-[#94A3B8]">
                  Belum ada rekening kas aktif di database.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {data.rekening.map((rek) => (
                    <div
                      key={rek.id}
                      className="dark-metallic-card p-4 flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#F8FAFC]">{rek.nama_bank}</p>
                          <p className="text-[11px] font-mono-num text-[#94A3B8]">
                            {rek.nomor_rekening}
                          </p>
                        </div>
                        <Building2 className="w-4 h-4 text-[#CBD5E1] shrink-0" />
                      </div>
                      <p className="text-2xl sm:text-3xl font-bold dark-metallic-number tracking-tight font-mono-num">
                        {formatRupiah(rek.saldo_berjalan)}
                      </p>
                      <p className="text-[11px] text-[#94A3B8]">
                        Saldo Awal: {formatRupiah(rek.saldo_awal)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeOpsTab === 'pengajuan_teknis' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#94A3B8]">
                  {pendingPengajuanAlat.length} pengajuan alat/servis armada ·{' '}
                  {pendingPengeluaran.length} pengajuan pengeluaran menunggu ACC.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('gudang_pengajuan')}
                  className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                >
                  Buka Tab Pengajuan
                </button>
              </div>
              {pendingPengajuanAlat.length === 0 && pendingPengeluaran.length === 0 ? (
                <div className="neu-inset rounded-2xl p-6 text-center text-xs text-[#94A3B8]">
                  Seluruh pengajuan alat, servis armada, dan pengeluaran telah diproses.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pendingPengajuanAlat.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      className="neu-inset rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#F8FAFC] truncate">
                          {item.nama_alat}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          {item.kode_pengajuan} · {item.diajukan_oleh} · {item.status}
                        </p>
                      </div>
                      <span className="dark-metallic-number text-sm font-bold shrink-0">
                        {formatRupiah(Number(item.total_estimasi) || 0)}
                      </span>
                    </div>
                  ))}
                  {pendingPengeluaran.slice(0, 4).map((exp) => (
                    <div
                      key={exp.id}
                      className="neu-inset rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#F8FAFC] truncate">
                          {exp.uraian}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          {exp.kategori} · {exp.created_by_name}
                        </p>
                      </div>
                      <span className="dark-metallic-number text-sm font-bold shrink-0">
                        {formatRupiah(Number(exp.nominal) || 0)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeOpsTab === 'sdm' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#94A3B8]">
                  Ringkasan Gaji, Uang Makan &amp; BBM periode {NAMA_BULAN[bulan - 1]} {tahun}.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('payroll')}
                  className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                >
                  Buka Gaji, Makan &amp; BBM
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="dark-metallic-card p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    Total Uang Makan &amp; BBM
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold dark-metallic-number tracking-tight">
                    {formatRupiah(sdmSummary.totalMakan)}
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {sdmSummary.makanCount} klaim · {sdmSummary.unpaidMakan} belum bayar
                  </p>
                </div>
                <div className="dark-metallic-card p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    Total Beban Gaji Bulanan
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold dark-metallic-number tracking-tight">
                    {formatRupiah(sdmSummary.totalPayroll)}
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {sdmSummary.payrollCount} slip gaji · {sdmSummary.unpaidPayroll} menunggu
                  </p>
                </div>
                <div className="dark-metallic-card p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    Total SDM &amp; Lapangan
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold dark-metallic-number tracking-tight">
                    {formatRupiah(sdmSummary.totalSdm)}
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    Sinkron otomatis ke Tab Pengeluaran
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeOpsTab === 'armada' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#94A3B8]">
                  {fleetAlerts.length > 0
                    ? `${fleetAlerts.length} unit armada memerlukan perhatian H-7 / servis crane.`
                    : 'Seluruh 12 unit armada dalam status aman dan normal.'}{' '}
                  · Biaya servis {NAMA_BULAN[bulan - 1]}:{' '}
                  <span className="dark-metallic-number font-bold">
                    {formatRupiah(servisBulanIni.totalBiaya)}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('driver_armada')}
                  className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                >
                  Buka Armada &amp; Perawatan
                </button>
              </div>
              {fleetAlerts.length === 0 ? (
                <div className="neu-inset rounded-2xl p-6 text-center text-xs text-[#94A3B8]">
                  Tidak ada peringatan H-7 ganti oli/ban maupun masalah hidrolik crane saat ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {fleetAlerts.map((h) => (
                    <div
                      key={h.unit.id}
                      className="neu-inset rounded-2xl p-3.5 border border-[#EF4444]/35 space-y-1"
                    >
                      <p className="text-xs font-extrabold text-[#F8FAFC]">
                        {h.unit.kode_unit} · {h.unit.plat_nomor}
                      </p>
                      <p className="text-[11px] text-[#94A3B8] truncate">{h.unit.nama_unit}</p>
                      <p className="text-[11px] font-bold text-[#F87171]">
                        {h.urgentReasons.join(' · ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeOpsTab === 'laden' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#94A3B8]">
                  {recentLaden.length > 0
                    ? `Menampilkan ${recentLaden.length} laporan progres lapangan terbaru.`
                    : 'Belum ada laporan progres lapangan di database Supabase.'}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('proyek')}
                  className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                >
                  Buka Proyek &amp; Progres
                </button>
              </div>
              {recentLaden.length === 0 ? (
                <div className="neu-inset rounded-2xl p-6 text-center text-xs text-[#94A3B8]">
                  Belum ada laporan progres fisik lapangan yang masuk.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {recentLaden.map((rep) => (
                    <div key={rep.id} className="neu-inset rounded-2xl p-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#F8FAFC] truncate">
                          {rep.nama_sub}
                        </span>
                        <span className="dark-metallic-number text-xs shrink-0">
                          {rep.progres_persen}%
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] truncate">{rep.catatan}</p>
                      <p className="text-[10px] text-slate-400">
                        {rep.pelapor_nama} · {formatTanggal(rep.tanggal)} {rep.waktu}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeOpsTab === 'manifest' &&
            (token && onRefresh ? (
              <ManifestTimPanel
                data={data}
                user={user}
                token={token}
                canCreate={isAdminApp || isDirtek}
                canUpdateStatus={isAdminApp || isDirtek}
                compact
                title="Manifest Keberangkatan Hari Ini"
                subtitle="Pantauan real-time pergerakan tim Driver, Mandor & Laden di lapangan."
                onRefresh={onRefresh}
                onToast={(type, text) => onNotify?.(text, type === 'error' ? 'error' : 'success')}
              />
            ) : (
              <div className="neu-inset rounded-2xl p-6 text-center text-xs text-[#94A3B8]">
                Belum ada manifest keberangkatan hari ini.
              </div>
            ))}

          {activeOpsTab === 'audit' && (
            <div className="max-h-72 overflow-auto rounded-2xl neu-inset px-3">
              {auditLogs.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#94A3B8]">
                  Belum ada catatan jejak audit aktivitas.
                </p>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                      <th className="py-3 pr-3">Waktu</th>
                      <th className="py-3 px-3">Pengguna</th>
                      <th className="py-3 px-3">Aksi</th>
                      <th className="py-3 pl-3">Ringkasan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400/15 text-xs">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-white/[0.04]">
                        <td className="py-2.5 pr-3 font-mono-num text-[11px] text-[#94A3B8] whitespace-nowrap">
                          {formatWaktu(log.waktu)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-bold text-[#F8FAFC]">{log.user_name}</span>
                          <span className="block text-[10px] text-[#94A3B8]">
                            {ROLE_LABELS[log.user_role] || log.user_role}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-[#CBD5E1] whitespace-nowrap">
                          {log.aksi}
                        </td>
                        <td className="py-2.5 pl-3 text-[#94A3B8]">
                          <span className="font-semibold text-[#F8FAFC]">{log.modul}:</span>{' '}
                          {log.ringkasan}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeOpsTab === 'kinerja' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#94A3B8]">
                  Rata-rata Tim:{' '}
                  <span className="dark-metallic-number text-sm">
                    {kinerjaStats.avgSkor.toFixed(1)}%
                  </span>{' '}
                  · Hadir Tepat Waktu:{' '}
                  <span className="font-extrabold text-[#22C55E] font-mono-num">
                    {kinerjaStats.tepatWaktuHariIni}/{kinerjaStats.list.length}
                  </span>
                </span>
                {kinerjaStats.list.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllKinerja((p) => !p)}
                    className="btn-neu min-h-[32px] px-3 py-1 text-[11px] font-bold cursor-pointer"
                  >
                    {showAllKinerja ? 'Tampilkan 5 Besar' : `Lihat Semua (${kinerjaStats.list.length})`}
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-2xl neu-inset px-3">
                {displayedKinerja.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#94A3B8]">
                    Belum ada data kinerja karyawan di database Supabase.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                        <th className="py-3 pr-3">Peringkat &amp; Nama</th>
                        <th className="py-3 px-3 text-right">Disiplin</th>
                        <th className="py-3 px-3 text-right">Produktivitas</th>
                        <th className="py-3 px-3 text-right">Total</th>
                        <th className="py-3 pl-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-400/15 text-xs">
                      {displayedKinerja.map((item, idx) => (
                        <tr key={item.karyawan.id} className="hover:bg-white/[0.04]">
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span className="font-mono-num font-extrabold text-[#94A3B8] mr-2">
                              #{idx + 1}
                            </span>
                            <span className="font-bold text-[#F8FAFC]">{item.karyawan.nama}</span>
                            <span className="block text-[10px] text-[#94A3B8] pl-6">
                              {item.karyawan.jabatan}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right dark-metallic-number text-xs whitespace-nowrap">
                            {item.kedisiplinan.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right dark-metallic-number text-xs whitespace-nowrap">
                            {item.produktivitas.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right dark-metallic-number text-xs whitespace-nowrap">
                            {item.total_skor.toFixed(1)}%
                          </td>
                          <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                item.badge_variant === 'green'
                                  ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                                  : item.badge_variant === 'yellow'
                                    ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35'
                                    : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35'
                              }`}
                            >
                              {item.kategori}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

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
