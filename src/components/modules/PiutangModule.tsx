import React, { useMemo, useState } from 'react';
import { AlertTriangle, CreditCard, Loader2, Plus, Receipt } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, Piutang, UserProfile } from '../../types';
import { formatRupiah, formatTanggal, getDaysUntil } from '../../utils/format';
import { BentoCard, BentoContainer, BentoFrameGroup } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { StatusLabel } from '../StatusLabel';

interface PiutangModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

export const PiutangModule: React.FC<PiutangModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [namaPihak, setNamaPihak] = useState('');
  const [nomorInvoice, setNomorInvoice] = useState('');
  const [proyek, setProyek] = useState('');
  const [totalPiutang, setTotalPiutang] = useState('');
  const [jatuhTempo, setJatuhTempo] = useState('');
  const [keterangan, setKeterangan] = useState('');

  const [bayarItem, setBayarItem] = useState<Piutang | null>(null);
  const [nominalBayar, setNominalBayar] = useState('');
  const [rekeningId, setRekeningId] = useState(data.rekening[0]?.id || '');
  const [bayarKet, setBayarKet] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const urgentItems = useMemo(() => {
    return data.piutang.filter((p) => p.status !== 'Lunas' && getDaysUntil(p.jatuh_tempo) <= 7);
  }, [data.piutang]);

  const totals = useMemo(() => {
    return data.piutang.reduce(
      (acc, p) => {
        acc.total += p.total_piutang;
        acc.terbayar += p.terbayar;
        acc.sisa += p.sisa_piutang;
        return acc;
      },
      { total: 0, terbayar: 0, sisa: 0 }
    );
  }, [data.piutang]);

  const handleAddPiutang = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/piutang', {
        method: 'POST',
        token,
        body: {
          tanggal,
          nama_pihak: namaPihak,
          nomor_invoice: nomorInvoice,
          proyek,
          total_piutang: Number(totalPiutang),
          jatuh_tempo: jatuhTempo,
          keterangan,
        },
      });
      setNamaPihak('');
      setNomorInvoice('');
      setProyek('');
      setTotalPiutang('');
      setJatuhTempo('');
      setKeterangan('');
      setShowAdd(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBayarPiutang = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bayarItem) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/piutang/${bayarItem.id}/bayar`, {
        method: 'POST',
        token,
        body: {
          nominal_bayar: Number(nominalBayar),
          rekening_id: rekeningId,
          keterangan: bayarKet,
        },
      });
      setBayarItem(null);
      setNominalBayar('');
      setBayarKet('');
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
          icon={Receipt}
          title="Piutang & Pengingat Jatuh Tempo"
          subtitle="Monitor tagihan termin proyek PLN, cicilan masuk ke rekening, dan pengingat jatuh tempo"
          user={user}
        />
      </BentoCard>

      {/* Toolbar Aksi */}
      <BentoCard className="silver-frame-3d">
        <div className="neu-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-bold text-[#94A3B8]">
            {data.piutang.length} tagihan tercatat · {urgentItems.length} mendekati/lewat jatuh tempo
          </p>
          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="btn-silver-neu-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Catat Piutang Baru</span>
          </button>
        </div>
      </BentoCard>

      {/* Banner Peringatan Otomatis */}
      {urgentItems.length > 0 && (
        <BentoCard className="silver-frame-3d">
          <div className="neu-surface p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2.5 text-[#EF4444]">
              <span className="inline-flex items-center gap-1.5 bg-[#DC2626] text-white text-[11px] font-bold px-2.5 py-1 rounded-lg">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                JATUH TEMPO ({urgentItems.length})
              </span>
              <span className="text-sm font-bold text-[#F8FAFC]">
                Tagihan Piutang Mendekati / Melewati Batas Jatuh Tempo
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {urgentItems.map((u) => {
                const days = getDaysUntil(u.jatuh_tempo);
                return (
                  <div
                    key={u.id}
                    className="neu-inset px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs border border-[#EF4444]/35"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#F8FAFC] truncate">
                        {u.nomor_invoice} — {u.nama_pihak}
                      </p>
                      <p className="text-[#EF4444] font-semibold">
                        {days < 0
                          ? `Terlambat ${Math.abs(days)} hari (${formatTanggal(u.jatuh_tempo)})`
                          : days === 0
                            ? 'Jatuh tempo hari ini'
                            : `Jatuh tempo ${days} hari lagi (${formatTanggal(u.jatuh_tempo)})`}
                      </p>
                    </div>
                    <span className="font-mono-num font-extrabold text-[#EF4444] shrink-0">
                      {formatRupiah(u.sisa_piutang)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </BentoCard>
      )}

      {/* Ringkasan Piutang dalam Silver Outer Frame */}
      <BentoFrameGroup className="silver-frame-3d">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
          <BentoCard className="h-full">
            <div className="dark-metallic-card neu-surface h-full p-5 flex flex-col justify-between gap-2">
              <p className="text-xs font-bold text-[#94A3B8]">Total Nilai Tagihan</p>
              <p className="text-2xl sm:text-3xl font-bold dark-metallic-number tracking-tight font-mono-num">
                {formatRupiah(totals.total)}
              </p>
            </div>
          </BentoCard>
          <BentoCard className="h-full">
            <div className="dark-metallic-card neu-surface h-full p-5 flex flex-col justify-between gap-2">
              <p className="text-xs font-bold text-[#94A3B8]">Sudah Diterima</p>
              <p className="text-2xl sm:text-3xl font-bold dark-metallic-number tracking-tight font-mono-num">
                {formatRupiah(totals.terbayar)}
              </p>
            </div>
          </BentoCard>
          <BentoCard className="h-full">
            <div className="dark-metallic-card neu-surface h-full p-5 flex flex-col justify-between gap-2">
              <p className="text-xs font-bold text-[#94A3B8]">Sisa Piutang Berjalan</p>
              <p className="text-2xl sm:text-3xl font-bold dark-metallic-number tracking-tight font-mono-num">
                {formatRupiah(totals.sisa)}
              </p>
            </div>
          </BentoCard>
        </div>
      </BentoFrameGroup>

      {/* Form Tambah Piutang */}
      {showAdd && (
        <BentoCard className="silver-frame-3d">
          <form onSubmit={handleAddPiutang} className="neu-surface p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#F8FAFC]">Tambah Tagihan Piutang</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Tanggal Invoice</label>
                <input type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Nama Pihak / Unit PLN</label>
                <input type="text" required value={namaPihak} onChange={(e) => setNamaPihak(e.target.value)} placeholder="PT PLN (Persero) UP3 Cikokol" className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Nomor Invoice</label>
                <input type="text" required value={nomorInvoice} onChange={(e) => setNomorInvoice(e.target.value)} placeholder="INV/SMSI/2026/112" className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Nama Proyek</label>
                <input type="text" required value={proyek} onChange={(e) => setProyek(e.target.value)} placeholder="Penarikan Jaringan SUTM Paket C" className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Total Piutang (Rp)</label>
                <input type="number" min={1} required value={totalPiutang} onChange={(e) => setTotalPiutang(e.target.value)} placeholder="75000000" className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Tanggal Jatuh Tempo</label>
                <input type="date" required value={jatuhTempo} onChange={(e) => setJatuhTempo(e.target.value)} className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none" />
              </div>
              <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                <label className="text-xs font-semibold text-[#94A3B8]">Keterangan</label>
                <input type="text" value={keterangan} onChange={(e) => setKeterangan(e.target.value)} placeholder="Catatan termin atau dokumen penagihan..." className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none" />
              </div>
            </div>
            {error && <p className="text-xs font-semibold text-[#EF4444]">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer">Batal</button>
              <button type="submit" disabled={submitting} className="btn-silver-neu-3d px-5 py-2 text-xs font-bold cursor-pointer">Simpan Piutang</button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* Daftar Piutang dalam Silver Outer Frame */}
      <BentoFrameGroup className="silver-frame-3d">
        <div className="space-y-3.5">
          {data.piutang.map((p) => {
            const days = getDaysUntil(p.jatuh_tempo);
            const isAlert = p.status !== 'Lunas' && days <= 7;
            return (
              <BentoCard key={p.id}>
                <div
                  className={`neu-surface p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isAlert ? 'border border-[#EF4444]/35' : ''
                  }`}
                >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                    <span className="font-mono-num font-bold text-[#F8FAFC]">{p.nomor_invoice}</span>
                    <span>·</span>
                    <span>Jatuh Tempo: <span className={`font-mono-num font-semibold ${isAlert ? 'text-[#EF4444]' : 'text-[#F8FAFC]'}`}>{formatTanggal(p.jatuh_tempo)}</span></span>
                    <span>·</span>
                    <StatusLabel status={p.status} />
                  </div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">{p.nama_pihak}</h3>
                  <p className="text-xs text-[#94A3B8]">{p.proyek}</p>
                  {p.keterangan && <p className="text-xs text-[#94A3B8]">{p.keterangan}</p>}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
                  <div className="grid grid-cols-3 gap-4 text-xs text-right">
                    <div>
                      <p className="text-[#94A3B8]">Total</p>
                      <p className="font-mono-num font-bold text-rupiah-metallic">{formatRupiah(p.total_piutang)}</p>
                    </div>
                    <div>
                      <p className="text-[#94A3B8]">Terbayar</p>
                      <p className="font-mono-num font-bold text-rupiah-metallic">{formatRupiah(p.terbayar)}</p>
                    </div>
                    <div>
                      <p className="text-[#94A3B8]">Sisa</p>
                      <p className="font-mono-num font-bold text-rupiah-metallic">{formatRupiah(p.sisa_piutang)}</p>
                    </div>
                  </div>

                  {p.status !== 'Lunas' && (
                    <button
                      type="button"
                      onClick={() => {
                        setBayarItem(p);
                        setNominalBayar(String(p.sisa_piutang));
                        setRekeningId(data.rekening[0]?.id || '');
                        setBayarKet('');
                        setError(null);
                      }}
                      className="btn-silver-neu-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CreditCard className="w-3.5 h-3.5 shrink-0" />
                      <span>Terima Pembayaran</span>
                    </button>
                  )}
                </div>
                </div>
              </BentoCard>
            );
          })}
        </div>
      </BentoFrameGroup>

      {/* Modal Pelunasan Piutang */}
      {bayarItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setBayarItem(null)}
        >
          <div className="silver-frame-3d w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <form
              onSubmit={handleBayarPiutang}
              className="neu-surface p-6 w-full space-y-4"
            >
              <h3 className="text-base font-bold text-[#F8FAFC]">Catat Penerimaan Piutang</h3>
              <div className="neu-inset p-3.5 text-xs space-y-1">
                <p className="font-bold text-[#F8FAFC]">{bayarItem.nomor_invoice} — {bayarItem.nama_pihak}</p>
                <p className="text-[#94A3B8]">Sisa Tagihan: <span className="font-mono-num font-extrabold text-[#EF4444]">{formatRupiah(bayarItem.sisa_piutang)}</span></p>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Nominal Diterima (Rp)</label>
                <input
                  type="number"
                  min={1}
                  max={bayarItem.sisa_piutang}
                  required
                  value={nominalBayar}
                  onChange={(e) => setNominalBayar(e.target.value)}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Masuk ke Rekening</label>
                <select
                  required
                  value={rekeningId}
                  onChange={(e) => setRekeningId(e.target.value)}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none"
                >
                  {data.rekening.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nama_bank} ({formatRupiah(r.saldo_berjalan)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#94A3B8]">Catatan Pembayaran</label>
                <input
                  type="text"
                  value={bayarKet}
                  onChange={(e) => setBayarKet(e.target.value)}
                  placeholder="Transfer termin final / BG..."
                  className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                />
              </div>
              {error && <p className="text-xs font-semibold text-[#EF4444]">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBayarItem(null)} className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer">
                  Batal
                </button>
                <button type="submit" disabled={submitting} className="btn-silver-neu-3d px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan & Tambah Saldo</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </BentoContainer>
  );
};
