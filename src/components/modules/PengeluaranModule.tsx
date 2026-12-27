import React, { useState } from 'react';
import {
  Check,
  CreditCard,
  Eye,
  FolderPlus,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AppDataset, Pengeluaran, UserProfile } from '../../types';
import { formatRupiah } from '../../utils/format';
import { DirectorPengeluaranView } from '../DirectorPengeluaranView';
import { ReceiptUpload } from '../ReceiptUpload';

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
    user.role === 'admin_aplikasi' ||
    user.role === 'direktur_utama' ||
    user.role === 'direktur_keuangan' ||
    user.role === 'admin_kantor';

  const isExecutiveReadOnly =
    user.role === 'direktur_utama' || user.role === 'direktur_teknik';

  const [showForm, setShowForm] = useState(
    user.role === 'kepala_mandor' || user.role === 'mandor'
  );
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
  const [payImmediately, setPayImmediately] = useState(true);

  const [notaModalUrl, setNotaModalUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setPayImmediately(true);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (isExecutiveReadOnly) {
    return <DirectorPengeluaranView data={data} user={user} />;
  }

  return (
    <div className="space-y-4">
      <DirectorPengeluaranView
        data={data}
        user={user}
        showActionColumn
        headerActionSlot={
          <div className="flex flex-wrap items-center gap-2">
            {canApproveOrPay && (
              <button
                type="button"
                onClick={() => setShowNewCat((s) => !s)}
                className="btn-neu inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="h-3.5 w-3.5 shrink-0" />
                <span>Tambah Kategori</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowForm((s) => !s)}
              className="btn-silver-neu-3d inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold text-slate-950 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>{showForm ? 'Tutup Form' : 'Ajukan Pengeluaran'}</span>
            </button>
          </div>
        }
        extraTopContent={
          <>
            {showNewCat && canApproveOrPay && (
              <form
                onSubmit={handleCreateCategory}
                className="dark-metallic-card rounded-2xl p-5 space-y-4"
              >
                <h3 className="text-sm font-bold text-white">Tambah Kategori Pengeluaran Baru</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-400">Nama Kategori</label>
                    <input
                      type="text"
                      required
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Contoh: K3 & Alat Pelindung Diri"
                      className="w-full neu-inset px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-400">Deskripsi</label>
                    <input
                      type="text"
                      value={newCatDesc}
                      onChange={(e) => setNewCatDesc(e.target.value)}
                      placeholder="Helm proyek, body harness, sepatu safety PLN"
                      className="w-full neu-inset px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewCat(false)}
                    className="btn-neu rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-silver-neu-3d rounded-xl px-5 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
                  >
                    Simpan Kategori
                  </button>
                </div>
              </form>
            )}

            {showForm && (
              <form
                onSubmit={handleSubmitPengeluaran}
                className="dark-metallic-card rounded-2xl p-5 space-y-4"
              >
                <h3 className="text-base font-bold text-white">
                  Form Pengajuan Pengeluaran Lapangan
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-400">Tanggal</label>
                    <input
                      type="date"
                      required
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      className="w-full min-h-[44px] neu-inset px-3.5 py-2.5 text-sm text-white outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-400">
                      Kategori Pengeluaran
                    </label>
                    <select
                      value={kategori}
                      onChange={(e) => setKategori(e.target.value)}
                      className="w-full min-h-[44px] neu-inset px-3.5 py-2.5 text-sm text-white outline-none bg-transparent"
                    >
                      {data.kategori_pengeluaran.map((k) => (
                        <option key={k.id} value={k.nama} className="bg-slate-950">
                          {k.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-400">
                      Uraian Pengeluaran
                    </label>
                    <input
                      type="text"
                      required
                      value={uraian}
                      onChange={(e) => setUraian(e.target.value)}
                      placeholder="Contoh: Sewa Skylift & Penarikan Kabel SUTM"
                      className="w-full min-h-[44px] neu-inset px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-400">
                      Lokasi Proyek / ULP PLN
                    </label>
                    <input
                      type="text"
                      required
                      value={lokasiProyek}
                      onChange={(e) => setLokasiProyek(e.target.value)}
                      placeholder="Contoh: PLN UP3 Cikokol — Gardu GD-14"
                      className="w-full min-h-[44px] neu-inset px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-400">Nominal (Rp)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={nominal}
                      onChange={(e) => setNominal(e.target.value)}
                      placeholder="2500000"
                      className="w-full min-h-[44px] neu-inset px-3.5 py-2.5 text-sm font-mono-num text-white placeholder:text-slate-500 outline-none"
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

                {error && <p className="text-xs font-semibold text-rose-400">{error}</p>}

                <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="btn-neu min-h-[44px] rounded-xl px-5 py-2 text-xs font-bold cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-silver-neu-3d min-h-[44px] rounded-xl px-6 py-2 text-xs font-extrabold text-slate-950 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Kirim Pengajuan</span>
                  </button>
                </div>
              </form>
            )}
          </>
        }
        renderRowActions={(item) => (
          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
            {item.foto_nota_url && (
              <button
                type="button"
                onClick={() => setNotaModalUrl(item.foto_nota_url!)}
                className="btn-neu rounded-lg px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye className="w-3 h-3" />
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
                    setPayImmediately(true);
                    setActionRekeningId(data.rekening[0]?.id || '');
                  }}
                  className="btn-silver-neu-3d rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Setujui</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionItem(item);
                    setActionMode('REJECT');
                    setActionCatatan('');
                  }}
                  className="btn-neu rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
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
                className="btn-silver-neu-3d rounded-lg px-3 py-1.5 text-[11px] font-extrabold text-slate-950 inline-flex items-center gap-1 cursor-pointer"
              >
                <CreditCard className="w-3 h-3" />
                <span>Bayar</span>
              </button>
            )}
          </div>
        )}
      />

      {/* Modal Approval / Reject / Bayar */}
      {actionItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setActionItem(null)}
        >
          <div className="dark-metallic-card rounded-2xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleWorkflowSubmit} className="p-6 w-full space-y-4">
              <h3 className="text-base font-bold text-white">
                {actionMode === 'APPROVE'
                  ? 'Persetujuan Pengeluaran'
                  : actionMode === 'REJECT'
                    ? 'Tolak Pengajuan Pengeluaran'
                    : 'Pencairan Pembayaran Pengeluaran'}
              </h3>
              <div className="neu-inset p-3.5 text-xs space-y-1">
                <p className="font-bold text-white">{actionItem.uraian}</p>
                <p className="text-slate-400">{actionItem.lokasi_proyek}</p>
                <p className="dark-metallic-number text-base font-extrabold pt-1 tabular-nums">
                  {formatRupiah(actionItem.nominal)}
                </p>
              </div>

              {actionMode === 'APPROVE' && (
                <label className="flex items-center gap-2.5 text-xs font-semibold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payImmediately}
                    onChange={(e) => setPayImmediately(e.target.checked)}
                    className="accent-white w-4 h-4"
                  />
                  <span>Langsung bayarkan sekarang &amp; potong saldo rekening otomatis</span>
                </label>
              )}

              {(actionMode === 'PAY' || (actionMode === 'APPROVE' && payImmediately)) && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-400">
                    Pilih Rekening Sumber Dana
                  </label>
                  <select
                    required
                    value={actionRekeningId}
                    onChange={(e) => setActionRekeningId(e.target.value)}
                    className="w-full neu-inset px-3.5 py-2.5 text-sm text-white outline-none bg-transparent"
                  >
                    {data.rekening.map((r) => (
                      <option key={r.id} value={r.id} className="bg-slate-950">
                        {r.nama_bank} ({formatRupiah(r.saldo_berjalan)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-400">
                  {actionMode === 'REJECT' ? 'Alasan Penolakan (Wajib)' : 'Catatan Approval (Opsional)'}
                </label>
                <textarea
                  rows={3}
                  required={actionMode === 'REJECT'}
                  value={actionCatatan}
                  onChange={(e) => setActionCatatan(e.target.value)}
                  placeholder={
                    actionMode === 'REJECT'
                      ? 'Jelaskan alasan penolakan...'
                      : 'Catatan verifikasi atau nomor referensi transfer...'
                  }
                  className="w-full neu-inset px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none resize-none"
                />
              </div>

              {error && <p className="text-xs font-semibold text-rose-400">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionItem(null)}
                  className="btn-neu rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-silver-neu-3d rounded-xl px-5 py-2 text-xs font-extrabold text-slate-950 flex items-center gap-1.5 cursor-pointer"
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
        </div>
      )}

      {/* Modal Preview Foto Nota */}
      {notaModalUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setNotaModalUrl(null)}
        >
          <div className="dark-metallic-card rounded-2xl max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 w-full space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">Foto Nota Pengeluaran</h4>
                <button
                  type="button"
                  onClick={() => setNotaModalUrl(null)}
                  className="btn-neu rounded-xl p-2 cursor-pointer"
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
        </div>
      )}
    </div>
  );
};
