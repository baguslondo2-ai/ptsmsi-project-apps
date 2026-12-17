import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Loader2,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, UserProfile } from '../../types';
import { formatRupiah, formatTanggal } from '../../utils/format';
import { BentoCard, BentoContainer, BentoFrameGroup } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';

interface ArusKasModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

export const ArusKasModule: React.FC<ArusKasModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
}) => {
  const [selectedRekening, setSelectedRekening] = useState<string>('ALL');
  const [filterTipe, setFilterTipe] = useState<'ALL' | 'MASUK' | 'KELUAR'>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');

  const [showAddRekening, setShowAddRekening] = useState(false);
  const [bankNama, setBankNama] = useState('');
  const [bankNomor, setBankNomor] = useState('');
  const [bankSaldoAwal, setBankSaldoAwal] = useState('');

  const [showAddTrx, setShowAddTrx] = useState(false);
  const [trxTanggal, setTrxTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [trxRekeningId, setTrxRekeningId] = useState(data.rekening[0]?.id || '');
  const [trxTipe, setTrxTipe] = useState<'MASUK' | 'KELUAR'>('MASUK');
  const [trxKategori, setTrxKategori] = useState('Termin Proyek PLN');
  const [trxNominal, setTrxNominal] = useState('');
  const [trxKeterangan, setTrxKeterangan] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accountStats = useMemo(() => {
    return data.rekening.map((rek) => {
      const mutasi = data.arus_kas.filter((a) => a.rekening_id === rek.id);
      const totalMasuk = mutasi
        .filter((m) => m.tipe === 'MASUK')
        .reduce((s, m) => s + m.nominal, 0);
      const totalKeluar = mutasi
        .filter((m) => m.tipe === 'KELUAR')
        .reduce((s, m) => s + m.nominal, 0);
      return { ...rek, totalMasuk, totalKeluar, count: mutasi.length };
    });
  }, [data.rekening, data.arus_kas]);

  const filteredKas = useMemo(() => {
    return data.arus_kas.filter((k) => {
      if (selectedRekening !== 'ALL' && k.rekening_id !== selectedRekening) return false;
      if (filterTipe !== 'ALL' && k.tipe !== filterTipe) return false;
      if (startDate && k.tanggal < startDate) return false;
      if (endDate && k.tanggal > endDate) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${k.kategori} ${k.keterangan} ${k.nama_bank || ''} ${k.referensi_modul}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.arus_kas, selectedRekening, filterTipe, startDate, endDate, search]);

  const handleCreateRekening = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/rekening', {
        method: 'POST',
        token,
        body: {
          nama_bank: bankNama,
          nomor_rekening: bankNomor,
          saldo_awal: Number(bankSaldoAwal || 0),
        },
      });
      setBankNama('');
      setBankNomor('');
      setBankSaldoAwal('');
      setShowAddRekening(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTrx = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/arus-kas', {
        method: 'POST',
        token,
        body: {
          tanggal: trxTanggal,
          rekening_id: trxRekeningId || data.rekening[0]?.id,
          tipe: trxTipe,
          kategori: trxKategori,
          nominal: Number(trxNominal),
          keterangan: trxKeterangan,
        },
      });
      setTrxNominal('');
      setTrxKeterangan('');
      setShowAddTrx(false);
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
          icon={Wallet}
          title="Arus Kas Multi-Rekening"
          subtitle="Pantau saldo real-time Bank BNI, Bank BCA, Kas Tunai, dan mutasi otomatis antar modul"
          user={user}
        />
      </BentoCard>

      {/* Toolbar Aksi */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
            Total {data.rekening.length} rekening aktif · {data.arus_kas.length} mutasi tercatat
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowAddRekening((s) => !s)}
              className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Building2 className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
              <span>Tambah Rekening</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddTrx((s) => !s)}
              className="btn-maroon-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Catat Kas Masuk / Keluar</span>
            </button>
          </div>
        </div>
      </BentoCard>

      {/* Form Tambah Rekening */}
      {showAddRekening && (
        <BentoCard className="maroon-frame-3d">
          <form onSubmit={handleCreateRekening} className="neu-surface p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">Tambah Rekening Bank / Kas Baru</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nama Bank / Kas</label>
                <input
                  type="text"
                  required
                  value={bankNama}
                  onChange={(e) => setBankNama(e.target.value)}
                  placeholder="Contoh: Bank Mandiri"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nomor Rekening / Kode</label>
                <input
                  type="text"
                  required
                  value={bankNomor}
                  onChange={(e) => setBankNomor(e.target.value)}
                  placeholder="Contoh: 155-00-98212-1"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Saldo Awal (Rp)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={bankSaldoAwal}
                  onChange={(e) => setBankSaldoAwal(e.target.value)}
                  placeholder="0"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
            </div>
            {error && <p className="text-xs font-semibold text-red-700 dark:text-rose-400">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddRekening(false)}
                className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-maroon-3d px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Simpan Rekening</span>
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* Form Catat Arus Kas Manual */}
      {showAddTrx && (
        <BentoCard className="maroon-frame-3d">
          <form onSubmit={handleCreateTrx} className="neu-surface p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">Catat Transaksi Arus Kas</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tanggal</label>
                <input
                  type="date"
                  required
                  value={trxTanggal}
                  onChange={(e) => setTrxTanggal(e.target.value)}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Rekening</label>
                <select
                  value={trxRekeningId}
                  onChange={(e) => setTrxRekeningId(e.target.value)}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                >
                  {data.rekening.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nama_bank} ({formatRupiah(r.saldo_berjalan)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tipe Mutasi</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTrxTipe('MASUK')}
                    className={`py-2.5 text-xs font-bold rounded-xl cursor-pointer ${
                      trxTipe === 'MASUK' ? 'btn-maroon-3d' : 'btn-neu'
                    }`}
                  >
                    Kas Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrxTipe('KELUAR')}
                    className={`py-2.5 text-xs font-bold rounded-xl cursor-pointer ${
                      trxTipe === 'KELUAR' ? 'btn-maroon-3d' : 'btn-neu'
                    }`}
                  >
                    Kas Keluar
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Kategori</label>
                <input
                  type="text"
                  required
                  value={trxKategori}
                  onChange={(e) => setTrxKategori(e.target.value)}
                  placeholder="Termin Proyek PLN / Setoran Modal / Operasional"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nominal (Rp)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={trxNominal}
                  onChange={(e) => setTrxNominal(e.target.value)}
                  placeholder="1500000"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Keterangan</label>
                <input
                  type="text"
                  required
                  value={trxKeterangan}
                  onChange={(e) => setTrxKeterangan(e.target.value)}
                  placeholder="Detail transaksi..."
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
            </div>
            {error && <p className="text-xs font-semibold text-red-700 dark:text-rose-400">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddTrx(false)}
                className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-maroon-3d px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Simpan Mutasi Kas</span>
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* Kartu Multi-Rekening dalam Maroon Outer Frame */}
      <BentoFrameGroup className="maroon-frame-3d">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          {accountStats.map((rek) => {
            const isSelected = selectedRekening === rek.id;
            return (
              <BentoCard key={rek.id} className="h-full">
                <button
                  type="button"
                  onClick={() => setSelectedRekening(isSelected ? 'ALL' : rek.id)}
                  className={`w-full text-left neu-surface h-full p-5 flex flex-col justify-between gap-3 transition-transform cursor-pointer ${
                    isSelected ? 'ring-2 ring-[#8B0000] dark:ring-rose-500' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-50">{rek.nama_bank}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">{rek.nomor_rekening}</p>
                    </div>
                    <Wallet className="w-5 h-5 text-[#8B0000] dark:text-rose-400 shrink-0" />
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Saldo Berjalan</p>
                    <p className="text-xl font-extrabold text-slate-900 dark:text-slate-50 font-mono-num">
                      {formatRupiah(rek.saldo_berjalan)}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-300/60 dark:border-rose-900/45 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      Awal: <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">{formatRupiah(rek.saldo_awal)}</span>
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-mono-num font-semibold">
                      +{formatRupiah(rek.totalMasuk)}
                    </span>
                    <span className="text-[#8B0000] dark:text-rose-400 font-mono-num font-semibold">
                      -{formatRupiah(rek.totalKeluar)}
                    </span>
                  </div>
                </button>
              </BentoCard>
            );
          })}
        </div>
      </BentoFrameGroup>

      {/* Filter & Tabel Mutasi dalam Maroon Outer Frame */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['ALL', 'MASUK', 'KELUAR'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterTipe(t)}
                  className={`px-3.5 py-2 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                    filterTipe === t ? 'btn-maroon-3d' : 'btn-neu'
                  }`}
                >
                  {t === 'ALL' ? 'Semua Mutasi' : t === 'MASUK' ? 'Kas Masuk' : 'Kas Keluar'}
                </button>
              ))}
              {selectedRekening !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedRekening('ALL')}
                  className="btn-neu px-3 py-2 text-xs font-semibold text-[#8B0000] dark:text-rose-300 cursor-pointer"
                >
                  Reset Filter Rekening
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Tanggal Mulai"
                className="neu-inset px-3 py-2 text-xs outline-none dark:text-slate-100"
              />
              <span className="text-xs text-slate-400 dark:text-slate-500">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="Tanggal Akhir"
                className="neu-inset px-3 py-2 text-xs outline-none dark:text-slate-100"
              />
              <div className="neu-inset px-3 py-2 flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari keterangan..."
                  className="bg-transparent text-xs outline-none w-36 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300/70 dark:border-rose-900/45 text-[11px] font-bold text-slate-500 dark:text-slate-300">
                  <th className="py-3.5 px-4">Tanggal</th>
                  <th className="py-3.5 px-4">Rekening</th>
                  <th className="py-3.5 px-4">Kategori / Modul</th>
                  <th className="py-3.5 px-4">Keterangan</th>
                  <th className="py-3.5 px-4 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/50 dark:divide-rose-900/35 text-xs">
                {filteredKas.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400">
                      Tidak ada transaksi arus kas sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredKas.map((trx) => (
                    <tr key={trx.id} className="hover:bg-white/50 dark:hover:bg-rose-950/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono-num whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatTanggal(trx.tanggal)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {trx.nama_bank || trx.rekening_id}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{trx.kategori}</span>
                        <span className="text-slate-400 dark:text-slate-500"> · {trx.referensi_modul}</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs">{trx.keterangan}</td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-bold whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-end gap-1 ${
                            trx.tipe === 'MASUK'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-[#8B0000] dark:text-rose-400'
                          }`}
                        >
                          {trx.tipe === 'MASUK' ? (
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {trx.tipe === 'MASUK' ? '+' : '-'} {formatRupiah(trx.nominal)}
                        </span>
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
  );
};
