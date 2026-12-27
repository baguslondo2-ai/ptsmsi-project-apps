import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Fuel,
  Loader2,
  Plus,
  UserPlus,
  Users,
  Utensils,
  Wallet,
  X,
  Eye,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  isFullAccessRole,
  type AppDataset,
  type JenisMakanBbm,
  type UserProfile,
} from '../../types';
import { getTodayWibDateStr } from '../../utils/dailyRole';
import { NAMA_BULAN, formatRupiah, formatTanggal } from '../../utils/format';
import { BentoCard, BentoContainer } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { ReceiptUpload } from '../ReceiptUpload';
import { StatusLabel } from '../StatusLabel';

interface GajiMakanBbmModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type SubTab = 'PAYROLL' | 'MAKAN_BBM' | 'KARYAWAN';

interface MakanBbmPreset {
  id: string;
  label: string;
  jenis: JenisMakanBbm;
  defaultNominal: number;
  keterangan: string;
}

const MAKAN_BBM_PRESETS: MakanBbmPreset[] = [
  {
    id: 'makan_harian',
    label: 'Makan Harian',
    jenis: 'Uang Makan',
    defaultNominal: 50_000,
    keterangan: 'Klaim Uang Makan Harian Tim Lapangan',
  },
  {
    id: 'bbm_motor',
    label: 'BBM Motor',
    jenis: 'BBM',
    defaultNominal: 50_000,
    keterangan: 'Pengisian BBM Motor Operasional',
  },
  {
    id: 'bbm_mobil_truk',
    label: 'BBM Mobil/Truk',
    jenis: 'BBM',
    defaultNominal: 250_000,
    keterangan: 'Pengisian BBM Mobil / Truk Crane Lapangan',
  },
  {
    id: 'paket_makan_bbm',
    label: 'Paket Makan & BBM',
    jenis: 'Uang Makan & BBM',
    defaultNominal: 150_000,
    keterangan: 'Paket Uang Makan & BBM Penugasan Proyek',
  },
];

const NOMINAL_PRESETS = [
  { label: 'Rp 25 rb', value: 25_000 },
  { label: 'Rp 50 rb', value: 50_000 },
  { label: 'Rp 100 rb', value: 100_000 },
  { label: 'Rp 150 rb', value: 150_000 },
  { label: 'Rp 250 rb', value: 250_000 },
  { label: 'Rp 500 rb', value: 500_000 },
];

const LEMBUR_PRESETS = [
  { label: 'Rp 0', value: 0 },
  { label: 'Rp 250 rb', value: 250_000 },
  { label: 'Rp 500 rb', value: 500_000 },
  { label: 'Rp 1 jt', value: 1_000_000 },
];

const TUNJANGAN_PRESETS = [
  { label: 'Rp 0', value: 0 },
  { label: 'Rp 500 rb', value: 500_000 },
  { label: 'Rp 1 jt', value: 1_000_000 },
  { label: 'Rp 1,5 jt', value: 1_500_000 },
];

const POTONGAN_PRESETS = [
  { label: 'Rp 0', value: 0 },
  { label: 'Rp 100 rb', value: 100_000 },
  { label: 'Rp 250 rb', value: 250_000 },
  { label: 'Rp 500 rb', value: 500_000 },
];

const JABATAN_PRESETS = [
  { jabatan: 'Teknisi Jaringan SUTM', divisi: 'Operasional Jaringan', gaji: 4_500_000 },
  { jabatan: 'Mandor Lapangan', divisi: 'Operasional Jaringan', gaji: 5_500_000 },
  { jabatan: 'Laden Proyek PLN', divisi: 'Operasional Jaringan', gaji: 3_800_000 },
  { jabatan: 'Driver Truk Crane', divisi: 'Armada & Logistik', gaji: 4_800_000 },
  { jabatan: 'Staf Gudang & Aset', divisi: 'Gudang & Fasilitas', gaji: 4_000_000 },
];

export const GajiMakanBbmModule: React.FC<GajiMakanBbmModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
  onNotify,
}) => {
  const canManagePayroll =
    isFullAccessRole(user.role) ||
    user.role === 'direktur_utama' ||
    user.role === 'direktur_keuangan' ||
    user.role === 'admin_kantor';

  const isFieldClaimRole =
    user.role === 'kepala_mandor' || user.role === 'mandor' || user.role === 'driver';

  const todayWib = useMemo(() => getTodayWibDateStr(), []);
  const curYear = Number(todayWib.slice(0, 4)) || new Date().getFullYear();
  const curMonth = Number(todayWib.slice(5, 7)) || new Date().getMonth() + 1;
  const prevMonth = curMonth === 1 ? 12 : curMonth - 1;
  const prevYear = curMonth === 1 ? curYear - 1 : curYear;

  const [bulan, setBulan] = useState(curMonth);
  const [tahun, setTahun] = useState(curYear);
  const [activeTab, setActiveTab] = useState<SubTab>(isFieldClaimRole ? 'MAKAN_BBM' : 'PAYROLL');

  // Rekening aktif 1-klik untuk bayar gaji / bayar semua / bayar klaim makan & BBM
  const [selectedRekeningId, setSelectedRekeningId] = useState<string>('');
  const activeRekening = useMemo(() => {
    if (selectedRekeningId) {
      const found = (data.rekening || []).find((r) => r.id === selectedRekeningId);
      if (found) return found;
    }
    return data.rekening?.[0] || null;
  }, [data.rekening, selectedRekeningId]);

  // Quick Form 1-Klik Makan & BBM (tanpa kolom pengetikan)
  const [showFormMakan, setShowFormMakan] = useState(isFieldClaimRole);
  const [makanPresetId, setMakanPresetId] = useState<string>(MAKAN_BBM_PRESETS[0].id);
  const [makanKaryawanId, setMakanKaryawanId] = useState<string>('');
  const [makanNominal, setMakanNominal] = useState<number>(MAKAN_BBM_PRESETS[0].defaultNominal);
  const [makanLokasi, setMakanLokasi] = useState<string>('');
  const [makanPotongKas, setMakanPotongKas] = useState<boolean>(false);
  const [fotoNotaUrl, setFotoNotaUrl] = useState<string | undefined>(undefined);
  const [notaPreview, setNotaPreview] = useState<string | null>(null);

  // Quick Form 1-Klik Slip Gaji Manual (tanpa kolom pengetikan)
  const [showAddSlip, setShowAddSlip] = useState(false);
  const [slipKaryawanId, setSlipKaryawanId] = useState<string>('');
  const [slipLembur, setSlipLembur] = useState<number>(0);
  const [slipTunjangan, setSlipTunjangan] = useState<number>(500_000);
  const [slipPotongan, setSlipPotongan] = useState<number>(0);

  // Quick Form 1-Klik Tambah Karyawan (dari akun terdaftar atau preset role)
  const [showAddKaryawan, setShowAddKaryawan] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);

  const monthPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;

  const myKaryawan = useMemo(() => {
    return (data.karyawan || []).find(
      (k) =>
        k.id === user.karyawan_id ||
        k.nama.trim().toLowerCase() === user.nama_lengkap.trim().toLowerCase()
    );
  }, [data.karyawan, user]);

  const entriesBulan = useMemo(
    () => (data.makan_bbm || []).filter((m) => (m.tanggal || '').startsWith(monthPrefix)),
    [data.makan_bbm, monthPrefix]
  );

  const payrollPeriode = useMemo(() => {
    const all = (data.payroll || []).filter((p) => p.bulan === bulan && p.tahun === tahun);
    if (canManagePayroll) return all;
    if (myKaryawan) return all.filter((p) => p.karyawan_id === myKaryawan.id);
    return [];
  }, [data.payroll, bulan, tahun, canManagePayroll, myKaryawan]);

  const totalMakanBbmPeriode = useMemo(
    () => entriesBulan.reduce((s, m) => s + (Number(m.nominal) || 0), 0),
    [entriesBulan]
  );

  const totalPayrollPeriode = useMemo(
    () => payrollPeriode.reduce((s, p) => s + (Number(p.total_bersih) || 0), 0),
    [payrollPeriode]
  );

  const totalSdmPeriode = totalMakanBbmPeriode + totalPayrollPeriode;

  const unpaidPayrollCount = useMemo(
    () => payrollPeriode.filter((p) => p.status !== 'Dibayar').length,
    [payrollPeriode]
  );

  const unpaidMakanCount = useMemo(
    () => entriesBulan.filter((m) => m.status_bayar !== 'Dibayar').length,
    [entriesBulan]
  );

  const paidPayrollCount = useMemo(
    () => payrollPeriode.filter((p) => p.status === 'Dibayar').length,
    [payrollPeriode]
  );

  const paidMakanCount = useMemo(
    () => entriesBulan.filter((m) => m.status_bayar === 'Dibayar').length,
    [entriesBulan]
  );

  const rekapMakanPerKaryawan = useMemo(() => {
    const map = new Map<
      string,
      { nama: string; makan: number; bbm: number; keduanya: number; total: number; count: number }
    >();
    for (const item of entriesBulan) {
      const existing = map.get(item.karyawan_id) || {
        nama: item.nama_karyawan,
        makan: 0,
        bbm: 0,
        keduanya: 0,
        total: 0,
        count: 0,
      };
      if (item.jenis === 'Uang Makan') existing.makan += item.nominal;
      else if (item.jenis === 'BBM') existing.bbm += item.nominal;
      else existing.keduanya += item.nominal;
      existing.total += item.nominal;
      existing.count += 1;
      map.set(item.karyawan_id, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [entriesBulan]);

  const lokasiOptions = useMemo(() => {
    const items = (data.proyek || []).slice(0, 6).map((p) => `${p.kode_proyek} · ${p.lokasi}`);
    const defaults = ['Operasional Lapangan PLN', 'Gudang & Kantor PT SMSI'];
    return Array.from(new Set([...items, ...defaults]));
  }, [data.proyek]);

  const activeMakanPreset = useMemo(
    () => MAKAN_BBM_PRESETS.find((p) => p.id === makanPresetId) || MAKAN_BBM_PRESETS[0],
    [makanPresetId]
  );

  const resolvedMakanKaryawanId =
    makanKaryawanId || myKaryawan?.id || data.karyawan[0]?.id || '';
  const resolvedMakanLokasi = makanLokasi || lokasiOptions[0] || 'Operasional Lapangan PLN';
  const resolvedSlipKaryawanId = slipKaryawanId || data.karyawan[0]?.id || '';

  // Kandidat akun terdaftar yang belum masuk Master Karyawan
  const unregisteredAccounts = useMemo(() => {
    const existingNames = new Set(
      (data.karyawan || []).map((k) => k.nama.trim().toLowerCase())
    );
    return (data.pekerja_lapangan || []).filter(
      (w) => !existingNames.has(w.nama.trim().toLowerCase())
    );
  }, [data.karyawan, data.pekerja_lapangan]);

  const shiftMonth = (delta: number) => {
    let m = bulan + delta;
    let y = tahun;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setBulan(m);
    setTahun(y);
  };

  const handleGenerateBatch = async () => {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ createdCount?: number }>('/api/payroll/generate-batch', {
        method: 'POST',
        token,
        body: { bulan, tahun },
      });
      await onRefresh();
      onNotify(
        res?.createdCount
          ? `Berhasil generate ${res.createdCount} slip gaji untuk ${NAMA_BULAN[bulan - 1]} ${tahun}.`
          : `Semua karyawan aktif sudah memiliki slip gaji pada ${NAMA_BULAN[bulan - 1]} ${tahun}.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBayarSemua = async () => {
    if (!activeRekening) {
      onNotify('Belum ada rekening bank aktif untuk sumber pembayaran kas keluar.', 'error');
      return;
    }
    if (unpaidPayrollCount === 0 && unpaidMakanCount === 0) {
      onNotify(`Seluruh gaji & klaim makan/BBM periode ${NAMA_BULAN[bulan - 1]} ${tahun} sudah dibayar.`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        paidPayrollCount: number;
        paidMakanCount: number;
        totalNominal: number;
      }>('/api/payroll/bayar-semua', {
        method: 'POST',
        token,
        body: {
          bulan,
          tahun,
          rekening_id: activeRekening.id,
        },
      });
      await onRefresh();
      onNotify(
        `Berhasil bayar ${res.paidPayrollCount} slip gaji & ${res.paidMakanCount} klaim makan/BBM (${formatRupiah(
          res.totalNominal
        )}) via ${activeRekening.nama_bank} — otomatis masuk Arus Kas & Tab Pengeluaran!`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveSlip = async (id: string) => {
    setSubmitting(true);
    try {
      await apiFetch(`/api/payroll/${id}/workflow`, {
        method: 'PATCH',
        token,
        body: { action: 'APPROVE' },
      });
      await onRefresh();
      onNotify('Slip gaji berhasil disetujui.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaySingleSlip = async (id: string, namaKaryawan: string) => {
    if (!activeRekening) {
      onNotify('Pilih rekening bank sumber pembayaran terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/payroll/${id}/workflow`, {
        method: 'PATCH',
        token,
        body: { action: 'PAY', rekening_id: activeRekening.id },
      });
      await onRefresh();
      onNotify(
        `Gaji ${namaKaryawan} dibayar via ${activeRekening.nama_bank} & otomatis tercatat di Tab Pengeluaran.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveQuickSlip = async () => {
    if (!resolvedSlipKaryawanId) {
      onNotify('Belum ada data karyawan aktif.', 'error');
      return;
    }
    const kar = data.karyawan.find((k) => k.id === resolvedSlipKaryawanId);
    if (!kar) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/payroll', {
        method: 'POST',
        token,
        body: {
          bulan,
          tahun,
          karyawan_id: kar.id,
          gaji_pokok: kar.gaji_pokok,
          lembur: slipLembur,
          tunjangan: slipTunjangan,
          potongan: slipPotongan,
        },
      });
      setShowAddSlip(false);
      await onRefresh();
      onNotify(`Slip gaji ${kar.nama} periode ${NAMA_BULAN[bulan - 1]} ${tahun} berhasil dibuat.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectMakanPreset = (preset: MakanBbmPreset) => {
    setMakanPresetId(preset.id);
    setMakanNominal(preset.defaultNominal);
  };

  const handleSaveQuickMakan = async () => {
    if (!resolvedMakanKaryawanId) {
      onNotify('Pilih nama karyawan terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/makan-bbm', {
        method: 'POST',
        token,
        body: {
          tanggal: todayWib,
          karyawan_id: resolvedMakanKaryawanId,
          jenis: activeMakanPreset.jenis,
          nominal: makanNominal,
          lokasi_proyek: resolvedMakanLokasi,
          keterangan: `${activeMakanPreset.label} · ${activeMakanPreset.keterangan}`,
          foto_nota_url: fotoNotaUrl,
          rekening_id:
            makanPotongKas && canManagePayroll && activeRekening ? activeRekening.id : undefined,
        },
      });
      setFotoNotaUrl(undefined);
      if (!isFieldClaimRole) setShowFormMakan(false);
      await onRefresh();
      onNotify(
        makanPotongKas && canManagePayroll && activeRekening
          ? `Klaim ${activeMakanPreset.label} disimpan & langsung dipotong kas ${activeRekening.nama_bank} (auto-sync Tab Pengeluaran).`
          : `Klaim ${activeMakanPreset.label} berhasil dicatat.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaySingleMakan = async (id: string) => {
    if (!activeRekening) {
      onNotify('Pilih rekening bank sumber pembayaran terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/makan-bbm/${id}/pay`, {
        method: 'PATCH',
        token,
        body: { rekening_id: activeRekening.id },
      });
      await onRefresh();
      onNotify(
        `Klaim makan/BBM dibayar via ${activeRekening.nama_bank} & otomatis tercatat di Tab Pengeluaran.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddKaryawan = async () => {
    const preset = JABATAN_PRESETS[selectedPresetIdx] || JABATAN_PRESETS[0];
    const candidate = unregisteredAccounts.find((a) => a.key === selectedCandidateId) || unregisteredAccounts[0];
    const nextNum = String((data.karyawan?.length || 0) + 1).padStart(3, '0');
    const nik = `SMSI-${nextNum}`;
    const nama = candidate ? candidate.nama : `${preset.jabatan} ${nextNum}`;

    setSubmitting(true);
    try {
      await apiFetch('/api/karyawan', {
        method: 'POST',
        token,
        body: {
          nik,
          nama,
          jabatan: preset.jabatan,
          divisi: preset.divisi,
          no_hp: '-',
          gaji_pokok: preset.gaji,
        },
      });
      setShowAddKaryawan(false);
      await onRefresh();
      onNotify(`Karyawan ${nama} (${nik}) berhasil ditambahkan ke Master Karyawan.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const isPrevPeriod = bulan === prevMonth && tahun === prevYear;
  const isCurrentPeriod = bulan === curMonth && tahun === curYear;

  return (
    <BentoContainer className="space-y-5">
      <BentoCard>
        <FeatureHeader
          icon={Wallet}
          title="Gaji, Makan & BBM"
          subtitle="Pengelolaan gaji bulanan, uang makan & BBM lapangan, dan master karyawan (auto-sync Arus Kas & Tab Pengeluaran)"
          user={user}
        />
      </BentoCard>

      {/* BARIS ATAS — 3 Kartu Ringkasan .dark-metallic-card sejajar grid-cols-1 md:grid-cols-3 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 h-full flex flex-col justify-between gap-2.5">
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#94A3B8]">
                Total Uang Makan &amp; BBM Periode Ini
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/[0.05] border border-slate-400/20 flex items-center justify-center shrink-0">
                <Fuel className="w-4 h-4 text-amber-400" />
              </div>
            </div>
            <div className="relative z-10 space-y-1">
              <p className="text-2xl sm:text-3xl leading-none tracking-tight dark-metallic-number font-mono-num">
                {formatRupiah(totalMakanBbmPeriode)}
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                {entriesBulan.length} klaim ({paidMakanCount} lunas · {unpaidMakanCount} belum bayar)
              </p>
            </div>
          </div>
        </BentoCard>

        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 h-full flex flex-col justify-between gap-2.5">
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#94A3B8]">
                Total Beban Gaji Bulanan
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/[0.05] border border-slate-400/20 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-sky-400" />
              </div>
            </div>
            <div className="relative z-10 space-y-1">
              <p className="text-2xl sm:text-3xl leading-none tracking-tight dark-metallic-number font-mono-num">
                {formatRupiah(totalPayrollPeriode)}
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                {payrollPeriode.length} slip gaji ({paidPayrollCount} dibayar · {unpaidPayrollCount} menunggu)
              </p>
            </div>
          </div>
        </BentoCard>

        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 h-full flex flex-col justify-between gap-2.5">
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#94A3B8]">
                Total Pengeluaran SDM &amp; Lapangan
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/[0.05] border border-slate-400/20 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
            </div>
            <div className="relative z-10 space-y-1">
              <p className="text-2xl sm:text-3xl leading-none tracking-tight dark-metallic-number font-mono-num">
                {formatRupiah(totalSdmPeriode)}
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                Gabungan gaji + makan + BBM · otomatis masuk Tab Pengeluaran saat dibayar
              </p>
            </div>
          </div>
        </BentoCard>
      </div>

      {/* PANEL KONTROL TERPADU: Periode Cepat, Sub-Tab 3 Pill, & Aksi Cepat 1-Klik */}
      <BentoCard>
        <div className="dark-metallic-card p-4 sm:p-5 space-y-3.5">
          {/* Baris 1: Periode Cepat + Pilihan Sumber Rekening 1-Klik */}
          <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] mr-1">
                Periode:
              </span>
              <button
                type="button"
                onClick={() => {
                  setBulan(prevMonth);
                  setTahun(prevYear);
                }}
                className={`min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer ${
                  isPrevPeriod ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                Bulan Lalu ({NAMA_BULAN[prevMonth - 1]} {prevYear})
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulan(curMonth);
                  setTahun(curYear);
                }}
                className={`min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold cursor-pointer ${
                  isCurrentPeriod ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                Bulan Ini ({NAMA_BULAN[curMonth - 1]} {curYear})
              </button>
              <div className="inline-flex items-center gap-1 neu-inset rounded-full px-2 py-1">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Bulan sebelumnya"
                  className="p-1 text-[#CBD5E1] hover:text-white cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-extrabold text-[#F8FAFC] px-1.5 whitespace-nowrap">
                  {NAMA_BULAN[bulan - 1]} {tahun}
                </span>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Bulan berikutnya"
                  className="p-1 text-[#CBD5E1] hover:text-white cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {canManagePayroll && data.rekening.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#94A3B8] mr-1">Sumber Kas:</span>
                {data.rekening.map((rek) => {
                  const isChosen = activeRekening?.id === rek.id;
                  return (
                    <button
                      key={rek.id}
                      type="button"
                      onClick={() => setSelectedRekeningId(rek.id)}
                      className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        isChosen ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {rek.nama_bank} ({formatRupiah(rek.saldo_berjalan)})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="relative z-10 w-full h-px bg-slate-400/20" />

          {/* Baris 2: 3 Sub-Tab Pill + Aksi Cepat 1-Klik */}
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('PAYROLL')}
                className={`min-h-[38px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'PAYROLL' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>Rekap Gaji Bulanan ({payrollPeriode.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('MAKAN_BBM')}
                className={`min-h-[38px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'MAKAN_BBM' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                <Fuel className="w-3.5 h-3.5 shrink-0" />
                <span>Rekap Makan &amp; BBM ({entriesBulan.length})</span>
              </button>
              {canManagePayroll && (
                <button
                  type="button"
                  onClick={() => setActiveTab('KARYAWAN')}
                  className={`min-h-[38px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'KARYAWAN' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>Master Karyawan ({data.karyawan.length})</span>
                </button>
              )}
            </div>

            {canManagePayroll && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGenerateBatch}
                  className="btn-neu min-h-[38px] px-3.5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Generate Rekap Semua Karyawan</span>
                </button>
                <button
                  type="button"
                  disabled={submitting || (unpaidPayrollCount === 0 && unpaidMakanCount === 0)}
                  onClick={handleBayarSemua}
                  className="btn-silver-neu-3d min-h-[38px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CreditCard className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    Bayar Semua (Auto-Sync Kas Keluar)
                    {unpaidPayrollCount + unpaidMakanCount > 0
                      ? ` · ${unpaidPayrollCount + unpaidMakanCount}`
                      : ''}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </BentoCard>

      {/* SUB-TAB 1: REKAP GAJI BULANAN */}
      {activeTab === 'PAYROLL' && (
        <div className="space-y-4">
          {canManagePayroll && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#94A3B8]">
                Periode {NAMA_BULAN[bulan - 1]} {tahun} · Pembayaran gaji menggunakan rekening aktif:{' '}
                <strong className="text-[#F8FAFC]">{activeRekening?.nama_bank || '-'}</strong>
              </span>
              <button
                type="button"
                onClick={() => setShowAddSlip((s) => !s)}
                className="btn-silver-neu-3d min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddSlip ? 'Tutup Slip Cepat' : 'Tambah Slip Cepat (1-Klik)'}</span>
              </button>
            </div>
          )}

          {showAddSlip && canManagePayroll && (
            <BentoCard>
              <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
                <div className="relative z-10 flex items-center justify-between border-b border-slate-400/20 pb-2">
                  <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                    Tambah Slip Gaji 1-Klik · {NAMA_BULAN[bulan - 1]} {tahun}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddSlip(false)}
                    className="btn-neu px-3 py-1 !rounded-full text-[11px] font-bold cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>

                <div className="relative z-10 space-y-3">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[#94A3B8] block">1. Pilih Karyawan</span>
                    <div className="flex flex-wrap gap-1.5">
                      {data.karyawan.map((k) => (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => setSlipKaryawanId(k.id)}
                          className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                            resolvedSlipKaryawanId === k.id
                              ? 'btn-silver-neu-3d'
                              : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {k.nama} ({formatRupiah(k.gaji_pokok)})
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold text-[#94A3B8] block">2. Lembur</span>
                      <div className="flex flex-wrap gap-1.5">
                        {LEMBUR_PRESETS.map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => setSlipLembur(p.value)}
                            className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold font-mono-num cursor-pointer ${
                              slipLembur === p.value ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold text-[#94A3B8] block">3. Tunjangan</span>
                      <div className="flex flex-wrap gap-1.5">
                        {TUNJANGAN_PRESETS.map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => setSlipTunjangan(p.value)}
                            className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold font-mono-num cursor-pointer ${
                              slipTunjangan === p.value
                                ? 'btn-silver-neu-3d'
                                : 'btn-neu text-[#CBD5E1]'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold text-[#94A3B8] block">4. Potongan</span>
                      <div className="flex flex-wrap gap-1.5">
                        {POTONGAN_PRESETS.map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => setSlipPotongan(p.value)}
                            className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold font-mono-num cursor-pointer ${
                              slipPotongan === p.value
                                ? 'btn-silver-neu-3d'
                                : 'btn-neu text-[#CBD5E1]'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="relative z-10 flex justify-end pt-2 border-t border-slate-400/20">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSaveQuickSlip}
                    className="btn-silver-neu-3d min-h-[38px] px-5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Simpan Slip Gaji</span>
                  </button>
                </div>
              </div>
            </BentoCard>
          )}

          <BentoCard>
            <div className="dark-metallic-card p-4 sm:p-5">
              <div className="relative z-10 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                      <th className="py-3 px-3">Karyawan</th>
                      <th className="py-3 px-3 text-right">Gaji Pokok</th>
                      <th className="py-3 px-3 text-right">Lembur</th>
                      <th className="py-3 px-3 text-right">Tunjangan</th>
                      <th className="py-3 px-3 text-right">Potongan</th>
                      <th className="py-3 px-3 text-right">Total Bersih</th>
                      <th className="py-3 px-3">Status</th>
                      {canManagePayroll && <th className="py-3 px-3 text-right">Aksi 1-Klik</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400/15 text-xs">
                    {payrollPeriode.length === 0 ? (
                      <tr>
                        <td colSpan={canManagePayroll ? 8 : 7} className="py-8 text-center text-[#94A3B8]">
                          Belum ada slip gaji untuk {NAMA_BULAN[bulan - 1]} {tahun}.
                          {canManagePayroll
                            ? ' Klik "Generate Rekap Semua Karyawan" di atas untuk membuat otomatis.'
                            : ''}
                        </td>
                      </tr>
                    ) : (
                      payrollPeriode.map((p) => (
                        <tr key={p.id} className="hover:bg-white/[0.04] transition-colors">
                          <td className="py-3 px-3">
                            <p className="font-bold text-[#F8FAFC]">{p.nama_karyawan}</p>
                            <p className="text-[11px] text-[#94A3B8]">{p.jabatan}</p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num font-bold dark-metallic-number">
                            {formatRupiah(p.gaji_pokok)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num font-bold dark-metallic-number">
                            {formatRupiah(p.lembur)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num font-bold dark-metallic-number">
                            {formatRupiah(p.tunjangan)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num font-bold text-[#EF4444]">
                            -{formatRupiah(p.potongan)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num font-extrabold text-sm dark-metallic-number">
                            {formatRupiah(p.total_bersih)}
                          </td>
                          <td className="py-3 px-3">
                            <StatusLabel status={p.status} />
                          </td>
                          {canManagePayroll && (
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {p.status === 'Draft' && (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handleApproveSlip(p.id)}
                                  className="btn-silver-neu-3d px-3 py-1.5 !rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                  <span>Setujui</span>
                                </button>
                              )}
                              {p.status === 'Disetujui' && (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handlePaySingleSlip(p.id, p.nama_karyawan)}
                                  className="btn-silver-neu-3d px-3 py-1.5 !rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CreditCard className="w-3.5 h-3.5 shrink-0" />
                                  <span>Bayar ({activeRekening?.nama_bank || 'Kas'})</span>
                                </button>
                              )}
                              {p.status === 'Dibayar' && (
                                <span className="text-[11px] text-[#94A3B8]">
                                  Via {data.rekening.find((r) => r.id === p.rekening_id)?.nama_bank || 'Bank'}
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </BentoCard>
        </div>
      )}

      {/* SUB-TAB 2: REKAP MAKAN & BBM (100% TOMBOL PRESET TANPA PENGETIKAN) */}
      {activeTab === 'MAKAN_BBM' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#94A3B8]">
              Klaim Uang Makan &amp; BBM · {NAMA_BULAN[bulan - 1]} {tahun}
            </span>
            <button
              type="button"
              onClick={() => setShowFormMakan((s) => !s)}
              className="btn-silver-neu-3d min-h-[36px] px-4 py-1.5 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showFormMakan ? 'Tutup Form Klaim' : 'Input Klaim Makan / BBM (1-Klik)'}</span>
            </button>
          </div>

          {showFormMakan && (
            <BentoCard>
              <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
                <div className="relative z-10 flex items-center justify-between border-b border-slate-400/20 pb-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                      Catat Klaim Makan &amp; BBM Cepat (Tanpa Pengetikan)
                    </h3>
                    <p className="text-[11px] text-[#94A3B8]">
                      Pilih kategori preset, nama personel, nominal &amp; lokasi proyek dengan 1 klik tombol
                    </p>
                  </div>
                </div>

                <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-[#94A3B8] block">
                      1. Kategori Preset Cepat
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {MAKAN_BBM_PRESETS.map((preset) => {
                        const isSelected = makanPresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleSelectMakanPreset(preset)}
                            className={`min-h-[42px] px-3 py-2 !rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                              isSelected ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                            }`}
                          >
                            {preset.jenis === 'BBM' ? (
                              <Fuel className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Utensils className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-[#94A3B8] block">
                      2. Nominal Klaim (Rp)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {NOMINAL_PRESETS.map((p) => (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => setMakanNominal(p.value)}
                          className={`min-h-[38px] px-3 py-1.5 !rounded-full text-xs font-extrabold font-mono-num cursor-pointer ${
                            makanNominal === p.value
                              ? 'btn-silver-neu-3d'
                              : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-[#94A3B8] block">
                      3. Personel / Karyawan
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {data.karyawan.map((k) => (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => setMakanKaryawanId(k.id)}
                          className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                            resolvedMakanKaryawanId === k.id
                              ? 'btn-silver-neu-3d'
                              : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {k.nama}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-[#94A3B8] block">
                      4. Lokasi / Proyek Lapangan
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {lokasiOptions.map((lok) => (
                        <button
                          key={lok}
                          type="button"
                          onClick={() => setMakanLokasi(lok)}
                          className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                            resolvedMakanLokasi === lok
                              ? 'btn-silver-neu-3d'
                              : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {lok}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {canManagePayroll && (
                  <div className="relative z-10 flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] font-bold text-[#94A3B8]">5. Status Pembayaran Kas:</span>
                    <button
                      type="button"
                      onClick={() => setMakanPotongKas(false)}
                      className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        !makanPotongKas ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      Catat Klaim Saja
                    </button>
                    <button
                      type="button"
                      onClick={() => setMakanPotongKas(true)}
                      className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        makanPotongKas ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      Potong {activeRekening?.nama_bank || 'Kas'} &amp; Masuk Tab Pengeluaran
                    </button>
                  </div>
                )}

                <div className="relative z-10">
                  <ReceiptUpload token={token} value={fotoNotaUrl} onChange={setFotoNotaUrl} />
                </div>

                <div className="relative z-10 flex justify-end gap-2 pt-2 border-t border-slate-400/20">
                  <button
                    type="button"
                    onClick={() => setShowFormMakan(false)}
                    className="btn-neu min-h-[38px] px-4 py-2 !rounded-full text-xs font-bold cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSaveQuickMakan}
                    className="btn-silver-neu-3d min-h-[38px] px-5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Simpan Klaim ({formatRupiah(makanNominal)})</span>
                  </button>
                </div>
              </div>
            </BentoCard>
          )}

          {/* Rekap Otomatis per Karyawan */}
          <BentoCard>
            <div className="dark-metallic-card p-4 sm:p-5 space-y-3">
              <div className="relative z-10">
                <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                  Rekap Makan &amp; BBM per Karyawan · {NAMA_BULAN[bulan - 1]} {tahun}
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  Akumulasi klaim uang makan &amp; BBM setiap personel lapangan
                </p>
              </div>
              <div className="relative z-10 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                      <th className="py-2.5 px-3">Nama Karyawan</th>
                      <th className="py-2.5 px-3 text-right">Uang Makan</th>
                      <th className="py-2.5 px-3 text-right">BBM</th>
                      <th className="py-2.5 px-3 text-right">Paket Makan &amp; BBM</th>
                      <th className="py-2.5 px-3 text-right">Total Periode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400/15 text-xs">
                    {rekapMakanPerKaryawan.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-[#94A3B8]">
                          Belum ada klaim uang makan &amp; BBM pada {NAMA_BULAN[bulan - 1]} {tahun}.
                        </td>
                      </tr>
                    ) : (
                      rekapMakanPerKaryawan.map((row) => (
                        <tr key={row.nama} className="hover:bg-white/[0.04] transition-colors">
                          <td className="py-2.5 px-3 font-bold text-[#F8FAFC]">
                            {row.nama}{' '}
                            <span className="font-normal text-[#94A3B8]">({row.count}x)</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num font-bold dark-metallic-number">
                            {formatRupiah(row.makan)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num font-bold dark-metallic-number">
                            {formatRupiah(row.bbm)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num font-bold dark-metallic-number">
                            {formatRupiah(row.keduanya)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num font-extrabold dark-metallic-number">
                            {formatRupiah(row.total)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </BentoCard>

          {/* Riwayat Entri Makan & BBM */}
          <BentoCard>
            <div className="dark-metallic-card p-4 sm:p-5 space-y-3">
              <h3 className="relative z-10 text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                Riwayat Klaim Makan &amp; BBM ({entriesBulan.length})
              </h3>
              {entriesBulan.length === 0 ? (
                <div className="relative z-10 neu-inset rounded-2xl p-6 text-center text-xs text-[#94A3B8]">
                  Belum ada entri makan &amp; BBM pada periode ini.
                </div>
              ) : (
                <div className="relative z-10 divide-y divide-slate-400/15">
                  {entriesBulan.map((item) => (
                    <div
                      key={item.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                          <span className="font-mono-num">{formatTanggal(item.tanggal)}</span>
                          <span>·</span>
                          <span className="font-semibold text-[#F8FAFC]">{item.jenis}</span>
                          <span>·</span>
                          <StatusLabel status={item.status_bayar} />
                        </div>
                        <p className="text-sm font-bold text-[#F8FAFC]">
                          {item.nama_karyawan} — {item.lokasi_proyek}
                        </p>
                        {item.keterangan && <p className="text-xs text-[#94A3B8]">{item.keterangan}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="text-base sm:text-lg font-extrabold dark-metallic-number font-mono-num">
                          {formatRupiah(item.nominal)}
                        </span>
                        {item.status_bayar !== 'Dibayar' && canManagePayroll && activeRekening && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handlePaySingleMakan(item.id)}
                            className="btn-silver-neu-3d px-3 py-1.5 !rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Bayar</span>
                          </button>
                        )}
                        {item.foto_nota_url && (
                          <button
                            type="button"
                            onClick={() => setNotaPreview(item.foto_nota_url!)}
                            className="btn-neu px-3 py-1.5 !rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer"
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

      {/* SUB-TAB 3: MASTER KARYAWAN */}
      {activeTab === 'KARYAWAN' && canManagePayroll && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#94A3B8]">
              Terdaftar {data.karyawan.length} personel aktif pada Master Karyawan PT SMSI
            </span>
            <button
              type="button"
              onClick={() => setShowAddKaryawan((s) => !s)}
              className="btn-silver-neu-3d min-h-[36px] px-4 py-1.5 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{showAddKaryawan ? 'Tutup Panel' : 'Tambah Karyawan Cepat (1-Klik)'}</span>
            </button>
          </div>

          {showAddKaryawan && (
            <BentoCard>
              <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
                <h3 className="relative z-10 text-sm font-extrabold text-[#F8FAFC]">
                  Sinkronisasi / Tambah Karyawan 1-Klik (Tanpa Pengetikan)
                </h3>

                {unregisteredAccounts.length > 0 && (
                  <div className="relative z-10 space-y-1.5">
                    <span className="text-[11px] font-bold text-[#94A3B8] block">
                      1. Pilih Akun Terdaftar yang Belum Masuk Payroll
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {unregisteredAccounts.map((acc) => (
                        <button
                          key={acc.key}
                          type="button"
                          onClick={() => setSelectedCandidateId(acc.key)}
                          className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                            (selectedCandidateId || unregisteredAccounts[0]?.key) === acc.key
                              ? 'btn-silver-neu-3d'
                              : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {acc.nama}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="relative z-10 space-y-1.5">
                  <span className="text-[11px] font-bold text-[#94A3B8] block">
                    {unregisteredAccounts.length > 0 ? '2. ' : '1. '}Pilih Jabatan &amp; Standar Gaji Pokok
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {JABATAN_PRESETS.map((preset, idx) => (
                      <button
                        key={preset.jabatan}
                        type="button"
                        onClick={() => setSelectedPresetIdx(idx)}
                        className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          selectedPresetIdx === idx ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {preset.jabatan} ({formatRupiah(preset.gaji)})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative z-10 flex justify-end gap-2 pt-2 border-t border-slate-400/20">
                  <button
                    type="button"
                    onClick={() => setShowAddKaryawan(false)}
                    className="btn-neu px-4 py-1.5 !rounded-full text-xs font-bold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleQuickAddKaryawan}
                    className="btn-silver-neu-3d px-5 py-1.5 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Tambahkan ke Master Karyawan</span>
                  </button>
                </div>
              </div>
            </BentoCard>
          )}

          <BentoCard>
            <div className="dark-metallic-card p-4 sm:p-5">
              <div className="relative z-10 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                      <th className="py-3 px-3">NIK</th>
                      <th className="py-3 px-3">Nama</th>
                      <th className="py-3 px-3">Jabatan &amp; Divisi</th>
                      <th className="py-3 px-3">No. HP</th>
                      <th className="py-3 px-3 text-right">Gaji Pokok</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400/15 text-xs">
                    {data.karyawan.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#94A3B8]">
                          Belum ada data karyawan di database Supabase.
                        </td>
                      </tr>
                    ) : (
                      data.karyawan.map((k) => (
                        <tr key={k.id} className="hover:bg-white/[0.04] transition-colors">
                          <td className="py-3 px-3 font-mono-num font-bold text-[#F8FAFC]">{k.nik}</td>
                          <td className="py-3 px-3 font-bold text-[#F8FAFC]">{k.nama}</td>
                          <td className="py-3 px-3 text-[#94A3B8]">
                            {k.jabatan} · {k.divisi}
                          </td>
                          <td className="py-3 px-3 font-mono-num text-[#94A3B8]">{k.no_hp || '-'}</td>
                          <td className="py-3 px-3 text-right font-mono-num font-extrabold dark-metallic-number">
                            {formatRupiah(k.gaji_pokok)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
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
                <h4 className="text-sm font-bold text-[#F8FAFC]">Foto Nota BBM / Makan</h4>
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
                alt="Nota Makan BBM"
                className="relative z-10 w-full max-h-[70vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </BentoContainer>
  );
};
