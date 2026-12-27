import React, { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Loader2,
  PackageCheck,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  AlatDibawaKondisi,
  AlatDibawaLog,
  AlatDibawaStatus,
  AppDataset,
} from '../types';
import { formatTanggal } from '../utils/format';

interface AlatDibawaPanelProps {
  data: AppDataset;
  token: string;
  mode: 'kepala_gudang' | 'staf_gudang' | 'readonly';
  compact?: boolean;
  statusFilter?: 'Semua' | AlatDibawaStatus;
  title?: string;
  subtitle?: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const STATUS_BADGE: Record<AlatDibawaStatus, string> = {
  'Menunggu Konfirmasi': 'bg-amber-500/15 text-amber-400 border border-amber-500/40',
  'Keluar di Lapangan': 'bg-sky-500/15 text-sky-400 border border-sky-500/40',
  Dikembalikan: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35',
};

const KONDISI_OPTIONS: AlatDibawaKondisi[] = ['Baik', 'Perlu Dicek', 'Rusak', 'Hilang'];

export const AlatDibawaPanel: React.FC<AlatDibawaPanelProps> = ({
  data,
  token,
  mode,
  compact = false,
  statusFilter = 'Semua',
  title = 'Alat yang Dibawa ke Lapangan',
  subtitle = 'Input real-time dari Laden, dipantau Mandor, Kepala Gudang & Staf Gudang.',
  onRefresh,
  onToast,
}) => {
  const logs = useMemo(() => {
    const raw = data.alat_dibawa || [];
    if (statusFilter === 'Semua') return raw;
    return raw.filter((l) => l.status === statusFilter);
  }, [data.alat_dibawa, statusFilter]);

  const visibleLogs = compact ? logs.slice(0, 4) : logs;
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const canConfirmStatus = mode === 'kepala_gudang';
  const canEditCondition = mode === 'staf_gudang' || mode === 'kepala_gudang';

  const handleUpdateStatus = async (log: AlatDibawaLog, nextStatus: AlatDibawaStatus) => {
    setBusyKey(log.id);
    try {
      await apiFetch(`/api/alat-dibawa/${log.id}`, {
        method: 'PATCH',
        token,
        body: { status: nextStatus },
      });
      await onRefresh();
      onToast(
        'success',
        nextStatus === 'Keluar di Lapangan'
          ? `Alat proyek "${log.nama_proyek}" dikonfirmasi keluar.`
          : `Pengembalian alat proyek "${log.nama_proyek}" berhasil dicatat.`
      );
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickItemCondition = async (
    log: AlatDibawaLog,
    itemId: string,
    nextCondition: AlatDibawaKondisi
  ) => {
    setBusyKey(`${log.id}:${itemId}`);
    try {
      await apiFetch(`/api/alat-dibawa/${log.id}`, {
        method: 'PATCH',
        token,
        body: {
          items: log.items.map((item) => ({
            id: item.id,
            kondisi_akhir:
              item.id === itemId
                ? nextCondition
                : item.kondisi_akhir || item.kondisi_awal,
          })),
        },
      });
      await onRefresh();
      onToast('success', `Kondisi alat diperbarui menjadi "${nextCondition}".`);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="silver-frame-3d">
      <div className="dark-metallic-card neu-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl neu-inset flex items-center justify-center shrink-0 text-sky-400">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-display font-extrabold text-[#F8FAFC] truncate">
                {title}
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">{subtitle}</p>
            </div>
          </div>

          <span className="text-[11px] font-bold font-mono-num px-3 py-1 rounded-full bg-slate-500/15 text-slate-200 border border-slate-400/35 shrink-0 self-start">
            <span className="dark-metallic-number">{logs.length}</span> Catatan
          </span>
        </div>

        {visibleLogs.length === 0 ? (
          <div className="neu-inset rounded-2xl p-6 text-center">
            <ClipboardCheck className="w-6 h-6 text-[#94A3B8] mx-auto mb-2" />
            <p className="text-xs font-bold text-[#CBD5E1]">Belum ada catatan alat dibawa</p>
            <p className="text-[11px] text-[#94A3B8] mt-1">
              Laden dapat mencatat daftar alat yang dibawa ke proyek pada Tab Proyek &amp; Sub-Pekerjaan (sub-tab Alat Dibawa ke Lapangan).
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleLogs.map((log) => {
              const isBusyLog = busyKey === log.id;
              return (
                <div
                  key={log.id}
                  className="dark-metallic-card neu-surface-sm rounded-2xl p-3.5 sm:p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-extrabold text-[#F8FAFC]">
                          {log.nama_proyek}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${STATUS_BADGE[log.status]}`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] mt-1">
                        Pelapor: <span className="text-[#CBD5E1] font-semibold">{log.pelapor_nama}</span>
                        {' · '}Mandor: <span className="text-[#CBD5E1] font-semibold">{log.mandor_nama}</span>
                        {' · '}Armada: <span className="text-[#CBD5E1] font-semibold">{log.armada_nama}</span>
                        {' · '}
                        {formatTanggal(log.tanggal)} ({log.waktu})
                      </p>
                    </div>

                    {canConfirmStatus && (
                      <div className="flex items-center gap-2 shrink-0">
                        {log.status === 'Menunggu Konfirmasi' && (
                          <button
                            type="button"
                            disabled={isBusyLog}
                            onClick={() => handleUpdateStatus(log, 'Keluar di Lapangan')}
                            className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 !rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            {isBusyLog ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <PackageCheck className="w-3.5 h-3.5" />
                            )}
                            <span>Konfirmasi Keluar</span>
                          </button>
                        )}
                        {log.status === 'Keluar di Lapangan' && (
                          <button
                            type="button"
                            disabled={isBusyLog}
                            onClick={() => handleUpdateStatus(log, 'Dikembalikan')}
                            className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 !rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            {isBusyLog ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RotateCcw className="w-3.5 h-3.5" />
                            )}
                            <span>Konfirmasi Kembali</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-400/20 text-[#94A3B8]">
                          <th className="py-1.5 pr-3 font-bold">Nama Alat</th>
                          <th className="py-1.5 px-2 font-bold">Jumlah</th>
                          <th className="py-1.5 px-2 font-bold">Kondisi Awal</th>
                          <th className="py-1.5 pl-2 font-bold">Kondisi Terkini</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-400/15">
                        {log.items.map((item) => {
                          const currentVal = item.kondisi_akhir || item.kondisi_awal;
                          const isBusyItem = busyKey === `${log.id}:${item.id}`;
                          return (
                            <tr key={item.id}>
                              <td className="py-2 pr-3 font-semibold text-[#F8FAFC]">
                                {item.nama_alat}
                              </td>
                              <td className="py-2 px-2 text-[#CBD5E1] font-mono-num whitespace-nowrap">
                                {item.qty} {item.satuan}
                              </td>
                              <td className="py-2 px-2 text-[#CBD5E1] whitespace-nowrap">
                                {item.kondisi_awal}
                              </td>
                              <td className="py-2 pl-2">
                                {canEditCondition ? (
                                  <div className="flex flex-wrap items-center gap-1">
                                    {KONDISI_OPTIONS.map((k) => {
                                      const isSelected = currentVal === k;
                                      return (
                                        <button
                                          key={k}
                                          type="button"
                                          disabled={isBusyItem || isSelected}
                                          onClick={() =>
                                            handleQuickItemCondition(log, item.id, k)
                                          }
                                          className={`px-2.5 py-0.5 !rounded-full text-[10px] font-extrabold cursor-pointer disabled:opacity-75 whitespace-nowrap ${
                                            isSelected
                                              ? 'btn-silver-neu-3d'
                                              : 'btn-neu text-[#CBD5E1]'
                                          }`}
                                        >
                                          {k}
                                        </button>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <span
                                    className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                                      currentVal === 'Baik'
                                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                                        : currentVal === 'Perlu Dicek'
                                          ? 'bg-amber-500/15 text-amber-400 border-amber-500/40'
                                          : 'bg-rose-500/15 text-rose-400 border-rose-500/35'
                                    }`}
                                  >
                                    {currentVal}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {(log.catatan || log.dikonfirmasi_oleh || log.dikembalikan_oleh) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-400/15 text-[11px] text-[#94A3B8]">
                      <div>
                        {log.catatan && (
                          <span>
                            Catatan: <span className="text-[#CBD5E1]">{log.catatan}</span>
                          </span>
                        )}
                        {log.dikonfirmasi_oleh && (
                          <span className={log.catatan ? 'ml-2' : ''}>
                            · Dikonfirmasi: <span className="text-[#CBD5E1]">{log.dikonfirmasi_oleh}</span>
                          </span>
                        )}
                        {log.dikembalikan_oleh && (
                          <span className="ml-2">
                            · Kembali: <span className="text-emerald-300">{log.dikembalikan_oleh}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
