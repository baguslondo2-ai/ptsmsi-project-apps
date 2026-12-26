import React, { useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  Loader2,
  Plus,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, Payroll, UserProfile } from '../../types';
import { NAMA_BULAN, formatRupiah } from '../../utils/format';
import { BentoCard, BentoContainer } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { StatusLabel } from '../StatusLabel';

interface PayrollModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

export const PayrollModule: React.FC<PayrollModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
}) => {
  const canManageKaryawan =
    user.role === 'admin_aplikasi' ||
    user.role === 'direktur_utama' ||
    user.role === 'direktur_keuangan' ||
    user.role === 'admin_kantor';
  const canPayPayroll =
    user.role === 'admin_aplikasi' ||
    user.role === 'direktur_utama' ||
    user.role === 'direktur_keuangan' ||
    user.role === 'admin_kantor';

  const now = new Date();
  const [tab, setTab] = useState<'PAYROLL' | 'KARYAWAN'>('PAYROLL');
  const [bulan, setBulan] = useState(now.getMonth() + 1);
  const [tahun, setTahun] = useState(now.getFullYear());

  const [showAddKaryawan, setShowAddKaryawan] = useState(false);
  const [nik, setNik] = useState('');
  const [nama, setNama] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [divisi, setDivisi] = useState('Operasional Jaringan');
  const [noHp, setNoHp] = useState('');
  const [gajiPokok, setGajiPokok] = useState('');

  const [showAddSlip, setShowAddSlip] = useState(false);
  const [slipKaryawanId, setSlipKaryawanId] = useState(data.karyawan[0]?.id || '');
  const [slipGajiPokok, setSlipGajiPokok] = useState('');
  const [slipLembur, setSlipLembur] = useState('0');
  const [slipTunjangan, setSlipTunjangan] = useState('500000');
  const [slipPotongan, setSlipPotongan] = useState('0');

  const [payModal, setPayModal] = useState<Payroll | null>(null);
  const [payRekeningId, setPayRekeningId] = useState(data.rekening[0]?.id || '');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const payrollPeriode = useMemo(
    () => data.payroll.filter((p) => p.bulan === bulan && p.tahun === tahun),
    [data.payroll, bulan, tahun]
  );

  const totalPayrollPeriode = useMemo(
    () => payrollPeriode.reduce((s, p) => s + p.total_bersih, 0),
    [payrollPeriode]
  );

  const handleAddKaryawan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/karyawan', {
        method: 'POST',
        token,
        body: {
          nik,
          nama,
          jabatan,
          divisi,
          no_hp: noHp,
          gaji_pokok: Number(gajiPokok),
        },
      });
      setNik('');
      setNama('');
      setJabatan('');
      setNoHp('');
      setGajiPokok('');
      setShowAddKaryawan(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateBatch = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/payroll/generate-batch', {
        method: 'POST',
        token,
        body: { bulan, tahun },
      });
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSlip = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const kar = data.karyawan.find((k) => k.id === slipKaryawanId);
      await apiFetch('/api/payroll', {
        method: 'POST',
        token,
        body: {
          bulan,
          tahun,
          karyawan_id: slipKaryawanId,
          gaji_pokok: slipGajiPokok ? Number(slipGajiPokok) : kar?.gaji_pokok || 0,
          lembur: Number(slipLembur || 0),
          tunjangan: Number(slipTunjangan || 0),
          potongan: Number(slipPotongan || 0),
        },
      });
      setShowAddSlip(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (id: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/payroll/${id}/workflow`, {
        method: 'PATCH',
        token,
        body: { action: 'APPROVE' },
      });
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/payroll/${payModal.id}/workflow`, {
        method: 'PATCH',
        token,
        body: { action: 'PAY', rekening_id: payRekeningId },
      });
      setPayModal(null);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BentoContainer className="space-y-6">
      <BentoCard>
        <FeatureHeader
          icon={Users}
          title="Gaji / Payroll & Master Karyawan"
          subtitle="Kelola data karyawan PT SMSI & rekap gaji bulanan yang otomatis masuk ke kas keluar saat dibayarkan"
          user={user}
        />
      </BentoCard>

      {/* Tab Switcher */}
      <BentoCard className="silver-frame-3d">
        <div className="neu-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('PAYROLL')}
              className={`min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'PAYROLL' ? 'btn-silver-neu-3d' : 'btn-neu'
              }`}
            >
              <Wallet className="w-4 h-4 shrink-0" />
              <span>Rekap Gaji Bulanan</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('KARYAWAN')}
              className={`min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'KARYAWAN' ? 'btn-silver-neu-3d' : 'btn-neu'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Master Karyawan ({data.karyawan.length})</span>
            </button>
          </div>

          {tab === 'KARYAWAN' && canManageKaryawan && (
            <button
              type="button"
              onClick={() => setShowAddKaryawan((s) => !s)}
              className="btn-silver-neu-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Tambah Karyawan Baru</span>
            </button>
          )}
        </div>
      </BentoCard>

      {error && (
        <div className="neu-surface p-3 text-xs font-semibold text-[#EF4444] border border-[#EF4444]/35 bg-[#EF4444]/10">
          {error}
        </div>
      )}

      {tab === 'PAYROLL' ? (
        <BentoContainer key="PAYROLL" className="space-y-6">
          <BentoCard className="silver-frame-3d">
            <div className="neu-surface p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="neu-inset px-3.5 py-2 flex items-center gap-2">
                  <select value={bulan} onChange={(e) => setBulan(Number(e.target.value))} className="bg-transparent text-xs font-bold text-[#F8FAFC] outline-none">
                    {NAMA_BULAN.map((n, i) => (
                      <option key={n} value={i + 1}>{n}</option>
                    ))}
                  </select>
                  <select value={tahun} onChange={(e) => setTahun(Number(e.target.value))} className="bg-transparent text-xs font-bold font-mono-num text-[#F8FAFC] outline-none">
                    {[tahun - 1, tahun, tahun + 1].map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <p className="text-[11px] text-[#94A3B8]">Total Beban Gaji Periode Ini</p>
                  <p className="text-xl font-bold text-rupiah-metallic font-mono-num">
                    {formatRupiah(totalPayrollPeriode)}
                  </p>
                </div>
              </div>

              {canManageKaryawan && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const first = data.karyawan[0];
                      if (first) setSlipGajiPokok(String(first.gaji_pokok));
                      setShowAddSlip((s) => !s);
                    }}
                    className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#F8FAFC] shrink-0" />
                    <span>Input Slip Manual</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateBatch}
                    disabled={submitting}
                    className="btn-silver-neu-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Generate Rekap Semua Karyawan</span>
                  </button>
                </div>
              )}
            </div>
          </BentoCard>

          {showAddSlip && canManageKaryawan && (
            <BentoCard className="silver-frame-3d">
              <form onSubmit={handleAddSlip} className="neu-surface p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#F8FAFC]">
                  Tambah Slip Gaji ({NAMA_BULAN[bulan - 1]} {tahun})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="space-y-1 sm:col-span-2 lg:col-span-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Karyawan</label>
                    <select
                      value={slipKaryawanId}
                      onChange={(e) => {
                        setSlipKaryawanId(e.target.value);
                        const kar = data.karyawan.find((k) => k.id === e.target.value);
                        if (kar) setSlipGajiPokok(String(kar.gaji_pokok));
                      }}
                      className="w-full neu-inset px-3 py-2.5 text-sm text-[#F8FAFC] outline-none"
                    >
                      {data.karyawan.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Gaji Pokok (Rp)</label>
                    <input type="number" min={0} required value={slipGajiPokok} onChange={(e) => setSlipGajiPokok(e.target.value)} className="w-full neu-inset px-3 py-2.5 text-sm font-mono-num text-[#F8FAFC] outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Lembur (Rp)</label>
                    <input type="number" min={0} value={slipLembur} onChange={(e) => setSlipLembur(e.target.value)} className="w-full neu-inset px-3 py-2.5 text-sm font-mono-num text-[#F8FAFC] outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Tunjangan (Rp)</label>
                    <input type="number" min={0} value={slipTunjangan} onChange={(e) => setSlipTunjangan(e.target.value)} className="w-full neu-inset px-3 py-2.5 text-sm font-mono-num text-[#F8FAFC] outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Potongan (Rp)</label>
                    <input type="number" min={0} value={slipPotongan} onChange={(e) => setSlipPotongan(e.target.value)} className="w-full neu-inset px-3 py-2.5 text-sm font-mono-num text-[#F8FAFC] outline-none" />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowAddSlip(false)} className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer">Batal</button>
                  <button type="submit" disabled={submitting} className="btn-silver-neu-3d px-5 py-2 text-xs font-bold cursor-pointer">Simpan Slip</button>
                </div>
              </form>
            </BentoCard>
          )}

          <BentoCard className="silver-frame-3d">
            <div className="neu-surface p-5">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                      <th className="py-3.5 px-4">Karyawan</th>
                      <th className="py-3.5 px-4 text-right">Gaji Pokok</th>
                      <th className="py-3.5 px-4 text-right">Lembur</th>
                      <th className="py-3.5 px-4 text-right">Tunjangan</th>
                      <th className="py-3.5 px-4 text-right">Potongan</th>
                      <th className="py-3.5 px-4 text-right">Total Bersih</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400/15 text-xs">
                    {payrollPeriode.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-[#94A3B8]">
                          Belum ada slip gaji untuk {NAMA_BULAN[bulan - 1]} {tahun}. Klik &quot;Generate Rekap Semua Karyawan&quot;.
                        </td>
                      </tr>
                    ) : (
                      payrollPeriode.map((p) => (
                        <tr key={p.id} className="hover:bg-white/[0.04] transition-colors">
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-[#F8FAFC]">{p.nama_karyawan}</p>
                            <p className="text-[11px] text-[#94A3B8]">{p.jabatan}</p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-num font-bold text-rupiah-metallic">{formatRupiah(p.gaji_pokok)}</td>
                          <td className="py-3.5 px-4 text-right font-mono-num font-bold text-rupiah-metallic">{formatRupiah(p.lembur)}</td>
                          <td className="py-3.5 px-4 text-right font-mono-num font-bold text-rupiah-metallic">{formatRupiah(p.tunjangan)}</td>
                          <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#EF4444]">-{formatRupiah(p.potongan)}</td>
                          <td className="py-3.5 px-4 text-right font-mono-num font-bold text-rupiah-metallic">
                            {formatRupiah(p.total_bersih)}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusLabel status={p.status} />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {p.status === 'Draft' && canManageKaryawan && (
                              <button
                                type="button"
                                onClick={() => handleApprove(p.id)}
                                className="btn-silver-neu-3d px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                <span>Setujui</span>
                              </button>
                            )}
                            {p.status === 'Disetujui' && canPayPayroll && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayModal(p);
                                  setPayRekeningId(data.rekening[0]?.id || '');
                                }}
                                className="btn-silver-neu-3d px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                                <span>Bayar Gaji</span>
                              </button>
                            )}
                            {p.status === 'Dibayar' && (
                              <span className="text-[11px] text-[#94A3B8]">
                                Via {data.rekening.find((r) => r.id === p.rekening_id)?.nama_bank || 'Bank'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </BentoCard>
        </BentoContainer>
      ) : (
        <BentoContainer key="KARYAWAN" className="space-y-6">
          {showAddKaryawan && canManageKaryawan && (
            <BentoCard className="silver-frame-3d">
              <form onSubmit={handleAddKaryawan} className="neu-surface p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#F8FAFC]">Data Karyawan Baru PT SMSI</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">NIK Karyawan</label>
                    <input type="text" required value={nik} onChange={(e) => setNik(e.target.value)} placeholder="SMSI-006" className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Nama Lengkap</label>
                    <input type="text" required value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama lengkap" className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Jabatan</label>
                    <input type="text" required value={jabatan} onChange={(e) => setJabatan(e.target.value)} placeholder="Teknisi Jaringan SUTM" className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Divisi</label>
                    <input type="text" value={divisi} onChange={(e) => setDivisi(e.target.value)} className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">No. HP / WhatsApp</label>
                    <input type="text" value={noHp} onChange={(e) => setNoHp(e.target.value)} placeholder="0812-xxxx-xxxx" className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Gaji Pokok (Rp)</label>
                    <input type="number" min={0} required value={gajiPokok} onChange={(e) => setGajiPokok(e.target.value)} placeholder="4500000" className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowAddKaryawan(false)} className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer">Batal</button>
                  <button type="submit" disabled={submitting} className="btn-silver-neu-3d px-5 py-2 text-xs font-bold cursor-pointer">Simpan Karyawan</button>
                </div>
              </form>
            </BentoCard>
          )}

          <BentoCard className="silver-frame-3d">
            <div className="neu-surface p-5">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                      <th className="py-3.5 px-4">NIK</th>
                      <th className="py-3.5 px-4">Nama</th>
                      <th className="py-3.5 px-4">Jabatan &amp; Divisi</th>
                      <th className="py-3.5 px-4">No. HP</th>
                      <th className="py-3.5 px-4 text-right">Gaji Pokok</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400/15 text-xs">
                    {data.karyawan.map((k) => (
                      <tr key={k.id} className="hover:bg-white/[0.04] transition-colors">
                        <td className="py-3.5 px-4 font-mono-num font-bold text-[#F8FAFC]">{k.nik}</td>
                        <td className="py-3.5 px-4 font-bold text-[#F8FAFC]">{k.nama}</td>
                        <td className="py-3.5 px-4 text-[#94A3B8]">{k.jabatan} · {k.divisi}</td>
                        <td className="py-3.5 px-4 font-mono-num text-[#94A3B8]">{k.no_hp || '-'}</td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#F8FAFC]">
                          {formatRupiah(k.gaji_pokok)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </BentoCard>
        </BentoContainer>
      )}

      {/* Modal Pembayaran Gaji */}
      {payModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPayModal(null)}
        >
          <div className="silver-frame-3d w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <form
              onSubmit={handlePaySubmit}
              className="neu-surface p-6 w-full space-y-4"
            >
              <h3 className="text-base font-bold text-[#F8FAFC]">Bayar Gaji &amp; Catat Kas Keluar</h3>
              <div className="neu-inset p-3.5 text-xs space-y-1">
                <p className="font-bold text-[#F8FAFC]">{payModal.nama_karyawan}</p>
                <p className="text-[#94A3B8]">Periode {NAMA_BULAN[payModal.bulan - 1]} {payModal.tahun}</p>
                <p className="text-base font-extrabold text-[#EF4444] font-mono-num pt-1">
                  {formatRupiah(payModal.total_bersih)}
                </p>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Rekening Pembayaran Gaji</label>
                <select
                  required
                  value={payRekeningId}
                  onChange={(e) => setPayRekeningId(e.target.value)}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none"
                >
                  {data.rekening.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nama_bank} ({formatRupiah(r.saldo_berjalan)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayModal(null)} className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer">
                  Batal
                </button>
                <button type="submit" disabled={submitting} className="btn-silver-neu-3d px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Bayar Sekarang</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </BentoContainer>
  );
};
