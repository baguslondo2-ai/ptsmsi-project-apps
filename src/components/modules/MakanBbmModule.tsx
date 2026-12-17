import React, { useMemo, useState } from 'react';
import { Eye, Fuel, Loader2, Plus, Utensils, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, JenisMakanBbm, UserProfile } from '../../types';
import { NAMA_BULAN, formatRupiah, formatTanggal } from '../../utils/format';
import { BentoCard, BentoContainer } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { ReceiptUpload } from '../ReceiptUpload';
import { StatusLabel } from '../StatusLabel';

interface MakanBbmModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

export const MakanBbmModule: React.FC<MakanBbmModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
}) => {
  const now = new Date();
  const [bulan, setBulan] = useState(now.getMonth() + 1);
  const [tahun, setTahun] = useState(now.getFullYear());
  const [showForm, setShowForm] = useState(user.role === 'supervisor');

  const [tanggal, setTanggal] = useState(now.toISOString().slice(0, 10));
  const [karyawanId, setKaryawanId] = useState(data.karyawan[0]?.id || '');
  const [jenis, setJenis] = useState<JenisMakanBbm>('Uang Makan');
  const [nominal, setNominal] = useState('');
  const [lokasiProyek, setLokasiProyek] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [rekeningId, setRekeningId] = useState('');
  const [fotoNotaUrl, setFotoNotaUrl] = useState<string | undefined>(undefined);

  const [notaPreview, setNotaPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const monthPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;

  const entriesBulan = useMemo(
    () => data.makan_bbm.filter((m) => m.tanggal.startsWith(monthPrefix)),
    [data.makan_bbm, monthPrefix]
  );

  const rekapKaryawan = useMemo(() => {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/makan-bbm', {
        method: 'POST',
        token,
        body: {
          tanggal,
          karyawan_id: karyawanId,
          jenis,
          nominal: Number(nominal),
          lokasi_proyek: lokasiProyek,
          keterangan,
          foto_nota_url: fotoNotaUrl,
          rekening_id: rekeningId || undefined,
        },
      });
      setNominal('');
      setLokasiProyek('');
      setKeterangan('');
      setFotoNotaUrl(undefined);
      setShowForm(false);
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
          icon={Fuel}
          title="Uang Makan & BBM Karyawan"
          subtitle="Input cepat tim lapangan dengan bukti foto nota & rekap bulanan per karyawan"
          user={user}
        />
      </BentoCard>

      {/* Toolbar Filter & Tombol Input */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300">
              Periode Rekap
            </span>
            <div className="neu-inset px-3.5 py-2 flex items-center gap-2">
              <select
                value={bulan}
                onChange={(e) => setBulan(Number(e.target.value))}
                className="bg-transparent text-xs font-bold outline-none dark:text-slate-100"
              >
                {NAMA_BULAN.map((n, i) => (
                  <option key={n} value={i + 1}>
                    {n}
                  </option>
                ))}
              </select>
              <select
                value={tahun}
                onChange={(e) => setTahun(Number(e.target.value))}
                className="bg-transparent text-xs font-bold font-mono-num outline-none dark:text-slate-100"
              >
                {[tahun - 1, tahun, tahun + 1].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            className="btn-maroon-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Input Makan / BBM</span>
          </button>
        </div>
      </BentoCard>

      {/* Form Input Cepat Mobile-First */}
      {showForm && (
        <BentoCard className="maroon-frame-3d">
          <form onSubmit={handleSubmit} className="neu-surface p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Catat Uang Makan &amp; BBM Lapangan</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tanggal</label>
                <input
                  type="date"
                  required
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nama Karyawan</label>
                <select
                  required
                  value={karyawanId}
                  onChange={(e) => setKaryawanId(e.target.value)}
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                >
                  {data.karyawan.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama} — {k.jabatan}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Jenis Pengeluaran</label>
                <div className="grid grid-cols-3 gap-2.5">
                  {(['Uang Makan', 'BBM', 'Uang Makan & BBM'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setJenis(opt)}
                      className={`min-h-[46px] px-3 py-2 text-xs sm:text-sm font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer ${
                        jenis === opt ? 'btn-maroon-3d' : 'btn-neu'
                      }`}
                    >
                      {opt === 'BBM' ? (
                        <Fuel className="w-4 h-4 shrink-0" />
                      ) : (
                        <Utensils className="w-4 h-4 shrink-0" />
                      )}
                      <span>{opt}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nominal (Rp)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={nominal}
                  onChange={(e) => setNominal(e.target.value)}
                  placeholder="150000"
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Lokasi Proyek PLN</label>
                <input
                  type="text"
                  required
                  value={lokasiProyek}
                  onChange={(e) => setLokasiProyek(e.target.value)}
                  placeholder="Contoh: PLN ULP Serpong"
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Potong Rekening Langsung (Opsional)
                </label>
                <select
                  value={rekeningId}
                  onChange={(e) => setRekeningId(e.target.value)}
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                >
                  <option value="">Catat Saja (Belum Potong Kas)</option>
                  {data.rekening.map((r) => (
                    <option key={r.id} value={r.id}>
                      Potong {r.nama_bank} ({formatRupiah(r.saldo_berjalan)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Keterangan</label>
                <input
                  type="text"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Pertalite Hilux / Uang makan 4 teknisi"
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="sm:col-span-2">
                <ReceiptUpload token={token} value={fotoNotaUrl} onChange={setFotoNotaUrl} />
              </div>
            </div>

            {error && <p className="text-xs font-semibold text-red-700 dark:text-rose-400">{error}</p>}

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn-neu min-h-[46px] px-5 py-2 text-sm font-bold cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-maroon-3d min-h-[48px] px-6 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Simpan Catatan</span>
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* Rekap Otomatis per Karyawan per Bulan */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Rekap Otomatis per Karyawan · {NAMA_BULAN[bulan - 1]} {tahun}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Akumulasi klaim uang makan &amp; BBM setiap personel lapangan
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300/70 dark:border-rose-900/45 text-[11px] font-bold text-slate-500 dark:text-slate-300">
                  <th className="py-3.5 px-4">Nama Karyawan</th>
                  <th className="py-3.5 px-4 text-right">Uang Makan</th>
                  <th className="py-3.5 px-4 text-right">BBM</th>
                  <th className="py-3.5 px-4 text-right">Uang Makan &amp; BBM</th>
                  <th className="py-3.5 px-4 text-right">Total Bulan Ini</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/50 dark:divide-rose-900/35 text-xs">
                {rekapKaryawan.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-slate-400">
                      Belum ada klaim uang makan &amp; BBM pada {NAMA_BULAN[bulan - 1]} {tahun}.
                    </td>
                  </tr>
                ) : (
                  rekapKaryawan.map((row) => (
                    <tr key={row.nama} className="hover:bg-white/50 dark:hover:bg-rose-950/30 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-slate-100">
                        {row.nama}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">({row.count} entri)</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num dark:text-slate-200">{formatRupiah(row.makan)}</td>
                      <td className="py-3.5 px-4 text-right font-mono-num dark:text-slate-200">{formatRupiah(row.bbm)}</td>
                      <td className="py-3.5 px-4 text-right font-mono-num dark:text-slate-200">{formatRupiah(row.keduanya)}</td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-extrabold text-[#8B0000] dark:text-rose-400">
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

      {/* Riwayat Entri */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Riwayat Pengisian Makan &amp; BBM</h3>
          <div className="divide-y divide-slate-300/50 dark:divide-rose-900/35">
            {entriesBulan.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-num">{formatTanggal(item.tanggal)}</span>
                    <span>·</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{item.jenis}</span>
                    <span>·</span>
                    <StatusLabel status={item.status_bayar} />
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    {item.nama_karyawan} — {item.lokasi_proyek}
                  </p>
                  {item.keterangan && <p className="text-xs text-slate-600 dark:text-slate-300">{item.keterangan}</p>}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-base font-extrabold text-[#8B0000] dark:text-rose-400 font-mono-num">
                    {formatRupiah(item.nominal)}
                  </span>
                  {item.foto_nota_url && (
                    <button
                      type="button"
                      onClick={() => setNotaPreview(item.foto_nota_url!)}
                      className="btn-neu px-3 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span>Nota</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </BentoCard>

      {notaPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNotaPreview(null)}
        >
          <div className="neu-surface p-4 max-w-lg w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50">Foto Nota BBM / Makan</h4>
              <button type="button" onClick={() => setNotaPreview(null)} className="btn-neu p-2">
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={notaPreview} alt="Nota Makan BBM" className="w-full max-h-[70vh] object-contain rounded-xl" />
          </div>
        </div>
      )}
    </BentoContainer>
  );
};
