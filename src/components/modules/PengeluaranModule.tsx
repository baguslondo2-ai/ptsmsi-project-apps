import React, { useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  Eye,
  FileText,
  FolderPlus,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, Pengeluaran, PengeluaranStatus, UserProfile } from '../../types';
import { formatRupiah, formatTanggal } from '../../utils/format';
import { BentoCard, BentoContainer, BentoFrameGroup } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';
import { ReceiptUpload } from '../ReceiptUpload';
import { StatusLabel } from '../StatusLabel';

interface PengeluaranModuleProps {
  data: AppDataset;
  token: string;
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

export const PengeluaranModule: React.FC<PengeluaranModuleProps> = ({
  data,
  token,
  user,
  onRefresh,
}) => {
  const canApproveOrPay =
    user.role === 'direktur' || user.role === 'admin_keuangan' || user.role === 'admin_aplikasi';

  const [statusFilter, setStatusFilter] = useState<'ALL' | PengeluaranStatus>('ALL');
  const [showForm, setShowForm] = useState(user.role === 'supervisor');
  const [showNewCat, setShowNewCat] = useState(false);

  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [kategori, setKategori] = useState(data.kategori_pengeluaran[0]?.nama || 'Jaringan');
  const [uraian, setUraian] = useState('');
  const [lokasiProyek, setLokasiProyek] = useState('');
  const [nominal, setNominal] = useState('');
  const [fotoNotaUrl, setFotoNotaUrl] = useState<string | undefined>(undefined);

  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  const [actionItem, setActionItem] = useState<Pengeluaran | null>(null);
  const [actionMode, setActionMode] = useState<'APPROVE' | 'REJECT' | 'PAY'>('APPROVE');
  const [actionCatatan, setActionCatatan] = useState('');
  const [actionRekeningId, setActionRekeningId] = useState(data.rekening[0]?.id || '');
  const [payImmediately, setPayImmediately] = useState(false);

  const [notaModalUrl, setNotaModalUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredList = useMemo(() => {
    return data.pengeluaran.filter((e) =>
      statusFilter === 'ALL' ? true : e.status === statusFilter
    );
  }, [data.pengeluaran, statusFilter]);

  const handleSubmitPengeluaran = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/pengeluaran', {
        method: 'POST',
        token,
        body: {
          tanggal,
          kategori,
          uraian,
          lokasi_proyek: lokasiProyek,
          nominal: Number(nominal),
          foto_nota_url: fotoNotaUrl,
        },
      });
      setUraian('');
      setLokasiProyek('');
      setNominal('');
      setFotoNotaUrl(undefined);
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const kat = await apiFetch<{ nama: string }>('/api/kategori-pengeluaran', {
        method: 'POST',
        token,
        body: { nama: newCatName, deskripsi: newCatDesc },
      });
      setKategori(kat.nama);
      setNewCatName('');
      setNewCatDesc('');
      setShowNewCat(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleWorkflowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionItem) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/pengeluaran/${actionItem.id}/workflow`, {
        method: 'PATCH',
        token,
        body: {
          action: actionMode,
          catatan_approval: actionCatatan,
          rekening_id:
            actionMode === 'PAY' || (actionMode === 'APPROVE' && payImmediately)
              ? actionRekeningId
              : undefined,
        },
      });
      setActionItem(null);
      setActionCatatan('');
      setPayImmediately(false);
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
          icon={FileText}
          title="Pengeluaran & Approval Workflow"
          subtitle="Alur persetujuan terverifikasi: Diajukan · Disetujui / Ditolak · Dibayar (otomatis memotong saldo rekening)"
          user={user}
        />
      </BentoCard>

      {/* Toolbar Filter Status & Tombol Tambah */}
      <BentoCard className="maroon-frame-3d">
        <div className="neu-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'Diajukan', 'Disetujui', 'Dibayar', 'Ditolak'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                  statusFilter === st ? 'btn-maroon-3d' : 'btn-neu'
                }`}
              >
                {st === 'ALL' ? `Semua (${data.pengeluaran.length})` : st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canApproveOrPay && (
              <button
                type="button"
                onClick={() => setShowNewCat((s) => !s)}
                className="btn-neu min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                <span>Tambah Kategori</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowForm((s) => !s)}
              className="btn-maroon-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Ajukan Pengeluaran</span>
            </button>
          </div>
        </div>
      </BentoCard>

      {/* Tambah Kategori Dinamis */}
      {showNewCat && canApproveOrPay && (
        <BentoCard className="maroon-frame-3d">
          <form onSubmit={handleCreateCategory} className="neu-surface p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">Tambah Kategori Pengeluaran Baru</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nama Kategori</label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Contoh: K3 & Alat Pelindung Diri"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Deskripsi</label>
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Helm proyek, body harness, sepatu safety PLN"
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewCat(false)}
                className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-maroon-3d px-5 py-2 text-xs font-bold cursor-pointer"
              >
                Simpan Kategori
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* Form Pengajuan Pengeluaran (Mobile-First Ergonomic) */}
      {showForm && (
        <BentoCard className="maroon-frame-3d">
          <form onSubmit={handleSubmitPengeluaran} className="neu-surface p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Form Pengajuan Pengeluaran Lapangan</h3>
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
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Kategori Pengeluaran</label>
                <select
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                >
                  {data.kategori_pengeluaran.map((k) => (
                    <option key={k.id} value={k.nama}>
                      {k.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Uraian Pengeluaran</label>
                <input
                  type="text"
                  required
                  value={uraian}
                  onChange={(e) => setUraian(e.target.value)}
                  placeholder="Contoh: Sewa Skylift & Penarikan Kabel SUTM"
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Lokasi Proyek / ULP PLN</label>
                <input
                  type="text"
                  required
                  value={lokasiProyek}
                  onChange={(e) => setLokasiProyek(e.target.value)}
                  placeholder="Contoh: PLN UP3 Cikokol — Gardu GD-14"
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nominal (Rp)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={nominal}
                  onChange={(e) => setNominal(e.target.value)}
                  placeholder="2500000"
                  className="w-full min-h-[46px] neu-inset px-3.5 py-2.5 text-sm font-mono-num outline-none dark:text-slate-50 dark:placeholder:text-slate-500"
                />
              </div>
              <div>
                <ReceiptUpload
                  token={token}
                  value={fotoNotaUrl}
                  onChange={setFotoNotaUrl}
                />
              </div>
            </div>

            {error && <p className="text-xs font-semibold text-red-700 dark:text-rose-400">{error}</p>}

            <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn-neu min-h-[46px] px-5 py-2.5 text-sm font-bold cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-maroon-3d min-h-[48px] px-6 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Kirim Pengajuan</span>
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* Daftar Pengeluaran dalam Maroon Outer Frame */}
      <BentoFrameGroup className="maroon-frame-3d">
        <div className="space-y-3.5">
          {filteredList.length === 0 ? (
            <BentoCard>
              <div className="neu-surface p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Belum ada pengajuan pengeluaran pada status ini.
              </div>
            </BentoCard>
          ) : (
            filteredList.map((item) => (
              <BentoCard key={item.id}>
                <div className="neu-surface p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-num">{formatTanggal(item.tanggal)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{item.kategori}</span>
                    <span aria-hidden="true">·</span>
                    <StatusLabel status={item.status} />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">{item.uraian}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Lokasi: <span className="font-semibold">{item.lokasi_proyek}</span> · Diajukan oleh:{' '}
                    <span className="font-semibold">{item.created_by_name}</span>
                  </p>
                  {item.catatan_approval && (
                    <p className="text-xs text-slate-700 dark:text-slate-200 bg-white/70 dark:bg-black/35 border border-transparent dark:border-rose-900/40 rounded-lg px-2.5 py-1.5 inline-block mt-1">
                      Catatan Approval: <span className="font-semibold">{item.catatan_approval}</span>
                      {item.approved_by_name ? ` (${item.approved_by_name})` : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                  <div className="text-left lg:text-right">
                    <p className="text-lg font-extrabold text-[#8B0000] dark:text-rose-400 font-mono-num">
                      {formatRupiah(item.nominal)}
                    </p>
                    {item.rekening_id && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Rekening:{' '}
                        {data.rekening.find((r) => r.id === item.rekening_id)?.nama_bank ||
                          item.rekening_id}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.foto_nota_url && (
                      <button
                        type="button"
                        onClick={() => setNotaModalUrl(item.foto_nota_url!)}
                        className="btn-neu min-h-[40px] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>Nota</span>
                      </button>
                    )}

                    {canApproveOrPay && item.status === 'Diajukan' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActionItem(item);
                            setActionMode('APPROVE');
                            setActionCatatan('');
                            setPayImmediately(false);
                            setActionRekeningId(data.rekening[0]?.id || '');
                          }}
                          className="btn-maroon-3d min-h-[40px] px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Setujui</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionItem(item);
                            setActionMode('REJECT');
                            setActionCatatan('');
                          }}
                          className="btn-neu min-h-[40px] px-3.5 py-1.5 text-xs font-bold text-red-700 dark:text-rose-400 flex items-center gap-1.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 shrink-0" />
                          <span>Tolak</span>
                        </button>
                      </>
                    )}

                    {canApproveOrPay && item.status === 'Disetujui' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionItem(item);
                          setActionMode('PAY');
                          setActionCatatan(item.catatan_approval || '');
                          setActionRekeningId(data.rekening[0]?.id || '');
                        }}
                        className="btn-maroon-3d min-h-[40px] px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5 shrink-0" />
                        <span>Bayar &amp; Potong Saldo</span>
                      </button>
                    )}
                  </div>
                </div>
                </div>
              </BentoCard>
            ))
          )}
        </div>
      </BentoFrameGroup>

      {/* Modal Approval / Reject / Bayar */}
      {actionItem && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActionItem(null)}
        >
          <form
            onSubmit={handleWorkflowSubmit}
            onClick={(e) => e.stopPropagation()}
            className="neu-surface p-6 w-full max-w-md space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              {actionMode === 'APPROVE'
                ? 'Persetujuan Pengeluaran'
                : actionMode === 'REJECT'
                  ? 'Tolak Pengajuan Pengeluaran'
                  : 'Pencairan Pembayaran Pengeluaran'}
            </h3>
            <div className="neu-inset p-3.5 text-xs space-y-1">
              <p className="font-bold text-slate-900 dark:text-slate-50">{actionItem.uraian}</p>
              <p className="text-slate-600 dark:text-slate-300">{actionItem.lokasi_proyek}</p>
              <p className="text-sm font-extrabold text-[#8B0000] dark:text-rose-400 font-mono-num pt-1">
                {formatRupiah(actionItem.nominal)}
              </p>
            </div>

            {actionMode === 'APPROVE' && (
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payImmediately}
                  onChange={(e) => setPayImmediately(e.target.checked)}
                  className="accent-[#8B0000] w-4 h-4"
                />
                <span>Langsung bayarkan sekarang & potong saldo rekening otomatis</span>
              </label>
            )}

            {(actionMode === 'PAY' || (actionMode === 'APPROVE' && payImmediately)) && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Pilih Rekening Sumber Dana
                </label>
                <select
                  required
                  value={actionRekeningId}
                  onChange={(e) => setActionRekeningId(e.target.value)}
                  className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none dark:text-slate-50"
                >
                  {data.rekening.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nama_bank} ({formatRupiah(r.saldo_berjalan)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {actionMode === 'REJECT' ? 'Alasan Penolakan (Wajib)' : 'Catatan Approval (Opsional)'}
              </label>
              <textarea
                rows={3}
                required={actionMode === 'REJECT'}
                value={actionCatatan}
                onChange={(e) => setActionCatatan(e.target.value)}
                placeholder={
                  actionMode === 'REJECT'
                    ? 'Jelaskan alasan penolakan untuk Supervisor...'
                    : 'Catatan verifikasi atau nomor referensi transfer...'
                }
                className="w-full neu-inset px-3.5 py-2.5 text-sm outline-none resize-none dark:text-slate-50 dark:placeholder:text-slate-500"
              />
            </div>

            {error && <p className="text-xs font-semibold text-red-700 dark:text-rose-400">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionItem(null)}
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
                <span>
                  {actionMode === 'REJECT'
                    ? 'Konfirmasi Tolak'
                    : actionMode === 'PAY' || payImmediately
                      ? 'Bayar & Catat Kas Keluar'
                      : 'Setujui Pengajuan'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Preview Foto Nota */}
      {notaModalUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNotaModalUrl(null)}
        >
          <div className="neu-surface p-4 max-w-lg w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50">Foto Nota Pengeluaran</h4>
              <button
                type="button"
                onClick={() => setNotaModalUrl(null)}
                className="btn-neu p-2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={notaModalUrl}
              alt="Foto Nota Pengeluaran"
              className="w-full max-h-[70vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </BentoContainer>
  );
};
