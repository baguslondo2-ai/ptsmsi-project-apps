import React, { useMemo } from 'react';
import { CheckCircle2, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import type { AppDataset, UserProfile } from '../types';
import {
  buildCompletedJobsLogRows,
  exportCompletedJobsExcel,
  exportCompletedJobsPdf,
  exportCompletedJobsWord,
} from '../utils/adminKantorReport';

interface CompletedJobsLogSectionProps {
  data: AppDataset;
  user: UserProfile;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

export const CompletedJobsLogSection: React.FC<CompletedJobsLogSectionProps> = ({
  data,
  user,
  onNotify,
}) => {
  const rows = useMemo(() => buildCompletedJobsLogRows(data), [data]);

  const handleExport = (kind: 'word' | 'pdf' | 'excel') => {
    try {
      if (kind === 'word') {
        exportCompletedJobsWord(data, user.nama_lengkap);
        onNotify?.('File Word Log Pekerjaan Selesai (.doc) siap diunduh.');
      } else if (kind === 'pdf') {
        exportCompletedJobsPdf(data, user.nama_lengkap);
        onNotify?.('File PDF Log Pekerjaan Selesai siap diunduh / dicetak.');
      } else {
        exportCompletedJobsExcel(data, user.nama_lengkap);
        onNotify?.('File Excel Log Pekerjaan Selesai (.xlsx) berhasil diunduh.');
      }
    } catch (err) {
      onNotify?.(`Gagal mengekspor laporan: ${(err as Error).message}`, 'error');
    }
  };

  return (
    <section className="dark-metallic-card p-4 sm:p-6 space-y-4">
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-400/15">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
              Log Pekerjaan Selesai (100% Otomatis &amp; Terkonfirmasi)
            </h3>
            <span className="dark-metallic-number text-sm font-extrabold font-mono-num">
              {rows.length}
            </span>
          </div>
          <p className="text-[11px] text-[#94A3B8]">
            Arsip otomatis seluruh pekerjaan 100% dari laporan Mandor maupun konfirmasi Manager Teknik, lengkap dengan nama mandor &amp; material PLN — tetap tersimpan rapi &amp; siap cetak Word, PDF, dan Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('word')}
            className="btn-silver-neu-3d min-h-[38px] px-3.5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>Export Word (.DOC / .DOCX)</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="btn-silver-neu-3d min-h-[38px] px-3.5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>Cetak / Unduh PDF</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="btn-silver-neu-3d min-h-[38px] px-3.5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
            <span>Export Excel (.XLSX)</span>
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="relative z-10 neu-inset p-6 text-center space-y-1.5">
          <p className="text-xs font-bold text-[#F8FAFC]">
            Belum ada pekerjaan berstatus Selesai 100%.
          </p>
          <p className="text-[11px] text-[#94A3B8]">
            Pekerjaan akan muncul otomatis di tabel ini begitu progres mencapai 100% dari Mandor atau dikonfirmasi selesai oleh Manager Teknik.
          </p>
        </div>
      ) : (
        <>
          {/* Tampilan Kartu Mobile 1 Kolom (Ringan HP RAM 4GB) */}
          <div className="relative z-10 md:hidden grid grid-cols-1 gap-3">
            {rows.map((r) => (
              <div key={r.id} className="dark-metallic-card p-4 space-y-2.5">
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="text-xs font-mono-num font-extrabold text-sky-400">
                    #{r.no} · {r.tanggalSelesaiFormatted}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold border bg-emerald-500/15 text-emerald-300 border-emerald-500/40">
                    {r.progresAkhir} · Selesai
                  </span>
                </div>
                <div className="relative z-10 space-y-1">
                  <p className="text-sm font-extrabold text-[#F8FAFC]">{r.namaPelanggan}</p>
                  <p className="text-xs font-semibold text-[#CBD5E1]">{r.jenisPekerjaan}</p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {r.pemberiKerjaDanSub} · Mandor: <strong className="text-[#E2E8F0]">{r.namaMandor}</strong>
                  </p>
                </div>
                <div className="relative z-10 neu-inset p-2.5 rounded-xl space-y-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                    Daftar Material PLN
                  </p>
                  <p className="text-[11px] text-[#E2E8F0] leading-relaxed">
                    {r.materialPlnText}
                  </p>
                </div>
                <div className="relative z-10 flex items-center justify-between pt-1.5 border-t border-slate-400/15 text-[11px]">
                  <span className="text-emerald-300 font-bold">{r.statusKonfirmasi}</span>
                  <span className="dark-metallic-number font-mono-num font-bold">
                    {r.progresAkhir}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Tampilan Tabel Desktop */}
          <div className="relative z-10 hidden md:block overflow-x-auto neu-inset rounded-2xl">
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-400/20 text-[10px] uppercase tracking-wider text-[#94A3B8]">
                  <th className="py-3 px-3 font-extrabold text-center w-10">No</th>
                  <th className="py-3 px-3 font-extrabold whitespace-nowrap">Tanggal Selesai</th>
                  <th className="py-3 px-3 font-extrabold">Pemberi Kerja &amp; Sub-Kategori</th>
                  <th className="py-3 px-3 font-extrabold">Nama Pelanggan</th>
                  <th className="py-3 px-3 font-extrabold">Jenis Pekerjaan</th>
                  <th className="py-3 px-3 font-extrabold">Nama Mandor</th>
                  <th className="py-3 px-3 font-extrabold">Daftar Material PLN</th>
                  <th className="py-3 px-3 font-extrabold text-right whitespace-nowrap">Progres Akhir</th>
                  <th className="py-3 px-3 font-extrabold text-right whitespace-nowrap">Status Konfirmasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/15">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-white/[0.03] align-top">
                    <td className="py-3 px-3 text-center font-mono-num font-bold text-[#94A3B8]">
                      {r.no}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-[#E2E8F0] whitespace-nowrap">
                      {r.tanggalSelesaiFormatted}
                    </td>
                    <td className="py-3 px-3 text-[#E2E8F0]">{r.pemberiKerjaDanSub}</td>
                    <td className="py-3 px-3 font-bold text-[#F8FAFC]">{r.namaPelanggan}</td>
                    <td className="py-3 px-3 text-[#CBD5E1]">{r.jenisPekerjaan}</td>
                    <td className="py-3 px-3 font-semibold text-sky-300 whitespace-nowrap">
                      {r.namaMandor}
                    </td>
                    <td className="py-3 px-3 text-[11px] text-[#CBD5E1] max-w-[260px]">
                      {r.materialPlnText}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-extrabold dark-metallic-number whitespace-nowrap">
                      {r.progresAkhir}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className="inline-flex px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold border bg-emerald-500/15 text-emerald-300 border-emerald-500/40">
                        {r.statusKonfirmasi}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
